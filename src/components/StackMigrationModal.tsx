import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { generateStackMigrationSteps } from '@/shared/migrationPrompts';
import {
  STATIC_STACK_PRESET,
  TECH_STACK_PROFILES,
  resolveTechStackProfile,
} from '@/shared/stackMode';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

export function StackMigrationModal() {
  const {
    project,
    migrationModalOpen,
    setMigrationModalOpen,
    startStackMigration,
    toggleMigrationStep,
    clearStackMigration,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      migrationModalOpen: s.migrationModalOpen,
      setMigrationModalOpen: s.setMigrationModalOpen,
      startStackMigration: s.startStackMigration,
      toggleMigrationStep: s.toggleMigrationStep,
      clearStackMigration: s.clearStackMigration,
      showToast: s.showToast,
    })),
  );

  const [manualFromStack, setManualFromStack] = useState<string>(STATIC_STACK_PRESET);
  const [expandedStepIds, setExpandedStepIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!migrationModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMigrationModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [migrationModalOpen, setMigrationModalOpen]);

  useEffect(() => {
    if (!project) return;
    if (project.stackMigration) {
      setManualFromStack(project.stackMigration.fromStack);
      return;
    }
    const fallback =
      project.prd.techStackPreset === STATIC_STACK_PRESET
        ? TECH_STACK_PROFILES[1].presetValue
        : STATIC_STACK_PRESET;
    setManualFromStack(fallback);
  }, [project?.prd.techStackPreset, project?.stackMigration?.fromStack, migrationModalOpen]);

  if (!migrationModalOpen || !project) return null;

  const isActive = Boolean(project.stackMigration);
  const fromStack = project.stackMigration?.fromStack ?? manualFromStack;
  const toStack = project.prd.techStackPreset;
  const steps = generateStackMigrationSteps(project, fromStack);
  const completedSet = new Set(project.stackMigration?.completedStepIds ?? []);
  const completedCount = steps.filter((s) => completedSet.has(s.id)).length;
  const progressPct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  const ensureMigrationStarted = () => {
    if (!isActive && fromStack && fromStack !== toStack) {
      startStackMigration(fromStack);
    }
  };

  const handleToggleStep = (stepId: string) => {
    if (!isActive) {
      startStackMigration(fromStack);
    }
    toggleMigrationStep(stepId);
  };

  const handleCopyPrompt = async (title: string, prompt: string) => {
    ensureMigrationStarted();
    await window.vcmApi.copyText(prompt);
    showToast(`Prompt "${title}" tersalin`);
  };

  const toggleExpand = (stepId: string) => {
    setExpandedStepIds((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  const sourceStackOptions = TECH_STACK_PROFILES.filter((profile) => profile.presetValue !== toStack);
  const fromProfile = resolveTechStackProfile(fromStack);
  const toProfile = resolveTechStackProfile(toStack);

  return (
    <div
      onClick={() => setMigrationModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stack-migration-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="stack-migration-title" className="text-sm font-semibold text-foreground">
                Prompt Migrasi Stack
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="truncate font-medium text-foreground" title={fromStack}>
                  {fromProfile.shortName}
                </span>
                <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium text-foreground" title={toStack}>
                  {toProfile.shortName}
                </span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMigrationModalOpen(false)}
            className="h-7 w-7 shrink-0"
            aria-label="Tutup dialog migrasi"
          >
            <X className="h-4 w-4" />
          </Button>
        </header>

        <div className="shrink-0 space-y-2.5 border-b border-border bg-background/50 px-5 py-3">
          {!isActive && sourceStackOptions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="migration-from-stack" className="text-xs font-medium text-muted-foreground">
                Stack Asal:
              </label>
              <Select
                id="migration-from-stack"
                value={manualFromStack}
                onChange={(e) => setManualFromStack(e.target.value)}
                className="h-8 w-auto max-w-full bg-card text-xs"
              >
                {sourceStackOptions.map((profile) => (
                  <option key={profile.id} value={profile.presetValue}>
                    {profile.shortName} ({profile.layers.frontend}
                    {profile.layers.backend ? ` + ${profile.layers.backend}` : ''})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 text-xs">
            <p className="text-muted-foreground">
              Jalankan berurutan agar UI, dummy data, dan API eksternal dari halaman lama tetap utuh.
            </p>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-foreground">
              {completedCount} / {steps.length}
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {steps.map((step) => {
            const done = completedSet.has(step.id);
            const expanded = Boolean(expandedStepIds[step.id]);
            return (
              <div
                key={step.id}
                className={cn(
                  'rounded-xl border transition-colors',
                  done
                    ? 'border-emerald-500/35 bg-emerald-500/[0.04]'
                    : 'border-border bg-background/40',
                )}
              >
                <div className="flex items-start gap-3 p-3.5">
                  <button
                    type="button"
                    onClick={() => handleToggleStep(step.id)}
                    aria-pressed={done}
                    aria-label={done ? `Tandai langkah ${step.order} belum selesai` : `Tandai langkah ${step.order} selesai`}
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors',
                      done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-input bg-card text-transparent hover:border-foreground/50',
                    )}
                  >
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                        {String(step.order).padStart(2, '0')}
                      </span>
                      <h3
                        className={cn(
                          'text-xs font-semibold',
                          done ? 'text-muted-foreground line-through' : 'text-foreground',
                        )}
                      >
                        {step.title}
                      </h3>
                      {step.badge && (
                        <span className="rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {step.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {step.summary}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="xs"
                        variant={done ? 'secondary' : 'default'}
                        onClick={() => void handleCopyPrompt(step.title, step.prompt)}
                      >
                        <Copy className="h-3 w-3" />
                        <span>Salin Prompt</span>
                      </Button>

                      <button
                        type="button"
                        onClick={() => toggleExpand(step.id)}
                        aria-expanded={expanded}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {expanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <span>{expanded ? 'Sembunyikan prompt' : 'Lihat isi prompt'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-border/70 px-3.5 pb-3.5 pt-2.5">
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
                      {step.prompt}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3">
          {isActive ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearStackMigration}
              className="text-muted-foreground hover:text-foreground"
            >
              Tandai migrasi selesai
            </Button>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Menyalin prompt akan mengaktifkan pelacak progres otomatis.
            </span>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setMigrationModalOpen(false)}>
            Tutup
          </Button>
        </footer>
      </div>
    </div>
  );
}
