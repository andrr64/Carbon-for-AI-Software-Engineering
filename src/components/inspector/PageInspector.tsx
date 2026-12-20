import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Monitor,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { getPageSections, parseLegacySectionsText } from '@/shared/pageSections';
import { generateBuildPagePrompt, generateDesignPrompt } from '@/shared/prompts';
import { isStaticStack } from '@/shared/stackMode';
import type { PageNodeData, PageSection, VcmNode } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorLayout, type InspectorTab } from './InspectorLayout';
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
  } = useProjectStore();

  const [promptMode, setPromptMode] = useState<'png' | 'html'>('png');
  const [activeTab, setActiveTab] = useState<PageInspectorTabId>('structure');
  const [showBuildPromptPreview, setShowBuildPromptPreview] = useState(false);
  const [showDesignPromptPreview, setShowDesignPromptPreview] = useState(false);
  const [showGeneralNotes, setShowGeneralNotes] = useState(() =>
    Boolean(node.data.description.trim()),
  );
  const [lightboxFilename, setLightboxFilename] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadingPreviews, setLoadingPreviews] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sections = getPageSections(node.data);
  const sortedImages = [...node.data.images].sort((a, b) => a.order - b.order);

  useEffect(() => {
    setActiveTab('structure');
    setShowGeneralNotes(Boolean(node.data.description.trim()));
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
  }, [folderPath, node.id, JSON.stringify(sortedImages)]);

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

  if (!project) return null;

  const isStatic = isStaticStack(project.prd);
  const buildPagePromptText = generateBuildPagePrompt(project, node.id);
  const designPromptText = generateDesignPrompt(project, node.id, promptMode);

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
    await window.vcmApi.copyText(buildPagePromptText);
    showToast('Prompt Build Halaman tersalin');
  };

  const handleCopyDesignPrompt = async () => {
    await window.vcmApi.copyText(designPromptText);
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
      description: parsed.summary,
      sections: converted,
    });
    setShowGeneralNotes(Boolean(parsed.summary.trim()));
    showToast(`${converted.length} section berhasil dibuat dari teks`);
  };

  const tabs: InspectorTab[] = [
    {
      id: 'structure',
      label: 'Struktur',
      icon: <Layers className="h-3.5 w-3.5" />,
      count: sections.length,
    },
    {
      id: 'design',
      label: isStatic ? 'Desain' : 'Desain & Akses',
      icon: <ImageIcon className="h-3.5 w-3.5" />,
      count: sortedImages.length,
    },
    {
      id: 'ai',
      label: 'Prompt AI',
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <>
      <InspectorLayout
        icon={<Monitor className="h-4 w-4" />}
        iconBadgeClass="bg-sky-500/12 text-sky-600 dark:text-sky-400"
        typeLabel="Halaman"
        title={node.data.name.trim() || 'Halaman Tanpa Nama'}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as PageInspectorTabId)}
        deleteLabel="Hapus halaman ini"
        onDelete={() => void deleteNode(node.id)}
      >
        {activeTab === 'structure' && (
          <>
            <div>
              <Label htmlFor="page-name-input" className="mb-1.5">Nama Halaman</Label>
              <Input
                id="page-name-input"
                value={node.data.name}
                onChange={(e) => void updatePageData(node.id, { name: e.target.value })}
                placeholder="Contoh: Halaman Kasir, Halaman Beranda"
              />
            </div>

            <PageSectionEditor
              pageId={node.id}
              sections={sections}
              legacyDescription={node.data.description}
              onAdd={(opts) => addPageSection(node.id, opts)}
              onUpdate={(sectionId, partial) => updatePageSection(node.id, sectionId, partial)}
              onReorder={(fromIdx, toIdx) => reorderPageSection(node.id, fromIdx, toIdx)}
              onRemove={(sectionId) => removePageSection(node.id, sectionId)}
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

            <div className="border-t border-border/70 pt-3">
              <button
                type="button"
                aria-expanded={showGeneralNotes}
                onClick={() => setShowGeneralNotes((v) => !v)}
                className="flex w-full cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {showGeneralNotes ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Catatan umum (opsional)</span>
              </button>

              {showGeneralNotes && (
                <div className="mt-2">
                  <Textarea
                    rows={3}
                    aria-label="Catatan umum halaman"
                    value={node.data.description}
                    onChange={(e) => void updatePageData(node.id, { description: e.target.value })}
                    placeholder="Catatan singkat alur umum halaman atau konteks tambahan di luar section..."
                  />
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'design' && (
          <>
            {!isStatic && (
              <AccessControlEditor
                value={node.data.access}
                roles={project.prd.roles}
                onChange={(access) => void updatePageData(node.id, { access })}
              />
            )}

            <div className={cn('space-y-3', !isStatic && 'border-t border-border pt-4')}>
              <div className="flex items-center justify-between gap-2">
                <Label>Gambar Referensi ({sortedImages.length})</Label>
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Pilih File</span>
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
                  'flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-4 text-center text-xs transition-colors',
                  isDraggingOver
                    ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-200'
                    : 'border-border bg-background/40 text-muted-foreground',
                )}
              >
                <ImagePlus className="h-4 w-4 opacity-75" />
                <span>Tempel gambar (Ctrl+V) atau seret file ke sini</span>
              </div>

              {sortedImages.length > 0 && (
                <div className="space-y-2.5">
                  {sortedImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className="overflow-hidden rounded-lg border border-border bg-background/50"
                    >
                      {previews[img.filename] ? (
                        <button
                          type="button"
                          onClick={() => setLightboxFilename(img.filename)}
                          className="group relative block w-full cursor-pointer bg-background"
                          title="Klik untuk memperbesar"
                        >
                          <img
                            src={previews[img.filename]}
                            alt={img.filename}
                            className="max-h-40 w-full object-contain"
                          />
                          <span className="absolute right-2 bottom-2 rounded-md border border-border bg-card/90 px-2 py-0.5 text-[10px] font-medium text-foreground opacity-0 shadow-xs transition-opacity group-hover:opacity-100">
                            Perbesar
                          </span>
                        </button>
                      ) : (
                        <div className="flex h-20 items-center justify-center bg-background px-3 text-center text-[11px] text-muted-foreground">
                          {loadingPreviews
                            ? 'Memuat pratinjau...'
                            : 'Pratinjau gambar tidak tersedia'}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-2.5 py-1.5 text-[11px]">
                        <span className="font-mono text-muted-foreground" title={img.filename}>
                          #{img.order}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={idx === 0}
                            onClick={() => void reorderPageImage(node.id, idx, idx - 1)}
                            className="h-6 w-6"
                            aria-label="Naikkan urutan gambar"
                            title="Naikkan urutan"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={idx === sortedImages.length - 1}
                            onClick={() => void reorderPageImage(node.id, idx, idx + 1)}
                            className="h-6 w-6"
                            aria-label="Turunkan urutan gambar"
                            title="Turunkan urutan"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => void removePageImage(node.id, img.id)}
                            className="h-6 w-6 hover:bg-destructive/10 hover:text-destructive"
                            aria-label="Hapus gambar"
                            title="Hapus gambar"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'ai' && (
          <>
            <div className="space-y-2.5">
              <div>
                <Label>Build Halaman</Label>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Salin prompt untuk membangun halaman ini bersama AI Coding Agent.
                </p>
              </div>

              <Button onClick={() => void handleCopyBuildPagePrompt()} className="w-full">
                <Copy className="h-3.5 w-3.5" />
                <span>{isStatic ? 'Build Halaman (HTML+CSS+JS)' : 'Build Halaman'}</span>
              </Button>

              <button
                type="button"
                aria-expanded={showBuildPromptPreview}
                onClick={() => setShowBuildPromptPreview((v) => !v)}
                className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {showBuildPromptPreview ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Lihat isi prompt</span>
              </button>

              {showBuildPromptPreview && (
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  {buildPagePromptText}
                </pre>
              )}
            </div>

            <div className="space-y-2.5 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <Label>Desain UI</Label>
                <div className="flex rounded-md border border-border/60 bg-secondary p-0.5 text-[11px]">
                  <button
                    type="button"
                    aria-pressed={promptMode === 'png'}
                    onClick={() => setPromptMode('png')}
                    className={cn(
                      'cursor-pointer rounded px-2.5 py-0.5 font-medium transition-colors',
                      promptMode === 'png'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    aria-pressed={promptMode === 'html'}
                    onClick={() => setPromptMode('html')}
                    className={cn(
                      'cursor-pointer rounded px-2.5 py-0.5 font-medium transition-colors',
                      promptMode === 'html'
                        ? 'bg-card text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    HTML
                  </button>
                </div>
              </div>

              <Button
                variant="secondary"
                onClick={() => void handleCopyDesignPrompt()}
                className="w-full"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Salin Prompt Desain</span>
              </Button>

              <button
                type="button"
                aria-expanded={showDesignPromptPreview}
                onClick={() => setShowDesignPromptPreview((v) => !v)}
                className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {showDesignPromptPreview ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Lihat isi prompt</span>
              </button>

              {showDesignPromptPreview && (
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-background/60 p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                  {designPromptText}
                </pre>
              )}
            </div>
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
