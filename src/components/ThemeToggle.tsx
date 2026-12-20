import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/store/useThemeStore';
import { Button } from '@/components/ui/button';

interface ThemeToggleProps {
  compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { theme, setTheme } = useThemeStore();

  if (compact) {
    const isDark = theme === 'dark';
    const nextLabel = isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
        aria-label={nextLabel}
        title={nextLabel}
        className="h-8 w-8 shrink-0"
      >
        {isDark ? (
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        )}
      </Button>
    );
  }

  return (
    <div
      className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
      role="group"
      aria-label="Pilih tema tampilan aplikasi"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={theme === 'light'}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer',
          theme === 'light'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
        title="Mode Terang"
      >
        <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
        <span>Terang</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={theme === 'dark'}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer',
          theme === 'dark'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
        title="Mode Gelap"
      >
        <Moon className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
        <span>Gelap</span>
      </button>
    </div>
  );
}
