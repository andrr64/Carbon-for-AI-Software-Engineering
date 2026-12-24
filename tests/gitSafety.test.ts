import { describe, expect, it } from 'vitest';
import {
  formatGitErrorMessage,
  hasConflictMarkers,
  isCarbonMetadataPath,
  isSafeRelativeGitPath,
  isSensitiveGitPath,
  isValidBranchName,
  isValidCommitHash,
  redactGitSecrets,
  scanDiffForSecrets,
  validateRemoteUrl,
} from '../src/shared/gitSafety';

describe('gitSafety helpers', () => {
  it('validates commit hashes strictly and rejects flag injection', () => {
    expect(isValidCommitHash('abc1234')).toBe(true);
    expect(isValidCommitHash('0123456789abcdef0123456789abcdef01234567')).toBe(true);
    expect(isValidCommitHash('--help')).toBe(false);
    expect(isValidCommitHash('HEAD')).toBe(false);
    expect(isValidCommitHash('abc123')).toBe(false);
    expect(isValidCommitHash('abc1234; rm -rf /')).toBe(false);
  });

  it('validates safe relative Git paths', () => {
    expect(isSafeRelativeGitPath('src/index.ts')).toBe(true);
    expect(isSafeRelativeGitPath('docs/my page.md')).toBe(true);
    expect(isSafeRelativeGitPath('../secret.txt')).toBe(false);
    expect(isSafeRelativeGitPath('/etc/passwd')).toBe(false);
    expect(isSafeRelativeGitPath('C:/Windows/System32/cmd.exe')).toBe(false);
    expect(isSafeRelativeGitPath('foo\0bar')).toBe(false);
    expect(isSafeRelativeGitPath('foo\nbar')).toBe(false);
  });

  it('detects sensitive files while allowing safe env templates', () => {
    expect(isSensitiveGitPath('.env')).toBe(true);
    expect(isSensitiveGitPath('.env.local')).toBe(true);
    expect(isSensitiveGitPath('apps/web/.env.production.local')).toBe(true);
    expect(isSensitiveGitPath('certs/server.pem')).toBe(true);
    expect(isSensitiveGitPath('secrets/private.key')).toBe(true);
    expect(isSensitiveGitPath('id_rsa')).toBe(true);
    expect(isSensitiveGitPath('credentials.json')).toBe(true);
    expect(isSensitiveGitPath('service-account-prod.json')).toBe(true);

    expect(isSensitiveGitPath('.env.example')).toBe(false);
    expect(isSensitiveGitPath('.env.sample')).toBe(false);
    expect(isSensitiveGitPath('.env.template')).toBe(false);
    expect(isSensitiveGitPath('src/shared/envConfig.ts')).toBe(false);
  });

  it('identifies Carbon metadata files', () => {
    expect(isCarbonMetadataPath('.carbon/project.json')).toBe(true);
    expect(isCarbonMetadataPath('docs/specs/ARCHITECTURE.md')).toBe(true);
    expect(isCarbonMetadataPath('docs/designs/home.png')).toBe(true);
    expect(isCarbonMetadataPath('AGENTS.md')).toBe(true);
    expect(isCarbonMetadataPath('src/App.tsx')).toBe(false);
  });

  it('validates remote URLs and blocks unsafe schemes or inline credentials', () => {
    expect(validateRemoteUrl('https://github.com/andrr64/carbon.git').ok).toBe(true);
    expect(validateRemoteUrl('git@github.com:andrr64/carbon.git').ok).toBe(true);
    expect(validateRemoteUrl('ssh://git@github.com/andrr64/carbon.git').ok).toBe(true);

    expect(validateRemoteUrl('').ok).toBe(false);
    expect(validateRemoteUrl('-uorigin').ok).toBe(false);
    expect(validateRemoteUrl('file:///tmp/repo.git').ok).toBe(false);
    expect(validateRemoteUrl('ext::sh -c id').ok).toBe(false);
    expect(validateRemoteUrl('https://user:secret@github.com/u/r.git').ok).toBe(false);
    expect(validateRemoteUrl('https://token@github.com/u/r.git').ok).toBe(false);
  });

  it('redacts credentials and tokens from output', () => {
    const raw =
      'fatal: unable to access https://alice:supersecret@github.com/u/r.git ghp_1234567890abcdefghijklmnop';
    const redacted = redactGitSecrets(raw);
    expect(redacted).not.toContain('supersecret');
    expect(redacted).not.toContain('ghp_1234567890abcdefghijklmnop');
    expect(redacted).toContain('https://***@github.com/u/r.git');
  });

  it('maps common Git errors to friendly Indonesian messages', () => {
    expect(formatGitErrorMessage('fatal: Authentication failed for https://a:b@github.com/x').code).toBe(
      'AUTH_FAILED',
    );
    expect(formatGitErrorMessage('error: failed to push some refs (non-fast-forward)').code).toBe(
      'NON_FAST_FORWARD',
    );
    expect(formatGitErrorMessage('Author identity unknown').code).toBe('IDENTITY_MISSING');
    expect(formatGitErrorMessage('CONFLICT (content): Merge conflict in a.txt').code).toBe(
      'CONFLICT',
    );
    expect(
      formatGitErrorMessage("fatal: Unable to create '.git/index.lock': File exists.").code,
    ).toBe('INDEX_LOCKED');
    expect(
      formatGitErrorMessage('fatal: refusing to merge unrelated histories').code,
    ).toBe('UNRELATED_HISTORIES');
    expect(
      formatGitErrorMessage('fatal: Not possible to fast-forward, aborting.').code,
    ).toBe('DIVERGED');
    expect(
      formatGitErrorMessage("fatal: a branch named 'main' already exists").code,
    ).toBe('BRANCH_EXISTS');
  });

  it('validates branch names strictly', () => {
    expect(isValidBranchName('main')).toBe(true);
    expect(isValidBranchName('fitur/login-page')).toBe(true);
    expect(isValidBranchName('-bad')).toBe(false);
    expect(isValidBranchName('bad..name')).toBe(false);
    expect(isValidBranchName('has space')).toBe(false);
    expect(isValidBranchName('foo.lock')).toBe(false);
    expect(isValidBranchName('a@{0}')).toBe(false);
  });

  it('detects conflict markers accurately', () => {
    const conflicted = '{\n<<<<<<< HEAD\n  "a": 1\n=======\n  "a": 2\n>>>>>>> origin/main\n}\n';
    expect(hasConflictMarkers(conflicted)).toBe(true);
    expect(hasConflictMarkers('{"a": 1}\n')).toBe(false);
    expect(hasConflictMarkers('=======\njust a divider\n')).toBe(false);
  });

  it('scans staged diffs for accidental secrets without leaking raw values or flagging placeholders', () => {
    const fakeToken = `ghp_${'a1b2c3d4e5'.repeat(3)}`;
    const fakeDbUrl = `postgresql://admin:${'MyRealPass99'}@db.internal:5432/prod`;
    const diff = [
      'diff --git a/src/config.ts b/src/config.ts',
      '+++ b/src/config.ts',
      '@@ -1,0 +1,3 @@',
      `+const t = "${fakeToken}";`,
      `+const url = "${fakeDbUrl}";`,
      '+const example = "postgresql://your_db_username:your_db_password@localhost:5432/app";',
      'diff --git a/.env.example b/.env.example',
      '+++ b/.env.example',
      '@@ -1,0 +1,1 @@',
      `+TOKEN="${fakeToken}"`,
    ].join('\n');

    const findings = scanDiffForSecrets('', diff);
    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.rule)).toContain('GitHub Token');
    expect(findings.map((f) => f.rule)).toContain('Database URL dengan Kredensial');
    expect(JSON.stringify(findings)).not.toContain(fakeToken);
    expect(JSON.stringify(findings)).not.toContain('MyRealPass99');
  });
});
