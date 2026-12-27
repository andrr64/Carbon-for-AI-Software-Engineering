import { normalizePageRoutePath, normalizeRoutePrefix } from './pageRoutes';
import type { BoundedContextNodeData, EndpointNodeData, VcmNode } from './types';
import { slugify } from './validation';

export interface ResolvedEndpointRoute {
  endpointId: string;
  fullPath: string;
  ownSegment: string;
  contextPrefix: string | null;
  parentEndpointId: string | null;
  parentEndpointName: string | null;
  parentPrefixPath: string;
  depth: number;
}

function stripLeadingApiSegment(normalized: string): string {
  let out = normalized;
  while (out === 'api' || out.startsWith('api/')) {
    out = out === 'api' ? '' : out.slice(4);
  }
  return out;
}

export function normalizeApiPrefix(raw: string): string {
  return stripLeadingApiSegment(normalizeRoutePrefix(raw));
}

export function buildBoundedContextMap(
  nodes: readonly VcmNode[],
): Map<string, VcmNode<BoundedContextNodeData>> {
  const map = new Map<string, VcmNode<BoundedContextNodeData>>();
  for (const node of nodes) {
    if (node.type === 'bounded_context') {
      map.set(node.id, node);
    }
  }
  return map;
}

export function resolveBoundedContextPrefix(
  ctx: Pick<BoundedContextNodeData, 'name' | 'routePrefix'>,
): string {
  const custom = ctx.routePrefix ? normalizeApiPrefix(ctx.routePrefix) : '';
  if (custom) return custom;
  return normalizeApiPrefix(ctx.name) || 'api-group';
}

export function resolveEndpointOwnSegment(
  ep: Pick<EndpointNodeData, 'name' | 'routePath'>,
): string {
  if (ep.routePath !== undefined && ep.routePath.trim() !== '') {
    const normalized = normalizePageRoutePath(ep.routePath);
    if (normalized === '/') return '/';
    const stripped = stripLeadingApiSegment(normalized);
    if (stripped) return stripped;
  }
  return slugify(ep.name);
}

export function wouldCreateEndpointCycle(
  nodes: readonly VcmNode[],
  childId: string,
  candidateParentId: string,
): boolean {
  if (!candidateParentId) return false;
  if (childId === candidateParentId) return true;
  const epById = new Map(
    nodes
      .filter((n): n is VcmNode<EndpointNodeData> => n.type === 'endpoint')
      .map((ep) => [ep.id, ep]),
  );
  const visited = new Set<string>([childId]);
  let cursor: string | null | undefined = candidateParentId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = epById.get(cursor)?.data.parentEndpointId ?? null;
  }
  return false;
}

export function resolveEndpointHierarchy(
  nodes: readonly VcmNode[],
): Map<string, ResolvedEndpointRoute> {
  const result = new Map<string, ResolvedEndpointRoute>();
  const contextMap = buildBoundedContextMap(nodes);
  const endpoints = nodes.filter(
    (n): n is VcmNode<EndpointNodeData> => n.type === 'endpoint',
  );
  if (endpoints.length === 0) return result;

  const epById = new Map(endpoints.map((ep) => [ep.id, ep]));

  for (const ep of endpoints) {
    const chain: VcmNode<EndpointNodeData>[] = [];
    const visited = new Set<string>();
    let cursor: VcmNode<EndpointNodeData> | undefined = ep;

    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      chain.unshift(cursor);
      const nextParentId: string | null | undefined = cursor.data.parentEndpointId;
      cursor = nextParentId ? epById.get(nextParentId) : undefined;
    }

    let contextPrefix: string | null = null;
    for (const ancestor of chain) {
      if (ancestor.data.boundedContextId && contextMap.has(ancestor.data.boundedContextId)) {
        contextPrefix = resolveBoundedContextPrefix(
          contextMap.get(ancestor.data.boundedContextId)!.data,
        );
        break;
      }
    }

    const prefixSegments: string[] = ['api'];
    if (contextPrefix) prefixSegments.push(contextPrefix);
    for (let i = 0; i < chain.length - 1; i += 1) {
      const ancestorSeg = resolveEndpointOwnSegment(chain[i].data);
      if (ancestorSeg && ancestorSeg !== '/') {
        prefixSegments.push(ancestorSeg);
      }
    }

    const ownSegment = resolveEndpointOwnSegment(ep.data);
    const allSegments =
      ownSegment === '/' ? prefixSegments : [...prefixSegments, ownSegment];
    const fullPath = `/${allSegments.join('/')}`;
    const parentPrefixPath = `/${prefixSegments.join('/')}`;
    const parentNode = chain.length > 1 ? chain[chain.length - 2] : undefined;

    result.set(ep.id, {
      endpointId: ep.id,
      fullPath,
      ownSegment,
      contextPrefix,
      parentEndpointId: parentNode?.id ?? null,
      parentEndpointName: parentNode?.data.name ?? null,
      parentPrefixPath,
      depth: Math.max(0, chain.length - 1),
    });
  }

  return result;
}

export function findDuplicateEndpointPaths(
  nodes: readonly VcmNode[],
): Map<string, string[]> {
  const hierarchy = resolveEndpointHierarchy(nodes);
  const endpoints = nodes.filter(
    (n): n is VcmNode<EndpointNodeData> => n.type === 'endpoint',
  );
  const byPath = new Map<string, VcmNode<EndpointNodeData>[]>();

  for (const ep of endpoints) {
    const fullPath =
      hierarchy.get(ep.id)?.fullPath ?? `/api/${resolveEndpointOwnSegment(ep.data)}`;
    const list = byPath.get(fullPath) ?? [];
    list.push(ep);
    byPath.set(fullPath, list);
  }

  const duplicates = new Map<string, string[]>();
  for (const [fullPath, group] of byPath.entries()) {
    if (group.length < 2) continue;
    const conflicting = new Set<string>();
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const aCrud = group[i].data.crud;
        const bCrud = group[j].data.crud;
        const bothEmpty = aCrud.length === 0 && bCrud.length === 0;
        const overlaps = aCrud.some((op) => bCrud.includes(op));
        if (bothEmpty || overlaps) {
          conflicting.add(group[i].id);
          conflicting.add(group[j].id);
        }
      }
    }
    if (conflicting.size > 0) {
      duplicates.set(fullPath, Array.from(conflicting));
    }
  }

  return duplicates;
}
