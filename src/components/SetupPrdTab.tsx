import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Container,
  Database,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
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
    getRoleAffectedCount,
    setActiveTab,
    setMigrationModalOpen,
    clearStackMigration,
  } = useProjectStore();
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [pendingDeleteRoleId, setPendingDeleteRoleId] = useState<string | null>(null);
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
                    <Label htmlFor="prd-project-name" className="mb-1.5">Nama Proyek</Label>
                    <Input
                      id="prd-project-name"
                      value={prd.projectName}
                      onChange={(e) => updatePrd({ projectName: e.target.value })}
                      placeholder="Contoh: Aplikasi Kasir TokoKu"
                    />
                  </div>

                  <div>
                    <Label className="mb-1.5">Bahasa File &amp; Prompt</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={prd.language === 'id'}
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
                        aria-pressed={prd.language === 'en'}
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
                  <Label htmlFor="prd-description" className="mb-1.5">Deskripsi Singkat Aplikasi</Label>
                  <Textarea
                    id="prd-description"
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
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <span>Tech Stack</span>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Pilih paket stack resmi. Pilihan dikunci agar struktur folder dan kode dari AI tetap konsisten.
                    </CardDescription>
                  </div>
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
              </CardHeader>
              <CardContent className="space-y-4">
                <div
                  role="radiogroup"
                  aria-label="Pilih Tech Stack proyek"
                  className="divide-y divide-border overflow-hidden rounded-lg border border-border"
                >
                  {TECH_STACK_PROFILES.map((profile) => {
                    const isSelected = activeStack.id === profile.id;
                    const dbLabel = isSelected
                      ? formatDatabaseLayerLabel(profile, dbEngineLabel)
                      : profile.layers.orm
                        ? `${DATABASE_ENGINE_LABELS[profile.defaultDbEngine ?? 'postgresql']} + ${profile.layers.orm}`
                        : null;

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
                          'flex w-full cursor-pointer items-start gap-3 px-3.5 py-3 text-left transition-colors',
                          isSelected
                            ? 'bg-secondary/75 text-foreground'
                            : 'bg-background/40 text-foreground hover:bg-secondary/35',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                            isSelected
                              ? 'border-primary bg-primary'
                              : 'border-input bg-card',
                          )}
                        >
                          {isSelected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {profile.shortName}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                              {profile.summaryId}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:border-sky-800 dark:bg-sky-950/80 dark:text-sky-200">
                              <span className="opacity-75">Frontend:</span>
                              <span>{profile.layers.frontend}</span>
                            </span>

                            {profile.layers.backend && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800 dark:border-violet-800 dark:bg-violet-950/80 dark:text-violet-200">
                                <span className="opacity-75">Server:</span>
                                <span>{profile.layers.backend}</span>
                              </span>
                            )}

                            {dbLabel ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-200">
                                <span className="opacity-75">Database:</span>
                                <span>{dbLabel}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                Hanya Browser (Tanpa Server &amp; Database)
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!isStatic && (
                  <label className="flex cursor-pointer items-start gap-3 border-t border-border pt-4">
                    <input
                      type="checkbox"
                      checked={useDocker}
                      onChange={(e) => updatePrd({ useDocker: e.target.checked })}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Container className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Gunakan Docker (Dockerfile &amp; docker-compose.yml)</span>
                      </span>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        Jika aktif, AI menyiapkan container aplikasi dan database dari .env. Perubahan tercatat otomatis di Riwayat proyek.
                      </p>
                    </div>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-[11px] text-muted-foreground">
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
                  {!isStatic && (
                    <span>
                      Docker:{' '}
                      <strong className="font-medium text-foreground">
                        {useDocker ? 'Aktif' : 'Nonaktif'}
                      </strong>
                    </span>
                  )}
                </div>

                {migration && (
                  <div className="space-y-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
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
              </CardContent>
            </Card>

            <UiDesignSystemCard />
          </div>

          <div className="space-y-5 lg:col-span-5">
            {isStatic ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Monitor className="h-4 w-4 text-sky-500 dark:text-sky-400" />
                    <span>Mode Static (HTML + CSS + JS)</span>
                  </CardTitle>
                  <CardDescription>
                    Preset statis menonaktifkan Database (<code className="font-mono text-[11px]">.env</code>), Endpoint Server, dan Role secara otomatis.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs text-muted-foreground">
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sky-900 dark:text-sky-200">
                    Kanvas otomatis disederhanakan menjadi <strong>1 layer Browser (Pages)</strong> agar fokus merancang halaman web statis, desain UI, dan prompt HTML/CSS/JS.
                  </div>
                  <p>
                    File yang disinkronkan: <code className="font-mono text-[11px]">docs/specs/PRD.md</code>,{' '}
                    <code className="font-mono text-[11px]">docs/specs/DESIGN_SYSTEM.md</code>,{' '}
                    <code className="font-mono text-[11px]">docs/specs/ARCHITECTURE.md</code>,{' '}
                    <code className="font-mono text-[11px]">AGENTS.md</code>, dan{' '}
                    <code className="font-mono text-[11px]">GEMINI.md</code>.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                <Card className="flex flex-col">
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
                      aria-label="Nama role baru"
                      className="text-xs"
                    />
                    <Button type="submit" className="shrink-0">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tambah</span>
                    </Button>
                  </div>
                  <Input
                    value={newRoleDesc}
                    onChange={(e) => setNewRoleDesc(e.target.value)}
                    placeholder="Deskripsi tugas role (opsional)"
                    aria-label="Deskripsi role baru"
                    className="h-8 border-border text-xs text-muted-foreground"
                  />
                </form>

                <div className="mt-4 flex-1">
                  {prd.roles.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                      Belum ada Role. Semua halaman dan fitur otomatis terbuka untuk umum sampai Anda menambah Role.
                    </div>
                  ) : (
                    <div className="divide-y divide-border rounded-lg border border-border bg-background/50">
                      {prd.roles.map((role) => {
                        const affectedCount = getRoleAffectedCount(role.id);
                        const isConfirming = pendingDeleteRoleId === role.id;
                        return (
                          <div
                            key={role.id}
                            className="space-y-1.5 p-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Input
                                value={role.name}
                                onChange={(e) => updateRole(role.id, e.target.value, role.description)}
                                aria-label={`Nama role ${role.name}`}
                                className="h-7 flex-1 border-border bg-card px-2.5 text-xs font-semibold"
                              />
                              {isConfirming ? (
                                <div className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-200">
                                  <AlertTriangle className="h-3 w-3 text-amber-500" aria-hidden="true" />
                                  <span>{affectedCount} elemen</span>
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
                                  className="h-7 w-7 hover:text-rose-600 dark:hover:text-rose-400"
                                  aria-label={`Hapus role ${role.name}`}
                                  title="Hapus Role"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                            <Input
                              value={role.description}
                              onChange={(e) => updateRole(role.id, role.name, e.target.value)}
                              placeholder="Deskripsi tugas role..."
                              aria-label={`Deskripsi role ${role.name}`}
                              className="h-7 border-border/80 bg-card/60 px-2.5 text-[11px] text-muted-foreground"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Konfigurasi Database (.env)</span>
                </CardTitle>
                <CardDescription>
                  Otomatis membuat <code className="font-mono text-[11px]">.env</code> (rahasia, otomatis masuk <code className="font-mono text-[11px]">.gitignore</code>) dan <code className="font-mono text-[11px]">.env.example</code> (template aman untuk AI).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3.5">
                <div>
                  <Label htmlFor="prd-db-engine" className="mb-1.5">Jenis Database (Engine)</Label>
                  <Select
                    id="prd-db-engine"
                    value={dbConfig.engine}
                    onChange={(e) => handleDbEngineChange(e.target.value as DatabaseEngine)}
                  >
                    <option value="postgresql">{DATABASE_ENGINE_LABELS.postgresql}</option>
                    <option value="mysql">{DATABASE_ENGINE_LABELS.mysql}</option>
                    <option value="sqlite">{DATABASE_ENGINE_LABELS.sqlite} (File lokal, paling sederhana)</option>
                    <option value="mariadb">{DATABASE_ENGINE_LABELS.mariadb}</option>
                    <option value="mongodb">{DATABASE_ENGINE_LABELS.mongodb}</option>
                  </Select>
                </div>

                {dbConfig.engine === 'sqlite' ? (
                  <div>
                    <Label htmlFor="prd-db-sqlite-path" className="mb-1.5">Lokasi File Database</Label>
                    <Input
                      id="prd-db-sqlite-path"
                      value={dbConfig.sqlitePath}
                      onChange={(e) => updateDbConfig({ sqlitePath: e.target.value })}
                      placeholder="./dev.db"
                      className="font-mono text-xs"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <Label htmlFor="prd-db-name" className="mb-1.5">Nama Database</Label>
                      <Input
                        id="prd-db-name"
                        value={dbConfig.databaseName}
                        onChange={(e) => updateDbConfig({ databaseName: e.target.value })}
                        placeholder="tokoku_db"
                        className="font-mono text-xs"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="prd-db-user" className="mb-1.5">Username</Label>
                        <Input
                          id="prd-db-user"
                          value={dbConfig.username}
                          onChange={(e) => updateDbConfig({ username: e.target.value })}
                          placeholder="postgres"
                          autoComplete="off"
                          className="font-mono text-xs"
                        />
                      </div>

                      <div>
                        <Label htmlFor="prd-db-password" className="mb-1.5">Password</Label>
                        <div className="relative flex items-center">
                          <Input
                            id="prd-db-password"
                            type={showDbPassword ? 'text' : 'password'}
                            value={dbConfig.password}
                            onChange={(e) => updateDbConfig({ password: e.target.value })}
                            placeholder="Kosongkan jika belum ada"
                            autoComplete="off"
                            className="pr-9 font-mono text-xs"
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
                        <Label htmlFor="prd-db-host" className="mb-1.5">Host / Alamat Server</Label>
                        <Input
                          id="prd-db-host"
                          value={dbConfig.host}
                          onChange={(e) => updateDbConfig({ host: e.target.value })}
                          placeholder="localhost"
                          className="font-mono text-xs"
                        />
                      </div>

                      <div>
                        <Label htmlFor="prd-db-port" className="mb-1.5">Port</Label>
                        <Input
                          id="prd-db-port"
                          value={dbConfig.port}
                          onChange={(e) => updateDbConfig({ port: e.target.value })}
                          placeholder={DEFAULT_DB_PORTS[dbConfig.engine] || '5432'}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={dbConfig.ssl}
                        onChange={(e) => updateDbConfig({ ssl: e.target.checked })}
                        className="h-3.5 w-3.5 rounded accent-emerald-600"
                      />
                      <span>Gunakan koneksi aman (SSL / Cloud DB)</span>
                    </label>
                  </>
                )}

                <div className="space-y-2 border-t border-border pt-3">
                  {dbPingState.status === 'connected' && dbPingState.result ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-start justify-between gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs text-emerald-900 dark:text-emerald-200"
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
                      className="flex items-start justify-between gap-2.5 rounded-lg border border-rose-500/45 bg-rose-500/10 p-2.5 text-xs text-rose-900 dark:text-rose-200"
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

                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] leading-relaxed text-emerald-900 dark:text-emerald-200">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    <strong>Aman:</strong> Username & password hanya disimpan di <code className="font-mono">.env</code> (otomatis masuk <code className="font-mono">.gitignore</code>). Prompt AI hanya mengirim struktur <code className="font-mono">.env.example</code>.
                  </span>
                </div>

                <details className="rounded-lg border border-border bg-background/70 px-3 py-2">
                  <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground select-none hover:text-foreground">
                    Lihat struktur .env.example yang dikirim ke AI
                  </summary>
                  <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-card p-2.5 font-mono text-[10px] leading-relaxed text-foreground">
                    {envExamplePreview}
                  </pre>
                </details>
              </CardContent>
            </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
