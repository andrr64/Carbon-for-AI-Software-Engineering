import { describe, expect, it } from 'vitest';
import {
  COLOR_SCALE_LEVELS,
  generateColorScale,
  generateDesignSystemMarkdown,
  getColorLightness,
  getContrastRatio,
  getContrastTextColor,
  normalizeHexColor,
  normalizeUiDesignSystem,
  resolveDesignTokens,
} from '../src/shared/designSystem';
import type { VcmProject } from '../src/shared/types';

function makeDesignProject(overrides?: Partial<VcmProject['prd']>): VcmProject {
  return {
    version: 1,
    createdAt: '2026-12-11T00:00:00Z',
    updatedAt: '2026-12-11T00:00:00Z',
    prd: {
      projectName: 'DesignTestApp',
      description: 'Sample app for design system rules',
      language: 'id',
      techStackPreset: 'Next.js + Tailwind',
      techStackCustom: '',
      visualTheme: {
        primaryColor: '#4f46e5',
        style: 'Clean Corporate Dashboard',
        mode: 'both',
        notes: 'High legibility KPI cards',
      },
      roles: [],
      ...overrides,
    },
    nodes: [],
    edges: [],
  };
}

describe('designSystem engine', () => {
  it('normalizes 3-digit, 6-digit, and invalid hex colors safely', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('2563EB')).toBe('#2563eb');
    expect(normalizeHexColor('not-a-color', '#059669')).toBe('#059669');
  });

  it('generates a complete 50-950 color scale with monotonically decreasing lightness', () => {
    const scale = generateColorScale('#2563eb');
    expect(Object.keys(scale)).toEqual([...COLOR_SCALE_LEVELS]);

    let previousLightness = 101;
    for (const level of COLOR_SCALE_LEVELS) {
      expect(scale[level]).toMatch(/^#[0-9a-f]{6}$/);
      const lightness = getColorLightness(scale[level]);
      expect(lightness).toBeLessThan(previousLightness);
      previousLightness = lightness;
    }

    expect(getContrastTextColor(scale['600'])).toBe('#ffffff');
    expect(getContrastTextColor(scale['50'])).toBe('#09090b');
  });

  it('hydrates legacy visualTheme projects into UiDesignSystemRule', () => {
    const rule = normalizeUiDesignSystem(undefined, {
      primaryColor: '#059669',
      style: 'Playful & Friendly SaaS',
      mode: 'dark',
      notes: 'Rounded cards',
    });

    expect(rule.templateId).toBe('playful-friendly');
    expect(rule.primaryColor).toBe('#059669');
    expect(rule.colorPresetId).toBe('emerald');
    expect(rule.mode).toBe('dark');
    expect(rule.iconLibrary).toBe('none');
    expect(rule.iconStyle).toBe('outline');
    expect(rule.notes).toBe('Rounded cards');
  });

  it('generates DESIGN_SYSTEM.md in Indonesian and English with color leveling, semantic tokens, and optional icon rules', () => {
    const projectOptionalIcons = makeDesignProject();
    const mdId = generateDesignSystemMarkdown(projectOptionalIcons);

    expect(mdId).toContain('# DESIGN SYSTEM: DesignTestApp');
    expect(mdId).toContain('Clean Corporate Dashboard');
    expect(mdId).toContain('--color-primary-50');
    expect(mdId).toContain('--color-primary-600');
    expect(mdId).toContain('--color-primary-950');
    expect(mdId).toContain('Token Semantik — Light Mode');
    expect(mdId).toContain('Token Semantik — Dark Mode');
    expect(mdId).toContain('Opsional / Tidak dikunci pada library tertentu');

    const projectWithLucide = makeDesignProject({
      language: 'en',
      uiDesignSystem: {
        templateId: 'neo-brutalist',
        primaryColor: '#e11d48',
        colorPresetId: 'rose',
        mode: 'light',
        iconLibrary: 'lucide',
        iconStyle: 'duotone',
        notes: 'Sharp edges everywhere',
      },
    });
    const mdEn = generateDesignSystemMarkdown(projectWithLucide);

    expect(mdEn).toContain('Neo-Brutalist Bold');
    expect(mdEn).toContain('Primary Color Leveling');
    expect(mdEn).toContain('Semantic Tokens — Light Mode');
    expect(mdEn).not.toContain('Semantic Tokens — Dark Mode');
    expect(mdEn).toContain('**Selected Icon Library:** **Lucide Icons** (`lucide`)');
    expect(mdEn).toContain('`duotone`');
    expect(mdEn).toContain('Sharp edges everywhere');
  });

  it('guarantees WCAG AA contrast for bright primaries (yellow/cyan) and muted text', () => {
    for (const brightHex of ['#eab308', '#06b6d4', '#84cc16']) {
      const rule = normalizeUiDesignSystem({
        templateId: 'minimal-saas',
        primaryColor: brightHex,
        mode: 'both',
      });
      const tokens = resolveDesignTokens(rule);
      expect(getContrastRatio(tokens.semanticLight.primarySubtleText, tokens.semanticLight.primarySubtle)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(tokens.semanticLight.textMuted, tokens.semanticLight.bgMuted)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(tokens.semanticLight.onPrimary, tokens.semanticLight.primaryDefault)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(tokens.semanticDark.primarySubtleText, tokens.semanticDark.primarySubtle)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(tokens.semanticDark.textMuted, tokens.semanticDark.bgMuted)).toBeGreaterThanOrEqual(4.5);
    }

    // Bright yellow button background directly gets dark text, never unreadable white
    expect(getContrastTextColor('#eab308')).toBe('#09090b');
    expect(getContrastTextColor('#06b6d4')).toBe('#09090b');
    expect(getContrastTextColor('#2563eb')).toBe('#ffffff');
  });
});
