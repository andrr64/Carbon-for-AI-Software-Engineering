import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export interface PropertyStepItem {
  id: string;
  shortTitle: string;
  tag: string;
  title: string;
  description?: string;
  badge?: string;
  content: ReactNode;
}

export interface PropertyStepDeckProps {
  resetKey: string;
  header: ReactNode;
  banner?: ReactNode;
  steps: PropertyStepItem[];
  footer?: ReactNode;
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
}

export function PropertyStepDeck({
  resetKey,
  header,
  banner,
  steps,
  footer,
  activeIndex: controlledIndex,
  onActiveIndexChange,
}: PropertyStepDeckProps) {
  const [internalIndex, setInternalIndex] = useState(0);

  useEffect(() => {
    setInternalIndex(0);
  }, [resetKey]);

  const isControlled = controlledIndex !== undefined;
  const rawIndex = isControlled ? controlledIndex : internalIndex;
  const safeIndex = steps.length > 0 ? Math.max(0, Math.min(steps.length - 1, rawIndex)) : 0;

  const setStepIndex = (nextIndex: number) => {
    const clamped = steps.length > 0 ? Math.max(0, Math.min(steps.length - 1, nextIndex)) : 0;
    if (!isControlled) {
      setInternalIndex(clamped);
    }
    onActiveIndexChange?.(clamped);
  };

  if (steps.length === 0) return null;

  const gridColsClass = steps.length <= 2 ? 'grid-cols-2' : 'grid-cols-3';

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="shrink-0 space-y-2.5">
        {header}
        {banner}
      </div>

      <div className={cn('grid shrink-0 gap-1.5', gridColsClass)}>
        {steps.map((step, idx) => {
          const isActive = idx === safeIndex;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              className={cn(
                'flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition',
                isActive
                  ? 'border-primary/45 bg-primary/10 text-foreground shadow-2xs'
                  : 'border-border bg-secondary/35 text-muted-foreground hover:border-ring/60 hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground',
                )}
              >
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                {step.shortTitle}
              </span>
              {step.badge && (
                <span className="shrink-0 rounded bg-card px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {step.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <div
          className="flex h-full transition-transform duration-200 ease-out"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {steps.map((step, idx) => {
            const isHidden = idx !== safeIndex;
            return (
              <div
                key={step.id}
                className="h-full w-full shrink-0"
                aria-hidden={isHidden}
                inert={isHidden}
              >
                <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-background/60 shadow-xs">
                  <div className="shrink-0 border-b border-border/80 bg-card px-3.5 py-3">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[13px] font-semibold text-foreground">
                            {step.title}
                          </h3>
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                            {step.tag}
                          </span>
                        </div>
                        {step.description && (
                          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                            {step.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
                    {step.content}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safeIndex === 0}
            onClick={() => setStepIndex(safeIndex - 1)}
            className="gap-1"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </Button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {steps.map((step, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    aria-label={`Langkah ${idx + 1}: ${step.shortTitle}`}
                    className={cn(
                      'h-1.5 cursor-pointer rounded-full transition-all',
                      isActive ? 'w-5 bg-primary' : 'w-1.5 bg-border hover:bg-muted-foreground',
                    )}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-medium text-muted-foreground">
              {safeIndex + 1} / {steps.length}
            </span>
          </div>

          <Button
            type="button"
            variant={safeIndex < steps.length - 1 ? 'default' : 'outline'}
            size="sm"
            disabled={safeIndex >= steps.length - 1}
            onClick={() => setStepIndex(safeIndex + 1)}
            className="gap-1"
          >
            <span>Selanjutnya</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {footer && <div className="border-t border-border pt-2.5">{footer}</div>}
      </div>
    </div>
  );
}
