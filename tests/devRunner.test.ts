import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DevRunnerManager } from '../electron/devRunner';
import {
  appendLogLines,
  compareSemverDesc,
  extractLocalhostUrl,
  extractPathFromShellOutput,
  extractPortFromUrl,
  isAllowedLocalDevUrl,
  mergePathEntries,
  parseLinuxSsPidsForPort,
  parsePosixLsofPids,
  parseWindowsNetstatPidsForPort,
  stripAnsiCodes,
} from '../src/shared/devRunnerUtils';
import type { DevLogEntry, DevRunnerSnapshot } from '../src/shared/types';
import { mergeDevLogEntries } from '../src/store/useDevRunnerStore';

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function waitFor(predicate: () => boolean, timeoutMs = 6000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('Timed out waiting for condition.');
}

describe('devRunnerUtils', () => {
  it('strips ANSI color and control sequences cleanly', () => {
    expect(stripAnsiCodes('\u001B[32mReady\u001B[0m in 120ms\r')).toBe('Ready in 120ms');
    expect(stripAnsiCodes('\u001B]0;title\u0007server started')).toBe('server started');
  });

  it('extracts valid localhost URLs and rejects unsafe or external URLs', () => {
    expect(extractLocalhostUrl('  Local: http://localhost:3000/  ')).toBe(
      'http://localhost:3000/',
    );
    expect(extractLocalhostUrl('Listening on http://127.0.0.1:5173.')).toBe(
      'http://127.0.0.1:5173',
    );
    expect(extractLocalhostUrl('Listening on http://0.0.0.0:3000')).toBe(
      'http://localhost:3000',
    );
    expect(extractLocalhostUrl('Local: http://[::1]:5173/')).toBe('http://localhost:5173/');
    expect(extractLocalhostUrl('Docs: https://example.com/guide')).toBeNull();

    expect(isAllowedLocalDevUrl('http://localhost:3000')).toBe(true);
    expect(isAllowedLocalDevUrl('http://127.0.0.1:5173/app')).toBe(true);
    expect(isAllowedLocalDevUrl('https://evil.com')).toBe(false);
    expect(isAllowedLocalDevUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedLocalDevUrl('file:///C:/Windows/win.ini')).toBe(false);
    expect(isAllowedLocalDevUrl('http://localhost:99999')).toBe(false);
  });

  it('splits multiline chunks, caps line length, and keeps bounded ring buffer', () => {
    const nextId = { current: 1 };
    const first = appendLogLines(
      [],
      'line 1\r\n\u001B[36mhttp://localhost:4000\u001B[0m\n',
      'stdout',
      nextId,
      3,
      '2026-12-27T00:00:00Z',
    );
    expect(first.added).toHaveLength(2);
    expect(first.detectedUrl).toBe('http://localhost:4000');
    expect(first.logs.map((l) => l.text)).toEqual(['line 1', 'http://localhost:4000']);

    const second = appendLogLines(
      first.logs,
      'line 3\nline 4\n',
      'stderr',
      nextId,
      3,
      '2026-12-27T00:00:01Z',
    );
    expect(second.logs).toHaveLength(3);
    expect(second.logs.map((l) => l.text)).toEqual(['http://localhost:4000', 'line 3', 'line 4']);
    expect(second.logs[2].stream).toBe('stderr');
  });

  it('extracts numeric ports and parses netstat/lsof listener PIDs safely', () => {
    expect(extractPortFromUrl('http://localhost:3000/')).toBe(3000);
    expect(extractPortFromUrl('https://localhost')).toBe(443);
    expect(extractPortFromUrl('not-a-url')).toBeNull();

    const netstatSample = [
      '  Proto  Local Address          Foreign Address        State           PID',
      '  TCP    0.0.0.0:3000           0.0.0.0:0              LISTENING       1234',
      '  TCP    [::1]:3000             [::]:0                 LISTENING       1234',
      '  TCP    127.0.0.1:30000        0.0.0.0:0              LISTENING       9999',
      '  TCP    127.0.0.1:3000         127.0.0.1:50001        ESTABLISHED     5678',
    ].join('\r\n');
    expect(parseWindowsNetstatPidsForPort(netstatSample, 3000)).toEqual([1234]);
    expect(parsePosixLsofPids('1234\n5678\nnot-a-pid\n1234\n')).toEqual([1234, 5678]);
  });

  it('merges PATH cross-platform, extracts shell PATH, sorts semver desc, and parses Linux ss output', () => {
    expect(
      mergePathEntries(
        '/usr/bin:/bin',
        ['/opt/homebrew/bin', '/usr/bin', '/usr/local/bin'],
        ':',
        false,
      ),
    ).toBe('/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin');

    expect(
      mergePathEntries(
        'C:\\Windows\\System32;C:\\Program Files\\nodejs',
        ['c:\\program files\\nodejs', 'C:\\Users\\Dev\\AppData\\Roaming\\npm'],
        ';',
        true,
      ),
    ).toBe('C:\\Windows\\System32;C:\\Program Files\\nodejs;C:\\Users\\Dev\\AppData\\Roaming\\npm');

    expect(
      extractPathFromShellOutput('Welcome MOTD\n__CARBON_PATH__/opt/homebrew/bin:/usr/bin__CARBON_PATH__\n'),
    ).toBe('/opt/homebrew/bin:/usr/bin');
    expect(extractPathFromShellOutput('no markers here')).toBeNull();

    expect(['v18.20.4', 'v22.14.0', 'v20.19.1', 'v9.0.0'].sort(compareSemverDesc)).toEqual([
      'v22.14.0',
      'v20.19.1',
      'v18.20.4',
      'v9.0.0',
    ]);

    const ssSample = [
      'State   Recv-Q  Send-Q  Local Address:Port   Peer Address:Port  Process',
      'LISTEN  0       511     0.0.0.0:3000         0.0.0.0:*          users:(("node",pid=4321,fd=20))',
      'LISTEN  0       511     [::1]:3000           [::]:*             users:(("next-server",pid=4321,fd=21),("worker",pid=4322,fd=22))',
      'LISTEN  0       511     127.0.0.1:30000      0.0.0.0:*          users:(("other",pid=9999,fd=12))',
      'ESTAB   0       0       127.0.0.1:3000       127.0.0.1:54321    users:(("node",pid=7777,fd=25))',
    ].join('\n');
    expect(parseLinuxSsPidsForPort(ssSample, 3000)).toEqual([4321, 4322]);
  });
});

describe('DevRunnerManager integration', () => {
  const managers: DevRunnerManager[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (managers.length > 0) {
      await managers.pop()!.stopAll();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('returns clear error when package.json or scripts.dev is missing', async () => {
    const emptyDir = createTempDir('carbon-dev-empty-');
    tempDirs.push(emptyDir);
    const manager = new DevRunnerManager({ onLog: () => {}, onStatus: () => {} });
    managers.push(manager);

    const noPkg = await manager.start(emptyDir);
    expect(noPkg.ok).toBe(false);
    expect(noPkg.snapshot.status).toBe('error');
    expect(noPkg.message).toContain('package.json');

    fs.writeFileSync(path.join(emptyDir, 'package.json'), JSON.stringify({ name: 'demo', scripts: {} }));
    const noDev = await manager.start(emptyDir);
    expect(noDev.ok).toBe(false);
    expect(noDev.snapshot.status).toBe('error');
    expect(noDev.message).toContain('"dev"');
  });

  it('starts npm run dev, streams logs, detects URL, restarts, and stops cleanly', async () => {
    const dir = createTempDir('carbon-dev-run-');
    tempDirs.push(dir);
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'dummy-dev',
        scripts: {
          dev: 'node -e "console.log(\'ready http://localhost:4123\'); setInterval(() => {}, 1000)"',
        },
      }),
    );

    const logs: DevLogEntry[] = [];
    const statuses: DevRunnerSnapshot[] = [];
    const manager = new DevRunnerManager({
      onLog: (_folder, entries) => logs.push(...entries),
      onStatus: (snapshot) => statuses.push(snapshot),
    });
    managers.push(manager);

    const startRes = await manager.start(dir);
    expect(startRes.ok).toBe(true);

    await waitFor(() => manager.getSnapshot(dir).detectedUrl === 'http://localhost:4123');
    expect(manager.getSnapshot(dir).status).toBe('running');
    expect(logs.some((l) => l.text.includes('ready http://localhost:4123'))).toBe(true);
    expect(statuses.length).toBeGreaterThan(0);

    const restartRes = await manager.restart(dir);
    expect(restartRes.ok).toBe(true);
    await waitFor(() => manager.getSnapshot(dir).detectedUrl === 'http://localhost:4123');
    expect(manager.getSnapshot(dir).status).toBe('running');

    const stopRes = await manager.stop(dir);
    expect(stopRes.ok).toBe(true);
    expect(manager.getSnapshot(dir).status).toBe('stopped');
    expect(manager.getSnapshot(dir).pid).toBeNull();
  }, 15000);

  it('persists active dev processes to registry, detects orphans across sessions, rejects untracked PIDs, and supports stopAllSync', async () => {
    const dir = createTempDir('carbon-dev-orphan-');
    const regFile = path.join(dir, 'dev-processes.json');
    tempDirs.push(dir);
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'orphan-demo',
        scripts: {
          dev: 'node -e "console.log(\'ready http://localhost:4234\'); setInterval(() => {}, 1000)"',
        },
      }),
    );

    const manager1 = new DevRunnerManager({
      onLog: () => {},
      onStatus: () => {},
      getRegistryPath: () => regFile,
    });
    managers.push(manager1);

    await manager1.start(dir);
    await waitFor(() => manager1.getSnapshot(dir).detectedUrl === 'http://localhost:4234');
    const startedPid = manager1.getSnapshot(dir).pid!;
    expect(startedPid).toBeGreaterThan(0);

    // Simulate a fresh Carbon session reading the same registry file
    const manager2 = new DevRunnerManager({
      onLog: () => {},
      onStatus: () => {},
      getRegistryPath: () => regFile,
    });
    managers.push(manager2);

    const seen = manager2.listTrackedProcesses();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      pid: startedPid,
      projectName: 'orphan-demo',
      port: 4234,
      managedByCurrentSession: false,
    });

    // Security check: arbitrary untracked PID cannot be killed
    const rejected = await manager2.killTrackedProcess(999999);
    expect(rejected.ok).toBe(false);

    // Kill the tracked orphan cleanly
    const killed = await manager2.killTrackedProcess(startedPid);
    expect(killed.ok).toBe(true);
    expect(killed.processes).toEqual([]);

    // Sync cleanup removes active entry cleanly
    await manager1.start(dir);
    await waitFor(() => manager1.getSnapshot(dir).detectedUrl === 'http://localhost:4234');
    manager1.stopAllSync();
    expect(manager1.listTrackedProcesses()).toEqual([]);
  }, 15000);
});

describe('mergeDevLogEntries', () => {
  const makeEntry = (id: number, text = `line ${id}`): DevLogEntry => ({
    id,
    ts: '2026-12-28T00:00:00Z',
    stream: 'stdout',
    text,
  });

  it('appends monotonic batches, deduplicates replays, and trims to maxLines', () => {
    const initial = [makeEntry(1), makeEntry(2)];
    const appended = mergeDevLogEntries(initial, [makeEntry(3), makeEntry(4)], 5);
    expect(appended.map((e) => e.id)).toEqual([1, 2, 3, 4]);

    // Replay containing existing IDs and duplicate IDs within batch
    const deduped = mergeDevLogEntries(
      appended,
      [makeEntry(2), makeEntry(4), makeEntry(5), makeEntry(5)],
      5,
    );
    expect(deduped.map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);

    // Replaying only duplicates returns the exact same array reference
    const sameRef = mergeDevLogEntries(deduped, [makeEntry(1), makeEntry(3)], 5);
    expect(sameRef).toBe(deduped);

    // Trims oldest lines beyond maxLines
    const trimmed = mergeDevLogEntries(deduped, [makeEntry(6), makeEntry(7)], 5);
    expect(trimmed.map((e) => e.id)).toEqual([3, 4, 5, 6, 7]);
  });
});
