import { resolvePageContextPrefix, type ResolvedPageRoute } from './pageRoutes';
import type {
  PageContextNavItem,
  PageContextNavItemKind,
  PageContextNavType,
  PageContextNodeData,
  PageNodeData,
  PageToPageEdge,
  ProjectLanguage,
  ProjectRole,
  VcmEdge,
  VcmNode,
} from './types';
import { formatAccessSummary } from './validation';

export const VALID_PAGE_CTX_NAV_TYPES = new Set<PageContextNavType>([
  'none',
  'sidebar',
  'navbar',
  'bottom_navbar',
  'sidebar_navbar',
]);

export const VALID_PAGE_CTX_NAV_ITEM_KINDS = new Set<PageContextNavItemKind>([
  'page',
  'modal',
  'link',
  'action',
]);

export const MAX_NAV_ITEMS_PER_CONTEXT = 30;

export const PAGE_CTX_NAV_TYPE_LABELS: Record<
  PageContextNavType,
  { id: string; en: string }
> = {
  none: { id: 'Tanpa Menu', en: 'None' },
  sidebar: { id: 'Sidebar', en: 'Sidebar' },
  navbar: { id: 'Navbar Atas', en: 'Top Navbar' },
  bottom_navbar: { id: 'Bottom Navbar', en: 'Bottom Navbar' },
  sidebar_navbar: { id: 'Sidebar + Navbar', en: 'Sidebar + Top Navbar' },
};

export const PAGE_CTX_NAV_ITEM_KIND_LABELS: Record<
  PageContextNavItemKind,
  { id: string; en: string }
> = {
  page: { id: 'Halaman', en: 'Page' },
  modal: { id: 'Modal', en: 'Modal' },
  link: { id: 'Link', en: 'Link' },
  action: { id: 'Aksi', en: 'Action' },
};

export function sanitizeNavTargetUrl(raw: string): string {
  const withoutControls = raw.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  if (!withoutControls) return '';

  const compactLower = withoutControls.replace(/\s+/g, '').toLowerCase();
  if (
    compactLower.startsWith('javascript:') ||
    compactLower.startsWith('data:') ||
    compactLower.startsWith('vbscript:')
  ) {
    return '';
  }

  if (
    withoutControls.startsWith('/') ||
    withoutControls.startsWith('#') ||
    withoutControls.startsWith('./') ||
    withoutControls.startsWith('../') ||
    /^https?:\/\//i.test(withoutControls) ||
    /^mailto:/i.test(withoutControls) ||
    /^tel:/i.test(withoutControls)
  ) {
    return withoutControls;
  }

  return '';
}

export interface NavItemTargetResolution {
  page: VcmNode<PageNodeData> | null;
  matchedByName: boolean;
}

export function resolveNavItemTargetPageWithMeta(
  item: PageContextNavItem,
  ctxId: string | null,
  nodes: readonly VcmNode[],
): NavItemTargetResolution {
  if (item.kind !== 'page') {
    return { page: null, matchedByName: false };
  }

  if (item.targetPageId) {
    const explicit = nodes.find(
      (n): n is VcmNode<PageNodeData> => n.id === item.targetPageId && n.type === 'page',
    );
    if (explicit) {
      return { page: explicit, matchedByName: false };
    }
  }

  const labelKey = item.label.trim().toLowerCase();
  if (!labelKey) {
    return { page: null, matchedByName: false };
  }

  if (ctxId) {
    const inSameCtx = nodes.find(
      (n): n is VcmNode<PageNodeData> =>
        n.type === 'page' &&
        n.data.pageContextId === ctxId &&
        n.data.name.trim().toLowerCase() === labelKey,
    );
    if (inSameCtx) {
      return { page: inSameCtx, matchedByName: true };
    }
  }

  const anyPage = nodes.find(
    (n): n is VcmNode<PageNodeData> =>
      n.type === 'page' && n.data.name.trim().toLowerCase() === labelKey,
  );
  return { page: anyPage ?? null, matchedByName: Boolean(anyPage) };
}

export function resolveNavItemTargetPage(
  item: PageContextNavItem,
  ctxId: string | null,
  nodes: readonly VcmNode[],
): VcmNode<PageNodeData> | null {
  return resolveNavItemTargetPageWithMeta(item, ctxId, nodes).page;
}

export function formatNavItemForSpec(
  item: PageContextNavItem,
  ctxId: string | null,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  lang: ProjectLanguage,
): string {
  const label = item.label.trim() || (lang === 'id' ? 'Menu Tanpa Nama' : 'Untitled Menu');
  const note = item.description?.trim() ?? '';
  const cleanUrl = item.targetUrl ? sanitizeNavTargetUrl(item.targetUrl) : '';

  if (item.kind === 'page') {
    const resolved = resolveNavItemTargetPageWithMeta(item, ctxId, nodes);
    const targetUrl = resolved.page
      ? (pageRouteMap.get(resolved.page.id)?.fullUrl ?? '')
      : cleanUrl;
    const tag = lang === 'id' ? '[HALAMAN]' : '[PAGE]';
    const targetPart = resolved.page
      ? ` -> "${resolved.page.data.name}" (\`${targetUrl}\`)`
      : targetUrl
        ? ` -> \`${targetUrl}\``
        : lang === 'id'
          ? ' -> (halaman akan dibuat sesuai nama menu)'
          : ' -> (route to be created matching menu label)';
    return `${tag} "${label}"${targetPart}${note ? ` - ${note}` : ''}`;
  }

  if (item.kind === 'modal') {
    const tag = '[MODAL]';
    const hint =
      lang === 'id'
        ? 'buka modal di halaman aktif (jangan buat route baru)'
        : 'open in-page modal (DO NOT create a new route)';
    return `${tag} "${label}" -> ${note ? `${note} (${hint})` : hint}`;
  }

  if (item.kind === 'link') {
    const tag = '[LINK]';
    const urlPart = cleanUrl ? ` -> \`${cleanUrl}\`` : ' -> (URL not set yet)';
    return `${tag} "${label}"${urlPart}${note ? ` - ${note}` : ''}`;
  }

  const tag = lang === 'id' ? '[AKSI]' : '[ACTION]';
  const hint =
    lang === 'id'
      ? 'tombol aksi langsung (jangan buat route baru)'
      : 'direct action handler (DO NOT create a new route)';
  return `${tag} "${label}" -> ${note ? `${note} (${hint})` : hint}`;
}

export function formatPageContextNavigationMarkdown(
  ctx: VcmNode<PageContextNodeData>,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  lang: ProjectLanguage,
): string[] {
  const nav = ctx.data.navigation;
  const prefix = resolvePageContextPrefix(ctx.data);
  if (!nav || nav.type === 'none') {
    return [
      lang === 'id'
        ? `- **Navigasi Bersama (Shell):** Tidak ada (DILARANG menambah navbar/sidebar bersama di area \`/${prefix}\` ini kecuali ditulis eksplisit di Section halaman).`
        : `- **Shared Navigation Shell:** None (FORBIDDEN: do NOT add a shared navbar/sidebar in \`/${prefix}\` unless explicitly written in a page's Sections).`,
    ];
  }

  const typeLabel = PAGE_CTX_NAV_TYPE_LABELS[nav.type][lang];
  const lines: string[] = [
    lang === 'id'
      ? `- **Navigasi Bersama (Shell):** ${typeLabel} (KHUSUS area \`/${prefix}\` ini saja - DILARANG tampil di root layout, halaman standalone, atau area lain)`
      : `- **Shared Navigation Shell:** ${typeLabel} (SCOPED ONLY to \`/${prefix}\` - FORBIDDEN in root layout, standalone pages, or other areas)`,
  ];
  if (nav.description.trim()) {
    lines.push(
      lang === 'id'
        ? `- **Catatan Navigasi:** ${nav.description.trim()}`
        : `- **Navigation Notes:** ${nav.description.trim()}`,
    );
  }
  if (nav.items.length > 0) {
    lines.push(lang === 'id' ? '- **Daftar Menu:**' : '- **Menu Items:**');
    for (const item of nav.items) {
      lines.push(`  - ${formatNavItemForSpec(item, ctx.id, nodes, pageRouteMap, lang)}`);
    }
    lines.push(
      lang === 'id'
        ? '- **Whitelist Menu:** Render HANYA item menu di atas pada shell ini. Dilarang menambah tautan otomatis ke halaman lain.'
        : '- **Strict Menu Whitelist:** Render ONLY the menu items listed above in this shell. Do NOT invent links to other pages.',
    );
  } else {
    lines.push(
      lang === 'id'
        ? '- **Daftar Menu:** Belum ditentukan (DILARANG mengisi otomatis daftar semua halaman proyek dari `PRD.md` atau `ARCHITECTURE.md`).'
        : '- **Menu Items:** NONE defined yet (do NOT auto-populate links to all project pages from `PRD.md` or `ARCHITECTURE.md`).',
    );
  }
  return lines;
}

export function formatPageContextNavigationPromptBlock(
  ctx: VcmNode<PageContextNodeData>,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  indent = '',
): string[] {
  const nav = ctx.data.navigation;
  if (!nav || nav.type === 'none') return [];

  const prefix = resolvePageContextPrefix(ctx.data);
  const typeLabel = PAGE_CTX_NAV_TYPE_LABELS[nav.type].en;
  const lines: string[] = [
    `${indent}- Shared Navigation Shell for "${ctx.data.name}": **${typeLabel}** (render ONCE EXCLUSIVELY inside \`/${prefix}\` layout; FORBIDDEN in root layout or on standalone/other-context pages)`,
  ];
  if (nav.description.trim()) {
    lines.push(`${indent}  - Shell Layout Notes: ${nav.description.trim()}`);
  }
  if (nav.items.length > 0) {
    lines.push(`${indent}  - Menu Items (strictly respect item kind tags):`);
    for (const item of nav.items) {
      lines.push(
        `${indent}    - ${formatNavItemForSpec(item, ctx.id, nodes, pageRouteMap, 'en')}`,
      );
    }
    lines.push(
      `${indent}  - STRICT MENU WHITELIST: Render ONLY the menu items listed above inside this shell. Do NOT invent extra links to other pages.`,
    );
  } else {
    lines.push(
      `${indent}  - Menu Items: NONE defined yet (do NOT auto-populate links to other pages listed in \`PRD.md\` or \`ARCHITECTURE.md\`).`,
    );
  }
  return lines;
}

export function formatPageOwnNavigationMarkdown(
  page: VcmNode<PageNodeData>,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  lang: ProjectLanguage,
): string[] {
  const nav = page.data.navigation;
  if (!nav || nav.type === 'none') return [];

  const typeLabel = PAGE_CTX_NAV_TYPE_LABELS[nav.type][lang];
  const ctxId = page.data.pageContextId ?? null;
  const lines: string[] = [
    lang === 'id'
      ? `- **Navigasi Khusus Halaman:** ${typeLabel} (HANYA di halaman ini - DILARANG masuk root layout atau halaman lain)`
      : `- **Page-Own Navigation:** ${typeLabel} (ONLY inside this page - FORBIDDEN in root layout or other pages)`,
  ];
  if (nav.description.trim()) {
    lines.push(
      lang === 'id'
        ? `- **Catatan Navigasi Halaman:** ${nav.description.trim()}`
        : `- **Page Navigation Notes:** ${nav.description.trim()}`,
    );
  }
  if (nav.items.length > 0) {
    lines.push(lang === 'id' ? '- **Menu Halaman Ini:**' : '- **Page Menu Items:**');
    for (const item of nav.items) {
      lines.push(`  - ${formatNavItemForSpec(item, ctxId, nodes, pageRouteMap, lang)}`);
    }
    lines.push(
      lang === 'id'
        ? '- **Whitelist Menu Halaman:** Render HANYA item menu di atas pada halaman ini. Dilarang menambah tautan otomatis ke halaman lain.'
        : '- **Strict Page Menu Whitelist:** Render ONLY the menu items listed above on this page. Do NOT invent links to other pages.',
    );
  } else {
    lines.push(
      lang === 'id'
        ? '- **Menu Halaman Ini:** Belum ditentukan (DILARANG mengisi otomatis daftar semua halaman proyek dari `PRD.md` atau `ARCHITECTURE.md`).'
        : '- **Page Menu Items:** NONE defined yet (do NOT auto-populate links to all project pages from `PRD.md` or `ARCHITECTURE.md`).',
    );
  }
  return lines;
}

export function formatPageOwnNavigationPromptBlock(
  page: VcmNode<PageNodeData>,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  indent = '',
): string[] {
  const nav = page.data.navigation;
  if (!nav || nav.type === 'none') return [];

  const typeLabel = PAGE_CTX_NAV_TYPE_LABELS[nav.type].en;
  const ctxId = page.data.pageContextId ?? null;
  const lines: string[] = [
    `${indent}- Page-Own Navigation for "${page.data.name}": **${typeLabel}** (render ONLY inside THIS page component; FORBIDDEN in root layout or on any other page)`,
  ];
  if (nav.description.trim()) {
    lines.push(`${indent}  - Page Navigation Notes: ${nav.description.trim()}`);
  }
  if (nav.items.length > 0) {
    lines.push(`${indent}  - Menu Items (strictly respect item kind tags):`);
    for (const item of nav.items) {
      lines.push(
        `${indent}    - ${formatNavItemForSpec(item, ctxId, nodes, pageRouteMap, 'en')}`,
      );
    }
    lines.push(
      `${indent}  - STRICT MENU WHITELIST: Render ONLY the menu items listed above inside this page's navigation. Do NOT invent extra links to other pages.`,
    );
  } else {
    lines.push(
      `${indent}  - Menu Items: NONE defined yet (do NOT auto-populate links to other pages listed in \`PRD.md\` or \`ARCHITECTURE.md\`).`,
    );
  }
  return lines;
}

export function formatPageNavigationScopePromptBlock(
  page: VcmNode<PageNodeData>,
  pageCtx: VcmNode<PageContextNodeData> | undefined,
  nodes: readonly VcmNode[],
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>,
  outgoingLinksCount: number,
  indent = '',
): string[] {
  const lines: string[] = [];
  const hasOwnNav = Boolean(page.data.navigation && page.data.navigation.type !== 'none');
  const hasOwnNavItems = Boolean(hasOwnNav && page.data.navigation && page.data.navigation.items.length > 0);

  if (pageCtx && pageCtx.data.navigation && pageCtx.data.navigation.type !== 'none') {
    lines.push(...formatPageContextNavigationPromptBlock(pageCtx, nodes, pageRouteMap, indent));
    if (hasOwnNav) {
      lines.push(...formatPageOwnNavigationPromptBlock(page, nodes, pageRouteMap, indent));
      lines.push(
        `${indent}  - Note: Keep the area's Shared Navigation Shell inside its scoped layout AND render this Page-Own Navigation locally inside "${page.data.name}" only.`,
      );
    }
  } else if (pageCtx) {
    const prefix = resolvePageContextPrefix(pageCtx.data);
    lines.push(
      `${indent}- Shared Navigation Shell for "${pageCtx.data.name}" (\`/${prefix}\`): **NONE**`,
    );
    if (hasOwnNav) {
      lines.push(...formatPageOwnNavigationPromptBlock(page, nodes, pageRouteMap, indent));
      lines.push(
        `${indent}  - STRICT LAYOUT ISOLATION: Keep the root layout and \`/${prefix}\` shared layout BARE. Render the Page-Own Navigation above ONLY inside "${page.data.name}" (never inherit menus from other Page Bounded Contexts).`,
      );
    } else {
      lines.push(
        `${indent}  - STRICT NO-NAVBAR RULE: Do NOT render a sidebar, top navbar, bottom navbar, or global app navigation bar on this page (and NEVER inherit menus from other Page Bounded Contexts) unless explicitly written inside this page's Sections below.`,
      );
    }
  } else {
    lines.push(
      `${indent}- Page Layout & Navigation Scope: **STANDALONE / ROOT PAGE (outside all Page Bounded Contexts)**`,
      `${indent}- Shared Navigation Shell: **NONE**`,
    );
    if (hasOwnNav) {
      lines.push(...formatPageOwnNavigationPromptBlock(page, nodes, pageRouteMap, indent));
      lines.push(
        `${indent}  - STRICT LAYOUT ISOLATION (MANDATORY): Keep the root layout BARE. Render ONLY this page's own navigation above and its Sections below. FORBIDDEN: NEVER render any Page Bounded Context's navigation shell or menu items on this standalone page.`,
      );
    } else {
      lines.push(
        `${indent}  - STRICT LAYOUT ISOLATION (MANDATORY): Render ONLY this page's own Sections below. FORBIDDEN: Do NOT add a global navbar, sidebar, bottom bar, or top menu in the root layout or on this page unless explicitly written inside this page's Sections below.`,
        `${indent}  - FORBIDDEN: NEVER render any Page Bounded Context's navigation shell or menu items (e.g., admin/owner sidebar or links to routes inside those areas) on this standalone page.`,
      );
    }
  }

  if (outgoingLinksCount === 0) {
    lines.push(
      hasOwnNavItems
        ? `${indent}- Outgoing Page Links: **NONE** (use ONLY the explicit Page-Own Navigation menu items above; FORBIDDEN: Do NOT auto-generate extra links to other pages found in \`PRD.md\` or \`ARCHITECTURE.md\`).`
        : `${indent}- Outgoing Page Links: **NONE** (FORBIDDEN: Do NOT auto-generate navbar links, header buttons, or menu entries pointing to other pages found in \`PRD.md\` or \`ARCHITECTURE.md\`).`,
    );
  }

  return lines;
}

export interface PageContextAwarenessOptions {
  page: VcmNode<PageNodeData>;
  pageCtx: VcmNode<PageContextNodeData> | undefined;
  nodes: readonly VcmNode[];
  edges: readonly VcmEdge[];
  pageRouteMap: ReadonlyMap<string, ResolvedPageRoute>;
  layoutPath?: string;
  isStatic?: boolean;
  roles?: readonly ProjectRole[];
  indent?: string;
}

export function formatPageContextAwarenessPromptBlock(
  options: PageContextAwarenessOptions,
): string[] {
  const {
    page,
    pageCtx,
    nodes,
    edges,
    pageRouteMap,
    layoutPath,
    isStatic = false,
    roles = [],
    indent = '',
  } = options;

  const pageById = new Map(
    nodes
      .filter((n): n is VcmNode<PageNodeData> => n.type === 'page')
      .map((p) => [p.id, p]),
  );

  // Cycle-safe walk upward to collect root-first ancestor chain
  const ancestors: VcmNode<PageNodeData>[] = [];
  const visited = new Set<string>([page.id]);
  let cursorId: string | null | undefined = page.data.parentPageId;
  while (cursorId && !visited.has(cursorId)) {
    visited.add(cursorId);
    const parentNode = pageById.get(cursorId);
    if (!parentNode) break;
    ancestors.unshift(parentNode);
    cursorId = parentNode.data.parentPageId;
  }

  const directChildren = nodes.filter(
    (n): n is VcmNode<PageNodeData> =>
      n.type === 'page' && n.data.parentPageId === page.id,
  );
  const contextSiblings = pageCtx
    ? nodes.filter(
        (n): n is VcmNode<PageNodeData> =>
          n.type === 'page' &&
          n.data.pageContextId === pageCtx.id &&
          n.id !== page.id,
      )
    : [];
  const incomingLinks = edges
    .filter((e): e is PageToPageEdge => e.kind === 'page_to_page' && e.target === page.id)
    .map((e) => {
      const src = pageById.get(e.source);
      if (!src) return null;
      const srcUrl = pageRouteMap.get(src.id)?.fullUrl ?? '/';
      const labelPart = e.label?.trim() ? ` via "${e.label.trim()}"` : '';
      const childPart = e.isChildRoute ? ' [Child Route]' : '';
      return `"${src.data.name}" (\`${srcUrl}\`)${childPart}${labelPart}`;
    })
    .filter((item): item is string => Boolean(item));

  if (
    !pageCtx &&
    ancestors.length === 0 &&
    directChildren.length === 0 &&
    incomingLinks.length === 0
  ) {
    return [];
  }

  const lines: string[] = [];

  if (pageCtx) {
    const prefix = resolvePageContextPrefix(pageCtx.data);
    lines.push(
      `${indent}- CONTEXT INTEGRATION (NOT A STANDALONE PAGE): "${page.data.name}" belongs INSIDE Page Bounded Context "${pageCtx.data.name}" (\`/${prefix}\`${layoutPath ? `, scoped layout: \`${layoutPath}\`` : ''}).`,
      `${indent}  - Mount ONLY this page's inner content inside the "${pageCtx.data.name}" scoped layout${layoutPath ? ` (\`${layoutPath}\`)` : ''}. DO NOT build it as an isolated standalone page, DO NOT duplicate the area's Shared Navigation Shell inside this page file, and DO NOT overwrite or remove parent/sibling pages in \`/${prefix}\`.`,
    );
    if (!isStatic && pageCtx.data.defaultAccess) {
      lines.push(
        `${indent}  - Area Default Access: ${formatAccessSummary(pageCtx.data.defaultAccess, [...roles], 'en')}`,
      );
    }
    if (contextSiblings.length > 0) {
      const siblingList = contextSiblings
        .map((p) => `"${p.data.name}" (\`${pageRouteMap.get(p.id)?.fullUrl ?? '/'}\`)`)
        .join(', ');
      lines.push(
        `${indent}  - Other Pages in "${pageCtx.data.name}" (preserve existing routes & navigation): ${siblingList}`,
      );
    }
  }

  if (ancestors.length > 0) {
    const directParent = ancestors[ancestors.length - 1];
    const parentUrl = pageRouteMap.get(directParent.id)?.fullUrl ?? '/';
    const currentUrl = pageRouteMap.get(page.id)?.fullUrl ?? '/';
    const parentDesc = directParent.data.description.trim().slice(0, 120);
    const breadcrumbParts: string[] = [];
    if (pageCtx) {
      breadcrumbParts.push(
        `Area "${pageCtx.data.name}" (\`/${resolvePageContextPrefix(pageCtx.data)}\`)`,
      );
    }
    for (const anc of ancestors) {
      breadcrumbParts.push(
        `"${anc.data.name}" (\`${pageRouteMap.get(anc.id)?.fullUrl ?? '/'}\`)`,
      );
    }
    breadcrumbParts.push(`"${page.data.name}" (\`${currentUrl}\`)`);

    lines.push(
      `${indent}- PARENT & ROUTE HIERARCHY:`,
      `${indent}  - Direct Parent Page: "${directParent.data.name}" (\`${parentUrl}\`)${parentDesc ? ` - ${parentDesc}` : ''}`,
      `${indent}  - Hierarchy / Breadcrumb Path: ${breadcrumbParts.join(' -> ')}`,
      `${indent}  - Preserve parent route \`${parentUrl}\` intact, provide clean Back/Cancel navigation or breadcrumb returning to "${directParent.data.name}" (\`${parentUrl}\`), and keep "${directParent.data.name}" active/highlighted in the area navigation shell if listed there.`,
    );
  }

  if (directChildren.length > 0) {
    const childList = directChildren
      .map((c) => `"${c.data.name}" (\`${pageRouteMap.get(c.id)?.fullUrl ?? '/'}\`)`)
      .join(', ');
    lines.push(
      `${indent}- CHILD SUB-PAGES UNDER THIS PAGE: ${childList} (keep child routes working and link to them where appropriate).`,
    );
  }

  if (incomingLinks.length > 0) {
    lines.push(
      `${indent}- INCOMING ENTRY POINTS (How users reach this page): ${incomingLinks.join('; ')}`,
    );
  }

  return lines;
}
