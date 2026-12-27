import { useEffect, useMemo } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Copy,
  Loader2,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  NOTIFIER_LOADING_STYLE_LABELS,
  NOTIFIER_POSITION_LABELS,
  normalizeBrowserSystemConfig,
} from '@/shared/browserSystem';
import { generateBrowserNotifierPrompt } from '@/shared/prompts';
import type { NotifierLoadingStyle, NotifierPosition } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface BrowserNotifierModalProps {
  open: boolean;
  onClose: () => void;
}

const LOADING_STYLE_OPTIONS: NotifierLoadingStyle[] = [
  'progress_bar',
  'top_bar',
  'spinner',
  'skeleton_and_bar',
];

const POSITION_OPTIONS: NotifierPosition[] = [
  'top-right',
  'top-center',
  'bottom-right',
  'bottom-center',
];

export function BrowserNotifierModal({ open, onClose }: BrowserNotifierModalProps) {
  const { project, updateBrowserNotifier, showToast } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateBrowserNotifier: s.updateBrowserNotifier,
      showToast: s.showToast,
    })),
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const promptText = useMemo(
    () => (open && project ? generateBrowserNotifierPrompt(project) : ''),
    [open, project],
  );

  if (!open || !project) return null;

  const notifier = normalizeBrowserSystemConfig(project.browserSystem).notifier;

  const handleCopyPrompt = async () => {
    const text = promptText || generateBrowserNotifierPrompt(project);
    await window.vcmApi.copyText(text);
    showToast('Prompt kontrak Notifier API tersalin');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="browser-notifier-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300">
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="browser-notifier-modal-title"
                className="text-sm font-semibold text-foreground"
              >
                Notifier API (Otomatis Layer Browser)
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Semua panggilan endpoint otomatis menampilkan status menunggu, sukses, dan gagal
                lewat satu komponen terpusat.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Tutup modal Notifier API"
            className="h-8 w-8 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Preview Semua Kondisi Notifier
              </h3>
              <span className="text-[11px] text-muted-foreground">
                Ilustrasi kontrak (desain akhir ditentukan di bawah)
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.07] p-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">Sukses</p>
                  <p className="mt-0.5 text-emerald-800/85 dark:text-emerald-200/80">
                    Data berhasil disimpan ke server.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/[0.07] p-3">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-red-900 dark:text-red-200">Gagal</p>
                  <p className="mt-0.5 text-red-800/85 dark:text-red-200/80">
                    Input tidak valid atau server menolak permintaan.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/45 p-3">
                <Loader2
                  className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-600 dark:text-sky-400"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-xs">
                  <p className="font-semibold text-foreground">Menunggu</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Memproses permintaan ke server...
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-sky-500/35 bg-sky-500/[0.07] p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-sky-900 dark:text-sky-200">
                    Menunggu dengan Progress Bar
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                    64%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-500/20">
                  <div className="h-full w-[64%] rounded-full bg-sky-600 dark:bg-sky-400" />
                </div>
                <p className="text-[11px] text-sky-900/80 dark:text-sky-200/80">
                  Mengunggah file / menyimpan perubahan besar...
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-background/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-foreground">Pengaturan Kontrak</h3>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={notifier.enabled}
                  onChange={(e) => updateBrowserNotifier({ enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Aktifkan otomatis untuk semua endpoint</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="notifier-loading-style" className="mb-1 text-xs">
                  Gaya Menunggu
                </Label>
                <Select
                  id="notifier-loading-style"
                  value={notifier.loadingStyle}
                  onChange={(e) =>
                    updateBrowserNotifier({
                      loadingStyle: e.target.value as NotifierLoadingStyle,
                    })
                  }
                  className="h-9 text-xs"
                >
                  {LOADING_STYLE_OPTIONS.map((style) => (
                    <option key={style} value={style}>
                      {NOTIFIER_LOADING_STYLE_LABELS[style].id}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="notifier-position" className="mb-1 text-xs">
                  Posisi Notifikasi
                </Label>
                <Select
                  id="notifier-position"
                  value={notifier.position}
                  onChange={(e) =>
                    updateBrowserNotifier({
                      position: e.target.value as NotifierPosition,
                    })
                  }
                  className="h-9 text-xs"
                >
                  {POSITION_OPTIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {NOTIFIER_POSITION_LABELS[pos].id}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="notifier-dismiss-ms" className="mb-1 text-xs">
                  Tutup Otomatis (ms)
                </Label>
                <Input
                  id="notifier-dismiss-ms"
                  type="number"
                  min={1000}
                  max={15000}
                  step={500}
                  value={notifier.autoDismissMs}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num) && num >= 1000) {
                      updateBrowserNotifier({ autoDismissMs: num });
                    }
                  }}
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-2 pt-1 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={notifier.showSuccessToast}
                  onChange={(e) => updateBrowserNotifier({ showSuccessToast: e.target.checked })}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Tampilkan notifikasi Sukses</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={notifier.showErrorToast}
                  onChange={(e) => updateBrowserNotifier({ showErrorToast: e.target.checked })}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Tampilkan notifikasi Gagal</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={notifier.showProgressBarForMutations}
                  onChange={(e) =>
                    updateBrowserNotifier({ showProgressBarForMutations: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Progress Bar untuk aksi simpan / upload</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={notifier.preventDoubleSubmit}
                  onChange={(e) =>
                    updateBrowserNotifier({ preventDoubleSubmit: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Kunci tombol otomatis (anti double-submit)</span>
              </label>
            </div>
          </section>

          <section className="space-y-2">
            <div>
              <Label htmlFor="notifier-custom-design" className="text-xs font-semibold">
                Desain Kustom Notifier (opsional)
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Kosongkan jika ingin memakai placeholder{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                  {'{desain}'}
                </code>{' '}
                lalu isi sendiri saat menempel prompt ke AI.
              </p>
            </div>
            <Textarea
              id="notifier-custom-design"
              value={notifier.customDesignNotes}
              onChange={(e) => updateBrowserNotifier({ customDesignNotes: e.target.value })}
              placeholder="Mis. Flat minimal ala Linear, sudut rounded-xl, ikon tipis, garis progress bar di bagian bawah toast..."
              className="min-h-[72px] text-xs"
            />
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-foreground">
                Prompt AI Update Notifier (Kontrak Terkunci)
              </h3>
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() => void handleCopyPrompt()}
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Salin Prompt</span>
              </Button>
            </div>
            <pre className="max-h-56 overflow-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/90">
              {promptText}
            </pre>
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
          <Button type="button" size="sm" onClick={() => void handleCopyPrompt()}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Salin Prompt Notifier</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
