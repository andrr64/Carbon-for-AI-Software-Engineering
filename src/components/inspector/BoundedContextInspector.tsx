import { useEffect, useMemo, useState } from 'react';
import { Box, Copy, FileCode2, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { areAccessControlsEqual } from '@/shared/accessCascade';
import {
  normalizeApiPrefix,
  resolveBoundedContextPrefix,
  resolveEndpointHierarchy,
} from '@/shared/endpointRoutes';
import { generateBuildServerContextPrompt } from '@/shared/prompts';
import type { BoundedContextNodeData, EndpointNodeData, VcmNode } from '@/shared/types';
import { createDefaultAccess } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout, type InspectorTab } from './InspectorLayout';

interface BoundedContextInspectorProps {
  node: VcmNode<BoundedContextNodeData>;
}

type BoundedContextInspectorTabId = 'general' | 'ai';

const PRESET_COLORS = ['#4f46e5', '#7c3aed', '#0369a1', '#047857', '#b45309', '#be185d'];

export function BoundedContextInspector({ node }: BoundedContextInspectorProps) {
  const {
    project,
    updateBoundedContextData,
    applyBoundedContextAccessToChildren,
    addEndpointToContext,
    setSelection,
    setNodesSyncStatus,
    deleteNode,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateBoundedContextData: s.updateBoundedContextData,
      applyBoundedContextAccessToChildren: s.applyBoundedContextAccessToChildren,
      addEndpointToContext: s.addEndpointToContext,
      setSelection: s.setSelection,
      setNodesSyncStatus: s.setNodesSyncStatus,
      deleteNode: s.deleteNode,
      showToast: s.showToast,
    })),
  );
  const [activeTab, setActiveTab] = useState<BoundedContextInspectorTabId>('general');
  const [showCustomPrefix, setShowCustomPrefix] = useState(false);

  useEffect(() => {
    setActiveTab('general');
    setShowCustomPrefix(false);
  }, [node.id]);

  const endpointRouteMap = useMemo(
    () => (project ? resolveEndpointHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );
  const buildServerPromptText = useMemo(
    () => (project && activeTab === 'ai' ? generateBuildServerContextPrompt(project, node.id) : ''),
    [project, activeTab, node.id],
  );

  if (!project) return null;

  const childEndpoints = project.nodes.filter(
    (n): n is VcmNode<EndpointNodeData> =>
      n.type === 'endpoint' && n.data.boundedContextId === node.id,
  );
  const apiPrefix = resolveBoundedContextPrefix(node.data);
  const autoPrefix = normalizeApiPrefix(node.data.name) || 'api-group';
  const hasCustomPrefix = Boolean(node.data.routePrefix?.trim());

  const defaultAccess = node.data.defaultAccess ?? createDefaultAccess();
  const hasDivergentChildren = childEndpoints.some(
    (ep) => !areAccessControlsEqual(ep.data.access, defaultAccess),
  );

  const handleCopyServerPrompt = async () => {
    const text = buildServerPromptText || generateBuildServerContextPrompt(project, node.id);
    await window.vcmApi.copyText(text);
    showToast('Prompt Build Grup Server tersalin');
  };

  const tabs: InspectorTab[] = [
    {
      id: 'general',
      label: 'Umum & Proses',
      icon: <Box className="h-3.5 w-3.5" aria-hidden="true" />,
      count: childEndpoints.length,
    },
    {
      id: 'ai',
      label: 'Buat dengan AI',
      icon: <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <InspectorLayout
      icon={<Box className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
      typeLabel="Konteks Server"
      title={node.data.name.trim() || 'Tanpa nama'}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as BoundedContextInspectorTabId)}
      syncStatus={node.data.syncStatus ?? 'pending'}
      onSyncStatusChange={(status) => {
        setNodesSyncStatus([node.id], status);
        if (status === 'synced' && childEndpoints.length > 0) {
          showToast(`Grup dan ${childEndpoints.length} proses ditandai OK`);
        }
      }}
      scrollResetKey={node.id}
      primaryActionLabel="Salin Prompt AI Grup"
      onPrimaryAction={() => void handleCopyServerPrompt()}
      deleteLabel="Hapus grup ini"
      deleteConfirmTitle={`Hapus Grup Server "${node.data.name.trim() || 'Tanpa nama'}"?`}
      deleteConfirmDescription={
        childEndpoints.length > 0
          ? `${childEndpoints.length} proses di dalam grup ini tidak ikut terhapus, melainkan dilepas menjadi proses berdiri sendiri.`
          : 'Grup server ini beserta garis penghubungnya akan dihapus dari kanvas.'
      }
      onDelete={() => void deleteNode(node.id)}
    >
      {activeTab === 'general' && (
        <>
          <InspectorCard>
            <div>
              <Label htmlFor="ctx-name" className="mb-1.5">Nama Grup</Label>
              <Input
                id="ctx-name"
                value={node.data.name}
                onChange={(e) => updateBoundedContextData(node.id, { name: e.target.value })}
                placeholder="Mis. Transaksi, Stok Barang"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/65 px-3 py-2">
                <div className="min-w-0 flex items-center gap-1.5 text-xs">
                  <span className="shrink-0 text-muted-foreground">Awalan API:</span>
                  <code className="truncate font-mono text-xs font-semibold text-foreground">
                    /api/{apiPrefix}
                  </code>
                </div>
                <button
                  type="button"
                  aria-expanded={showCustomPrefix}
                  onClick={() => setShowCustomPrefix((v) => !v)}
                  className="shrink-0 cursor-pointer rounded-sm text-xs font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300"
                >
                  {showCustomPrefix ? 'Tutup' : 'Ubah'}
                </button>
              </div>

              {showCustomPrefix && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="ctx-prefix-input" className="text-xs">
                      Awalan API kustom
                    </Label>
                    {hasCustomPrefix && (
                      <button
                        type="button"
                        onClick={() => updateBoundedContextData(node.id, { routePrefix: '' })}
                        className="cursor-pointer rounded-sm text-xs font-medium text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-indigo-300"
                      >
                        Ikuti nama
                      </button>
                    )}
                  </div>
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-background/60 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                    <span
                      aria-hidden="true"
                      className="shrink-0 select-none border-r border-border bg-secondary/60 px-2.5 py-2 font-mono text-xs text-muted-foreground"
                    >
                      /api/
                    </span>
                    <input
                      id="ctx-prefix-input"
                      type="text"
                      value={node.data.routePrefix ?? ''}
                      onChange={(e) =>
                        updateBoundedContextData(node.id, { routePrefix: e.target.value })
                      }
                      onBlur={(e) => {
                        const normalized = normalizeApiPrefix(e.target.value);
                        if (normalized !== (node.data.routePrefix ?? '')) {
                          updateBoundedContextData(node.id, { routePrefix: normalized });
                        }
                      }}
                      placeholder={autoPrefix}
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="ctx-desc" className="mb-1.5">Untuk apa grup ini?</Label>
              <Textarea
                id="ctx-desc"
                rows={3}
                value={node.data.description}
                onChange={(e) => updateBoundedContextData(node.id, { description: e.target.value })}
                placeholder="Catatan singkat tugas grup proses ini..."
              />
            </div>

            <div className="space-y-2 pt-1">
              <Label>Warna Grup</Label>
              <div className="flex items-center gap-2.5">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-pressed={node.data.color === color}
                    onClick={() => updateBoundedContextData(node.id, { color })}
                    className={cn(
                      'h-7 w-7 cursor-pointer rounded-full border-2 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                      node.data.color === color ? 'scale-110 border-foreground' : 'border-transparent',
                    )}
                    style={{ backgroundColor: color }}
                    aria-label={`Pilih warna ${color}`}
                  />
                ))}
              </div>
            </div>
          </InspectorCard>

          <InspectorCard>
            <AccessControlEditor
              label="Aturan akses bawaan"
              value={defaultAccess}
              roles={project.prd.roles}
              onChange={(nextAccess) =>
                updateBoundedContextData(node.id, { defaultAccess: nextAccess })
              }
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Default Public. Mengubah aturan ini otomatis mengubah akses semua proses di dalam grup
              (tetap bisa diubah manual per proses).
            </p>
            {hasDivergentChildren && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => {
                  applyBoundedContextAccessToChildren(node.id);
                  showToast('Akses semua proses di grup ini sudah disamakan');
                }}
              >
                Samakan ulang ke {childEndpoints.length} proses
              </Button>
            )}
          </InspectorCard>

          <InspectorCard>
            <div className="flex items-center justify-between gap-2">
              <Label>Daftar Proses ({childEndpoints.length})</Label>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => addEndpointToContext(node.id)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah</span>
              </Button>
            </div>

            {childEndpoints.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                Belum ada proses. Klik Tambah atau tarik proses ke kotak ini.
              </p>
            ) : (
              <div className="space-y-1.5">
                {childEndpoints.map((ep) => {
                  const epPath = endpointRouteMap.get(ep.id)?.fullPath ?? `/api/${apiPrefix}`;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => setSelection(ep.id, null)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3 py-2.5 text-left transition-colors hover:border-ring hover:bg-secondary/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-foreground">
                          {ep.data.name}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">
                          {epPath}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs uppercase text-muted-foreground">
                        {ep.data.crud.join(', ') || '-'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </InspectorCard>
        </>
      )}

      {activeTab === 'ai' && (
        <InspectorCard>
          <div>
            <Label>Buat Semua Proses Grup Ini</Label>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Bangun modul server <code className="font-mono text-foreground">/api/{apiPrefix}</code>,
              validasi input, autentikasi, pemeriksaan keamanan OWASP, dan seluruh{' '}
              {childEndpoints.length} proses di grup ini secara berurutan.
            </p>
          </div>

          <Button onClick={() => void handleCopyServerPrompt()} className="w-full">
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Salin Perintah Buat Grup Server</span>
          </Button>

          <InspectorDisclosure title="Lihat isi perintah">
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
              {buildServerPromptText}
            </pre>
          </InspectorDisclosure>
        </InspectorCard>
      )}
    </InspectorLayout>
  );
}
