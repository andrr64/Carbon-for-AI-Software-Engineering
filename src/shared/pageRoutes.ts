import type { TechStackId } from './stackMode';
import type { PageContextNodeData, PageNodeData, VcmNode } from './types';
import { slugify } from './validation';

function sanitizeStaticSegment(segment: string): string {
  return segment
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function sanitizeParamName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, '');
}

export function normalizeRoutePrefix(raw: string): string {
  const parts = raw
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .split('/');

  const clean: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '.' || trimmed === '..') continue;
    const seg = sanitizeStaticSegment(trimmed);
    if (seg) clean.push(seg);
  }
  return clean.join('/');
}

export function normalizePageRoutePath(raw: string): string {
  const trimmed = raw.trim().replace(/\\/g, '/');
  if (!trimmed) return '';
  if (trimmed === '/' || trimmed.toLowerCase() === 'index') return '/';

  const parts = trimmed.replace(/^\/+|\/+$/g, '').split('/');
  const clean: string[] = [];

  for (const part of parts) {
    const seg = part.trim();
    if (!seg || seg === '.' || seg === '..') continue;

    if (seg.startsWith(':')) {
      const paramName = sanitizeParamName(seg.slice(1));
      if (paramName) clean.push(`:${paramName}`);
      continue;
    }

    if (seg.startsWith('[') && seg.endsWith(']')) {
      const inner = seg.slice(1, -1).replace(/^\.{3}/, '');
      const paramName = sanitizeParamName(inner);
      if (paramName) clean.push(`:${paramName}`);
      continue;
    }

    const staticSeg = sanitizeStaticSegment(seg);
    if (staticSeg) clean.push(staticSeg);
  }

  return clean.join('/');
}

export function resolvePageContextPrefix(
  ctx: Pick<PageContextNodeData, 'name' | 'routePrefix'>,
): string {
  const custom = ctx.routePrefix ? normalizeRoutePrefix(ctx.routePrefix) : '';
  if (custom) return custom;
  return normalizeRoutePrefix(ctx.name) || 'area';
}

export function resolvePageOwnSegment(
  page: Pick<PageNodeData, 'name' | 'routePath'>,
): string {
  if (page.routePath !== undefined && page.routePath.trim() !== '') {
    const normalized = normalizePageRoutePath(page.routePath);
    if (normalized === '/') return '/';
    if (normalized) return normalized;
  }
  return slugify(page.name);
}

export function buildPageContextMap(
  nodes: readonly VcmNode[],
): Map<string, VcmNode<PageContextNodeData>> {
  const map = new Map<string, VcmNode<PageContextNodeData>>();
  for (const node of nodes) {
    if (node.type === 'page_context') {
      map.set(node.id, node);
    }
  }
  return map;
}

function unwrapPageContextData(
  entry: VcmNode<PageContextNodeData> | PageContextNodeData | undefined,
): PageContextNodeData | null {
  if (!entry) return null;
  if ('data' in entry && entry.data) {
    return entry.data;
  }
  return entry as PageContextNodeData;
}

export function resolvePageFullUrl(
  page: Pick<PageNodeData, 'name' | 'pageContextId' | 'routePath'>,
  contextMap: ReadonlyMap<string, VcmNode<PageContextNodeData> | PageContextNodeData>,
): string {
  const ctxData = page.pageContextId
    ? unwrapPageContextData(contextMap.get(page.pageContextId))
    : null;
  const prefix = ctxData ? resolvePageContextPrefix(ctxData) : '';
  const leaf = resolvePageOwnSegment(page);

  if (leaf === '/') {
    return prefix ? `/${prefix}` : '/';
  }
  return prefix ? `/${prefix}/${leaf}` : `/${leaf}`;
}

export interface ResolvedPageRoute {
  pageId: string;
  fullUrl: string;
  ownSegment: string;
  contextPrefix: string | null;
  parentPageId: string | null;
  parentPageName: string | null;
  parentPrefixPath: string;
  depth: number;
}

export function wouldCreatePageCycle(
  nodes: readonly VcmNode[],
  childId: string,
  candidateParentId: string,
): boolean {
  if (!candidateParentId) return false;
  if (childId === candidateParentId) return true;
  const pageById = new Map(
    nodes
      .filter((n): n is VcmNode<PageNodeData> => n.type === 'page')
      .map((p) => [p.id, p]),
  );
  const visited = new Set<string>([childId]);
  let cursor: string | null | undefined = candidateParentId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = pageById.get(cursor)?.data.parentPageId ?? null;
  }
  return false;
}

export function resolvePageHierarchy(
  nodes: readonly VcmNode[],
): Map<string, ResolvedPageRoute> {
  const result = new Map<string, ResolvedPageRoute>();
  const contextMap = buildPageContextMap(nodes);
  const pages = nodes.filter((n): n is VcmNode<PageNodeData> => n.type === 'page');
  if (pages.length === 0) return result;

  const pageById = new Map(pages.map((p) => [p.id, p]));

  for (const pg of pages) {
    const chain: VcmNode<PageNodeData>[] = [];
    const visited = new Set<string>();
    let cursor: VcmNode<PageNodeData> | undefined = pg;

    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      chain.unshift(cursor);
      const nextParentId: string | null | undefined = cursor.data.parentPageId;
      cursor = nextParentId ? pageById.get(nextParentId) : undefined;
    }

    let contextPrefix: string | null = null;
    for (const ancestor of chain) {
      if (ancestor.data.pageContextId && contextMap.has(ancestor.data.pageContextId)) {
        contextPrefix = resolvePageContextPrefix(contextMap.get(ancestor.data.pageContextId)!.data);
        break;
      }
    }

    const prefixSegments: string[] = [];
    if (contextPrefix) prefixSegments.push(contextPrefix);
    for (let i = 0; i < chain.length - 1; i += 1) {
      const ancestorSeg = resolvePageOwnSegment(chain[i].data);
      if (ancestorSeg && ancestorSeg !== '/') {
        prefixSegments.push(ancestorSeg);
      }
    }

    const ownSegment = resolvePageOwnSegment(pg.data);
    const allSegments =
      ownSegment === '/' ? prefixSegments : [...prefixSegments, ownSegment];
    const fullUrl = allSegments.length > 0 ? `/${allSegments.join('/')}` : '/';
    const parentPrefixPath = prefixSegments.length > 0 ? `/${prefixSegments.join('/')}` : '';
    const parentNode = chain.length > 1 ? chain[chain.length - 2] : undefined;

    result.set(pg.id, {
      pageId: pg.id,
      fullUrl,
      ownSegment,
      contextPrefix,
      parentPageId: parentNode?.id ?? null,
      parentPageName: parentNode?.data.name ?? null,
      parentPrefixPath,
      depth: Math.max(0, chain.length - 1),
    });
  }

  return result;
}

export function findDuplicatePageUrls(
  nodes: readonly VcmNode[],
): Map<string, string[]> {
  const hierarchy = resolvePageHierarchy(nodes);
  const byUrl = new Map<string, string[]>();

  for (const node of nodes) {
    if (node.type !== 'page') continue;
    const url = hierarchy.get(node.id)?.fullUrl ?? `/${resolvePageOwnSegment(node.data)}`;
    const list = byUrl.get(url) ?? [];
    list.push(node.id);
    byUrl.set(url, list);
  }

  const duplicates = new Map<string, string[]>();
  for (const [url, ids] of byUrl.entries()) {
    if (ids.length > 1) {
      duplicates.set(url, ids);
    }
  }
  return duplicates;
}

function toPascalSegment(segment: string): string {
  return segment
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export interface StackRouteHint {
  routeUrl: string;
  filePath: string;
  layoutPath?: string;
}

export function resolveStackRouteHint(
  fullUrl: string,
  stackId: TechStackId,
  contextPrefix?: string,
): StackRouteHint {
  const cleanUrl = fullUrl.startsWith('/') ? fullUrl : `/${fullUrl}`;
  const rawSegments = cleanUrl.split('/').filter(Boolean);
  const cleanCtxPrefix = contextPrefix ? normalizeRoutePrefix(contextPrefix) : '';

  if (stackId === 'nextjs-prisma') {
    const nextSegments = rawSegments.map((seg) =>
      seg.startsWith(':') ? `[${seg.slice(1)}]` : seg,
    );
    const filePath =
      nextSegments.length === 0
        ? 'src/app/page.tsx'
        : `src/app/${nextSegments.join('/')}/page.tsx`;
    return {
      routeUrl: cleanUrl,
      filePath,
      ...(cleanCtxPrefix ? { layoutPath: `src/app/${cleanCtxPrefix}/layout.tsx` } : {}),
    };
  }

  if (stackId === 'react-express-prisma') {
    const staticSegments = rawSegments.filter((seg) => !seg.startsWith(':'));
    const dirSegments = staticSegments.slice(0, -1);
    const leafSeg = staticSegments[staticSegments.length - 1];
    const componentName = leafSeg ? `${toPascalSegment(leafSeg)}Page.tsx` : 'HomePage.tsx';
    const filePath =
      dirSegments.length > 0
        ? `client/src/pages/${dirSegments.join('/')}/${componentName}`
        : `client/src/pages/${componentName}`;
    return {
      routeUrl: cleanUrl,
      filePath,
      ...(cleanCtxPrefix
        ? { layoutPath: `client/src/layouts/${cleanCtxPrefix.replace(/\//g, '-')}-layout.tsx` }
        : {}),
    };
  }

  // static stack
  if (rawSegments.length === 0) {
    return {
      routeUrl: '/',
      filePath: 'index.html',
    };
  }

  const staticSegments = rawSegments.map((seg) => (seg.startsWith(':') ? 'detail' : seg));
  const normalizedUrlPath = staticSegments.join('/');
  if (cleanCtxPrefix && normalizedUrlPath === cleanCtxPrefix) {
    return {
      routeUrl: cleanUrl,
      filePath: `${cleanCtxPrefix}/index.html`,
    };
  }

  return {
    routeUrl: cleanUrl,
    filePath: `${normalizedUrlPath}.html`,
  };
}
