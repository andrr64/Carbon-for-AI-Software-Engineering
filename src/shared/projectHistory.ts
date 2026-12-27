import {
  formatPasswordHashParamsSummary,
  sanitizePasswordHashConfig,
} from './dbTypes';
import { normalizeUiDesignSystem } from './designSystem';
import { getActiveEndpointPagination } from './endpointPagination';
import {
  resolveBoundedContextPrefix,
  resolveEndpointHierarchy,
} from './endpointRoutes';
import {
  resolvePageContextPrefix,
  resolvePageHierarchy,
} from './pageRoutes';
import { withCarbonManagedHeader } from './projectStructure';
import { isStaticStack } from './stackMode';
import type {
  AccessControl,
  DatabaseNodeData,
  EndpointNodeData,
  HistoryCategory,
  ProjectHistoryEntry,
  VcmNode,
  VcmProject,
} from './types';

export const MAX_HISTORY_ENTRIES = 500;
export const MAX_HISTORY_MARKDOWN_ENTRIES = 30;

const VALID_CATEGORIES = new Set<HistoryCategory>([
  'lifecycle',
  'structure',
  'migration',
  'access',
  'design',
]);

const NODE_TYPE_LABELS: Record<VcmNode['type'], { id: string; en: string }> = {
  page: { id: 'Halaman', en: 'Page' },
  page_context: { id: 'Konteks Halaman', en: 'Page Context' },
  bounded_context: { id: 'Bounded Context', en: 'Bounded Context' },
  endpoint: { id: 'Endpoint', en: 'Endpoint' },
  database: { id: 'Tabel', en: 'Table' },
};

const SLICE_STATUS_LABELS: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

function makeEventId(ts: string, idx: number): string {
  const stamp = ts.replace(/[^0-9]/g, '').slice(0, 14) || String(Date.now());
  return `evt_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

function accessSignature(access: AccessControl): string {
  return `${access.visibility}|${access.allRoles ? 'all' : 'list'}|${[...access.roleIds].sort().join(',')}`;
}

function columnsSignature(node: VcmNode<DatabaseNodeData>): string {
  const idType = node.data.idType ?? 'uuid';
  const cols = node.data.columns
    .map((c) => {
      const fk = c.foreignKey
        ? `${c.foreignKey.targetTableId}.${c.foreignKey.targetColumn}:${c.foreignKey.cardinality}:${c.foreignKey.onDelete}`
        : '';
      const hashTag =
        c.type === 'password_hash'
          ? `:${formatPasswordHashParamsSummary(sanitizePasswordHashConfig(c.passwordHash))}`
          : '';
      return `${c.name}:${c.type}${c.maxLength ? `(${c.maxLength})` : ''}${hashTag}:${c.required ? '1' : '0'}:${c.isPrimaryKey ? 'pk' : ''}:${c.isUnique ? 'uq' : ''}:${c.isIndexed ? 'idx' : ''}:${c.defaultValue ?? ''}:${fk}`;
    })
    .sort()
    .join('|');
  return `${idType}||${cols}`;
}

function endpointParamsSignature(node: VcmNode<EndpointNodeData>): string {
  const paramsSig = (node.data.params ?? [])
    .map((p) => `${p.in}:${p.name}:${p.type}:${p.required ? '1' : '0'}`)
    .sort()
    .join('|');
  const pg = getActiveEndpointPagination(node.data);
  const pgSig = pg ? `${pg.style}:${pg.defaultLimit}:${pg.maxLimit}` : 'none';
  return `${paramsSig}||pg:${pgSig}`;
}

function pageNavSignature(node: VcmNode): string {
  if ((node.type !== 'page_context' && node.type !== 'page') || !node.data.navigation) {
    return 'none';
  }
  const nav = node.data.navigation;
  const items = nav.items
    .map((item) => `${item.label}:${item.kind}:${item.targetPageId ?? ''}:${item.targetUrl ?? ''}:${item.description ?? ''}`)
    .join(';');
  return `${nav.type}|${nav.description}|${items}`;
}

function stripUnsafeKeys(key: string, value: unknown): unknown {
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
    return undefined;
  }
  return value;
}

export function diffProjectHistoryEvents(
  prev: VcmProject | null,
  next: VcmProject,
  nowIso = new Date().toISOString(),
): ProjectHistoryEntry[] {
  const lang = next.prd.language;
  const events: ProjectHistoryEntry[] = [];
  const push = (category: HistoryCategory, type: string, summary: string) => {
    events.push({
      id: makeEventId(nowIso, events.length),
      ts: nowIso,
      category,
      type,
      summary: summary.replace(/\0/g, '').slice(0, 280),
    });
  };

  if (!prev) {
    const projectLabel = next.prd.projectName || (lang === 'id' ? 'Proyek Baru' : 'New Project');
    const dockerSuffix = !isStaticStack(next.prd) && next.prd.useDocker ? ', Docker' : '';
    push(
      'lifecycle',
      'project.created',
      lang === 'id'
        ? `Proyek "${projectLabel}" dibuat (${next.prd.techStackPreset || 'Default'}${dockerSuffix})`
        : `Project "${projectLabel}" initialized (${next.prd.techStackPreset || 'Default'}${dockerSuffix})`,
    );
    return events;
  }

  // Schema migration
  if (prev.version !== next.version) {
    push(
      'lifecycle',
      'project.schema_migrated',
      lang === 'id'
        ? `Skema project.json dimigrasi: v${prev.version} -> v${next.version}`
        : `project.json schema migrated: v${prev.version} -> v${next.version}`,
    );
  }

  // Tech stack change
  if (prev.prd.techStackPreset !== next.prd.techStackPreset) {
    push(
      'migration',
      'stack.changed',
      lang === 'id'
        ? `Tech Stack berubah: ${prev.prd.techStackPreset || '-'} -> ${next.prd.techStackPreset || '-'}`
        : `Tech Stack changed: ${prev.prd.techStackPreset || '-'} -> ${next.prd.techStackPreset || '-'}`,
    );
  }

  // Docker mode toggle
  const prevDocker = Boolean(prev.prd.useDocker);
  const nextDocker = Boolean(next.prd.useDocker);
  if (prevDocker !== nextDocker) {
    push(
      'structure',
      'stack.docker_changed',
      lang === 'id'
        ? nextDocker
          ? 'Docker diaktifkan (Dockerfile & docker-compose.yml)'
          : 'Docker dinonaktifkan (jalankan langsung di lokal)'
        : nextDocker
          ? 'Docker enabled (Dockerfile & docker-compose.yml)'
          : 'Docker disabled (run directly on local host)',
    );
  }

  // Stack migration lifecycle & progress
  const prevCompleted = new Set(prev.stackMigration?.completedStepIds ?? []);
  const nextCompleted = next.stackMigration?.completedStepIds ?? [];
  for (const stepId of nextCompleted) {
    if (!prevCompleted.has(stepId)) {
      push(
        'migration',
        'migration.step_completed',
        lang === 'id'
          ? `Langkah migrasi selesai: ${stepId}`
          : `Migration step completed: ${stepId}`,
      );
    }
  }
  if (prev.stackMigration && !next.stackMigration) {
    push(
      'migration',
      'migration.finished',
      lang === 'id'
        ? `Migrasi stack ditutup (${prev.stackMigration.fromStack} -> ${prev.stackMigration.toStack})`
        : `Stack migration closed (${prev.stackMigration.fromStack} -> ${prev.stackMigration.toStack})`,
    );
  }

  // Database migration ledger (applied revisions)
  const prevDbMigIds = new Set((prev.dbMigrations ?? []).map((m) => m.id));
  for (const rec of next.dbMigrations ?? []) {
    if (!prevDbMigIds.has(rec.id)) {
      push(
        'migration',
        'db_migration.applied',
        lang === 'id'
          ? `Migrasi DB ${rec.id} ditandai sudah dijalankan (${rec.summary || rec.name})`
          : `DB Migration ${rec.id} marked as applied (${rec.summary || rec.name})`,
      );
    }
  }

  // Design system rule changes (skip pure notes typing)
  const prevDs = normalizeUiDesignSystem(prev.prd.uiDesignSystem, prev.prd.visualTheme);
  const nextDs = normalizeUiDesignSystem(next.prd.uiDesignSystem, next.prd.visualTheme);
  if (
    prevDs.templateId !== nextDs.templateId ||
    prevDs.mode !== nextDs.mode ||
    prevDs.primaryColor !== nextDs.primaryColor
  ) {
    push(
      'design',
      'design.updated',
      lang === 'id'
        ? `Design System diperbarui: ${nextDs.templateId} · ${nextDs.mode} · ${nextDs.primaryColor}`
        : `Design System updated: ${nextDs.templateId} · ${nextDs.mode} · ${nextDs.primaryColor}`,
    );
  }

  // Roles added/deleted
  const prevRoleMap = new Map(prev.prd.roles.map((r) => [r.id, r]));
  const nextRoleMap = new Map(next.prd.roles.map((r) => [r.id, r]));
  for (const role of next.prd.roles) {
    if (!prevRoleMap.has(role.id)) {
      push(
        'access',
        'role.added',
        lang === 'id' ? `Role ditambah: ${role.name}` : `Role added: ${role.name}`,
      );
    }
  }
  for (const role of prev.prd.roles) {
    if (!nextRoleMap.has(role.id)) {
      push(
        'access',
        'role.deleted',
        lang === 'id' ? `Role dihapus: ${role.name}` : `Role deleted: ${role.name}`,
      );
    }
  }

  // Nodes added, deleted, access changed, route changed, DB columns changed
  const prevNodeMap = new Map(prev.nodes.map((n) => [n.id, n]));
  const nextNodeMap = new Map(next.nodes.map((n) => [n.id, n]));
  const prevPageRouteMap = resolvePageHierarchy(prev.nodes);
  const nextPageRouteMap = resolvePageHierarchy(next.nodes);
  const prevEpRouteMap = resolveEndpointHierarchy(prev.nodes);
  const nextEpRouteMap = resolveEndpointHierarchy(next.nodes);
  for (const node of next.nodes) {
    const prevNode = prevNodeMap.get(node.id);
    const typeLabel = NODE_TYPE_LABELS[node.type][lang];
    if (!prevNode) {
      push(
        'structure',
        'node.added',
        lang === 'id'
          ? `${typeLabel} ditambah: "${node.data.name}"`
          : `${typeLabel} added: "${node.data.name}"`,
      );
      continue;
    }

    if (prevNode.type === 'page' && node.type === 'page') {
      const prevUrl = prevPageRouteMap.get(node.id)?.fullUrl;
      const nextUrl = nextPageRouteMap.get(node.id)?.fullUrl;
      if (prevUrl && nextUrl && prevUrl !== nextUrl) {
        push(
          'structure',
          'page.route_changed',
          lang === 'id'
            ? `URL Halaman "${node.data.name}" berubah: ${prevUrl} -> ${nextUrl}`
            : `Page "${node.data.name}" URL changed: ${prevUrl} -> ${nextUrl}`,
        );
      }
      if (pageNavSignature(prevNode) !== pageNavSignature(node)) {
        const navType = node.data.navigation?.type ?? 'none';
        const itemCount = node.data.navigation?.items.length ?? 0;
        push(
          'structure',
          'page.navigation_updated',
          lang === 'id'
            ? `Navigasi Halaman "${node.data.name}" diperbarui (${navType}, ${itemCount} menu)`
            : `Page "${node.data.name}" navigation updated (${navType}, ${itemCount} items)`,
        );
      }
    }

    if (prevNode.type === 'page_context' && node.type === 'page_context') {
      const prevPrefix = resolvePageContextPrefix(prevNode.data);
      const nextPrefix = resolvePageContextPrefix(node.data);
      if (prevPrefix !== nextPrefix) {
        push(
          'structure',
          'page_context.prefix_changed',
          lang === 'id'
            ? `Awalan URL "${node.data.name}" diubah: /${prevPrefix} -> /${nextPrefix}`
            : `Page Context "${node.data.name}" prefix changed: /${prevPrefix} -> /${nextPrefix}`,
        );
      }
      if (pageNavSignature(prevNode) !== pageNavSignature(node)) {
        const navType = node.data.navigation?.type ?? 'none';
        const itemCount = node.data.navigation?.items.length ?? 0;
        push(
          'structure',
          'page_context.navigation_updated',
          lang === 'id'
            ? `Navigasi "${node.data.name}" diperbarui (${navType}, ${itemCount} menu)`
            : `Navigation for "${node.data.name}" updated (${navType}, ${itemCount} items)`,
        );
      }
      const prevDefault = prevNode.data.defaultAccess ?? { visibility: 'public', allRoles: true, roleIds: [] };
      const nextDefault = node.data.defaultAccess ?? { visibility: 'public', allRoles: true, roleIds: [] };
      if (accessSignature(prevDefault) !== accessSignature(nextDefault)) {
        push(
          'access',
          'page_context.access_changed',
          lang === 'id'
            ? `Akses default Konteks Halaman "${node.data.name}" diubah (${prevDefault.visibility} -> ${nextDefault.visibility})`
            : `Page Context "${node.data.name}" default access changed (${prevDefault.visibility} -> ${nextDefault.visibility})`,
        );
      }
    }

    if (prevNode.type === 'bounded_context' && node.type === 'bounded_context') {
      const prevPrefix = resolveBoundedContextPrefix(prevNode.data);
      const nextPrefix = resolveBoundedContextPrefix(node.data);
      if (prevPrefix !== nextPrefix) {
        push(
          'structure',
          'bounded_context.prefix_changed',
          lang === 'id'
            ? `Awalan API "${node.data.name}" diubah: /api/${prevPrefix} -> /api/${nextPrefix}`
            : `Bounded Context "${node.data.name}" API prefix changed: /api/${prevPrefix} -> /api/${nextPrefix}`,
        );
      }
      const prevDefault = prevNode.data.defaultAccess ?? { visibility: 'public', allRoles: true, roleIds: [] };
      const nextDefault = node.data.defaultAccess ?? { visibility: 'public', allRoles: true, roleIds: [] };
      if (accessSignature(prevDefault) !== accessSignature(nextDefault)) {
        push(
          'access',
          'bounded_context.access_changed',
          lang === 'id'
            ? `Akses default Bounded Context "${node.data.name}" diubah (${prevDefault.visibility} -> ${nextDefault.visibility})`
            : `Bounded Context "${node.data.name}" default access changed (${prevDefault.visibility} -> ${nextDefault.visibility})`,
        );
      }
    }

    if (prevNode.type === 'endpoint' && node.type === 'endpoint') {
      const prevPath = prevEpRouteMap.get(node.id)?.fullPath;
      const nextPath = nextEpRouteMap.get(node.id)?.fullPath;
      if (prevPath && nextPath && prevPath !== nextPath) {
        push(
          'structure',
          'endpoint.route_changed',
          lang === 'id'
            ? `Path API "${node.data.name}" berubah: ${prevPath} -> ${nextPath}`
            : `Endpoint "${node.data.name}" API path changed: ${prevPath} -> ${nextPath}`,
        );
      }
    }

    if (
      (prevNode.type === 'page' && node.type === 'page') ||
      (prevNode.type === 'endpoint' && node.type === 'endpoint')
    ) {
      if (accessSignature(prevNode.data.access) !== accessSignature(node.data.access)) {
        push(
          'access',
          'access.changed',
          lang === 'id'
            ? `Hak akses ${typeLabel} "${node.data.name}" diubah (${prevNode.data.access.visibility} -> ${node.data.access.visibility})`
            : `${typeLabel} "${node.data.name}" access changed (${prevNode.data.access.visibility} -> ${node.data.access.visibility})`,
        );
      }
    }

    if (prevNode.type === 'endpoint' && node.type === 'endpoint') {
      if (endpointParamsSignature(prevNode) !== endpointParamsSignature(node)) {
        const count = node.data.params?.length ?? 0;
        push(
          'structure',
          'endpoint.params_updated',
          lang === 'id'
            ? `Parameter endpoint "${node.data.name}" diperbarui (${count} param)`
            : `Endpoint "${node.data.name}" parameters updated (${count} params)`,
        );
      }
    }

    if (prevNode.type === 'database' && node.type === 'database') {
      if (columnsSignature(prevNode) !== columnsSignature(node)) {
        push(
          'structure',
          'database.columns_updated',
          lang === 'id'
            ? `Kolom tabel "${node.data.name}" diperbarui (${node.data.columns.length} kolom)`
            : `Table "${node.data.name}" columns updated (${node.data.columns.length} columns)`,
        );
      }
    }
  }

  for (const node of prev.nodes) {
    if (!nextNodeMap.has(node.id)) {
      const typeLabel = NODE_TYPE_LABELS[node.type][lang];
      push(
        'structure',
        'node.deleted',
        lang === 'id'
          ? `${typeLabel} dihapus: "${node.data.name}"`
          : `${typeLabel} deleted: "${node.data.name}"`,
      );
    }
  }

  // Edges added, deleted, slice status changed
  const prevEdgeMap = new Map(prev.edges.map((e) => [e.id, e]));
  const nextEdgeMap = new Map(next.edges.map((e) => [e.id, e]));
  const resolveNodeName = (id: string) =>
    nextNodeMap.get(id)?.data.name ?? prevNodeMap.get(id)?.data.name ?? id;

  for (const edge of next.edges) {
    const prevEdge = prevEdgeMap.get(edge.id);
    if (!prevEdge) {
      push(
        'structure',
        'edge.added',
        lang === 'id'
          ? `Koneksi ditambah: ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}`
          : `Connection added: ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}`,
      );
      continue;
    }

    if (
      (prevEdge.kind === 'page_to_endpoint' || prevEdge.kind === 'page_to_context') &&
      (edge.kind === 'page_to_endpoint' || edge.kind === 'page_to_context') &&
      prevEdge.status !== edge.status
    ) {
      const fromStatus = SLICE_STATUS_LABELS[prevEdge.status] ?? prevEdge.status;
      const toStatus = SLICE_STATUS_LABELS[edge.status] ?? edge.status;
      push(
        'structure',
        'slice.status_changed',
        lang === 'id'
          ? `Status slice ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}: ${fromStatus} -> ${toStatus}`
          : `Slice status ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}: ${fromStatus} -> ${toStatus}`,
      );
    }
  }

  for (const edge of prev.edges) {
    if (!nextEdgeMap.has(edge.id)) {
      push(
        'structure',
        'edge.deleted',
        lang === 'id'
          ? `Koneksi dihapus: ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}`
          : `Connection removed: ${resolveNodeName(edge.source)} -> ${resolveNodeName(edge.target)}`,
      );
    }
  }

  return events;
}

export function parseHistoryJsonl(raw: string): ProjectHistoryEntry[] {
  const entries: ProjectHistoryEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed, stripUnsafeKeys) as Record<string, unknown>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.id !== 'string' ||
        typeof parsed.ts !== 'string' ||
        typeof parsed.type !== 'string' ||
        typeof parsed.summary !== 'string' ||
        typeof parsed.category !== 'string' ||
        !VALID_CATEGORIES.has(parsed.category as HistoryCategory)
      ) {
        continue;
      }
      entries.push({
        id: parsed.id.slice(0, 120),
        ts: parsed.ts.slice(0, 64),
        category: parsed.category as HistoryCategory,
        type: parsed.type.slice(0, 64),
        summary: parsed.summary.replace(/\0/g, '').slice(0, 280),
      });
    } catch {
      // Skip malformed JSONL line safely
    }
  }
  return entries.slice(-MAX_HISTORY_ENTRIES);
}

export function serializeHistoryJsonl(entries: ProjectHistoryEntry[]): string {
  const bounded = entries.slice(-MAX_HISTORY_ENTRIES);
  if (bounded.length === 0) return '';
  return bounded.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
}

export function generateHistoryMarkdown(
  entries: ProjectHistoryEntry[],
  project: VcmProject,
): string {
  const lang = project.prd.language;
  const projectName =
    project.prd.projectName || (lang === 'id' ? 'Proyek Tanpa Nama' : 'Untitled Project');
  const recent = [...entries].slice(-MAX_HISTORY_MARKDOWN_ENTRIES).reverse();

  const headerLines =
    lang === 'id'
      ? [
          `# HISTORY: ${projectName}`,
          '',
          `> Ringkasan ${MAX_HISTORY_MARKDOWN_ENTRIES} perubahan arsitektur terbaru yang digenerate otomatis oleh Carbon dari \`.carbon/history.jsonl\`.`,
          '> Tidak berisi kredensial rahasia maupun perubahan posisi visual minor.',
          '',
        ]
      : [
          `# HISTORY: ${projectName}`,
          '',
          `> Summary of the latest ${MAX_HISTORY_MARKDOWN_ENTRIES} architectural changes auto-generated by Carbon from \`.carbon/history.jsonl\`.`,
          '> Contains no secrets or minor visual drag noise.',
          '',
        ];

  if (recent.length === 0) {
    headerLines.push(
      lang === 'id'
        ? '_Belum ada riwayat perubahan arsitektur._'
        : '_No architectural history recorded yet._',
      '',
    );
    return withCarbonManagedHeader(headerLines.join('\n'));
  }

  for (const item of recent) {
    const shortTs = item.ts.replace('T', ' ').slice(0, 19);
    headerLines.push(`- \`${shortTs}Z\` **[${item.category}]** ${item.summary}`);
  }
  headerLines.push('');
  return withCarbonManagedHeader(headerLines.join('\n'));
}
