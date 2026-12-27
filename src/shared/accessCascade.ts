import type { AccessControl, EndpointNodeData, PageNodeData, VcmNode } from './types';

export function cloneAccessControl(access: AccessControl): AccessControl {
  return {
    visibility: access.visibility,
    allRoles: access.allRoles,
    roleIds: [...access.roleIds],
  };
}

export function areAccessControlsEqual(a: AccessControl, b: AccessControl): boolean {
  if (a.visibility !== b.visibility) return false;
  if (a.visibility === 'public') return true;
  if (a.allRoles !== b.allRoles) return false;
  if (a.allRoles) return true;
  const rolesA = [...new Set(a.roleIds)].sort();
  const rolesB = [...new Set(b.roleIds)].sort();
  if (rolesA.length !== rolesB.length) return false;
  for (let i = 0; i < rolesA.length; i += 1) {
    if (rolesA[i] !== rolesB[i]) return false;
  }
  return true;
}

export function collectPageDescendantIds(
  nodes: readonly VcmNode[],
  rootPageIds: Iterable<string>,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.type !== 'page' || !node.data.parentPageId) continue;
    const list = childrenByParent.get(node.data.parentPageId) ?? [];
    list.push(node.id);
    childrenByParent.set(node.data.parentPageId, list);
  }

  const rootSet = new Set(rootPageIds);
  const visited = new Set<string>(rootSet);
  const queue: string[] = [...rootSet];
  const descendants = new Set<string>();

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const children = childrenByParent.get(currentId);
    if (!children) continue;
    for (const childId of children) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      descendants.add(childId);
      queue.push(childId);
    }
  }

  return descendants;
}

export function collectEndpointDescendantIds(
  nodes: readonly VcmNode[],
  rootEndpointIds: Iterable<string>,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.type !== 'endpoint' || !node.data.parentEndpointId) continue;
    const list = childrenByParent.get(node.data.parentEndpointId) ?? [];
    list.push(node.id);
    childrenByParent.set(node.data.parentEndpointId, list);
  }

  const rootSet = new Set(rootEndpointIds);
  const visited = new Set<string>(rootSet);
  const queue: string[] = [...rootSet];
  const descendants = new Set<string>();

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const children = childrenByParent.get(currentId);
    if (!children) continue;
    for (const childId of children) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      descendants.add(childId);
      queue.push(childId);
    }
  }

  return descendants;
}

function compareReadingOrder<T extends { position: { x: number; y: number }; data: { name: string } }>(
  a: T,
  b: T,
): number {
  if (a.position.y !== b.position.y) return a.position.y - b.position.y;
  if (a.position.x !== b.position.x) return a.position.x - b.position.x;
  return a.data.name.localeCompare(b.data.name);
}

function sortNodesParentFirst<T extends VcmNode<PageNodeData> | VcmNode<EndpointNodeData>>(
  items: readonly T[],
  getParentId: (node: T) => string | null | undefined,
): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const remaining = [...items].sort(compareReadingOrder);
  const inDegree = new Map<string, number>();
  const childrenByParent = new Map<string, T[]>();

  for (const item of remaining) {
    const parentId = getParentId(item);
    if (parentId && parentId !== item.id && byId.has(parentId)) {
      inDegree.set(item.id, 1);
      const list = childrenByParent.get(parentId) ?? [];
      list.push(item);
      childrenByParent.set(parentId, list);
    } else {
      inDegree.set(item.id, 0);
    }
  }

  const ready = remaining.filter((item) => (inDegree.get(item.id) ?? 0) === 0);
  const result: T[] = [];
  const emitted = new Set<string>();

  while (ready.length > 0) {
    ready.sort(compareReadingOrder);
    const current = ready.shift()!;
    if (emitted.has(current.id)) continue;
    emitted.add(current.id);
    result.push(current);

    const children = childrenByParent.get(current.id);
    if (!children) continue;
    for (const child of children) {
      if (emitted.has(child.id)) continue;
      const nextDeg = (inDegree.get(child.id) ?? 1) - 1;
      inDegree.set(child.id, nextDeg);
      if (nextDeg <= 0) {
        ready.push(child);
      }
    }
  }

  // Fallback for any unexpected cycles
  for (const item of remaining) {
    if (!emitted.has(item.id)) {
      emitted.add(item.id);
      result.push(item);
    }
  }

  return result;
}

export function sortPagesParentFirst(
  pages: readonly VcmNode<PageNodeData>[],
): VcmNode<PageNodeData>[] {
  return sortNodesParentFirst(pages, (page) => page.data.parentPageId);
}

export function sortEndpointsParentFirst(
  endpoints: readonly VcmNode<EndpointNodeData>[],
): VcmNode<EndpointNodeData>[] {
  return sortNodesParentFirst(endpoints, (ep) => ep.data.parentEndpointId);
}
