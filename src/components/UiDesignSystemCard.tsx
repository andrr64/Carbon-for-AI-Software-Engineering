import { useState } from 'react';
import { Check, Copy, Layers, Palette, Shapes, Sparkles } from 'lucide-react';
import {
  COLOR_PALETTE_PRESETS,
  COLOR_SCALE_LEVELS,
  DESIGN_SYSTEM_TEMPLATES,
  ICON_LIBRARY_PRESETS,
  generateDesignSystemMarkdown,
  getContrastTextColor,
  normalizeHexColor,
  normalizeUiDesignSystem,
  resolveDesignTokens,
} from '@/shared/designSystem';
import type {
  ColorScaleLevel,
  DesignTemplateId,
  IconLibraryId,
  IconStyleVariant,
  UiDesignSystemRule,
  VisualThemeMode,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const THEME_MODES: Array<{ value: VisualThemeMode; label: string }> = [
  { value: 'light', label: 'Terang' },
  { value: 'dark', label: 'Gelap' },
  { value: 'both', label: 'Keduanya' },
];

const ICON_STYLE_VARIANTS: Array<{ value: IconStyleVariant; label: string }> = [
  { value: 'outline', label: 'Outline' },
  { value: 'solid', label: 'Solid' },
  { value: 'duotone', label: 'Duotone' },
];

const HIGHLIGHT_LEVEL_LABELS: Partial<Record<ColorScaleLevel, string>> = {
  '50': 'Subtle',
  '500': 'Accent',
  '600': 'Primary',
  '700': 'Hover',
  '900': 'Deep',
};

export function UiDesignSystemCard() {
  const { project, updatePrd, showToast } = useProjectStore();
  const [colorInput, setColorInput] = useState<string | null>(null);
  const [previewDarkInBoth, setPreviewDarkInBoth] = useState(false);

  if (!project) return null;

  const { prd } = project;
  const rule = normalizeUiDesignSystem(prd.uiDesignSystem, prd.visualTheme);
  const tokens = resolveDesignTokens(rule);
  const { template, iconPreset, primaryScale, semanticLight, semanticDark, statusColors } = tokens;

  const isPreviewDark =
    rule.mode === 'dark' || (rule.mode === 'both' && previewDarkInBoth);
  const activeSurface = isPreviewDark ? semanticDark : semanticLight;
  const activeStatus = isPreviewDark ? 'dark' : 'light';
  const designSystemMarkdown = generateDesignSystemMarkdown(project);

  const commitRule = (patch: Partial<UiDesignSystemRule>, visualStyleName?: string) => {
    const nextRule: UiDesignSystemRule = {
      ...rule,
      ...patch,
    };
    updatePrd({
      uiDesignSystem: nextRule,
      visualTheme: {
        ...prd.visualTheme,
        primaryColor: nextRule.primaryColor,
        mode: nextRule.mode,
        style: visualStyleName ?? template.name,
        notes: nextRule.notes,
      },
    });
  };

  const handleSelectTemplate = (templateId: DesignTemplateId, templateName: string) => {
    commitRule({ templateId }, templateName);
  };

  const handleSelectPresetColor = (presetId: string, hex: string) => {
    setColorInput(null);
    commitRule({ primaryColor: hex, colorPresetId: presetId });
  };

  const handleColorPickerChange = (hex: string) => {
    const normalized = normalizeHexColor(hex, rule.primaryColor);
    setColorInput(null);
    const matched = COLOR_PALETTE_PRESETS.find((p) => p.hex.toLowerCase() === normalized);
    commitRule({ primaryColor: normalized, colorPresetId: matched?.id });
  };

  const handleColorTextChange = (rawValue: string) => {
    setColorInput(rawValue);
    const cleaned = rawValue.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned) || /^[0-9a-fA-F]{3}$/.test(cleaned)) {
      const normalized = normalizeHexColor(rawValue, rule.primaryColor);
      const matched = COLOR_PALETTE_PRESETS.find((p) => p.hex.toLowerCase() === normalized);
      commitRule({ primaryColor: normalized, colorPresetId: matched?.id });
    }
  };

  const handleColorTextBlur = () => {
    setColorInput(null);
  };

  const handleCopyDesignSystem = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await window.vcmApi.copyText(designSystemMarkdown);
    showToast(
      prd.language === 'id'
        ? 'docs/specs/DESIGN_SYSTEM.md tersalin ke clipboard'
        : 'docs/specs/DESIGN_SYSTEM.md copied to clipboard',
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-muted-foreground" />
              <span>UI System Design Rule</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Pilih template desain &amp; warna utama — Carbon otomatis menyusun leveling warna <code className="font-mono text-[11px]">50–950</code>, token surface, dan aturan UI ke <code className="font-mono text-[11px]">docs/specs/DESIGN_SYSTEM.md</code>.
            </CardDescription>
          </div>
          <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
            docs/specs/DESIGN_SYSTEM.md
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* 1. Template Desain */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              <span>1. Template Desain</span>
            </Label>
            <span className="text-[11px] text-muted-foreground">
              {template.layout.density} · {template.neutralFamily}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {DESIGN_SYSTEM_TEMPLATES.map((tpl) => {
              const isSelected = tpl.id === rule.templateId;
              const previewRadius = `${tpl.preview.radiusPx}px`;
              const previewBorder = `${tpl.preview.borderPx}px solid ${
                tpl.preview.hardShadow ? '#18181b' : isSelected ? primaryScale['400'] : '#cbd5e1'
              }`;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id, tpl.name)}
                  className={cn(
                    'group relative flex cursor-pointer flex-col items-start gap-2 rounded-lg border p-2.5 text-left transition',
                    isSelected
                      ? 'border-ring bg-secondary/80 shadow-xs ring-1 ring-ring/30'
                      : 'border-border bg-background hover:border-border/80 hover:bg-secondary/40',
                  )}
                >
                  {/* Mini visual thumbnail representing template character */}
                  <div
                    className="flex h-12 w-full items-center justify-between px-2.5 transition"
                    style={{
                      borderRadius: previewRadius,
                      border: previewBorder,
                      background: tpl.preview.glass
                        ? `linear-gradient(135deg, ${primaryScale['50']}dd, #ffffffcc)`
                        : tpl.neutralFamily === 'stone'
                          ? '#fafaf9'
                          : '#ffffff',
                      boxShadow: tpl.preview.hardShadow
                        ? '2px 2px 0px #09090b'
                        : '0 1px 2px rgba(0,0,0,0.04)',
                    }}
                  >
                    <div className="space-y-1">
                      <div
                        className="h-1.5 w-10 rounded-full"
                        style={{
                          backgroundColor: '#18181b',
                          fontFamily: tpl.preview.serifHeading ? 'Georgia, serif' : undefined,
                        }}
                      />
                      <div className="h-1 w-14 rounded-full bg-zinc-300" />
                    </div>
                    <span
                      className="inline-block h-4 w-7"
                      style={{
                        borderRadius: previewRadius,
                        backgroundColor: primaryScale['600'],
                        border: tpl.preview.hardShadow ? '1.5px solid #09090b' : undefined,
                      }}
                    />
                  </div>

                  <div className="w-full min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          'truncate text-xs font-semibold text-foreground',
                          tpl.preview.serifHeading && 'font-serif',
                        )}
                      >
                        {tpl.name}
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-foreground" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
                      {tpl.taglineId}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Mode Tema & Warna Utama */}
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="space-y-2 sm:col-span-5">
            <Label>2. Mode Tema Aplikasi</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {THEME_MODES.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => commitRule({ mode: opt.value })}
                  className={cn(
                    'h-9 cursor-pointer rounded-lg border px-2 text-xs font-medium transition',
                    rule.mode === opt.value
                      ? 'border-ring bg-secondary text-foreground shadow-xs'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 sm:col-span-7">
            <Label>3. Warna Utama &amp; Preset</Label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                {COLOR_PALETTE_PRESETS.map((preset) => {
                  const active =
                    rule.primaryColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPresetColor(preset.id, preset.hex)}
                      title={`${preset.name} (${preset.hex}) — ${preset.hintId}`}
                      className={cn(
                        'flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border transition hover:scale-110',
                        active
                          ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background'
                          : 'border-black/15 dark:border-white/20',
                      )}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {active && (
                        <Check
                          className="h-3 w-3"
                          style={{ color: getContrastTextColor(preset.hex) }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-1 items-center gap-1.5 min-w-[130px]">
                <input
                  type="color"
                  value={rule.primaryColor}
                  onChange={(e) => handleColorPickerChange(e.target.value)}
                  className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
                  title="Pilih warna kustom"
                />
                <Input
                  value={colorInput ?? rule.primaryColor}
                  onChange={(e) => handleColorTextChange(e.target.value)}
                  onBlur={handleColorTextBlur}
                  placeholder="#2563eb"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Leveling Warna Otomatis (50 - 950) */}
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Leveling Warna Otomatis (50 – 950)</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              Klik swatch untuk salin HEX · Neutral: <code className="font-mono">{template.neutralFamily}</code>
            </span>
          </div>

          <div className="grid grid-cols-11 gap-1">
            {COLOR_SCALE_LEVELS.map((level) => {
              const hex = primaryScale[level];
              const textColor = getContrastTextColor(hex);
              const roleLabel = HIGHLIGHT_LEVEL_LABELS[level];
              return (
                <button
                  key={level}
                  type="button"
                  onClick={async () => {
                    await window.vcmApi.copyText(hex);
                    showToast(`Level ${level} (${hex}) tersalin`);
                  }}
                  title={`Level ${level}: ${hex}${roleLabel ? ` (${roleLabel})` : ''}`}
                  className="group flex cursor-pointer flex-col items-center gap-1 text-center"
                >
                  <div
                    className="flex h-9 w-full items-center justify-center rounded-md border border-black/10 font-mono text-[10px] font-semibold transition group-hover:scale-105 dark:border-white/10"
                    style={{ backgroundColor: hex, color: textColor }}
                  >
                    {level}
                  </div>
                  <span className="text-[9px] font-medium text-muted-foreground">
                    {roleLabel ?? hex.slice(1, 5)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Live Mini UI Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">
              Pratinjau Komponen &amp; Token Surface
            </Label>
            {rule.mode === 'both' && (
              <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setPreviewDarkInBoth(false)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-0.5 font-medium transition',
                    !previewDarkInBoth ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                  )}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDarkInBoth(true)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-0.5 font-medium transition',
                    previewDarkInBoth ? 'bg-secondary text-foreground' : 'text-muted-foreground',
                  )}
                >
                  Dark
                </button>
              </div>
            )}
          </div>

          <div
            className="p-3.5 transition-colors"
            style={{
              backgroundColor: activeSurface.bgCanvas,
              borderRadius: template.surface.radiusMd,
              border: `1px solid ${activeSurface.borderSubtle}`,
            }}
          >
            <div
              className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              style={{
                backgroundColor: activeSurface.bgSurface,
                borderRadius: template.surface.radiusMd,
                border: `${template.surface.borderWidth} ${template.surface.borderStyle} ${
                  template.preview.hardShadow ? activeSurface.textPrimary : activeSurface.borderDefault
                }`,
                boxShadow: template.preview.hardShadow
                  ? `3px 3px 0px ${isPreviewDark ? '#ffffff' : '#09090b'}`
                  : template.surface.shadowSm,
              }}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn('text-xs font-semibold', template.preview.serifHeading && 'font-serif')}
                    style={{ color: activeSurface.textPrimary }}
                  >
                    {template.name}
                  </span>
                  <span
                    className="px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: activeSurface.primarySubtle,
                      color: activeSurface.primarySubtleText,
                      border: `1px solid ${activeSurface.primaryBorder}`,
                      borderRadius: template.surface.radiusSm,
                    }}
                  >
                    Active Token
                  </span>
                  <span
                    className="px-2 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: statusColors.success[activeStatus].bg,
                      color: statusColors.success[activeStatus].text,
                      border: `1px solid ${statusColors.success[activeStatus].border}`,
                      borderRadius: template.surface.radiusSm,
                    }}
                  >
                    Success
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: activeSurface.textSecondary }}>
                  Canvas <code className="font-mono">{activeSurface.bgCanvas}</code> · Surface{' '}
                  <code className="font-mono">{activeSurface.bgSurface}</code>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div
                  className="px-2.5 py-1.5 text-[11px]"
                  style={{
                    backgroundColor: activeSurface.bgMuted,
                    color: activeSurface.textMuted,
                    border: `${template.surface.borderWidth} solid ${activeSurface.borderDefault}`,
                    borderRadius: template.surface.radiusSm,
                  }}
                >
                  Input field...
                </div>
                <span
                  className="px-3 py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: activeSurface.primaryDefault,
                    color: activeSurface.onPrimary,
                    borderRadius: template.surface.radiusSm,
                    border: template.preview.hardShadow
                      ? `2px solid ${isPreviewDark ? '#ffffff' : '#09090b'}`
                      : undefined,
                    boxShadow: template.preview.hardShadow
                      ? `2px 2px 0px ${isPreviewDark ? '#ffffff' : '#09090b'}`
                      : undefined,
                  }}
                >
                  Primary CTA
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Aturan Icon (Opsional) */}
        <div className="space-y-2.5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5">
              <Shapes className="h-3.5 w-3.5 text-muted-foreground" />
              <span>4. Aturan Ikon (Opsional)</span>
            </Label>
            <span className="text-[11px] text-muted-foreground">
              Boleh dibiarkan opsional atau kunci library ikon tertentu
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ICON_LIBRARY_PRESETS.map((preset) => {
              const selected = rule.iconLibrary === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => commitRule({ iconLibrary: preset.id as IconLibraryId })}
                  className={cn(
                    'cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                    selected
                      ? 'border-ring bg-secondary text-foreground shadow-xs'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>

          {rule.iconLibrary !== 'none' ? (
            <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background/70 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-foreground">
                  {iconPreset.name} — <code className="font-mono text-[11px] text-muted-foreground">{iconPreset.packageHint}</code>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Ukuran: {iconPreset.sizeScale}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card p-1">
                {ICON_STYLE_VARIANTS.map((variant) => (
                  <button
                    key={variant.value}
                    type="button"
                    onClick={() => commitRule({ iconStyle: variant.value })}
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition',
                      rule.iconStyle === variant.value
                        ? 'bg-secondary text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {variant.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">{iconPreset.descId}</p>
          )}
        </div>

        {/* 6. Catatan Desain */}
        <div>
          <Label className="mb-1.5">5. Catatan Desain Tambahan (Opsional)</Label>
          <Input
            value={rule.notes}
            onChange={(e) => commitRule({ notes: e.target.value })}
            placeholder="Contoh: Tombol besar ramah layar sentuh, angka tabel pakai tabular-nums"
            className="text-xs"
          />
        </div>

        {/* 7. Collapsible DESIGN_SYSTEM.md Preview */}
        <details className="rounded-lg border border-border bg-background/70 px-3 py-2">
          <summary className="flex cursor-pointer items-center justify-between text-[11px] font-medium text-muted-foreground select-none hover:text-foreground">
            <span>Lihat isi DESIGN_SYSTEM.md yang disinkronkan ke AI</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={(e) => void handleCopyDesignSystem(e)}
              className="h-6 gap-1 px-2 text-[10px]"
            >
              <Copy className="h-3 w-3" />
              <span>Salin</span>
            </Button>
          </summary>
          <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-border bg-card p-2.5 font-mono text-[10px] leading-relaxed text-foreground">
            {designSystemMarkdown}
          </pre>
        </details>
      </CardContent>
    </Card>
  );
}
