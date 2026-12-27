import { describe, expect, it } from 'vitest';
import {
  findUnsafeUrlParams,
  isSensitiveParamName,
  normalizeBrowserSystemConfig,
  pruneBrowserSystemReferences,
} from '../src/shared/browserSystem';
import {
  generateBootstrapPrompt,
  generateBrowserAuthGatePrompt,
  generateBrowserNotifierPrompt,
  generateBuildEndpointPrompt,
} from '../src/shared/prompts';
import { NEXTJS_PRISMA_PRESET } from '../src/shared/stackMode';
import type { EndpointParam, VcmProject } from '../src/shared/types';
import { formatEndpointParamsSummary } from '../src/shared/validation';

function makeProject(): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-28T00:00:00Z',
    updatedAt: '2026-12-28T00:00:00Z',
    prd: {
      projectName: 'Perumahan App',
      description: 'Aplikasi manajemen perumahan',
      language: 'id',
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      useDocker: false,
      visualTheme: {
        primaryColor: '#2563eb',
        style: 'Modern Minimalist',
        mode: 'light',
        notes: '',
      },
      roles: [
        { id: 'role_owner', name: 'Owner', description: 'Pemilik' },
        { id: 'role_staff', name: 'Karyawan', description: 'Staf' },
      ],
    },
    browserSystem: normalizeBrowserSystemConfig({
      notifier: {
        enabled: true,
        position: 'top-right',
        loadingStyle: 'progress_bar',
        showSuccessToast: true,
        showErrorToast: true,
        showProgressBarForMutations: true,
        preventDoubleSubmit: true,
        autoDismissMs: 4000,
        customDesignNotes: '',
      },
      authGate: {
        enabled: true,
        loginPageId: 'p_login',
        defaultAfterLoginPageId: 'p_owner',
        unauthorizedPageId: 'p_login',
        sessionEndpointId: 'ep_me',
        sessionStrategy: 'http_only_cookie',
        redirectAuthenticatedFromGate: true,
        preserveReturnUrl: true,
        roleRedirects: [
          { roleId: 'role_owner', targetPageId: 'p_owner' },
          { roleId: 'role_staff', targetPageId: 'p_staff' },
        ],
        customNotes: 'Hapus cache sesi saat logout.',
      },
    }),
    nodes: [
      {
        id: 'p_login',
        type: 'page',
        position: { x: 40, y: 100 },
        data: {
          kind: 'page',
          name: 'Login',
          slugCode: 'login',
          description: 'Form login',
          access: { visibility: 'public', allRoles: false, roleIds: [] },
          images: [],
        },
      },
      {
        id: 'p_owner',
        type: 'page',
        position: { x: 320, y: 100 },
        data: {
          kind: 'page',
          name: 'Dashboard Owner',
          slugCode: 'dashboard-owner',
          description: 'Ringkasan owner',
          access: { visibility: 'private', allRoles: false, roleIds: ['role_owner'] },
          images: [],
        },
      },
      {
        id: 'p_staff',
        type: 'page',
        position: { x: 320, y: 300 },
        data: {
          kind: 'page',
          name: 'Unit Rumah',
          slugCode: 'unit-rumah',
          description: 'Daftar unit',
          access: { visibility: 'private', allRoles: false, roleIds: ['role_staff'] },
          images: [],
        },
      },
      {
        id: 'ep_login',
        type: 'endpoint',
        position: { x: 680, y: 100 },
        data: {
          kind: 'endpoint',
          name: 'Login',
          boundedContextId: null,
          crud: ['create'],
          access: { visibility: 'public', allRoles: false, roleIds: [] },
          description: 'Verifikasi {nik} dan {password}',
          validationRules: '',
          expectedResult: 'Sesi dibuat',
          params: [
            { id: 'pr_nik', name: 'nik', in: 'body', type: 'string', required: true, example: '3201' },
            {
              id: 'pr_pw',
              name: 'password',
              in: 'body',
              type: 'string',
              required: true,
              example: '',
            },
          ],
        },
      },
      {
        id: 'ep_me',
        type: 'endpoint',
        position: { x: 680, y: 300 },
        data: {
          kind: 'endpoint',
          name: 'Me',
          boundedContextId: null,
          crud: ['read'],
          access: { visibility: 'private', allRoles: true, roleIds: [] },
          description: 'Cek sesi aktif',
          validationRules: '',
          expectedResult: 'Data user aktif',
        },
      },
    ],
    edges: [],
  };
}

describe('browserSystem & payload transport security', () => {
  it('detects sensitive fields in URL query/path and write-only query params', () => {
    expect(isSensitiveParamName('nik')).toBe(true);
    expect(isSensitiveParamName('password')).toBe(true);
    expect(isSensitiveParamName('user_token')).toBe(true);
    expect(isSensitiveParamName('cari')).toBe(false);
    expect(isSensitiveParamName('halaman')).toBe(false);

    const params: EndpointParam[] = [
      { id: '1', name: 'nik', in: 'query', type: 'string', required: true, example: '' },
      { id: '2', name: 'password', in: 'body', type: 'string', required: true, example: '' },
      { id: '3', name: 'cari', in: 'query', type: 'string', required: false, example: 'kopi' },
      { id: '4', name: 'nama', in: 'query', type: 'string', required: true, example: 'andi' },
    ];

    // Read endpoint flags sensitive nik in query, allows cari and nama
    expect(findUnsafeUrlParams(params, ['read']).map((p) => p.name)).toEqual(['nik']);
    // Write-only endpoint flags all non-body query params (nik, cari, nama)
    expect(findUnsafeUrlParams(params, ['create']).map((p) => p.name)).toEqual([
      'nik',
      'cari',
      'nama',
    ]);
  });

  it('normalizes and prunes deleted references cleanly', () => {
    const normalized = normalizeBrowserSystemConfig({
      notifier: { autoDismissMs: 100 },
      authGate: {
        loginPageId: 'p_login',
        defaultAfterLoginPageId: 'p_deleted',
        sessionEndpointId: 'ep_deleted',
        roleRedirects: [
          { roleId: 'role_owner', targetPageId: 'p_owner' },
          { roleId: 'role_owner', targetPageId: 'p_staff' },
          { roleId: 'role_gone', targetPageId: 'p_owner' },
        ],
      },
    });
    expect(normalized.notifier.autoDismissMs).toBe(1000);
    expect(normalized.authGate.roleRedirects).toHaveLength(2);

    const pruned = pruneBrowserSystemReferences(
      normalized,
      new Set(['p_login', 'p_owner']),
      new Set(['role_owner']),
      new Set(['ep_me']),
    );
    expect(pruned.authGate.loginPageId).toBe('p_login');
    expect(pruned.authGate.defaultAfterLoginPageId).toBeNull();
    expect(pruned.authGate.sessionEndpointId).toBeNull();
    expect(pruned.authGate.roleRedirects).toEqual([
      { roleId: 'role_owner', targetPageId: 'p_owner' },
    ]);
  });

  it('formats body JSON params cleanly and includes transport security in endpoint & bootstrap prompts', () => {
    const project = makeProject();
    const summary = formatEndpointParamsSummary(
      (project.nodes[3] as Extract<VcmProject['nodes'][number], { type: 'endpoint' }>).data.params,
      'id',
    );
    expect(summary).toContain('`{nik}` (body JSON, string, wajib');
    expect(summary).toContain('`{password}` (body JSON, string, wajib)');

    const epPrompt = generateBuildEndpointPrompt(project, 'ep_login');
    expect(epPrompt).toContain('<MANDATORY_PAYLOAD_TRANSPORT_SECURITY');
    expect(epPrompt).toContain('`{nik}` (body JSON');

    const bootstrapPrompt = generateBootstrapPrompt(project);
    expect(bootstrapPrompt).toContain('<MANDATORY_PAYLOAD_TRANSPORT_SECURITY');
    expect(bootstrapPrompt).toContain('<BROWSER_SYSTEM_CONTRACT');
  });

  it('generates contract-locked notifier prompt ending with {desain} placeholder or custom design', () => {
    const project = makeProject();
    const defaultPrompt = generateBrowserNotifierPrompt(project);
    expect(defaultPrompt).toContain('<MANDATORY_NOTIFIER_CONTRACT>');
    expect(defaultPrompt).toContain('Progress Bar');
    expect(defaultPrompt.trimEnd().endsWith('Isi dengan desain kamu: {desain}')).toBe(true);

    project.browserSystem!.notifier.customDesignNotes = 'Minimal flat dark toast with thin bar';
    const customPrompt = generateBrowserNotifierPrompt(project);
    expect(
      customPrompt
        .trimEnd()
        .endsWith('Isi dengan desain kamu: Minimal flat dark toast with thin bar'),
    ).toBe(true);
  });

  it('generates Auth Gate prompt with login gate URL, role redirects, and open-redirect protection', () => {
    const project = makeProject();
    const prompt = generateBrowserAuthGatePrompt(project);
    expect(prompt).toContain('<MANDATORY_AUTH_GATE_CONTRACT>');
    expect(prompt).toContain('`/login`');
    expect(prompt).toContain('Role "Owner" -> `/dashboard-owner`');
    expect(prompt).toContain('Role "Karyawan" -> `/unit-rumah`');
    expect(prompt).toContain('`/api/me`');
    expect(prompt).toContain('single-slash internal path');
    expect(prompt).toContain('<MANDATORY_PAYLOAD_TRANSPORT_SECURITY');
  });
});
