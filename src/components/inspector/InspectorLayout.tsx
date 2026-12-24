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
  tabs?: InspectorTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  banner?: ReactNode;
  children: ReactNode;
  deleteLabel?: string;
  onDelete?: () => void;
  scrollResetKey?: string;
}

export function InspectorLayout({
  icon,
  iconBadgeClass,
  typeLabel,
  title,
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
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              iconBadgeClass,
            )}
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-[11px] font-medium leading-none text-muted-foreground">
              {typeLabel}
            </span>
            <h2 className="mt-1 truncate text-sm font-semibold leading-tight text-foreground">
              {title}
            </h2>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setSelection(null, null)}
          className="h-7 w-7 shrink-0"
          aria-label="Tutup panel properti"
          title="Tutup (Esc)"
        >
          <X className="h-4 w-4" />
        </Button>
      </header>

      {tabs && tabs.length > 0 && (
        <div role="tablist" className="flex shrink-0 items-center gap-4 border-b border-border px-4">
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
                  'relative -mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors',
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
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {banner && <div className="shrink-0 px-4 pt-3">{banner}</div>}

      <div ref={contentRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">{children}</div>

      {deleteLabel && onDelete && (
        <footer className="shrink-0 border-t border-border px-4 py-2.5">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{deleteLabel}</span>
          </button>
        </footer>
      )}
    </div>
  );
}
