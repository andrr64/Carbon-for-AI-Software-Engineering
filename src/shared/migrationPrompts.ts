import { DATABASE_ENGINE_LABELS, buildEnvLines, normalizeDatabaseConfig } from './envConfig';
import { formatPageSectionsPromptBlock, getPageSections } from './pageSections';
import { PROJECT_PATHS } from './projectStructure';
import { buildUntrustedDataBoundaryNote } from './prompts';
import {
  formatAntiHallucinationRules,
  formatStackBlueprintLines,
  isStaticStack,
  resolveTechStackProfile,
} from './stackMode';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageNodeData,
  PageToPageEdge,
  VcmNode,
  VcmProject,
} from './types';
import { formatAccessSummary } from './validation';

export type MigrationStepKind = 'teardown' | 'scaffold' | 'page' | 'cleanup';

export interface MigrationPromptStep {
  id: string;
  order: number;
  kind: MigrationStepKind;
  title: string;
  summary: string;
  badge?: string;
  pageId?: string;
  prompt: string;
}

const BACKUP_DIR = '.carbon-migration-backup';

function sortPagesByReadingOrder(pages: VcmNode<PageNodeData>[]): VcmNode<PageNodeData>[] {
  return [...pages].sort((a, b) => {
    if (a.position.y !== b.position.y) return a.position.y - b.position.y;
    if (a.position.x !== b.position.x) return a.position.x - b.position.x;
    return a.data.name.localeCompare(b.data.name);
  });
}

export function generateStackMigrationSteps(
  project: VcmProject,
  fromStack: string,
): MigrationPromptStep[] {
  const lang = project.prd.language;
  const projectName =
    project.prd.projectName || (lang === 'id' ? 'Proyek Target' : 'Target Project');
  const targetProfile = resolveTechStackProfile(project.prd);
  const toStack = targetProfile.presetValue;
  const useDocker = Boolean(project.prd.useDocker);
  const targetIsStatic = isStaticStack(project.prd);
  const boundaryNote = buildUntrustedDataBoundaryNote(lang);

  const pages = sortPagesByReadingOrder(
    project.nodes.filter((n): n is VcmNode<PageNodeData> => n.type === 'page'),
  );
  const endpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> => n.type === 'endpoint',
  );
  const contexts = project.nodes.filter(
    (n): n is VcmNode<BoundedContextNodeData> => n.type === 'bounded_context',
  );
  const endpointById = new Map(endpoints.map((ep) => [ep.id, ep]));
  const contextById = new Map(contexts.map((ctx) => [ctx.id, ctx]));
  const pageById = new Map(pages.map((p) => [p.id, p]));

  const steps: MigrationPromptStep[] = [];
  let order = 1;

  // Step 1: Archive & clean old stack without destroying page references
  steps.push({
    id: 'teardown',
    order: order++,
    kind: 'teardown',
    title:
      lang === 'id'
        ? 'Arsipkan & Bersihkan Proyek Lama'
        : 'Archive & Clean Old Stack',
    summary:
      lang === 'id'
        ? `Pindahkan kode "${fromStack}" ke ${BACKUP_DIR}/ dan buat inventaris halaman, dummy data, serta API eksternal.`
        : `Move "${fromStack}" source files into ${BACKUP_DIR}/ and inventory pages, dummy data, and external APIs.`,
    prompt:
      lang === 'id'
        ? [
            `Tahap 1 Migrasi Stack untuk "${projectName}": "${fromStack}" -> "${toStack}".`,
            boundaryNote,
            '',
            'Tujuan: Bersihkan root proyek dari struktur stack lama TANPA kehilangan kode halaman, aset, dummy data, maupun integrasi API eksternal yang sudah ada.',
            '',
            'Langkah Wajib:',
            `1. Buat folder \`${BACKUP_DIR}/\` dan tambahkan \`${BACKUP_DIR}/\` ke \`.gitignore\`.`,
            `2. Sebelum memindahkan file, buat inventaris lengkap di \`${BACKUP_DIR}/INVENTORY.md\` yang mencatat:`,
            '   - Semua file halaman / route lama beserta aset (gambar, font, ikon, CSS/JS).',
            '   - Semua sumber data dummy / mock lokal (inline array, JSON, local state).',
            '   - Semua panggilan API / endpoint eksternal (URL, parameter, format respons, header).',
            '   - Interaksi penting pada tiap halaman (form, filter, modal, navigasi).',
            `3. Pindahkan seluruh file kode proyek lama (HTML, CSS, JS, config build lama, dsb.) ke dalam \`${BACKUP_DIR}/\`.`,
            '4. **DILARANG** memindahkan, mengubah, atau menghapus: `.carbon/`, `docs/`, `AGENTS.md`, `GEMINI.md`, `.env`, `.env.example`, `.gitignore`, dan `.git/`.',
            `5. Pastikan jangan mulai membangun "${toStack}" atau mengonversi halaman pada tahap ini.`,
          ].join('\n')
        : [
            `Stack Migration Step 1 for "${projectName}": "${fromStack}" -> "${toStack}".`,
            boundaryNote,
            '',
            'Goal: Clear old stack files from the project root WITHOUT losing any existing page code, assets, dummy data, or external API integrations.',
            '',
            'Required Steps:',
            `1. Create \`${BACKUP_DIR}/\` and add \`${BACKUP_DIR}/\` to \`.gitignore\`.`,
            `2. Before moving files, write a complete inventory to \`${BACKUP_DIR}/INVENTORY.md\` listing:`,
            '   - Every existing page / route file and its static assets (images, fonts, icons, CSS/JS).',
            '   - Every local dummy / mock data source (inline arrays, JSON files, local state).',
            '   - Every external API / endpoint call (URL, params, response shape, headers).',
            '   - Key page interactions (forms, filters, modals, navigation).',
            `3. Move all old stack source files (HTML, CSS, JS, old configs, etc.) into \`${BACKUP_DIR}/\`.`,
            '4. **DO NOT** move, modify, or remove: `.carbon/`, `docs/`, `AGENTS.md`, `GEMINI.md`, `.env`, `.env.example`, `.gitignore`, or `.git/`.',
            `5. Do NOT scaffold "${toStack}" or convert individual pages in this step.`,
          ].join('\n'),
  });

  // Step 2: Scaffold target stack foundation
  const dbCfg = normalizeDatabaseConfig(project.prd.databaseConfig, project.prd.projectName);
  const dbEngineLabel = DATABASE_ENGINE_LABELS[dbCfg.engine];
  const envExampleLines = buildEnvLines(dbCfg, 'example');
  const targetBlueprintLines = formatStackBlueprintLines(targetProfile, {
    lang,
    dbEngine: dbCfg.engine,
    dbEngineLabel,
    useDocker,
  });
  const antiHallucinationLines = formatAntiHallucinationRules({
    lang,
    isStatic: targetIsStatic,
    verifyCommands: targetProfile.verifyCommands,
    useDocker,
  });

  steps.push({
    id: 'scaffold',
    order: order++,
    kind: 'scaffold',
    title:
      lang === 'id'
        ? 'Bangun Fondasi Stack Baru'
        : 'Scaffold New Stack Foundation',
    summary:
      lang === 'id'
        ? `Inisialisasi arsitektur "${targetProfile.shortName}", token desain, aset statis, dan konfigurasi inti.`
        : `Initialize "${targetProfile.shortName}" architecture, design tokens, static assets, and core plumbing.`,
    prompt: targetIsStatic
      ? lang === 'id'
        ? [
            `Tahap 2 Migrasi Stack untuk "${projectName}": bangun fondasi "${toStack}" (dari "${fromStack}").`,
            boundaryNote,
            '',
            ...targetBlueprintLines,
            '',
            ...antiHallucinationLines,
            '',
            'Langkah Wajib:',
            '1. Baca `AGENTS.md`, `GEMINI.md`, serta `docs/specs/PRD.md`, `docs/specs/DESIGN_SYSTEM.md`, dan `docs/specs/ARCHITECTURE.md`.',
            `2. Siapkan struktur folder proyek statis yang bersih (\`index.html\`, \`styles/tokens.css\`, \`styles/main.css\`, \`scripts/main.js\`, \`assets/\`).`,
            `3. Salin aset media/font/gambar yang masih dipakai dari \`${BACKUP_DIR}/\` (cek \`${BACKUP_DIR}/INVENTORY.md\`) ke folder \`assets/\`.`,
            `4. Inisialisasi token CSS global dari \`${PROJECT_PATHS.designSystem}\` tanpa menambahkan backend, database, \`.env\`, atau sistem login/Role.`,
            '5. Pastikan struktur dasar berjalan bersih tanpa error di console — konversi halaman dilakukan 1-per-1 pada tahap berikutnya.',
          ].join('\n')
        : [
            `Stack Migration Step 2 for "${projectName}": scaffold "${toStack}" (from "${fromStack}").`,
            boundaryNote,
            '',
            ...targetBlueprintLines,
            '',
            ...antiHallucinationLines,
            '',
            'Required Steps:',
            '1. Read `AGENTS.md`, `GEMINI.md`, and `docs/specs/PRD.md`, `docs/specs/DESIGN_SYSTEM.md`, and `docs/specs/ARCHITECTURE.md`.',
            '2. Set up a clean static directory structure (`index.html`, `styles/tokens.css`, `styles/main.css`, `scripts/main.js`, `assets/`).',
            `3. Copy reusable media/fonts/images from \`${BACKUP_DIR}/\` (see \`${BACKUP_DIR}/INVENTORY.md\`) into \`assets/\`.`,
            `4. Initialize global CSS tokens from \`${PROJECT_PATHS.designSystem}\` with NO backend, database, \`.env\`, or Role/auth layer.`,
            '5. Confirm the base shell loads with zero console errors — individual pages will be converted 1-by-1 in the next steps.',
          ].join('\n')
      : lang === 'id'
        ? [
            `Tahap 2 Migrasi Stack untuk "${projectName}": bangun fondasi "${toStack}" (dari "${fromStack}").`,
            boundaryNote,
            '',
            ...targetBlueprintLines,
            '',
            ...antiHallucinationLines,
            '',
            'Langkah Wajib:',
            `1. Baca \`AGENTS.md\`, \`GEMINI.md\`, dan seluruh spesifikasi di \`${PROJECT_PATHS.prd}\`, \`${PROJECT_PATHS.designSystem}\`, \`${PROJECT_PATHS.architecture}\`, serta \`${PROJECT_PATHS.schema}\`.`,
            `2. Inisialisasi proyek "${targetProfile.shortName}" lengkap dengan routing shell, layout global, dan struktur folder baku di atas sesuai pembagian Bounded Context di \`${PROJECT_PATHS.architecture}\`.`,
            `3. Salin aset statis (gambar/font/ikon) yang masih relevan dari \`${BACKUP_DIR}/\` (rujuk \`${BACKUP_DIR}/INVENTORY.md\`) ke folder publik stack baru.`,
            `4. Terapkan token tema global (leveling warna 50–950, surface Light/Dark, radius, tipografi) dari \`${PROJECT_PATHS.designSystem}\`.`,
            `5. Siapkan koneksi database ${dbEngineLabel} melalui Prisma ORM mengacu ke \`.env.example\` (JANGAN membaca, mencetak, atau menimpa \`.env\` asli; pastikan \`.env\` ada di \`.gitignore\`), skema awal \`${PROJECT_PATHS.schema}\`, dan fondasi auth/Role sesuai \`${PROJECT_PATHS.prd}\`.`,
            ...(useDocker
              ? ['6. Buat `Dockerfile`, `.dockerignore`, dan `docker-compose.yml` sesuai aturan Docker di atas lalu verifikasi dengan `docker compose config`.']
              : ['6. Jangan membuat `Dockerfile` atau `docker-compose.yml` karena mode Docker nonaktif.']),
            '7. Jangan mengonversi isi tiap halaman dulu — cukup pastikan fondasi baru dapat di-build tanpa error.',
            '',
            'Struktur Variabel .env.example (tanpa kredensial rahasia):',
            ...envExampleLines,
          ].join('\n')
        : [
            `Stack Migration Step 2 for "${projectName}": scaffold "${toStack}" (from "${fromStack}").`,
            boundaryNote,
            '',
            ...targetBlueprintLines,
            '',
            ...antiHallucinationLines,
            '',
            'Required Steps:',
            `1. Read \`AGENTS.md\`, \`GEMINI.md\`, and all specs in \`${PROJECT_PATHS.prd}\`, \`${PROJECT_PATHS.designSystem}\`, \`${PROJECT_PATHS.architecture}\`, and \`${PROJECT_PATHS.schema}\`.`,
            `2. Initialize "${targetProfile.shortName}" with routing shell, global layout, and the exact directory layout above aligned with the Bounded Contexts in \`${PROJECT_PATHS.architecture}\`.`,
            `3. Copy reusable static assets (images/fonts/icons) from \`${BACKUP_DIR}/\` (see \`${BACKUP_DIR}/INVENTORY.md\`) into the new stack's public/assets directory.`,
            `4. Initialize global theme tokens (50–950 color scale, Light/Dark surfaces, radii, typography) from \`${PROJECT_PATHS.designSystem}\`.`,
            `5. Wire the ${dbEngineLabel} connection via Prisma ORM from \`.env.example\` (DO NOT read, print, or overwrite real \`.env\`; keep \`.env\` in \`.gitignore\`), build the initial schema from \`${PROJECT_PATHS.schema}\`, and scaffold base auth/Role plumbing aligned with \`${PROJECT_PATHS.prd}\`.`,
            ...(useDocker
              ? ['6. Create `Dockerfile`, `.dockerignore`, and `docker-compose.yml` following the Docker rules above and verify with `docker compose config`.']
              : ['6. Do NOT create `Dockerfile` or `docker-compose.yml` because Docker mode is disabled.']),
            '7. Do NOT convert individual pages yet — ensure the scaffold builds cleanly first.',
            '',
            'Environment Variable Structure (.env.example — no secrets):',
            ...envExampleLines,
          ].join('\n'),
  });

  // Steps 3..N: Convert each existing page 1-by-1
  for (const page of pages) {
    const connectedEndpoints = targetIsStatic
      ? []
      : project.edges
          .filter((e) => e.kind === 'page_to_endpoint' && e.source === page.id)
          .map((e) => endpointById.get(e.target))
          .filter((ep): ep is VcmNode<EndpointNodeData> => Boolean(ep));
    const connectedContexts = targetIsStatic
      ? []
      : project.edges
          .filter((e) => e.kind === 'page_to_context' && e.source === page.id)
          .map((e) => contextById.get(e.target))
          .filter((ctx): ctx is VcmNode<BoundedContextNodeData> => Boolean(ctx));
    const outgoingLinks = project.edges
      .filter((e): e is PageToPageEdge => e.kind === 'page_to_page' && e.source === page.id)
      .map((e) => ({
        targetName: pageById.get(e.target)?.data.name ?? '',
        label: e.label?.trim() ?? '',
      }))
      .filter((item) => Boolean(item.targetName));

    const hasBackendConnections = connectedEndpoints.length > 0 || connectedContexts.length > 0;
    const sortedImages = [...page.data.images].sort((a, b) => a.order - b.order);
    const pageSections = getPageSections(page.data);
    const pageDesc = page.data.description.trim();
    const accessSummary = formatAccessSummary(page.data.access, project.prd.roles, lang);

    const badge = hasBackendConnections
      ? lang === 'id'
        ? [
            connectedEndpoints.length > 0 ? `${connectedEndpoints.length} Endpoint` : '',
            connectedContexts.length > 0 ? `${connectedContexts.length} Domain` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : [
            connectedEndpoints.length > 0 ? `${connectedEndpoints.length} Endpoint` : '',
            connectedContexts.length > 0 ? `${connectedContexts.length} Context` : '',
          ]
            .filter(Boolean)
            .join(' · ')
      : lang === 'id'
        ? 'Dummy / API Eksternal'
        : 'Dummy / External API';

    const designRef =
      sortedImages.length > 0
        ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
        : lang === 'id'
          ? `Tidak ada screenshot (ikuti kode lama di ${BACKUP_DIR}/ & ${PROJECT_PATHS.designSystem})`
          : `No screenshots (follow old code in ${BACKUP_DIR}/ & ${PROJECT_PATHS.designSystem})`;

    if (lang === 'id') {
      const lines: string[] = [
        `Tahap ${order} Migrasi Stack (${projectName}): konversi halaman "${page.data.name}" dari "${fromStack}" ke "${toStack}".`,
        boundaryNote,
        '',
        'Prinsip Utama (WAJIB DIPATUHI):',
        `- **Jangan mendesain ulang atau mengubah isi halaman.** Buka kode asli halaman ini di \`${BACKUP_DIR}/\` (rujuk \`${BACKUP_DIR}/INVENTORY.md\`) dan replikasi struktur visual, tata letak, teks, interaksi, serta gaya tampilannya secara setia ke komponen idiomatik "${toStack}".`,
        `- Sesuaikan seluruh token gaya dengan \`${PROJECT_PATHS.designSystem}\` dan referensi desain: ${designRef}.`,
        `- Konvensi Routing: ${targetProfile.routingConvention.id}`,
        ...(targetIsStatic ? [] : [`- Konvensi Data Layer: ${targetProfile.dataLayerConvention.id}`]),
        ...(targetIsStatic ? [] : [`- Terapkan hak akses halaman: ${accessSummary}.`]),
        ...(pageDesc || pageSections.length === 0 ? [`- Ringkasan UI: ${pageDesc || '-'}`] : []),
        ...formatPageSectionsPromptBlock(page.data, lang),
        '',
        'Aturan Pelestarian Data & Endpoint:',
      ];

      if (hasBackendConnections) {
        lines.push(
          '- Halaman ini **sudah terhubung ke kemampuan server internal baru**. Hubungkan aksi berikut sambil mempertahankan seluruh bagian UI lain yang sudah ada:',
        );
        for (const ep of connectedEndpoints) {
          const crud = ep.data.crud.length > 0 ? ` [CRUD: ${ep.data.crud.join(', ')}]` : '';
          lines.push(
            `  - Endpoint "${ep.data.name}"${crud}${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`,
          );
        }
        for (const ctx of connectedContexts) {
          lines.push(
            `  - Bounded Context "${ctx.data.name}"${ctx.data.description.trim() ? `: ${ctx.data.description.trim()}` : ''}`,
          );
        }
        lines.push(
          '- Jika kode lama juga memanggil **API / endpoint eksternal** di luar daftar internal di atas, **pertahankan** pemanggilannya (buat proxy server jika perlu agar aman).',
          '- Gunakan `docs/specs/SCHEMA.md` & `.env.example` (JANGAN membaca `.env` asli).',
        );
      } else {
        lines.push(
          `- Halaman ini **belum terhubung ke endpoint backend internal**.`,
          `- Jika kode lama di \`${BACKUP_DIR}/\` memanggil **API / endpoint eksternal**, **pertahankan** integrasi tersebut beserta penanganan loading/error-nya.`,
          `- Jika kode lama memakai **dummy / mock data lokal**, **pindahkan dan pertahankan struktur serta isi data yang sama** ke modul data bertipe di "${toStack}" agar tampilan & fungsi halaman tetap identik.`,
        );
      }

      if (outgoingLinks.length > 0) {
        lines.push('', 'Tautan Navigasi yang Harus Dipertahankan:');
        for (const link of outgoingLinks) {
          lines.push(
            `- Menuju halaman "${link.targetName}"${link.label ? ` (${link.label})` : ''}`,
          );
        }
      }

      lines.push(
        '',
        ...antiHallucinationLines,
        '',
        'Kriteria Selesai:',
        `1. Halaman "${page.data.name}" tampil setia seperti versi "${fromStack}" tanpa konten yang hilang.`,
        '2. Seluruh data (dummy data / API eksternal / endpoint internal baru) bekerja dengan mulus.',
        '3. Tidak ada error TypeScript/lint/console dan tidak ada import dari `.carbon-migration-backup/`.',
      );

      steps.push({
        id: `page:${page.id}`,
        order: order++,
        kind: 'page',
        title: `Konversi: ${page.data.name}`,
        summary: hasBackendConnections
          ? 'Konversi UI lama + sambungkan ke backend baru.'
          : 'Konversi UI lama sambil menjaga dummy data / API eksternal.',
        badge,
        pageId: page.id,
        prompt: lines.join('\n'),
      });
    } else {
      const lines: string[] = [
        `Stack Migration Step ${order} (${projectName}): convert page "${page.data.name}" from "${fromStack}" to "${toStack}".`,
        boundaryNote,
        '',
        'Core Preservation Rules (MUST FOLLOW):',
        `- **Do NOT redesign or drop existing page content.** Read this page's original implementation in \`${BACKUP_DIR}/\` (see \`${BACKUP_DIR}/INVENTORY.md\`) and faithfully port its layout, visual hierarchy, copy, styling, and interactions into idiomatic "${toStack}" components.`,
        `- Align theme tokens with \`${PROJECT_PATHS.designSystem}\` and design references: ${designRef}.`,
        `- Routing Convention: ${targetProfile.routingConvention.en}`,
        ...(targetIsStatic ? [] : [`- Data Layer Convention: ${targetProfile.dataLayerConvention.en}`]),
        ...(targetIsStatic ? [] : [`- Enforce page access control: ${accessSummary}.`]),
        ...(pageDesc || pageSections.length === 0 ? [`- UI Summary: ${pageDesc || '-'}`] : []),
        ...formatPageSectionsPromptBlock(page.data, lang),
        '',
        'Data & Endpoint Preservation Rules:',
      ];

      if (hasBackendConnections) {
        lines.push(
          '- This page is **connected to new internal server capabilities**. Wire the following while keeping all existing static UI intact:',
        );
        for (const ep of connectedEndpoints) {
          const crud = ep.data.crud.length > 0 ? ` [CRUD: ${ep.data.crud.join(', ')}]` : '';
          lines.push(
            `  - Endpoint "${ep.data.name}"${crud}${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`,
          );
        }
        for (const ctx of connectedContexts) {
          lines.push(
            `  - Bounded Context "${ctx.data.name}"${ctx.data.description.trim() ? `: ${ctx.data.description.trim()}` : ''}`,
          );
        }
        lines.push(
          '- If the old page also calls **external APIs / endpoints** outside this internal list, **preserve** them (proxy server-side if CORS or secrets require).',
          '- Reference `docs/specs/SCHEMA.md` & `.env.example` (DO NOT read real `.env`).',
        );
      } else {
        lines.push(
          '- This page has **no connected internal backend endpoints yet**.',
          `- If the old implementation in \`${BACKUP_DIR}/\` calls **external APIs / endpoints**, **preserve** those integrations along with loading/error handling.`,
          `- If the old implementation uses **local dummy / mock data**, **port and preserve the exact same data shape and entries** into a typed data module in "${toStack}" so the page renders identically.`,
        );
      }

      if (outgoingLinks.length > 0) {
        lines.push('', 'Navigation Links to Preserve:');
        for (const link of outgoingLinks) {
          lines.push(
            `- Navigate to "${link.targetName}"${link.label ? ` (${link.label})` : ''}`,
          );
        }
      }

      lines.push(
        '',
        ...antiHallucinationLines,
        '',
        'Definition of Done:',
        `1. "${page.data.name}" matches the "${fromStack}" version faithfully with zero missing content.`,
        '2. All data sources (dummy data / external APIs / new internal endpoints) work cleanly.',
        '3. Zero TypeScript/lint/console errors and no runtime imports from `.carbon-migration-backup/`.',
      );

      steps.push({
        id: `page:${page.id}`,
        order: order++,
        kind: 'page',
        title: `Convert: ${page.data.name}`,
        summary: hasBackendConnections
          ? 'Port existing UI and connect new backend capabilities.'
          : 'Port existing UI while preserving dummy data / external APIs.',
        badge,
        pageId: page.id,
        prompt: lines.join('\n'),
      });
    }
  }

  // Final Step: Verification & backup cleanup
  const finalVerifyCommands =
    useDocker && !targetIsStatic
      ? [...targetProfile.verifyCommands, 'docker compose config']
      : targetProfile.verifyCommands;
  steps.push({
    id: 'cleanup',
    order: order++,
    kind: 'cleanup',
    title:
      lang === 'id'
        ? 'Verifikasi Akhir & Hapus Backup'
        : 'Final Verification & Remove Backup',
    summary:
      lang === 'id'
        ? `Pastikan semua halaman berjalan normal, tes/build lulus, lalu hapus ${BACKUP_DIR}/.`
        : `Verify every page, passing tests/build, then delete ${BACKUP_DIR}/.`,
    prompt:
      lang === 'id'
        ? [
            `Tahap Akhir Migrasi Stack untuk "${projectName}": verifikasi "${targetProfile.shortName}" dan bersihkan arsip sementara.`,
            boundaryNote,
            '',
            'Langkah Wajib:',
            `1. Pastikan seluruh ${pages.length} halaman yang terdaftar di \`${PROJECT_PATHS.architecture}\` sudah terkonversi dan dapat diakses tanpa error.`,
            '2. Verifikasi seluruh navigasi antar-halaman, aset gambar/font, dummy data, API eksternal, dan koneksi backend/DB berjalan normal.',
            `3. Cari dan pastikan tidak ada referensi/import tersisa menuju \`${BACKUP_DIR}/\`.`,
            `4. Jalankan perintah verifikasi wajib: ${finalVerifyCommands.map((cmd) => `\`${cmd}\``).join(', ')} — perbaiki jika masih ada error.`,
            `5. Setelah seluruh pengecekan lulus, hapus folder \`${BACKUP_DIR}/\` dan hapus baris \`${BACKUP_DIR}/\` dari \`.gitignore\`.`,
          ].join('\n')
        : [
            `Final Stack Migration Step for "${projectName}": verify "${targetProfile.shortName}" and clean up the temporary archive.`,
            boundaryNote,
            '',
            'Required Steps:',
            `1. Confirm all ${pages.length} pages listed in \`${PROJECT_PATHS.architecture}\` are converted and reachable without errors.`,
            '2. Verify all navigation links, assets, dummy data, external APIs, and backend/DB integrations work properly.',
            `3. Search the codebase to ensure zero remaining imports or references to \`${BACKUP_DIR}/\`.`,
            `4. Run required verification commands: ${finalVerifyCommands.map((cmd) => `\`${cmd}\``).join(', ')} — fix any failures.`,
            `5. Once verified, delete \`${BACKUP_DIR}/\` and remove the \`${BACKUP_DIR}/\` entry from \`.gitignore\`.`,
          ].join('\n'),
  });

  return steps;
}
