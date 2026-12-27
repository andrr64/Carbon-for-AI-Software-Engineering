import type {
  AccessControl,
  BoundedContextNodeData,
  DatabaseRelationEdge,
  DbCardinality,
  EndpointNodeData,
  EndpointParam,
  PageNodeData,
  PageToContextEdge,
  PageToEndpointEdge,
  ProjectLanguage,
  ProjectRole,
  RoleMismatchResult,
  VcmEdge,
  VcmEdgeKind,
  VcmNode,
  VcmProject,
} from './types';

export function slugify(input: string): string {
  const normalized = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return normalized || 'halaman';
}

export function generateUniqueSlugCode(existingCodes: Iterable<string>): string {
  const used = new Set(existingCodes);
  for (let attempt = 0; attempt < 1000; attempt++) {
    const code = String(Math.floor(100 + Math.random() * 900));
    if (!used.has(code)) {
      return code;
    }
  }
  for (let n = 100; n <= 999; n++) {
    const code = String(n);
    if (!used.has(code)) {
      return code;
    }
  }
  return String(Date.now()).slice(-3);
}

export function buildDesignFilename(pageName: string, slugCode: string, order: number): string {
  const slug = slugify(pageName);
  const safeCode = /^\d{3}$/.test(slugCode) ? slugCode : '100';
  const paddedOrder = String(Math.max(1, order)).padStart(2, '0');
  return `${slug}-${safeCode}-${paddedOrder}.png`;
}

export function createDefaultAccess(): AccessControl {
  return {
    visibility: 'public',
    allRoles: true,
    roleIds: [],
  };
}

export function formatAccessSummary(
  access: AccessControl,
  roles: ProjectRole[],
  language: ProjectLanguage,
): string {
  if (access.visibility === 'public') {
    return language === 'id' ? 'Public (Tanpa Login)' : 'Public (No Login Required)';
  }
  if (access.allRoles) {
    return language === 'id' ? 'Private (Semua Role)' : 'Private (All Roles)';
  }
  const roleMap = new Map(roles.map((r) => [r.id, r.name]));
  const names = access.roleIds.map((id) => roleMap.get(id)).filter((n): n is string => Boolean(n));
  if (names.length === 0) {
    return language === 'id'
      ? 'Private (Belum ada Role dipilih)'
      : 'Private (No Roles Selected)';
  }
  return `Private (${names.join(', ')})`;
}

export function checkRoleMismatch(
  pageAccess: AccessControl,
  endpointAccess: AccessControl,
  roles: ProjectRole[],
  language: ProjectLanguage,
): RoleMismatchResult {
  const validRoleIds = new Set(roles.map((r) => r.id));

  if (pageAccess.visibility === 'private' && !pageAccess.allRoles) {
    const activePageRoles = pageAccess.roleIds.filter((id) => validRoleIds.has(id));
    if (activePageRoles.length === 0) {
      return {
        hasWarning: true,
        reason:
          language === 'id'
            ? 'Page bersifat Private tetapi belum memiliki Role yang valid.'
            : 'Page is Private but has no valid roles assigned.',
      };
    }
  }

  if (endpointAccess.visibility === 'private' && !endpointAccess.allRoles) {
    const activeEndpointRoles = endpointAccess.roleIds.filter((id) => validRoleIds.has(id));
    if (activeEndpointRoles.length === 0) {
      return {
        hasWarning: true,
        reason:
          language === 'id'
            ? 'Endpoint bersifat Private tetapi belum memiliki Role yang valid.'
            : 'Endpoint is Private but has no valid roles assigned.',
      };
    }
  }

  if (pageAccess.visibility === 'public' && endpointAccess.visibility === 'private') {
    return {
      hasWarning: true,
      reason:
        language === 'id'
          ? 'Page bersifat Public, sedangkan Endpoint bersifat Private (butuh autentikasi).'
          : 'Page is Public while connected Endpoint is Private (requires authentication).',
    };
  }

  if (pageAccess.visibility === 'private' && endpointAccess.visibility === 'private') {
    if (endpointAccess.allRoles) {
      return { hasWarning: false };
    }
    const endpointAllowed = new Set(endpointAccess.roleIds.filter((id) => validRoleIds.has(id)));
    const pageAllowed = pageAccess.allRoles
      ? roles.map((r) => r.id)
      : pageAccess.roleIds.filter((id) => validRoleIds.has(id));

    if (pageAllowed.length === 0) {
      return {
        hasWarning: true,
        reason:
          language === 'id'
            ? 'Page Private tidak memiliki Role aktif untuk dicocokkan dengan Endpoint.'
            : 'Private Page has no active roles to match with Endpoint.',
      };
    }

    const roleNameById = new Map(roles.map((r) => [r.id, r.name]));
    const disallowed = pageAllowed.filter((id) => !endpointAllowed.has(id));
    if (disallowed.length > 0) {
      const names = disallowed.map((id) => roleNameById.get(id) ?? id).join(', ');
      return {
        hasWarning: true,
        reason:
          language === 'id'
            ? `Role pada Page (${names}) tidak diizinkan oleh Endpoint.`
            : `Page role(s) (${names}) are not permitted by the connected Endpoint.`,
      };
    }
  }

  return { hasWarning: false };
}

export function checkContextRoleMismatch(
  pageAccess: AccessControl,
  childEndpoints: Array<VcmNode<EndpointNodeData>>,
  roles: ProjectRole[],
  language: ProjectLanguage,
): RoleMismatchResult {
  for (const ep of childEndpoints) {
    const res = checkRoleMismatch(pageAccess, ep.data.access, roles, language);
    if (res.hasWarning && res.reason) {
      return {
        hasWarning: true,
        reason: `${ep.data.name}: ${res.reason}`,
      };
    }
  }
  return { hasWarning: false };
}

export function isValidCanvasConnection(
  sourceNode: VcmNode | undefined,
  targetNode: VcmNode | undefined,
  existingEdges: VcmEdge[],
): { valid: true; kind: VcmEdgeKind } | { valid: false; reason: string } {
  if (!sourceNode || !targetNode) {
    return { valid: false, reason: 'Node sumber atau tujuan tidak ditemukan.' };
  }
  if (sourceNode.id === targetNode.id) {
    return { valid: false, reason: 'Tidak dapat menghubungkan node ke dirinya sendiri.' };
  }

  let kind: VcmEdgeKind | null = null;
  if (sourceNode.type === 'page' && targetNode.type === 'page') {
    kind = 'page_to_page';
  } else if (sourceNode.type === 'page' && targetNode.type === 'page_context') {
    if (sourceNode.data.pageContextId === targetNode.id) {
      return {
        valid: false,
        reason: 'Halaman ini sudah berada di dalam Konteks Halaman tersebut.',
      };
    }
    kind = 'page_to_page_context';
  } else if (sourceNode.type === 'page' && targetNode.type === 'endpoint') {
    kind = 'page_to_endpoint';
  } else if (sourceNode.type === 'page' && targetNode.type === 'bounded_context') {
    kind = 'page_to_context';
  } else if (sourceNode.type === 'endpoint' && targetNode.type === 'endpoint') {
    kind = 'endpoint_to_endpoint';
  } else if (sourceNode.type === 'database' && targetNode.type === 'database') {
    kind = 'database_relation';
  }

  if (!kind) {
    return {
      valid: false,
      reason:
        'Hanya koneksi Page → Page, Page → Konteks Halaman, Page → Endpoint, Page → Bounded Context, Endpoint → Endpoint, dan Database ↔ Database yang diizinkan. Pemetaan Endpoint ke Database ditangani otomatis oleh AI lewat SCHEMA.md.',
    };
  }

  const duplicate = existingEdges.some((edge) => {
    if (kind === 'database_relation') {
      return (
        edge.kind === 'database_relation' &&
        ((edge.source === sourceNode.id && edge.target === targetNode.id) ||
          (edge.source === targetNode.id && edge.target === sourceNode.id))
      );
    }
    return edge.source === sourceNode.id && edge.target === targetNode.id;
  });

  if (duplicate) {
    return { valid: false, reason: 'Koneksi ini sudah ada.' };
  }

  return { valid: true, kind };
}

export type ResolvedVerticalSlice =
  | {
      kind: 'page_to_endpoint';
      edge: PageToEndpointEdge;
      page: VcmNode<PageNodeData>;
      endpoint: VcmNode<EndpointNodeData>;
      boundedContext: VcmNode<BoundedContextNodeData> | null;
      mismatch: RoleMismatchResult;
    }
  | {
      kind: 'page_to_context';
      edge: PageToContextEdge;
      page: VcmNode<PageNodeData>;
      boundedContext: VcmNode<BoundedContextNodeData>;
      childEndpoints: Array<VcmNode<EndpointNodeData>>;
      mismatch: RoleMismatchResult;
    };

export function resolveVerticalSlice(
  project: VcmProject,
  sliceEdgeId: string,
): ResolvedVerticalSlice | null {
  const rawEdge = project.edges.find(
    (e): e is PageToEndpointEdge | PageToContextEdge =>
      e.id === sliceEdgeId && (e.kind === 'page_to_endpoint' || e.kind === 'page_to_context'),
  );
  if (!rawEdge) return null;

  const page = project.nodes.find(
    (n): n is VcmNode<PageNodeData> => n.id === rawEdge.source && n.type === 'page',
  );
  if (!page) return null;

  if (rawEdge.kind === 'page_to_endpoint') {
    const endpoint = project.nodes.find(
      (n): n is VcmNode<EndpointNodeData> => n.id === rawEdge.target && n.type === 'endpoint',
    );
    if (!endpoint) return null;

    const boundedContext = endpoint.data.boundedContextId
      ? (project.nodes.find(
          (n): n is VcmNode<BoundedContextNodeData> =>
            n.id === endpoint.data.boundedContextId && n.type === 'bounded_context',
        ) ?? null)
      : null;

    const mismatch = checkRoleMismatch(
      page.data.access,
      endpoint.data.access,
      project.prd.roles,
      project.prd.language,
    );

    return {
      kind: 'page_to_endpoint',
      edge: rawEdge,
      page,
      endpoint,
      boundedContext,
      mismatch,
    };
  }

  const boundedContext = project.nodes.find(
    (n): n is VcmNode<BoundedContextNodeData> =>
      n.id === rawEdge.target && n.type === 'bounded_context',
  );
  if (!boundedContext) return null;

  const childEndpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> =>
      n.type === 'endpoint' && n.data.boundedContextId === boundedContext.id,
  );

  const mismatch = checkContextRoleMismatch(
    page.data.access,
    childEndpoints,
    project.prd.roles,
    project.prd.language,
  );

  return {
    kind: 'page_to_context',
    edge: rawEdge,
    page,
    boundedContext,
    childEndpoints,
    mismatch,
  };
}

export function formatDbRelationSentence(
  sourceName: string,
  targetName: string,
  cardinality: DbCardinality,
  language: ProjectLanguage,
): string {
  const src = sourceName || 'Table A';
  const tgt = targetName || 'Table B';
  if (language === 'id') {
    switch (cardinality) {
      case 'one_to_one':
        return `1 ${src} terhubung tepat ke 1 ${tgt}`;
      case 'one_to_many':
        return `1 ${src} bisa memiliki banyak ${tgt}`;
      case 'many_to_many':
        return `Banyak ${src} bisa terhubung ke banyak ${tgt}`;
    }
  }
  switch (cardinality) {
    case 'one_to_one':
      return `1 ${src} has exactly 1 ${tgt}`;
    case 'one_to_many':
      return `1 ${src} can have many ${tgt}`;
    case 'many_to_many':
      return `Many ${src} can belong to many ${tgt}`;
  }
}

export function getRelatedDbRelations(
  project: VcmProject,
  databaseIds: Set<string>,
): Array<{
  edge: DatabaseRelationEdge;
  sourceName: string;
  targetName: string;
  sentence: string;
}> {
  const dbMap = new Map<string, string>();
  for (const n of project.nodes) {
    if (n.type === 'database') {
      dbMap.set(n.id, n.data.name);
    }
  }
  return project.edges
    .filter(
      (e): e is DatabaseRelationEdge =>
        e.kind === 'database_relation' &&
        (databaseIds.has(e.source) || databaseIds.has(e.target)),
    )
    .map((edge) => {
      const sourceName = dbMap.get(edge.source) ?? edge.source;
      const targetName = dbMap.get(edge.target) ?? edge.target;
      const sentence =
        edge.label?.trim() ||
        formatDbRelationSentence(sourceName, targetName, edge.cardinality, project.prd.language);
      return { edge, sourceName, targetName, sentence };
    });
}

export function formatEndpointParamsSummary(
  params: EndpointParam[] | undefined,
  language: ProjectLanguage,
): string {
  if (!params || params.length === 0) return '';
  return params
    .map((p) => {
      const prefix = p.in === 'body' ? '' : p.in === 'path' ? ':' : '?';
      const token = p.in === 'body' ? `{${p.name}}` : `${prefix}${p.name}`;
      const locLabel = p.in === 'body' ? 'body JSON' : p.in;
      const req =
        language === 'id'
          ? p.required
            ? 'wajib'
            : 'opsional'
          : p.required
            ? 'required'
            : 'optional';
      const ex = p.example.trim()
        ? language === 'id'
          ? `, contoh: ${p.example.trim()}`
          : `, example: ${p.example.trim()}`
        : '';
      return `\`${token}\` (${locLabel}, ${p.type}, ${req}${ex})`;
    })
    .join(', ');
}
