import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import {
  DATABASE_ENGINE_LABELS,
  DEFAULT_DB_PORTS,
  DEFAULT_DB_USERS,
  buildEnvLines,
  normalizeDatabaseConfig,
} from '@/shared/envConfig';
import { generateStackMigrationSteps } from '@/shared/migrationPrompts';
import {
  TECH_STACK_PROFILES,
  formatDatabaseLayerLabel,
  getPrismaProvider,
  isStaticStack,
  resolveTechStackProfile,
} from '@/shared/stackMode';
import type { DatabaseConfig, DatabaseEngine, DatabasePingResult } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { UiDesignSystemCard } from '@/components/UiDesignSystemCard';

export function SetupPrdTab() {
  const {
    folderPath,
    project,
    updatePrd,
    addRole,
    updateRole,
    deleteRole,
    requestDelete,
    getRoleAffectedCount,
    setActiveTab,
    setMigrationModalOpen,
    clearStackMigration,
    showToast,
  } = useProjectStore(
    useShallow((s) => ({
      folderPath: s.folderPath,
      project: s.project,
      updatePrd: s.updatePrd,
      addRole: s.addRole,
      updateRole: s.updateRole,
      deleteRole: s.deleteRole,
      requestDelete: s.requestDelete,
      getRoleAffectedCount: s.getRoleAffectedCount,
      setActiveTab: s.setActiveTab,
      setMigrationModalOpen: s.setMigrationModalOpen,
      clearStackMigration: s.clearStackMigration,
      showToast: s.showToast,
    })),
  );
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [showDbPassword, setShowDbPassword] = useState(false);
  const [dbPingState, setDbPingState] = useState<{
    status: 'idle' | 'checking' | 'connected' | 'error';
    result?: DatabasePingResult;
  }>({ status: 'idle' });

  if (!project) return null;

  const { prd } = project;
  const activeStack = resolveTechStackProfile(prd);
  const isStatic = isStaticStack(prd);
  const useDocker = Boolean(prd.useDocker);
  const pageCount = project.nodes.filter((n) => n.type === 'page').length;
  const migration = project.stackMigration;
  const migrationSteps = migration
    ? generateStackMigrationSteps(project, migration.fromStack)
    : [];
  const migrationDoneCount = migration
    ? migrationSteps.filter((s) => migration.completedStepIds.includes(s.id)).length
    : 0;
  const dbConfig = normalizeDatabaseConfig(prd.databaseConfig, prd.projectName);
  const dbEngineLabel = DATABASE_ENGINE_LABELS[dbConfig.engine];
  const prismaProvider = getPrismaProvider(dbConfig.engine);
  const envExamplePreview = buildEnvLines(dbConfig, 'example').join('\n');

  const updateDbConfig = (partial: Partial<DatabaseConfig>) => {
    if (
      partial.engine !== undefined ||
      partial.host !== undefined ||
      partial.port !== undefined ||
      partial.sqlitePath !== undefined
    ) {
      setDbPingState({ status: 'idle' });
    }
    updatePrd({
      databaseConfig: {
        ...dbConfig,
        ...partial,
      },
    });
  };

  const handlePingDatabase = async () => {
    if (!folderPath || !window.vcmApi) return;
    setDbPingState({ status: 'checking' });
    try {
      const result = await window.vcmApi.pingDatabase(folderPath, {
        engine: dbConfig.engine,
        host: dbConfig.host,
        port: dbConfig.port,
        sqlitePath: dbConfig.sqlitePath,
      });
      setDbPingState({
        status: result.ok ? 'connected' : 'error',
        result,
      });
    } catch (err) {
      setDbPingState({
        status: 'error',
        result: {
          ok: false,
          latencyMs: 0,
          message: err instanceof Error ? err.message : 'Gagal mengecek koneksi database.',
        },
      });
    }
  };

  const handleDbEngineChange = (nextEngine: DatabaseEngine) => {
    const prevEngine = dbConfig.engine;
    const shouldSwapPort =
      dbConfig.port === '' || dbConfig.port === DEFAULT_DB_PORTS[prevEngine];
    const shouldSwapUser =
      dbConfig.username === '' || dbConfig.username === DEFAULT_DB_USERS[prevEngine];

    updateDbConfig({
      engine: nextEngine,
      port: shouldSwapPort ? DEFAULT_DB_PORTS[nextEngine] : dbConfig.port,
      username: shouldSwapUser ? DEFAULT_DB_USERS[nextEngine] : dbConfig.username,
    });
  };

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    addRole(newRoleName, newRoleDesc);
    setNewRoleName('');
    setNewRoleDesc('');
  };

  const handleTryDeleteRole = (roleId: string, roleName: string) => {
    const affected = getRoleAffectedCount(roleId);
    requestDelete({
      title: `Hapus Role "${roleName.trim() || 'Tanpa Nama'}"?`,
      description:
        affected > 0
          ? `Role ini sedang dipakai oleh ${affected} elemen di kanvas dan akan dilepas dari aturan aksesnya.`
          : 'Role ini akan dihapus dari daftar pengguna proyek.',
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        deleteRole(roleId);
        showToast(`Role "${roleName.trim() || 'Tanpa Nama'}" dihapus`);
      },
    });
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
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <section className="space-y-1.5">
              <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Identitas &amp; Bahasa Output
              </h3>
              <Card className="divide-y divide-border overflow-hidden p-0">
                <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <Label htmlFor="prd-project-name" className="shrink-0 text-xs font-medium">
                    Nama Proyek
                  </Label>
                  <Input
                    id="prd-project-name"
                    value={prd.projectName}
                    onChange={(e) => updatePrd({ projectName: e.target.value })}
                    placeholder="Contoh: Aplikasi Kasir TokoKu"
                    className="h-8 text-xs sm:max-w-[280px]"
                  />
                </div>

                <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <Label className="shrink-0 text-xs font-medium">Bahasa File &amp; Prompt</Label>
                  <div className="inline-grid grid-cols-2 gap-0.5 rounded-[9px] bg-muted p-0.5 sm:w-[200px]">
                    <button
                      type="button"
                      aria-pressed={prd.language === 'id'}
                      onClick={() => updatePrd({ language: 'id' })}
                      className={cn(
                        'h-7 cursor-pointer rounded-[7px] px-3 text-xs font-medium transition',
                        prd.language === 'id'
                          ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Indonesia
                    </button>
                    <button
                      type="button"
                      aria-pressed={prd.language === 'en'}
                      onClick={() => updatePrd({ language: 'en' })}
                      className={cn(
                        'h-7 cursor-pointer rounded-[7px] px-3 text-xs font-medium transition',
                        prd.language === 'en'
                          ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#3a3a3c]'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="px-4 py-3">
                  <Label htmlFor="prd-description" className="mb-1.5 block text-xs font-medium">
                    Deskripsi Singkat Aplikasi
                  </Label>
                  <Textarea
                    id="prd-description"
                    rows={3}
                    value={prd.description}
                    onChange={(e) => updatePrd({ description: e.target.value })}
                    placeholder="Jelaskan kegunaan utama aplikasi dan siapa penggunanya..."
                    className="text-xs"
                  />
                </div>
              </Card>
            </section>

            <section className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Tech Stack
                </h3>
                {pageCount > 0 && !migration && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => setMigrationModalOpen(true)}
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prompt Migrasi</span>
                  </Button>
                )}
              </div>

              <Card className="divide-y divide-border overflow-hidden p-0">
                <div
                  role="radiogroup"
                  aria-label="Pilih Tech Stack proyek"
                  className="divide-y divide-border"
                >
                  {TECH_STACK_PROFILES.map((profile) => {
                    const isSelected = activeStack.id === profile.id;
                    const dbLabel = isSelected
                      ? formatDatabaseLayerLabel(profile, dbEngineLabel)
                      : profile.layers.orm
                        ? `${DATABASE_ENGINE_LABELS[profile.defaultDbEngine ?? 'postgresql']} + ${profile.layers.orm}`
                        : null;
                    const stackSummaryLine = [
                      profile.layers.frontend,
                      profile.layers.backend,
                      dbLabel ?? 'Hanya Browser (Tanpa Server & Database)',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <button
                        key={profile.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() =>
                          updatePrd({
                            techStackPreset: profile.presetValue,
                            techStackCustom: '',
                          })
                        }
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                          isSelected ? 'bg-primary/[0.06]' : 'hover:bg-secondary/60',
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs font-semibold text-foreground">
                            {profile.shortName}
                          </p>
                          <p className="text-[11px] leading-snug text-muted-foreground">
                            {profile.summaryId}
                          </p>
                          <p className="truncate pt-0.5 font-mono text-[11px] text-muted-foreground">
                            {stackSummaryLine}
                          </p>
                        </div>

                        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-primary">
                          {isSelected && <Check className="h-4 w-4" aria-hidden="true" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!isStatic && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Label
                        htmlFor="prd-docker-switch"
                        className="cursor-pointer text-xs font-medium text-foreground"
                      >
                        Gunakan Docker (Dockerfile &amp; docker-compose.yml)
                      </Label>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        AI menyiapkan container aplikasi dan database dari .env.
                      </p>
                    </div>
                    <Switch
                      id="prd-docker-switch"
                      checked={useDocker}
                      onCheckedChange={(checked) => updatePrd({ useDocker: checked })}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-[11px] text-muted-foreground">
                  <span>
                    Struktur:{' '}
                    <code className="font-mono text-foreground">
                      {activeStack.id === 'nextjs-prisma'
                        ? 'src/app/ + prisma/'
                        : activeStack.id === 'react-express-prisma'
                          ? 'client/ + server/'
                          : 'index.html + styles/ + scripts/'}
                    </code>
                  </span>
                  {!isStatic && (
                    <span>
                      Prisma provider:{' '}
                      <code className="font-mono text-foreground">{prismaProvider}</code>
                    </span>
                  )}
                </div>

                {migration && (
                  <div className="space-y-2.5 bg-amber-500/10 p-4 text-xs">
                    <div className="flex items-start gap-2 text-amber-900 dark:text-amber-100">
                      <ArrowRightLeft className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          Migrasi stack aktif ({migrationDoneCount}/{migrationSteps.length} langkah)
                        </p>
                        <p className="mt-0.5 opacity-90">
                          <span className="font-medium">{resolveTechStackProfile(migration.fromStack).shortName}</span> →{' '}
                          <span className="font-medium">{resolveTechStackProfile(migration.toStack).shortName}</span>. Gunakan Prompt Migrasi agar halaman, dummy data, dan API eksternal yang sudah ada tetap aman.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <Button
                        type="button"
                        size="xs"
                        onClick={() => setMigrationModalOpen(true)}
                      >
                        Buka Prompt Migrasi
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={clearStackMigration}
                      >
                        Selesai / Abaikan
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </section>

            <UiDesignSystemCard />
          </div>

          <div className="space-y-5 lg:col-span-5">
            {isStatic ? (
              <section className="space-y-1.5">
                <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Mode Static (HTML + CSS + JS)
                </h3>
                <Card className="space-y-3 p-4 text-xs text-muted-foreground">
                  <div className="flex items-start gap-2.5 text-foreground">
                    <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-[#0369a1] dark:text-[#7dd3fc]" aria-hidden="true" />
                    <p className="leading-relaxed">
                      Preset statis menonaktifkan Database (<code className="font-mono text-[11px]">.env</code>), Endpoint Server, dan Role secara otomatis.
                    </p>
                  </div>
                  <div className="rounded-[9px] bg-sky-500/10 p-3 text-[#0c4a6e] dark:text-[#e0f2fe]">
                    Kanvas disederhanakan menjadi <strong>1 layer Browser (Pages)</strong> agar fokus merancang halaman statis dan prompt HTML/CSS/JS.
                  </div>
                  <p className="leading-relaxed">
                    File tersinkron: <code className="font-mono text-[11px]">docs/specs/PRD.md</code>,{' '}
                    <code className="font-mono text-[11px]">docs/specs/DESIGN_SYSTEM.md</code>,{' '}
                    <code className="font-mono text-[11px]">docs/specs/ARCHITECTURE.md</code>,{' '}
                    <code className="font-mono text-[11px]">AGENTS.md</code>, dan{' '}
                    <code className="font-mono text-[11px]">GEMINI.md</code>.
                  </p>
                </Card>
              </section>
            ) : (
              <>
                <section className="space-y-1.5">
                  <div className="px-1">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Daftar Role (Jenis Pengguna)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Contoh: Admin, Kasir, Pelanggan. Membatasi siapa yang boleh membuka halaman atau fitur.
                    </p>
                  </div>
                  <Card className="divide-y divide-border overflow-hidden p-0">
                    <form onSubmit={handleAddRole} className="space-y-2 p-3.5">
                      <div className="flex gap-2">
                        <Input
                          value={newRoleName}
                          onChange={(e) => setNewRoleName(e.target.value)}
                          placeholder="Nama Role (mis. Admin, Kasir)"
                          aria-label="Nama role baru"
                          className="h-9 text-xs"
                        />
                        <Button type="submit" className="h-9 shrink-0">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tambah</span>
                        </Button>
                      </div>
                      <Input
                        value={newRoleDesc}
                        onChange={(e) => setNewRoleDesc(e.target.value)}
                        placeholder="Deskripsi tugas role (opsional)"
                        aria-label="Deskripsi role baru"
                        className="h-8 text-xs text-muted-foreground"
                      />
                    </form>

                    {prd.roles.length === 0 ? (
                      <div className="p-5 text-center text-xs text-muted-foreground">
                        Belum ada Role. Semua halaman dan fitur terbuka untuk umum sampai Anda menambah Role.
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {prd.roles.map((role) => (
                          <div
                            key={role.id}
                            className="flex items-start justify-between gap-2 px-4 py-2.5"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <input
                                type="text"
                                value={role.name}
                                onChange={(e) => updateRole(role.id, e.target.value, role.description)}
                                aria-label={`Nama role ${role.name}`}
                                className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary/50 focus:border-input focus:bg-card focus:outline-none"
                              />
                              <input
                                type="text"
                                value={role.description}
                                onChange={(e) => updateRole(role.id, role.name, e.target.value)}
                                placeholder="Deskripsi tugas role..."
                                aria-label={`Deskripsi role ${role.name}`}
                                className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-secondary/50 focus:border-input focus:bg-card focus:text-foreground focus:outline-none"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleTryDeleteRole(role.id, role.name)}
                              className="h-7 w-7 shrink-0 hover:text-rose-600 dark:hover:text-rose-400"
                              aria-label={`Hapus role ${role.name}`}
                              title="Hapus Role"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </section>

                <section className="space-y-1.5">
                  <div className="px-1">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Konfigurasi Database (.env)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Menghasilkan <code className="font-mono">.env</code> rahasia (masuk <code className="font-mono">.gitignore</code>) dan <code className="font-mono">.env.example</code> untuk AI.
                    </p>
                  </div>

                  <Card className="divide-y divide-border overflow-hidden p-0">
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <Label htmlFor="prd-db-engine" className="shrink-0 text-xs font-medium">
                        Jenis Database
                      </Label>
                      <Select
                        id="prd-db-engine"
                        value={dbConfig.engine}
                        onChange={(e) => handleDbEngineChange(e.target.value as DatabaseEngine)}
                        className="h-8 w-auto max-w-[200px] border-0 bg-transparent px-2 text-right text-xs font-medium shadow-none focus-visible:ring-1"
                      >
                        <option value="postgresql">{DATABASE_ENGINE_LABELS.postgresql}</option>
                        <option value="mysql">{DATABASE_ENGINE_LABELS.mysql}</option>
                        <option value="sqlite">{DATABASE_ENGINE_LABELS.sqlite} (Lokal)</option>
                        <option value="mariadb">{DATABASE_ENGINE_LABELS.mariadb}</option>
                        <option value="mongodb">{DATABASE_ENGINE_LABELS.mongodb}</option>
                      </Select>
                    </div>

                    {dbConfig.engine === 'sqlite' ? (
                      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <Label htmlFor="prd-db-sqlite-path" className="shrink-0 text-xs font-medium">
                          Lokasi File
                        </Label>
                        <Input
                          id="prd-db-sqlite-path"
                          value={dbConfig.sqlitePath}
                          onChange={(e) => updateDbConfig({ sqlitePath: e.target.value })}
                          placeholder="./dev.db"
                          className="h-8 max-w-[200px] border-0 bg-transparent px-2 text-right font-mono text-xs shadow-none focus-visible:ring-1"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <Label htmlFor="prd-db-name" className="shrink-0 text-xs font-medium">
                          Nama Database
                        </Label>
                        <Input
                          id="prd-db-name"
                          value={dbConfig.databaseName}
                          onChange={(e) => updateDbConfig({ databaseName: e.target.value })}
                          placeholder="tokoku_db"
                          className="h-8 max-w-[200px] border-0 bg-transparent px-2 text-right font-mono text-xs shadow-none focus-visible:ring-1"
                        />
                      </div>
                    )}

                    <div className="px-4 py-3">
                      {dbPingState.status === 'connected' && dbPingState.result ? (
                        <div
                          role="status"
                          aria-live="polite"
                          className="flex items-start justify-between gap-2.5 rounded-[9px] bg-emerald-500/10 p-2.5 text-xs text-emerald-900 dark:text-emerald-200"
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold">
                                Terkoneksi ({dbPingState.result.latencyMs} ms)
                              </p>
                              <p className="mt-0.5 text-[11px] opacity-90">
                                {dbPingState.result.message}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => void handlePingDatabase()}
                            className="shrink-0 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            <span>Cek Ulang</span>
                          </Button>
                        </div>
                      ) : dbPingState.status === 'error' && dbPingState.result ? (
                        <div
                          role="alert"
                          className="flex items-start justify-between gap-2.5 rounded-[9px] bg-rose-500/10 p-2.5 text-xs text-rose-900 dark:text-rose-200"
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <AlertCircle
                              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold">Koneksi gagal</p>
                              <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                                {dbPingState.result.message}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => void handlePingDatabase()}
                            className="shrink-0 border-rose-500/40 bg-card text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            <span>Coba Lagi</span>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={dbPingState.status === 'checking' || !folderPath}
                          onClick={() => void handlePingDatabase()}
                          className="w-full"
                        >
                          {dbPingState.status === 'checking' ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              <span>Mengecek koneksi...</span>
                            </>
                          ) : (
                            <>
                              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Cek Koneksi (Ping)</span>
                            </>
                          )}
                        </Button>
                      )}
                    </div>

                    <details open={dbPingState.status === 'error'} className="group px-4 py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
                        <span className="truncate">
                          Detail Koneksi Server (
                          {dbConfig.engine === 'sqlite'
                            ? '.env.example'
                            : `${dbConfig.host || 'localhost'}:${dbConfig.port || DEFAULT_DB_PORTS[dbConfig.engine] || '5432'} & .env`}
                          )
                        </span>
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-open:rotate-90"
                          aria-hidden="true"
                        />
                      </summary>

                      <div className="mt-3 space-y-3">
                        {dbConfig.engine !== 'sqlite' && (
                          <>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div>
                                <Label htmlFor="prd-db-user" className="mb-1.5 text-xs">
                                  Username
                                </Label>
                                <Input
                                  id="prd-db-user"
                                  value={dbConfig.username}
                                  onChange={(e) => updateDbConfig({ username: e.target.value })}
                                  placeholder="postgres"
                                  autoComplete="off"
                                  className="h-8 font-mono text-xs"
                                />
                              </div>

                              <div>
                                <Label htmlFor="prd-db-password" className="mb-1.5 text-xs">
                                  Password
                                </Label>
                                <div className="relative flex items-center">
                                  <Input
                                    id="prd-db-password"
                                    type={showDbPassword ? 'text' : 'password'}
                                    value={dbConfig.password}
                                    onChange={(e) => updateDbConfig({ password: e.target.value })}
                                    placeholder="Kosongkan jika belum ada"
                                    autoComplete="off"
                                    className="h-8 pr-9 font-mono text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowDbPassword((v) => !v)}
                                    className="absolute right-2 cursor-pointer text-muted-foreground transition hover:text-foreground"
                                    aria-label={showDbPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                    title={showDbPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                  >
                                    {showDbPassword ? (
                                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                              <div className="col-span-2">
                                <Label htmlFor="prd-db-host" className="mb-1.5 text-xs">
                                  Host / Alamat Server
                                </Label>
                                <Input
                                  id="prd-db-host"
                                  value={dbConfig.host}
                                  onChange={(e) => updateDbConfig({ host: e.target.value })}
                                  placeholder="localhost"
                                  className="h-8 font-mono text-xs"
                                />
                              </div>

                              <div>
                                <Label htmlFor="prd-db-port" className="mb-1.5 text-xs">
                                  Port
                                </Label>
                                <Input
                                  id="prd-db-port"
                                  value={dbConfig.port}
                                  onChange={(e) => updateDbConfig({ port: e.target.value })}
                                  placeholder={DEFAULT_DB_PORTS[dbConfig.engine] || '5432'}
                                  className="h-8 font-mono text-xs"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-[9px] bg-secondary/60 px-3 py-2">
                              <Label
                                htmlFor="prd-db-ssl-switch"
                                className="cursor-pointer text-xs text-foreground"
                              >
                                Koneksi aman (SSL / Cloud DB)
                              </Label>
                              <Switch
                                id="prd-db-ssl-switch"
                                checked={dbConfig.ssl}
                                onCheckedChange={(checked) => updateDbConfig({ ssl: checked })}
                              />
                            </div>
                          </>
                        )}

                        <div className="flex items-start gap-2 rounded-[9px] bg-emerald-500/10 p-2.5 text-[11px] leading-relaxed text-emerald-900 dark:text-emerald-200">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                          <span>
                            <strong>Aman:</strong> Kredensial hanya tersimpan di <code className="font-mono">.env</code> (otomatis masuk <code className="font-mono">.gitignore</code>). AI hanya membaca <code className="font-mono">.env.example</code>.
                          </span>
                        </div>

                        <pre className="overflow-x-auto rounded-[9px] bg-secondary/70 p-2.5 font-mono text-[10px] leading-relaxed text-foreground">
                          {envExamplePreview}
                        </pre>
                      </div>
                    </details>
                  </Card>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
