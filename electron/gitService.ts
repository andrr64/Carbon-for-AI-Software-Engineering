import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  appendGitignorePattern,
  ensureGitattributesDefaults,
  ensureGitignoreProjectDefaults,
} from '../src/shared/envConfig';
import {
  formatGitErrorMessage,
  hasConflictMarkers,
  isCarbonMetadataPath,
  isSafeRelativeGitPath,
  isSensitiveGitPath,
  isValidBranchName,
  isValidCommitHash,
  normalizeGitRelPath,
  redactGitSecrets,
  scanDiffForSecrets,
  validateRemoteUrl,
} from '../src/shared/gitSafety';
import type {
  GitActionResult,
  GitBranchInfo,
  GitCommitEntry,
  GitConflictCode,
  GitDiffResult,
  GitFileChange,
  GitFileStatusKind,
  GitLogResult,
  GitRepoStatus,
  GitStashEntry,
} from '../src/shared/types';
import { assertNoSymlinkEscape, isWithinDirectory, writeFileAtomic } from './projectFs';

const LOCAL_TIMEOUT_MS = 15_000;
const NETWORK_TIMEOUT_MS = 60_000;
const MAX_BUFFER_BYTES = 5 * 1024 * 1024;
const MAX_DIFF_BYTES = 150_000;
const MAX_DIFF_LINES = 1_000;
const PATH_CHUNK_SIZE = 50;
const MAX_COMMIT_SUBJECT = 200;
const MAX_COMMIT_BODY = 4_000;
const MAX_IDENTITY_FIELD = 120;

interface ExecGitResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  enoent: boolean;
  timedOut: boolean;
}

function runGit(
  cwd: string,
  args: string[],
  timeoutMs = LOCAL_TIMEOUT_MS,
): Promise<ExecGitResult> {
  return new Promise((resolve) => {
    execFile(
      'git',
      args,
      {
        cwd,
        shell: false,
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: MAX_BUFFER_BYTES,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GCM_INTERACTIVE: 'never',
          LC_ALL: 'C',
        },
      },
      (err, stdout, stderr) => {
        if (!err) {
          resolve({
            ok: true,
            stdout: stdout ?? '',
            stderr: stderr ?? '',
            exitCode: 0,
            enoent: false,
            timedOut: false,
          });
          return;
        }
        const execErr = err as NodeJS.ErrnoException & { killed?: boolean; code?: string | number };
        const enoent = execErr.code === 'ENOENT';
        const timedOut = Boolean(execErr.killed) || execErr.code === 'ETIMEDOUT';
        const exitCode = typeof execErr.code === 'number' ? execErr.code : null;
        resolve({
          ok: false,
          stdout: stdout ?? '',
          stderr: (stderr || execErr.message || '').toString(),
          exitCode,
          enoent,
          timedOut,
        });
      },
    );
  });
}

function normalizePathForCompare(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function resolveRealOrAbs(p: string): Promise<string> {
  try {
    return await fs.realpath(p);
  } catch {
    return path.resolve(p);
  }
}

function chunkItems<T>(items: T[], size = PATH_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function parseBranchHeader(headerLine: string): {
  branch: string;
  isDetached: boolean;
  hasUnbornHead: boolean;
  ahead: number;
  behind: number;
} {
  const raw = headerLine.replace(/^##\s*/, '').trim();
  if (!raw || raw.startsWith('HEAD (no branch)')) {
    return { branch: 'DETACHED', isDetached: true, hasUnbornHead: false, ahead: 0, behind: 0 };
  }

  const unbornMatch = raw.match(/^(?:No commits yet on|Initial commit on)\s+(.+)$/i);
  if (unbornMatch) {
    return {
      branch: unbornMatch[1].trim(),
      isDetached: false,
      hasUnbornHead: true,
      ahead: 0,
      behind: 0,
    };
  }

  let branchPart = raw;
  let ahead = 0;
  let behind = 0;

  const bracketMatch = raw.match(/\[([^\]]+)\]$/);
  if (bracketMatch) {
    branchPart = raw.slice(0, bracketMatch.index).trim();
    const meta = bracketMatch[1];
    const aheadMatch = meta.match(/ahead\s+(\d+)/i);
    const behindMatch = meta.match(/behind\s+(\d+)/i);
    if (aheadMatch) ahead = Number(aheadMatch[1]);
    if (behindMatch) behind = Number(behindMatch[1]);
  }

  const dotsIdx = branchPart.indexOf('...');
  const branch = (dotsIdx !== -1 ? branchPart.slice(0, dotsIdx) : branchPart).trim() || 'main';
  return { branch, isDetached: false, hasUnbornHead: false, ahead, behind };
}

function mapPorcelainStatus(x: string, y: string): GitFileStatusKind {
  if (x === '?' && y === '?') return 'untracked';
  if (x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D')) {
    return 'conflicted';
  }
  if (x === 'R' || y === 'R' || x === 'C' || y === 'C') return 'renamed';
  if (x === 'A' || y === 'A') return 'added';
  if (x === 'D' || y === 'D') return 'deleted';
  return 'modified';
}

const VALID_CONFLICT_CODES = new Set<GitConflictCode>(['UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD']);
const CARBON_GENERATED_DOCS = new Set([
  'AGENTS.md',
  'GEMINI.md',
  'docs/specs/PRD.md',
  'docs/specs/DESIGN_SYSTEM.md',
  'docs/specs/ARCHITECTURE.md',
  'docs/specs/SCHEMA.md',
  'docs/specs/HISTORY.md',
]);

async function detectMergeRebaseState(folderPath: string): Promise<{
  inMerge: boolean;
  inRebase: boolean;
}> {
  const res = await runGit(folderPath, ['rev-parse', '--git-dir']);
  if (!res.ok) return { inMerge: false, inRebase: false };
  const raw = res.stdout.trim();
  if (!raw) return { inMerge: false, inRebase: false };
  const gitDir = path.isAbsolute(raw) ? raw : path.resolve(folderPath, raw);
  const [mergeHead, rebaseMerge, rebaseApply] = await Promise.all([
    fs.stat(path.join(gitDir, 'MERGE_HEAD')).catch(() => null),
    fs.stat(path.join(gitDir, 'rebase-merge')).catch(() => null),
    fs.stat(path.join(gitDir, 'rebase-apply')).catch(() => null),
  ]);
  return {
    inMerge: Boolean(mergeHead),
    inRebase: Boolean(rebaseMerge || rebaseApply),
  };
}

async function listLocalBranchesRaw(folderPath: string): Promise<GitBranchInfo[]> {
  const res = await runGit(folderPath, ['branch', '--format=%(refname:short)%x1f%(HEAD)']);
  if (!res.ok) return [];
  const branches: GitBranchInfo[] = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [name, headFlag] = trimmed.split('\x1f');
    if (!name) continue;
    branches.push({ name, isCurrent: headFlag?.trim() === '*' });
  }
  return branches;
}

async function getStashCount(folderPath: string): Promise<number> {
  const res = await runGit(folderPath, ['stash', 'list', '--format=%gd']);
  if (!res.ok) return 0;
  return res.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;
}

function parsePorcelainZ(stdout: string): {
  header: ReturnType<typeof parseBranchHeader>;
  changes: GitFileChange[];
  hasConflicts: boolean;
} {
  const tokens = stdout.split('\0');
  let header = { branch: 'main', isDetached: false, hasUnbornHead: false, ahead: 0, behind: 0 };
  const changes: GitFileChange[] = [];
  let hasConflicts = false;

  let i = 0;
  if (tokens[0]?.startsWith('## ')) {
    header = parseBranchHeader(tokens[0]);
    i = 1;
  }

  while (i < tokens.length) {
    const entry = tokens[i];
    i += 1;
    if (!entry || entry.length < 4) continue;

    const x = entry[0];
    const y = entry[1];
    const rawPath = entry.slice(3);
    const relPath = normalizeGitRelPath(rawPath);
    let oldPath: string | undefined;

    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') {
      const orig = tokens[i];
      i += 1;
      if (orig) oldPath = normalizeGitRelPath(orig);
    }

    const status = mapPorcelainStatus(x, y);
    let conflictCode: GitConflictCode | undefined;
    if (status === 'conflicted') {
      hasConflicts = true;
      const xy = `${x}${y}`;
      conflictCode = VALID_CONFLICT_CODES.has(xy as GitConflictCode)
        ? (xy as GitConflictCode)
        : 'UU';
    }
    const staged = x !== ' ' && x !== '?';

    changes.push({
      path: relPath,
      ...(oldPath ? { oldPath } : {}),
      status,
      ...(conflictCode ? { conflictCode } : {}),
      staged,
      isCarbonMeta: isCarbonMetadataPath(relPath) || (oldPath ? isCarbonMetadataPath(oldPath) : false),
      isSensitive: isSensitiveGitPath(relPath),
    });
  }

  return { header, changes, hasConflicts };
}

async function readGitConfigValue(folderPath: string, key: string): Promise<string | undefined> {
  const res = await runGit(folderPath, ['config', '--get', key]);
  if (!res.ok) return undefined;
  const val = res.stdout.trim();
  return val || undefined;
}

async function ensureRepoWritable(folderPath: string): Promise<
  | { ok: true; status: GitRepoStatus }
  | { ok: false; result: GitActionResult }
> {
  const status = await getGitStatus(folderPath);
  if (!status.installed) {
    return {
      ok: false,
      result: {
        ok: false,
        code: 'GIT_MISSING',
        message: 'Git belum terinstal atau tidak ditemukan di PATH sistem.',
      },
    };
  }
  if (!status.isRepo) {
    return {
      ok: false,
      result: {
        ok: false,
        code: 'NOT_REPO',
        message: 'Folder proyek ini belum menjadi repositori Git.',
      },
    };
  }
  if (status.isNestedInParentRepo) {
    return {
      ok: false,
      result: {
        ok: false,
        code: 'NESTED_REPO',
        message:
          'Folder proyek ini berada di dalam repositori Git lain (parent repo). Inisialisasi repo Git tersendiri di folder ini agar file di luar proyek tidak ikut berubah.',
      },
    };
  }
  return { ok: true, status };
}

async function assertSafeProjectPaths(
  folderPath: string,
  paths: string[],
): Promise<{ ok: true; normalized: string[] } | { ok: false; message: string }> {
  if (!Array.isArray(paths) || paths.length === 0) {
    return { ok: false, message: 'Pilih minimal satu file.' };
  }
  const rootResolved = path.resolve(folderPath);
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const raw of paths) {
    if (!isSafeRelativeGitPath(raw)) {
      return { ok: false, message: `Path file tidak valid: ${String(raw)}` };
    }
    const clean = normalizeGitRelPath(raw);
    if (seen.has(clean)) continue;
    seen.add(clean);

    const targetAbs = path.resolve(rootResolved, clean);
    if (!isWithinDirectory(rootResolved, targetAbs)) {
      return { ok: false, message: `Akses file di luar folder proyek ditolak: ${clean}` };
    }
    try {
      await assertNoSymlinkEscape(rootResolved, targetAbs);
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : `Akses symlink ditolak: ${clean}`,
      };
    }
    normalized.push(clean);
  }

  return { ok: true, normalized };
}

export async function getGitStatus(folderPath: string): Promise<GitRepoStatus> {
  const versionRes = await runGit(folderPath, ['--version']);
  if (versionRes.enoent) {
    return {
      installed: false,
      isRepo: false,
      isNestedInParentRepo: false,
      branch: '',
      isDetached: false,
      hasUnbornHead: false,
      hasConflicts: false,
      inMerge: false,
      inRebase: false,
      stashCount: 0,
      branches: [],
      ahead: 0,
      behind: 0,
      changes: [],
    };
  }
  const gitVersion = versionRes.ok
    ? versionRes.stdout.trim().replace(/^git version\s+/i, '')
    : undefined;

  const topRes = await runGit(folderPath, ['rev-parse', '--show-toplevel']);
  if (!topRes.ok) {
    return {
      installed: true,
      gitVersion,
      isRepo: false,
      isNestedInParentRepo: false,
      branch: '',
      isDetached: false,
      hasUnbornHead: false,
      hasConflicts: false,
      inMerge: false,
      inRebase: false,
      stashCount: 0,
      branches: [],
      ahead: 0,
      behind: 0,
      changes: [],
    };
  }

  const topLevel = topRes.stdout.trim();
  const realFolder = await resolveRealOrAbs(folderPath);
  const realTop = await resolveRealOrAbs(topLevel);
  const isNestedInParentRepo =
    normalizePathForCompare(realFolder) !== normalizePathForCompare(realTop);

  const [statusRes, remoteRes, userName, userEmail, mergeRebase, stashCount, branchList] =
    await Promise.all([
      runGit(folderPath, ['status', '--porcelain=v1', '-z', '--branch', '-uall']),
      runGit(folderPath, ['remote', 'get-url', 'origin']),
      readGitConfigValue(folderPath, 'user.name'),
      readGitConfigValue(folderPath, 'user.email'),
      detectMergeRebaseState(folderPath),
      getStashCount(folderPath),
      listLocalBranchesRaw(folderPath),
    ]);

  if (!statusRes.ok) {
    const formatted = formatGitErrorMessage(statusRes.stderr);
    return {
      installed: true,
      gitVersion,
      isRepo: true,
      isNestedInParentRepo,
      topLevel,
      branch: '',
      isDetached: false,
      hasUnbornHead: false,
      hasConflicts: false,
      inMerge: mergeRebase.inMerge,
      inRebase: mergeRebase.inRebase,
      stashCount,
      branches: branchList.map((b) => b.name),
      ahead: 0,
      behind: 0,
      userName,
      userEmail,
      changes: [],
      error: formatted.message,
    };
  }

  const parsed = parsePorcelainZ(statusRes.stdout);
  const remoteUrl = remoteRes.ok ? redactGitSecrets(remoteRes.stdout.trim()) : undefined;

  return {
    installed: true,
    gitVersion,
    isRepo: true,
    isNestedInParentRepo,
    topLevel,
    branch: parsed.header.branch,
    isDetached: parsed.header.isDetached,
    hasUnbornHead: parsed.header.hasUnbornHead,
    hasConflicts: parsed.hasConflicts,
    inMerge: mergeRebase.inMerge,
    inRebase: mergeRebase.inRebase,
    stashCount,
    branches: branchList.map((b) => b.name),
    ...(remoteUrl ? { remoteName: 'origin', remoteUrl } : {}),
    ahead: parsed.header.ahead,
    behind: parsed.header.behind,
    userName,
    userEmail,
    changes: parsed.changes,
  };
}

export async function initGitRepo(
  folderPath: string,
  allowNested = false,
): Promise<GitActionResult> {
  const status = await getGitStatus(folderPath);
  if (!status.installed) {
    return {
      ok: false,
      code: 'GIT_MISSING',
      message: 'Git belum terinstal atau tidak ditemukan di PATH sistem.',
    };
  }
  if (status.isRepo && status.isNestedInParentRepo && !allowNested) {
    return {
      ok: false,
      code: 'NESTED_REPO',
      message:
        'Folder proyek berada di dalam repositori Git lain. Konfirmasi pemisahan terlebih dahulu sebelum membuat repo Git tersendiri.',
    };
  }

  const rootResolved = path.resolve(folderPath);
  const gitignorePath = path.join(rootResolved, '.gitignore');
  const gitattributesPath = path.join(rootResolved, '.gitattributes');
  try {
    await assertNoSymlinkEscape(rootResolved, gitignorePath);
    const existingIgnore = await fs.readFile(gitignorePath, 'utf-8').catch(() => null);
    const nextIgnore = ensureGitignoreProjectDefaults(existingIgnore);
    if (nextIgnore && nextIgnore !== existingIgnore) {
      await writeFileAtomic(gitignorePath, nextIgnore);
    }

    await assertNoSymlinkEscape(rootResolved, gitattributesPath);
    const existingAttrs = await fs.readFile(gitattributesPath, 'utf-8').catch(() => null);
    const nextAttrs = ensureGitattributesDefaults(existingAttrs);
    if (nextAttrs && nextAttrs !== existingAttrs) {
      await writeFileAtomic(gitattributesPath, nextAttrs);
    }
  } catch (err) {
    return {
      ok: false,
      code: 'ERROR',
      message:
        err instanceof Error
          ? `Gagal memperbarui .gitignore/.gitattributes: ${err.message}`
          : 'Gagal memperbarui .gitignore/.gitattributes.',
    };
  }

  let initRes = await runGit(folderPath, ['init', '-b', 'main']);
  if (!initRes.ok) {
    initRes = await runGit(folderPath, ['init']);
  }
  if (!initRes.ok) {
    const formatted = formatGitErrorMessage(initRes.stderr);
    return { ok: false, ...formatted };
  }

  return {
    ok: true,
    message:
      'Repositori Git berhasil dimulai. .gitignore (.env, node_modules, dist, *.db) dan .gitattributes sudah disiapkan.',
  };
}

export async function setGitIdentity(
  folderPath: string,
  name: string,
  email: string,
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;

  const cleanName = typeof name === 'string' ? name.replace(/[\x00-\x1f\x7f]+/g, '').trim() : '';
  const cleanEmail = typeof email === 'string' ? email.replace(/[\x00-\x1f\x7f]+/g, '').trim() : '';
  if (!cleanName || cleanName.length > MAX_IDENTITY_FIELD) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Nama penulis Git tidak valid.' };
  }
  if (!cleanEmail || cleanEmail.length > MAX_IDENTITY_FIELD || !cleanEmail.includes('@')) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Email penulis Git tidak valid.' };
  }

  const nameRes = await runGit(folderPath, ['config', '--local', 'user.name', cleanName]);
  if (!nameRes.ok) return { ok: false, ...formatGitErrorMessage(nameRes.stderr) };
  const emailRes = await runGit(folderPath, ['config', '--local', 'user.email', cleanEmail]);
  if (!emailRes.ok) return { ok: false, ...formatGitErrorMessage(emailRes.stderr) };

  return {
    ok: true,
    message: `Identitas penulis disimpan: ${cleanName} <${cleanEmail}>.`,
  };
}

export async function setGitRemote(folderPath: string, rawUrl: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;

  const validated = validateRemoteUrl(rawUrl);
  if (!validated.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: validated.reason };
  }

  const existing = await runGit(folderPath, ['remote', 'get-url', 'origin']);
  const res = existing.ok
    ? await runGit(folderPath, ['remote', 'set-url', 'origin', '--', validated.url])
    : await runGit(folderPath, ['remote', 'add', 'origin', '--', validated.url]);

  if (!res.ok) {
    return { ok: false, ...formatGitErrorMessage(res.stderr) };
  }

  return {
    ok: true,
    message: `Remote origin terhubung ke ${redactGitSecrets(validated.url)}.`,
  };
}

function truncateDiff(raw: string): { content: string; truncated: boolean } {
  let truncated = false;
  let content = raw;
  if (content.length > MAX_DIFF_BYTES) {
    content = content.slice(0, MAX_DIFF_BYTES);
    truncated = true;
  }
  const lines = content.split(/\r?\n/);
  if (lines.length > MAX_DIFF_LINES) {
    content = lines.slice(0, MAX_DIFF_LINES).join('\n');
    truncated = true;
  }
  return { content, truncated };
}

export async function getGitDiffFile(folderPath: string, relPath: string): Promise<GitDiffResult> {
  const safeCheck = await assertSafeProjectPaths(folderPath, [relPath]);
  if (!safeCheck.ok) {
    return { ok: false, path: relPath, content: '', truncated: false, isBinary: false, error: safeCheck.message };
  }
  const cleanPath = safeCheck.normalized[0];
  const status = await getGitStatus(folderPath);
  if (!status.installed || !status.isRepo) {
    return {
      ok: false,
      path: cleanPath,
      content: '',
      truncated: false,
      isBinary: false,
      error: 'Repositori Git belum aktif.',
    };
  }

  if (isSensitiveGitPath(cleanPath)) {
    return {
      ok: true,
      path: cleanPath,
      content:
        'Isi file sensitif disembunyikan demi keamanan. Jangan commit file ini ke Git.',
      truncated: false,
      isBinary: false,
    };
  }

  const entry = status.changes.find((c) => c.path === cleanPath);
  if (entry?.status === 'untracked' || entry?.status === 'conflicted') {
    const absPath = path.resolve(folderPath, cleanPath);
    try {
      const buf = await fs.readFile(absPath);
      const sample = buf.subarray(0, 4096);
      if (sample.includes(0)) {
        return { ok: true, path: cleanPath, content: '', truncated: false, isBinary: true };
      }
      const text = buf.subarray(0, MAX_DIFF_BYTES).toString('utf8');
      const rawLines = text.split(/\r?\n/);
      const formatted =
        entry.status === 'conflicted'
          ? text
          : [
              `--- /dev/null`,
              `+++ b/${cleanPath}`,
              `@@ -0,0 +1,${rawLines.length} @@`,
              ...rawLines.map((line) => `+${line}`),
            ].join('\n');
      const { content, truncated } = truncateDiff(formatted);
      return {
        ok: true,
        path: cleanPath,
        content,
        truncated: truncated || buf.length > MAX_DIFF_BYTES,
        isBinary: false,
      };
    } catch (err) {
      return {
        ok: false,
        path: cleanPath,
        content: '',
        truncated: false,
        isBinary: false,
        error:
          entry.status === 'conflicted'
            ? 'File konflik telah dihapus pada sisi lokal. Pilih Versi Saya atau Versi Remote untuk menyelesaikannya.'
            : err instanceof Error
              ? err.message
              : 'Gagal membaca file baru.',
      };
    }
  }

  const primaryArgs = status.hasUnbornHead
    ? ['diff', '--no-color', '--cached', '--', cleanPath]
    : ['diff', '--no-color', 'HEAD', '--', cleanPath];
  const res = await runGit(folderPath, primaryArgs);
  if (!res.ok) {
    return {
      ok: false,
      path: cleanPath,
      content: '',
      truncated: false,
      isBinary: false,
      error: formatGitErrorMessage(res.stderr).message,
    };
  }

  let rawDiff = res.stdout;
  if (!rawDiff.trim() && entry?.staged && !status.hasUnbornHead) {
    const cachedRes = await runGit(folderPath, ['diff', '--no-color', '--cached', '--', cleanPath]);
    if (cachedRes.ok) rawDiff = cachedRes.stdout;
  }

  if (/^Binary files .* differ$/m.test(rawDiff) || rawDiff.includes('GIT binary patch')) {
    return { ok: true, path: cleanPath, content: '', truncated: false, isBinary: true };
  }

  const { content, truncated } = truncateDiff(rawDiff);
  return { ok: true, path: cleanPath, content, truncated, isBinary: false };
}

export async function commitGitChanges(
  folderPath: string,
  paths: string[],
  message: string,
  description?: string,
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasConflicts) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Terdapat merge conflict. Selesaikan konflik sebelum melakukan commit.',
    };
  }

  const subject = typeof message === 'string' ? message.replace(/\0/g, '').trim() : '';
  if (!subject) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Pesan commit tidak boleh kosong.' };
  }
  if (subject.length > MAX_COMMIT_SUBJECT) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: `Judul commit maksimal ${MAX_COMMIT_SUBJECT} karakter.`,
    };
  }
  const body =
    typeof description === 'string' ? description.replace(/\0/g, '').trim().slice(0, MAX_COMMIT_BODY) : '';

  const safePaths = await assertSafeProjectPaths(folderPath, paths);
  if (!safePaths.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: safePaths.message };
  }

  const sensitiveFiles = safePaths.normalized.filter((p) => isSensitiveGitPath(p));
  if (sensitiveFiles.length > 0) {
    return {
      ok: false,
      code: 'SENSITIVE_FILE',
      sensitiveFiles,
      message: `Commit diblokir karena file sensitif tercentang: ${sensitiveFiles.join(', ')}. Hapus centang file tersebut dan tambahkan ke .gitignore.`,
    };
  }

  if (!status.userName || !status.userEmail) {
    return {
      ok: false,
      code: 'IDENTITY_MISSING',
      message: 'Atur nama dan email penulis Git terlebih dahulu sebelum membuat commit.',
    };
  }

  // Clear any pre-existing index entries so the commit matches the exact UI checkbox selection.
  if (status.hasUnbornHead) {
    await runGit(folderPath, ['rm', '--cached', '-r', '-q', '--ignore-unmatch', '--', '.']);
  } else {
    const resetRes = await runGit(folderPath, ['reset', '-q']);
    if (!resetRes.ok) {
      return { ok: false, ...formatGitErrorMessage(resetRes.stderr) };
    }
  }

  const changeByPath = new Map(status.changes.map((c) => [c.path, c]));
  const addTargets: string[] = [];
  for (const p of safePaths.normalized) {
    addTargets.push(p);
    const meta = changeByPath.get(p);
    if (meta?.oldPath && isSafeRelativeGitPath(meta.oldPath)) {
      addTargets.push(meta.oldPath);
    }
  }

  for (const chunk of chunkItems(addTargets)) {
    const addRes = await runGit(folderPath, ['add', '-A', '--', ...chunk]);
    if (!addRes.ok) {
      return { ok: false, ...formatGitErrorMessage(addRes.stderr) };
    }
  }

  const stagedCheck = await runGit(folderPath, ['diff', '--cached', '--quiet']);
  if (stagedCheck.ok) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Tidak ada perubahan baru pada file yang dipilih untuk di-commit.',
    };
  }

  // Scan staged added lines for accidental secrets before committing.
  const stagedDiffRes = await runGit(folderPath, ['diff', '--no-color', '--cached', '-U0']);
  if (stagedDiffRes.ok && stagedDiffRes.stdout) {
    const secretFindings = scanDiffForSecrets('', stagedDiffRes.stdout);
    if (secretFindings.length > 0) {
      if (status.hasUnbornHead) {
        await runGit(folderPath, ['rm', '--cached', '-r', '-q', '--ignore-unmatch', '--', '.']);
      } else {
        await runGit(folderPath, ['reset', '-q']);
      }
      const summary = secretFindings
        .slice(0, 5)
        .map((f) => `${f.path}:${f.line} (${f.rule})`)
        .join(', ');
      return {
        ok: false,
        code: 'SECRET_CONTENT',
        secretFindings,
        message: `Commit diblokir karena terdeteksi pola kredensial/secret pada: ${summary}. Pindahkan ke file .env sebelum commit.`,
      };
    }
  }

  const commitArgs = ['commit', `--message=${subject}`];
  if (body) {
    commitArgs.push(`--message=${body}`);
  }
  const commitRes = await runGit(folderPath, commitArgs);
  if (!commitRes.ok) {
    return { ok: false, ...formatGitErrorMessage(commitRes.stderr) };
  }

  const hashRes = await runGit(folderPath, ['rev-parse', '--short', 'HEAD']);
  const shortHash = hashRes.ok ? hashRes.stdout.trim() : undefined;

  return {
    ok: true,
    newCommitHash: shortHash,
    message: shortHash
      ? `Checkpoint tersimpan (${shortHash}): ${subject}`
      : `Checkpoint tersimpan: ${subject}`,
  };
}

export async function revertGitFiles(
  folderPath: string,
  paths: string[],
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  const safePaths = await assertSafeProjectPaths(folderPath, paths);
  if (!safePaths.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: safePaths.message };
  }

  const changeByPath = new Map(status.changes.map((c) => [c.path, c]));
  const untrackedToRemove: string[] = [];
  const addedToRemove: string[] = [];
  const trackedToRestore: string[] = [];
  const seenTracked = new Set<string>();
  const seenAdded = new Set<string>();

  for (const p of safePaths.normalized) {
    const meta = changeByPath.get(p);
    if (!meta) continue;
    if (meta.status === 'untracked') {
      untrackedToRemove.push(p);
    } else if (status.hasUnbornHead || meta.status === 'added') {
      if (!seenAdded.has(p)) {
        seenAdded.add(p);
        addedToRemove.push(p);
      }
    } else if (meta.status === 'renamed') {
      if (!seenAdded.has(p)) {
        seenAdded.add(p);
        addedToRemove.push(p);
      }
      if (meta.oldPath && isSafeRelativeGitPath(meta.oldPath) && !seenTracked.has(meta.oldPath)) {
        seenTracked.add(meta.oldPath);
        trackedToRestore.push(meta.oldPath);
      }
    } else if (!seenTracked.has(p)) {
      seenTracked.add(p);
      trackedToRestore.push(p);
    }
  }

  if (trackedToRestore.length > 0) {
    for (const chunk of chunkItems(trackedToRestore)) {
      const restoreRes = await runGit(folderPath, [
        'restore',
        '--staged',
        '--worktree',
        '--source=HEAD',
        '--',
        ...chunk,
      ]);
      if (!restoreRes.ok) {
        // Fallback for older Git (<2.23)
        await runGit(folderPath, ['reset', '-q', 'HEAD', '--', ...chunk]);
        const checkoutRes = await runGit(folderPath, ['checkout', 'HEAD', '--', ...chunk]);
        if (!checkoutRes.ok) {
          return { ok: false, ...formatGitErrorMessage(checkoutRes.stderr) };
        }
      }
    }
  }

  const rootResolved = path.resolve(folderPath);
  if (addedToRemove.length > 0) {
    for (const chunk of chunkItems(addedToRemove)) {
      await runGit(folderPath, ['rm', '-f', '-q', '--ignore-unmatch', '--', ...chunk]);
    }
    for (const p of addedToRemove) {
      const targetAbs = path.resolve(rootResolved, p);
      if (!isWithinDirectory(rootResolved, targetAbs)) continue;
      await assertNoSymlinkEscape(rootResolved, targetAbs);
      await fs.unlink(targetAbs).catch(() => undefined);
    }
  }

  for (const p of untrackedToRemove) {
    const targetAbs = path.resolve(rootResolved, p);
    if (!isWithinDirectory(rootResolved, targetAbs)) continue;
    await assertNoSymlinkEscape(rootResolved, targetAbs);
    await fs.unlink(targetAbs).catch(() => undefined);
  }

  const shouldReloadProject = safePaths.normalized.some(
    (p) => p.startsWith('.carbon/') || p.startsWith('.vcm/'),
  );

  return {
    ok: true,
    shouldReloadProject,
    message: `${safePaths.normalized.length} perubahan berhasil dibatalkan.`,
  };
}

export async function revertAllGitChanges(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const allPaths = check.status.changes.map((c) => c.path);
  if (allPaths.length === 0) {
    return { ok: true, shouldReloadProject: false, message: 'Tidak ada perubahan untuk dibatalkan.' };
  }
  return revertGitFiles(folderPath, allPaths);
}

export async function pushGitRepo(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasUnbornHead) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Buat minimal satu commit terlebih dahulu sebelum push.',
    };
  }
  if (status.isDetached) {
    return {
      ok: false,
      code: 'DETACHED_HEAD',
      message: 'Branch sedang berada di mode detached HEAD. Pindah ke branch utama sebelum push.',
    };
  }
  if (!status.remoteUrl) {
    return {
      ok: false,
      code: 'NO_REMOTE',
      message: 'Remote origin belum diatur. Tambahkan URL repositori remote terlebih dahulu.',
    };
  }

  const upstreamRes = await runGit(folderPath, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  const pushArgs = upstreamRes.ok ? ['push'] : ['push', '-u', 'origin', status.branch];
  const pushRes = await runGit(folderPath, pushArgs, NETWORK_TIMEOUT_MS);

  if (!pushRes.ok) {
    return { ok: false, ...formatGitErrorMessage(pushRes.stderr) };
  }

  return {
    ok: true,
    message: `Berhasil dikirim ke origin/${status.branch}.`,
  };
}

export async function getGitLog(
  folderPath: string,
  limit = 30,
  offset = 0,
): Promise<GitLogResult> {
  const status = await getGitStatus(folderPath);
  if (!status.installed || !status.isRepo) {
    return { ok: false, commits: [], hasMore: false, error: 'Repositori Git belum aktif.' };
  }
  if (status.hasUnbornHead) {
    return { ok: true, commits: [], hasMore: false };
  }

  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));

  const logRes = await runGit(folderPath, [
    'log',
    `--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s%x1e`,
    '-n',
    String(safeLimit + 1),
    '--skip',
    String(safeOffset),
  ]);

  if (!logRes.ok) {
    return {
      ok: false,
      commits: [],
      hasMore: false,
      error: formatGitErrorMessage(logRes.stderr).message,
    };
  }

  const headRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const headHash = headRes.ok ? headRes.stdout.trim() : '';

  const unpushedHashes = new Set<string>();
  const upstreamRes = await runGit(folderPath, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (upstreamRes.ok) {
    const revRes = await runGit(folderPath, ['rev-list', '@{u}..HEAD']);
    if (revRes.ok) {
      for (const line of revRes.stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) unpushedHashes.add(trimmed);
      }
    }
  }
  const markAllUnpushed = !upstreamRes.ok;

  const records = logRes.stdout
    .split('\x1e')
    .map((r) => r.trim())
    .filter(Boolean);

  const hasMore = records.length > safeLimit;
  const slice = hasMore ? records.slice(0, safeLimit) : records;
  const commits: GitCommitEntry[] = [];

  for (const record of slice) {
    const [hash, shortHash, author, date, message] = record.split('\x1f');
    if (!hash || !shortHash) continue;
    commits.push({
      hash,
      shortHash,
      author: author ?? '',
      date: date ?? '',
      message: message ?? '',
      isHead: hash === headHash,
      isUnpushed: markAllUnpushed || unpushedHashes.has(hash),
    });
  }

  return { ok: true, commits, hasMore };
}

export async function safeRollbackToCommit(
  folderPath: string,
  targetHash: string,
): Promise<GitActionResult> {
  if (!isValidCommitHash(targetHash)) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Hash commit tidak valid.' };
  }

  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasUnbornHead) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Belum ada commit untuk di-rollback.' };
  }
  if (status.hasConflicts) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan merge conflict terlebih dahulu sebelum rollback.',
    };
  }
  if (status.changes.length > 0) {
    return {
      ok: false,
      code: 'DIRTY_WORKTREE',
      message:
        'Masih ada perubahan yang belum disimpan. Commit atau batalkan perubahan dulu sebelum rollback.',
    };
  }
  if (!status.userName || !status.userEmail) {
    return {
      ok: false,
      code: 'IDENTITY_MISSING',
      message: 'Atur nama dan email penulis Git terlebih dahulu sebelum rollback.',
    };
  }

  const verifyTarget = await runGit(folderPath, ['rev-parse', '--verify', `${targetHash}^{commit}`]);
  if (!verifyTarget.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: 'Commit tujuan tidak ditemukan.' };
  }
  const fullTargetHash = verifyTarget.stdout.trim();
  const shortTarget = fullTargetHash.slice(0, 7);

  const headRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const headHash = headRes.ok ? headRes.stdout.trim() : '';
  if (fullTargetHash === headHash) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Proyek sudah berada pada versi commit ini.',
    };
  }

  const subjectRes = await runGit(folderPath, ['log', '-1', '--format=%s', fullTargetHash]);
  const targetSubject = subjectRes.ok ? subjectRes.stdout.trim().slice(0, 120) : shortTarget;

  const [headFilesRes, targetFilesRes] = await Promise.all([
    runGit(folderPath, ['ls-tree', '-r', '-z', '--name-only', 'HEAD']),
    runGit(folderPath, ['ls-tree', '-r', '-z', '--name-only', fullTargetHash]),
  ]);
  if (!headFilesRes.ok || !targetFilesRes.ok) {
    return { ok: false, ...formatGitErrorMessage(headFilesRes.stderr || targetFilesRes.stderr) };
  }

  const headFiles = headFilesRes.stdout.split('\0').filter(Boolean);
  const targetFiles = targetFilesRes.stdout.split('\0').filter(Boolean);
  const targetFileSet = new Set(targetFiles);
  const filesToRemove = headFiles.filter((file) => !targetFileSet.has(file));

  const sensitiveRestores = targetFiles.filter(
    (file) => !headFiles.includes(file) && isSensitiveGitPath(file),
  );
  if (sensitiveRestores.length > 0) {
    return {
      ok: false,
      code: 'SENSITIVE_FILE',
      sensitiveFiles: sensitiveRestores,
      message: `Rollback diblokir karena commit tujuan akan memulihkan file sensitif: ${sensitiveRestores.join(', ')}.`,
    };
  }

  for (const chunk of chunkItems(filesToRemove)) {
    const rmRes = await runGit(folderPath, ['rm', '-f', '-q', '--', ...chunk]);
    if (!rmRes.ok) {
      return { ok: false, ...formatGitErrorMessage(rmRes.stderr) };
    }
  }

  if (targetFiles.length > 0) {
    const checkoutRes = await runGit(folderPath, ['checkout', fullTargetHash, '--', '.']);
    if (!checkoutRes.ok) {
      return { ok: false, ...formatGitErrorMessage(checkoutRes.stderr) };
    }
  }

  const stagedDiff = await runGit(folderPath, ['diff', '--cached', '--quiet']);
  if (stagedDiff.ok) {
    return {
      ok: true,
      shouldReloadProject: false,
      message: `Isi file sudah sama persis dengan versi ${shortTarget}.`,
    };
  }

  const commitTitle = `Rollback ke ${shortTarget}: ${targetSubject}`.slice(0, MAX_COMMIT_SUBJECT);
  const commitRes = await runGit(folderPath, ['commit', `--message=${commitTitle}`]);
  if (!commitRes.ok) {
    return { ok: false, ...formatGitErrorMessage(commitRes.stderr) };
  }

  const newHashRes = await runGit(folderPath, ['rev-parse', '--short', 'HEAD']);
  const newCommitHash = newHashRes.ok ? newHashRes.stdout.trim() : undefined;

  return {
    ok: true,
    shouldReloadProject: true,
    newCommitHash,
    message: `Berhasil rollback ke versi ${shortTarget} (disimpan sebagai commit baru${newCommitHash ? ` ${newCommitHash}` : ''}).`,
  };
}

export async function fetchGitRepo(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  if (!check.status.remoteUrl) {
    return {
      ok: false,
      code: 'NO_REMOTE',
      message: 'Remote origin belum diatur. Tambahkan URL repositori remote terlebih dahulu.',
    };
  }

  const res = await runGit(folderPath, ['fetch', '--prune', 'origin'], NETWORK_TIMEOUT_MS);
  if (!res.ok) {
    return { ok: false, ...formatGitErrorMessage(res.stderr) };
  }
  return {
    ok: true,
    message: 'Status remote berhasil diperbarui (fetch).',
  };
}

export async function pullGitRepo(
  folderPath: string,
  mode: 'ff_only' | 'merge' = 'ff_only',
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasUnbornHead) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Belum ada commit lokal. Gunakan terminal jika ingin mengambil isi repo remote pertama kali.',
    };
  }
  if (status.isDetached) {
    return {
      ok: false,
      code: 'DETACHED_HEAD',
      message: 'Pindah ke branch utama terlebih dahulu sebelum mengambil update (pull).',
    };
  }
  if (status.hasConflicts || status.inMerge || status.inRebase) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan konflik atau batalkan merge/rebase terlebih dahulu sebelum pull.',
    };
  }
  if (!status.remoteUrl) {
    return {
      ok: false,
      code: 'NO_REMOTE',
      message: 'Remote origin belum diatur. Tambahkan URL repositori remote terlebih dahulu.',
    };
  }

  const prevHeadRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const prevHead = prevHeadRes.ok ? prevHeadRes.stdout.trim() : '';

  const args =
    mode === 'merge' ? ['pull', '--no-rebase', '--no-edit'] : ['pull', '--ff-only'];
  const pullRes = await runGit(folderPath, args, NETWORK_TIMEOUT_MS);

  if (!pullRes.ok) {
    const afterStatus = await getGitStatus(folderPath);
    if (afterStatus.hasConflicts) {
      return {
        ok: false,
        code: 'CONFLICT',
        message:
          'Pull memicu konflik pada beberapa file. Pilih versi yang dipakai pada seksi Konflik di atas.',
      };
    }
    return { ok: false, ...formatGitErrorMessage(pullRes.stderr) };
  }

  const nextHeadRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const nextHead = nextHeadRes.ok ? nextHeadRes.stdout.trim() : '';
  let shouldReloadProject = false;
  if (prevHead && nextHead && prevHead !== nextHead) {
    const changedRes = await runGit(folderPath, ['diff', '--name-only', prevHead, nextHead]);
    if (changedRes.ok) {
      shouldReloadProject = changedRes.stdout
        .split(/\r?\n/)
        .some((line) => line.startsWith('.carbon/') || line.startsWith('.vcm/'));
    }
  }

  return {
    ok: true,
    shouldReloadProject,
    message:
      prevHead && nextHead && prevHead === nextHead
        ? 'Proyek sudah mutakhir dengan remote.'
        : 'Pembaruan dari remote berhasil diambil (pull).',
  };
}

export async function resolveGitConflict(
  folderPath: string,
  relPath: string,
  resolution: 'ours' | 'theirs' | 'mark_resolved',
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  const safePaths = await assertSafeProjectPaths(folderPath, [relPath]);
  if (!safePaths.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: safePaths.message };
  }
  const cleanPath = safePaths.normalized[0];
  const entry = status.changes.find((c) => c.path === cleanPath);
  if (!entry || entry.status !== 'conflicted') {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'File tersebut tidak sedang dalam status konflik.',
    };
  }

  const absPath = path.resolve(folderPath, cleanPath);
  const code = entry.conflictCode ?? 'UU';

  if (resolution === 'mark_resolved') {
    const stat = await fs.stat(absPath).catch(() => null);
    if (stat && stat.isFile()) {
      const buf = await fs.readFile(absPath);
      const isBinary = buf.subarray(0, 4096).includes(0);
      if (!isBinary && hasConflictMarkers(buf.toString('utf8'))) {
        return {
          ok: false,
          code: 'HAS_CONFLICT_MARKERS',
          message:
            'Penanda konflik (<<<<<<< / ======= / >>>>>>>) masih ada di dalam file. Bersihkan dulu sebelum menandai selesai.',
        };
      }
      const addRes = await runGit(folderPath, ['add', '--', cleanPath]);
      if (!addRes.ok) return { ok: false, ...formatGitErrorMessage(addRes.stderr) };
    } else {
      const rmRes = await runGit(folderPath, ['rm', '-f', '-q', '--', cleanPath]);
      if (!rmRes.ok) return { ok: false, ...formatGitErrorMessage(rmRes.stderr) };
    }
  } else if (resolution === 'ours') {
    if (code === 'DU' || code === 'DD' || code === 'UA') {
      const rmRes = await runGit(folderPath, ['rm', '-f', '-q', '--', cleanPath]);
      if (!rmRes.ok) return { ok: false, ...formatGitErrorMessage(rmRes.stderr) };
    } else {
      const coRes = await runGit(folderPath, ['checkout', '--ours', '--', cleanPath]);
      if (!coRes.ok) return { ok: false, ...formatGitErrorMessage(coRes.stderr) };
      const addRes = await runGit(folderPath, ['add', '--', cleanPath]);
      if (!addRes.ok) return { ok: false, ...formatGitErrorMessage(addRes.stderr) };
    }
  } else {
    if (code === 'UD' || code === 'DD' || code === 'AU') {
      const rmRes = await runGit(folderPath, ['rm', '-f', '-q', '--', cleanPath]);
      if (!rmRes.ok) return { ok: false, ...formatGitErrorMessage(rmRes.stderr) };
    } else {
      const coRes = await runGit(folderPath, ['checkout', '--theirs', '--', cleanPath]);
      if (!coRes.ok) return { ok: false, ...formatGitErrorMessage(coRes.stderr) };
      const addRes = await runGit(folderPath, ['add', '--', cleanPath]);
      if (!addRes.ok) return { ok: false, ...formatGitErrorMessage(addRes.stderr) };
    }
  }

  const isProjectJson =
    cleanPath === '.carbon/project.json' || cleanPath === '.vcm/project.json';
  return {
    ok: true,
    shouldReloadProject: isProjectJson,
    message:
      resolution === 'ours'
        ? `Konflik ${cleanPath} diselesaikan memakai Versi Saya.`
        : resolution === 'theirs'
          ? `Konflik ${cleanPath} diselesaikan memakai Versi Remote.`
          : `Konflik ${cleanPath} ditandai selesai.`,
  };
}

export async function stageResolvedCarbonDocs(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;

  const docsToStage = check.status.changes
    .filter((c) => c.status === 'conflicted' && CARBON_GENERATED_DOCS.has(c.path))
    .map((c) => c.path);

  if (docsToStage.length === 0) {
    return { ok: true, message: 'Tidak ada file dokumen Carbon yang konflik.' };
  }

  const rootResolved = path.resolve(folderPath);
  for (const rel of docsToStage) {
    const abs = path.resolve(rootResolved, rel);
    await assertNoSymlinkEscape(rootResolved, abs);
    const stat = await fs.stat(abs).catch(() => null);
    if (stat && stat.isFile()) {
      await runGit(folderPath, ['add', '--', rel]);
    } else {
      await runGit(folderPath, ['rm', '-f', '-q', '--ignore-unmatch', '--', rel]);
    }
  }

  return {
    ok: true,
    message: `${docsToStage.length} dokumen spesifikasi Carbon disinkronkan ulang dan ditandai selesai.`,
  };
}

export async function abortMergeOrRebase(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.inMerge) {
    const res = await runGit(folderPath, ['merge', '--abort']);
    if (!res.ok) return { ok: false, ...formatGitErrorMessage(res.stderr) };
    return {
      ok: true,
      shouldReloadProject: true,
      message: 'Proses merge dibatalkan. Proyek kembali ke kondisi sebelumnya.',
    };
  }
  if (status.inRebase) {
    const res = await runGit(folderPath, ['rebase', '--abort']);
    if (!res.ok) return { ok: false, ...formatGitErrorMessage(res.stderr) };
    return {
      ok: true,
      shouldReloadProject: true,
      message: 'Proses rebase dibatalkan. Proyek kembali ke kondisi sebelumnya.',
    };
  }

  return {
    ok: false,
    code: 'INVALID_INPUT',
    message: 'Tidak ada proses merge atau rebase yang sedang berjalan.',
  };
}

export async function continueMergeCommit(
  folderPath: string,
  message?: string,
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (!status.inMerge) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Tidak ada proses merge yang sedang menunggu diselesaikan.',
    };
  }
  if (status.hasConflicts) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Masih ada file yang konflik. Selesaikan semua konflik terlebih dahulu.',
    };
  }
  if (!status.userName || !status.userEmail) {
    return {
      ok: false,
      code: 'IDENTITY_MISSING',
      message: 'Atur nama dan email penulis Git terlebih dahulu sebelum menyelesaikan merge.',
    };
  }

  const subject = typeof message === 'string' ? message.replace(/\0/g, '').trim() : '';
  const args = subject
    ? ['commit', `--message=${subject.slice(0, MAX_COMMIT_SUBJECT)}`]
    : ['commit', '--no-edit'];
  const res = await runGit(folderPath, args);
  if (!res.ok) return { ok: false, ...formatGitErrorMessage(res.stderr) };

  const hashRes = await runGit(folderPath, ['rev-parse', '--short', 'HEAD']);
  const newCommitHash = hashRes.ok ? hashRes.stdout.trim() : undefined;
  return {
    ok: true,
    newCommitHash,
    shouldReloadProject: true,
    message: newCommitHash
      ? `Merge selesai dan tersimpan (${newCommitHash}).`
      : 'Merge selesai dan tersimpan.',
  };
}

export async function listGitBranches(folderPath: string): Promise<GitBranchInfo[]> {
  const status = await getGitStatus(folderPath);
  if (!status.installed || !status.isRepo) return [];
  return listLocalBranchesRaw(folderPath);
}

export async function switchGitBranch(
  folderPath: string,
  branchName: string,
): Promise<GitActionResult> {
  if (!isValidBranchName(branchName)) {
    return { ok: false, code: 'INVALID_BRANCH', message: 'Nama branch tidak valid.' };
  }
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasConflicts || status.inMerge || status.inRebase) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan konflik atau batalkan merge terlebih dahulu sebelum pindah branch.',
    };
  }
  if (status.changes.length > 0) {
    return {
      ok: false,
      code: 'DIRTY_WORKTREE',
      message:
        'Masih ada perubahan yang belum disimpan. Commit atau Simpan Sementara (Stash) dulu sebelum pindah branch.',
    };
  }

  const cleanBranch = branchName.trim();
  const formatCheck = await runGit(folderPath, ['check-ref-format', '--branch', cleanBranch]);
  if (!formatCheck.ok) {
    return { ok: false, code: 'INVALID_BRANCH', message: 'Format nama branch tidak valid.' };
  }

  const prevHeadRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const prevHead = prevHeadRes.ok ? prevHeadRes.stdout.trim() : '';

  let res = await runGit(folderPath, ['switch', cleanBranch]);
  if (!res.ok) {
    res = await runGit(folderPath, ['checkout', cleanBranch]);
  }
  if (!res.ok) {
    return { ok: false, ...formatGitErrorMessage(res.stderr) };
  }

  const nextHeadRes = await runGit(folderPath, ['rev-parse', 'HEAD']);
  const nextHead = nextHeadRes.ok ? nextHeadRes.stdout.trim() : '';
  return {
    ok: true,
    switchedBranch: cleanBranch,
    shouldReloadProject: prevHead !== nextHead,
    message: `Berhasil pindah ke branch ${cleanBranch}.`,
  };
}

export async function createGitBranch(
  folderPath: string,
  branchName: string,
): Promise<GitActionResult> {
  if (!isValidBranchName(branchName)) {
    return {
      ok: false,
      code: 'INVALID_BRANCH',
      message:
        'Nama branch tidak valid. Gunakan huruf, angka, tanda hubung (-), atau garis miring (/).',
    };
  }
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  if (check.status.hasConflicts || check.status.inMerge || check.status.inRebase) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan konflik terlebih dahulu sebelum membuat branch baru.',
    };
  }

  const cleanBranch = branchName.trim();
  const formatCheck = await runGit(folderPath, ['check-ref-format', '--branch', cleanBranch]);
  if (!formatCheck.ok) {
    return { ok: false, code: 'INVALID_BRANCH', message: 'Format nama branch tidak valid.' };
  }

  let res = await runGit(folderPath, ['switch', '-c', cleanBranch]);
  if (!res.ok) {
    res = await runGit(folderPath, ['checkout', '-b', cleanBranch]);
  }
  if (!res.ok) {
    return { ok: false, ...formatGitErrorMessage(res.stderr) };
  }

  return {
    ok: true,
    switchedBranch: cleanBranch,
    shouldReloadProject: false,
    message: `Branch baru "${cleanBranch}" dibuat dan diaktifkan.`,
  };
}

export async function addToGitignore(
  folderPath: string,
  rawPattern: string,
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;

  const safePaths = await assertSafeProjectPaths(folderPath, [rawPattern]);
  if (!safePaths.ok) {
    return { ok: false, code: 'INVALID_INPUT', message: safePaths.message };
  }
  const cleanPattern = safePaths.normalized[0];
  if (
    cleanPattern === '.carbon/project.json' ||
    cleanPattern === '.vcm/project.json' ||
    cleanPattern === '.gitignore' ||
    cleanPattern === '.gitattributes'
  ) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: `File ${cleanPattern} tidak boleh diabaikan di .gitignore.`,
    };
  }

  const rootResolved = path.resolve(folderPath);
  const gitignorePath = path.join(rootResolved, '.gitignore');
  await assertNoSymlinkEscape(rootResolved, gitignorePath);
  const existing = await fs.readFile(gitignorePath, 'utf-8').catch(() => null);
  const nextContent = appendGitignorePattern(existing, cleanPattern);
  await writeFileAtomic(gitignorePath, nextContent);

  return {
    ok: true,
    message: `"${cleanPattern}" ditambahkan ke .gitignore.`,
  };
}

export async function listGitStashes(folderPath: string): Promise<GitStashEntry[]> {
  const status = await getGitStatus(folderPath);
  if (!status.installed || !status.isRepo) return [];
  const res = await runGit(folderPath, ['stash', 'list', '--format=%gd%x1f%aI%x1f%gs']);
  if (!res.ok) return [];
  const list: GitStashEntry[] = [];
  let idx = 0;
  for (const line of res.stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [ref, date, message] = trimmed.split('\x1f');
    list.push({
      index: idx,
      ref: ref || `stash@{${idx}}`,
      date: date || '',
      message: message || 'Simpanan sementara',
    });
    idx += 1;
  }
  return list;
}

export async function stashPushGit(
  folderPath: string,
  message?: string,
): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  const { status } = check;

  if (status.hasConflicts || status.inMerge || status.inRebase) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan konflik terlebih dahulu sebelum menyimpan sementara (stash).',
    };
  }
  if (status.changes.length === 0) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Tidak ada perubahan untuk disimpan sementara.',
    };
  }

  const label =
    typeof message === 'string' && message.trim()
      ? message.replace(/\0/g, '').trim().slice(0, 120)
      : `Simpanan Carbon (${new Date().toLocaleString('id-ID')})`;

  const res = await runGit(folderPath, ['stash', 'push', '--include-untracked', '--message', label]);
  if (!res.ok) return { ok: false, ...formatGitErrorMessage(res.stderr) };

  const touchedCarbon = status.changes.some(
    (c) => c.path.startsWith('.carbon/') || c.path.startsWith('.vcm/'),
  );
  return {
    ok: true,
    shouldReloadProject: touchedCarbon,
    message: 'Perubahan disimpan sementara (stash). Working tree sekarang bersih.',
  };
}

export async function stashPopGit(folderPath: string): Promise<GitActionResult> {
  const check = await ensureRepoWritable(folderPath);
  if (!check.ok) return check.result;
  if (check.status.stashCount === 0) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Tidak ada simpanan sementara (stash) untuk dipulihkan.',
    };
  }
  if (check.status.hasConflicts || check.status.inMerge || check.status.inRebase) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Selesaikan konflik terlebih dahulu sebelum memulihkan stash.',
    };
  }

  const res = await runGit(folderPath, ['stash', 'pop']);
  if (!res.ok) {
    const afterStatus = await getGitStatus(folderPath);
    if (afterStatus.hasConflicts) {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Pemulihan stash memicu konflik. Selesaikan pada seksi Konflik di atas.',
      };
    }
    return { ok: false, ...formatGitErrorMessage(res.stderr) };
  }

  return {
    ok: true,
    shouldReloadProject: true,
    message: 'Simpanan sementara (stash) berhasil dipulihkan.',
  };
}
