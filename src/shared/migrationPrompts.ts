import { formatDbMigrationContextLines } from './dbMigrations';
import { resolveEndpointHierarchy } from './endpointRoutes';
import { DATABASE_ENGINE_LABELS, buildEnvLines, normalizeDatabaseConfig } from './envConfig';
import {
  formatPageContextAwarenessPromptBlock,
  formatPageContextNavigationPromptBlock,
  formatPageNavigationScopePromptBlock,
} from './pageNavigation';
import {
  buildPageContextMap,
  resolvePageContextPrefix,
  resolvePageHierarchy,
  resolveStackRouteHint,
} from './pageRoutes';
import { formatPageSectionsPromptBlock, getPageSections } from './pageSections';
import { PROJECT_PATHS } from './projectStructure';
import {
  buildPayloadTransportSecurityLines,
  buildUntrustedDataBoundaryNote,
  formatPasswordHashPromptLines,
} from './prompts';
import {
  formatAntiHallucinationRules,
  formatEndpointSecurityAuditLines,
  formatFinalReportFormatLines,
  formatFrontendSecurityAuditLines,
  formatServerZodValidationLines,
  formatStackBlueprintLines,
  formatTargetAppLanguageRule,
  isStaticStack,
  resolveTechStackProfile,
} from './stackMode';
import type {
  BoundedContextNodeData,
  EndpointNodeData,
  PageContextNodeData,
  PageNodeData,
  PageToPageContextEdge,
  PageToPageEdge,
  VcmNode,
  VcmProject,
} from './types';
import { formatAccessSummary, formatEndpointParamsSummary } from './validation';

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
  const uiLang = project.prd.language;
  const projectName = project.prd.projectName || 'Target Project';
  const targetProfile = resolveTechStackProfile(project.prd);
  const toStack = targetProfile.presetValue;
  const useDocker = Boolean(project.prd.useDocker);
  const targetIsStatic = isStaticStack(project.prd);
  const boundaryNote = buildUntrustedDataBoundaryNote(uiLang);

  const pages = sortPagesByReadingOrder(
    project.nodes.filter((n): n is VcmNode<PageNodeData> => n.type === 'page'),
  );
  const pageContexts = project.nodes.filter(
    (n): n is VcmNode<PageContextNodeData> => n.type === 'page_context',
  );
  const pageContextMap = buildPageContextMap(project.nodes);
  const pageContextListText = pageContexts
    .map((ctx) => `/${resolvePageContextPrefix(ctx.data)}`)
    .join(', ');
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

  // Step 1: Archive & clean old stack without losing page references
  steps.push({
    id: 'teardown',
    order: order++,
    kind: 'teardown',
    title: uiLang === 'id' ? 'Arsipkan & Bersihkan Proyek Lama' : 'Archive & Clean Old Stack',
    summary:
      uiLang === 'id'
        ? `Pindahkan kode "${fromStack}" ke ${BACKUP_DIR}/ dan buat inventaris halaman, dummy data, serta API eksternal.`
        : `Move "${fromStack}" source files into ${BACKUP_DIR}/ and inventory pages, dummy data, and external APIs.`,
    prompt: [
      `<TASK type="stack_migration" step="1_teardown" from="${fromStack}" to="${toStack}">`,
      `Stack Migration Step 1 for "${projectName}": archive the old "${fromStack}" source files safely into \`${BACKUP_DIR}/\`.`,
      'GOAL: Clear the project root WITHOUT deleting or losing ANY existing page code, asset, dummy data, or external API call.',
      '</TASK>',
      '',
      boundaryNote,
      '',
      '<PROTECTED_PATHS_DO_NOT_TOUCH>',
      '- `.carbon/`',
      '- `docs/`',
      '- `AGENTS.md`',
      '- `GEMINI.md`',
      '- `.env`',
      '- `.env.example`',
      '- `.gitignore` (only APPEND `.carbon-migration-backup/` line)',
      '- `.git/`',
      '</PROTECTED_PATHS_DO_NOT_TOUCH>',
      '',
      '<EXACT_EXECUTION_STEPS>',
      `1. Create directory \`${BACKUP_DIR}/\` and append \`${BACKUP_DIR}/\` to \`.gitignore\`.`,
      `2. Inspect every file in the root directory (excluding protected paths above).`,
      `3. Before moving files, write \`${BACKUP_DIR}/INVENTORY.md\` listing:`,
      '   - Every existing page/route file and its assets (images, fonts, icons, CSS/JS).',
      '   - Every local dummy/mock data source (inline arrays, JSON files, local state).',
      '   - Every external API call (URL, params, headers, response shape).',
      '   - Every interactive behavior per page (forms, filters, modals, navigation).',
      `4. Move all old "${fromStack}" source/config files into \`${BACKUP_DIR}/\`.`,
      `5. STOP here. Do NOT scaffold "${toStack}" or convert any page in Step 1.`,
      '6. Verify all protected paths still exist and `INVENTORY.md` is complete.',
      '</EXACT_EXECUTION_STEPS>',
      '',
      ...formatFinalReportFormatLines(),
    ].join('\n'),
  });

  const pageRouteMap = resolvePageHierarchy(project.nodes);
  const endpointRouteMap = resolveEndpointHierarchy(project.nodes);
  const pageContextNavLines = pageContexts.flatMap((ctx) =>
    formatPageContextNavigationPromptBlock(ctx, project.nodes, pageRouteMap, '  '),
  );
  // Step 2: Scaffold target stack foundation
  const dbCfg = normalizeDatabaseConfig(project.prd.databaseConfig, project.prd.projectName);
  const dbEngineLabel = DATABASE_ENGINE_LABELS[dbCfg.engine];
  const envExampleLines = buildEnvLines(dbCfg, 'example');
  const schemaFile =
    targetProfile.id === 'react-express-prisma'
      ? 'server/prisma/schema.prisma'
      : 'prisma/schema.prisma';
  const targetBlueprintLines = formatStackBlueprintLines(targetProfile, {
    dbEngine: dbCfg.engine,
    dbEngineLabel,
    useDocker,
  });
  const antiHallucinationLines = formatAntiHallucinationRules({
    isStatic: targetIsStatic,
    verifyCommands: targetProfile.verifyCommands,
    useDocker,
  });
  const endpointSecurityLines = formatEndpointSecurityAuditLines();
  const serverZodLines = formatServerZodValidationLines();
  const passwordHashLines = formatPasswordHashPromptLines(project);
  const frontendSecurityLines = formatFrontendSecurityAuditLines({ isStatic: targetIsStatic });
  const dbMigrationLines = formatDbMigrationContextLines(project);

  steps.push({
    id: 'scaffold',
    order: order++,
    kind: 'scaffold',
    title: uiLang === 'id' ? 'Bangun Fondasi Stack Baru' : 'Scaffold New Stack Foundation',
    summary:
      uiLang === 'id'
        ? `Inisialisasi arsitektur "${targetProfile.shortName}", token desain, aset statis, dan konfigurasi inti.`
        : `Initialize "${targetProfile.shortName}" architecture, design tokens, static assets, and core plumbing.`,
    prompt: targetIsStatic
      ? [
          `<TASK type="stack_migration" step="2_scaffold_static" from="${fromStack}" to="${toStack}">`,
          `Stack Migration Step 2 for "${projectName}": scaffold the "${toStack}" foundation.`,
          'Do NOT convert individual pages yet; build ONLY the folder layout, assets, and CSS tokens.',
          '</TASK>',
          '',
          boundaryNote,
          '',
          formatTargetAppLanguageRule(uiLang),
          '',
          ...targetBlueprintLines,
          '',
          '<EXACT_EXECUTION_STEPS>',
          `1. Read \`${PROJECT_PATHS.agents}\`, \`${PROJECT_PATHS.gemini}\`, \`${PROJECT_PATHS.prd}\`, \`${PROJECT_PATHS.designSystem}\`, and \`${PROJECT_PATHS.architecture}\`.`,
          `2. Read \`${BACKUP_DIR}/INVENTORY.md\` to see all reusable assets from the old stack.`,
          '3. Create the exact static directory layout: `index.html`, `styles/tokens.css`, `styles/main.css`, `scripts/main.js`, and `assets/`.',
          ...(pageContexts.length > 0
            ? [
                `3b. Create subfolders for Page Bounded Contexts: ${pageContextListText}. Mount any shared navigation shell EXCLUSIVELY inside its own subfolder pages (FORBIDDEN: NO global shared navbar on standalone root HTML pages).`,
                ...pageContextNavLines,
              ]
            : ['3b. Do NOT invent a global shared navbar on standalone pages unless specified in `docs/specs/ARCHITECTURE.md`.']),
          `4. Copy reusable images/fonts/icons from \`${BACKUP_DIR}/\` into \`assets/\`.`,
          `5. Initialize global CSS tokens strictly from \`${PROJECT_PATHS.designSystem}\` (NO backend, NO database, NO \`.env\`, NO auth/Role code).`,
          '6. Confirm the base shell loads cleanly with 0 console errors.',
          '</EXACT_EXECUTION_STEPS>',
          '',
          ...frontendSecurityLines,
          '',
          ...antiHallucinationLines,
          '',
          ...formatFinalReportFormatLines(),
        ].join('\n')
      : [
          `<TASK type="stack_migration" step="2_scaffold_fullstack" from="${fromStack}" to="${toStack}">`,
          `Stack Migration Step 2 for "${projectName}": scaffold the "${targetProfile.shortName}" foundation.`,
          'Do NOT convert individual page contents yet; ensure the scaffold, Prisma schema, auth plumbing, and build pass cleanly.',
          '</TASK>',
          '',
          boundaryNote,
          '',
          formatTargetAppLanguageRule(uiLang),
          '',
          ...targetBlueprintLines,
          ...(dbMigrationLines.length > 0 ? ['', ...dbMigrationLines] : []),
          '',
          '<EXACT_EXECUTION_STEPS>',
          `1. Read \`${PROJECT_PATHS.agents}\`, \`${PROJECT_PATHS.gemini}\`, \`${PROJECT_PATHS.prd}\`, \`${PROJECT_PATHS.designSystem}\`, \`${PROJECT_PATHS.architecture}\`, and \`${PROJECT_PATHS.schema}\`.`,
          `2. Read \`${BACKUP_DIR}/INVENTORY.md\` to identify reusable static assets.`,
          `3. Initialize "${targetProfile.shortName}" with the EXACT directory layout in <TECH_STACK_CONTRACT> and Bounded Context modules from \`${PROJECT_PATHS.architecture}\`. Keep the root layout (\`src/app/layout.tsx\` or \`client/src/App.tsx\`) BARE (fonts, CSS tokens, and providers ONLY - FORBIDDEN: NO global navbar, NO global sidebar, NO links to inner pages).`,
          ...(pageContexts.length > 0
            ? [
                `3b. Create Page Bounded Context route directories and scoped layout shells matching \`${PROJECT_PATHS.architecture}\`: ${pageContextListText}. Mount each Page Bounded Context's shared navigation shell EXCLUSIVELY inside its own scoped layout (e.g., \`src/app/<prefix>/layout.tsx\` or nested \`<Route path="/<prefix>">\`) - NEVER in the root layout or on standalone/other-context pages.`,
                ...pageContextNavLines,
              ]
            : []),
          `4. Copy reusable images/fonts/icons from \`${BACKUP_DIR}/\` into the new stack's public/assets folder.`,
          `5. Initialize global CSS theme tokens (50-950 color scale, Light/Dark surfaces, radii, typography) strictly from \`${PROJECT_PATHS.designSystem}\`.`,
          `6. Wire the ${dbEngineLabel} database connection via Prisma ORM using variable names from \`.env.example\` (NEVER read, print, or overwrite real \`.env\`).`,
          `7. Write initial \`${schemaFile}\` matching \`${PROJECT_PATHS.schema}\` 100%, plus base auth/Role plumbing matching \`${PROJECT_PATHS.prd}\`, and install \`zod\` with the centralized Zod \`.strict()\` validator helper (\`${targetProfile.id === 'react-express-prisma' ? 'server/src/middleware/validate.ts' : 'src/lib/validate.ts'}\`).`,
          useDocker
            ? '8. Create `Dockerfile`, `.dockerignore`, and `docker-compose.yml` per <TECH_STACK_CONTRACT>, then run `docker compose config`.'
            : '8. Do NOT create `Dockerfile` or `docker-compose.yml` because Docker mode is disabled.',
          `9. Run ${targetProfile.verifyCommands.map((cmd) => `\`${cmd}\``).join(' -> ')}${useDocker ? ' -> `docker compose config`' : ''} until ALL exit with code 0.`,
          '</EXACT_EXECUTION_STEPS>',
          ...(passwordHashLines.length > 0 ? ['', ...passwordHashLines] : []),
          '',
          '<ENV_EXAMPLE_STRUCTURE note="Variable names and placeholders ONLY - NO real secrets">',
          ...envExampleLines,
          '</ENV_EXAMPLE_STRUCTURE>',
          '',
          ...serverZodLines,
          '',
          ...buildPayloadTransportSecurityLines(),
          '',
          ...endpointSecurityLines,
          '',
          ...frontendSecurityLines,
          '',
          ...antiHallucinationLines,
          '',
          ...formatFinalReportFormatLines(),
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
      .filter(
        (e): e is PageToPageEdge | PageToPageContextEdge =>
          (e.kind === 'page_to_page' || e.kind === 'page_to_page_context') && e.source === page.id,
      )
      .map((e) => {
        if (e.kind === 'page_to_page_context') {
          const targetCtx = pageContextMap.get(e.target);
          if (!targetCtx) return null;
          const prefix = resolvePageContextPrefix(targetCtx.data);
          const childPages = pages.filter((p) => p.data.pageContextId === targetCtx.id);
          const extra =
            childPages.length > 0
              ? ` (child routes: ${childPages.map((p) => `\`${pageRouteMap.get(p.id)?.fullUrl ?? '/'}\``).join(', ')})`
              : '';
          return {
            targetName: `Page Bounded Context "${targetCtx.data.name}"`,
            targetUrl: `/${prefix}`,
            label: e.label?.trim() ?? '',
            extra,
            isContext: true,
          };
        }
        const targetPage = pageById.get(e.target);
        if (!targetPage) return null;
        return {
          targetName: targetPage.data.name,
          targetUrl: pageRouteMap.get(targetPage.id)?.fullUrl ?? '/',
          label: e.label?.trim() ?? '',
          extra: '',
          isContext: false,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    const pageCtx = page.data.pageContextId
      ? pageContextMap.get(page.data.pageContextId)
      : undefined;
    const pageCtxPrefix = pageCtx ? resolvePageContextPrefix(pageCtx.data) : undefined;
    const pageUrl = pageRouteMap.get(page.id)?.fullUrl ?? '/';
    const routeHint = resolveStackRouteHint(pageUrl, targetProfile.id, pageCtxPrefix);

    const hasBackendConnections = connectedEndpoints.length > 0 || connectedContexts.length > 0;
    const sortedImages = [...page.data.images].sort((a, b) => a.order - b.order);
    const pageSections = getPageSections(page.data);
    const pageDesc = page.data.description.trim();
    const accessSummary = formatAccessSummary(page.data.access, project.prd.roles, 'en');

    const badge = hasBackendConnections
      ? uiLang === 'id'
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
      : uiLang === 'id'
        ? 'Dummy / API Eksternal'
        : 'Dummy / External API';

    const designRef =
      sortedImages.length > 0
        ? sortedImages.map((img) => `docs/designs/${img.filename}`).join(', ')
        : `No screenshots (follow archived code in ${BACKUP_DIR}/ and ${PROJECT_PATHS.designSystem})`;

    const dataRules = hasBackendConnections
      ? [
          '- This page connects to new internal server capabilities. Wire them cleanly while keeping ALL existing visual layout intact:',
          ...connectedEndpoints.map((ep) => {
            const crud = ep.data.crud.length > 0 ? ` [CRUD: ${ep.data.crud.join(', ')}]` : '';
            const epParams = formatEndpointParamsSummary(ep.data.params, 'en');
            const epPath = endpointRouteMap.get(ep.id)?.fullPath ?? '/api';
            return `  - Endpoint "${ep.data.name}" (\`${epPath}\`)${crud}${epParams ? ` [Params: ${epParams}]` : ''}${ep.data.description.trim() ? `: ${ep.data.description.trim()}` : ''}`;
          }),
          ...connectedContexts.map(
            (ctx) =>
              `  - Bounded Context "${ctx.data.name}"${ctx.data.description.trim() ? `: ${ctx.data.description.trim()}` : ''}`,
          ),
          '- If the archived page ALSO calls external APIs outside the list above, PRESERVE those integrations (proxy server-side if CORS or secrets require).',
          '- Reference `docs/specs/SCHEMA.md` and `.env.example` ONLY (NEVER read real `.env`).',
        ]
      : [
          '- This page has NO internal backend endpoints wired yet.',
          `- If the archived page in \`${BACKUP_DIR}/\` calls external APIs, PRESERVE those calls with loading and error states.`,
          `- If the archived page uses local dummy/mock data, PORT the exact same data shape and entries into a clean typed data module in "${toStack}" so output stays identical.`,
        ];

    const stepNumber = order;
    steps.push({
      id: `page:${page.id}`,
      order: order++,
      kind: 'page',
      title: uiLang === 'id' ? `Konversi: ${page.data.name}` : `Convert: ${page.data.name}`,
      summary: hasBackendConnections
        ? uiLang === 'id'
          ? 'Konversi UI lama + sambungkan ke backend baru.'
          : 'Port existing UI and connect new backend capabilities.'
        : uiLang === 'id'
          ? 'Konversi UI lama sambil menjaga dummy data / API eksternal.'
          : 'Port existing UI while preserving dummy data / external APIs.',
      badge,
      pageId: page.id,
      prompt: [
        `<TASK type="stack_migration" step="${stepNumber}_convert_page" page="${page.data.name}">`,
        `Stack Migration Step ${stepNumber} for "${projectName}": convert page "${page.data.name}" from "${fromStack}" to "${toStack}".`,
        'CRITICAL: Do NOT redesign, simplify, or drop existing page UI, copy, sections, or interactions. Port it faithfully.',
        '</TASK>',
        '',
        boundaryNote,
        '',
        formatTargetAppLanguageRule(uiLang),
        '',
        '<PRESERVATION_RULES>',
        `- Open this page's original code inside \`${BACKUP_DIR}/\` (check \`${BACKUP_DIR}/INVENTORY.md\`).`,
        `- Keep the same visual hierarchy, layout, copy, styling, and interactive behaviors in idiomatic "${toStack}" code.`,
        `- Align design tokens with \`${PROJECT_PATHS.designSystem}\` and references: ${designRef}.`,
        `- Routing Rule: ${targetProfile.routingConvention.en}`,
        ...(targetIsStatic ? [] : [`- Data Layer Rule: ${targetProfile.dataLayerConvention.en}`]),
        ...(targetIsStatic ? [] : [`- Enforce Page Access Control: ${accessSummary}.`]),
        '- NEVER import files directly from `.carbon-migration-backup/` in runtime code.',
        '</PRESERVATION_RULES>',
        '',
        '<SPEC_DATA>',
        `- Target Route URL: \`${pageUrl}\` (\`${routeHint.filePath}\`${routeHint.layoutPath ? `, shared layout: \`${routeHint.layoutPath}\`` : ''})`,
        ...(pageCtx
          ? [`- Page Bounded Context: "${pageCtx.data.name}" (\`/${pageCtxPrefix}\`)`]
          : []),
        ...formatPageContextAwarenessPromptBlock({
          page,
          pageCtx,
          nodes: project.nodes,
          edges: project.edges,
          pageRouteMap,
          layoutPath: routeHint.layoutPath,
          isStatic: targetIsStatic,
          roles: project.prd.roles,
          indent: '  ',
        }),
        ...formatPageNavigationScopePromptBlock(
          page,
          pageCtx,
          project.nodes,
          pageRouteMap,
          outgoingLinks.length,
          '  ',
        ),
        ...(pageDesc || pageSections.length === 0 ? [`- UI Summary: ${pageDesc || '-'}`] : []),
        ...formatPageSectionsPromptBlock(page.data, 'en'),
        ...dataRules,
        ...(outgoingLinks.length > 0
          ? [
              '- Navigation Links to Preserve:',
              ...outgoingLinks.map((link) =>
                link.isContext
                  ? `  - Navigate to ${link.targetName}${link.label ? ` (${link.label})` : ''} -> \`${link.targetUrl}\`${link.extra}`
                  : `  - Navigate to "${link.targetName}"${link.label ? ` (${link.label})` : ''} -> \`${link.targetUrl}\``,
              ),
            ]
          : []),
        '</SPEC_DATA>',
        '',
        '<EXACT_EXECUTION_STEPS>',
        `1. Read the original "${page.data.name}" file(s) inside \`${BACKUP_DIR}/\` and its entry in \`INVENTORY.md\`.`,
        '2. Port every UI section, grid, asset, form, modal, and interactive state into the new stack file path.',
        hasBackendConnections
          ? '3. Wire all connected server endpoints/contexts with Zod validation, auth/Role checks, and real Prisma queries.'
          : '3. Port dummy data into a typed module and preserve any external API integrations intact.',
        '4. Preserve all navigation links listed in <SPEC_DATA>.',
        `5. Search your new files to verify ZERO imports reference \`${BACKUP_DIR}/\`.`,
        `6. Run ${targetProfile.verifyCommands.map((cmd) => `\`${cmd}\``).join(' -> ')} until ALL exit with code 0.`,
        '</EXACT_EXECUTION_STEPS>',
        '',
        ...(hasBackendConnections
          ? [...(dbMigrationLines.length > 0 ? [...dbMigrationLines, ''] : []), ...endpointSecurityLines, '']
          : []),
        ...(!targetIsStatic ? [...buildPayloadTransportSecurityLines(), ''] : []),
        ...frontendSecurityLines,
        '',
        ...antiHallucinationLines,
        '',
        ...formatFinalReportFormatLines(),
      ].join('\n'),
    });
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
      uiLang === 'id'
        ? 'Verifikasi Akhir & Hapus Backup'
        : 'Final Verification & Remove Backup',
    summary:
      uiLang === 'id'
        ? `Pastikan semua halaman berjalan normal, tes/build lulus, lalu hapus ${BACKUP_DIR}/.`
        : `Verify every page, passing tests/build, then delete ${BACKUP_DIR}/.`,
    prompt: [
      `<TASK type="stack_migration" step="final_cleanup" target="${targetProfile.shortName}">`,
      `Final Stack Migration Step for "${projectName}": verify the entire "${targetProfile.shortName}" app and remove the temporary backup archive.`,
      '</TASK>',
      '',
      boundaryNote,
      '',
      '<EXACT_EXECUTION_STEPS>',
      `1. Confirm ALL ${pages.length} pages listed in \`${PROJECT_PATHS.architecture}\` are converted and reachable without errors.`,
      '2. Verify every navigation link, static asset, dummy data module, external API call, and backend/DB integration works properly.',
      `3. Search the entire codebase to confirm ZERO remaining imports or references point to \`${BACKUP_DIR}/\`.`,
      `4. Run ALL verification commands in order: ${finalVerifyCommands.map((cmd) => `\`${cmd}\``).join(' -> ')}. Fix every error until ALL exit with code 0.`,
      `5. ONLY AFTER step 4 passes completely, delete \`${BACKUP_DIR}/\` and remove the \`${BACKUP_DIR}/\` line from \`.gitignore\`.`,
      '</EXACT_EXECUTION_STEPS>',
      '',
      ...antiHallucinationLines,
      '',
      ...formatFinalReportFormatLines(),
    ].join('\n'),
  });

  return steps;
}
