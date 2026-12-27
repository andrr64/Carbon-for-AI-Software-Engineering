import type {
  EndpointNodeData,
  EndpointPaginationConfig,
  EndpointPaginationStyle,
  ProjectLanguage,
} from './types';

export const DEFAULT_PAGINATION_LIMIT = 20;
export const DEFAULT_PAGINATION_MAX_LIMIT = 100;
export const MIN_PAGINATION_LIMIT = 1;
export const MAX_PAGINATION_HARD_CAP = 500;

export function createDefaultEndpointPagination(
  style: EndpointPaginationStyle = 'offset',
): EndpointPaginationConfig {
  return {
    enabled: true,
    style,
    defaultLimit: DEFAULT_PAGINATION_LIMIT,
    maxLimit: DEFAULT_PAGINATION_MAX_LIMIT,
  };
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(max, Math.max(min, Math.floor(raw)));
  }
  return fallback;
}

export function sanitizeEndpointPagination(raw: unknown): EndpointPaginationConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.enabled !== true) {
    return undefined;
  }
  const style: EndpointPaginationStyle = obj.style === 'cursor' ? 'cursor' : 'offset';
  const maxLimit = clampInt(
    obj.maxLimit,
    DEFAULT_PAGINATION_MAX_LIMIT,
    MIN_PAGINATION_LIMIT,
    MAX_PAGINATION_HARD_CAP,
  );
  const defaultLimit = clampInt(
    obj.defaultLimit,
    Math.min(DEFAULT_PAGINATION_LIMIT, maxLimit),
    MIN_PAGINATION_LIMIT,
    maxLimit,
  );
  return {
    enabled: true,
    style,
    defaultLimit,
    maxLimit,
  };
}

export function getActiveEndpointPagination(
  endpoint: Pick<EndpointNodeData, 'crud' | 'pagination'>,
): EndpointPaginationConfig | null {
  if (!endpoint.crud.includes('read')) {
    return null;
  }
  return sanitizeEndpointPagination(endpoint.pagination) ?? null;
}

export function formatEndpointPaginationSummary(
  pagination: EndpointPaginationConfig,
  lang: ProjectLanguage,
): string {
  const safe = sanitizeEndpointPagination(pagination) ?? createDefaultEndpointPagination();
  if (safe.style === 'cursor') {
    return lang === 'id'
      ? `Pagination Cursor (?cursor, ?limit 1..${safe.maxLimit}, default ${safe.defaultLimit})`
      : `Strict Cursor Pagination (?cursor, ?limit 1..${safe.maxLimit}, default ${safe.defaultLimit})`;
  }
  return lang === 'id'
    ? `Pagination Halaman (?page >= 1, ?limit 1..${safe.maxLimit}, default ${safe.defaultLimit})`
    : `Strict Offset Pagination (?page >= 1, ?limit 1..${safe.maxLimit}, default ${safe.defaultLimit})`;
}

export function formatEndpointPaginationEnvelope(pagination: EndpointPaginationConfig): string {
  return pagination.style === 'cursor'
    ? '{ data: [...], meta: { limit, nextCursor, hasNext } }'
    : '{ data: [...], meta: { page, limit, total, totalPages, hasNext, hasPrev } }';
}

export function formatEndpointPaginationPromptBlock(
  pagination: EndpointPaginationConfig,
  indent = '  ',
): string[] {
  const safe = sanitizeEndpointPagination(pagination) ?? createDefaultEndpointPagination();
  if (safe.style === 'cursor') {
    return [
      `${indent}- Strict Pagination Contract (Cursor):`,
      `${indent}  - Query Zod \`.strict()\` Schema: \`cursor: z.string().trim().min(1).max(128).optional()\` (matching target PK format in \`SCHEMA.md\`), \`limit: z.coerce.number().int().min(1).max(${safe.maxLimit}).default(${safe.defaultLimit})\` (combine with any declared filter params; REJECT \`limit > ${safe.maxLimit}\`, \`limit < 1\`, malformed cursor, or unknown query keys with HTTP \`400\`).`,
      `${indent}  - Prisma Query: MUST include deterministic \`orderBy\` on the unique cursor field + \`take: limit + 1\` + \`...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})\` (FORBIDDEN: unbounded \`findMany()\` without \`take\`).`,
      `${indent}  - Response Envelope: \`{ data: [...], meta: { limit, nextCursor, hasNext } }\`.`,
      `${indent}  - Automated Tests: verify HTTP \`400\` for \`limit=${safe.maxLimit + 1}\`, \`limit=0\`, invalid cursor format, and extra unknown query param; verify \`nextCursor\` traversal without duplicate rows.`,
    ];
  }

  return [
    `${indent}- Strict Pagination Contract (Offset):`,
    `${indent}  - Query Zod \`.strict()\` Schema: \`page: z.coerce.number().int().min(1).default(1)\`, \`limit: z.coerce.number().int().min(1).max(${safe.maxLimit}).default(${safe.defaultLimit})\` (combine with any declared filter params; REJECT \`limit > ${safe.maxLimit}\`, \`limit < 1\`, \`page < 1\`, non-integers, or unknown query keys with HTTP \`400\`).`,
    `${indent}  - Prisma Query: MUST include deterministic \`orderBy\` with \`id\` tie-breaker + \`skip: (page - 1) * limit\`, \`take: limit\` inside \`prisma.$transaction([findMany, count])\` (FORBIDDEN: unbounded \`findMany()\` without \`take\`).`,
    `${indent}  - Response Envelope: \`{ data: [...], meta: { page, limit, total, totalPages, hasNext, hasPrev } }\`.`,
    `${indent}  - Automated Tests: verify HTTP \`400\` for \`limit=${safe.maxLimit + 1}\`, \`limit=0\`, \`page=0\`, non-integer, and extra unknown query param; verify accurate \`meta\` counts and deterministic page order.`,
  ];
}
