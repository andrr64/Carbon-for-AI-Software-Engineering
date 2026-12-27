import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

export function ConfirmDeleteModal() {
  const pendingDelete = useProjectStore((s) => s.pendingDelete);
  const cancelDelete = useProjectStore((s) => s.cancelDelete);
  const confirmDelete = useProjectStore((s) => s.confirmDelete);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!pendingDelete) return;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelDelete();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [pendingDelete, cancelDelete]);

  if (!pendingDelete) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      aria-describedby="confirm-delete-desc"
      onClick={cancelDelete}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="confirm-delete-title"
              className="text-base font-semibold leading-snug text-foreground"
            >
              {pendingDelete.title}
            </h2>
            <p
              id="confirm-delete-desc"
              className="mt-1.5 text-sm leading-relaxed text-muted-foreground"
            >
              {pendingDelete.description}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="outline"
            onClick={cancelDelete}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void confirmDelete()}
          >
            {pendingDelete.confirmLabel ?? 'Ya, Hapus'}
          </Button>
        </div>
      </div>
    </div>
  );
}
