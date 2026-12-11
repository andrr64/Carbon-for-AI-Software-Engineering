import { normalizeUiDesignSystem, resolveDesignTokens } from './designSystem';
import {
  DATABASE_ENGINE_LABELS,
  buildEnvLines,
  normalizeDatabaseConfig,
} from './envConfig';
import type {
  BoundedContextNodeData,
  DatabaseNodeData,
  EndpointNodeData,
  PageNodeData,
  VcmNode,
  VcmProject,
} from './types';
import { formatAccessSummary, resolveVerticalSlice } from './validation';

export function generateDesignPrompt(
  project: VcmProject,
  pageNodeId: string,
  mode: 'png' | 'html',
): string {
  const page = project.nodes.find(
    (n): n is VcmNode<PageNodeData> => n.id === pageNodeId && n.type === 'page',
  );
  if (!page) return '';

  const lang = project.prd.language;
  const roles = project.prd.roles;
  const accessSummary = formatAccessSummary(page.data.access, roles, lang);

  const connectedEndpointIds = new Set(
    project.edges
      .filter((e) => e.kind === 'page_to_endpoint' && e.source === page.id)
      .map((e) => e.target),
  );
  const connectedEndpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> =>
      n.type === 'endpoint' && connectedEndpointIds.has(n.id),
  );

  const connectedContextIds = new Set(
    project.edges
      .filter((e) => e.kind === 'page_to_context' && e.source === page.id)
      .map((e) => e.target),
  );
  const connectedContexts = project.nodes.filter(
    (n): n is VcmNode<BoundedContextNodeData> =>
      n.type === 'bounded_context' && connectedContextIds.has(n.id),
  );

  const designRule = normalizeUiDesignSystem(project.prd.uiDesignSystem, project.prd.visualTheme);
  const tokens = resolveDesignTokens(designRule);
  const { template, primaryScale, iconPreset, semanticLight, semanticDark } = tokens;

  const themeMode = designRule.mode;
  const themeModeText =
    lang === 'id'
      ? themeMode === 'dark'
        ? 'Mode: Gelap (Dark Mode)'
        : themeMode === 'both'
          ? 'Mode: Terang & Gelap'
          : 'Mode: Terang (Light Mode)'
      : themeMode === 'dark'
        ? 'Mode: Dark Mode'
        : themeMode === 'both'
          ? 'Mode: Light & Dark Mode'
          : 'Mode: Light Mode';

  const activeSurface = themeMode === 'dark' ? semanticDark : semanticLight;
  const colorLevelSummary = `50:${primaryScale['50']} | 100:${primaryScale['100']} | 500:${primaryScale['500']} | 600:${primaryScale['600']} | 700:${primaryScale['700']} | 900:${primaryScale['900']}`;
  const iconSummary =
    designRule.iconLibrary !== 'none'
      ? `${lang === 'id' ? 'Ikon' : 'Icons'}: ${iconPreset.name} (${designRule.iconStyle})`
      : '';

  const themeParts = [
    themeModeText,
    `${lang === 'id' ? 'Template UI' : 'UI Template'}: ${template.name}`,
    `${lang === 'id' ? 'Leveling Warna Utama' : 'Primary Color Scale'}: ${colorLevelSummary}`,
    `${lang === 'id' ? 'Surface' : 'Surfaces'}: canvas ${activeSurface.bgCanvas}, card ${activeSurface.bgSurface}, text ${activeSurface.textPrimary}`,
    `${lang === 'id' ? 'Radius & Border' : 'Radius & Border'}: ${template.surface.radiusMd}, ${template.surface.borderWidth} ${template.surface.borderStyle}`,
    iconSummary,
    designRule.notes && designRule.notes,
  ].filter(Boolean);

  if (lang === 'id') {
    const lines: string[] = [];
    if (mode === 'png') {
      lines.push(
        `Buatkan mockup desain UI web full-page vertikal (memanjang dari atas ke bawah, rasio portrait/tinggi) untuk halaman "${page.data.name}" (${accessSummary}).`,
        'Pastikan seluruh elemen tampil lengkap dari bagian atas sampai bawah tanpa ada teks atau komponen yang terpotong.',
      );
    } else {
      lines.push(
        `Buatkan Preview Canvas interaktif menggunakan 1 file HTML + Tailwind CSS untuk halaman "${page.data.name}" (${accessSummary}) yang bisa di-scroll penuh dari atas ke bawah.`,
      );
    }

    lines.push(
      '',
      `Konteks Aplikasi (${project.prd.projectName || 'Proyek Target'}): ${project.prd.description.trim() || '-'}`,
      `Tema & Warna Global: ${themeParts.length > 0 ? themeParts.join(' | ') : 'Modern, bersih, mudah dibaca'}`,
      '',
      'Deskripsi Alur & Interaksi Halaman:',
      page.data.description.trim() || '(Sesuaikan tata letak standar untuk halaman ini)',
    );

    if (connectedEndpoints.length > 0 || connectedContexts.length > 0) {
      lines.push('', 'Elemen / Aksi Wajib di Halaman (ditarik dari koneksi Server):');
      for (const ep of connectedEndpoints) {
        const crudText = ep.data.crud.length > 0 ? ` [${ep.data.crud.join(', ')}]` : '';
        lines.push(
          `- Aksi "${ep.data.name}"${crudText}${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`,
        );
      }
      for (const ctx of connectedContexts) {
        lines.push(
          `- Fitur domain Bounded Context "${ctx.data.name}"${ctx.data.description.trim() ? `: ${ctx.data.description.trim()}` : ''}`,
        );
      }
    }

    lines.push('', 'Gunakan teks Bahasa Indonesia yang jelas, realistis, dan mudah dibaca.');
    return lines.join('\n');
  }

  const lines: string[] = [];
  if (mode === 'png') {
    lines.push(
      `Create a vertical full-page web UI mockup (tall portrait layout from top to bottom) for the "${page.data.name}" page (${accessSummary}).`,
      'Make sure every section from header to footer is rendered completely without cropping any components or text.',
    );
  } else {
    lines.push(
      `Build an interactive Preview Canvas in a single HTML + Tailwind CSS snippet for the "${page.data.name}" page (${accessSummary}) that can be scrolled cleanly from top to bottom.`,
    );
  }

  lines.push(
    '',
    `Application Context (${project.prd.projectName || 'Target App'}): ${project.prd.description.trim() || '-'}`,
    `Global Theme & Colors: ${themeParts.length > 0 ? themeParts.join(' | ') : 'Clean, modern, high-contrast UI'}`,
    '',
    'Page Flow & Interaction Description:',
    page.data.description.trim() || '(Design a clean, intuitive layout suited for this page)',
  );

  if (connectedEndpoints.length > 0 || connectedContexts.length > 0) {
    lines.push('', 'Required UI Elements / Actions (derived from connected Server nodes):');
    for (const ep of connectedEndpoints) {
      const crudText = ep.data.crud.length > 0 ? ` [${ep.data.crud.join(', ')}]` : '';
      lines.push(
        `- Action "${ep.data.name}"${crudText}${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`,
      );
    }
    for (const ctx of connectedContexts) {
      lines.push(
        `- Bounded Context "${ctx.data.name}" workflows${ctx.data.description.trim() ? `: ${ctx.data.description.trim()}` : ''}`,
      );
    }
  }

  lines.push('', 'Use clear, realistic English UI copy.');
  return lines.join('\n');
}

export function generateBootstrapPrompt(project: VcmProject): string {
  const lang = project.prd.language;
  const dbCfg = normalizeDatabaseConfig(project.prd.databaseConfig, project.prd.projectName);
  const dbEngineLabel = DATABASE_ENGINE_LABELS[dbCfg.engine];
  const envExampleLines = buildEnvLines(dbCfg, 'example');

  if (lang === 'id') {
    return [
      `Inisialisasi proyek "${project.prd.projectName || 'Aplikasi Baru'}".`,
      '',
      'Langkah Wajib:',
      '1. Baca aturan kerja di GEMINI.md dan AGENTS.md terlebih dahulu.',
      '2. Baca spesifikasi lengkap di PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, dan SCHEMA.md.',
      '3. Siapkan token tema awal (variabel CSS leveling warna 50–950, token surface Light/Dark, radius, tipografi, dan aturan ikon jika dipilih) berdasarkan DESIGN_SYSTEM.md.',
      '4. Siapkan struktur folder proyek sesuai Tech Stack pilihan dan pembagian Bounded Context di ARCHITECTURE.md (sertakan modul umum/standalone jika ada endpoint di luar Bounded Context).',
      `5. Siapkan koneksi database ${dbEngineLabel} menggunakan variabel lingkungan yang tercantum di .env.example (JANGAN membaca, mengubah, atau meminta isi .env asli; pastikan .env tetap berada di .gitignore).`,
      '6. Bangun skema awal database sesuai SCHEMA.md beserta seluruh relasinya (asumsikan setiap tabel memiliki kolom standar id, created_at, dan updated_at).',
      '7. Siapkan konfigurasi awal autentikasi/otorisasi agar konsisten dengan daftar Role di PRD.md.',
      '',
      'Struktur Variabel .env.example (tanpa kredensial rahasia):',
      ...envExampleLines,
      '',
      'Jangan kerjakan fitur halaman satu per satu dulu — fokus menyiapkan fondasi arsitektur dan database agar siap dikerjakan per vertical slice.',
    ].join('\n');
  }

  return [
    `Bootstrap the "${project.prd.projectName || 'New Application'}" project.`,
    '',
    'Required Steps:',
    '1. Read project rules in GEMINI.md and AGENTS.md first.',
    '2. Read the full specifications in PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, and SCHEMA.md.',
    '3. Initialize base UI theme tokens (50–950 color scale CSS variables, Light/Dark surface tokens, typography, radii, and optional icon setup) strictly from DESIGN_SYSTEM.md.',
    '4. Set up the project directory structure according to the chosen Tech Stack and the Bounded Context modules in ARCHITECTURE.md (plus a clean shared/standalone module for unbounded endpoints).',
    `5. Wire the ${dbEngineLabel} database connection using the environment variables defined in .env.example (DO NOT read, print, or overwrite the real .env file; keep .env in .gitignore).`,
    '6. Build the initial database schema from SCHEMA.md including all relationships (assume standard id, created_at, and updated_at columns on every table).',
    '7. Set up base authentication/authorization plumbing aligned with the Roles defined in PRD.md.',
    '',
    'Environment Variable Structure (.env.example — no secrets):',
    ...envExampleLines,
    '',
    'Do not implement individual page features yet — focus on establishing a clean foundation ready for vertical slice execution.',
  ].join('\n');
}

export function generateFeatureSlicePrompt(project: VcmProject, sliceEdgeId: string): string {
  const slice = resolveVerticalSlice(project, sliceEdgeId);
  if (!slice) return '';

  const lang = project.prd.language;
  const roles = project.prd.roles;
  const { page, mismatch } = slice;
  const dbCfg = normalizeDatabaseConfig(project.prd.databaseConfig, project.prd.projectName);
  const dbEngineLabel = DATABASE_ENGINE_LABELS[dbCfg.engine];

  const pageAccess = formatAccessSummary(page.data.access, roles, lang);
  const sortedImages = [...page.data.images].sort((a, b) => a.order - b.order);
  const allDbNames = project.nodes
    .filter((n): n is VcmNode<DatabaseNodeData> => n.type === 'database')
    .map((d) => d.data.name);

  if (slice.kind === 'page_to_endpoint') {
    const { endpoint, boundedContext } = slice;
    const endpointAccess = formatAccessSummary(endpoint.data.access, roles, lang);
    const crudText = endpoint.data.crud.length > 0 ? endpoint.data.crud.join(', ') : '-';

    if (lang === 'id') {
      const domainLabel = boundedContext
        ? `Bounded Context "${boundedContext.data.name}"`
        : 'Standalone (di luar Bounded Context)';
      const designRef =
        sortedImages.length > 0
          ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
          : 'Belum ada file gambar desain (gunakan deskripsi alur & tema di PRD.md)';

      const lines: string[] = [
        `Kerjakan vertical slice fitur "${endpoint.data.name}" dari halaman "${page.data.name}".`,
        'Baca aturan proyek di GEMINI.md / AGENTS.md dan konteks lengkap di PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, serta SCHEMA.md.',
        '',
        'Lingkup Pekerjaan:',
        `- Frontend (Page): "${page.data.name}" (Akses: ${pageAccess})`,
        `  - Alur UI: ${page.data.description.trim() || '-'}`,
        `  - Referensi Desain (urut dari atas ke bawah): ${designRef}`,
        `- Backend (Endpoint): "${endpoint.data.name}" pada ${domainLabel}`,
        `  - Operasi CRUD: ${crudText} (tentukan HTTP method & URL route yang paling idiomatik sesuai framework)`,
        `  - Hak Akses Endpoint: ${endpointAccess}`,
        `  - Proses Bisnis: ${endpoint.data.description.trim() || '-'}`,
        `  - Validasi / Syarat: ${endpoint.data.validationRules.trim() || '-'}`,
        `  - Hasil Diharapkan: ${endpoint.data.expectedResult.trim() || '-'}`,
        `- Database (${dbEngineLabel}, Otomatis oleh AI dari SCHEMA.md; konfigurasi env mengacu ke .env.example tanpa membaca .env): Tentukan sendiri tabel & relasi dari SCHEMA.md yang perlu dibaca/diperbarui oleh endpoint ini${
          allDbNames.length > 0 ? ` (tabel tersedia: ${allDbNames.join(', ')})` : ''
        }.`,
      ];

      if (mismatch.hasWarning && mismatch.reason) {
        lines.push('', `Catatan Perhatian Hak Akses: ${mismatch.reason}`);
      }

      lines.push(
        '',
        'Kriteria Selesai:',
        '1. Integrasi end-to-end berjalan mulus dari Frontend -> Backend -> Database.',
        '2. Validasi hak akses (Public/Private & Role) ditegakkan di frontend maupun backend.',
        '3. Buatkan automated test untuk memverifikasi alur utama, validasi input, dan hak akses.',
      );

      return lines.join('\n');
    }

    const domainLabel = boundedContext
      ? `Bounded Context "${boundedContext.data.name}"`
      : 'Standalone (outside Bounded Context)';
    const designRef =
      sortedImages.length > 0
        ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
        : 'No design screenshots attached yet (follow the page flow and global theme in PRD.md)';

    const lines: string[] = [
      `Implement the vertical slice for feature "${endpoint.data.name}" triggered from page "${page.data.name}".`,
      'Read project rules in GEMINI.md / AGENTS.md and full context in PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, and SCHEMA.md.',
      '',
      'Scope of Work:',
      `- Frontend (Page): "${page.data.name}" (Access: ${pageAccess})`,
      `  - UI Flow: ${page.data.description.trim() || '-'}`,
      `  - Design References (ordered top-to-bottom): ${designRef}`,
      `- Backend (Endpoint): "${endpoint.data.name}" in ${domainLabel}`,
      `  - CRUD Operations: ${crudText} (choose the most idiomatic HTTP method & route path for the stack)`,
      `  - Endpoint Access: ${endpointAccess}`,
      `  - Business Logic: ${endpoint.data.description.trim() || '-'}`,
      `  - Validation / Preconditions: ${endpoint.data.validationRules.trim() || '-'}`,
      `  - Expected Result: ${endpoint.data.expectedResult.trim() || '-'}`,
      `- Database (${dbEngineLabel}, Auto-mapped by AI from SCHEMA.md; env config follows .env.example without reading .env): Automatically determine which tables and relationships from SCHEMA.md this endpoint should read or mutate${
        allDbNames.length > 0 ? ` (available tables: ${allDbNames.join(', ')})` : ''
      }.`,
    ];

    if (mismatch.hasWarning && mismatch.reason) {
      lines.push('', `Access Control Warning: ${mismatch.reason}`);
    }

    lines.push(
      '',
      'Definition of Done:',
      '1. End-to-end integration works seamlessly from Frontend -> Backend -> Database.',
      '2. Access control (Public/Private & Role checks) is enforced in both frontend and backend.',
      '3. Write automated tests verifying the happy path, validation rules, and role authorization.',
    );

    return lines.join('\n');
  }

  // page_to_context slice
  const { boundedContext, childEndpoints } = slice;
  if (lang === 'id') {
    const designRef =
      sortedImages.length > 0
        ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
        : 'Belum ada file gambar desain (gunakan deskripsi alur & tema di PRD.md)';

    const lines: string[] = [
      `Kerjakan vertical slice antara halaman "${page.data.name}" dan Bounded Context "${boundedContext.data.name}".`,
      'Baca aturan proyek di GEMINI.md / AGENTS.md dan konteks lengkap di PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, serta SCHEMA.md.',
      '',
      'Lingkup Pekerjaan:',
      `- Frontend (Page): "${page.data.name}" (Akses: ${pageAccess})`,
      `  - Alur UI: ${page.data.description.trim() || '-'}`,
      `  - Referensi Desain (urut dari atas ke bawah): ${designRef}`,
      `- Backend (Bounded Context): "${boundedContext.data.name}"`,
      `  - Deskripsi Domain: ${boundedContext.data.description.trim() || '-'}`,
    ];

    if (childEndpoints.length > 0) {
      lines.push('  - Endpoint yang sudah didefinisikan di dalam Bounded Context ini:');
      for (const ep of childEndpoints) {
        const epAccess = formatAccessSummary(ep.data.access, roles, lang);
        const crud = ep.data.crud.length > 0 ? ep.data.crud.join(', ') : '-';
        lines.push(`    - "${ep.data.name}" (CRUD: ${crud} | Akses: ${epAccess})${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`);
      }
      lines.push('  - Jika halaman membutuhkan aksi tambahan di domain ini, lengkapi endpoint-nya secara otomatis.');
    } else {
      lines.push(
        '  - Endpoint & Kontrak API: Halaman ini terhubung langsung ke Bounded Context. Rancang dan implementasikan sendiri seluruh endpoint/CRUD yang dibutuhkan oleh alur UI halaman ini sesuai hak akses halaman.',
      );
    }

    lines.push(
      `- Database (${dbEngineLabel}, Otomatis oleh AI dari SCHEMA.md; konfigurasi env mengacu ke .env.example tanpa membaca .env): Tentukan sendiri tabel & relasi dari SCHEMA.md yang perlu dibaca/diperbarui oleh Bounded Context ini${
        allDbNames.length > 0 ? ` (tabel tersedia: ${allDbNames.join(', ')})` : ''
      }.`,
    );

    if (mismatch.hasWarning && mismatch.reason) {
      lines.push('', `Catatan Perhatian Hak Akses: ${mismatch.reason}`);
    }

    lines.push(
      '',
      'Kriteria Selesai:',
      '1. Integrasi end-to-end berjalan mulus dari Frontend -> Bounded Context -> Database.',
      '2. Validasi hak akses (Public/Private & Role) ditegakkan di frontend maupun backend.',
      '3. Buatkan automated test untuk memverifikasi alur utama, validasi input, dan hak akses.',
    );

    return lines.join('\n');
  }

  const designRef =
    sortedImages.length > 0
      ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
      : 'No design screenshots attached yet (follow the page flow and global theme in PRD.md)';

  const lines: string[] = [
    `Implement the vertical slice connecting page "${page.data.name}" to Bounded Context "${boundedContext.data.name}".`,
    'Read project rules in GEMINI.md / AGENTS.md and full context in PRD.md, DESIGN_SYSTEM.md, ARCHITECTURE.md, and SCHEMA.md.',
    '',
    'Scope of Work:',
    `- Frontend (Page): "${page.data.name}" (Access: ${pageAccess})`,
    `  - UI Flow: ${page.data.description.trim() || '-'}`,
    `  - Design References (ordered top-to-bottom): ${designRef}`,
    `- Backend (Bounded Context): "${boundedContext.data.name}"`,
    `  - Domain Responsibility: ${boundedContext.data.description.trim() || '-'}`,
  ];

  if (childEndpoints.length > 0) {
    lines.push('  - Endpoints already defined in this Bounded Context:');
    for (const ep of childEndpoints) {
      const epAccess = formatAccessSummary(ep.data.access, roles, lang);
      const crud = ep.data.crud.length > 0 ? ep.data.crud.join(', ') : '-';
      lines.push(`    - "${ep.data.name}" (CRUD: ${crud} | Access: ${epAccess})${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`);
    }
    lines.push('  - Add any additional endpoints required by this page workflow cleanly.');
  } else {
    lines.push(
      '  - Endpoints & API Design: This page connects directly to the Bounded Context. Design and implement all required endpoints/CRUD operations needed by the page flow while enforcing the page access rules.',
    );
  }

  lines.push(
    `- Database (${dbEngineLabel}, Auto-mapped by AI from SCHEMA.md; env config follows .env.example without reading .env): Automatically determine which tables and relationships from SCHEMA.md this Bounded Context needs to query or mutate${
      allDbNames.length > 0 ? ` (available tables: ${allDbNames.join(', ')})` : ''
    }.`,
  );

  if (mismatch.hasWarning && mismatch.reason) {
    lines.push('', `Access Control Warning: ${mismatch.reason}`);
  }

  lines.push(
    '',
    'Definition of Done:',
    '1. End-to-end integration works seamlessly from Frontend -> Bounded Context -> Database.',
    '2. Access control (Public/Private & Role checks) is enforced in both frontend and backend.',
    '3. Write automated tests verifying the happy path, validation rules, and role authorization.',
  );

  return lines.join('\n');
}
