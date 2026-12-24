import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  abortMergeOrRebase,
  addToGitignore,
  commitGitChanges,
  continueMergeCommit,
  createGitBranch,
  fetchGitRepo,
  getGitDiffFile,
  getGitLog,
  getGitStatus,
  initGitRepo,
  pullGitRepo,
  resolveGitConflict,
  revertAllGitChanges,
  revertGitFiles,
  safeRollbackToCommit,
  setGitIdentity,
  setGitRemote,
  stageResolvedCarbonDocs,
  stashPopGit,
  stashPushGit,
  switchGitBranch,
} from '../electron/gitService';

function runRawGit(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd, shell: false, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`${args.join(' ')} failed: ${stderr || err.message}`));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'carbon-git-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
});

describe('electron/gitService integration', { timeout: 25_000 }, () => {
  it('initializes repo with .gitignore protecting .env and supports commit, diff, and revert', async () => {
    const dir = await makeTempDir();
    const before = await getGitStatus(dir);
    expect(before.installed).toBe(true);
    expect(before.isRepo).toBe(false);

    const initRes = await initGitRepo(dir);
    expect(initRes.ok).toBe(true);

    const gitignore = await fs.readFile(path.join(dir, '.gitignore'), 'utf-8');
    expect(gitignore).toContain('.env');

    await setGitIdentity(dir, 'Carbon Tester', 'tester@example.com');
    await fs.writeFile(path.join(dir, 'notes with space.txt'), 'hello v1\n', 'utf-8');
    await fs.mkdir(path.join(dir, '.carbon'), { recursive: true });
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"v":1}\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.env'), 'DB_PASSWORD="secret"\n', 'utf-8');

    // Explicit sensitive file commit must always be blocked.
    const blockedEnv = await commitGitChanges(dir, ['.env'], 'should fail');
    expect(blockedEnv.ok).toBe(false);
    expect(blockedEnv.code).toBe('SENSITIVE_FILE');

    // Path traversal must always be blocked.
    const blockedTraversal = await commitGitChanges(dir, ['../outside.txt'], 'should fail');
    expect(blockedTraversal.ok).toBe(false);
    expect(blockedTraversal.code).toBe('INVALID_INPUT');

    const status = await getGitStatus(dir);
    expect(status.isRepo).toBe(true);
    expect(status.hasUnbornHead).toBe(true);
    expect(status.changes.some((c) => c.path === 'notes with space.txt')).toBe(true);
    expect(status.changes.some((c) => c.path === '.carbon/project.json' && c.isCarbonMeta)).toBe(true);
    // .env is ignored by .gitignore so it should not appear in changes.
    expect(status.changes.some((c) => c.path === '.env')).toBe(false);

    const envDiff = await getGitDiffFile(dir, '.env');
    expect(envDiff.ok).toBe(true);
    expect(envDiff.content).not.toContain('secret');

    const commitRes = await commitGitChanges(
      dir,
      ['notes with space.txt', '.carbon/project.json', '.gitignore'],
      'Initial checkpoint',
    );
    expect(commitRes.ok).toBe(true);
    expect(commitRes.newCommitHash).toBeTruthy();

    // Modify tracked file + .carbon/project.json + create untracked file
    await fs.writeFile(path.join(dir, 'notes with space.txt'), 'hello v2\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"v":2}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'temp-new.txt'), 'delete me\n', 'utf-8');

    const diffRes = await getGitDiffFile(dir, 'notes with space.txt');
    expect(diffRes.ok).toBe(true);
    expect(diffRes.content).toContain('+hello v2');
    expect(diffRes.content).toContain('-hello v1');

    // Revert single Carbon metadata file signals reload
    const revertOne = await revertGitFiles(dir, ['.carbon/project.json']);
    expect(revertOne.ok).toBe(true);
    expect(revertOne.shouldReloadProject).toBe(true);
    expect(
      (await fs.readFile(path.join(dir, '.carbon', 'project.json'), 'utf-8')).replace(/\r\n/g, '\n'),
    ).toBe('{"v":1}\n');

    // Revert all remaining changes restores tracked file and deletes untracked file
    const revertAll = await revertAllGitChanges(dir);
    expect(revertAll.ok).toBe(true);
    expect(
      (await fs.readFile(path.join(dir, 'notes with space.txt'), 'utf-8')).replace(/\r\n/g, '\n'),
    ).toBe('hello v1\n');
    await expect(fs.access(path.join(dir, 'temp-new.txt'))).rejects.toThrow();
    // Ignored .env stays untouched
    expect(await fs.readFile(path.join(dir, '.env'), 'utf-8')).toContain('secret');
  });

  it('reverts renamed files back to their original path', async () => {
    const dir = await makeTempDir();
    await initGitRepo(dir);
    await setGitIdentity(dir, 'Carbon Tester', 'tester@example.com');
    await fs.writeFile(path.join(dir, 'old-name.txt'), 'original content\n', 'utf-8');
    await commitGitChanges(dir, ['old-name.txt'], 'Add old-name');

    await runRawGit(dir, ['mv', 'old-name.txt', 'new-name.txt']);
    const status = await getGitStatus(dir);
    const renamed = status.changes.find((c) => c.path === 'new-name.txt');
    expect(renamed?.status).toBe('renamed');
    expect(renamed?.oldPath).toBe('old-name.txt');

    const revertRes = await revertGitFiles(dir, ['new-name.txt']);
    expect(revertRes.ok).toBe(true);
    expect(
      (await fs.readFile(path.join(dir, 'old-name.txt'), 'utf-8')).replace(/\r\n/g, '\n'),
    ).toBe('original content\n');
    await expect(fs.access(path.join(dir, 'new-name.txt'))).rejects.toThrow();
  });

  it('performs non-destructive safe rollback across modify, add, delete, and binary PNG files', async () => {
    const dir = await makeTempDir();
    await initGitRepo(dir);
    await setGitIdentity(dir, 'Carbon Tester', 'tester@example.com');

    const pngV1 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
    const pngV2 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x09, 0x08, 0x07]);

    await fs.mkdir(path.join(dir, '.carbon'), { recursive: true });
    await fs.mkdir(path.join(dir, 'docs', 'designs'), { recursive: true });
    await fs.writeFile(path.join(dir, 'a.txt'), 'v1\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'keep.txt'), 'stay\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"step":1}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'docs', 'designs', 'home.png'), pngV1);
    await fs.writeFile(path.join(dir, '.env'), 'DB_PASSWORD="keep"\n', 'utf-8');

    const c1 = await commitGitChanges(
      dir,
      ['a.txt', 'keep.txt', '.carbon/project.json', 'docs/designs/home.png', '.gitignore', '.gitattributes'],
      'Checkpoint 1',
    );
    expect(c1.ok).toBe(true);

    // Commit 2: modify a.txt, delete keep.txt, add added-later.txt, update project.json and PNG
    await fs.writeFile(path.join(dir, 'a.txt'), 'v2\n', 'utf-8');
    await fs.unlink(path.join(dir, 'keep.txt'));
    await fs.writeFile(path.join(dir, 'added-later.txt'), 'new file\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"step":2}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'docs', 'designs', 'home.png'), pngV2);

    const c2 = await commitGitChanges(
      dir,
      ['a.txt', 'keep.txt', 'added-later.txt', '.carbon/project.json', 'docs/designs/home.png'],
      'Checkpoint 2',
    );
    expect(c2.ok).toBe(true);

    const logBefore = await getGitLog(dir, 10, 0);
    expect(logBefore.ok).toBe(true);
    expect(logBefore.commits).toHaveLength(2);
    const firstCommit = logBefore.commits[1];

    // Safe rollback to Commit 1 creates Commit 3 without erasing Commit 2
    const rollbackRes = await safeRollbackToCommit(dir, firstCommit.hash);
    expect(rollbackRes.ok).toBe(true);
    expect(rollbackRes.shouldReloadProject).toBe(true);

    expect((await fs.readFile(path.join(dir, 'a.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'v1\n',
    );
    expect((await fs.readFile(path.join(dir, 'keep.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'stay\n',
    );
    expect(
      (await fs.readFile(path.join(dir, '.carbon', 'project.json'), 'utf-8')).replace(/\r\n/g, '\n'),
    ).toBe('{"step":1}\n');
    expect(Buffer.compare(await fs.readFile(path.join(dir, 'docs', 'designs', 'home.png')), pngV1)).toBe(
      0,
    );
    await expect(fs.access(path.join(dir, 'added-later.txt'))).rejects.toThrow();
    expect(await fs.readFile(path.join(dir, '.env'), 'utf-8')).toContain('keep');

    const logAfter = await getGitLog(dir, 10, 0);
    expect(logAfter.ok).toBe(true);
    expect(logAfter.commits).toHaveLength(3);
    expect(logAfter.commits[0].message).toContain(`Rollback ke ${firstCommit.shortHash}`);
    expect(logAfter.commits[1].message).toBe('Checkpoint 2');
  });

  it('detects nested parent repo and blocks mutations', async () => {
    const parent = await makeTempDir();
    const child = path.join(parent, 'sub-project');
    await fs.mkdir(child, { recursive: true });
    await initGitRepo(parent);
    await setGitIdentity(parent, 'Parent', 'parent@example.com');
    await fs.writeFile(path.join(child, 'file.txt'), 'hi\n', 'utf-8');

    const status = await getGitStatus(child);
    expect(status.isRepo).toBe(true);
    expect(status.isNestedInParentRepo).toBe(true);

    const commitRes = await commitGitChanges(child, ['file.txt'], 'should block');
    expect(commitRes.ok).toBe(false);
    expect(commitRes.code).toBe('NESTED_REPO');

    const revertRes = await revertAllGitChanges(child);
    expect(revertRes.ok).toBe(false);
    expect(revertRes.code).toBe('NESTED_REPO');
  });

  it('validates remote URLs before configuring origin', async () => {
    const dir = await makeTempDir();
    await initGitRepo(dir);

    expect((await setGitRemote(dir, 'file:///tmp/evil')).ok).toBe(false);
    expect((await setGitRemote(dir, '-uorigin')).ok).toBe(false);
    expect((await setGitRemote(dir, 'https://user:pass@github.com/u/r.git')).ok).toBe(false);

    const okRes = await setGitRemote(dir, 'https://github.com/andrr64/demo.git');
    expect(okRes.ok).toBe(true);

    const status = await getGitStatus(dir);
    expect(status.remoteUrl).toBe('https://github.com/andrr64/demo.git');
  });

  it('ignores node_modules/dist/*.db on init, writes .gitattributes, and supports separating nested repo', async () => {
    const parent = await makeTempDir();
    const child = path.join(parent, 'child-app');
    await fs.mkdir(path.join(child, 'node_modules', 'pkg'), { recursive: true });
    await fs.mkdir(path.join(child, 'dist'), { recursive: true });
    await fs.writeFile(path.join(child, 'node_modules', 'pkg', 'index.js'), 'x', 'utf-8');
    await fs.writeFile(path.join(child, 'dist', 'bundle.js'), 'y', 'utf-8');
    await fs.writeFile(path.join(child, 'dev.db'), 'sqlite', 'utf-8');
    await fs.writeFile(path.join(child, 'debug.log'), 'log', 'utf-8');

    await initGitRepo(parent);
    expect((await initGitRepo(child, false)).code).toBe('NESTED_REPO');

    const separateRes = await initGitRepo(child, true);
    expect(separateRes.ok).toBe(true);

    const status = await getGitStatus(child);
    expect(status.isNestedInParentRepo).toBe(false);
    expect(status.changes.some((c) => c.path.startsWith('node_modules/'))).toBe(false);
    expect(status.changes.some((c) => c.path.startsWith('dist/'))).toBe(false);
    expect(status.changes.some((c) => c.path === 'dev.db')).toBe(false);
    expect(status.changes.some((c) => c.path === 'debug.log')).toBe(false);

    const attrs = await fs.readFile(path.join(child, '.gitattributes'), 'utf-8');
    expect(attrs).toContain('.carbon/history.jsonl merge=union');

    // Quick ignore works on normal untracked files and rejects .carbon/project.json
    await fs.writeFile(path.join(child, 'scratch.tmp'), 'tmp', 'utf-8');
    expect((await addToGitignore(child, '.carbon/project.json')).ok).toBe(false);
    expect((await addToGitignore(child, 'scratch.tmp')).ok).toBe(true);
    expect((await getGitStatus(child)).changes.some((c) => c.path === 'scratch.tmp')).toBe(false);
  });

  it('blocks commits when staged source diff contains an accidental secret token', async () => {
    const dir = await makeTempDir();
    await initGitRepo(dir);
    await setGitIdentity(dir, 'Carbon Tester', 'tester@example.com');
    const fakeToken = `ghp_${'z9y8x7w6v5'.repeat(3)}`;
    await fs.writeFile(path.join(dir, 'src.ts'), `export const key = "${fakeToken}";\n`, 'utf-8');

    const res = await commitGitChanges(dir, ['src.ts'], 'Oops commit token');
    expect(res.ok).toBe(false);
    expect(res.code).toBe('SECRET_CONTENT');
    expect(res.secretFindings?.[0]?.rule).toBe('GitHub Token');
    expect(res.message).not.toContain(fakeToken);
  });

  it('supports branch create/switch, stash push/pop, conflict resolution, and abort merge', async () => {
    const dir = await makeTempDir();
    await initGitRepo(dir);
    await setGitIdentity(dir, 'Carbon Tester', 'tester@example.com');
    await fs.mkdir(path.join(dir, '.carbon'), { recursive: true });
    await fs.mkdir(path.join(dir, 'docs', 'specs'), { recursive: true });
    await fs.writeFile(path.join(dir, 'app.txt'), 'base\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'del-test.txt'), 'to keep or drop\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"name":"base"}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'docs', 'specs', 'PRD.md'), '# Base\n', 'utf-8');
    await commitGitChanges(
      dir,
      [
        'app.txt',
        'del-test.txt',
        '.carbon/project.json',
        'docs/specs/PRD.md',
        '.gitignore',
        '.gitattributes',
      ],
      'Base',
    );

    // Dirty tree blocks switching, stash push cleans it, switch works, stash pop restores
    const branchRes = await createGitBranch(dir, 'feat/other');
    expect(branchRes.ok).toBe(true);
    await fs.writeFile(path.join(dir, 'app.txt'), 'feat\n', 'utf-8');
    await fs.unlink(path.join(dir, 'del-test.txt'));
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"name":"feat"}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'docs', 'specs', 'PRD.md'), '# Feat\n', 'utf-8');
    await commitGitChanges(
      dir,
      ['app.txt', 'del-test.txt', '.carbon/project.json', 'docs/specs/PRD.md'],
      'Feat changes',
    );

    await switchGitBranch(dir, 'main');
    await fs.writeFile(path.join(dir, 'wip.txt'), 'draft\n', 'utf-8');
    expect((await switchGitBranch(dir, 'feat/other')).code).toBe('DIRTY_WORKTREE');
    expect((await stashPushGit(dir, 'wip draft')).ok).toBe(true);
    expect((await switchGitBranch(dir, 'feat/other')).ok).toBe(true);
    expect((await switchGitBranch(dir, 'main')).ok).toBe(true);
    expect((await stashPopGit(dir)).ok).toBe(true);
    expect((await fs.readFile(path.join(dir, 'wip.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'draft\n',
    );
    await revertAllGitChanges(dir);

    // Main edits same files to induce UU + UD conflicts
    await fs.writeFile(path.join(dir, 'app.txt'), 'main-edit\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'del-test.txt'), 'main-keep-edit\n', 'utf-8');
    await fs.writeFile(path.join(dir, '.carbon', 'project.json'), '{"name":"main"}\n', 'utf-8');
    await fs.writeFile(path.join(dir, 'docs', 'specs', 'PRD.md'), '# Main\n', 'utf-8');
    await commitGitChanges(
      dir,
      ['app.txt', 'del-test.txt', '.carbon/project.json', 'docs/specs/PRD.md'],
      'Main changes',
    );

    await expect(runRawGit(dir, ['merge', 'feat/other'])).rejects.toThrow();
    const conflictStatus = await getGitStatus(dir);
    expect(conflictStatus.inMerge).toBe(true);
    expect(conflictStatus.hasConflicts).toBe(true);
    expect(conflictStatus.changes.find((c) => c.path === 'app.txt')?.conflictCode).toBe('UU');
    expect(conflictStatus.changes.find((c) => c.path === 'del-test.txt')?.conflictCode).toBe('UD');

    // Conflict preview exposes raw conflict markers
    const diff = await getGitDiffFile(dir, 'app.txt');
    expect(diff.content).toContain('<<<<<<<');

    // mark_resolved rejects unresolved conflict markers
    expect((await resolveGitConflict(dir, 'app.txt', 'mark_resolved')).code).toBe(
      'HAS_CONFLICT_MARKERS',
    );

    // Abort restores clean state
    expect((await abortMergeOrRebase(dir)).ok).toBe(true);
    expect((await getGitStatus(dir)).inMerge).toBe(false);

    // Merge again and resolve everything cleanly (including .carbon/project.json + auto docs stage)
    await expect(runRawGit(dir, ['merge', 'feat/other'])).rejects.toThrow();
    expect((await resolveGitConflict(dir, 'app.txt', 'theirs')).ok).toBe(true);
    expect((await resolveGitConflict(dir, 'del-test.txt', 'theirs')).ok).toBe(true);
    const jsonRes = await resolveGitConflict(dir, '.carbon/project.json', 'ours');
    expect(jsonRes.ok).toBe(true);
    expect(jsonRes.shouldReloadProject).toBe(true);
    expect((await stageResolvedCarbonDocs(dir)).ok).toBe(true);

    const readyStatus = await getGitStatus(dir);
    expect(readyStatus.hasConflicts).toBe(false);
    expect(readyStatus.inMerge).toBe(true);
    expect((await continueMergeCommit(dir)).ok).toBe(true);
    expect((await fs.readFile(path.join(dir, 'app.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'feat\n',
    );
    await expect(fs.access(path.join(dir, 'del-test.txt'))).rejects.toThrow();
  });

  it('handles fetch and pull (ff_only, diverged, and merge) against a local bare remote', async () => {
    const bare = await makeTempDir();
    const repoA = await makeTempDir();
    const repoB = await makeTempDir();
    await runRawGit(bare, ['init', '--bare', '-b', 'main']);

    await initGitRepo(repoA);
    await setGitIdentity(repoA, 'Dev A', 'a@example.com');
    await fs.writeFile(path.join(repoA, 'shared.txt'), 'line 1\n', 'utf-8');
    await commitGitChanges(repoA, ['shared.txt', '.gitignore', '.gitattributes'], 'Initial');
    await runRawGit(repoA, ['remote', 'add', 'origin', bare]);
    await runRawGit(repoA, ['push', '-u', 'origin', 'main']);

    await runRawGit(repoB, ['clone', bare, '.']);
    await setGitIdentity(repoB, 'Dev B', 'b@example.com');

    // Remote advances -> fetch reports behind=1, pull ff_only succeeds
    await fs.writeFile(path.join(repoB, 'shared.txt'), 'line 2\n', 'utf-8');
    await commitGitChanges(repoB, ['shared.txt'], 'Remote commit');
    await runRawGit(repoB, ['push', 'origin', 'main']);

    expect((await fetchGitRepo(repoA)).ok).toBe(true);
    expect((await getGitStatus(repoA)).behind).toBe(1);
    expect((await pullGitRepo(repoA, 'ff_only')).ok).toBe(true);
    expect((await fs.readFile(path.join(repoA, 'shared.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'line 2\n',
    );

    // Diverged edits on different files -> ff_only returns DIVERGED, merge succeeds
    await fs.writeFile(path.join(repoA, 'a-only.txt'), 'a\n', 'utf-8');
    await commitGitChanges(repoA, ['a-only.txt'], 'A commit');
    await fs.writeFile(path.join(repoB, 'b-only.txt'), 'b\n', 'utf-8');
    await commitGitChanges(repoB, ['b-only.txt'], 'B commit');
    await runRawGit(repoB, ['push', 'origin', 'main']);

    expect((await pullGitRepo(repoA, 'ff_only')).code).toBe('DIVERGED');
    expect((await pullGitRepo(repoA, 'merge')).ok).toBe(true);
    expect((await fs.readFile(path.join(repoA, 'b-only.txt'), 'utf-8')).replace(/\r\n/g, '\n')).toBe(
      'b\n',
    );
  });
});
