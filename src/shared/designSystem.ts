import type {
  ColorScale,
  ColorScaleLevel,
  DesignTemplateId,
  IconLibraryId,
  IconStyleVariant,
  ProjectPrd,
  UiDesignSystemRule,
  VcmProject,
} from './types';

export const COLOR_SCALE_LEVELS: readonly ColorScaleLevel[] = [
  '50',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  '950',
] as const;

export type NeutralFamily = 'slate' | 'zinc' | 'stone';

export interface ColorPalettePreset {
  id: string;
  name: string;
  hex: string;
  hintId: string;
  hintEn: string;
}

export const COLOR_PALETTE_PRESETS: readonly ColorPalettePreset[] = [
  { id: 'blue', name: 'Cobalt Blue', hex: '#2563eb', hintId: 'SaaS & produktivitas', hintEn: 'SaaS & productivity' },
  { id: 'indigo', name: 'Electric Indigo', hex: '#4f46e5', hintId: 'Dashboard & AI tools', hintEn: 'Dashboards & AI tools' },
  { id: 'emerald', name: 'Emerald Green', hex: '#059669', hintId: 'Finansial & operasional', hintEn: 'Fintech & operations' },
  { id: 'teal', name: 'Ocean Teal', hex: '#0d9488', hintId: 'Kesehatan & analitik', hintEn: 'Healthcare & analytics' },
  { id: 'rose', name: 'Crimson Rose', hex: '#e11d48', hintId: 'Kreator & commerce', hintEn: 'Creator & commerce' },
  { id: 'amber', name: 'Warm Amber', hex: '#d97706', hintId: 'Kuliner & marketplace', hintEn: 'Food & marketplace' },
  { id: 'violet', name: 'Royal Violet', hex: '#7c3aed', hintId: 'Kreatif & edukasi', hintEn: 'Creative & edtech' },
  { id: 'zinc', name: 'Graphite Zinc', hex: '#18181b', hintId: 'Monokrom & developer', hintEn: 'Monochrome & dev tools' },
];

export const NEUTRAL_SCALES: Record<NeutralFamily, ColorScale> = {
  slate: {
    '50': '#f8fafc',
    '100': '#f1f5f9',
    '200': '#e2e8f0',
    '300': '#cbd5e1',
    '400': '#94a3b8',
    '500': '#64748b',
    '600': '#475569',
    '700': '#334155',
    '800': '#1e293b',
    '900': '#0f172a',
    '950': '#020617',
  },
  zinc: {
    '50': '#fafafa',
    '100': '#f4f4f5',
    '200': '#e4e4e7',
    '300': '#d4d4d8',
    '400': '#a1a1aa',
    '500': '#71717a',
    '600': '#52525b',
    '700': '#3f3f46',
    '800': '#27272a',
    '900': '#18181b',
    '950': '#09090b',
  },
  stone: {
    '50': '#fafaf9',
    '100': '#f5f5f4',
    '200': '#e7e5e4',
    '300': '#d6d3d1',
    '400': '#a8a29e',
    '500': '#78716c',
    '600': '#57534e',
    '700': '#44403c',
    '800': '#292524',
    '900': '#1c1917',
    '950': '#0c0a09',
  },
};

export interface StatusColorTokens {
  light: { bg: string; border: string; solid: string; text: string };
  dark: { bg: string; border: string; solid: string; text: string };
}

export const SEMANTIC_STATUS_COLORS: Record<'success' | 'warning' | 'danger' | 'info', StatusColorTokens> = {
  success: {
    light: { bg: '#ecfdf5', border: '#a7f3d0', solid: '#059669', text: '#065f46' },
    dark: { bg: '#052e16', border: '#166534', solid: '#10b981', text: '#6ee7b7' },
  },
  warning: {
    light: { bg: '#fffbeb', border: '#fde68a', solid: '#d97706', text: '#92400e' },
    dark: { bg: '#451a03', border: '#92400e', solid: '#f59e0b', text: '#fcd34d' },
  },
  danger: {
    light: { bg: '#fff1f2', border: '#fecdd3', solid: '#e11d48', text: '#9f1239' },
    dark: { bg: '#4c0519', border: '#9f1239', solid: '#f43f5e', text: '#fda4af' },
  },
  info: {
    light: { bg: '#eff6ff', border: '#bfdbfe', solid: '#2563eb', text: '#1e40af' },
    dark: { bg: '#172554', border: '#1e40af', solid: '#3b82f6', text: '#93c5fd' },
  },
};

export interface DesignTemplateDefinition {
  id: DesignTemplateId;
  name: string;
  taglineId: string;
  taglineEn: string;
  neutralFamily: NeutralFamily;
  defaultColor: string;
  typography: {
    headingFont: string;
    bodyFont: string;
    monoFont: string;
    scaleRuleId: string;
    scaleRuleEn: string;
  };
  layout: {
    density: string;
    spacingUnit: string;
    containerMaxWidth: string;
    gridRule: string;
  };
  surface: {
    radiusSm: string;
    radiusMd: string;
    radiusLg: string;
    borderWidth: string;
    borderStyle: string;
    shadowSm: string;
    shadowMd: string;
    surfaceRuleId: string;
    surfaceRuleEn: string;
  };
  components: {
    button: string;
    input: string;
    card: string;
    table: string;
    badge: string;
  };
  preview: {
    radiusPx: number;
    borderPx: number;
    hardShadow: boolean;
    glass: boolean;
    serifHeading: boolean;
  };
}

export const DESIGN_SYSTEM_TEMPLATES: readonly DesignTemplateDefinition[] = [
  {
    id: 'minimal-saas',
    name: 'Modern Minimalist',
    taglineId: 'Bersih, lega, fokus konten dengan garis tipis & radius halus.',
    taglineEn: 'Clean, airy, content-first with subtle hairlines & smooth radii.',
    neutralFamily: 'zinc',
    defaultColor: '#2563eb',
    typography: {
      headingFont: 'Inter, Plus Jakarta Sans, system-ui, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 28–32px (semibold, tracking -0.02em), H2 20px, Body 14–15px, Caption 12px.',
      scaleRuleEn: 'H1 28–32px (semibold, tracking -0.02em), H2 20px, Body 14–15px, Caption 12px.',
    },
    layout: {
      density: 'Balanced / Spacious',
      spacingUnit: '4px base grid (padding card 20–24px, section gap 24px)',
      containerMaxWidth: '1280px',
      gridRule: '12-column responsive grid, 16px–24px gutter',
    },
    surface: {
      radiusSm: '6px',
      radiusMd: '10px',
      radiusLg: '14px',
      borderWidth: '1px',
      borderStyle: 'solid',
      shadowSm: '0 1px 2px rgba(0,0,0,0.04)',
      shadowMd: '0 4px 16px rgba(0,0,0,0.06)',
      surfaceRuleId: 'Pisahkan layer memakai kontras surface tipis + border 1px, hindari bayangan berat.',
      surfaceRuleEn: 'Separate layers with subtle surface contrast + 1px hairline borders; avoid heavy shadows.',
    },
    components: {
      button: 'Height 36–40px, radius 8px, font-medium 14px, primary solid (600/hover 700), subtle outline secondary.',
      input: 'Height 38px, radius 8px, 1px default border, focus ring 2px primary-500/25.',
      card: 'Surface level-1 with 1px subtle border, radius 12px, padding 20px, minimal shadow.',
      table: 'Clean row dividers, 44px row height, muted header uppercase 11px, hover row highlight.',
      badge: 'Pill/rounded-md 6px, primary-50 bg + primary-700 text (light) / primary-950 + primary-300 (dark).',
    },
    preview: { radiusPx: 8, borderPx: 1, hardShadow: false, glass: false, serifHeading: false },
  },
  {
    id: 'corporate-clean',
    name: 'Clean Corporate Dashboard',
    taglineId: 'Padat informasi, terstruktur, presisi untuk ERP/admin/operasional.',
    taglineEn: 'Information-dense, structured precision for ERP, admin & operations.',
    neutralFamily: 'slate',
    defaultColor: '#4f46e5',
    typography: {
      headingFont: 'Plus Jakarta Sans, Inter, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 24px (bold), H2 18px (semibold), Body 13–14px, Tabular numbers wajib untuk angka/uang.',
      scaleRuleEn: 'H1 24px (bold), H2 18px (semibold), Body 13–14px, tabular-nums enforced for KPI & currency.',
    },
    layout: {
      density: 'Compact / Data-Dense',
      spacingUnit: '4px base grid (padding card 16px, gap 16px)',
      containerMaxWidth: '1440px',
      gridRule: 'Fluid workspace grid (240px sidebar ONLY on Page Bounded Contexts that enable a Sidebar shell in ARCHITECTURE.md), 16px gutter',
    },
    surface: {
      radiusSm: '4px',
      radiusMd: '6px',
      radiusLg: '8px',
      borderWidth: '1px',
      borderStyle: 'solid',
      shadowSm: '0 1px 2px rgba(15,23,42,0.05)',
      shadowMd: '0 2px 8px rgba(15,23,42,0.08)',
      surfaceRuleId: 'Struktur tegas dengan radius kecil (6px) dan hierarchy header-toolbar yang jelas.',
      surfaceRuleEn: 'Crisp structure with tight 6px radii and clear toolbar/panel hierarchy.',
    },
    components: {
      button: 'Height 34–36px, radius 6px, crisp labels, explicit icon + text alignment.',
      input: 'Height 34–36px, radius 6px, high-legibility label above input, inline validation message.',
      card: 'Surface level-1 with 1px slate border, radius 8px, compact header with action slot.',
      table: 'Compact 38px rows, sticky header, zebra or hover tint, right-aligned numeric columns.',
      badge: 'Rounded 4px rectangular tag with 1px semantic border for clear status scanning.',
    },
    preview: { radiusPx: 4, borderPx: 1, hardShadow: false, glass: false, serifHeading: false },
  },
  {
    id: 'playful-friendly',
    name: 'Playful & Friendly SaaS',
    taglineId: 'Hangat, membulat, dan ramah untuk produk konsumen atau edukasi.',
    taglineEn: 'Warm, rounded, and inviting for consumer apps and edtech.',
    neutralFamily: 'stone',
    defaultColor: '#059669',
    typography: {
      headingFont: 'Plus Jakarta Sans, Nunito, system-ui, sans-serif',
      bodyFont: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 32–36px (bold), H2 22px (bold), Body 15px (line-height 1.6), micro-copy ramah.',
      scaleRuleEn: 'H1 32–36px (bold), H2 22px (bold), Body 15px (1.6 line-height), approachable microcopy.',
    },
    layout: {
      density: 'Relaxed / Breathing Room',
      spacingUnit: '4px base grid (padding card 24px, section gap 28px)',
      containerMaxWidth: '1200px',
      gridRule: 'Responsive bento-style cards, 20–24px gutter',
    },
    surface: {
      radiusSm: '10px',
      radiusMd: '16px',
      radiusLg: '22px',
      borderWidth: '1.5px',
      borderStyle: 'solid',
      shadowSm: '0 2px 6px rgba(0,0,0,0.05)',
      shadowMd: '0 10px 24px rgba(0,0,0,0.07)',
      surfaceRuleId: 'Sudut membulat (16–22px), aksen tint primary-50/100 lembut, hover lift halus.',
      surfaceRuleEn: 'Generous rounded corners (16–22px), soft primary-50/100 tints, gentle hover lift.',
    },
    components: {
      button: 'Height 42px, pill or 12px radius, font-semibold, tactile active press scale(0.98).',
      input: 'Height 42px, radius 12px, soft filled or 1.5px border, friendly placeholder.',
      card: 'Radius 18–22px, 1.5px soft border, generous internal whitespace (24px).',
      table: 'Rounded card wrapper, comfortable 48px rows, avatar + pill status chips.',
      badge: 'Full pill (9999px) with cheerful primary-100 / semantic tinted fill.',
    },
    preview: { radiusPx: 14, borderPx: 1, hardShadow: false, glass: false, serifHeading: false },
  },
  {
    id: 'neo-brutalist',
    name: 'Neo-Brutalist Bold',
    taglineId: 'Garis tegas 2px, kontras tinggi, dan bayangan solid tanpa blur.',
    taglineEn: 'Crisp 2px borders, high contrast, and hard offset shadows without blur.',
    neutralFamily: 'zinc',
    defaultColor: '#e11d48',
    typography: {
      headingFont: 'Space Grotesk, Syne, system-ui, sans-serif',
      bodyFont: 'Space Grotesk, Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 34px (extrabold, uppercase/tight), H2 22px (bold), Body 14–15px (medium).',
      scaleRuleEn: 'H1 34px (extrabold, tight tracking), H2 22px (bold), Body 14–15px (medium).',
    },
    layout: {
      density: 'Structured Grid',
      spacingUnit: '4px base grid (padding card 20px, crisp grid dividers)',
      containerMaxWidth: '1280px',
      gridRule: 'Asymmetric or strict modular blocks with 16–20px gap',
    },
    surface: {
      radiusSm: '0px',
      radiusMd: '4px',
      radiusLg: '6px',
      borderWidth: '2px',
      borderStyle: 'solid',
      shadowSm: '3px 3px 0px #09090b',
      shadowMd: '5px 5px 0px #09090b',
      surfaceRuleId: 'Border 2px solid kontras tinggi + hard offset shadow tanpa blur (0px blur).',
      surfaceRuleEn: 'High-contrast 2px solid borders + hard offset shadows (zero blur).',
    },
    components: {
      button: 'Height 40px, radius 4px, 2px solid border, 3px hard shadow, translate(+2px,+2px) on active.',
      input: 'Height 40px, radius 4px, 2px solid border, solid focus shift without soft glow.',
      card: 'Radius 6px, 2px solid border, 4px hard shadow, bold header divider.',
      table: '2px outer border, 1.5px cell grid lines, bold uppercase headers.',
      badge: 'Sharp 2px border rectangular tag with vibrant primary-400/500 or semantic fill.',
    },
    preview: { radiusPx: 2, borderPx: 2, hardShadow: true, glass: false, serifHeading: false },
  },
  {
    id: 'glass-modern',
    name: 'Modern Glass & AI',
    taglineId: 'Permukaan transparan dengan efek blur dan garis tepi tipis.',
    taglineEn: 'Translucent surfaces with subtle blur and thin borders.',
    neutralFamily: 'slate',
    defaultColor: '#7c3aed',
    typography: {
      headingFont: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 30px (semibold), H2 20px (medium), Body 14px, label halus tracking +0.02em.',
      scaleRuleEn: 'H1 30px (semibold), H2 20px (medium), Body 14px, crisp tracked micro-labels.',
    },
    layout: {
      density: 'Balanced / Floating Panels',
      spacingUnit: '4px base grid (padding panel 20px, gap 20px)',
      containerMaxWidth: '1320px',
      gridRule: 'Floating layered panels over subtle ambient canvas tint',
    },
    surface: {
      radiusSm: '8px',
      radiusMd: '14px',
      radiusLg: '20px',
      borderWidth: '1px',
      borderStyle: 'solid',
      shadowSm: '0 4px 14px rgba(0,0,0,0.08)',
      shadowMd: '0 12px 32px rgba(0,0,0,0.14)',
      surfaceRuleId: 'Gunakan backdrop-blur(12px), opacity surface 75–85%, dan border highlight tipis 1px.',
      surfaceRuleEn: 'Use backdrop-blur(12px), 75–85% translucent surface fill, and 1px luminous border.',
    },
    components: {
      button: 'Height 38px, radius 10px, primary-600 with subtle inner top highlight, glass secondary.',
      input: 'Height 38px, radius 10px, translucent surface, crisp focus ring primary-400/40.',
      card: 'Glass panel (bg-surface/80 + backdrop-blur-md), radius 16px, 1px translucent border.',
      table: 'Glass container, subtle hairline row borders, glowing active/selected row tint.',
      badge: 'Semi-transparent tinted chip (primary-500/15) with primary-600/300 text.',
    },
    preview: { radiusPx: 12, borderPx: 1, hardShadow: false, glass: true, serifHeading: false },
  },
  {
    id: 'editorial-warm',
    name: 'Warm Editorial / Commerce',
    taglineId: 'Tipografi serif elegan + nuansa batu hangat untuk brand & katalog.',
    taglineEn: 'Refined serif headings + warm stone neutrals for brands & storefronts.',
    neutralFamily: 'stone',
    defaultColor: '#d97706',
    typography: {
      headingFont: 'Playfair Display, Fraunces, Georgia, serif',
      bodyFont: 'Inter, DM Sans, system-ui, sans-serif',
      monoFont: 'JetBrains Mono, ui-monospace, monospace',
      scaleRuleId: 'H1 34–40px Serif (medium/semibold), H2 24px Serif, Body 15px Sans-serif bersih.',
      scaleRuleEn: 'H1 34–40px Serif (medium/semibold), H2 24px Serif, Body 15px clean Sans-serif.',
    },
    layout: {
      density: 'Editorial / Generous Whitespace',
      spacingUnit: '4px base grid (padding 24–32px, generous vertical rhythm)',
      containerMaxWidth: '1240px',
      gridRule: 'Editorial split grid & spacious product/content cards, 24px gutter',
    },
    surface: {
      radiusSm: '4px',
      radiusMd: '8px',
      radiusLg: '12px',
      borderWidth: '1px',
      borderStyle: 'solid',
      shadowSm: '0 1px 3px rgba(28,25,23,0.04)',
      shadowMd: '0 8px 24px rgba(28,25,23,0.06)',
      surfaceRuleId: 'Surface hangat (stone-50/100) dengan divider tipis, biarkan tipografi & foto menonjol.',
      surfaceRuleEn: 'Warm stone surfaces with delicate dividers; let typography & imagery breathe.',
    },
    components: {
      button: 'Height 42px, radius 6px, refined tracking, high-contrast primary or minimal hairline outline.',
      input: 'Height 42px, radius 6px, warm border, subtle focus transition.',
      card: 'Warm surface with 1px stone-200/800 border, radius 10px, spacious padding.',
      table: 'Minimal horizontal rules only (no vertical borders), airy 48px rows.',
      badge: 'Subtle uppercase tracked tag (11px) in warm stone or muted primary-50/950 tint.',
    },
    preview: { radiusPx: 6, borderPx: 1, hardShadow: false, glass: false, serifHeading: true },
  },
];

export interface IconLibraryPreset {
  id: IconLibraryId;
  name: string;
  packageHint: string;
  strokeRule: string;
  sizeScale: string;
  descId: string;
  descEn: string;
}

export const ICON_LIBRARY_PRESETS: readonly IconLibraryPreset[] = [
  {
    id: 'none',
    name: 'Opsional (Bebas)',
    packageHint: 'Tidak dikunci. AI bebas memilih paket ikon yang sesuai dengan tech stack.',
    strokeRule: 'Konsisten 1.5px–2px stroke atau gaya seragam di seluruh halaman.',
    sizeScale: '16px inline, 20px tombol/navigasi, 24px header/empty state',
    descId: 'Biarkan AI memilih icon pack terbaik sesuai tech stack, atau tambahkan nanti.',
    descEn: 'Let AI choose the best-fit icon library for the stack, or skip strict icon rules.',
  },
  {
    id: 'lucide',
    name: 'Lucide Icons',
    packageHint: 'lucide-react / lucide-vue-next / lucide',
    strokeRule: '2px stroke (1.75px untuk ukuran >=24px), round caps & joins.',
    sizeScale: '14px badge, 16px inline/input, 18–20px button/nav, 24–32px empty state',
    descId: 'Standar modern Tailwind & shadcn/ui, ringan dan seragam.',
    descEn: 'Modern Tailwind & shadcn/ui standard, crisp and uniform.',
  },
  {
    id: 'phosphor',
    name: 'Phosphor Icons',
    packageHint: '@phosphor-icons/react / @phosphor-icons/web',
    strokeRule: 'Mendukung weight regular, bold, fill, dan duotone secara konsisten.',
    sizeScale: '16px inline, 20px button/nav, 24px card header, 32px feature highlight',
    descId: 'Ekspresif & fleksibel dengan dukungan duotone dan solid.',
    descEn: 'Expressive & versatile with native duotone and solid weights.',
  },
  {
    id: 'heroicons',
    name: 'Heroicons',
    packageHint: '@heroicons/react (20/solid, 24/outline, 24/solid)',
    strokeRule: '1.5px clean geometric outline (24px) atau micro 16/20px solid.',
    sizeScale: '16px micro, 20px mini/button, 24px nav & section header',
    descId: 'Resmi dari tim Tailwind CSS, geometris dan sangat rapi.',
    descEn: 'Official Tailwind CSS companion icons, clean and geometric.',
  },
  {
    id: 'tabler',
    name: 'Tabler Icons',
    packageHint: '@tabler/icons-react / @tabler/icons-webfont',
    strokeRule: '2px atau 1.75px stroke presisi, sangat lengkap untuk dashboard & ERP.',
    sizeScale: '16px table action, 18–20px sidebar/toolbar, 24px KPI card',
    descId: 'Ribuan ikon teknis & bisnis untuk aplikasi dashboard padat data.',
    descEn: 'Extensive technical & business icon set ideal for data-rich dashboards.',
  },
  {
    id: 'material-symbols',
    name: 'Material Symbols',
    packageHint: 'material-symbols (Rounded / Outlined variable font)',
    strokeRule: 'Weight 400 default, optical size 20–24, fill=0 (outline) / fill=1 (active).',
    sizeScale: '18px dense UI, 20px action, 24px standard, 32–40px hero/empty',
    descId: 'Sistem ikon Google yang fleksibel dengan variable axis.',
    descEn: 'Google variable-axis icon system with clean optical scaling.',
  },
];

// --- Color Math Helpers ---

export function normalizeHexColor(input: string, fallback = '#2563eb'): string {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  const fb = fallback.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(fb)) return `#${fb.toLowerCase()}`;
  return '#2563eb';
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;

  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  if (sn === 0) {
    const val = Math.round(ln * 255)
      .toString(16)
      .padStart(2, '0');
    return `#${val}${val}${val}`;
  }

  const hue2rgb = (p: number, q: number, t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const r = Math.round(hue2rgb(p, q, hn + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, hn) * 255);
  const b = Math.round(hue2rgb(p, q, hn - 1 / 3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

const SCALE_TARGET_LIGHTNESS: Record<ColorScaleLevel, number> = {
  '50': 97,
  '100': 93,
  '200': 85,
  '300': 74,
  '400': 62,
  '500': 51,
  '600': 43,
  '700': 35,
  '800': 27,
  '900': 19,
  '950': 10,
};

const SCALE_SATURATION_FACTOR: Record<ColorScaleLevel, number> = {
  '50': 0.85,
  '100': 0.9,
  '200': 0.94,
  '300': 0.98,
  '400': 1.0,
  '500': 1.0,
  '600': 1.0,
  '700': 0.96,
  '800': 0.9,
  '900': 0.84,
  '950': 0.78,
};

export function generateColorScale(baseHex: string): ColorScale {
  const { r, g, b } = hexToRgb(baseHex);
  const { h, s } = rgbToHsl(r, g, b);
  const isNeutral = s < 6;

  const scale = {} as ColorScale;
  for (const level of COLOR_SCALE_LEVELS) {
    const targetL = SCALE_TARGET_LIGHTNESS[level];
    const targetS = isNeutral
      ? s
      : Math.min(96, Math.max(8, s * SCALE_SATURATION_FACTOR[level]));
    scale[level] = hslToHex(h, targetS, targetL);
  }
  return scale;
}

export function getColorLightness(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsl(r, g, b).l;
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function ensureContrastOnBackground(
  fgHex: string,
  bgHex: string,
  minRatio = 4.5,
): string {
  if (getContrastRatio(fgHex, bgHex) >= minRatio) {
    return normalizeHexColor(fgHex);
  }
  const { r, g, b } = hexToRgb(fgHex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const shouldDarken = getRelativeLuminance(bgHex) > 0.5;
  let candidateL = l;
  let bestHex = normalizeHexColor(fgHex);
  let bestRatio = getContrastRatio(bestHex, bgHex);

  for (let step = 0; step < 48; step += 1) {
    candidateL = shouldDarken
      ? Math.max(4, candidateL - 2)
      : Math.min(96, candidateL + 2);
    const candidateHex = hslToHex(h, s, candidateL);
    const ratio = getContrastRatio(candidateHex, bgHex);
    if (ratio >= minRatio) {
      return candidateHex;
    }
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestHex = candidateHex;
    }
    if (candidateL === 4 || candidateL === 96) break;
  }

  return bestHex;
}

export function getContrastTextColor(hex: string): '#ffffff' | '#09090b' {
  const whiteRatio = getContrastRatio('#ffffff', hex);
  const darkRatio = getContrastRatio('#09090b', hex);
  if (whiteRatio >= 4.5) return '#ffffff';
  return whiteRatio >= darkRatio ? '#ffffff' : '#09090b';
}

// --- Lookup & Normalization ---

export function getDesignTemplate(id?: string): DesignTemplateDefinition {
  return (
    DESIGN_SYSTEM_TEMPLATES.find((t) => t.id === id) ?? DESIGN_SYSTEM_TEMPLATES[0]
  );
}

export function getIconLibraryPreset(id?: string): IconLibraryPreset {
  return ICON_LIBRARY_PRESETS.find((i) => i.id === id) ?? ICON_LIBRARY_PRESETS[0];
}

function inferTemplateFromLegacyStyle(style?: string): DesignTemplateId {
  const lower = (style ?? '').toLowerCase();
  if (lower.includes('corporate') || lower.includes('erp')) return 'corporate-clean';
  if (lower.includes('playful') || lower.includes('friendly')) return 'playful-friendly';
  if (lower.includes('brutal')) return 'neo-brutalist';
  if (lower.includes('glass') || lower.includes('dark sleek')) return 'glass-modern';
  if (lower.includes('editorial') || lower.includes('warm') || lower.includes('commerce')) {
    return 'editorial-warm';
  }
  return 'minimal-saas';
}

export function normalizeUiDesignSystem(
  raw?: Partial<UiDesignSystemRule>,
  fallbackVisualTheme?: ProjectPrd['visualTheme'],
): UiDesignSystemRule {
  const templateId = raw?.templateId
    ? getDesignTemplate(raw.templateId).id
    : inferTemplateFromLegacyStyle(fallbackVisualTheme?.style);
  const template = getDesignTemplate(templateId);

  const primaryColor = normalizeHexColor(
    raw?.primaryColor || fallbackVisualTheme?.primaryColor || template.defaultColor,
    template.defaultColor,
  );

  const matchingPreset = COLOR_PALETTE_PRESETS.find(
    (p) => p.hex.toLowerCase() === primaryColor.toLowerCase(),
  );

  const mode = raw?.mode ?? fallbackVisualTheme?.mode ?? 'light';
  const iconLibrary: IconLibraryId = raw?.iconLibrary
    ? getIconLibraryPreset(raw.iconLibrary).id
    : 'none';
  const iconStyle: IconStyleVariant =
    raw?.iconStyle === 'solid' || raw?.iconStyle === 'duotone' ? raw.iconStyle : 'outline';
  const notes = raw?.notes ?? fallbackVisualTheme?.notes ?? '';

  return {
    templateId,
    primaryColor,
    colorPresetId: raw?.colorPresetId ?? matchingPreset?.id,
    mode,
    iconLibrary,
    iconStyle,
    notes,
  };
}

export interface SurfaceSemanticTokens {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgMuted: string;
  borderSubtle: string;
  borderDefault: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primaryDefault: string;
  primaryHover: string;
  primaryActive: string;
  primarySubtle: string;
  primarySubtleText: string;
  primaryBorder: string;
  onPrimary: '#ffffff' | '#09090b';
  focusRing: string;
}

export interface ResolvedDesignTokens {
  rule: UiDesignSystemRule;
  template: DesignTemplateDefinition;
  iconPreset: IconLibraryPreset;
  primaryScale: ColorScale;
  neutralScale: ColorScale;
  semanticLight: SurfaceSemanticTokens;
  semanticDark: SurfaceSemanticTokens;
  statusColors: typeof SEMANTIC_STATUS_COLORS;
}

export function resolveDesignTokens(rule: UiDesignSystemRule): ResolvedDesignTokens {
  const template = getDesignTemplate(rule.templateId);
  const iconPreset = getIconLibraryPreset(rule.iconLibrary);
  const primaryScale = generateColorScale(rule.primaryColor);
  const neutralScale = NEUTRAL_SCALES[template.neutralFamily];

  const lightPrimaryDefault = ensureContrastOnBackground(primaryScale['600'], '#ffffff', 3.0);
  const semanticLight: SurfaceSemanticTokens = {
    bgCanvas: neutralScale['50'],
    bgSurface: '#ffffff',
    bgElevated: '#ffffff',
    bgMuted: neutralScale['100'],
    borderSubtle: neutralScale['200'],
    borderDefault: neutralScale['300'],
    borderStrong: neutralScale['400'],
    textPrimary: neutralScale['950'],
    textSecondary: neutralScale['700'],
    textMuted: ensureContrastOnBackground(neutralScale['500'], neutralScale['100'], 4.5),
    primaryDefault: lightPrimaryDefault,
    primaryHover: ensureContrastOnBackground(primaryScale['700'], '#ffffff', 3.5),
    primaryActive: ensureContrastOnBackground(primaryScale['800'], '#ffffff', 4.5),
    primarySubtle: primaryScale['50'],
    primarySubtleText: ensureContrastOnBackground(primaryScale['700'], primaryScale['50'], 4.5),
    primaryBorder: primaryScale['200'],
    onPrimary: getContrastTextColor(lightPrimaryDefault),
    focusRing: ensureContrastOnBackground(primaryScale['500'], '#ffffff', 3.0),
  };

  const darkPrimaryDefault = ensureContrastOnBackground(primaryScale['500'], neutralScale['900'], 3.0);
  const semanticDark: SurfaceSemanticTokens = {
    bgCanvas: neutralScale['950'],
    bgSurface: neutralScale['900'],
    bgElevated: neutralScale['800'],
    bgMuted: neutralScale['800'],
    borderSubtle: neutralScale['800'],
    borderDefault: neutralScale['700'],
    borderStrong: neutralScale['600'],
    textPrimary: neutralScale['50'],
    textSecondary: neutralScale['300'],
    textMuted: ensureContrastOnBackground(neutralScale['400'], neutralScale['800'], 4.5),
    primaryDefault: darkPrimaryDefault,
    primaryHover: ensureContrastOnBackground(primaryScale['400'], neutralScale['900'], 3.5),
    primaryActive: ensureContrastOnBackground(primaryScale['300'], neutralScale['900'], 4.5),
    primarySubtle: primaryScale['950'],
    primarySubtleText: ensureContrastOnBackground(primaryScale['300'], primaryScale['950'], 4.5),
    primaryBorder: primaryScale['800'],
    onPrimary: getContrastTextColor(darkPrimaryDefault),
    focusRing: ensureContrastOnBackground(primaryScale['400'], neutralScale['900'], 3.0),
  };

  return {
    rule,
    template,
    iconPreset,
    primaryScale,
    neutralScale,
    semanticLight,
    semanticDark,
    statusColors: SEMANTIC_STATUS_COLORS,
  };
}

// --- Level Role Descriptions ---

const SCALE_LEVEL_ROLES: Record<ColorScaleLevel, { id: string; en: string }> = {
  '50': { id: 'Tint background paling lembut (badge bg, banner info)', en: 'Subtlest background tint (badge fill, highlight banner)' },
  '100': { id: 'Surface hover ringan, chip aktif, soft container', en: 'Soft hover surface, active chip fill, gentle container' },
  '200': { id: 'Border halus komponen aksen & divider aktif', en: 'Subtle accent border & active state divider' },
  '300': { id: 'Border fokus sekunder, teks aksen pada Dark Mode', en: 'Secondary focus border, accent text on Dark Mode' },
  '400': { id: 'Aksen interaktif Dark Mode, icon aktif, hover dark', en: 'Dark Mode interactive accent, active icons, dark hover' },
  '500': { id: 'Aksen utama (focus ring, grafik, primary Dark Mode)', en: 'Core accent (focus ring, charts, Dark Mode primary CTA)' },
  '600': { id: 'Primary CTA utama (tombol utama, link, active tab Light Mode)', en: 'Main Primary CTA (buttons, active nav, links in Light Mode)' },
  '700': { id: 'Hover tombol utama & teks kontras di atas tint 50/100', en: 'Primary button hover & high-contrast text on 50/100 tints' },
  '800': { id: 'Active/pressed state & border kuat Dark Mode', en: 'Active/pressed button state & strong Dark Mode border' },
  '900': { id: 'Surface aksen gelap & heading beraksen kuat', en: 'Deep accent surface & high-emphasis tinted heading' },
  '950': { id: 'Tint latar paling gelap (badge/card aksen Dark Mode)', en: 'Deepest background tint (Dark Mode accent badge/surface)' },
};

function renderCssVariablesBlock(tokens: ResolvedDesignTokens): string {
  const lines: string[] = ['```css', ':root {'];
  for (const level of COLOR_SCALE_LEVELS) {
    lines.push(`  --color-primary-${level}: ${tokens.primaryScale[level]};`);
  }
  for (const level of COLOR_SCALE_LEVELS) {
    lines.push(`  --color-neutral-${level}: ${tokens.neutralScale[level]};`);
  }

  const includeLight = tokens.rule.mode === 'light' || tokens.rule.mode === 'both';
  const includeDark = tokens.rule.mode === 'dark' || tokens.rule.mode === 'both';
  const baseTokens = includeLight ? tokens.semanticLight : tokens.semanticDark;

  lines.push(
    `  --bg-canvas: ${baseTokens.bgCanvas};`,
    `  --bg-surface: ${baseTokens.bgSurface};`,
    `  --bg-elevated: ${baseTokens.bgElevated};`,
    `  --bg-muted: ${baseTokens.bgMuted};`,
    `  --border-subtle: ${baseTokens.borderSubtle};`,
    `  --border-default: ${baseTokens.borderDefault};`,
    `  --text-primary: ${baseTokens.textPrimary};`,
    `  --text-secondary: ${baseTokens.textSecondary};`,
    `  --text-muted: ${baseTokens.textMuted};`,
    `  --primary-default: ${baseTokens.primaryDefault};`,
    `  --primary-hover: ${baseTokens.primaryHover};`,
    `  --primary-subtle: ${baseTokens.primarySubtle};`,
    `  --primary-subtle-text: ${baseTokens.primarySubtleText};`,
    `  --primary-on: ${baseTokens.onPrimary};`,
    `  --radius-sm: ${tokens.template.surface.radiusSm};`,
    `  --radius-md: ${tokens.template.surface.radiusMd};`,
    `  --radius-lg: ${tokens.template.surface.radiusLg};`,
    '}',
  );

  if (includeLight && includeDark) {
    const d = tokens.semanticDark;
    lines.push(
      '',
      '.dark {',
      `  --bg-canvas: ${d.bgCanvas};`,
      `  --bg-surface: ${d.bgSurface};`,
      `  --bg-elevated: ${d.bgElevated};`,
      `  --bg-muted: ${d.bgMuted};`,
      `  --border-subtle: ${d.borderSubtle};`,
      `  --border-default: ${d.borderDefault};`,
      `  --text-primary: ${d.textPrimary};`,
      `  --text-secondary: ${d.textSecondary};`,
      `  --text-muted: ${d.textMuted};`,
      `  --primary-default: ${d.primaryDefault};`,
      `  --primary-hover: ${d.primaryHover};`,
      `  --primary-subtle: ${d.primarySubtle};`,
      `  --primary-subtle-text: ${d.primarySubtleText};`,
      `  --primary-on: ${d.onPrimary};`,
      '}',
    );
  }

  lines.push('```');
  return lines.join('\n');
}

export function generateDesignSystemMarkdown(project: VcmProject): string {
  const lang = project.prd.language;
  const rule = normalizeUiDesignSystem(project.prd.uiDesignSystem, project.prd.visualTheme);
  const tokens = resolveDesignTokens(rule);
  const { template, iconPreset, primaryScale, neutralScale, semanticLight, semanticDark, statusColors } = tokens;

  const includeLight = rule.mode === 'light' || rule.mode === 'both';
  const includeDark = rule.mode === 'dark' || rule.mode === 'both';

  const modeLabel =
    lang === 'id'
      ? rule.mode === 'dark'
        ? 'Gelap (Dark Mode)'
        : rule.mode === 'both'
          ? 'Terang & Gelap (Light + Dark Toggle)'
          : 'Terang (Light Mode)'
      : rule.mode === 'dark'
        ? 'Dark Mode'
        : rule.mode === 'both'
          ? 'Light & Dark Mode (Toggle)'
          : 'Light Mode';

  if (lang === 'id') {
    const lines: string[] = [
      `# DESIGN SYSTEM: ${project.prd.projectName || 'Proyek Tanpa Nama'}`,
      '',
      '> Spesifikasi UI System Design Rule digenerate otomatis oleh **Carbon** (Sinkronisasi 1 Arah).',
      '> AI Coding Agent **WAJIB** menggunakan token warna, leveling, tipografi, komponen, dan aturan ikon di dokumen ini secara konsisten di seluruh halaman.',
      '',
      '## 1. Template Desain & Prinsip Utama',
      `- **Template Desain:** ${template.name} (\`${template.id}\`)`,
      `- **Karakter Visual:** ${template.taglineId}`,
      `- **Mode Tema:** ${modeLabel}`,
      `- **Warna Utama (Base):** \`${rule.primaryColor}\``,
      `- **Skala Netral:** \`${template.neutralFamily}\``,
      '',
      '## 2. Leveling Warna Utama (`50` – `950`)',
      'Gunakan skala 11 level ini agar hirarki tombol, hover, tint latar, border, dan teks tetap konsisten:',
      '',
      '| Level | HEX | Token CSS | Peran & Penggunaan |',
      '| :---: | :--- | :--- | :--- |',
    ];

    for (const level of COLOR_SCALE_LEVELS) {
      lines.push(
        `| \`${level}\` | \`${primaryScale[level]}\` | \`--color-primary-${level}\` | ${SCALE_LEVEL_ROLES[level].id} |`,
      );
    }

    lines.push(
      '',
      '## 3. Skala Netral & Token Semantik (Surface, Border, Text)',
      `- **Neutral Scale (\`${template.neutralFamily}\`):** ` +
        COLOR_SCALE_LEVELS.map((lvl) => `\`${lvl}:${neutralScale[lvl]}\``).join(' · '),
      '',
    );

    if (includeLight) {
      lines.push(
        '### Token Semantik — Light Mode (Level Surface L0–L3)',
        `- **L0 Canvas Background:** \`${semanticLight.bgCanvas}\` (\`--bg-canvas\`)`,
        `- **L1 Card / Panel Surface:** \`${semanticLight.bgSurface}\` (\`--bg-surface\`)`,
        `- **L2 Elevated / Popover / Modal:** \`${semanticLight.bgElevated}\` (\`--bg-elevated\`)`,
        `- **L3 Muted / Table Header / Input Fill:** \`${semanticLight.bgMuted}\` (\`--bg-muted\`)`,
        `- **Border (Subtle / Default / Strong):** \`${semanticLight.borderSubtle}\` / \`${semanticLight.borderDefault}\` / \`${semanticLight.borderStrong}\``,
        `- **Text Hierarchy (Primary / Secondary / Muted):** \`${semanticLight.textPrimary}\` / \`${semanticLight.textSecondary}\` / \`${semanticLight.textMuted}\``,
        `- **Primary Interactive (Default / Hover / Active / Subtle):** \`${semanticLight.primaryDefault}\` / \`${semanticLight.primaryHover}\` / \`${semanticLight.primaryActive}\` / \`${semanticLight.primarySubtle}\` (teks di atas tombol utama: \`${semanticLight.onPrimary}\`)`,
        '',
      );
    }

    if (includeDark) {
      lines.push(
        '### Token Semantik — Dark Mode (Level Surface L0–L3)',
        `- **L0 Canvas Background:** \`${semanticDark.bgCanvas}\` (\`--bg-canvas\`)`,
        `- **L1 Card / Panel Surface:** \`${semanticDark.bgSurface}\` (\`--bg-surface\`)`,
        `- **L2 Elevated / Popover / Modal:** \`${semanticDark.bgElevated}\` (\`--bg-elevated\`)`,
        `- **L3 Muted / Table Header / Input Fill:** \`${semanticDark.bgMuted}\` (\`--bg-muted\`)`,
        `- **Border (Subtle / Default / Strong):** \`${semanticDark.borderSubtle}\` / \`${semanticDark.borderDefault}\` / \`${semanticDark.borderStrong}\``,
        `- **Text Hierarchy (Primary / Secondary / Muted):** \`${semanticDark.textPrimary}\` / \`${semanticDark.textSecondary}\` / \`${semanticDark.textMuted}\``,
        `- **Primary Interactive (Default / Hover / Active / Subtle):** \`${semanticDark.primaryDefault}\` / \`${semanticDark.primaryHover}\` / \`${semanticDark.primaryActive}\` / \`${semanticDark.primarySubtle}\` (teks di atas tombol utama: \`${semanticDark.onPrimary}\`)`,
        '',
      );
    }

    lines.push(
      '### CSS Custom Properties Siap Pakai',
      renderCssVariablesBlock(tokens),
      '',
      '## 4. Warna Status Semantik',
      '| Status | Light (Bg / Border / Solid / Text) | Dark (Bg / Border / Solid / Text) |',
      '| :--- | :--- | :--- |',
      `| **Success** | \`${statusColors.success.light.bg}\` / \`${statusColors.success.light.border}\` / \`${statusColors.success.light.solid}\` / \`${statusColors.success.light.text}\` | \`${statusColors.success.dark.bg}\` / \`${statusColors.success.dark.border}\` / \`${statusColors.success.dark.solid}\` / \`${statusColors.success.dark.text}\` |`,
      `| **Warning** | \`${statusColors.warning.light.bg}\` / \`${statusColors.warning.light.border}\` / \`${statusColors.warning.light.solid}\` / \`${statusColors.warning.light.text}\` | \`${statusColors.warning.dark.bg}\` / \`${statusColors.warning.dark.border}\` / \`${statusColors.warning.dark.solid}\` / \`${statusColors.warning.dark.text}\` |`,
      `| **Danger** | \`${statusColors.danger.light.bg}\` / \`${statusColors.danger.light.border}\` / \`${statusColors.danger.light.solid}\` / \`${statusColors.danger.light.text}\` | \`${statusColors.danger.dark.bg}\` / \`${statusColors.danger.dark.border}\` / \`${statusColors.danger.dark.solid}\` / \`${statusColors.danger.dark.text}\` |`,
      `| **Info** | \`${statusColors.info.light.bg}\` / \`${statusColors.info.light.border}\` / \`${statusColors.info.light.solid}\` / \`${statusColors.info.light.text}\` | \`${statusColors.info.dark.bg}\` / \`${statusColors.info.dark.border}\` / \`${statusColors.info.dark.solid}\` / \`${statusColors.info.dark.text}\` |`,
      '',
      '## 5. Tipografi, Spasi, Radius & Elevasi',
      `- **Heading Font:** \`${template.typography.headingFont}\``,
      `- **Body Font:** \`${template.typography.bodyFont}\``,
      `- **Monospace Font:** \`${template.typography.monoFont}\``,
      `- **Skala Tipografi:** ${template.typography.scaleRuleId}`,
      `- **Kepadatan & Spasi:** ${template.layout.density} — ${template.layout.spacingUnit}`,
      `- **Layout & Grid:** Max width \`${template.layout.containerMaxWidth}\` (${template.layout.gridRule})`,
      `- **Border Radius:** Small \`${template.surface.radiusSm}\`, Medium \`${template.surface.radiusMd}\`, Large \`${template.surface.radiusLg}\``,
      `- **Border & Shadow:** \`${template.surface.borderWidth} ${template.surface.borderStyle}\` | SM: \`${template.surface.shadowSm}\` | MD: \`${template.surface.shadowMd}\``,
      `- **Aturan Surface:** ${template.surface.surfaceRuleId}`,
      '',
      '## 6. Aturan Komponen UI',
      `- **Button:** ${template.components.button}`,
      `- **Input & Form:** ${template.components.input}`,
      `- **Card & Container:** ${template.components.card}`,
      `- **Table & List:** ${template.components.table}`,
      `- **Badge & Chip:** ${template.components.badge}`,
      '',
      '## 7. Aturan Ikonografi (Opsional)',
    );

    if (rule.iconLibrary === 'none') {
      lines.push(
        '- **Status:** Opsional / Tidak dikunci pada library tertentu.',
        `- **Panduan Default:** ${iconPreset.descId} Gunakan ukuran konsisten (\`${iconPreset.sizeScale}\`) dan gaya seragam (\`${iconPreset.strokeRule}\`).`,
      );
    } else {
      lines.push(
        `- **Library Ikon Terpilih:** **${iconPreset.name}** (\`${iconPreset.id}\`)`,
        `- **Paket / Import:** \`${iconPreset.packageHint}\``,
        `- **Gaya Ikon:** \`${rule.iconStyle}\` (${iconPreset.strokeRule})`,
        `- **Skala Ukuran:** ${iconPreset.sizeScale}`,
        '- **Aksesibilitas:** Ikon dekoratif wajib diberi `aria-hidden="true"`; tombol ikon saja wajib memiliki `aria-label`.',
      );
    }

    if (rule.notes.trim()) {
      lines.push('', '## 8. Catatan Desain Tambahan', rule.notes.trim());
    }

    lines.push(
      '',
      `## ${rule.notes.trim() ? '9' : '8'}. Guardrails Wajib untuk AI Coding Agent`,
      '1. **Dilarang hardcode warna acak:** Semua warna UI wajib merujuk pada skala leveling `50–950`, token semantik, atau warna status di atas.',
      '2. **Kontras WCAG AA & Rasio 60-30-10:** 60% surface netral, 30% teks/border netral, 10% aksen. Di Light Mode, teks/ikon berwarna wajib memakai `--primary-subtle-text` (shade `700-900`, dilarang `100-500` di atas putih), teks muted wajib `--text-muted` (`>= 4.5:1`), dan teks di atas tombol utama wajib memakai `--primary-on` (kuning/amber/cyan terang wajib teks gelap `#09090b`).',
      '3. **Konsistensi Lintas Halaman:** Gunakan komponen reusable (Button, Input, Card, Badge, Table) yang mengikuti radius, border, dan elevasi template yang sama.',
    );

    return lines.join('\n') + '\n';
  }

  // English version
  const lines: string[] = [
    `# DESIGN SYSTEM: ${project.prd.projectName || 'Untitled Project'}`,
    '',
    '> UI System Design Rule auto-generated by **Carbon** (1-Way Sync).',
    '> AI Coding Agents **MUST** strictly follow these color leveling tokens, semantic surfaces, typography, component specs, and optional icon rules across every page.',
    '',
    '## 1. Design Template & Core Principles',
    `- **Design Template:** ${template.name} (\`${template.id}\`)`,
    `- **Visual Character:** ${template.taglineEn}`,
    `- **Theme Mode:** ${modeLabel}`,
    `- **Primary Base Color:** \`${rule.primaryColor}\``,
    `- **Neutral Family:** \`${template.neutralFamily}\``,
    '',
    '## 2. Primary Color Leveling (`50` – `950`)',
    'Use this 11-step scale consistently across backgrounds, borders, interactive states, and text accents:',
    '',
    '| Level | HEX | CSS Token | Role & Usage |',
    '| :---: | :--- | :--- | :--- |',
  ];

  for (const level of COLOR_SCALE_LEVELS) {
    lines.push(
      `| \`${level}\` | \`${primaryScale[level]}\` | \`--color-primary-${level}\` | ${SCALE_LEVEL_ROLES[level].en} |`,
    );
  }

  lines.push(
    '',
    '## 3. Neutral Scale & Semantic Tokens (Surface, Border, Text)',
    `- **Neutral Scale (\`${template.neutralFamily}\`):** ` +
      COLOR_SCALE_LEVELS.map((lvl) => `\`${lvl}:${neutralScale[lvl]}\``).join(' · '),
    '',
  );

  if (includeLight) {
    lines.push(
      '### Semantic Tokens — Light Mode (Surface Levels L0–L3)',
      `- **L0 Canvas Background:** \`${semanticLight.bgCanvas}\` (\`--bg-canvas\`)`,
      `- **L1 Card / Panel Surface:** \`${semanticLight.bgSurface}\` (\`--bg-surface\`)`,
      `- **L2 Elevated / Popover / Modal:** \`${semanticLight.bgElevated}\` (\`--bg-elevated\`)`,
      `- **L3 Muted / Table Header / Input Fill:** \`${semanticLight.bgMuted}\` (\`--bg-muted\`)`,
      `- **Border (Subtle / Default / Strong):** \`${semanticLight.borderSubtle}\` / \`${semanticLight.borderDefault}\` / \`${semanticLight.borderStrong}\``,
      `- **Text Hierarchy (Primary / Secondary / Muted):** \`${semanticLight.textPrimary}\` / \`${semanticLight.textSecondary}\` / \`${semanticLight.textMuted}\``,
      `- **Primary Interactive (Default / Hover / Active / Subtle):** \`${semanticLight.primaryDefault}\` / \`${semanticLight.primaryHover}\` / \`${semanticLight.primaryActive}\` / \`${semanticLight.primarySubtle}\` (foreground on primary: \`${semanticLight.onPrimary}\`)`,
      '',
    );
  }

  if (includeDark) {
    lines.push(
      '### Semantic Tokens — Dark Mode (Surface Levels L0–L3)',
      `- **L0 Canvas Background:** \`${semanticDark.bgCanvas}\` (\`--bg-canvas\`)`,
      `- **L1 Card / Panel Surface:** \`${semanticDark.bgSurface}\` (\`--bg-surface\`)`,
      `- **L2 Elevated / Popover / Modal:** \`${semanticDark.bgElevated}\` (\`--bg-elevated\`)`,
      `- **L3 Muted / Table Header / Input Fill:** \`${semanticDark.bgMuted}\` (\`--bg-muted\`)`,
      `- **Border (Subtle / Default / Strong):** \`${semanticDark.borderSubtle}\` / \`${semanticDark.borderDefault}\` / \`${semanticDark.borderStrong}\``,
      `- **Text Hierarchy (Primary / Secondary / Muted):** \`${semanticDark.textPrimary}\` / \`${semanticDark.textSecondary}\` / \`${semanticDark.textMuted}\``,
      `- **Primary Interactive (Default / Hover / Active / Subtle):** \`${semanticDark.primaryDefault}\` / \`${semanticDark.primaryHover}\` / \`${semanticDark.primaryActive}\` / \`${semanticDark.primarySubtle}\` (foreground on primary: \`${semanticDark.onPrimary}\`)`,
      '',
    );
  }

  lines.push(
    '### Ready-to-Use CSS Custom Properties',
    renderCssVariablesBlock(tokens),
    '',
    '## 4. Semantic Status Colors',
    '| Status | Light (Bg / Border / Solid / Text) | Dark (Bg / Border / Solid / Text) |',
    '| :--- | :--- | :--- |',
    `| **Success** | \`${statusColors.success.light.bg}\` / \`${statusColors.success.light.border}\` / \`${statusColors.success.light.solid}\` / \`${statusColors.success.light.text}\` | \`${statusColors.success.dark.bg}\` / \`${statusColors.success.dark.border}\` / \`${statusColors.success.dark.solid}\` / \`${statusColors.success.dark.text}\` |`,
    `| **Warning** | \`${statusColors.warning.light.bg}\` / \`${statusColors.warning.light.border}\` / \`${statusColors.warning.light.solid}\` / \`${statusColors.warning.light.text}\` | \`${statusColors.warning.dark.bg}\` / \`${statusColors.warning.dark.border}\` / \`${statusColors.warning.dark.solid}\` / \`${statusColors.warning.dark.text}\` |`,
    `| **Danger** | \`${statusColors.danger.light.bg}\` / \`${statusColors.danger.light.border}\` / \`${statusColors.danger.light.solid}\` / \`${statusColors.danger.light.text}\` | \`${statusColors.danger.dark.bg}\` / \`${statusColors.danger.dark.border}\` / \`${statusColors.danger.dark.solid}\` / \`${statusColors.danger.dark.text}\` |`,
    `| **Info** | \`${statusColors.info.light.bg}\` / \`${statusColors.info.light.border}\` / \`${statusColors.info.light.solid}\` / \`${statusColors.info.light.text}\` | \`${statusColors.info.dark.bg}\` / \`${statusColors.info.dark.border}\` / \`${statusColors.info.dark.solid}\` / \`${statusColors.info.dark.text}\` |`,
    '',
    '## 5. Typography, Spacing, Radius & Elevation',
    `- **Heading Font:** \`${template.typography.headingFont}\``,
    `- **Body Font:** \`${template.typography.bodyFont}\``,
    `- **Monospace Font:** \`${template.typography.monoFont}\``,
    `- **Type Scale:** ${template.typography.scaleRuleEn}`,
    `- **Density & Spacing:** ${template.layout.density} — ${template.layout.spacingUnit}`,
    `- **Layout & Grid:** Max width \`${template.layout.containerMaxWidth}\` (${template.layout.gridRule})`,
    `- **Border Radius:** Small \`${template.surface.radiusSm}\`, Medium \`${template.surface.radiusMd}\`, Large \`${template.surface.radiusLg}\``,
    `- **Border & Shadow:** \`${template.surface.borderWidth} ${template.surface.borderStyle}\` | SM: \`${template.surface.shadowSm}\` | MD: \`${template.surface.shadowMd}\``,
    `- **Surface Rule:** ${template.surface.surfaceRuleEn}`,
    '',
    '## 6. Component Guidelines',
    `- **Button:** ${template.components.button}`,
    `- **Input & Form:** ${template.components.input}`,
    `- **Card & Container:** ${template.components.card}`,
    `- **Table & List:** ${template.components.table}`,
    `- **Badge & Chip:** ${template.components.badge}`,
    '',
    '## 7. Iconography Rules (Optional)',
  );

  if (rule.iconLibrary === 'none') {
    lines.push(
      '- **Status:** Optional / Not locked to a specific icon library.',
      `- **Default Guidance:** ${iconPreset.descEn} Keep icon sizing consistent (\`${iconPreset.sizeScale}\`) and stroke weight uniform (\`${iconPreset.strokeRule}\`).`,
    );
  } else {
    lines.push(
      `- **Selected Icon Library:** **${iconPreset.name}** (\`${iconPreset.id}\`)`,
      `- **Package / Import:** \`${iconPreset.packageHint}\``,
      `- **Icon Style:** \`${rule.iconStyle}\` (${iconPreset.strokeRule})`,
      `- **Size Scale:** ${iconPreset.sizeScale}`,
      '- **Accessibility:** Decorative icons must use `aria-hidden="true"`; icon-only buttons must include `aria-label`.',
    );
  }

  if (rule.notes.trim()) {
    lines.push('', '## 8. Custom Design Notes', rule.notes.trim());
  }

  lines.push(
    '',
    `## ${rule.notes.trim() ? '9' : '8'}. Strict AI Coding Agent Guardrails`,
    '1. **No arbitrary hex values:** All UI colors must derive from the `50–950` primary scale, semantic tokens, or status tokens above.',
    '2. **WCAG AA contrast & 60-30-10 hierarchy:** 60% neutral surfaces, 30% neutral text/borders, 10% primary accent. On Light Mode, colored text/icons MUST use `--primary-subtle-text` (shade `700-900`, never `100-500` on white), muted text MUST use `--text-muted` (`>= 4.5:1`), and primary button text MUST use `--primary-on` (bright yellow/amber/cyan buttons require dark `#09090b` text).',
    '3. **Cross-page consistency:** Build shared UI primitives (Button, Input, Card, Badge, Table) aligned to this template’s radius, border, and elevation rules.',
  );

  return lines.join('\n') + '\n';
}
