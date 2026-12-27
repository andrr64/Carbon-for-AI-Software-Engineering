import { useEffect, useMemo, useState } from 'react';
import { Copy, FileCode2, FolderKanban, PanelLeft, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { areAccessControlsEqual } from '@/shared/accessCascade';
import {
  normalizeRoutePrefix,
  resolvePageContextPrefix,
  resolvePageHierarchy,
} from '@/shared/pageRoutes';
import { generateBuildPageContextPrompt } from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type {
  PageContextNavigation,
  PageContextNodeData,
  PageNodeData,
  VcmNode,
} from '@/shared/types';
import { createDefaultAccess } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout, type InspectorTab } from './InspectorLayout';
import { NavigationEditor } from './NavigationEditor';

interface PageContextInspectorProps {
  node: VcmNode<PageContextNodeData>;
}

type PageContextInspectorTabId = 'general' | 'nav' | 'ai';

const PRESET_COLORS = ['#0369a1', '#0f766e', '#4f46e5', '#7c3aed', '#b45309', '#be185d'];

function getDefaultNavigation(nav?: PageContextNavigation): PageContextNavigation {
  return nav ?? { type: 'none', description: '', items: [] };
}

export function PageContextInspector({ node }: PageContextInspectorProps) {
  const {
    project,
    updatePageContextData,
    applyPageContextAccessToChildren,
    addPageToContext,
    updatePageData,
    setSelection,
    setNodesSyncStatus,
    deleteNode,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updatePageContextData: s.updatePageContextData,
      applyPageContextAccessToChildren: s.applyPageContextAccessToChildren,
      addPageToContext: s.addPageToContext,
      updatePageData: s.updatePageData,
      setSelection: s.setSelection,
      setNodesSyncStatus: s.setNodesSyncStatus,
      deleteNode: s.deleteNode,
      showToast: s.showToast,
    })),
  );

  const [activeTab, setActiveTab] = useState<PageContextInspectorTabId>('general');
  const [existingPageToAdd, setExistingPageToAdd] = useState('');

  useEffect(() => {
    setActiveTab('general');
    setExistingPageToAdd('');
  }, [node.id]);

  const pageRouteMap = useMemo(
    () => (project ? resolvePageHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );
  const buildContextPromptText = useMemo(
    () => (project && activeTab === 'ai' ? generateBuildPageContextPrompt(project, node.id) : ''),
    [project, activeTab, node.id],
  );

  if (!project) return null;

  const isStatic = isStaticStack(project.prd);
  const allPages = project.nodes.filter(
    (n): n is VcmNode<PageNodeData> => n.type === 'page',
  );
  const childPages = allPages.filter((n) => n.data.pageContextId === node.id);
  const otherPages = allPages.filter((n) => n.data.pageContextId !== node.id);
  const autoPrefix = normalizeRoutePrefix(node.data.name) || 'area';
  const resolvedPrefix = resolvePageContextPrefix(node.data);
  const hasCustomPrefix = Boolean(node.data.routePrefix?.trim());

  const defaultAccess = node.data.defaultAccess ?? createDefaultAccess();
  const hasDivergentChildren =
    !isStatic &&
    childPages.some((pg) => !areAccessControlsEqual(pg.data.access, defaultAccess));

  const nav = getDefaultNavigation(node.data.navigation);

  const handleCopyContextPrompt = async () => {
    const text = buildContextPromptText || generateBuildPageContextPrompt(project, node.id);
    await window.vcmApi.copyText(text);
    showToast('Prompt Build Grup Halaman tersalin');
  };

  const tabs: InspectorTab[] = [
    {
      id: 'general',
      label: 'Umum & Halaman',
      icon: <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />,
      count: childPages.length,
    },
    {
      id: 'nav',
      label: 'Menu & Navigasi',
      icon: <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />,
      count: nav.type !== 'none' ? nav.items.length : undefined,
    },
    {
      id: 'ai',
      label: 'Buat dengan AI',
      icon: <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <InspectorLayout
      icon={<FolderKanban className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
      typeLabel="Konteks Halaman"
      title={node.data.name.trim() || 'Tanpa nama'}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as PageContextInspectorTabId)}
      syncStatus={node.data.syncStatus ?? 'pending'}
      onSyncStatusChange={(status) => {
        setNodesSyncStatus([node.id], status);
        if (status === 'synced' && childPages.length > 0) {
          showToast(`Grup dan ${childPages.length} halaman ditandai OK`);
        }
      }}
      scrollResetKey={node.id}
      primaryActionLabel="Salin Prompt AI Grup"
      onPrimaryAction={() => void handleCopyContextPrompt()}
      deleteLabel="Hapus grup ini"
      deleteConfirmTitle={`Hapus Grup Halaman "${node.data.name.trim() || 'Tanpa nama'}"?`}
      deleteConfirmDescription={
        childPages.length > 0
          ? `${childPages.length} halaman di dalam grup ini tidak ikut terhapus, melainkan dilepas menjadi halaman berdiri sendiri.`
          : 'Grup halaman ini beserta garis penghubungnya akan dihapus dari kanvas.'
      }
      onDelete={() => void deleteNode(node.id)}
    >
      {activeTab === 'general' && (
        <>
          <InspectorCard>
            <div>
              <Label htmlFor="page-ctx-name" className="mb-1.5">
                Nama Grup
              </Label>
              <Input
                id="page-ctx-name"
                value={node.data.name}
                onChange={(e) => updatePageContextData(node.id, { name: e.target.value })}
                placeholder="Mis. Owner, Admin, Karyawan"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="page-ctx-prefix">Awalan Alamat Web</Label>
                {hasCustomPrefix && (
                  <button
                    type="button"
                    onClick={() => updatePageContextData(node.id, { routePrefix: '' })}
                    className="cursor-pointer rounded-sm text-xs font-medium text-sky-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-300"
                  >
                    Ikuti nama
                  </button>
                )}
              </div>
              <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-background/60 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                <span
                  aria-hidden="true"
                  className="select-none border-r border-border bg-secondary/60 px-2.5 py-2 font-mono text-xs text-muted-foreground"
                >
                  /
                </span>
                <input
                  id="page-ctx-prefix"
                  type="text"
                  value={node.data.routePrefix ?? ''}
                  onChange={(e) =>
                    updatePageContextData(node.id, { routePrefix: e.target.value })
                  }
                  onBlur={(e) => {
                    const normalized = normalizeRoutePrefix(e.target.value);
                    if (normalized !== (node.data.routePrefix ?? '')) {
                      updatePageContextData(node.id, { routePrefix: normalized });
                    }
                  }}
                  placeholder={autoPrefix}
                  className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Semua halaman di grup ini otomatis beralamat{' '}
                <code className="font-mono text-foreground">/{resolvedPrefix}/nama-halaman</code>.
              </p>
            </div>

            <div>
              <Label htmlFor="page-ctx-desc" className="mb-1.5">
                Penjelasan singkat
              </Label>
              <Textarea
                id="page-ctx-desc"
                rows={2}
                value={node.data.description}
                onChange={(e) => updatePageContextData(node.id, { description: e.target.value })}
                placeholder="Mis. Halaman khusus untuk staf kasir dan gudang"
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
                    onClick={() => updatePageContextData(node.id, { color })}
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

          {!isStatic && (
            <InspectorCard>
              <AccessControlEditor
                label="Aturan akses bawaan"
                value={defaultAccess}
                roles={project.prd.roles}
                onChange={(nextAccess) =>
                  updatePageContextData(node.id, { defaultAccess: nextAccess })
                }
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Default Public. Mengubah aturan ini otomatis mengubah akses semua halaman di dalam
                grup (tetap bisa diubah manual per halaman).
              </p>
              {hasDivergentChildren && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    applyPageContextAccessToChildren(node.id);
                    showToast('Akses semua halaman di grup ini sudah disamakan');
                  }}
                >
                  Samakan ulang ke {childPages.length} halaman
                </Button>
              )}
            </InspectorCard>
          )}

          <InspectorCard>
            <div className="flex items-center justify-between gap-2">
              <Label>Daftar Halaman ({childPages.length})</Label>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => addPageToContext(node.id)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah</span>
              </Button>
            </div>

            {otherPages.length > 0 && (
              <Select
                aria-label="Masukkan halaman yang sudah ada ke grup ini"
                value={existingPageToAdd}
                onChange={(e) => {
                  const pageId = e.target.value;
                  if (!pageId) return;
                  void updatePageData(pageId, { pageContextId: node.id });
                  setExistingPageToAdd('');
                  showToast('Halaman dimasukkan ke grup ini');
                }}
              >
                <option value="">Masukkan halaman yang sudah ada...</option>
                {otherPages.map((pg) => (
                  <option key={pg.id} value={pg.id}>
                    {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                  </option>
                ))}
              </Select>
            )}

            {childPages.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                Belum ada halaman. Klik Tambah atau tarik kartu halaman ke kotak ini.
              </p>
            ) : (
              <div className="space-y-1.5">
                {childPages.map((pg) => {
                  const fullUrl = pageRouteMap.get(pg.id)?.fullUrl ?? '/';
                  return (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => setSelection(pg.id, null)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-secondary/35 px-3 py-2.5 text-left transition-colors hover:border-ring hover:bg-secondary/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
                        {pg.data.name}
                      </span>
                      <span className="shrink-0 truncate font-mono text-xs text-sky-700 dark:text-sky-300">
                        {fullUrl}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </InspectorCard>
        </>
      )}

      {activeTab === 'nav' && (
        <NavigationEditor
          scope="context"
          ownerId={node.id}
          contextId={node.id}
          value={nav}
          allPages={allPages}
          childPages={childPages}
          pageRouteMap={pageRouteMap}
          onChange={(next) => updatePageContextData(node.id, { navigation: next })}
          onNotify={showToast}
        />
      )}

      {activeTab === 'ai' && (
        <InspectorCard>
          <div>
            <Label>Buat Semua Halaman Grup Ini</Label>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Bangun layout <code className="font-mono text-foreground">/{resolvedPrefix}</code>,
              menu bersama, aturan akses, dan seluruh {childPages.length} halaman di grup ini dalam
              satu perintah berurutan.
            </p>
          </div>

          <Button onClick={() => void handleCopyContextPrompt()} className="w-full">
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>
              {isStatic
                ? 'Salin Perintah Buat Grup Halaman (Static)'
                : 'Salin Perintah Buat Grup Halaman'}
            </span>
          </Button>

          <InspectorDisclosure title="Lihat isi perintah">
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
              {buildContextPromptText}
            </pre>
          </InspectorDisclosure>
        </InspectorCard>
      )}
    </InspectorLayout>
  );
}
