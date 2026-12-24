import type { DatabaseConfig, DatabaseEngine, VcmProject } from './types';

export const DATABASE_ENGINE_LABELS: Record<DatabaseEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mariadb: 'MariaDB',
  sqlite: 'SQLite',
  mongodb: 'MongoDB',
};

export const DEFAULT_DB_PORTS: Record<DatabaseEngine, string> = {
  postgresql: '5432',
  mysql: '3306',
  mariadb: '3306',
  sqlite: '',
  mongodb: '27017',
};

export const DEFAULT_DB_USERS: Record<DatabaseEngine, string> = {
  postgresql: 'postgres',
  mysql: 'root',
  mariadb: 'root',
  sqlite: '',
  mongodb: '',
};

const CARBON_ENV_START = '# >>> CARBON_DB_CONFIG_START';
const CARBON_ENV_END = '# <<< CARBON_DB_CONFIG_END';

export function toSafeDbSlug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'app_db';
}

export function normalizeDatabaseConfig(
  config?: Partial<DatabaseConfig>,
  fallbackProjectName?: string,
): DatabaseConfig {
  const engine: DatabaseEngine =
    config?.engine && config.engine in DATABASE_ENGINE_LABELS ? config.engine : 'postgresql';

  const defaultPort = DEFAULT_DB_PORTS[engine];
  const defaultUser = DEFAULT_DB_USERS[engine];

  return {
    engine,
    host: config?.host !== undefined ? config.host : 'localhost',
    port: config?.port !== undefined ? config.port : defaultPort,
    databaseName:
      config?.databaseName !== undefined
        ? config.databaseName
        : toSafeDbSlug(fallbackProjectName || 'app_db'),
    username: config?.username !== undefined ? config.username : defaultUser,
    password: config?.password !== undefined ? config.password : '',
    ssl: Boolean(config?.ssl),
    sqlitePath: config?.sqlitePath !== undefined ? config.sqlitePath : './dev.db',
  };
}

function escapeEnvValue(raw: string): string {
  return raw
    .replace(/[\x00-\x1f\x7f]+/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

function sanitizeHost(raw: string): string {
  const cleaned = raw.replace(/[\x00-\x1f\x7f\s@/\\?#]+/g, '').trim();
  return cleaned || 'localhost';
}

function sanitizePort(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (!/^\d+$/.test(trimmed)) return fallback;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return fallback;
  return trimmed;
}

function sanitizeSqlitePath(raw: string): string {
  const cleaned = raw.replace(/[\x00-\x1f\x7f]+/g, '').trim();
  if (!cleaned) return './dev.db';
  if (
    cleaned.startsWith('/') ||
    cleaned.startsWith('\\') ||
    /^[A-Za-z]:/.test(cleaned) ||
    cleaned.split(/[\\/]/).some((seg) => seg === '..')
  ) {
    return './dev.db';
  }
  return cleaned;
}

function unescapeQuotedEnvValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const inner = trimmed.slice(1, -1);
    return inner.replace(/\\(["\\])/g, '$1');
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function buildDatabaseUrl(config: DatabaseConfig, mode: 'real' | 'example'): string {
  if (config.engine === 'sqlite') {
    const filePath =
      mode === 'real' ? sanitizeSqlitePath(config.sqlitePath) : './dev.db';
    return `file:${filePath}`;
  }

  const protocol = config.engine;
  const host = mode === 'real' ? sanitizeHost(config.host) : 'localhost';
  const defaultPort = DEFAULT_DB_PORTS[config.engine];
  const port = mode === 'real' ? sanitizePort(config.port, defaultPort) : defaultPort;
  const dbName =
    mode === 'real'
      ? config.databaseName.replace(/[\x00-\x1f\x7f]+/g, '').trim() || 'app_db'
      : 'your_database_name';

  let authPart = '';
  if (mode === 'example') {
    authPart = 'your_db_username:your_db_password@';
  } else {
    const user = config.username.trim();
    const pass = config.password;
    if (user && pass) {
      authPart = `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`;
    } else if (user) {
      authPart = `${encodeURIComponent(user)}@`;
    } else if (pass) {
      authPart = `:${encodeURIComponent(pass)}@`;
    }
  }

  const portPart = port ? `:${port}` : '';
  let sslQuery = '';
  if (config.ssl) {
    if (config.engine === 'postgresql') sslQuery = '?sslmode=require';
    else if (config.engine === 'mysql' || config.engine === 'mariadb') sslQuery = '?ssl=true';
    else if (config.engine === 'mongodb') sslQuery = '?tls=true';
  }

  return `${protocol}://${authPart}${host}${portPart}/${encodeURIComponent(dbName)}${sslQuery}`;
}

export function buildEnvLines(config: DatabaseConfig, mode: 'real' | 'example'): string[] {
  if (config.engine === 'sqlite') {
    const filePath =
      mode === 'real' ? sanitizeSqlitePath(config.sqlitePath) : './dev.db';
    const url = buildDatabaseUrl(config, mode);
    return [
      `DB_ENGINE="sqlite"`,
      `DB_FILE="${escapeEnvValue(filePath)}"`,
      `DATABASE_URL="${escapeEnvValue(url)}"`,
    ];
  }

  const defaultPort = DEFAULT_DB_PORTS[config.engine];
  const host = mode === 'real' ? sanitizeHost(config.host) : 'localhost';
  const port = mode === 'real' ? sanitizePort(config.port, defaultPort) : defaultPort;
  const dbName =
    mode === 'real'
      ? config.databaseName.replace(/[\x00-\x1f\x7f]+/g, '').trim() || 'app_db'
      : 'your_database_name';
  const username = mode === 'real' ? config.username : 'your_db_username';
  const password = mode === 'real' ? config.password : 'your_db_password';
  const url = buildDatabaseUrl(config, mode);

  return [
    `DB_ENGINE="${config.engine}"`,
    `DB_HOST="${escapeEnvValue(host)}"`,
    `DB_PORT="${escapeEnvValue(port)}"`,
    `DB_NAME="${escapeEnvValue(dbName)}"`,
    `DB_USER="${escapeEnvValue(username)}"`,
    `DB_PASSWORD="${escapeEnvValue(password)}"`,
    `DB_SSL="${config.ssl ? 'true' : 'false'}"`,
    `DATABASE_URL="${escapeEnvValue(url)}"`,
  ];
}

export function buildEnvManagedBlock(config: DatabaseConfig, mode: 'real' | 'example'): string {
  const headerComment =
    mode === 'real'
      ? `${CARBON_ENV_START} (Managed by Carbon — NEVER commit .env)`
      : `${CARBON_ENV_START} (Safe template structure managed by Carbon — no secrets)`;
  const lines = buildEnvLines(config, mode);
  return [headerComment, ...lines, CARBON_ENV_END].join('\n');
}

export function mergeManagedEnvContent(
  existingContent: string | null,
  managedBlock: string,
): string {
  if (!existingContent || !existingContent.trim()) {
    return `${managedBlock}\n`;
  }

  const eol = existingContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent.split(/\r?\n/);
  const startIdx = lines.findIndex((line) => line.startsWith(CARBON_ENV_START));
  const endIdx = lines.findIndex(
    (line, idx) => idx > startIdx && line.startsWith(CARBON_ENV_END),
  );

  if (startIdx !== -1 && endIdx !== -1) {
    const before = lines.slice(0, startIdx);
    const after = lines.slice(endIdx + 1);
    const blockLines = managedBlock.split('\n');
    const combined = [...before, ...blockLines, ...after].join(eol);
    return combined.endsWith(eol) ? combined : `${combined}${eol}`;
  }

  const trimmedExisting = existingContent.trimEnd();
  return `${managedBlock}${eol}${eol}${trimmedExisting}${eol}`;
}

export function parseCredentialsFromEnv(envContent: string): {
  username?: string;
  password?: string;
} {
  const result: { username?: string; password?: string } = {};
  const lines = envContent.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1);

    if (key === 'DB_USER') {
      result.username = unescapeQuotedEnvValue(rawVal);
    } else if (key === 'DB_PASSWORD') {
      result.password = unescapeQuotedEnvValue(rawVal);
    }
  }

  return result;
}

const REQUIRED_GITIGNORE_ENV_RULES = ['.env', '.env.local', '.env.*.local', '!.env.example'];
const DEFAULT_GITIGNORE_PROJECT_RULES = [
  'node_modules/',
  'dist/',
  'dist-electron/',
  '.next/',
  'out/',
  'build/',
  'coverage/',
  '*.db',
  '*.db-journal',
  '*.db-shm',
  '*.db-wal',
  '*.log',
  '.DS_Store',
  'Thumbs.db',
];
const DEFAULT_GITATTRIBUTES_RULES = ['.carbon/history.jsonl merge=union'];

export function ensureGitignoreEnvRules(existingContent: string | null): string {
  const eol = existingContent?.includes('\r\n') ? '\r\n' : '\n';
  const existingLines = existingContent ? existingContent.split(/\r?\n/) : [];
  const existingSet = new Set(existingLines.map((l) => l.trim()));

  const missing = REQUIRED_GITIGNORE_ENV_RULES.filter((rule) => !existingSet.has(rule));
  if (missing.length === 0) {
    if (!existingContent) return '';
    return existingContent.endsWith('\n') ? existingContent : `${existingContent}${eol}`;
  }

  const base = existingContent ? existingContent.trimEnd() : '';
  const addition = [
    '# Environment variables (added by Carbon — NEVER commit .env)',
    ...missing,
  ].join(eol);

  if (!base) {
    return `${addition}${eol}`;
  }

  return `${base}${eol}${eol}${addition}${eol}`;
}

export function ensureGitignoreProjectDefaults(existingContent: string | null): string {
  const withEnv = ensureGitignoreEnvRules(existingContent);
  const eol = withEnv.includes('\r\n') ? '\r\n' : '\n';
  const existingSet = new Set(withEnv.split(/\r?\n/).map((l) => l.trim()));
  const missing = DEFAULT_GITIGNORE_PROJECT_RULES.filter((rule) => !existingSet.has(rule));
  if (missing.length === 0) {
    return withEnv;
  }

  const base = withEnv.trimEnd();
  const addition = ['# Dependencies, build output, local DB & OS files (added by Carbon)', ...missing].join(
    eol,
  );
  return base ? `${base}${eol}${eol}${addition}${eol}` : `${addition}${eol}`;
}

export function appendGitignorePattern(existingContent: string | null, rawPattern: string): string {
  const clean = rawPattern.replace(/[\x00-\x1f\x7f]+/g, '').trim();
  if (!clean) {
    return existingContent ?? '';
  }
  const eol = existingContent?.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const exists = lines.some((l) => l.trim() === clean);
  if (exists) {
    if (!existingContent) return '';
    return existingContent.endsWith('\n') ? existingContent : `${existingContent}${eol}`;
  }
  const base = existingContent ? existingContent.trimEnd() : '';
  return base ? `${base}${eol}${clean}${eol}` : `${clean}${eol}`;
}

export function ensureGitattributesDefaults(existingContent: string | null): string {
  const eol = existingContent?.includes('\r\n') ? '\r\n' : '\n';
  const existingSet = new Set(
    (existingContent ? existingContent.split(/\r?\n/) : []).map((l) => l.trim()),
  );
  const missing = DEFAULT_GITATTRIBUTES_RULES.filter((rule) => !existingSet.has(rule));
  if (missing.length === 0) {
    if (!existingContent) return '';
    return existingContent.endsWith('\n') ? existingContent : `${existingContent}${eol}`;
  }
  const base = existingContent ? existingContent.trimEnd() : '';
  const addition = ['# Carbon append-only history log', ...missing].join(eol);
  return base ? `${base}${eol}${eol}${addition}${eol}` : `${addition}${eol}`;
}

export function stripDatabaseSecrets(project: VcmProject): VcmProject {
  if (!project.prd.databaseConfig) {
    return project;
  }
  return {
    ...project,
    prd: {
      ...project.prd,
      databaseConfig: {
        ...project.prd.databaseConfig,
        username: '',
        password: '',
      },
    },
  };
}
