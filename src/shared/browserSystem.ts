import { resolveEndpointHierarchy } from './endpointRoutes';
import { resolvePageHierarchy } from './pageRoutes';
import type {
  AuthRoleRedirectRule,
  AuthSessionStrategy,
  BrowserAuthGateConfig,
  BrowserNotifierConfig,
  BrowserSystemConfig,
  CrudOperation,
  EndpointParam,
  NotifierLoadingStyle,
  NotifierPosition,
  ProjectLanguage,
  VcmProject,
} from './types';

export const NOTIFIER_LOADING_STYLE_LABELS: Record<
  NotifierLoadingStyle,
  { id: string; en: string; descId: string }
> = {
  progress_bar: {
    id: 'Progress Bar',
    en: 'Progress Bar',
    descId: 'Menampilkan bilah progres saat request berjalan.',
  },
  top_bar: {
    id: 'Top Progress Bar + Spinner',
    en: 'Top Progress Bar + Spinner',
    descId: 'Garis progres tipis di atas layar ditambah spinner tombol.',
  },
  spinner: {
    id: 'Spinner',
    en: 'Spinner',
    descId: 'Ikon putar di tombol atau area aksi selama menunggu respons.',
  },
  skeleton_and_bar: {
    id: 'Skeleton + Progress Bar',
    en: 'Skeleton + Progress Bar',
    descId: 'Placeholder skeleton untuk load data ditambah bar progres untuk simpan.',
  },
};

export const NOTIFIER_POSITION_LABELS: Record<NotifierPosition, { id: string; en: string }> = {
  'top-right': { id: 'Kanan Atas', en: 'Top Right' },
  'top-center': { id: 'Tengah Atas', en: 'Top Center' },
  'bottom-right': { id: 'Kanan Bawah', en: 'Bottom Right' },
  'bottom-center': { id: 'Tengah Bawah', en: 'Bottom Center' },
};

export const AUTH_SESSION_STRATEGY_LABELS: Record<
  AuthSessionStrategy,
  { id: string; en: string; descId: string }
> = {
  http_only_cookie: {
    id: 'HttpOnly Cookie (Disarankan)',
    en: 'HttpOnly Cookie (Recommended)',
    descId: 'Lebih aman dari XSS karena token tidak bisa dibaca JavaScript di browser.',
  },
  bearer_header: {
    id: 'Bearer Token Header',
    en: 'Bearer Token Header',
    descId: 'Token dikirim lewat header Authorization. Jangan simpan token rahasia permanen di localStorage.',
  },
};

const VALID_LOADING_STYLES = new Set<NotifierLoadingStyle>([
  'spinner',
  'progress_bar',
  'top_bar',
  'skeleton_and_bar',
]);

const VALID_POSITIONS = new Set<NotifierPosition>([
  'top-right',
  'top-center',
  'bottom-right',
  'bottom-center',
]);

const VALID_SESSION_STRATEGIES = new Set<AuthSessionStrategy>([
  'http_only_cookie',
  'bearer_header',
]);

const SENSITIVE_PARAM_PATTERNS: RegExp[] = [
  // Auth & credentials
  /password/i,
  /^pass$/i,
  /passwd/i,
  /pwd/i,
  /kata[_-]?sandi/i,
  /sandi/i,
  /passphrase/i,
  /passcode/i,
  /user[_-]?name/i,
  /login[_-]?id/i,
  /verification[_-]?code/i,
  /kode[_-]?verifikasi/i,
  /reset[_-]?code/i,
  /recovery[_-]?code/i,
  /security[_-]?answer/i,
  /jawaban[_-]?keamanan/i,
  /credential/i,
  // Tokens, sessions & secrets
  /token/i,
  /secret/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /client[_-]?secret/i,
  /signature/i,
  /cookie/i,
  /session/i,
  /bearer/i,
  /auth/i,
  /hash/i,
  // Personal identity & account registration (PII)
  /email/i,
  /surel/i,
  /phone|telp|telepon|mobile|whatsapp/i,
  /nomor?[_-]?hp/i,
  /kartu[_-]?keluarga/i,
  /paspor|passport/i,
  /nama[_-]?lengkap|full[_-]?name/i,
  /alamat|address|domisili/i,
  /tanggal[_-]?lahir|tgl[_-]?lahir|birth[_-]?date|birthdate|tempat[_-]?lahir/i,
  /ibu[_-]?kandung|mother[_-]?maiden/i,
  // Financial & confidential data
  /credit|card[_-]?number|no[_-]?kartu/i,
  /card/i,
  /rekening|bank[_-]?account|iban|routing[_-]?number/i,
  /gaji|salary|income|penghasilan/i,
  // Boundary-aware short acronyms & national ID codes
  /(?:^|[_-])(?:nik|ktp|kk|npwp|otp|pin|totp|mfa|2fa|cvv|cvc|dob|ssn|jwt|wa|hp|bpjs|sim|nip|nim|nisn)(?:$|[_-])/i,
];

export function createDefaultBrowserNotifierConfig(): BrowserNotifierConfig {
  return {
    enabled: true,
    position: 'top-right',
    loadingStyle: 'progress_bar',
    showSuccessToast: true,
    showErrorToast: true,
    showProgressBarForMutations: true,
    preventDoubleSubmit: true,
    autoDismissMs: 3500,
    customDesignNotes: '',
  };
}

export function createDefaultBrowserAuthGateConfig(): BrowserAuthGateConfig {
  return {
    enabled: true,
    loginPageId: null,
    unauthorizedPageId: null,
    defaultAfterLoginPageId: null,
    roleRedirects: [],
    redirectAuthenticatedFromGate: true,
    preserveReturnUrl: true,
    sessionEndpointId: null,
    sessionStrategy: 'http_only_cookie',
    customNotes: '',
  };
}

export function normalizeBrowserSystemConfig(
  raw?: Partial<{
    notifier?: Partial<BrowserNotifierConfig>;
    authGate?: Partial<BrowserAuthGateConfig>;
  }>,
): BrowserSystemConfig {
  const defaultNotifier = createDefaultBrowserNotifierConfig();
  const rawN = raw?.notifier;
  const autoDismissRaw =
    typeof rawN?.autoDismissMs === 'number' && Number.isFinite(rawN.autoDismissMs)
      ? Math.round(rawN.autoDismissMs)
      : defaultNotifier.autoDismissMs;

  const notifier: BrowserNotifierConfig = {
    enabled: typeof rawN?.enabled === 'boolean' ? rawN.enabled : defaultNotifier.enabled,
    position:
      rawN?.position && VALID_POSITIONS.has(rawN.position)
        ? rawN.position
        : defaultNotifier.position,
    loadingStyle:
      rawN?.loadingStyle && VALID_LOADING_STYLES.has(rawN.loadingStyle)
        ? rawN.loadingStyle
        : defaultNotifier.loadingStyle,
    showSuccessToast:
      typeof rawN?.showSuccessToast === 'boolean'
        ? rawN.showSuccessToast
        : defaultNotifier.showSuccessToast,
    showErrorToast:
      typeof rawN?.showErrorToast === 'boolean'
        ? rawN.showErrorToast
        : defaultNotifier.showErrorToast,
    showProgressBarForMutations:
      typeof rawN?.showProgressBarForMutations === 'boolean'
        ? rawN.showProgressBarForMutations
        : defaultNotifier.showProgressBarForMutations,
    preventDoubleSubmit:
      typeof rawN?.preventDoubleSubmit === 'boolean'
        ? rawN.preventDoubleSubmit
        : defaultNotifier.preventDoubleSubmit,
    autoDismissMs: Math.min(15000, Math.max(1000, autoDismissRaw)),
    customDesignNotes:
      typeof rawN?.customDesignNotes === 'string'
        ? rawN.customDesignNotes.replace(/\0/g, '').slice(0, 4000)
        : '',
  };

  const defaultAuth = createDefaultBrowserAuthGateConfig();
  const rawA = raw?.authGate;
  const seenRoleIds = new Set<string>();
  const roleRedirects: AuthRoleRedirectRule[] = [];
  if (Array.isArray(rawA?.roleRedirects)) {
    for (const rule of rawA.roleRedirects) {
      if (!rule || typeof rule.roleId !== 'string' || typeof rule.targetPageId !== 'string') {
        continue;
      }
      const roleId = rule.roleId.trim();
      const targetPageId = rule.targetPageId.trim();
      if (!roleId || !targetPageId || seenRoleIds.has(roleId)) continue;
      seenRoleIds.add(roleId);
      roleRedirects.push({ roleId, targetPageId });
    }
  }

  const normalizeNullableId = (value: unknown): string | null =>
    typeof value === 'string' && value.trim() ? value.trim() : null;

  const authGate: BrowserAuthGateConfig = {
    enabled: typeof rawA?.enabled === 'boolean' ? rawA.enabled : defaultAuth.enabled,
    loginPageId: normalizeNullableId(rawA?.loginPageId),
    unauthorizedPageId: normalizeNullableId(rawA?.unauthorizedPageId),
    defaultAfterLoginPageId: normalizeNullableId(rawA?.defaultAfterLoginPageId),
    roleRedirects,
    redirectAuthenticatedFromGate:
      typeof rawA?.redirectAuthenticatedFromGate === 'boolean'
        ? rawA.redirectAuthenticatedFromGate
        : defaultAuth.redirectAuthenticatedFromGate,
    preserveReturnUrl:
      typeof rawA?.preserveReturnUrl === 'boolean'
        ? rawA.preserveReturnUrl
        : defaultAuth.preserveReturnUrl,
    sessionEndpointId: normalizeNullableId(rawA?.sessionEndpointId),
    sessionStrategy:
      rawA?.sessionStrategy && VALID_SESSION_STRATEGIES.has(rawA.sessionStrategy)
        ? rawA.sessionStrategy
        : defaultAuth.sessionStrategy,
    customNotes:
      typeof rawA?.customNotes === 'string'
        ? rawA.customNotes.replace(/\0/g, '').slice(0, 4000)
        : '',
  };

  return { notifier, authGate };
}

export function pruneBrowserSystemReferences(
  config: BrowserSystemConfig,
  validPageIds: Set<string>,
  validRoleIds: Set<string>,
  validEndpointIds: Set<string>,
): BrowserSystemConfig {
  const { notifier, authGate } = config;
  const loginPageId =
    authGate.loginPageId && validPageIds.has(authGate.loginPageId) ? authGate.loginPageId : null;
  const unauthorizedPageId =
    authGate.unauthorizedPageId && validPageIds.has(authGate.unauthorizedPageId)
      ? authGate.unauthorizedPageId
      : null;
  const defaultAfterLoginPageId =
    authGate.defaultAfterLoginPageId && validPageIds.has(authGate.defaultAfterLoginPageId)
      ? authGate.defaultAfterLoginPageId
      : null;
  const sessionEndpointId =
    authGate.sessionEndpointId && validEndpointIds.has(authGate.sessionEndpointId)
      ? authGate.sessionEndpointId
      : null;
  const roleRedirects = authGate.roleRedirects.filter(
    (r) => validRoleIds.has(r.roleId) && validPageIds.has(r.targetPageId),
  );

  const unchanged =
    loginPageId === authGate.loginPageId &&
    unauthorizedPageId === authGate.unauthorizedPageId &&
    defaultAfterLoginPageId === authGate.defaultAfterLoginPageId &&
    sessionEndpointId === authGate.sessionEndpointId &&
    roleRedirects.length === authGate.roleRedirects.length;

  if (unchanged) return config;

  return {
    notifier,
    authGate: {
      ...authGate,
      loginPageId,
      unauthorizedPageId,
      defaultAfterLoginPageId,
      sessionEndpointId,
      roleRedirects,
    },
  };
}

export function isSensitiveParamName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return SENSITIVE_PARAM_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function findUnsafeUrlParams(
  params: EndpointParam[] | undefined,
  crud: CrudOperation[],
): EndpointParam[] {
  if (!params || params.length === 0) return [];
  const isWriteOnly = crud.length > 0 && !crud.includes('read');
  return params.filter((param) => {
    if (param.in === 'body') return false;
    if (isSensitiveParamName(param.name)) return true;
    if (param.in === 'query' && isWriteOnly) return true;
    return false;
  });
}

export function formatBrowserNotifierSummary(
  config: BrowserNotifierConfig,
  lang: ProjectLanguage,
): string {
  if (!config.enabled) {
    return lang === 'id' ? 'Nonaktif' : 'Disabled';
  }
  const styleLabel = NOTIFIER_LOADING_STYLE_LABELS[config.loadingStyle][lang];
  const toastParts: string[] = [];
  if (config.showSuccessToast) toastParts.push(lang === 'id' ? 'Sukses' : 'Success');
  if (config.showErrorToast) toastParts.push(lang === 'id' ? 'Gagal' : 'Error');
  return toastParts.length > 0 ? `${styleLabel} · ${toastParts.join('/')}` : styleLabel;
}

export function formatBrowserAuthGateSummary(project: VcmProject): {
  configured: boolean;
  label: string;
  needsGateWarning: boolean;
} {
  const system = normalizeBrowserSystemConfig(project.browserSystem);
  const auth = system.authGate;
  const hasPrivateNodes = project.nodes.some(
    (n) =>
      (n.type === 'page' && n.data.access.visibility === 'private') ||
      (n.type === 'endpoint' && n.data.access.visibility === 'private'),
  );

  if (!auth.enabled) {
    return {
      configured: false,
      label: project.prd.language === 'id' ? 'Nonaktif' : 'Disabled',
      needsGateWarning: hasPrivateNodes,
    };
  }

  const pageRouteMap = resolvePageHierarchy(project.nodes);
  const loginUrl = auth.loginPageId ? pageRouteMap.get(auth.loginPageId)?.fullUrl : undefined;
  const redirectCount = auth.roleRedirects.length;

  if (!loginUrl) {
    return {
      configured: false,
      label: project.prd.language === 'id' ? 'Belum atur Gate' : 'Gate not set',
      needsGateWarning: hasPrivateNodes,
    };
  }

  const suffix =
    redirectCount > 0
      ? project.prd.language === 'id'
        ? ` · ${redirectCount} role`
        : ` · ${redirectCount} role${redirectCount > 1 ? 's' : ''}`
      : '';
  return {
    configured: true,
    label: `Gate: ${loginUrl}${suffix}`,
    needsGateWarning: false,
  };
}

export function resolveAuthGateReadableDetails(project: VcmProject): {
  loginPageName: string | null;
  loginPageUrl: string | null;
  defaultTargetName: string | null;
  defaultTargetUrl: string | null;
  unauthorizedName: string | null;
  unauthorizedUrl: string | null;
  sessionEndpointName: string | null;
  sessionEndpointPath: string | null;
  roleRedirects: Array<{ roleId: string; roleName: string; pageName: string; pageUrl: string }>;
} {
  const auth = normalizeBrowserSystemConfig(project.browserSystem).authGate;
  const pageRouteMap = resolvePageHierarchy(project.nodes);
  const epRouteMap = resolveEndpointHierarchy(project.nodes);
  const pageById = new Map(
    project.nodes.filter((n) => n.type === 'page').map((n) => [n.id, n]),
  );
  const epById = new Map(
    project.nodes.filter((n) => n.type === 'endpoint').map((n) => [n.id, n]),
  );
  const roleById = new Map(project.prd.roles.map((r) => [r.id, r]));

  const loginPage = auth.loginPageId ? pageById.get(auth.loginPageId) : undefined;
  const defaultPage = auth.defaultAfterLoginPageId
    ? pageById.get(auth.defaultAfterLoginPageId)
    : undefined;
  const unauthorizedPage = auth.unauthorizedPageId
    ? pageById.get(auth.unauthorizedPageId)
    : undefined;
  const sessionEp = auth.sessionEndpointId ? epById.get(auth.sessionEndpointId) : undefined;

  const roleRedirects = auth.roleRedirects
    .map((rule) => {
      const role = roleById.get(rule.roleId);
      const page = pageById.get(rule.targetPageId);
      if (!role || !page) return null;
      return {
        roleId: rule.roleId,
        roleName: role.name,
        pageName: page.data.name,
        pageUrl: pageRouteMap.get(page.id)?.fullUrl ?? '/',
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return {
    loginPageName: loginPage?.data.name ?? null,
    loginPageUrl: loginPage ? (pageRouteMap.get(loginPage.id)?.fullUrl ?? '/') : null,
    defaultTargetName: defaultPage?.data.name ?? null,
    defaultTargetUrl: defaultPage ? (pageRouteMap.get(defaultPage.id)?.fullUrl ?? '/') : null,
    unauthorizedName: unauthorizedPage?.data.name ?? null,
    unauthorizedUrl: unauthorizedPage
      ? (pageRouteMap.get(unauthorizedPage.id)?.fullUrl ?? '/')
      : null,
    sessionEndpointName: sessionEp?.data.name ?? null,
    sessionEndpointPath: sessionEp ? (epRouteMap.get(sessionEp.id)?.fullPath ?? '/api') : null,
    roleRedirects,
  };
}
