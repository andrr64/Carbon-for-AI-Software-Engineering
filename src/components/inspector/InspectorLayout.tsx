import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2, Clock, Copy, Trash2, X } from 'lucide-react';
import type { NodeSyncStatus } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

export interface InspectorTab {
  id: string;
  label: string;
  icon?: ReactNode;
  count?: number;
}

export interface InspectorLayoutProps {
  icon: ReactNode;
  iconBadgeClass: string;
  typeLabel: string;
  title: string;
  subtitle?: string;
  tabs?: InspectorTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  syncStatus?: NodeSyncStatus;
  onSyncStatusChange?: (status: NodeSyncStatus) => void;
  banner?: ReactNode;
  children: ReactNode;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  deleteLabel?: string;
  deleteConfirmTitle?: string;
  deleteConfirmDescription?: string;
  onDelete?: () => void;
  scrollResetKey?: string;
}

export function InspectorCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'space-y-4 rounded-xl border border-border bg-card p-4 shadow-2xs dark:border-white/[0.09]',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function InspectorLayout({
  icon,
  iconBadgeClass,
  typeLabel,
  title,
  subtitle,
  tabs,
  activeTab,
  onTabChange,
  syncStatus,
  onSyncStatusChange,
  banner,
  children,
  primaryActionLabel,
  onPrimaryAction,
  deleteLabel,
  deleteConfirmTitle,
  deleteConfirmDescription,
  onDelete,
  scrollResetKey,
}: InspectorLayoutProps) {
  const setSelection = useProjectStore((state) => state.setSelection);
  const requestDelete = useProjectStore((state) => state.requestDelete);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleDeleteClick = () => {
    if (!onDelete) return;
    requestDelete({
      title: deleteConfirmTitle ?? `Hapus "${title}"?`,
      description:
        deleteConfirmDescription ??
        'Elemen ini akan dihapus dari kanvas. Anda masih bisa membatalkannya dengan tombol Undo.',
      confirmLabel: 'Ya, Hapus',
      onConfirm: onDelete,
    });
  };

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [scrollResetKey, activeTab]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="shrink-0 border-b border-border bg-card px-5 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                iconBadgeClass,
              )}
            >
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-medium leading-none text-muted-foreground">
                {typeLabel}
              </span>
              <h2 className="mt-1 truncate text-[15px] font-semibold leading-snug text-foreground">
                {title}
              </h2>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setSelection(null, null)}
            className="h-8 w-8 shrink-0"
            aria-label="Tutup panel"
            title="Tutup panel (Esc)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {subtitle && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
        )}
      </header>

      {tabs && tabs.length > 0 && (
        <div
          role="tablist"
          className="flex shrink-0 items-center gap-5 border-b border-border bg-card px-5"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange?.(tab.id)}
                className={cn(
                  'relative -mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isActive
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.icon && (
                  <span className={cn('shrink-0', isActive ? 'text-foreground' : 'text-muted-foreground')}>
                    {tab.icon}
                  </span>
                )}
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="text-xs font-normal text-muted-foreground">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {syncStatus && onSyncStatusChange && (
        <div
          className={cn(
            'flex shrink-0 items-center justify-between gap-2 border-b px-5 py-2.5 text-xs',
            syncStatus === 'synced'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200',
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5 font-medium">
            {syncStatus === 'synced' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            )}
            <span className="truncate">
              {syncStatus === 'synced'
                ? 'Sudah di-update (OK)'
                : 'Perubahan belum di-update ke kode'}
            </span>
          </span>
          {syncStatus === 'synced' ? (
            <button
              type="button"
              onClick={() => onSyncStatusChange('pending')}
              className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-emerald-800 underline-offset-2 transition-colors hover:bg-emerald-500/15 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-emerald-200"
            >
              Tandai perlu update
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSyncStatusChange('synced')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-emerald-600/40 bg-card px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-2xs transition-colors hover:bg-emerald-500/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-emerald-400/40 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Tandai OK</span>
            </button>
          )}
        </div>
      )}

      {banner && <div className="shrink-0 bg-background px-4 pt-3.5">{banner}</div>}

      <div
        ref={contentRef}
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-background px-4 py-4"
      >
        {children}
      </div>

      {((primaryActionLabel && onPrimaryAction) || (deleteLabel && onDelete)) && (
        <footer className="shrink-0 space-y-2 border-t border-border bg-card px-5 py-3">
          {primaryActionLabel && onPrimaryAction && (
            <Button
              type="button"
              onClick={onPrimaryAction}
              className="w-full"
            >
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{primaryActionLabel}</span>
            </Button>
          )}
          {deleteLabel && onDelete && (
            <button
              type="button"
              onClick={handleDeleteClick}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400 dark:hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{deleteLabel}</span>
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
