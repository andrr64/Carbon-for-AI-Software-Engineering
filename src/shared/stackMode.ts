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
      'src/lib/validate.ts (centralized Zod .strict() request validator & 400 error formatter)',
      'prisma/schema.prisma & prisma/migrations/',
    ],
    routingConvention: {
      id: 'Wajib Next.js App Router (src/app/) dan Route Handlers (src/app/api/.../route.ts) dengan validasi ketat Zod .strict() + .safeParse() pada params, query, dan body.',
      en: 'Use Next.js App Router (src/app/) and Route Handlers (src/app/api/.../route.ts) with strict Zod .strict() + .safeParse() validation on params, query, and body.',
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
        'Do NOT pass raw unvalidated `await req.json()`, `searchParams`, or `params` directly into Prisma or use `as Type` casts instead of Zod `.safeParse()`.',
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
      'server/src/middleware/validate.ts (centralized Zod .strict() middleware for params, query, body)',
      'server/src/lib/prisma.ts (singleton PrismaClient)',
      'server/prisma/schema.prisma & server/prisma/migrations/',
    ],
    routingConvention: {
      id: 'Frontend memakai React Router (client/src/pages/). Backend memakai Express Router di bawah prefix /api/v1/<context> dengan validasi ketat Zod .strict() + .safeParse() pada params, query, dan body.',
      en: 'Frontend uses React Router (client/src/pages/). Backend uses Express Router under /api/v1/<context> with strict Zod .strict() + .safeParse() validation on params, query, and body.',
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
        'Do NOT pass raw unvalidated `req.body`, `req.query`, or `req.params` directly into Prisma or use `as Type` casts instead of Zod `.safeParse()`.',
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
      ? '2. OBEY THE SPEC STRICTLY: Build ONLY the pages, sections, and design tokens listed in `docs/specs/*.md`. DO NOT add backend servers, databases, `.env`, or heavy JS frameworks. DO NOT invent global navbars, sidebars, or auto-generated links to other pages unless explicitly declared in that page\'s Sections, outgoing Navigation Links, or its own Page Bounded Context Menu Items.'
      : '2. OBEY THE SPEC STRICTLY: Implement ONLY the pages, Roles, endpoints, parameters, and tables/columns listed in `docs/specs/*.md`. DO NOT invent extra features, tables, Roles, or unrequested dependencies. DO NOT invent global navbars, sidebars, or auto-generated links to other pages unless explicitly declared in that page\'s Sections, outgoing Navigation Links, or its own Page Bounded Context Menu Items.',
    isStatic
      ? '3. NO FAKE OR INCOMPLETE CODE: Do NOT invent fake external API URLs, leave blank sections, or write `TODO` placeholders.'
      : '3. NO FAKE OR INCOMPLETE CODE: Do NOT leave `TODO` placeholders, empty handlers, fake URLs, or hardcoded mock arrays where real Prisma database queries are required.',
    '4. STOP ON AMBIGUITY OR ERROR (DO NOT GUESS): If specs contradict each other, required data is missing, or a command fails in an unexpected way, STOP immediately and ask the user with the exact error text. Never silently guess or bypass checks.',
    `5. REAL VERIFICATION ONLY: Run ${formattedCmds} in order and fix every error until exit code is 0. NEVER claim "done", "passing", or "verified" unless you actually ran the commands and saw them succeed.`,
    '</CRITICAL_RULES_ANTI_HALLUCINATION>',
  ];
}

export function formatServerZodValidationLines(): string[] {
  return [
    '<MANDATORY_ZOD_SERVER_VALIDATION library="zod">',
    'Every server endpoint, Route Handler, and Express controller MUST enforce strict runtime validation using **Zod** (`zod`) before ANY business logic or Prisma query:',
    '1. [Single Validation Library & Central Helper]: Install `zod` in the server package (check `package.json` first). Create ONE reusable helper (`src/lib/validate.ts` in Next.js or `server/src/middleware/validate.ts` in Express) that calls `.safeParse()`, rejects invalid input immediately with HTTP `400` and safe field-level errors (never stack traces, internal paths, or raw SQL details).',
    '2. [Validate ALL Request Surfaces]: Define explicit Zod schemas for:',
    '   - `params`: strict ID format matching `SCHEMA.md` (`z.string().uuid()`, `z.string().cuid()`, ULID regex, or `z.coerce.number().int().positive()`).',
    '   - `query`: explicit allowlists (`z.enum(...)` for sort/status/filter), pagination clamped via `z.coerce.number().int().min(1).max(100)` with safe defaults, and optional booleans/search strings bounded with `.trim().max(200)`.',
    '   - `body`: wrap EVERY `z.object({ ... }).strict()` so unknown/extra fields (mass-assignment attempts like `role`, `isAdmin`, `userId`, `id`, `createdAt`) return `400`. Explicitly reject prototype-pollution keys (`__proto__`, `constructor`, `prototype`).',
    '   - `headers` / file uploads: validate allowlisted MIME types, file extensions, and max byte sizes before reading or storing bytes.',
    '3. [Strict Bounds, Types & DoS Protection]: Enforce `.trim().min().max()` matching `SCHEMA.md` `maxLength` constraints, `.finite()` on numbers, `.nonnegative()` on unsigned columns, reject null bytes (`\\0`) in strings, and cap password lengths (`.min(8).max(128)` on signup/change, `.min(1).max(128)` on login) to prevent password-hashing DoS.',
    '4. [Type Safety & Anti-Bypass]: Derive request/service TypeScript types using `z.infer<typeof ...Schema>`. Pass ONLY explicitly allowlisted fields from `parsed.data` into Prisma queries. FORBIDDEN: `prisma.model.create({ data: req.body })`, `await req.json()` cast with `as Type`, `z.any()`, `z.unknown()` on structured payloads, or `.passthrough()` on write schemas.',
    '5. [Safe Response DTO]: NEVER return `password_hash` / password columns, salts, tokens, or internal fields from API handlers; always use explicit Prisma `select` or a response DTO mapper.',
    '6. [Malformed JSON & Body Limits]: Catch JSON parse errors and return `400` cleanly, and enforce a bounded request body size limit (e.g., `1mb` JSON limit on Express; explicit size guard on Route Handlers).',
    '7. [Mandatory Payload Transport Security (CWE-598 / OWASP A02)]: NEVER accept or send `username`, `password`/`kata_sandi`, account registration/PII (`email`, `phone`/`no_hp`, `nik`/`ktp`/`kk`/`npwp`, `nama_lengkap`, `alamat`, `tanggal_lahir`), `token`/`jwt`/`cookie`/`api_key`/`secret`, `otp`/`pin`, financial data (`no_rekening`/`card_number`/`cvv`/`gaji`), or write/mutation payloads in URL `?query` strings or `:path` segments (e.g., FORBIDDEN: `/api/login?username=...&password=...`, even if CRUD includes `read`). Accept ALL auth, login, register, account, PII, create, update, and sensitive inputs strictly inside the `application/json` request body validated with Zod `.strict()`. Reject sensitive query params with HTTP `400`, and reserve URL `?query` strictly for non-sensitive read pagination, search, filter, and sort parameters.',
    '</MANDATORY_ZOD_SERVER_VALIDATION>',
  ];
}

export function formatEndpointSecurityAuditLines(_lang?: ProjectLanguage): string[] {
  return [
    '<MANDATORY_SECURITY_AUDIT standard="OWASP Top 10:2025 + Server Cybersecurity">',
    'Audit and satisfy ALL 6 server security pillars before finishing every backend module or endpoint:',
    '1. [A01 Access Control, Anti-IDOR & A07 Auth Hardening]: Verify session and exact Role ON THE SERVER inside every handler/middleware (hiding a UI button is NOT security; never trust client-sent role or userId). For `:id` queries, scope by ownership (`where: { id, userId: session.userId }`) unless caller holds an authorized Admin role. Hash passwords strictly according to `<PASSWORD_HASH_CONTRACT>` (default `argon2id` or `bcrypt` with cost >= 12), use `HttpOnly; Secure; SameSite=Lax` cookies, rotate session tokens on login/privilege change, and enforce rate limiting on auth, write, and destructive endpoints.',
    '2. [Strict Validation & Anti-Mass-Assignment (A05, A06, A08)]: Parse ALL JSON `body`, `:path`, `?query`, and header inputs with **Zod `.strict()` + `.safeParse()`** (see `<MANDATORY_ZOD_SERVER_VALIDATION>`) BEFORE business logic or DB calls, deriving types with `z.infer` and rejecting unknown keys plus `__proto__`/`constructor`/`prototype`. NEVER accept credentials, `username`, PII/account fields (`nik`, `ktp`, `kk`, `npwp`, `password`, `email`, `phone`/`no_hp`, `alamat`, `tanggal_lahir`, `otp`, `pin`, `token`, `rekening`/card), or write payloads in URL `?query` (CWE-598). For file uploads, verify allowlisted MIME type, magic bytes, extension, and max byte size.',
    '3. [Anti-Injection - SQLi, NoSQLi, Command, Template, XSS (A05)]: Use parameterized Prisma queries ONLY. FORBIDDEN: string-concatenated SQL, `$queryRawUnsafe`, unvalidated spreads like `prisma.model.create({ data: req.body })`, shell interpolation (`exec`/`execSync` with user input), `eval`, or `new Function`. Escape untrusted output wherever HTML/email/markdown is rendered.',
    '4. [Anti-Path-Traversal & Anti-SSRF (A01, A05)]: NEVER pass user-supplied filenames or paths directly to filesystem APIs. Reject `..`, `/`, `\\`, null bytes (`\\0`), and encoded traversal (`%2e%2e`, `%2f`, `%5c`); prefer UUID or allowlisted basenames. Canonicalize with `path.resolve(baseDir, safeName)`, confirm `path.relative(baseDir, target)` stays inside `baseDir` (never `..` or absolute), and run `fs.lstat`/`fs.realpath` symlink-escape checks. For outbound HTTP fetches, block private/loopback/metadata IPs (`127.0.0.1`, `169.254.169.254`, `10.0.0.0/8`, `::1`) and restrict targets to explicit HTTPS allowlists.',
    '5. [Cybersecurity Headers, Secrets & Supply Chain (A02, A03, A04)]: Set `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (`frame-ancestors \'none\'`), `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` (production). Restrict CORS to explicit allowed origins and enforce CSRF protection on cookie-based state-changing requests. Read credentials ONLY from `process.env` (never read/print/hardcode `.env`), never leak stack traces or SQL errors, and use only verified dependencies from `package.json` (A03).',
    '6. [A09 & A10 Safe Logging, Errors & Mandatory Security Tests]: Return accurate HTTP statuses (`400` bad input, `401` unauthenticated, `403` forbidden, `404` not found, `429` rate limited, `500` generic server error). Log error IDs/context WITHOUT passwords, tokens, cookies, PII, or `.env` values. Write automated tests verifying: (a) unauthenticated -> `401`, (b) wrong Role -> `403`, (c) invalid/extra-key/injection payload -> `400`, (d) cross-user IDOR -> `403` or `404`, (e) path traversal (`../`, `%2e%2e`) -> rejected (`400` or `403`), (f) auth/sensitive endpoints reject or ignore credentials/PII passed via URL `?query` (e.g., `/api/login?username=...&password=...`).',
    '</MANDATORY_SECURITY_AUDIT>',
  ];
}

export function formatFrontendSecurityAuditLines(options?: {
  isStatic?: boolean;
}): string[] {
  const isStatic = Boolean(options?.isStatic);
  return [
    '<MANDATORY_FRONTEND_SECURITY_AUDIT standard="OWASP Top 10:2025 + Frontend Cybersecurity">',
    'Audit and satisfy ALL 5 frontend security pillars before finishing every page or UI component:',
    isStatic
      ? '1. [OWASP Top 10:2025 & Static Cybersecurity Hygiene (A02, A03, A04)]: Zero hardcoded secrets, API keys, or tokens in HTML/CSS/JS. Load only verified HTTPS third-party assets with Subresource Integrity (SRI) where applicable (A03 Supply Chain). Keep JS modular and CSP-compatible (no inline event handlers like `onclick=`). Always prevent native query-string form submission (`e.preventDefault()`) for personal/sensitive fields, and never store sensitive personal data in `localStorage` or URL query strings.'
      : '1. [OWASP Top 10:2025 & Frontend Cybersecurity Hygiene (A01, A02, A03, A04)]: Never rely on hidden buttons or client-only route checks as security (the server enforces auth and Roles). Never expose secrets, private keys, or `.env` values in `NEXT_PUBLIC_*`, `VITE_*`, or client bundles. Never store raw passwords or privileged secrets in `localStorage`, `sessionStorage`, or URL query strings. NEVER send credentials, login/register payloads, tokens, or PII (`username`, `password`, `email`, `phone`/`no_hp`, `nik`/`ktp`/`kk`/`npwp`, `alamat`, `tanggal_lahir`, `otp`/`pin`, `rekening`/card) via URL `?query` strings, `:path` segments, unprevented native form submits, or router query navigation; always call `e.preventDefault()` on forms and send auth, account/PII, and write calls with `Content-Type: application/json` and `JSON.stringify(payload)`. Use only verified dependencies from `package.json` and HTTPS assets (A03 Supply Chain).',
    '2. [Anti-Injection & Anti-XSS (A05)]: Rely on framework auto-escaping (React JSX) or safe DOM APIs (`textContent`, `createElement`) in Vanilla JS. FORBIDDEN: `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, or string-based `setTimeout`/`setInterval`. Sanitize EVERY dynamic `href`, `src`, and `action` URL: allow ONLY `/`, `#`, `https://`, `http://`, `mailto:`, `tel:` and strictly block `javascript:`, `data:`, and `vbscript:`. Add `rel="noopener noreferrer"` on every external `target="_blank"` link.',
    '3. [Strict Frontend Validation (A05, A06, A08)]: Validate ALL form fields, route params, query strings, and file inputs strictly (`Zod .strict()` in TypeScript/React/Next.js or strict explicit validators in Vanilla JS) enforcing types, trimmed non-empty strings, min/max lengths, finite numeric ranges, allowlisted enums, and file MIME/extension/size bounds BEFORE rendering or submitting. Reject unknown keys and block prototype-pollution keys (`__proto__`, `constructor`, `prototype`).',
    '4. [Anti-Traversal & Anti-Open-Redirect (A01, A05)]: Strip or reject `..`, `\\`, `%2e%2e`, `%2f`, `%5c`, and null bytes (`\\0`) in dynamic route params, asset paths, and query parameters so client routing or fetches can NEVER traverse directories. Validate every redirect or return URL (`?next=`, `?redirect=`, post-login target) to accept ONLY single-leading-slash relative internal paths (reject `//`, `http://`, `https://`, `javascript:`).',
    '5. [Safe Browser Encoding & Error Handling (A09, A10)]: Use `URLSearchParams` or `encodeURIComponent` ONLY for allowlisted non-sensitive read query params (pagination, public search, filters, sort) — NEVER for credentials, tokens, or PII. Never render raw backend stack traces, SQL errors, or sensitive tokens in UI alerts, toasts, or console logs; display clear user-safe error messages.',
    '</MANDATORY_FRONTEND_SECURITY_AUDIT>',
  ];
}

export function formatAntislopContractLines(options?: {
  scope?: 'full' | 'copy_only';
}): string[] {
  const scope = options?.scope ?? 'full';
  if (scope === 'copy_only') {
    return [
      '<MANDATORY_ANTISLOP_COPYWRITING scope="api_messages">',
      'Write all user-facing API validation, error, and success messages in natural, direct human language matching the target app language:',
      '1. State the exact cause and actionable next step (e.g., name which field is missing or invalid and the allowed format). Avoid vague filler like "Error occurred" or "Invalid request".',
      '2. FORBIDDEN: AI buzzwords (unlock, elevate, empower, seamless, robust, cutting-edge, revolutionary, next-level, game-changer), robotic apologies, chatbot filler, em dashes, exclamation spam, raw stack traces, or SQL error text.',
      '3. Honest data only: NEVER invent fake names (e.g., John Doe / johndoe@example.com), fake testimonials, or fabricated metrics/counts in API responses or seed scripts.',
      '</MANDATORY_ANTISLOP_COPYWRITING>',
    ];
  }

  return [
    '<MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING skills="antislop-ui, antislop-human, antislop-copywriting">',
    'Follow all three Antislop quality pillars on every screen, component, state, and word:',
    '1. [ANTISLOP-UI - Visual Hierarchy, Real Controls & Honest Data]:',
    '   - Derive colors, typography, radii, and elevation strictly from `docs/specs/DESIGN_SYSTEM.md` (max 2-3 core colors + 1 deliberate accent). FORBIDDEN as defaults: generic blue-purple/cyan/rainbow gradients, blurred radial hero orbs, excessive glassmorphism (max 1-2 elements), glow everywhere, uniform pill radii on every element, heavy shadows on every card, decorative background grids, nested box-inside-box clutter, decorative colored left stripes, eyebrow pill badges duplicating the H1, fake terminal windows, emoji scattered in headings/bullets/buttons, generic AI icons (sparkle/magic/lightning/robot), or decorative glowing/pulsing status dots.',
    '   - Shape layout around actual content and the primary user decision (no monotonous template sections, forced bento grids, forced 3-column pricing, invented stat cards, or filler activity feeds).',
    '   - Zero dead links, zero non-functional buttons, and zero placebo controls (every search, filter, sort, export, and form control must perform its real action or be omitted).',
    '   - Honest data only: NEVER fabricate numbers, customer logos, testimonials, or `John Doe` / `johndoe@example.com` filler. Empty, loading, and error states must name the cause and next action. Set explicit `width`/`height` or `aspect-ratio` on media, never lazy-load the hero image (`fetchpriority="high"`), and avoid render-blocking scripts.',
    '2. [ANTISLOP-HUMAN - Accessibility, Contrast, Keyboard & Affordances]:',
    '   - Meet WCAG AA contrast in both light and dark themes: at least 4.5:1 for normal text, 3:1 for large text (18px+), and 3:1 non-text contrast for borders, icons, focus rings, and chart segments (add a scrim or solid block behind text over photos/gradients; never guess grey-on-grey).',
    '   - Full keyboard support: logical tab order matching visual order, visible high-contrast `:focus-visible` ring on every interactive control (FORBIDDEN: `outline: none` without replacement), dialogs closable with `Escape`, native `<button type="button">` for actions and `<a href>` for navigation (never `<div onClick>`), visible `<label for>` on every input, and `aria-label` + `aria-hidden="true"` on icon-only controls.',
    '   - Clear affordances & ergonomics: `cursor: pointer` on enabled controls, `cursor: not-allowed` with real disabled blocking, distinct hover/active/disabled states, never communicate status by color alone (pair color with text and icon), support 200% text zoom without clipping, keep mobile inputs visible above the on-screen keyboard, and respect `prefers-reduced-motion: reduce` (no endless loops).',
    '3. [ANTISLOP-COPYWRITING - Human, Specific, Non-Slop Copy]:',
    '   - Write plain, specific, natural human copy in the target app language. FORBIDDEN: AI buzzwords (unlock, elevate, empower, delve, showcase, seamless, robust, cutting-edge, revolutionary, next-level, game-changer), significance inflation ("the future of X", "a new era"), temporal runway clichés ("In today\'s fast-paced world"), chatbot openers/closers, vague quantifiers ("a myriad of", "countless"), negative parallelism ("It\'s not just X, it\'s Y"), staccato drama, theatrical takeaways, or forced rule-of-three lists.',
    '   - Use ZERO em dashes in generated UI copy, avoid excessive exclamation marks and ALL-CAPS shouting clauses, prefer active voice with plain verbs (avoid "serves as", "boasts", "conduct an analysis of"), write concrete action CTAs (e.g., "Simpan Unit" / "Save Unit"), and never invent claims, customer counts, testimonials, names, or dates.',
    '</MANDATORY_ANTISLOP_UI_HUMAN_COPYWRITING>',
  ];
}

export function formatColorTheoryContractLines(): string[] {
  return [
    '<MANDATORY_COLOR_THEORY_CONTRACT standard="60-30-10 + WCAG AA Polarity">',
    'Apply strict color theory and luminance polarity on EVERY UI screen, component, chart, and state:',
    '1. [60-30-10 Visual Hierarchy]: Allocate 60% to neutral canvas/surfaces (`--bg-canvas`, `--bg-surface`), 30% to neutral text hierarchy, borders, and secondary containers, and 10% to primary/accent ONLY for primary CTAs, active nav states, and semantic status feedback.',
    '2. [Light Mode Anti-Washout Rules (MANDATORY on white / 50 / 100 surfaces)]:',
    '   - NEVER use bright or light shades (`100`-`500` of yellow, amber, lime, cyan, emerald, sky, or grey `200`-`400`) for text or icons on white or light backgrounds.',
    '   - Colored text, links, active tab labels, badge text, and icons on light surfaces MUST use `--primary-subtle-text` or Tailwind shade `700`-`900` (WCAG AA >= 4.5:1).',
    '   - Secondary and muted copy on light surfaces MUST use `--text-secondary` or `--text-muted` (shade `600`-`900`; NEVER `gray-300` or `gray-400`).',
    '   - Buttons with bright fills (yellow, amber, lime, cyan, light green) MUST use dark text (`--primary-on` / `#09090b`), NEVER `text-white`.',
    '   - Input, card, and divider borders on light surfaces MUST meet >= 3:1 non-text contrast (`--border-default` / shade `300`-`400`, never invisible `100` borders).',
    '3. [Dark Mode Polarity Rules (MANDATORY on 900 / 950 surfaces)]:',
    '   - Body and muted copy MUST use `--text-primary` / `--text-secondary` / `--text-muted` (shade `50`-`400`; NEVER dark `600`-`800` text on dark backgrounds).',
    '   - Colored text, links, and icons on dark surfaces MUST use shade `300`-`400` (`--primary-subtle-text` in `.dark`).',
    '   - Separate layers via surface lightness steps (`--bg-canvas` -> `--bg-surface` -> `--bg-elevated`) and subtle `1px` borders, not heavy shadows or glows.',
    '4. [Token-First & Media Scrim Discipline]: Always reference semantic CSS variables from `docs/specs/DESIGN_SYSTEM.md` (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--text-secondary`, `--text-muted`, `--primary-default`, `--primary-on`, `--primary-subtle`, `--primary-subtle-text`, `--border-default`) instead of guessing ad-hoc colors. NEVER place white text directly over a photo, video, or bright gradient without a dark scrim (`rgba(0,0,0,0.55)` or darker) guaranteeing >= 4.5:1 contrast across the whole text area.',
    '</MANDATORY_COLOR_THEORY_CONTRACT>',
  ];
}
