import type { GitActionErrorCode, GitSecretFinding } from './types';

const COMMIT_HASH_RE = /^[0-9a-f]{7,40}$/i;
const SAFE_SCP_REMOTE_RE = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[A-Za-z0-9._/@-]+$/;
const SAFE_ENV_TEMPLATE_NAMES = new Set(['.env.example', '.env.sample', '.env.template']);
const SENSITIVE_EXACT_NAMES = new Set([
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials.json',
  '.npmrc',
  '.netrc',
]);
const SENSITIVE_EXT_RE = /\.(pem|key|p12|pfx|keystore)$/i;

const SECRET_RULES: Array<{ rule: string; pattern: RegExp }> = [
  {
    rule: 'Private Key',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/,
  },
  {
    rule: 'GitHub Token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  },
  {
    rule: 'GitLab Token',
    pattern: /\bglpat-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    rule: 'API Key',
    pattern: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{24,}\b/,
  },
  {
    rule: 'AWS Access Key',
    pattern: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    rule: 'Slack Token',
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/,
  },
  {
    rule: 'Database URL dengan Kredensial',
    pattern: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?):\/\/[^:\s/@"'`]+:[^@\s/"'`]+@/,
  },
];

const PLACEHOLDER_VALUE_RE =
  /(your_db_username|your_db_password|your_password|example\.com|changeme|<password>|\*\*\*|dummy|placeholder|user:pass@|username:password@)/i;

export function isValidCommitHash(hash: unknown): hash is string {
  return typeof hash === 'string' && COMMIT_HASH_RE.test(hash.trim());
}

export function isValidBranchName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 100) return false;
  if (trimmed.startsWith('-') || trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.endsWith('.')) {
    return false;
  }
  if (trimmed.endsWith('.lock') || trimmed.includes('..') || trimmed.includes('@{') || trimmed.includes('//')) {
    return false;
  }
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(trimmed)) {
    return false;
  }
  return trimmed !== '@';
}

export function hasConflictMarkers(content: string): boolean {
  const lines = content.split(/\r?\n/);
  let hasStart = false;
  let hasSep = false;
  let hasEnd = false;
  for (const line of lines) {
    if (line.startsWith('<<<<<<< ')) hasStart = true;
    else if (line === '=======' && hasStart) hasSep = true;
    else if (line.startsWith('>>>>>>> ') && hasStart && hasSep) hasEnd = true;
    if (hasStart && hasSep && hasEnd) return true;
  }
  return false;
}

export function scanDiffForSecrets(relPath: string, diffText: string): GitSecretFinding[] {
  const normalized = normalizeGitRelPath(relPath);
  const baseName = normalized.toLowerCase().split('/').pop() ?? '';
  if (SAFE_ENV_TEMPLATE_NAMES.has(baseName)) {
    return [];
  }

  const findings: GitSecretFinding[] = [];
  const seen = new Set<string>();
  const lines = diffText.split(/\r?\n/);
  let currentFile = normalized;
  let targetLine = 0;

  for (const line of lines) {
    if (line.startsWith('+++ b/')) {
      currentFile = normalizeGitRelPath(line.slice(6));
      const nextBase = currentFile.toLowerCase().split('/').pop() ?? '';
      if (SAFE_ENV_TEMPLATE_NAMES.has(nextBase)) {
        currentFile = '';
      }
      continue;
    }
    if (line.startsWith('@@ ')) {
      const m = line.match(/\+(\d+)/);
      targetLine = m ? Number(m[1]) : 0;
      continue;
    }
    if (!currentFile) continue;

    if (line.startsWith('+') && !line.startsWith('+++')) {
      const added = line.slice(1);
      if (!PLACEHOLDER_VALUE_RE.test(added)) {
        for (const { rule, pattern } of SECRET_RULES) {
          if (pattern.test(added)) {
            const key = `${currentFile}:${targetLine}:${rule}`;
            if (!seen.has(key)) {
              seen.add(key);
              findings.push({
                path: currentFile,
                line: targetLine || 1,
                rule,
              });
            }
          }
        }
      }
      targetLine += 1;
    } else if (!line.startsWith('-')) {
      targetLine += 1;
    }
  }

  return findings;
}

export function normalizeGitRelPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function isSafeRelativeGitPath(relPath: unknown): relPath is string {
  if (typeof relPath !== 'string') return false;
  if (!relPath || relPath.includes('\0') || /[\r\n]/.test(relPath)) return false;
  const normalized = normalizeGitRelPath(relPath);
  if (!normalized || normalized.startsWith('/')) return false;
  if (/^[A-Za-z]:/.test(normalized)) return false;
  const segments = normalized.split('/');
  return segments.every((seg) => seg.length > 0 && seg !== '..' && seg !== '.');
}

export function isSensitiveGitPath(relPath: string): boolean {
  const normalized = normalizeGitRelPath(relPath).toLowerCase();
  const baseName = normalized.split('/').pop() ?? '';
  if (!baseName) return false;

  if (SAFE_ENV_TEMPLATE_NAMES.has(baseName)) {
    return false;
  }
  if (baseName === '.env' || baseName.startsWith('.env.')) {
    return true;
  }
  if (SENSITIVE_EXACT_NAMES.has(baseName)) {
    return true;
  }
  if (baseName.startsWith('service-account') && baseName.endsWith('.json')) {
    return true;
  }
  return SENSITIVE_EXT_RE.test(baseName);
}

export function isCarbonMetadataPath(relPath: string): boolean {
  const normalized = normalizeGitRelPath(relPath);
  return (
    normalized === 'AGENTS.md' ||
    normalized === 'GEMINI.md' ||
    normalized.startsWith('.carbon/') ||
    normalized.startsWith('.vcm/') ||
    normalized.startsWith('docs/specs/') ||
    normalized.startsWith('docs/designs/')
  );
}

export function validateRemoteUrl(
  rawUrl: unknown,
): { ok: true; url: string } | { ok: false; reason: string } {
  if (typeof rawUrl !== 'string') {
    return { ok: false, reason: 'URL remote harus berupa teks.' };
  }
  const url = rawUrl.trim();
  if (!url) {
    return { ok: false, reason: 'URL remote tidak boleh kosong.' };
  }
  if (url.length > 500 || /[\x00-\x1f\x7f\s]/.test(url)) {
    return { ok: false, reason: 'URL remote mengandung karakter tidak valid atau spasi.' };
  }
  if (url.startsWith('-')) {
    return { ok: false, reason: 'URL remote tidak boleh diawali tanda minus (-).' };
  }
  if (/^(file|ext|fd):/i.test(url) || url.includes('::')) {
    return { ok: false, reason: 'Protokol remote ini tidak diizinkan demi keamanan.' };
  }

  if (SAFE_SCP_REMOTE_RE.test(url) && !url.includes('..')) {
    return { ok: true, url };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:' && parsed.protocol !== 'ssh:') {
      return {
        ok: false,
        reason: 'Gunakan URL HTTPS (https://...) atau SSH (git@github.com:user/repo.git).',
      };
    }
    if (!parsed.hostname) {
      return { ok: false, reason: 'Host pada URL remote tidak valid.' };
    }
    if (parsed.password || (parsed.protocol !== 'ssh:' && parsed.username)) {
      return {
        ok: false,
        reason: 'Jangan menyertakan username/password/token di dalam URL remote.',
      };
    }
    if (parsed.protocol === 'ssh:' && parsed.username && parsed.username !== 'git') {
      return {
        ok: false,
        reason: 'Untuk URL SSH, gunakan format ssh://git@host/repo.git atau git@host:repo.git.',
      };
    }
    if (parsed.pathname === '/' || !parsed.pathname) {
      return { ok: false, reason: 'Path repositori pada URL remote belum lengkap.' };
    }
    return { ok: true, url };
  } catch {
    return {
      ok: false,
      reason: 'Format URL remote tidak valid. Contoh: https://github.com/user/repo.git',
    };
  }
}

export function redactGitSecrets(text: string): string {
  return text
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, '$1***@')
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{16,}\b/g, '***')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{16,}\b/g, '***')
    .replace(/\bglpat-[A-Za-z0-9_-]{16,}\b/g, '***')
    .replace(/\bx-access-token:[^\s@]+/gi, 'x-access-token:***');
}

export function formatGitErrorMessage(rawStderr: string): {
  code: GitActionErrorCode;
  message: string;
} {
  const safe = redactGitSecrets(rawStderr).trim();
  const lower = safe.toLowerCase();

  if (lower.includes('enoent') && lower.includes('git')) {
    return {
      code: 'GIT_MISSING',
      message: 'Git belum terinstal atau tidak ditemukan di PATH sistem.',
    };
  }
  if (lower.includes('index.lock') || lower.includes('another git process seems to be running')) {
    return {
      code: 'INDEX_LOCKED',
      message:
        'Git sedang dipakai proses lain (mis. terminal atau AI agent). Tunggu beberapa detik lalu klik Muat Ulang.',
    };
  }
  if (lower.includes('refusing to merge unrelated histories')) {
    return {
      code: 'UNRELATED_HISTORIES',
      message:
        'Repositori remote memiliki riwayat berbeda (mis. sudah berisi README/LICENSE). Gunakan repo kosong atau gabungkan riwayat lewat terminal.',
    };
  }
  if (
    lower.includes('not possible to fast-forward') ||
    lower.includes('divergent branches') ||
    lower.includes('need to specify how to reconcile')
  ) {
    return {
      code: 'DIVERGED',
      message:
        'Lokal dan remote sama-sama memiliki commit baru. Gunakan opsi Gabungkan Perubahan untuk menyatukannya.',
    };
  }
  if (/a branch named .+ already exists/i.test(safe)) {
    return {
      code: 'BRANCH_EXISTS',
      message: 'Nama branch tersebut sudah ada. Gunakan nama branch lain.',
    };
  }
  if (lower.includes('etimedout') || lower.includes('timed out') || lower.includes('killed')) {
    return {
      code: 'TIMEOUT',
      message: 'Operasi Git terlalu lama (timeout). Cek koneksi internet atau kredensial Git.',
    };
  }
  if (
    lower.includes('authentication failed') ||
    lower.includes('could not read username') ||
    lower.includes('could not read password') ||
    lower.includes('permission denied (publickey)') ||
    lower.includes('terminal prompts disabled') ||
    lower.includes('repository not found') ||
    lower.includes('http 401') ||
    lower.includes('http 403')
  ) {
    return {
      code: 'AUTH_FAILED',
      message:
        'Autentikasi ke remote gagal. Pastikan Git Credential Manager, GitHub CLI (gh auth login), atau SSH key sudah aktif di sistem ini.',
    };
  }
  if (
    lower.includes('non-fast-forward') ||
    lower.includes('fetch first') ||
    lower.includes('failed to push some refs') ||
    lower.includes('tip of your current branch is behind')
  ) {
    return {
      code: 'NON_FAST_FORWARD',
      message:
        'Push ditolak karena remote memiliki commit yang lebih baru. Ambil perubahan terbaru dulu lewat terminal (git pull) sebelum push lagi.',
    };
  }
  if (
    lower.includes('author identity unknown') ||
    lower.includes('unable to auto-detect email') ||
    lower.includes('tell me who you are')
  ) {
    return {
      code: 'IDENTITY_MISSING',
      message: 'Nama dan email penulis Git belum diatur untuk repositori ini.',
    };
  }
  if (lower.includes('merge conflict') || lower.includes('unmerged files')) {
    return {
      code: 'CONFLICT',
      message: 'Terdapat konflik file (merge conflict). Selesaikan konflik terlebih dahulu sebelum melanjutkan.',
    };
  }
  if (lower.includes('not a git repository')) {
    return {
      code: 'NOT_REPO',
      message: 'Folder proyek ini belum menjadi repositori Git.',
    };
  }
  if (lower.includes('no configured push destination') || lower.includes('does not appear to be a git repository')) {
    return {
      code: 'NO_REMOTE',
      message: 'Remote origin belum terhubung atau tidak dapat dijangkau.',
    };
  }

  return {
    code: 'ERROR',
    message: safe || 'Operasi Git gagal dijalankan.',
  };
}
