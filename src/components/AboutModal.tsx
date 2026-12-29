import { useEffect, useState } from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import type { AppInfo } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { CarbonLogo } from '@/components/CarbonLogo';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

const FALLBACK_APP_INFO: AppInfo = {
  name: 'Carbon',
  version: '0.6.4-beta',
  description: 'Visual 3-layer software architecture & AI context studio',
  author: 'Derza Andreas',
  license: 'Apache-2.0',
  repositoryUrl: 'https://github.com/andrr64/Carbon-for-AI-Software-Engineering',
  electronVersion: '-',
  nodeVersion: '-',
  chromeVersion: '-',
  platform: '-',
};

export function AboutModal({ open, onClose }: AboutModalProps) {
  const showToast = useProjectStore((s) => s.showToast);
  const [info, setInfo] = useState<AppInfo>(FALLBACK_APP_INFO);

  useEffect(() => {
    if (!open || !window.vcmApi?.getAppInfo) return;
    let cancelled = false;
    void window.vcmApi
      .getAppInfo()
      .then((res) => {
        if (!cancelled && res) setInfo(res);
      })
      .catch(() => {
        // Keep fallback metadata if IPC is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyInfo = async () => {
    const summary = `${info.name} v${info.version} (Electron ${info.electronVersion}, Node ${info.nodeVersion}, Chrome ${info.chromeVersion}, ${info.platform})`;
    await window.vcmApi?.copyText(summary);
    showToast('Info aplikasi tersalin');
  };

  const handleOpenRepo = async () => {
    await window.vcmApi?.openRepositoryUrl();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-carbon-title"
        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <CarbonLogo size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h2 id="about-carbon-title" className="text-lg font-bold tracking-tight">
                  {info.name}
                </h2>
                <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                  v{info.version}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Studio arsitektur 3-layer visual & konteks AI Coding Agent.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Tutup dialog tentang Carbon"
            className="h-8 w-8 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <dl className="mt-5 divide-y divide-border border-y border-border text-xs">
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Pembuat</dt>
            <dd className="font-medium text-foreground">{info.author}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Lisensi</dt>
            <dd className="font-mono font-medium text-foreground">{info.license}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Runtime</dt>
            <dd className="text-right font-mono text-foreground">
              Electron {info.electronVersion} · Node {info.nodeVersion} · {info.platform}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyInfo()}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salin Info</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleOpenRepo()}
              className="gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>GitHub</span>
            </Button>
          </div>

          <Button type="button" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
