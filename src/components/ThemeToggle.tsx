import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/store/useThemeStore';

export function ThemeToggle() {
  const { theme, setTheme } = useThemeStore();

  return (
    <div
      className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
      role="group"
      aria-label="Pilih tema tampilan aplikasi"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer',
          theme === 'light'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
        title="Mode Terang"
      >
        <Sun className="h-3.5 w-3.5 text-amber-500" />
        <span>Terang</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer',
          theme === 'dark'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
        title="Mode Gelap"
      >
        <Moon className="h-3.5 w-3.5 text-indigo-400" />
        <span>Gelap</span>
      </button>
    </div>
  );
}
