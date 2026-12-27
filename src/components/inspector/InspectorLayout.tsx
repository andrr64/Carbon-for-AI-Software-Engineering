import { useEffect, useRef, type ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';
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
  banner?: ReactNode;
  children: ReactNode;
  deleteLabel?: string;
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
  banner,
  children,
  deleteLabel,
  onDelete,
  scrollResetKey,
}: InspectorLayoutProps) {
  const setSelection = useProjectStore((state) => state.setSelection);
  const contentRef = useRef<HTMLDivElement | null>(null);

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

      {banner && <div className="shrink-0 bg-background px-4 pt-3.5">{banner}</div>}

      <div
        ref={contentRef}
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-background px-4 py-4"
      >
        {children}
      </div>

      {deleteLabel && onDelete && (
        <footer className="shrink-0 border-t border-border bg-card px-5 py-3">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400 dark:hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{deleteLabel}</span>
          </button>
        </footer>
      )}
    </div>
  );
}
