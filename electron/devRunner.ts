import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  appendLogLines,
  compareSemverDesc,
  createEmptyDevRunnerSnapshot,
  extractPathFromShellOutput,
  extractPortFromUrl,
  mergePathEntries,
  parseLinuxSsPidsForPort,
  parsePosixLsofPids,
  parseWindowsNetstatPidsForPort,
} from '../src/shared/devRunnerUtils';
import type {
  DevActionResult,
  DevLogEntry,
  DevLogStream,
  DevRunnerSnapshot,
  DevRunnerStatus,
  TrackedDevProcess,
} from '../src/shared/types';

export interface DevRunnerCallbacks {
  onLog: (folderPath: string, entries: DevLogEntry[]) => void;
  onStatus: (snapshot: DevRunnerSnapshot) => void;
  getRegistryPath?: () => string;
}

interface StoredTrackedProcess {
  pid: number;
  folderPath: string;
  projectName: string;
  port: number | null;
  detectedUrl: string | null;
  startedAt: string;
}

const MAX_REGISTRY_ENTRIES = 50;
const SHELL_PATH_SENTINEL = '__CARBON_PATH__';
const ALLOWED_POSIX_SHELLS = new Set(['zsh', 'bash', 'sh', 'fish', 'dash', 'ksh']);
let cachedLoginShellPath: string | null | undefined;

function getPathEnvKey(env: NodeJS.ProcessEnv): string {
  if (process.platform === 'win32') {
    const existing = Object.keys(env).find((key) => key.toLowerCase() === 'path');
    return existing ?? 'PATH';
  }
  return 'PATH';
}

function readLoginShellPath(): string | null {
  if (process.platform === 'win32') return null;
  if (cachedLoginShellPath !== undefined) return cachedLoginShellPath;

  const envShell = process.env.SHELL?.trim();
  const candidates: string[] = [];
  if (envShell && ALLOWED_POSIX_SHELLS.has(path.basename(envShell)) && fs.existsSync(envShell)) {
    candidates.push(envShell);
  }
  if (process.platform === 'darwin') {
    for (const fallback of ['/bin/zsh', '/bin/bash', '/bin/sh']) {
      if (!candidates.includes(fallback) && fs.existsSync(fallback)) {
        candidates.push(fallback);
      }
    }
  } else {
    for (const fallback of ['/bin/bash', '/bin/zsh', '/bin/sh']) {
      if (!candidates.includes(fallback) && fs.existsSync(fallback)) {
        candidates.push(fallback);
      }
    }
  }

  for (const shellPath of candidates) {
    const shellName = path.basename(shellPath);
    const probeCmd =
      shellName === 'fish'
        ? `printf "${SHELL_PATH_SENTINEL}%s${SHELL_PATH_SENTINEL}" (string join : $PATH)`
        : `printf "${SHELL_PATH_SENTINEL}%s${SHELL_PATH_SENTINEL}" "$PATH"`;
    for (const flag of ['-ilc', '-lc']) {
      try {
        const out = execFileSync(shellPath, [flag, probeCmd], {
          encoding: 'utf8',
          timeout: 2500,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        const extracted = extractPathFromShellOutput(out, SHELL_PATH_SENTINEL);
        if (extracted) {
          cachedLoginShellPath = extracted;
          return extracted;
        }
      } catch {
        // Try next flag or fallback shell.
      }
    }
  }

  cachedLoginShellPath = null;
  return null;
}

function findLatestNvmBin(nvmVersionsDir: string): string | null {
  try {
    if (!fs.existsSync(nvmVersionsDir)) return null;
    const versions = fs
      .readdirSync(nvmVersionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(compareSemverDesc);
    for (const ver of versions) {
      const binDir = path.join(nvmVersionsDir, ver, 'bin');
      if (fs.existsSync(binDir)) return binDir;
    }
  } catch {
    // Ignore unreadable nvm directory.
  }
  return null;
}

function collectCandidateNodeDirs(
  platform: NodeJS.Platform,
  arch: string,
  env: NodeJS.ProcessEnv,
  homeDir: string,
): string[] {
  const candidates: string[] = [];
  const pushIf = (dir: string | undefined | null) => {
    if (dir && dir.trim()) candidates.push(dir.trim());
  };

  if (platform === 'darwin') {
    pushIf(env.NVM_BIN);
    if (arch === 'arm64') {
      pushIf('/opt/homebrew/bin');
      pushIf('/opt/homebrew/sbin');
      pushIf('/usr/local/bin');
      pushIf('/usr/local/sbin');
    } else {
      pushIf('/usr/local/bin');
      pushIf('/usr/local/sbin');
      pushIf('/opt/homebrew/bin');
      pushIf('/opt/homebrew/sbin');
    }
    pushIf(findLatestNvmBin(path.join(homeDir, '.nvm', 'versions', 'node')));
    pushIf(path.join(homeDir, 'Library', 'Application Support', 'fnm', 'aliases', 'default', 'bin'));
    pushIf(path.join(homeDir, '.fnm', 'aliases', 'default', 'bin'));
    pushIf(path.join(homeDir, '.local', 'share', 'fnm', 'aliases', 'default', 'bin'));
    pushIf(path.join(homeDir, '.volta', 'bin'));
    pushIf(path.join(homeDir, '.asdf', 'shims'));
    pushIf(path.join(homeDir, '.local', 'share', 'mise', 'shims'));
    pushIf(path.join(homeDir, '.nodenv', 'shims'));
    pushIf('/opt/local/bin');
    pushIf(path.join(homeDir, '.local', 'bin'));
    pushIf('/usr/bin');
    pushIf('/bin');
    pushIf('/usr/sbin');
    pushIf('/sbin');
  } else if (platform === 'linux') {
    pushIf(env.NVM_BIN);
    pushIf('/usr/local/bin');
    pushIf('/usr/bin');
    pushIf('/bin');
    pushIf('/snap/bin');
    pushIf('/home/linuxbrew/.linuxbrew/bin');
    pushIf(findLatestNvmBin(path.join(homeDir, '.nvm', 'versions', 'node')));
    pushIf(path.join(homeDir, '.local', 'share', 'fnm', 'aliases', 'default', 'bin'));
    pushIf(path.join(homeDir, '.fnm', 'aliases', 'default', 'bin'));
    pushIf(path.join(homeDir, '.volta', 'bin'));
    pushIf(path.join(homeDir, '.asdf', 'shims'));
    pushIf(path.join(homeDir, '.local', 'share', 'mise', 'shims'));
    pushIf(path.join(homeDir, '.nodenv', 'shims'));
    pushIf(path.join(homeDir, '.local', 'bin'));
  } else if (platform === 'win32') {
    pushIf(env.NVM_SYMLINK);
    pushIf(path.join(env.ProgramFiles || 'C:\\Program Files', 'nodejs'));
    if (env.ProgramW6432) {
      pushIf(path.join(env.ProgramW6432, 'nodejs'));
    }
    if (env['ProgramFiles(x86)']) {
      pushIf(path.join(env['ProgramFiles(x86)'], 'nodejs'));
    }
    if (env.APPDATA) {
      pushIf(path.join(env.APPDATA, 'npm'));
      pushIf(path.join(env.APPDATA, 'fnm', 'aliases', 'default'));
    }
    if (env.VOLTA_HOME) {
      pushIf(path.join(env.VOLTA_HOME, 'bin'));
    }
    if (env.LOCALAPPDATA) {
      pushIf(path.join(env.LOCALAPPDATA, 'Volta', 'bin'));
    }
    pushIf(path.join(homeDir, '.volta', 'bin'));
    pushIf(path.join(homeDir, 'scoop', 'shims'));
  }

  return candidates.filter((dir) => {
    try {
      return fs.existsSync(dir);
    } catch {
      return false;
    }
  });
}

function findNpmExecutable(mergedPath: string, delimiter: string): string | null {
  const names = process.platform === 'win32' ? ['npm.cmd', 'npm.exe', 'npm'] : ['npm'];
  for (const dir of mergedPath.split(delimiter)) {
    const cleanDir = dir.trim();
    if (!cleanDir) continue;
    for (const name of names) {
      const candidate = path.join(cleanDir, name);
      try {
        if (fs.existsSync(candidate)) {
          if (process.platform === 'win32') return candidate;
          fs.accessSync(candidate, fs.constants.X_OK);
          return candidate;
        }
      } catch {
        // Skip non-executable or unreadable path entries.
      }
    }
  }
  return null;
}

function resolveRuntimeEnvironment(): { env: NodeJS.ProcessEnv; npmCommand: string | null } {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    FORCE_COLOR: '0',
    NO_COLOR: '1',
  };
  const isWin = process.platform === 'win32';
  const delimiter = isWin ? ';' : ':';
  const pathKey = getPathEnvKey(env);
  const existingPath = env[pathKey];
  const loginShellPath = isWin ? null : readLoginShellPath();
  const extraDirs = collectCandidateNodeDirs(
    process.platform,
    process.arch,
    env,
    os.homedir(),
  );
  const combinedBase = loginShellPath
    ? mergePathEntries(loginShellPath, existingPath ? existingPath.split(delimiter) : [], delimiter, isWin)
    : existingPath;
  const mergedPath = mergePathEntries(combinedBase, extraDirs, delimiter, isWin);
  env[pathKey] = mergedPath;

  const npmCommand = findNpmExecutable(mergedPath, delimiter);
  return { env, npmCommand };
}

function normalizeFolderKey(folderPath: string): string {
  const resolved = path.resolve(folderPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isSameFolder(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return normalizeFolderKey(a) === normalizeFolderKey(b);
}

function isSafeTargetPid(pid: number): boolean {
  return (
    Number.isInteger(pid) &&
    pid > 0 &&
    pid !== process.pid &&
    pid !== process.ppid
  );
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    return code === 'EPERM';
  }
}

function findListeningPidsByPortSync(port: number | null): number[] {
  if (!port || !Number.isInteger(port) || port < 1 || port > 65535) return [];
  if (process.platform === 'win32') {
    try {
      const output = execFileSync('netstat', ['-ano', '-p', 'tcp'], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 2500,
      });
      return parseWindowsNetstatPidsForPort(output, port).filter(isSafeTargetPid);
    } catch {
      return [];
    }
  }

  try {
    const output = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return parsePosixLsofPids(output).filter(isSafeTargetPid);
  } catch {
    if (process.platform === 'linux') {
      try {
        const ssOut = execFileSync('ss', ['-ltnp'], {
          encoding: 'utf8',
          timeout: 2500,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        return parseLinuxSsPidsForPort(ssOut, port).filter(isSafeTargetPid);
      } catch {
        return [];
      }
    }
    return [];
  }
}

function killSinglePidTreeAsync(pid: number): Promise<void> {
  if (!isSafeTargetPid(pid)) return Promise.resolve();
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {
        resolve();
      });
    });
  }

  return new Promise((resolve) => {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        resolve();
        return;
      }
    }

    const deadline = Date.now() + 2500;
    const pollTimer = setInterval(() => {
      if (!isPidAlive(pid)) {
        clearInterval(pollTimer);
        resolve();
        return;
      }
      if (Date.now() >= deadline) {
        clearInterval(pollTimer);
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // Process already exited.
          }
        }
        setTimeout(resolve, 200);
      }
    }, 100);
    pollTimer.unref?.();
  });
}

function terminatePidTreeSync(pid: number | null, port?: number | null): void {
  const targets = new Set<number>();
  if (pid && isSafeTargetPid(pid)) {
    targets.add(pid);
  }
  if (port) {
    for (const listenerPid of findListeningPidsByPortSync(port)) {
      targets.add(listenerPid);
    }
  }

  for (const targetPid of targets) {
    try {
      if (process.platform === 'win32') {
        execFileSync('taskkill', ['/PID', String(targetPid), '/T', '/F'], {
          windowsHide: true,
          timeout: 3000,
          stdio: 'ignore',
        });
      } else {
        try {
          process.kill(-targetPid, 'SIGKILL');
        } catch {
          process.kill(targetPid, 'SIGKILL');
        }
      }
    } catch {
      // Target process may have already exited.
    }
  }
}

async function terminatePidTreeAsync(pid: number, port?: number | null): Promise<void> {
  await killSinglePidTreeAsync(pid);
  if (port) {
    const survivors = findListeningPidsByPortSync(port).filter((p) => p !== pid);
    for (const survivorPid of survivors) {
      await killSinglePidTreeAsync(survivorPid);
    }
  }
}

function readProjectDisplayName(folderPath: string): string {
  const fallback = path.basename(folderPath) || folderPath;
  try {
    const raw = fs.readFileSync(path.join(folderPath, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw) as { name?: unknown };
    if (typeof parsed?.name === 'string' && parsed.name.trim()) {
      return parsed.name.trim();
    }
  } catch {
    // Fallback to folder basename.
  }
  return fallback;
}

export class DevRunnerManager {
  private readonly callbacks: DevRunnerCallbacks;
  private activeFolderPath: string | null = null;
  private child: ChildProcess | null = null;
  private status: DevRunnerStatus = 'idle';
  private exitCode: number | null = null;
  private detectedUrl: string | null = null;
  private errorMessage: string | null = null;
  private logs: DevLogEntry[] = [];
  private nextIdRef = { current: 1 };
  private intentionalStop = false;
  private stoppingPromise: Promise<void> | null = null;

  constructor(callbacks: DevRunnerCallbacks) {
    this.callbacks = callbacks;
  }

  private getRegistryFilePath(): string | null {
    try {
      const target = this.callbacks.getRegistryPath?.();
      return typeof target === 'string' && target.trim() ? target : null;
    } catch {
      return null;
    }
  }

  private readRegistry(): StoredTrackedProcess[] {
    const filePath = this.getRegistryFilePath();
    if (!filePath) return [];
    try {
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is StoredTrackedProcess =>
            Boolean(item) &&
            typeof item === 'object' &&
            Number.isInteger(item.pid) &&
            item.pid > 0 &&
            typeof item.folderPath === 'string' &&
            item.folderPath.length > 0 &&
            typeof item.projectName === 'string' &&
            typeof item.startedAt === 'string',
        )
        .map((item) => ({
          pid: item.pid,
          folderPath: item.folderPath,
          projectName: item.projectName,
          port:
            typeof item.port === 'number' &&
            Number.isInteger(item.port) &&
            item.port >= 1 &&
            item.port <= 65535
              ? item.port
              : null,
          detectedUrl: typeof item.detectedUrl === 'string' ? item.detectedUrl : null,
          startedAt: item.startedAt,
        }))
        .slice(0, MAX_REGISTRY_ENTRIES);
    } catch {
      return [];
    }
  }

  private writeRegistry(entries: StoredTrackedProcess[]): void {
    const filePath = this.getRegistryFilePath();
    if (!filePath) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const capped = entries.slice(-MAX_REGISTRY_ENTRIES);
      fs.writeFileSync(filePath, JSON.stringify(capped, null, 2), 'utf8');
    } catch {
      // Ignore transient disk errors so dev runner remains functional.
    }
  }

  private recordProcessStart(pid: number, folderPath: string, projectName: string): void {
    const existing = this.readRegistry().filter((item) => item.pid !== pid);
    existing.push({
      pid,
      folderPath,
      projectName,
      port: null,
      detectedUrl: null,
      startedAt: new Date().toISOString(),
    });
    this.writeRegistry(existing);
  }

  private updateRecordedProcessUrl(pid: number, detectedUrl: string): void {
    const port = extractPortFromUrl(detectedUrl);
    const list = this.readRegistry();
    let changed = false;
    const next = list.map((item) => {
      if (item.pid !== pid) return item;
      changed = true;
      return {
        ...item,
        detectedUrl,
        port,
      };
    });
    if (changed) {
      this.writeRegistry(next);
    }
  }

  private removeRecordedProcess(pid: number): void {
    const list = this.readRegistry();
    const filtered = list.filter((item) => item.pid !== pid);
    if (filtered.length !== list.length) {
      this.writeRegistry(filtered);
    }
  }

  listTrackedProcesses(): TrackedDevProcess[] {
    const activePid = this.child?.pid ?? null;
    const rawList = this.readRegistry();
    const cleanedStored: StoredTrackedProcess[] = [];
    const results: TrackedDevProcess[] = [];
    const seenPids = new Set<number>();

    for (const entry of rawList) {
      const aliveDirect = isPidAlive(entry.pid);
      const livePortPids = entry.port ? findListeningPidsByPortSync(entry.port) : [];

      if (!aliveDirect && livePortPids.length === 0) {
        continue;
      }

      const effectivePid = aliveDirect ? entry.pid : livePortPids[0];
      if (seenPids.has(effectivePid)) {
        continue;
      }
      seenPids.add(effectivePid);

      const updatedStored: StoredTrackedProcess = {
        ...entry,
        pid: effectivePid,
      };
      cleanedStored.push(updatedStored);
      results.push({
        ...updatedStored,
        managedByCurrentSession: Boolean(activePid && effectivePid === activePid),
      });
    }

    if (activePid && !seenPids.has(activePid) && this.activeFolderPath) {
      const liveEntry: StoredTrackedProcess = {
        pid: activePid,
        folderPath: this.activeFolderPath,
        projectName: readProjectDisplayName(this.activeFolderPath),
        port: extractPortFromUrl(this.detectedUrl),
        detectedUrl: this.detectedUrl,
        startedAt: new Date().toISOString(),
      };
      cleanedStored.push(liveEntry);
      results.push({
        ...liveEntry,
        managedByCurrentSession: true,
      });
    }

    if (cleanedStored.length !== rawList.length || cleanedStored.some((e, i) => e.pid !== rawList[i]?.pid)) {
      this.writeRegistry(cleanedStored);
    }

    return results;
  }

  async killTrackedProcess(
    pid: number,
  ): Promise<{ ok: boolean; processes: TrackedDevProcess[] }> {
    if (!Number.isInteger(pid) || pid <= 0 || !isSafeTargetPid(pid)) {
      return { ok: false, processes: this.listTrackedProcesses() };
    }

    const activePid = this.child?.pid ?? null;
    if (activePid && pid === activePid) {
      await this.stop();
      return { ok: true, processes: this.listTrackedProcesses() };
    }

    const liveList = this.listTrackedProcesses();
    const target = liveList.find((item) => item.pid === pid);
    if (!target) {
      return { ok: false, processes: liveList };
    }

    await terminatePidTreeAsync(target.pid, target.port);
    this.removeRecordedProcess(target.pid);
    return { ok: true, processes: this.listTrackedProcesses() };
  }

  async killAllTrackedProcesses(): Promise<{ ok: boolean; processes: TrackedDevProcess[] }> {
    await this.stop();
    const remaining = this.listTrackedProcesses();
    for (const proc of remaining) {
      await terminatePidTreeAsync(proc.pid, proc.port);
      this.removeRecordedProcess(proc.pid);
    }
    return { ok: true, processes: this.listTrackedProcesses() };
  }

  stopAllSync(): void {
    const activeChild = this.child;
    const pid = activeChild?.pid ?? null;
    const port = extractPortFromUrl(this.detectedUrl);
    if (!pid && !port) return;

    this.intentionalStop = true;
    this.child = null;
    terminatePidTreeSync(pid, port);
    if (pid) {
      this.removeRecordedProcess(pid);
    }
    this.status = 'stopped';
  }

  private validateDevScript(
    folderPath: string,
  ): { ok: true; script: string } | { ok: false; message: string } {
    const pkgPath = path.join(folderPath, 'package.json');
    if (!fs.existsSync(pkgPath)) {
      return {
        ok: false,
        message:
          'Proyek belum memiliki package.json. Jalankan Prompt Bootstrap dulu untuk inisialisasi proyek.',
      };
    }

    try {
      const raw = fs.readFileSync(pkgPath, 'utf8');
      const parsed = JSON.parse(raw) as { scripts?: Record<string, unknown> };
      const devScript = parsed?.scripts?.dev;
      if (typeof devScript !== 'string' || devScript.trim().length === 0) {
        return {
          ok: false,
          message: 'Script "dev" tidak ditemukan di package.json proyek ini.',
        };
      }
      return { ok: true, script: devScript.trim() };
    } catch {
      return {
        ok: false,
        message: 'File package.json tidak bisa dibaca atau format JSON tidak valid.',
      };
    }
  }

  private pushLog(text: string, stream: DevLogStream): { urlChanged: boolean } {
    if (!this.activeFolderPath) return { urlChanged: false };
    const result = appendLogLines(this.logs, text, stream, this.nextIdRef);
    this.logs = result.logs;
    let urlChanged = false;
    if (result.detectedUrl && !this.detectedUrl) {
      this.detectedUrl = result.detectedUrl;
      urlChanged = true;
      if (this.child?.pid) {
        this.updateRecordedProcessUrl(this.child.pid, result.detectedUrl);
      }
    }
    if (result.added.length > 0) {
      this.callbacks.onLog(this.activeFolderPath, result.added);
    }
    return { urlChanged };
  }

  private emitStatus(): void {
    this.callbacks.onStatus(this.buildActiveSnapshot());
  }

  private buildActiveSnapshot(): DevRunnerSnapshot {
    return {
      folderPath: this.activeFolderPath,
      status: this.status,
      pid: this.child?.pid ?? null,
      exitCode: this.exitCode,
      detectedUrl: this.detectedUrl,
      errorMessage: this.errorMessage,
      logs: [...this.logs],
    };
  }

  getSnapshot(folderPath?: string): DevRunnerSnapshot {
    if (!folderPath) return this.buildActiveSnapshot();
    const resolved = path.resolve(folderPath);
    if (!isSameFolder(this.activeFolderPath, resolved)) {
      return createEmptyDevRunnerSnapshot(resolved);
    }
    return this.buildActiveSnapshot();
  }

  clearLogs(folderPath?: string): DevRunnerSnapshot {
    if (folderPath && !isSameFolder(this.activeFolderPath, path.resolve(folderPath))) {
      return createEmptyDevRunnerSnapshot(path.resolve(folderPath));
    }
    this.logs = [];
    this.emitStatus();
    return this.buildActiveSnapshot();
  }

  async start(folderPath: string): Promise<DevActionResult> {
    const resolved = path.resolve(folderPath);

    if (
      this.child &&
      isSameFolder(this.activeFolderPath, resolved) &&
      (this.status === 'starting' || this.status === 'running')
    ) {
      return { ok: true, snapshot: this.getSnapshot(resolved) };
    }

    if (this.stoppingPromise) {
      await this.stoppingPromise;
    }

    if (this.child) {
      await this.stop();
    }

    const validation = this.validateDevScript(resolved);
    if (!validation.ok) {
      this.activeFolderPath = resolved;
      this.logs = [];
      this.detectedUrl = null;
      this.exitCode = null;
      this.status = 'error';
      this.errorMessage = validation.message;
      this.pushLog(validation.message, 'system');
      this.emitStatus();
      return {
        ok: false,
        message: validation.message,
        snapshot: this.buildActiveSnapshot(),
      };
    }

    this.activeFolderPath = resolved;
    this.logs = [];
    this.detectedUrl = null;
    this.exitCode = null;
    this.errorMessage = null;
    this.intentionalStop = false;
    this.status = 'starting';

    this.pushLog(`Menjalankan "npm run dev" di ${resolved}...`, 'system');
    this.emitStatus();

    const { env, npmCommand } = resolveRuntimeEnvironment();
    if (!npmCommand) {
      this.status = 'error';
      this.exitCode = 1;
      this.errorMessage =
        'Node.js / npm tidak ditemukan di sistem. Pastikan Node.js sudah terinstal dan tersedia di PATH.';
      this.pushLog(this.errorMessage, 'system');
      this.emitStatus();
      return {
        ok: false,
        message: this.errorMessage,
        snapshot: this.buildActiveSnapshot(),
      };
    }

    const child =
      process.platform === 'win32'
        ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm run dev'], {
            cwd: resolved,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            env,
          })
        : spawn(npmCommand, ['run', 'dev'], {
            cwd: resolved,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            env,
          });

    this.child = child;
    const spawnedPid = child.pid;
    if (spawnedPid) {
      this.recordProcessStart(spawnedPid, resolved, readProjectDisplayName(resolved));
    }

    child.once('spawn', () => {
      if (this.child !== child) return;
      if (this.status === 'starting') {
        this.status = 'running';
        this.emitStatus();
      }
    });

    const handleChunk = (stream: DevLogStream) => (chunk: Buffer | string) => {
      if (this.child !== child) return;
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      const { urlChanged } = this.pushLog(text, stream);
      if (this.status === 'starting') {
        this.status = 'running';
        this.emitStatus();
      } else if (urlChanged) {
        this.emitStatus();
      }
    };

    child.stdout?.on('data', handleChunk('stdout'));
    child.stderr?.on('data', handleChunk('stderr'));

    child.once('error', (err) => {
      if (spawnedPid) {
        this.removeRecordedProcess(spawnedPid);
      }
      if (this.child !== child) return;
      this.child = null;
      this.status = 'error';
      this.exitCode = 1;
      this.errorMessage = `Gagal menjalankan npm run dev: ${err.message}`;
      this.pushLog(this.errorMessage, 'system');
      this.emitStatus();
    });

    child.once('close', (code) => {
      if (spawnedPid) {
        this.removeRecordedProcess(spawnedPid);
      }
      if (this.child !== child) return;
      this.child = null;
      const wasIntentional = this.intentionalStop;
      this.intentionalStop = false;
      this.exitCode = code ?? (wasIntentional ? 0 : 1);

      if (wasIntentional || code === 0) {
        this.status = 'stopped';
        this.errorMessage = null;
        this.pushLog('Server berhenti.', 'system');
      } else {
        this.status = 'error';
        this.errorMessage = `Proses npm run dev berhenti dengan kode ${this.exitCode}.`;
        this.pushLog(this.errorMessage, 'system');
      }
      this.emitStatus();
    });

    return {
      ok: true,
      snapshot: this.buildActiveSnapshot(),
    };
  }

  async stop(folderPath?: string): Promise<DevActionResult> {
    if (folderPath && !isSameFolder(this.activeFolderPath, path.resolve(folderPath))) {
      return { ok: true, snapshot: this.getSnapshot(folderPath) };
    }

    if (this.stoppingPromise) {
      await this.stoppingPromise;
      return { ok: true, snapshot: this.getSnapshot(folderPath) };
    }

    const activeChild = this.child;
    if (!activeChild) {
      if (this.status === 'starting' || this.status === 'running' || this.status === 'stopping') {
        this.status = 'stopped';
        this.emitStatus();
      }
      return { ok: true, snapshot: this.getSnapshot(folderPath) };
    }

    this.intentionalStop = true;
    this.status = 'stopping';
    this.pushLog('Menghentikan server...', 'system');
    this.emitStatus();

    const pid = activeChild.pid;
    const port = extractPortFromUrl(this.detectedUrl);
    const stopWork = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (pid) {
          this.removeRecordedProcess(pid);
        }
        if (this.child === activeChild) {
          this.child = null;
          this.intentionalStop = false;
          this.status = 'stopped';
          this.errorMessage = null;
          this.pushLog('Server berhenti.', 'system');
          this.emitStatus();
        }
        resolve();
      };

      const timeout = setTimeout(done, 5000);
      timeout.unref?.();

      activeChild.once('close', done);
      if (pid) {
        void terminatePidTreeAsync(pid, port);
      } else {
        try {
          activeChild.kill();
        } catch {
          done();
        }
      }
    });

    this.stoppingPromise = stopWork;
    try {
      await stopWork;
    } finally {
      this.stoppingPromise = null;
    }

    return {
      ok: true,
      snapshot: this.getSnapshot(folderPath),
    };
  }

  async restart(folderPath: string): Promise<DevActionResult> {
    await this.stop();
    return this.start(folderPath);
  }

  async stopAll(): Promise<void> {
    await this.stop();
  }
}
