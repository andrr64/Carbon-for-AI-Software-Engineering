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
      'index.html (dan halaman HTML lain di root atau pages/)',
      'styles/tokens.css (CSS variables dari DESIGN_SYSTEM.md)',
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
      'Buka index.html di browser lokal (atau npx serve .) dan pastikan 0 console error',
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
      'src/components/ (komponen UI reusable)',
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
      'client/src/lib/api.ts (HTTP client terpusat)',
      'server/src/index.ts (Express entry + CORS + error handler)',
      'server/src/modules/<context>/ (router.ts, controller.ts, service.ts, schema.ts)',
      'server/src/middleware/auth.ts (verifikasi sesi & Role)',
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

export function formatDockerGuideLines(options: {
  lang: ProjectLanguage;
  useDocker: boolean;
  dbEngine: DatabaseEngine;
  dbEngineLabel: string;
  isStatic: boolean;
}): string[] {
  const { lang, useDocker, dbEngine, dbEngineLabel, isStatic } = options;
  if (isStatic) return [];

  if (!useDocker) {
    return lang === 'id'
      ? [
          'Tanpa Docker: jalankan aplikasi dan database langsung di lingkungan lokal. Dilarang membuat Dockerfile atau docker-compose.yml kecuali diminta eksplisit.',
        ]
      : [
          'No Docker: run the application and database directly on the local host. Do NOT generate Dockerfile or docker-compose.yml unless explicitly requested.',
        ];
  }

  const dbServiceLine =
    dbEngine === 'sqlite'
      ? lang === 'id'
        ? 'Simpan file SQLite pada persistent named volume di docker-compose.yml.'
        : 'Mount the SQLite database file on a persistent named volume in docker-compose.yml.'
      : lang === 'id'
        ? `Tambahkan service container database ${dbEngineLabel} dengan persistent volume dan healthcheck di docker-compose.yml.`
        : `Include a ${dbEngineLabel} database container service with a persistent volume and healthcheck in docker-compose.yml.`;

  if (lang === 'id') {
    return [
      'Docker Aktif (Wajib):',
      '- Buat multi-stage `Dockerfile` berbasis Node.js LTS, jalankan sebagai non-root user, dan sertakan `npx prisma generate` saat build.',
      '- Buat `.dockerignore` (`node_modules`, `.env`, `.git`, `.carbon`, `dist`).',
      `- Buat \`docker-compose.yml\` dengan service \`app\` yang membaca variabel dari \`.env\` lewat \`\${VAR}\` (tanpa hardcode kredensial). ${dbServiceLine}`,
      '- Verifikasi konfigurasi container dengan perintah `docker compose config`.',
    ];
  }

  return [
    'Docker Enabled (Required):',
    '- Create a multi-stage Node.js LTS `Dockerfile` running as a non-root user and executing `npx prisma generate` during build.',
    '- Create `.dockerignore` (`node_modules`, `.env`, `.git`, `.carbon`, `dist`).',
    `- Create \`docker-compose.yml\` with an \`app\` service reading environment variables from \`.env\` via \`\${VAR}\` (no hardcoded secrets). ${dbServiceLine}`,
    '- Verify the container configuration with `docker compose config`.',
  ];
}

export function formatStackBlueprintLines(
  profile: TechStackProfile,
  options: {
    lang: ProjectLanguage;
    dbEngine: DatabaseEngine;
    dbEngineLabel: string;
    useDocker: boolean;
  },
): string[] {
  const { lang, dbEngine, dbEngineLabel, useDocker } = options;
  const prismaProvider = getPrismaProvider(dbEngine);
  const dbLayerLabel = formatDatabaseLayerLabel(profile, dbEngineLabel);
  const dockerLines = formatDockerGuideLines({
    lang,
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

  if (lang === 'id') {
    const lines: string[] = [
      `Kontrak Tech Stack Terkunci (${profile.shortName}):`,
      `- Frontend: ${profile.layers.frontend}`,
      ...(profile.layers.backend ? [`- Server: ${profile.layers.backend}`] : []),
      ...(dbLayerLabel
        ? [`- Database & ORM: ${dbLayerLabel} (Prisma datasource provider = "${prismaProvider}")`]
        : []),
      ...(!profile.isStatic
        ? [`- Docker: ${useDocker ? 'Aktif (Dockerfile & docker-compose.yml)' : 'Nonaktif (Lokal)'}`]
        : []),
      '- Struktur Folder Baku:',
      ...profile.directoryLayout.map((entry) => `  - \`${entry}\``),
      `- Routing & API: ${profile.routingConvention.id}`,
      `- Data Layer: ${profile.dataLayerConvention.id}`,
      `- Auth & Role: ${profile.authConvention.id}`,
      ...dockerLines.map(formatDockerBullet),
      `- Perintah Verifikasi Wajib: ${verifyList.map((cmd) => `\`${cmd}\``).join(', ')}`,
      '- Larangan Keras:',
      ...profile.forbiddenPatterns.id.map((rule) => `  - ${rule}`),
    ];
    return lines;
  }

  return [
    `Locked Tech Stack Contract (${profile.shortName}):`,
    `- Frontend: ${profile.layers.frontend}`,
    ...(profile.layers.backend ? [`- Server: ${profile.layers.backend}`] : []),
    ...(dbLayerLabel
      ? [`- Database & ORM: ${dbLayerLabel} (Prisma datasource provider = "${prismaProvider}")`]
      : []),
    ...(!profile.isStatic
      ? [`- Docker: ${useDocker ? 'Enabled (Dockerfile & docker-compose.yml)' : 'Disabled (Local)'}`]
      : []),
    '- Standard Directory Layout:',
    ...profile.directoryLayout.map((entry) => `  - \`${entry}\``),
    `- Routing & API: ${profile.routingConvention.en}`,
    `- Data Layer: ${profile.dataLayerConvention.en}`,
    `- Auth & Roles: ${profile.authConvention.en}`,
    ...dockerLines.map(formatDockerBullet),
    `- Required Verify Commands: ${verifyList.map((cmd) => `\`${cmd}\``).join(', ')}`,
    '- Forbidden Patterns:',
    ...profile.forbiddenPatterns.en.map((rule) => `  - ${rule}`),
  ];
}

export function formatStackSliceHintLines(
  profile: TechStackProfile,
  options: {
    lang: ProjectLanguage;
    dbEngine: DatabaseEngine;
    dbEngineLabel: string;
  },
): string[] {
  const { lang, dbEngine, dbEngineLabel } = options;
  const prismaProvider = getPrismaProvider(dbEngine);
  const dbLayerLabel = formatDatabaseLayerLabel(profile, dbEngineLabel);

  if (lang === 'id') {
    return [
      `Konvensi Stack Aktif (${profile.shortName}):`,
      `- Frontend: ${profile.layers.frontend}${profile.layers.backend ? ` | Server: ${profile.layers.backend}` : ''}${dbLayerLabel ? ` | Database: ${dbLayerLabel} (provider="${prismaProvider}")` : ''}`,
      `- Routing: ${profile.routingConvention.id}`,
      `- Data Layer: ${profile.dataLayerConvention.id}`,
      `- Verifikasi: ${profile.verifyCommands.map((cmd) => `\`${cmd}\``).join(', ')}`,
    ];
  }

  return [
    `Active Stack Conventions (${profile.shortName}):`,
    `- Frontend: ${profile.layers.frontend}${profile.layers.backend ? ` | Server: ${profile.layers.backend}` : ''}${dbLayerLabel ? ` | Database: ${dbLayerLabel} (provider="${prismaProvider}")` : ''}`,
    `- Routing: ${profile.routingConvention.en}`,
    `- Data Layer: ${profile.dataLayerConvention.en}`,
    `- Verify: ${profile.verifyCommands.map((cmd) => `\`${cmd}\``).join(', ')}`,
  ];
}

export function formatAntiHallucinationRules(options: {
  lang: ProjectLanguage;
  isStatic: boolean;
  verifyCommands: string[];
  useDocker?: boolean;
}): string[] {
  const { lang, isStatic, verifyCommands, useDocker = false } = options;
  const cmds =
    useDocker && !isStatic ? [...verifyCommands, 'docker compose config'] : verifyCommands;
  const formattedCmds = cmds.map((cmd) => `\`${cmd}\``).join(', ');

  if (lang === 'id') {
    return [
      'Aturan Anti-Halusinasi (WAJIB):',
      '1. Cek Repo Sebelum Menulis: Baca `package.json`, `tsconfig.json`, struktur folder aktual, dan file terkait sebelum menulis kode. Jangan mengarang path import, versi library, atau file yang tidak ada.',
      isStatic
        ? '2. Patuh 100% pada Spesifikasi: Gunakan HANYA halaman, section, dan token desain yang tertulis di `docs/specs/*.md`. Dilarang menambah backend, database, atau framework berat di luar spesifikasi.'
        : '2. Patuh 100% pada Spesifikasi: Gunakan HANYA halaman, Role, endpoint, serta tabel/kolom yang tertulis di `docs/specs/*.md`. Dilarang menambah fitur, tabel, Role, atau dependency baru di luar spesifikasi.',
      isStatic
        ? '3. Tanpa Implementasi Palsu: Dilarang mengarang URL API eksternal fiktif atau meninggalkan section kosong / placeholder `TODO`.'
        : '3. Tanpa Implementasi Palsu: Dilarang meninggalkan placeholder `TODO`, fungsi kosong, URL API fiktif, atau mock response pada endpoint yang seharusnya memanggil Prisma/database.',
      '4. Jangan Menebak Saat Ambigu: Jika ada kontradiksi atau detail wajib yang belum jelas di spesifikasi, tanyakan dulu atau catat asumsi secara eksplisit alih-alih menebak diam-diam.',
      `5. Bukti Verifikasi Nyata: Jalankan langsung perintah verifikasi (${formattedCmds}) hingga semuanya lulus tanpa error. Dilarang mengklaim selesai atau tes lulus tanpa menjalankannya.`,
    ];
  }

  return [
    'Anti-Hallucination Guardrails (MANDATORY):',
    '1. Inspect Before Writing: Read `package.json`, `tsconfig.json`, actual directory layout, and existing files before writing code. Never invent import paths, library versions, or non-existent files.',
    isStatic
      ? '2. Strict Spec Adherence: Implement ONLY the pages, sections, and design tokens defined in `docs/specs/*.md`. Do NOT add backend code, databases, or heavy frameworks outside the spec.'
      : '2. Strict Spec Adherence: Use ONLY the pages, Roles, endpoints, and tables/columns defined in `docs/specs/*.md`. Do NOT invent extra features, tables, Roles, or unrequested dependencies.',
    isStatic
      ? '3. Zero Fabricated Code: Never invent fake external API URLs or leave empty sections / `TODO` placeholders.'
      : '3. Zero Fabricated Code: Never leave `TODO` placeholders, empty handlers, fake API URLs, or mock responses where Prisma/database queries are required.',
    '4. Never Guess on Ambiguity: If specs conflict or a required business detail is missing, ask or explicitly state the assumption before implementing instead of silently fabricating behavior.',
    `5. Real Verification Evidence: Actually run (${formattedCmds}) and fix every failure until all pass. Never claim tests or builds pass without running them.`,
  ];
}
