import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Hammer,
  Maximize2,
  Monitor,
  Trash2,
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
import { PageSectionEditor } from './PageSectionEditor';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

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
  const [activeStep, setActiveStep] = useState(0);
  const [showBuildPromptPreview, setShowBuildPromptPreview] = useState(false);
  const [showDesignPromptPreview, setShowDesignPromptPreview] = useState(false);
  const [showGeneralNotes, setShowGeneralNotes] = useState(() =>
    Boolean(node.data.description.trim()),
  );
  const [lightboxFilename, setLightboxFilename] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sections = getPageSections(node.data);
  const sortedImages = [...node.data.images].sort((a, b) => a.order - b.order);

  useEffect(() => {
    setActiveStep(0);
    setShowGeneralNotes(Boolean(node.data.description.trim()));
  }, [node.id]);

  useEffect(() => {
    let active = true;
    const loadPreviews = async () => {
      if (!folderPath || !window.vcmApi) return;
      const next: Record<string, string> = {};
      for (const img of sortedImages) {
        const dataUrl = await window.vcmApi.readDesignImageDataUrl(folderPath, img.filename);
        if (dataUrl) next[img.filename] = dataUrl;
      }
      if (active) setPreviews(next);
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
            setActiveStep(1);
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
    showToast(
      project.prd.language === 'id'
        ? 'Prompt Build Halaman tersalin'
        : 'Build Page prompt copied',
    );
  };

  const handleCopyDesignPrompt = async () => {
    await window.vcmApi.copyText(designPromptText);
    showToast(
      promptMode === 'png'
        ? 'Perintah Desain (PNG) tersalin'
        : 'Perintah Desain (HTML) tersalin',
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

  const steps: PropertyStepItem[] = [
    {
      id: 'structure',
      shortTitle: 'Struktur',
      badge: sections.length > 0 ? String(sections.length) : undefined,
      tag: 'Wajib',
      title: 'Identitas & Struktur Halaman',
      description: 'Beri nama halaman lalu susun bagian-bagian (section) tampilan dari atas ke bawah.',
      content: (
        <>
          <div>
            <Label className="mb-1.5">Nama Halaman</Label>
            <Input
              value={node.data.name}
              onChange={(e) => void updatePageData(node.id, { name: e.target.value })}
              placeholder="Contoh: Halaman Kasir, Halaman Beranda"
            />
          </div>

          <PageSectionEditor
            pageId={node.id}
            pageName={node.data.name}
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

          <div className="border-t border-border/70 pt-2.5">
            <button
              type="button"
              onClick={() => setShowGeneralNotes((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {showGeneralNotes ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>Catatan Umum Halaman (Opsional)</span>
            </button>

            {showGeneralNotes && (
              <div className="mt-2">
                <Textarea
                  rows={3}
                  value={node.data.description}
                  onChange={(e) => void updatePageData(node.id, { description: e.target.value })}
                  placeholder="Catatan singkat alur umum halaman atau konteks tambahan di luar section..."
                />
              </div>
            )}
          </div>
        </>
      ),
    },
    {
      id: 'access-images',
      shortTitle: isStatic ? 'Gambar' : 'Akses & UI',
      badge: sortedImages.length > 0 ? String(sortedImages.length) : undefined,
      tag: 'Pengaturan',
      title: isStatic ? 'Gambar Contoh Tampilan' : 'Hak Akses & Gambar Contoh',
      description: isStatic
        ? 'Tempel atau unggah gambar referensi tampilan untuk halaman statis ini.'
        : 'Tentukan siapa yang boleh membuka halaman ini dan tempel gambar referensi tampilannya.',
      content: (
        <>
          {!isStatic && (
            <AccessControlEditor
              value={node.data.access}
              roles={project.prd.roles}
              onChange={(access) => void updatePageData(node.id, { access })}
            />
          )}

          <div className={cn('space-y-2.5', !isStatic && 'border-t border-border pt-3')}>
            <div className="flex items-center justify-between">
              <Label>Gambar Contoh Tampilan ({sortedImages.length})</Label>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3 w-3" />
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
                'flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-3 text-center text-xs transition',
                isDraggingOver
                  ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-200'
                  : 'border-border bg-card text-muted-foreground',
              )}
            >
              <ClipboardPaste className="h-4 w-4" />
              <span>Tekan Ctrl+V untuk tempel gambar, atau seret ke sini</span>
            </div>

            {sortedImages.length > 0 && (
              <div className="space-y-2">
                {sortedImages.map((img, idx) => (
                  <div
                    key={img.id}
                    className="overflow-hidden rounded-lg border border-border bg-card"
                  >
                    {previews[img.filename] && (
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
                        <span className="absolute right-2 bottom-2 rounded-md bg-card/90 p-1 text-foreground opacity-0 shadow transition group-hover:opacity-100">
                          <Maximize2 className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    )}
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
                      <span className="truncate font-mono text-foreground" title={img.filename}>
                        Urutan #{img.order}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={idx === 0}
                          onClick={() => void reorderPageImage(node.id, idx, idx - 1)}
                          className="h-6 w-6"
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
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => void removePageImage(node.id, img.id)}
                          className="h-6 w-6 hover:bg-rose-500/15 hover:text-rose-500"
                          title="Hapus gambar"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ),
    },
    {
      id: 'ai-actions',
      shortTitle: 'Aksi AI',
      tag: 'Aksi AI',
      title: 'Aksi AI Halaman',
      description:
        'Salin prompt untuk membangun halaman ini bersama AI Coding Agent, atau minta AI buatkan desain.',
      content: (
        <>
          <div className="space-y-2.5">
            <Button onClick={() => void handleCopyBuildPagePrompt()} className="w-full">
              <Hammer className="h-3.5 w-3.5" />
              <span>{isStatic ? 'Build Halaman (HTML+CSS+JS)' : 'Build Halaman'}</span>
            </Button>

            <button
              type="button"
              onClick={() => setShowBuildPromptPreview((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {showBuildPromptPreview ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>Lihat isi prompt Build Halaman</span>
            </button>

            {showBuildPromptPreview && (
              <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                {buildPagePromptText}
              </pre>
            )}
          </div>

          <div className="space-y-2.5 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">Minta AI Buatkan Desain:</span>
              <div className="flex rounded-lg border border-border bg-card p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPromptMode('png')}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 font-medium transition',
                    promptMode === 'png' ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                  )}
                >
                  Gambar PNG
                </button>
                <button
                  type="button"
                  onClick={() => setPromptMode('html')}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 font-medium transition',
                    promptMode === 'html' ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                  )}
                >
                  Preview HTML
                </button>
              </div>
            </div>

            <Button
              variant="secondary"
              onClick={() => void handleCopyDesignPrompt()}
              className="w-full"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Salin Perintah Desain</span>
            </Button>

            <button
              type="button"
              onClick={() => setShowDesignPromptPreview((v) => !v)}
              className="flex w-full cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {showDesignPromptPreview ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>Lihat isi perintah desain</span>
            </button>

            {showDesignPromptPreview && (
              <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
                {designPromptText}
              </pre>
            )}
          </div>
        </>
      ),
    },
  ];

  return (
    <>
      <PropertyStepDeck
        resetKey={node.id}
        activeIndex={activeStep}
        onActiveIndexChange={setActiveStep}
        header={
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-sky-500 dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-foreground">Halaman Aplikasi (Browser)</h2>
          </div>
        }
        steps={steps}
        footer={
          <Button
            variant="outline"
            onClick={() => void deleteNode(node.id)}
            className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Halaman Ini</span>
          </Button>
        }
      />

      {lightboxFilename && previews[lightboxFilename] && (
        <div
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
