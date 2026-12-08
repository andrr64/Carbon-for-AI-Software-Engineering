import { useState } from 'react';
import { AlertTriangle, ArrowRight, Palette, Plus, Shield, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { VisualThemeMode } from '../shared/types';
import { useProjectStore } from '../store/useProjectStore';

const TECH_STACK_PRESETS = [
  'Next.js + TypeScript + Tailwind + PostgreSQL (Prisma)',
  'React (Vite) + Express + PostgreSQL (Drizzle)',
  'Laravel + Blade/Inertia + MySQL',
  'FastAPI (Python) + React + SQLite/PostgreSQL',
  'Kustom (tulis catatan di samping)',
];

const VISUAL_STYLE_PRESETS = [
  'Modern Minimalist',
  'Clean Corporate Dashboard',
  'Playful & Friendly SaaS',
  'Dark Sleek Developer Tool',
  'Warm Editorial / E-Commerce',
];

const THEME_MODES: Array<{ value: VisualThemeMode; label: string }> = [
  { value: 'light', label: 'Terang' },
  { value: 'dark', label: 'Gelap' },
  { value: 'both', label: 'Keduanya' },
];

export function SetupPrdTab() {
  const {
    project,
    updatePrd,
    addRole,
    updateRole,
    deleteRole,
    getRoleAffectedCount,
    setActiveTab,
  } = useProjectStore();
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [pendingDeleteRoleId, setPendingDeleteRoleId] = useState<string | null>(null);

  if (!project) return null;

  const { prd } = project;
  const activeMode: VisualThemeMode = prd.visualTheme.mode ?? 'light';

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    addRole(newRoleName, newRoleDesc);
    setNewRoleName('');
    setNewRoleDesc('');
  };

  const handleTryDeleteRole = (roleId: string) => {
    const affected = getRoleAffectedCount(roleId);
    if (affected > 0 && pendingDeleteRoleId !== roleId) {
      setPendingDeleteRoleId(roleId);
      return;
    }
    deleteRole(roleId);
    setPendingDeleteRoleId(null);
  };

  return (
    <div className="h-full overflow-y-auto bg-background p-6">
      <div className="mx-auto max-w-5xl space-y-5 pb-12">
        <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Pengaturan PRD Proyek</h2>
            <p className="text-xs text-muted-foreground">
              Atur identitas aplikasi, bahasa output, tema visual, dan daftar pengguna (Role) sebelum menggambar di kanvas.
            </p>
          </div>
          <Button onClick={() => setActiveTab('canvas')} className="shrink-0">
            <span>Lanjut ke Kanvas</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle>Identitas & Bahasa Output</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5">Nama Proyek</Label>
                    <Input
                      value={prd.projectName}
                      onChange={(e) => updatePrd({ projectName: e.target.value })}
                      placeholder="Contoh: Aplikasi Kasir TokoKu"
                    />
                  </div>

                  <div>
                    <Label className="mb-1.5">Bahasa File & Prompt</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updatePrd({ language: 'id' })}
                        className={cn(
                          'h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition',
                          prd.language === 'id'
                            ? 'border-ring bg-secondary text-foreground shadow-xs'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        Indonesia
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePrd({ language: 'en' })}
                        className={cn(
                          'h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition',
                          prd.language === 'en'
                            ? 'border-ring bg-secondary text-foreground shadow-xs'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        English
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <Label className="mb-1.5">Deskripsi Singkat Aplikasi</Label>
                  <Textarea
                    rows={3}
                    value={prd.description}
                    onChange={(e) => updatePrd({ description: e.target.value })}
                    placeholder="Jelaskan kegunaan utama aplikasi dan siapa penggunanya..."
                    className="text-sm"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-muted-foreground" />
                  <span>Tech Stack</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5">Preset Utama</Label>
                    <Select
                      value={prd.techStackPreset}
                      onChange={(e) => updatePrd({ techStackPreset: e.target.value })}
                    >
                      {TECH_STACK_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label className="mb-1.5">Catatan Tambahan</Label>
                    <Input
                      value={prd.techStackCustom}
                      onChange={(e) => updatePrd({ techStackCustom: e.target.value })}
                      placeholder="Contoh: Vitest, shadcn/ui..."
                      className="text-xs"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-muted-foreground" />
                  <span>Tema Visual Aplikasi Target</span>
                </CardTitle>
                <CardDescription>
                  Dipakai otomatis saat membuat Prompt Desain tampilan halaman.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="mb-1.5">Mode Tema Aplikasi</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {THEME_MODES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          updatePrd({
                            visualTheme: { ...prd.visualTheme, mode: opt.value },
                          })
                        }
                        className={cn(
                          'h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition',
                          activeMode === opt.value
                            ? 'border-ring bg-secondary text-foreground shadow-xs'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5">Warna Utama</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={prd.visualTheme.primaryColor || '#2563eb'}
                        onChange={(e) =>
                          updatePrd({
                            visualTheme: { ...prd.visualTheme, primaryColor: e.target.value },
                          })
                        }
                        className="h-9 w-11 cursor-pointer rounded-lg border border-input bg-background p-1"
                      />
                      <Input
                        value={prd.visualTheme.primaryColor}
                        onChange={(e) =>
                          updatePrd({
                            visualTheme: { ...prd.visualTheme, primaryColor: e.target.value },
                          })
                        }
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="mb-1.5">Gaya Tampilan</Label>
                    <Select
                      value={prd.visualTheme.style}
                      onChange={(e) =>
                        updatePrd({
                          visualTheme: { ...prd.visualTheme, style: e.target.value },
                        })
                      }
                    >
                      {VISUAL_STYLE_PRESETS.map((style) => (
                        <option key={style} value={style}>
                          {style}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div>
                  <Label className="mb-1.5">Catatan Desain</Label>
                  <Input
                    value={prd.visualTheme.notes}
                    onChange={(e) =>
                      updatePrd({
                        visualTheme: { ...prd.visualTheme, notes: e.target.value },
                      })
                    }
                    placeholder="Contoh: Tombol besar ramah layar sentuh, huruf mudah dibaca"
                    className="text-xs"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="flex flex-col lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span>Daftar Role (Jenis Pengguna)</span>
              </CardTitle>
              <CardDescription>
                Contoh: Admin, Kasir, Pelanggan. Nantinya bisa dipilih untuk membatasi siapa yang boleh membuka halaman atau fitur tertentu.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <form onSubmit={handleAddRole} className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="Nama Role (mis. Admin, Kasir)"
                    className="text-xs"
                  />
                  <Button type="submit" className="shrink-0">
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </Button>
                </div>
                <Input
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Deskripsi tugas role (opsional)"
                  className="h-8 border-border text-xs text-muted-foreground"
                />
              </form>

              <div className="mt-4 flex-1 space-y-2">
                {prd.roles.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                    Belum ada Role. Semua halaman dan fitur otomatis terbuka untuk umum sampai Anda menambah Role.
                  </div>
                ) : (
                  prd.roles.map((role) => {
                    const affectedCount = getRoleAffectedCount(role.id);
                    const isConfirming = pendingDeleteRoleId === role.id;
                    return (
                      <div
                        key={role.id}
                        className="space-y-1.5 rounded-lg border border-border bg-background/70 p-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <Input
                            value={role.name}
                            onChange={(e) => updateRole(role.id, e.target.value, role.description)}
                            className="h-7 flex-1 border-border bg-card px-2.5 text-xs font-semibold"
                          />
                          {isConfirming ? (
                            <div className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-200">
                              <AlertTriangle className="h-3 w-3 text-amber-500" />
                              <span>{affectedCount} node</span>
                              <Button
                                size="xs"
                                variant="destructive"
                                onClick={() => handleTryDeleteRole(role.id)}
                                className="ml-1 h-5 px-1.5 text-[10px]"
                              >
                                Hapus
                              </Button>
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => setPendingDeleteRoleId(null)}
                                className="h-5 px-1.5 text-[10px]"
                              >
                                Batal
                              </Button>
                            </div>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleTryDeleteRole(role.id)}
                              className="h-7 w-7 hover:text-rose-500"
                              title="Hapus Role"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <Input
                          value={role.description}
                          onChange={(e) => updateRole(role.id, role.name, e.target.value)}
                          placeholder="Deskripsi tugas role..."
                          className="h-7 border-border/80 bg-card/60 px-2.5 text-[11px] text-muted-foreground"
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
