import type { DatabaseEngine, ProjectLanguage, ProjectPrd } from './types';

export const STATIC_STACK_PRESET = 'Static (HTML + CSS + JS)';
export const NEXTJS_PRISMA_PRESET = 'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)';
export const REACT_EXPRESS_PRISMA_PRESET = 'React (Vite) + Express + PostgreSQL (Prisma)';

export type TechStackId = 'static' | 'nextjs-prisma' | 'react-express-prisma';

export interface TechStackProfile {
  id: TechStackId;
  presetValue: string;
  shortName: string;
  summaryId: string;
  summaryEn: string;
  isStatic: boolean;
  layers: {
    frontend: string;
    backend: string | null;
    orm: string | null;
  };
  defaultDbEngine: DatabaseEngine | null;
  directoryLayout: string[];
  routingConvention: { id: string; en: string };
  dataLayerConvention: { id: string; en: string };
  authConvention: { id: string; en: string };
  verifyCommands: string[];
  forbiddenPatterns: { id: string[]; en: string[] };
}

export const TECH_STACK_PROFILES: readonly TechStackProfile[] = [
  {
    id: 'static',
    presetValue: STATIC_STACK_PRESET,
    shortName: 'Static Website',
    summaryId: 'Halaman web ringan langsung di browser tanpa server dan tanpa database.',
    summaryEn: 'Lightweight browser-only static website with no backend or database.',
    isStatic: true,
    layers: {
      frontend: 'HTML5 + CSS3 + Vanilla JS',
      backend: null,
      orm: null,
    },
    defaultDbEngine: null,
    directoryLayout: [
      'index.html (and other HTML pages at root or pages/)',
      'styles/tokens.css (CSS variables from DESIGN_SYSTEM.md)',
      'styles/main.css',
      'scripts/main.js',
      'assets/',
    ],
    routingConvention: {
      id: 'Gunakan tautan HTML standar (<a>) antar halaman statis dan script modular Vanilla JS tanpa bundler berat.',
      en: 'Use standard HTML links (<a>) between static pages and modular Vanilla JS without heavy framework runtimes.',
    },
    dataLayerConvention: {
      id: 'Tidak ada database. Simpan data sementara hanya di memori JS atau localStorage bila diperlukan.',
      en: 'No database layer. Keep transient client state in memory or localStorage only when needed.',
    },
    authConvention: {
      id: 'Tidak ada login atau Role di mode Static.',
      en: 'No authentication or Role guards in Static mode.',
    },
    verifyCommands: [
      'Open index.html in a browser (or run npx serve .) and confirm 0 console errors',
    ],
    forbiddenPatterns: {
      id: [
        'Dilarang membuat backend API, Prisma, database, atau file .env.',
        'Dilarang menambahkan sistem login atau Role.',
      ],
      en: [
        'Do NOT scaffold any backend API, Prisma schema, database, or .env file.',
        'Do NOT add authentication or Role guards.',
      ],
    },
  },
  {
    id: 'nextjs-prisma',
    presetValue: NEXTJS_PRISMA_PRESET,
    shortName: 'Next.js Full-Stack',
    summaryId: 'Frontend dan server menyatu dalam satu proyek TypeScript dengan Prisma ORM.',
    summaryEn: 'Unified TypeScript full-stack app with App Router and Prisma ORM.',
    isStatic: false,
    layers: {
      frontend: 'Next.js App Router + TypeScript + Tailwind',
      backend: 'Next.js Route Handlers',
      orm: 'Prisma ORM',
    },
    defaultDbEngine: 'postgresql',
    directoryLayout: [
      'src/app/ (App Router pages & layout.tsx)',
      'src/app/api/<context>/route.ts (Route Handlers per domain)',
      'src/modules/<context>/ (service, validator, repository)',
      'src/components/ (reusable UI components)',
      'src/lib/prisma.ts (singleton PrismaClient) & src/lib/auth.ts',
      'prisma/schema.prisma & prisma/migrations/',
    ],
    routingConvention: {
      id: 'Wajib Next.js App Router (src/app/) dan Route Handlers (src/app/api/.../route.ts) dengan validasi input Zod.',
      en: 'Use Next.js App Router (src/app/) and Route Handlers (src/app/api/.../route.ts) with Zod input validation.',
    },
    dataLayerConvention: {
      id: 'Wajib Prisma ORM (prisma/schema.prisma) dengan singleton PrismaClient di src/lib/prisma.ts; jalankan prisma generate & prisma migrate dev.',
      en: 'Use Prisma ORM (prisma/schema.prisma) with singleton PrismaClient in src/lib/prisma.ts; run prisma generate & prisma migrate dev.',
    },
    authConvention: {
      id: 'Gunakan middleware Next.js (src/middleware.ts) dan helper sesi di src/lib/auth.ts untuk menegakkan Public/Private serta Role dari PRD.md di UI dan Route Handlers.',
      en: 'Use Next.js middleware (src/middleware.ts) and src/lib/auth.ts session helpers to enforce Public/Private and Roles from PRD.md across UI and Route Handlers.',
    },
    verifyCommands: ['npx prisma validate', 'npm run typecheck', 'npm test', 'npm run build'],
    forbiddenPatterns: {
      id: [
        'Dilarang menggunakan Pages Router (folder pages/) atau mencampur App Router dan Pages Router.',
        'Dilarang mengganti Prisma dengan ORM lain (Drizzle/TypeORM/Sequelize) atau raw SQL tanpa alasan eksplisit.',
        'Dilarang membaca, mencetak, atau melakukan hardcode kredensial dari .env.',
      ],
      en: [
        'Do NOT use Pages Router (pages/ directory) or mix App Router with Pages Router.',
        'Do NOT replace Prisma with another ORM (Drizzle/TypeORM/Sequelize).',
        'Do NOT read, print, or hardcode real secrets from .env.',
      ],
    },
  },
  {
    id: 'react-express-prisma',
    presetValue: REACT_EXPRESS_PRISMA_PRESET,
    shortName: 'React + Express',
    summaryId: 'Frontend React dan server Express.js terpisah rapi dalam TypeScript dengan Prisma ORM.',
    summaryEn: 'Cleanly separated React (Vite) frontend and Express.js TypeScript API with Prisma ORM.',
    isStatic: false,
    layers: {
      frontend: 'React (Vite) + TypeScript + Tailwind',
      backend: 'Express.js + TypeScript',
      orm: 'Prisma ORM',
    },
    defaultDbEngine: 'postgresql',
    directoryLayout: [
      'client/src/pages/ & client/src/components/ (React Vite + Tailwind)',
      'client/src/lib/api.ts (centralized HTTP client)',
      'server/src/index.ts (Express entry + CORS + error handler)',
      'server/src/modules/<context>/ (router.ts, controller.ts, service.ts, schema.ts)',
      'server/src/middleware/auth.ts (session & Role verification)',
      'server/src/lib/prisma.ts (singleton PrismaClient)',
      'server/prisma/schema.prisma & server/prisma/migrations/',
    ],
    routingConvention: {
      id: 'Frontend memakai React Router (client/src/pages/). Backend memakai Express Router di bawah prefix /api/v1/<context> dengan validasi input Zod.',
      en: 'Frontend uses React Router (client/src/pages/). Backend uses Express Router under /api/v1/<context> with Zod request validation.',
    },
    dataLayerConvention: {
      id: 'Wajib Prisma ORM (server/prisma/schema.prisma) dengan singleton PrismaClient di server/src/lib/prisma.ts; jalankan prisma generate & prisma migrate dev.',
      en: 'Use Prisma ORM (server/prisma/schema.prisma) with singleton PrismaClient in server/src/lib/prisma.ts; run prisma generate & prisma migrate dev.',
    },
    authConvention: {
      id: 'Gunakan route guard di client dan Express middleware (server/src/middleware/auth.ts) untuk menegakkan Public/Private serta Role dari PRD.md.',
      en: 'Use client route guards and Express auth middleware (server/src/middleware/auth.ts) to enforce Public/Private and Roles from PRD.md.',
    },
    verifyCommands: ['npx prisma validate', 'npm run typecheck', 'npm test', 'npm run build'],
    forbiddenPatterns: {
      id: [
        'Dilarang mengganti Express.js dengan NestJS/Fastify/Next.js API.',
        'Dilarang mengganti Prisma dengan ORM lain (Drizzle/TypeORM/Sequelize).',
        'Dilarang memanggil database langsung dari folder client/ atau hardcode kredensial dari .env.',
      ],
      en: [
        'Do NOT swap Express.js for NestJS, Fastify, or Next.js.',
        'Do NOT replace Prisma with another ORM (Drizzle/TypeORM/Sequelize).',
        'Do NOT access the database directly from client/ or hardcode secrets from .env.',
      ],
    },
  },
] as const;

export const TECH_STACK_PRESETS: readonly string[] = TECH_STACK_PROFILES.map(
  (profile) => profile.presetValue,
);

export function isStaticStack(
  input: Pick<ProjectPrd, 'techStackPreset'> | string | undefined,
): boolean {
  const preset = typeof input === 'string' ? input : (input?.techStackPreset ?? '');
  const normalized = preset.trim().toLowerCase();
  return normalized === STATIC_STACK_PRESET.toLowerCase() || normalized.startsWith('static (html');
}

export function resolveTechStackProfile(
  input: Pick<ProjectPrd, 'techStackPreset'> | string | undefined,
): TechStackProfile {
  if (isStaticStack(input)) {
    return TECH_STACK_PROFILES[0];
  }
  const preset = typeof input === 'string' ? input : (input?.techStackPreset ?? '');
  const normalized = preset.trim().toLowerCase();
  if (normalized.includes('express') || normalized.includes('vite')) {
    return TECH_STACK_PROFILES[2];
  }
  return TECH_STACK_PROFILES[1];
}

export function getPrismaProvider(engine: DatabaseEngine): string {
  return engine === 'mariadb' ? 'mysql' : engine;
}

export function formatDatabaseLayerLabel(
  profile: TechStackProfile,
  dbEngineLabel: string,
): string | null {
  if (profile.isStatic || !profile.layers.orm) return null;
  return `${dbEngineLabel} + ${profile.layers.orm}`;
}

export function formatTargetAppLanguageRule(lang: ProjectLanguage): string {
  if (lang === 'id') {
    return 'APP UI COPY LANGUAGE (MANDATORY): Write all user-facing UI text (labels, buttons, headings, placeholders, empty states, and user-facing validation/error messages) in natural Bahasa Indonesia. Keep code identifiers, file paths, route paths, and Prisma model field names clean and consistent with the repo.';
  }
  return 'APP UI COPY LANGUAGE (MANDATORY): Write all user-facing UI text (labels, buttons, headings, placeholders, empty states, and user-facing validation/error messages) in clear English.';
}

export function formatFinalReportFormatLines(): string[] {
  return [
    '<FINAL_REPORT_FORMAT>',
    'When finished, respond concisely with ONLY these 4 sections:',
    '1. Files Created/Modified: exact relative paths.',
    '2. Commands Executed & Results: exact command + PASS/FAIL + short proof line.',
    '3. Manual Actions Needed (if any): e.g., start database / click button in Carbon.',
    '4. Assumptions or Blockers: write "None" if everything is clear and passing.',
    '</FINAL_REPORT_FORMAT>',
  ];
}

export function formatDockerGuideLines(options: {
  lang?: ProjectLanguage;
  useDocker: boolean;
  dbEngine: DatabaseEngine;
  dbEngineLabel: string;
  isStatic: boolean;
}): string[] {
  const { useDocker, dbEngine, dbEngineLabel, isStatic } = options;
  if (isStatic) return [];

  if (!useDocker) {
    return [
      'DOCKER MODE: DISABLED (Local Host Only).',
      '- Run the app and database directly on the local machine.',
      '- FORBIDDEN: Do NOT create `Dockerfile`, `.dockerignore`, or `docker-compose.yml`.',
    ];
  }

  const dbServiceLine =
    dbEngine === 'sqlite'
      ? 'Mount the SQLite database file on a persistent named volume in `docker-compose.yml`.'
      : `Add a \`${dbEngineLabel}\` database service with a persistent named volume and a real \`healthcheck\` in \`docker-compose.yml\`.`;

  return [
    'DOCKER MODE: ENABLED (MANDATORY).',
    '- Create a multi-stage Node.js LTS `Dockerfile` that runs as a non-root user and executes `npx prisma generate` during build.',
    '- Create `.dockerignore` containing: `node_modules`, `.env`, `.git`, `.carbon`, `dist`, `.next`.',
    `- Create \`docker-compose.yml\` with an \`app\` service reading variables via \`\${VAR}\` (NEVER hardcode secrets). ${dbServiceLine}`,
    '- Run `docker compose config` and confirm exit code 0.',
  ];
}

export function formatStackBlueprintLines(
  profile: TechStackProfile,
  options: {
    lang?: ProjectLanguage;
    dbEngine: DatabaseEngine;
    dbEngineLabel: string;
    useDocker: boolean;
  },
): string[] {
  const { dbEngine, dbEngineLabel, useDocker } = options;
  const prismaProvider = getPrismaProvider(dbEngine);
  const dbLayerLabel = formatDatabaseLayerLabel(profile, dbEngineLabel);
  const dockerLines = formatDockerGuideLines({
    useDocker,
    dbEngine,
    dbEngineLabel,
    isStatic: profile.isStatic,
  });
  const verifyList =
    useDocker && !profile.isStatic
      ? [...profile.verifyCommands, 'docker compose config']
      : profile.verifyCommands;

  const formatDockerBullet = (line: string) =>
    line.startsWith('- ') ? `  ${line}` : `- ${line}`;

  return [
    `<TECH_STACK_CONTRACT name="${profile.shortName}">`,
    `- Frontend: ${profile.layers.frontend}`,
    ...(profile.layers.backend ? [`- Backend Server: ${profile.layers.backend}`] : []),
    ...(dbLayerLabel
      ? [`- Database & ORM: ${dbLayerLabel} (EXACT Prisma datasource provider = "${prismaProvider}")`]
      : []),
    ...(!profile.isStatic
      ? [`- Docker: ${useDocker ? 'ENABLED (create Dockerfile & docker-compose.yml)' : 'DISABLED (do NOT create Docker files)'}`]
      : []),
    '- Exact Directory Layout (FOLLOW THIS STRUCTURE):',
    ...profile.directoryLayout.map((entry) => `  - \`${entry}\``),
    `- Routing & API Rule: ${profile.routingConvention.en}`,
    `- Data Layer Rule: ${profile.dataLayerConvention.en}`,
    `- Auth & Role Rule: ${profile.authConvention.en}`,
    ...dockerLines.map(formatDockerBullet),
    `- Mandatory Verification Commands: ${verifyList.map((cmd) => `\`${cmd}\``).join(' -> ')}`,
    '- FORBIDDEN PATTERNS (NEVER DO THESE):',
    ...profile.forbiddenPatterns.en.map((rule) => `  - ${rule}`),
    '</TECH_STACK_CONTRACT>',
  ];
}

export function formatStackSliceHintLines(
  profile: TechStackProfile,
  options: {
    lang?: ProjectLanguage;
    dbEngine: DatabaseEngine;
    dbEngineLabel: string;
  },
): string[] {
  const { dbEngine, dbEngineLabel } = options;
  const prismaProvider = getPrismaProvider(dbEngine);
  const dbLayerLabel = formatDatabaseLayerLabel(profile, dbEngineLabel);

  return [
    `<ACTIVE_STACK name="${profile.shortName}">`,
    `- Frontend: ${profile.layers.frontend}${profile.layers.backend ? ` | Server: ${profile.layers.backend}` : ''}${dbLayerLabel ? ` | Database: ${dbLayerLabel} (Prisma provider="${prismaProvider}")` : ''}`,
    `- Routing Rule: ${profile.routingConvention.en}`,
    `- Data Layer Rule: ${profile.dataLayerConvention.en}`,
    `- Mandatory Verify: ${profile.verifyCommands.map((cmd) => `\`${cmd}\``).join(' -> ')}`,
    '</ACTIVE_STACK>',
  ];
}

export function formatAntiHallucinationRules(options: {
  lang?: ProjectLanguage;
  isStatic: boolean;
  verifyCommands: string[];
  useDocker?: boolean;
}): string[] {
  const { isStatic, verifyCommands, useDocker = false } = options;
  const cmds =
    useDocker && !isStatic ? [...verifyCommands, 'docker compose config'] : verifyCommands;
  const formattedCmds = cmds.map((cmd) => `\`${cmd}\``).join(' -> ');

  return [
    '<CRITICAL_RULES_ANTI_HALLUCINATION>',
    '1. INSPECT BEFORE EDITING: Read `package.json`, `tsconfig.json` (if present), actual folder layout, and target files BEFORE writing code. NEVER invent import paths, package versions, env var names, or files you have not seen.',
    isStatic
      ? '2. OBEY THE SPEC STRICTLY: Build ONLY the pages, sections, and design tokens listed in `docs/specs/*.md`. DO NOT add backend servers, databases, `.env`, or heavy JS frameworks.'
      : '2. OBEY THE SPEC STRICTLY: Implement ONLY the pages, Roles, endpoints, parameters, and tables/columns listed in `docs/specs/*.md`. DO NOT invent extra features, tables, Roles, or unrequested dependencies.',
    isStatic
      ? '3. NO FAKE OR INCOMPLETE CODE: Do NOT invent fake external API URLs, leave blank sections, or write `TODO` placeholders.'
      : '3. NO FAKE OR INCOMPLETE CODE: Do NOT leave `TODO` placeholders, empty handlers, fake URLs, or hardcoded mock arrays where real Prisma database queries are required.',
    '4. STOP ON AMBIGUITY OR ERROR (DO NOT GUESS): If specs contradict each other, required data is missing, or a command fails in an unexpected way, STOP immediately and ask the user with the exact error text. Never silently guess or bypass checks.',
    `5. REAL VERIFICATION ONLY: Run ${formattedCmds} in order and fix every error until exit code is 0. NEVER claim "done", "passing", or "verified" unless you actually ran the commands and saw them succeed.`,
    '</CRITICAL_RULES_ANTI_HALLUCINATION>',
  ];
}

export function formatEndpointSecurityAuditLines(_lang?: ProjectLanguage): string[] {
  return [
    '<MANDATORY_SECURITY_AUDIT standard="OWASP Top 10:2025 + Basic Security">',
    'Check ALL 6 items before finishing every server endpoint:',
    '1. [A01 Access Control & Anti-IDOR]: Verify session and exact Role ON THE SERVER inside the handler/middleware (hiding a UI button is NOT security). When accepting `:id`, query with ownership scope (e.g., `where: { id, userId: session.userId }`) unless caller has an authorized Admin role.',
    '2. [A05 Input Validation & Anti-Injection]: Parse ALL `:path`, `?query`, and JSON body inputs with Zod BEFORE touching the DB (strict types, min/max lengths, allowed enums). Use parameterized Prisma queries ONLY. FORBIDDEN: string-concatenated raw SQL or unvalidated spreads like `prisma.model.create({ data: req.body })`.',
    '3. [A02 & A04 Config & Secrets]: Never leak stack traces, SQL errors, or raw exception objects to clients. Hash passwords with `bcrypt` or `argon2`. Restrict CORS to explicit allowed origins. Read credentials ONLY from `process.env` (never read/print `.env`, never hardcode secrets).',
    '4. [Basic Security Hygiene]: Enforce request body size limits, enforce max pagination caps on list `?query` endpoints (e.g., `limit` clamped 1..100), apply rate limiting on auth/write/delete endpoints, escape untrusted output against XSS, and enforce CSRF protection on cookie-based state-changing requests.',
    '5. [A09 & A10 Safe Logging & Errors]: Return accurate HTTP statuses (`400` bad input, `401` unauthenticated, `403` forbidden, `404` not found, `500` generic server error). Log error IDs/context safely WITHOUT passwords, tokens, cookies, or `.env` values.',
    '6. [Mandatory Security Tests]: Add automated tests verifying: (a) unauthenticated request -> `401`, (b) wrong Role -> `403`, (c) invalid param/query/body -> `400`, (d) cross-user record access (IDOR) -> `403` or `404`.',
    '</MANDATORY_SECURITY_AUDIT>',
  ];
}
