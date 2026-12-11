import type { ProjectPrd } from './types';

export const STATIC_STACK_PRESET = 'Static (HTML + CSS + JS)';

export const TECH_STACK_PRESETS = [
  STATIC_STACK_PRESET,
  'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
  'React (Vite) + Express + PostgreSQL (Drizzle)',
  'Laravel + Blade/Inertia + MySQL',
  'FastAPI (Python) + React + SQLite/PostgreSQL',
  'Kustom (tulis catatan di samping)',
] as const;

export function isStaticStack(
  input: Pick<ProjectPrd, 'techStackPreset'> | string | undefined,
): boolean {
  const preset = typeof input === 'string' ? input : (input?.techStackPreset ?? '');
  const normalized = preset.trim().toLowerCase();
  return normalized === STATIC_STACK_PRESET.toLowerCase() || normalized.startsWith('static (html');
}
