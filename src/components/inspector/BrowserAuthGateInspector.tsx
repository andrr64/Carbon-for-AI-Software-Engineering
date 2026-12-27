import { useMemo } from 'react';
import { AlertTriangle, Copy, ShieldCheck } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  AUTH_SESSION_STRATEGY_LABELS,
  formatBrowserAuthGateSummary,
  normalizeBrowserSystemConfig,
} from '@/shared/browserSystem';
import { resolveEndpointHierarchy } from '@/shared/endpointRoutes';
import { resolvePageHierarchy } from '@/shared/pageRoutes';
import { generateBrowserAuthGatePrompt } from '@/shared/prompts';
import type { AuthSessionStrategy, EndpointNodeData, PageNodeData, VcmNode } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

const SESSION_STRATEGIES: AuthSessionStrategy[] = ['http_only_cookie', 'bearer_header'];

export function BrowserAuthGateInspector() {
  const { project, updateBrowserAuthGate, showToast } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateBrowserAuthGate: s.updateBrowserAuthGate,
      showToast: s.showToast,
    })),
  );

  const pageRouteMap = useMemo(
    () => (project ? resolvePageHierarchy(project.nodes) : null),
    [project?.nodes],
  );
  const endpointRouteMap = useMemo(
    () => (project ? resolveEndpointHierarchy(project.nodes) : null),
    [project?.nodes],
  );
  const promptText = useMemo(
    () => (project ? generateBrowserAuthGatePrompt(project) : ''),
    [project],
  );

  if (!project || !pageRouteMap || !endpointRouteMap) return null;

  const authGate = normalizeBrowserSystemConfig(project.browserSystem).authGate;
  const summary = formatBrowserAuthGateSummary(project);
  const pages = project.nodes.filter((n): n is VcmNode<PageNodeData> => n.type === 'page');
  const endpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> => n.type === 'endpoint',
  );
  const roles = project.prd.roles;

  const redirectMap = new Map(
    authGate.roleRedirects.map((rule) => [rule.roleId, rule.targetPageId]),
  );

  const setRoleRedirect = (roleId: string, targetPageId: string) => {
    const others = authGate.roleRedirects.filter((r) => r.roleId !== roleId);
    const next = targetPageId ? [...others, { roleId, targetPageId }] : others;
    updateBrowserAuthGate({ roleRedirects: next });
  };

  const handleCopyPrompt = async () => {
    await window.vcmApi.copyText(promptText);
    showToast('Prompt Auth Gate tersalin');
  };

  return (
    <InspectorLayout
      icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-amber-500/15 text-amber-700 dark:text-amber-300"
      typeLabel="Komponen Sistem Browser"
      title="Auth Gate & Redirect Role"
      scrollResetKey="browser-auth-gate"
      primaryActionLabel="Salin Prompt Auth Gate"
      onPrimaryAction={() => void handleCopyPrompt()}
      banner={
        summary.needsGateWarning && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Halaman Private terdeteksi</p>
              <p className="mt-0.5 opacity-90">
                Pilih halaman Gate (Login) di bawah agar user yang belum masuk diarahkan ke
                halaman login yang tepat.
              </p>
            </div>
          </div>
        )
      }
    >
      <InspectorCard>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Status Auth Gate</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Menjaga navigasi halaman Private dan mengarahkan user berdasarkan Role.
            </p>
          </div>
          <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={authGate.enabled}
              onChange={(e) => updateBrowserAuthGate({ enabled: e.target.checked })}
              className="h-3.5 w-3.5 accent-primary"
            />
            <span>Aktif</span>
          </label>
        </div>

        <div>
          <Label htmlFor="auth-gate-login-page" className="mb-1.5 text-xs">
            Halaman Gate (Login)
          </Label>
          <Select
            id="auth-gate-login-page"
            value={authGate.loginPageId ?? ''}
            onChange={(e) =>
              updateBrowserAuthGate({ loginPageId: e.target.value || null })
            }
            className="h-9 text-xs"
          >
            <option value="">-- Pilih halaman login --</option>
            {pages.map((pg) => (
              <option key={pg.id} value={pg.id}>
                {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor="auth-gate-default-target" className="mb-1.5 text-xs">
            Halaman Tujuan Default Setelah Login
          </Label>
          <Select
            id="auth-gate-default-target"
            value={authGate.defaultAfterLoginPageId ?? ''}
            onChange={(e) =>
              updateBrowserAuthGate({ defaultAfterLoginPageId: e.target.value || null })
            }
            className="h-9 text-xs"
          >
            <option value="">-- Gunakan halaman awal (/) --</option>
            {pages.map((pg) => (
              <option key={pg.id} value={pg.id}>
                {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
              </option>
            ))}
          </Select>
        </div>
      </InspectorCard>

      <InspectorCard>
        <div>
          <h3 className="text-xs font-semibold text-foreground">Auto Redirect per Role</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Atur tujuan halaman otomatis setelah login sesuai Role pengguna.
          </p>
        </div>

        {roles.length === 0 ? (
          <p className="rounded-lg bg-secondary/55 px-3 py-2 text-xs text-muted-foreground">
            Belum ada Role di proyek ini. Tambahkan daftar Role di tab <strong>PRD</strong> terlebih
            dahulu.
          </p>
        ) : (
          <div className="space-y-2.5">
            {roles.map((role) => (
              <div key={role.id} className="space-y-1">
                <Label htmlFor={`auth-redirect-${role.id}`} className="text-xs">
                  {role.name}
                </Label>
                <Select
                  id={`auth-redirect-${role.id}`}
                  value={redirectMap.get(role.id) ?? ''}
                  onChange={(e) => setRoleRedirect(role.id, e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="">Ikuti halaman default</option>
                  {pages.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        )}
      </InspectorCard>

      <InspectorCard>
        <div className="space-y-3">
          <div>
            <Label htmlFor="auth-gate-unauthorized-page" className="mb-1.5 text-xs">
              Saat Akses Ditolak (Salah Role / 403)
            </Label>
            <Select
              id="auth-gate-unauthorized-page"
              value={authGate.unauthorizedPageId ?? ''}
              onChange={(e) =>
                updateBrowserAuthGate({ unauthorizedPageId: e.target.value || null })
              }
              className="h-9 text-xs"
            >
              <option value="">Arahkan ke halaman utama role-nya</option>
              {pages.map((pg) => (
                <option key={pg.id} value={pg.id}>
                  {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={authGate.redirectAuthenticatedFromGate}
                onChange={(e) =>
                  updateBrowserAuthGate({
                    redirectAuthenticatedFromGate: e.target.checked,
                  })
                }
                className="mt-0.5 h-3.5 w-3.5 accent-primary"
              />
              <span>Otomatis redirect keluar dari halaman Gate jika sudah login</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={authGate.preserveReturnUrl}
                onChange={(e) =>
                  updateBrowserAuthGate({ preserveReturnUrl: e.target.checked })
                }
                className="mt-0.5 h-3.5 w-3.5 accent-primary"
              />
              <span>
                Kembali ke URL asal (<code className="font-mono">returnUrl</code>) setelah login
                jika diizinkan role
              </span>
            </label>
          </div>

          <div>
            <Label htmlFor="auth-gate-session-endpoint" className="mb-1.5 text-xs">
              Endpoint Cek Sesi (opsional)
            </Label>
            <Select
              id="auth-gate-session-endpoint"
              value={authGate.sessionEndpointId ?? ''}
              onChange={(e) =>
                updateBrowserAuthGate({ sessionEndpointId: e.target.value || null })
              }
              className="h-9 text-xs"
            >
              <option value="">Otomatis (mis. /api/auth/me)</option>
              {endpoints.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.data.name} ({endpointRouteMap.get(ep.id)?.fullPath ?? '/api'})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="auth-gate-strategy" className="mb-1.5 text-xs">
              Strategi Sesi
            </Label>
            <Select
              id="auth-gate-strategy"
              value={authGate.sessionStrategy}
              onChange={(e) =>
                updateBrowserAuthGate({
                  sessionStrategy: e.target.value as AuthSessionStrategy,
                })
              }
              className="h-9 text-xs"
            >
              {SESSION_STRATEGIES.map((st) => (
                <option key={st} value={st}>
                  {AUTH_SESSION_STRATEGY_LABELS[st].id}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {AUTH_SESSION_STRATEGY_LABELS[authGate.sessionStrategy].descId}
            </p>
          </div>

          <div>
            <Label htmlFor="auth-gate-notes" className="mb-1.5 text-xs">
              Catatan Tambahan (opsional)
            </Label>
            <Textarea
              id="auth-gate-notes"
              value={authGate.customNotes}
              onChange={(e) => updateBrowserAuthGate({ customNotes: e.target.value })}
              placeholder="Mis. Setelah logout selalu hapus cache sesi dan arahkan ke /login."
              className="min-h-[64px] text-xs"
            />
          </div>
        </div>
      </InspectorCard>

      <InspectorDisclosure title="Lihat Prompt Auth Gate" summary="Kontrak redirect & keamanan">
        <div className="space-y-2 pt-1">
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => void handleCopyPrompt()}
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            <span>Salin Prompt</span>
          </Button>
          <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/90">
            {promptText}
          </pre>
        </div>
      </InspectorDisclosure>
    </InspectorLayout>
  );
}
