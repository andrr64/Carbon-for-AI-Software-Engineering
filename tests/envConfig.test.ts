import { describe, expect, it } from 'vitest';
import {
  appendGitignorePattern,
  buildDatabaseUrl,
  buildEnvLines,
  buildEnvManagedBlock,
  ensureGitattributesDefaults,
  ensureGitignoreEnvRules,
  ensureGitignoreProjectDefaults,
  mergeManagedEnvContent,
  normalizeDatabaseConfig,
  parseCredentialsFromEnv,
  stripDatabaseSecrets,
} from '../src/shared/envConfig';
import type { VcmProject } from '../src/shared/types';

describe('envConfig utilities & security invariants', () => {
  it('builds URL-encoded real URLs and non-secret example URLs across engines', () => {
    const pg = normalizeDatabaseConfig(
      {
        engine: 'postgresql',
        host: 'db.internal',
        port: '5433',
        databaseName: 'toko_db',
        username: 'admin_toko',
        password: 'p@ss#word/123"\\!',
        ssl: true,
      },
      'Toko Ku',
    );

    const realUrl = buildDatabaseUrl(pg, 'real');
    expect(realUrl).toContain('postgresql://admin_toko:');
    expect(realUrl).toContain('@db.internal:5433/toko_db?sslmode=require');
    expect(realUrl).not.toContain('p@ss#word'); // must be URL-encoded

    const exampleUrl = buildDatabaseUrl(pg, 'example');
    expect(exampleUrl).toBe(
      'postgresql://your_db_username:your_db_password@localhost:5432/your_database_name?sslmode=require',
    );
    expect(exampleUrl).not.toContain('admin_toko');
    expect(exampleUrl).not.toContain('db.internal');

    const sqlite = normalizeDatabaseConfig({ engine: 'sqlite', sqlitePath: './prisma/prod.db' });
    expect(buildDatabaseUrl(sqlite, 'real')).toBe('file:./prisma/prod.db');
    expect(buildDatabaseUrl(sqlite, 'example')).toBe('file:./dev.db');

    const mongo = normalizeDatabaseConfig({
      engine: 'mongodb',
      host: 'localhost',
      port: '27017',
      databaseName: 'logs',
      username: '',
      password: '',
      ssl: false,
    });
    expect(buildDatabaseUrl(mongo, 'real')).toBe('mongodb://localhost:27017/logs');
  });

  it('round-trips credentials containing quotes and backslashes cleanly through .env', () => {
    const cfg = normalizeDatabaseConfig({
      engine: 'mysql',
      host: '127.0.0.1',
      port: '3306',
      databaseName: 'kasir',
      username: 'kasir_app',
      password: 's3cr"et\\pass!',
      ssl: false,
    });

    const realLines = buildEnvLines(cfg, 'real').join('\n');
    const parsed = parseCredentialsFromEnv(realLines);
    expect(parsed.username).toBe('kasir_app');
    expect(parsed.password).toBe('s3cr"et\\pass!');

    const exampleLines = buildEnvLines(cfg, 'example').join('\n');
    expect(exampleLines).not.toContain('kasir_app');
    expect(exampleLines).not.toContain('s3cr');
  });

  it('merges Carbon managed block while preserving existing custom .env variables', () => {
    const cfg1 = normalizeDatabaseConfig({
      engine: 'postgresql',
      databaseName: 'first_db',
      username: 'u1',
      password: 'p1',
    });
    const cfg2 = normalizeDatabaseConfig({
      engine: 'postgresql',
      databaseName: 'second_db',
      username: 'u2',
      password: 'p2',
    });

    const initial = mergeManagedEnvContent(
      'NEXTAUTH_SECRET="keep_me"\nSTRIPE_KEY=sk_test_123\n',
      buildEnvManagedBlock(cfg1, 'real'),
    );
    expect(initial).toContain('NEXTAUTH_SECRET="keep_me"');
    expect(initial).toContain('STRIPE_KEY=sk_test_123');
    expect(initial).toContain('DB_NAME="first_db"');

    const updated = mergeManagedEnvContent(initial, buildEnvManagedBlock(cfg2, 'real'));
    expect(updated).toContain('NEXTAUTH_SECRET="keep_me"');
    expect(updated).toContain('STRIPE_KEY=sk_test_123');
    expect(updated).toContain('DB_NAME="second_db"');
    expect(updated).not.toContain('first_db');
  });

  it('ensures .gitignore ignores .env files idempotently while keeping existing rules and .env.example', () => {
    const first = ensureGitignoreEnvRules('node_modules/\ndist/\n');
    expect(first).toContain('.env');
    expect(first).toContain('.env.local');
    expect(first).toContain('.env.*.local');
    expect(first).toContain('!.env.example');
    expect(first).toContain('node_modules/');

    const second = ensureGitignoreEnvRules(first);
    expect(second).toBe(first);
  });

  it('strips database username and password before writing project.json', () => {
    const proj: VcmProject = {
      version: 1,
      createdAt: '',
      updatedAt: '',
      prd: {
        projectName: 'App',
        description: '',
        language: 'id',
        techStackPreset: '',
        techStackCustom: '',
        visualTheme: { primaryColor: '#000', style: '', notes: '' },
        roles: [],
        databaseConfig: normalizeDatabaseConfig({
          engine: 'postgresql',
          host: 'localhost',
          port: '5432',
          databaseName: 'app_db',
          username: 'super_user',
          password: 'top_secret_password',
          ssl: true,
        }),
      },
      nodes: [],
      edges: [],
    };

    const stripped = stripDatabaseSecrets(proj);
    expect(stripped.prd.databaseConfig?.username).toBe('');
    expect(stripped.prd.databaseConfig?.password).toBe('');
    expect(stripped.prd.databaseConfig?.databaseName).toBe('app_db');
    expect(stripped.prd.databaseConfig?.ssl).toBe(true);
    // Original object untouched
    expect(proj.prd.databaseConfig?.password).toBe('top_secret_password');
  });

  it('sanitizes crafted host, port, sqlitePath, and control characters in env & DATABASE_URL', () => {
    const craftedPg = normalizeDatabaseConfig({
      engine: 'postgresql',
      host: 'db.local/evil?sslmode=disable#frag\nFAKE=1',
      port: '5432@attacker.com',
      databaseName: 'app\nDB_ADMIN=1',
      username: 'user',
      password: 'pw',
      ssl: true,
    });
    const pgUrl = buildDatabaseUrl(craftedPg, 'real');
    expect(pgUrl).toBe('postgresql://user:pw@db.localevilsslmode=disablefragFAKE=1:5432/appDB_ADMIN%3D1?sslmode=require');
    const pgLines = buildEnvLines(craftedPg, 'real').join('\n');
    expect(pgLines).not.toContain('\nFAKE=1');
    expect(pgLines).not.toContain('\nDB_ADMIN=1');

    const craftedSqlite = normalizeDatabaseConfig({
      engine: 'sqlite',
      sqlitePath: '../../etc/passwd\0.db',
    });
    expect(buildDatabaseUrl(craftedSqlite, 'real')).toBe('file:./dev.db');
    expect(buildEnvLines(craftedSqlite, 'real')).toContain('DB_FILE="./dev.db"');
  });

  it('appends full project .gitignore defaults, quick ignore patterns, and .gitattributes idempotently', () => {
    const first = ensureGitignoreProjectDefaults('custom-cache/\n');
    expect(first).toContain('custom-cache/');
    expect(first).toContain('.env');
    expect(first).toContain('!.env.example');
    expect(first).toContain('node_modules/');
    expect(first).toContain('dist/');
    expect(first).toContain('.next/');
    expect(first).toContain('*.db');
    expect(ensureGitignoreProjectDefaults(first)).toBe(first);

    const withCustom = appendGitignorePattern(first, 'tmp/debug.log');
    expect(withCustom).toContain('tmp/debug.log');
    expect(appendGitignorePattern(withCustom, 'tmp/debug.log')).toBe(withCustom);

    const attrs = ensureGitattributesDefaults('*.png binary\n');
    expect(attrs).toContain('*.png binary');
    expect(attrs).toContain('.carbon/history.jsonl merge=union');
    expect(ensureGitattributesDefaults(attrs)).toBe(attrs);
  });
});
