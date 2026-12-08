import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PropertySectionProps {
  level: 1 | 2 | 3;
  tag: string;
  title: string;
  description?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}

const LEVEL_STYLES: Record<1 | 2 | 3, { container: string; badge: string; tag: string }> = {
  1: {
    container: 'border-border bg-card shadow-xs',
    badge: 'bg-primary text-primary-foreground',
    tag: 'bg-primary/10 text-foreground',
  },
  2: {
    container: 'border-border bg-secondary/35',
    badge: 'border border-border bg-card text-foreground',
    tag: 'bg-secondary text-muted-foreground',
  },
  3: {
    container: 'border-dashed border-border bg-background/80',
    badge: 'bg-muted text-muted-foreground',
    tag: 'bg-muted text-muted-foreground',
  },
};

export function PropertySection({
  level,
  tag,
  title,
  description,
  collapsible = false,
  defaultOpen = true,
  children,
}: PropertySectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const style = LEVEL_STYLES[level];

  return (
    <section className={cn('rounded-xl border p-3.5', style.container)}>
      {collapsible ? (
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="flex w-full cursor-pointer items-start justify-between gap-2 text-left"
        >
          <div className="flex items-start gap-2.5">
            <span
              className={cn(
                'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                style.badge,
              )}
            >
              {level}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-[13px] font-semibold text-foreground">{title}</h3>
                <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', style.tag)}>
                  {tag}
                </span>
              </div>
              {description && (
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {description}
                </p>
              )}
            </div>
          </div>
          {isOpen ? (
            <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </button>
      ) : (
        <div className="flex items-start gap-2.5">
          <span
            className={cn(
              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
              style.badge,
            )}
          >
            {level}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-[13px] font-semibold text-foreground">{title}</h3>
              <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', style.tag)}>
                {tag}
              </span>
            </div>
            {description && (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            )}
          </div>
        </div>
      )}

      {(!collapsible || isOpen) && (
        <div className="mt-3 space-y-3 border-t border-border/70 pt-3">{children}</div>
      )}
    </section>
  );
}
