import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  FileCode2,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Monitor,
  Upload,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  areAccessControlsEqual,
  cloneAccessControl,
  collectPageDescendantIds,
} from '@/shared/accessCascade';
import { PAGE_CTX_NAV_TYPE_LABELS } from '@/shared/pageNavigation';
import {
  buildPageContextMap,
  findDuplicatePageUrls,
  normalizePageRoutePath,
  resolvePageContextPrefix,
  resolvePageHierarchy,
  wouldCreatePageCycle,
} from '@/shared/pageRoutes';
import {
  getPageSections,
  getRawPageSections,
  hasLegacySectionHeadings,
  parseLegacySectionsText,
  resolvePageContentMode,
} from '@/shared/pageSections';
import { generateBuildPagePrompt, generateDesignPrompt } from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type {
  PageContextNavigation,
  PageContextNodeData,
  PageNodeData,
  PageSection,
  VcmNode,
} from '@/shared/types';
import { createDefaultAccess, slugify } from '@/shared/validation';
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
import { PageSectionEditor } from './PageSectionEditor';

async function blobToPngBase64(blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface PageInspectorProps {
  node: VcmNode<PageNodeData>;
}

type PageInspectorTabId = 'structure' | 'design' | 'ai';

export function PageInspector({ node }: PageInspectorProps) {
  const {
    folderPath,
    project,
    updatePageData,
    deleteNode,
    requestDelete,
    setNodesSyncStatus,
    addPageImage,
    reorderPageImage,
    removePageImage,
    addPageSection,
    updatePageSection,
    reorderPageSection,
    removePageSection,
    setPageSectionGrid,
    removePageSectionGrid,
    addPageSectionGridItem,
    updatePageSectionGridItem,
    reorderPageSectionGridItem,
    removePageSectionGridItem,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      folderPath: s.folderPath,
      project: s.project,
      updatePageData: s.updatePageData,
      deleteNode: s.deleteNode,
      requestDelete: s.requestDelete,
      setNodesSyncStatus: s.setNodesSyncStatus,
      addPageImage: s.addPageImage,
      reorderPageImage: s.reorderPageImage,
      removePageImage: s.removePageImage,
      addPageSection: s.addPageSection,
      updatePageSection: s.updatePageSection,
      reorderPageSection: s.reorderPageSection,
      removePageSection: s.removePageSection,
      setPageSectionGrid: s.setPageSectionGrid,
      removePageSectionGrid: s.removePageSectionGrid,
      addPageSectionGridItem: s.addPageSectionGridItem,
      updatePageSectionGridItem: s.updatePageSectionGridItem,
      reorderPageSectionGridItem: s.reorderPageSectionGridItem,
      removePageSectionGridItem: s.removePageSectionGridItem,
      showToast: s.showToast,
    })),
  );

  const [promptMode, setPromptMode] = useState<'png' | 'html'>('png');
  const [activeTab, setActiveTab] = useState<PageInspectorTabId>('structure');
  const [showCustomRoute, setShowCustomRoute] = useState(false);
  const [showGeneralNotes, setShowGeneralNotes] = useState(() =>
    Boolean(node.data.description.trim()),
  );
  const [showPageNav, setShowPageNav] = useState(() =>
    Boolean(node.data.navigation && node.data.navigation.type !== 'none'),
  );
  const [lightboxFilename, setLightboxFilename] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadingPreviews, setLoadingPreviews] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const contentMode = resolvePageContentMode(node.data);
  const rawSections = getRawPageSections(node.data);
  const sections = getPageSections(node.data);
  const sortedImages = useMemo(
    () => [...node.data.images].sort((a, b) => a.order - b.order),
    [node.data.images],
  );
  const imageKey = useMemo(
    () => sortedImages.map((img) => `${img.id}:${img.order}:${img.filename}`).join('|'),
    [sortedImages],
  );

  const pageRouteMap = useMemo(
    () => (project ? resolvePageHierarchy(project.nodes) : null),
    [project?.nodes],
  );
  const pageContextMap = useMemo(
    () => (project ? buildPageContextMap(project.nodes) : null),
    [project?.nodes],
  );
  const duplicateUrls = useMemo(
    () => (project ? findDuplicatePageUrls(project.nodes) : null),
    [project?.nodes],
  );
  const buildPagePromptText = useMemo(
    () => (project && activeTab === 'ai' ? generateBuildPagePrompt(project, node.id) : ''),
    [project, activeTab, node.id],
  );
  const designPromptText = useMemo(
    () =>
      project && activeTab === 'design' ? generateDesignPrompt(project, node.id, promptMode) : '',
    [project, activeTab, node.id, promptMode],
  );

  useEffect(() => {
    setActiveTab('structure');
    setShowCustomRoute(false);
    setShowGeneralNotes(Boolean(node.data.description.trim()));
    setShowPageNav(Boolean(node.data.navigation && node.data.navigation.type !== 'none'));
  }, [node.id]);

  useEffect(() => {
    let active = true;
    const loadPreviews = async () => {
      if (!folderPath || !window.vcmApi || sortedImages.length === 0) {
        if (active) {
          setPreviews({});
          setLoadingPreviews(false);
        }
        return;
      }
      if (active) setLoadingPreviews(true);
      try {
        const next: Record<string, string> = {};
        for (const img of sortedImages) {
          const dataUrl = await window.vcmApi.readDesignImageDataUrl(folderPath, img.filename);
          if (dataUrl) next[img.filename] = dataUrl;
        }
        if (active) setPreviews(next);
      } finally {
        if (active) setLoadingPreviews(false);
      }
    };
    void loadPreviews();
    return () => {
      active = false;
    };
  }, [folderPath, node.id, imageKey]);

  useEffect(() => {
    const handleWindowPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const pngBase64 = await blobToPngBase64(blob);
            await addPageImage(node.id, pngBase64);
            setActiveTab('design');
            showToast('Gambar desain ditempel & disimpan');
          }
        }
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [node.id, addPageImage, showToast]);

  useEffect(() => {
    if (!lightboxFilename) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLightboxFilename(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [lightboxFilename]);

  if (!project || !pageRouteMap || !pageContextMap || !duplicateUrls) return null;

  const isStatic = isStaticStack(project.prd);
  const pageContexts = project.nodes.filter(
    (n): n is VcmNode<PageContextNodeData> => n.type === 'page_context',
  );
  const candidateParentPages = project.nodes.filter(
    (n): n is VcmNode<PageNodeData> =>
      n.type === 'page' && !wouldCreatePageCycle(project.nodes, node.id, n.id),
  );
  const pageRoute = pageRouteMap?.get(node.id);
  const activePageCtx = node.data.pageContextId
    ? pageContextMap?.get(node.data.pageContextId)
    : undefined;
  const activePrefix = activePageCtx ? resolvePageContextPrefix(activePageCtx.data) : '';
  const fullUrl = pageRoute?.fullUrl ?? '/';
  const routePrefixDisplay = pageRoute?.parentPrefixPath
    ? `${pageRoute.parentPrefixPath}/`
    : activePrefix
      ? `/${activePrefix}/`
      : '/';
  const autoSegment = slugify(node.data.name);
  const hasCustomRoute = Boolean(node.data.routePath?.trim());
  const conflictingNames = (duplicateUrls?.get(fullUrl) ?? [])
    .filter((id) => id !== node.id)
    .map((id) => project.nodes.find((n) => n.id === id)?.data.name ?? id);
  const allPages = project.nodes.filter(
    (n): n is VcmNode<PageNodeData> => n.type === 'page',
  );
  const pageNav: PageContextNavigation = node.data.navigation ?? {
    type: 'none',
    description: '',
    items: [],
  };
  const pageNavSummary =
    pageNav.type === 'none'
      ? 'Tidak ada'
      : `${PAGE_CTX_NAV_TYPE_LABELS[pageNav.type].id} · ${pageNav.items.length} menu`;
  const activeCtxNavType = activePageCtx?.data.navigation?.type ?? 'none';
  const inheritedShellNotice =
    activePageCtx && activeCtxNavType !== 'none'
      ? `Grup ${activePageCtx.data.name} sudah memakai ${PAGE_CTX_NAV_TYPE_LABELS[activeCtxNavType].id}. Biarkan Tanpa Menu jika tidak perlu navigasi tambahan khusus halaman ini.`
      : undefined;
  const descendantPageCount = collectPageDescendantIds(project.nodes, [node.id]).size;
  const parentPage = node.data.parentPageId
    ? allPages.find((pg) => pg.id === node.data.parentPageId)
    : undefined;
  const accessSource = parentPage
    ? {
        label: parentPage.data.name,
        access: parentPage.data.access,
      }
    : activePageCtx
      ? {
          label: `grup ${activePageCtx.data.name}`,
          access: activePageCtx.data.defaultAccess ?? createDefaultAccess(),
        }
      : null;
  const isManualAccessOverride =
    accessSource !== null && !areAccessControlsEqual(node.data.access, accessSource.access);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const pngBase64 = await blobToPngBase64(file);
      await addPageImage(node.id, pngBase64);
    }
    showToast('Gambar desain ditambahkan');
  };

  const handleCopyBuildPagePrompt = async () => {
    const text = buildPagePromptText || generateBuildPagePrompt(project, node.id);
    await window.vcmApi.copyText(text);
    showToast('Prompt Build Halaman tersalin');
  };

  const handleCopyDesignPrompt = async () => {
    const text = designPromptText || generateDesignPrompt(project, node.id, promptMode);
    await window.vcmApi.copyText(text);
    showToast(
      promptMode === 'png'
        ? 'Prompt Desain (PNG) tersalin'
        : 'Prompt Desain (HTML) tersalin',
    );
  };

  const handleConvertLegacySections = () => {
    const parsed = parseLegacySectionsText(node.data.description);
    if (parsed.sections.length === 0) return;
    const baseStamp = Date.now().toString(36);
    const converted: PageSection[] = parsed.sections.map((sec, idx) => ({
      id: `sec_${baseStamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      title: sec.title,
      content: sec.content,
    }));
    void updatePageData(node.id, {
      contentMode: 'sections',
      description: parsed.summary,
      sections: converted,
    });
    setShowGeneralNotes(Boolean(parsed.summary.trim()));
    showToast(`${converted.length} section berhasil dibuat dari teks`);
  };

  const tabs: InspectorTab[] = [
    {
      id: 'structure',
      label: 'Isi Halaman',
      icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
      count: contentMode === 'sections' && sections.length > 0 ? sections.length : undefined,
    },
    {
      id: 'design',
      label: isStatic ? 'Tampilan' : 'Tampilan & Akses',
      icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />,
      count: sortedImages.length,
    },
    {
      id: 'ai',
      label: 'Buat dengan AI',
      icon: <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const isRouteEditorOpen = showCustomRoute || conflictingNames.length > 0;

  return (
    <>
      <InspectorLayout
        icon={<Monitor className="h-4 w-4" aria-hidden="true" />}
        iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
        typeLabel="Halaman"
        title={node.data.name.trim() || 'Halaman Tanpa Nama'}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as PageInspectorTabId)}
        syncStatus={node.data.syncStatus ?? 'pending'}
        onSyncStatusChange={(status) => setNodesSyncStatus([node.id], status)}
        scrollResetKey={node.id}
        primaryActionLabel="Salin Prompt AI"
        onPrimaryAction={() => void handleCopyBuildPagePrompt()}
        deleteLabel="Hapus halaman ini"
        deleteConfirmTitle={`Hapus Halaman "${node.data.name.trim() || 'Tanpa Nama'}"?`}
        deleteConfirmDescription={
          sortedImages.length > 0
            ? `Halaman ini beserta ${sortedImages.length} gambar desain dan garis penghubungnya akan dihapus.`
            : 'Halaman ini beserta seluruh section dan garis penghubungnya akan dihapus.'
        }
        onDelete={() => void deleteNode(node.id)}
      >
        {activeTab === 'structure' && (
          <>
            <InspectorCard>
              <div>
                <Label htmlFor="page-name-input" className="mb-1.5">
                  Nama Halaman
                </Label>
                <Input
                  id="page-name-input"
                  value={node.data.name}
                  onChange={(e) => void updatePageData(node.id, { name: e.target.value })}
                  placeholder="Mis. Daftar Produk, Beranda"
                />
              </div>

              <div>
                <Label htmlFor="page-context-select" className="mb-1.5">
                  Grup halaman
                </Label>
                <Select
                  id="page-context-select"
                  value={node.data.pageContextId ?? ''}
                  onChange={(e) =>
                    void updatePageData(node.id, {
                      pageContextId: e.target.value || null,
                    })
                  }
                >
                  <option value="">Langsung di halaman utama (/)</option>
                  {pageContexts.map((ctx) => (
                    <option key={ctx.id} value={ctx.id}>
                      {ctx.data.name} (/{resolvePageContextPrefix(ctx.data)})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="page-parent-select" className="mb-1.5">
                  Halaman induk (opsional)
                </Label>
                <Select
                  id="page-parent-select"
                  value={node.data.parentPageId ?? ''}
                  onChange={(e) =>
                    void updatePageData(node.id, {
                      parentPageId: e.target.value || null,
                    })
                  }
                >
                  <option value="">Tidak ada (berdiri sendiri)</option>
                  {candidateParentPages.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/65 px-3 py-2">
                  <div className="min-w-0 flex items-center gap-1.5 text-xs">
                    <span className="shrink-0 text-muted-foreground">Alamat:</span>
                    <code className="truncate font-mono text-xs font-semibold text-foreground">
                      {fullUrl}
                    </code>
                  </div>
                  <button
                    type="button"
                    aria-expanded={isRouteEditorOpen}
                    onClick={() => setShowCustomRoute((v) => !v)}
                    className="shrink-0 cursor-pointer rounded-sm text-xs font-medium text-sky-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-300"
                  >
                    {isRouteEditorOpen ? 'Tutup' : 'Ubah'}
                  </button>
                </div>

                {pageRoute?.parentPageName && (
                  <p className="text-xs text-muted-foreground">
                    Sub-halaman dari{' '}
                    <span className="font-medium text-foreground">{pageRoute.parentPageName}</span>.
                  </p>
                )}

                {conflictingNames.length > 0 && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <span>
                      Alamat <code className="font-mono font-medium">{fullUrl}</code> sudah dipakai
                      halaman: {conflictingNames.join(', ')}. Ganti salah satunya supaya tidak
                      bentrok.
                    </span>
                  </p>
                )}

                {isRouteEditorOpen && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="page-route-input" className="text-xs">
                        Alamat kustom
                      </Label>
                      {hasCustomRoute && (
                        <button
                          type="button"
                          onClick={() => void updatePageData(node.id, { routePath: '' })}
                          className="cursor-pointer rounded-sm text-xs font-medium text-sky-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-300"
                        >
                          Ikuti nama
                        </button>
                      )}
                    </div>
                    <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-background/60 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                      <span
                        aria-hidden="true"
                        className="max-w-[160px] shrink-0 select-none truncate border-r border-border bg-secondary/60 px-2.5 py-2 font-mono text-xs text-muted-foreground"
                        title={routePrefixDisplay}
                      >
                        {routePrefixDisplay}
                      </span>
                      <input
                        id="page-route-input"
                        type="text"
                        value={node.data.routePath ?? ''}
                        onChange={(e) =>
                          void updatePageData(node.id, { routePath: e.target.value })
                        }
                        onBlur={(e) => {
                          const normalized = normalizePageRoutePath(e.target.value);
                          if (normalized !== (node.data.routePath ?? '')) {
                            void updatePageData(node.id, { routePath: normalized });
                          }
                        }}
                        placeholder={autoSegment}
                        className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Isi <code className="font-mono">/</code> untuk halaman utama grup, atau{' '}
                      <code className="font-mono">:id</code> untuk halaman detail (mis.{' '}
                      <code className="font-mono">produk/:id</code>).
                    </p>
                  </div>
                )}
              </div>
            </InspectorCard>

            <InspectorCard>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Mode Isi Halaman</Label>
                <div
                  role="group"
                  aria-label="Mode isi halaman"
                  className="inline-flex rounded-lg border border-border/80 bg-secondary p-0.5 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={contentMode === 'description'}
                    onClick={() =>
                      void updatePageData(node.id, { contentMode: 'description' })
                    }
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      contentMode === 'description'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Deskripsi</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={contentMode === 'sections'}
                    onClick={() =>
                      void updatePageData(node.id, { contentMode: 'sections' })
                    }
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      contentMode === 'sections'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Section{rawSections.length > 0 ? ` (${rawSections.length})` : ''}
                    </span>
                  </button>
                </div>
              </div>

              {contentMode === 'description' ? (
                <div className="space-y-2.5 border-t border-border/70 pt-3.5">
                  <div>
                    <Label htmlFor="page-desc-main" className="mb-1.5">
                      Deskripsi halaman
                    </Label>
                    <Textarea
                      id="page-desc-main"
                      rows={6}
                      value={node.data.description}
                      onChange={(e) =>
                        void updatePageData(node.id, { description: e.target.value })
                      }
                      placeholder="Ceritakan isi dan alur halaman ini. Mis. Form tambah unit rumah berisi nomor blok, tipe, harga, dan tombol simpan."
                      className="min-h-[140px] resize-y leading-relaxed"
                    />
                  </div>
                  {rawSections.length > 0 && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {rawSections.length} section tersimpan tidak dipakai selama mode Deskripsi
                      aktif.
                    </p>
                  )}
                  {hasLegacySectionHeadings(node.data.description) && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleConvertLegacySections}
                    >
                      Pecah ke mode Section
                    </Button>
                  )}
                </div>
              ) : (
                <div className="border-t border-border/70 pt-3.5">
                  <PageSectionEditor
                    pageId={node.id}
                    sections={rawSections}
                    legacyDescription={node.data.description}
                    onAdd={(opts) => addPageSection(node.id, opts)}
                    onUpdate={(sectionId, partial) =>
                      updatePageSection(node.id, sectionId, partial)
                    }
                    onReorder={(fromIdx, toIdx) => reorderPageSection(node.id, fromIdx, toIdx)}
                    onRemove={(sectionId) => {
                      const sec = rawSections.find((s) => s.id === sectionId);
                      requestDelete({
                        title: `Hapus Section "${sec?.title.trim() || 'Tanpa Judul'}"?`,
                        description: 'Isi section ini akan dihapus dari halaman.',
                        confirmLabel: 'Ya, Hapus',
                        onConfirm: () => {
                          removePageSection(node.id, sectionId);
                          showToast('Section dihapus');
                        },
                      });
                    }}
                    onSetGrid={(sectionId, cols) => setPageSectionGrid(node.id, sectionId, cols)}
                    onRemoveGrid={(sectionId) => removePageSectionGrid(node.id, sectionId)}
                    onAddGridItem={(sectionId) => addPageSectionGridItem(node.id, sectionId)}
                    onUpdateGridItem={(sectionId, itemId, partial) =>
                      updatePageSectionGridItem(node.id, sectionId, itemId, partial)
                    }
                    onReorderGridItem={(sectionId, fromIdx, toIdx) =>
                      reorderPageSectionGridItem(node.id, sectionId, fromIdx, toIdx)
                    }
                    onRemoveGridItem={(sectionId, itemId) =>
                      removePageSectionGridItem(node.id, sectionId, itemId)
                    }
                    onConvertLegacy={handleConvertLegacySections}
                  />
                </div>
              )}
            </InspectorCard>

            <InspectorCard>
              <InspectorDisclosure
                title="Navigasi Halaman"
                summary={pageNavSummary}
                open={showPageNav}
                onOpenChange={setShowPageNav}
              >
                <NavigationEditor
                  scope="page"
                  ownerId={node.id}
                  contextId={node.data.pageContextId ?? null}
                  value={pageNav}
                  allPages={allPages}
                  pageRouteMap={pageRouteMap}
                  inheritedShellNotice={inheritedShellNotice}
                  onChange={(next) => void updatePageData(node.id, { navigation: next })}
                  onNotify={showToast}
                />
              </InspectorDisclosure>
            </InspectorCard>

            {contentMode === 'sections' && (
              <InspectorCard>
                <InspectorDisclosure
                  title="Catatan tambahan"
                  summary={node.data.description.trim() ? 'Terisi' : 'Opsional'}
                  open={showGeneralNotes}
                  onOpenChange={setShowGeneralNotes}
                >
                  <Textarea
                    rows={3}
                    aria-label="Catatan tambahan halaman"
                    value={node.data.description}
                    onChange={(e) => void updatePageData(node.id, { description: e.target.value })}
                    placeholder="Catatan tambahan di luar daftar section..."
                  />
                </InspectorDisclosure>
              </InspectorCard>
            )}
          </>
        )}

        {activeTab === 'design' && (
          <>
            {!isStatic && (
              <InspectorCard>
                <AccessControlEditor
                  label="Siapa yang boleh buka?"
                  value={node.data.access}
                  roles={project.prd.roles}
                  onChange={(access) => void updatePageData(node.id, { access })}
                />
                {descendantPageCount > 0 && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Perubahan akses otomatis diterapkan ke {descendantPageCount} sub-halaman di
                    bawahnya.
                  </p>
                )}
                {isManualAccessOverride && accessSource && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/45 px-3 py-2 text-xs">
                    <span className="min-w-0 truncate text-muted-foreground">
                      Diatur manual (berbeda dari {accessSource.label})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void updatePageData(node.id, {
                          access: cloneAccessControl(accessSource.access),
                        })
                      }
                      className="shrink-0 cursor-pointer rounded-sm font-medium text-sky-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-300"
                    >
                      Ikuti induk
                    </button>
                  </div>
                )}
              </InspectorCard>
            )}

            <InspectorCard>
              <div className="flex items-center justify-between gap-2">
                <Label>Contoh Gambar Tampilan ({sortedImages.length})</Label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pilih Gambar</span>
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(false);
                  void handleFiles(e.dataTransfer.files);
                }}
                className={cn(
                  'flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center text-xs leading-relaxed transition-colors',
                  isDraggingOver
                    ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-200'
                    : 'border-border bg-secondary/30 text-muted-foreground',
                )}
              >
                <ImagePlus className="h-5 w-5 opacity-75" aria-hidden="true" />
                <span>Tempel gambar (Ctrl+V) atau seret file gambar ke sini</span>
              </div>

              {sortedImages.length > 0 && (
                <div className="space-y-3">
                  {sortedImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-lg border border-border bg-secondary/30"
                    >
                      {previews[img.filename] ? (
                        <button
                          type="button"
                          onClick={() => setLightboxFilename(img.filename)}
                          className="group relative block w-full cursor-pointer bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          title="Klik untuk memperbesar"
                        >
                          <img
                            src={previews[img.filename]}
                            alt={img.filename}
                            className="max-h-40 w-full object-contain"
                          />
                          <span className="absolute right-2 bottom-2 rounded-md border border-border bg-card/95 px-2 py-0.5 text-xs font-medium text-foreground opacity-0 shadow-xs transition-opacity group-hover:opacity-100">
                            Perbesar
                          </span>
                        </button>
                      ) : (
                        <div className="flex h-20 items-center justify-center bg-background px-3 text-center text-xs text-muted-foreground">
                          {loadingPreviews
                            ? 'Memuat gambar...'
                            : 'Gambar tidak bisa ditampilkan'}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-1.5 text-xs">
                        <span className="font-mono text-muted-foreground" title={img.filename}>
                          Gambar #{img.order}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={idx === 0}
                            onClick={() => void reorderPageImage(node.id, idx, idx - 1)}
                            className="h-7 w-7"
                            aria-label="Naikkan urutan gambar"
                            title="Naikkan urutan"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={idx === sortedImages.length - 1}
                            onClick={() => void reorderPageImage(node.id, idx, idx + 1)}
                            className="h-7 w-7"
                            aria-label="Turunkan urutan gambar"
                            title="Turunkan urutan"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              requestDelete({
                                title: `Hapus Gambar #${img.order}?`,
                                description: `File "${img.filename}" akan dihapus dari folder desain proyek.`,
                                confirmLabel: 'Ya, Hapus',
                                onConfirm: async () => {
                                  await removePageImage(node.id, img.id);
                                  showToast('Gambar desain dihapus');
                                },
                              })
                            }
                            className="h-7 w-7 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                            aria-label="Hapus gambar"
                            title="Hapus gambar"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </InspectorCard>
          </>
        )}

        {activeTab === 'ai' && (
          <>
            <InspectorCard>
              <div>
                <Label>Buat Halaman Ini</Label>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Salin teks perintah di bawah, lalu tempel ke AI editor untuk membuat halaman ini.
                </p>
              </div>

              <Button onClick={() => void handleCopyBuildPagePrompt()} className="w-full">
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isStatic
                    ? 'Salin Perintah Buat Halaman (Static)'
                    : 'Salin Perintah Buat Halaman'}
                </span>
              </Button>

              <InspectorDisclosure title="Lihat isi perintah">
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
                  {buildPagePromptText}
                </pre>
              </InspectorDisclosure>
            </InspectorCard>

            <InspectorCard>
              <div className="flex items-center justify-between gap-2">
                <Label>Buat Contoh Desain</Label>
                <div className="flex rounded-md border border-border/60 bg-secondary p-0.5 text-xs">
                  <button
                    type="button"
                    aria-pressed={promptMode === 'png'}
                    onClick={() => setPromptMode('png')}
                    className={cn(
                      'cursor-pointer rounded px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      promptMode === 'png'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Gambar (PNG)
                  </button>
                  <button
                    type="button"
                    aria-pressed={promptMode === 'html'}
                    onClick={() => setPromptMode('html')}
                    className={cn(
                      'cursor-pointer rounded px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      promptMode === 'html'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Web (HTML)
                  </button>
                </div>
              </div>

              <Button
                variant="secondary"
                onClick={() => void handleCopyDesignPrompt()}
                className="w-full"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Salin Perintah Desain</span>
              </Button>

              <InspectorDisclosure title="Lihat isi perintah desain">
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed text-foreground">
                  {designPromptText}
                </pre>
              </InspectorDisclosure>
            </InspectorCard>
          </>
        )}
      </InspectorLayout>

      {lightboxFilename && previews[lightboxFilename] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau gambar ${lightboxFilename}`}
          onClick={() => setLightboxFilename(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="font-mono text-xs text-foreground">{lightboxFilename}</span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setLightboxFilename(null)}
                className="h-7 w-7"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="overflow-auto bg-background p-4">
              <img
                src={previews[lightboxFilename]}
                alt={lightboxFilename}
                className="mx-auto max-h-[78vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
