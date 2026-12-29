import { describe, expect, it } from 'vitest';
import {
  findUnsafeUrlParams,
  isSensitiveParamName,
  normalizeBrowserSystemConfig,
  pruneBrowserSystemReferences,
} from '../src/shared/browserSystem';
import { generateAgentInstructionsMarkdown } from '../src/shared/generators';
import { generateStackMigrationSteps } from '../src/shared/migrationPrompts';
import {
  generateBootstrapPrompt,
  generateBrowserAuthGatePrompt,
  generateBrowserNotifierPrompt,
  generateBuildEndpointPrompt,
  generateBuildPageContextPrompt,
  generateBuildPagePrompt,
  generateBuildServerContextPrompt,
  generateFeatureSlicePrompt,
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
    const sensitiveNames = [
      // Auth & credentials
      'username',
      'user_name',
      'password',
      'kata_sandi',
      'kode_otp',
      'mfa',
      'pin',
      'user_pin',
      // Personal / account registration PII
      'nik',
      'no_nik',
      'no_ktp',
      'no_kk',
      'email',
      'no_hp',
      'alamat',
      'address',
      'tanggal_lahir',
      'dob',
      'nama_lengkap',
      'paspor',
      'bpjs',
      // Tokens, secrets & financial
      'user_token',
      'jwt',
      'cookie',
      'private_key',
      'no_rekening',
      'cvc',
      'card_number',
      'gaji',
    ];
    for (const name of sensitiveNames) {
      expect(isSensitiveParamName(name), `expected ${name} to be sensitive`).toBe(true);
    }

    const safeReadNames = [
      'cari',
      'halaman',
      'nama',
      'page',
      'limit',
      'cursor',
      'sort',
      'order',
      'status',
      'kategori',
      'simple',
    ];
    for (const name of safeReadNames) {
      expect(isSensitiveParamName(name), `expected ${name} to be non-sensitive`).toBe(false);
    }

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

  it('enforces JSON body transport security across server, frontend, agents, and migration prompts without HTTP verb leakage', () => {
    const project = makeProject();
    // Add server context, page context, connected login endpoint (crud: read + unsafe query params)
    project.nodes.push(
      {
        id: 'bc_auth',
        type: 'bounded_context',
        position: { x: 640, y: 40 },
        data: { kind: 'bounded_context', name: 'Auth', description: 'Autentikasi', color: '#4f46e5' },
      },
      {
        id: 'pc_auth',
        type: 'page_context',
        position: { x: 20, y: 40 },
        data: { kind: 'page_context', name: 'Auth Pages', description: 'Halaman masuk', color: '#0ea5e9' },
      },
      {
        id: 'ep_unsafe_login',
        type: 'endpoint',
        position: { x: 680, y: 500 },
        data: {
          kind: 'endpoint',
          name: 'Unsafe Login Read',
          boundedContextId: 'bc_auth',
          crud: ['read'],
          access: { visibility: 'public', allRoles: false, roleIds: [] },
          description: 'Cek login',
          validationRules: '',
          expectedResult: 'Sesi dibuat',
          params: [
            { id: 'u1', name: 'username', in: 'query', type: 'string', required: true, example: '' },
            { id: 'u2', name: 'password', in: 'query', type: 'string', required: true, example: '' },
          ],
        },
      },
      {
        id: 'p_connected_login',
        type: 'page',
        position: { x: 40, y: 450 },
        data: {
          kind: 'page',
          name: 'Connected Login',
          slugCode: 'connected-login',
          pageContextId: 'pc_auth',
          description: 'Form masuk',
          access: { visibility: 'public', allRoles: false, roleIds: [] },
          images: [],
        },
      },
    );
    project.edges.push({
      id: 'slice_login',
      source: 'p_connected_login',
      target: 'ep_unsafe_login',
      kind: 'page_to_endpoint',
      status: 'todo',
    });

    const promptsToCheck = [
      generateBuildEndpointPrompt(project, 'ep_unsafe_login'),
      generateBuildServerContextPrompt(project, 'bc_auth'),
      generateFeatureSlicePrompt(project, 'slice_login'),
      generateBuildPagePrompt(project, 'p_connected_login'),
      generateBuildPagePrompt(project, 'p_login'), // standalone page WITHOUT backend edges
      generateBuildPageContextPrompt(project, 'pc_auth'),
      generateBrowserNotifierPrompt(project),
      generateBrowserAuthGatePrompt(project),
      generateBootstrapPrompt(project),
    ];

    for (const p of promptsToCheck) {
      expect(p).toContain('<MANDATORY_PAYLOAD_TRANSPORT_SECURITY');
      expect(p).toContain('application/json');
      expect(p).toContain('username');
      expect(p).toContain('password');
      expect(p).toContain('email');
      expect(p).toContain('nik');
      expect(p).toContain('alamat');
      expect(p).toContain('no_rekening');
      expect(p).toContain('/api/login?username=...&password=...');
      expect(p).toContain('e.preventDefault()');
      expect(p).toContain('JSON.stringify');
      expect(p).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    }

    // AGENTS.md rule check
    const agentsMd = generateAgentInstructionsMarkdown(project, 'AGENTS.md');
    expect(agentsMd).toContain('Mandatory Payload Transport Security (CWE-598)');
    expect(agentsMd).toContain('username');
    expect(agentsMd).toContain('alamat');
    expect(agentsMd).toContain('no_rekening');
    expect(agentsMd).toContain('/api/login?username=...&password=...');
    expect(agentsMd).toContain('e.preventDefault()');
    expect(agentsMd).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);

    // Stack migration prompts (scaffold & convert_page)
    const migrationSteps = generateStackMigrationSteps(project, 'React + Vite');
    const scaffoldStep = migrationSteps.find((s) => s.id === 'scaffold')!;
    const pageStep = migrationSteps.find((s) => s.id === 'page:p_login')!;
    for (const step of [scaffoldStep, pageStep]) {
      expect(step.prompt).toContain('<MANDATORY_PAYLOAD_TRANSPORT_SECURITY');
      expect(step.prompt).toContain('/api/login?username=...&password=...');
      expect(step.prompt).toContain('e.preventDefault()');
      expect(step.prompt).not.toMatch(/\b(GET|POST|PUT|DELETE)\b/);
    }

    // Unsafe read-CRUD login endpoint emits explicit TRANSPORT SECURITY OVERRIDE warning
    for (const p of [
      generateBuildEndpointPrompt(project, 'ep_unsafe_login'),
      generateBuildServerContextPrompt(project, 'bc_auth'),
      generateFeatureSlicePrompt(project, 'slice_login'),
      generateBuildPagePrompt(project, 'p_connected_login'),
      generateBuildPageContextPrompt(project, 'pc_auth'),
    ]) {
      expect(p).toContain('TRANSPORT SECURITY OVERRIDE');
      expect(p).toContain('?username, ?password');
    }
  });
});
