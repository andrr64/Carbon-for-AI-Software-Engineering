import { useState } from 'react';
import { ChevronDown, Database, Plus, Trash2, Unlink } from 'lucide-react';
import {
  COLUMN_TYPE_OPTIONS,
  DATABASE_ID_TYPE_OPTIONS,
  ON_DELETE_OPTIONS,
  formatColumnTypeShortLabel,
  formatDbCardinalityTag,
  getEffectiveColumnFlags,
  getEffectiveIdType,
  getOnDeletePrismaAction,
  getPrismaColumnTypeHint,
  getPrismaIdDefinition,
  getTableTargetColumns,
  sanitizeMaxLength,
} from '@/shared/dbTypes';
import { normalizeDatabaseConfig } from '@/shared/envConfig';
import type {
  ColumnType,
  DatabaseColumn,
  DatabaseIdType,
  DatabaseNodeData,
  DbCardinality,
  DbOnDeleteAction,
  VcmNode,
} from '@/shared/types';
import { getRelatedDbRelations } from '@/shared/validation';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { InspectorLayout } from './InspectorLayout';

interface DatabaseInspectorProps {
  node: VcmNode<DatabaseNodeData>;
}

export function DatabaseInspector({ node }: DatabaseInspectorProps) {
  const { project, updateDatabaseData, deleteNode, setSelection } = useProjectStore();
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<ColumnType>('text');
  const [expandedColId, setExpandedColId] = useState<string | null>(null);

  if (!project) return null;

  const lang = project.prd.language;
  const dbCfg = normalizeDatabaseConfig(project.prd.databaseConfig, project.prd.projectName);
  const currentIdType = getEffectiveIdType(node.data.idType);
  const currentIdOption =
    DATABASE_ID_TYPE_OPTIONS.find((opt) => opt.value === currentIdType) ??
    DATABASE_ID_TYPE_OPTIONS[0];
  const idPrismaDef = getPrismaIdDefinition(currentIdType, dbCfg.engine);
  const relations = getRelatedDbRelations(project, new Set([node.id]));
  const otherTables = project.nodes.filter(
    (n): n is VcmNode<DatabaseNodeData> => n.type === 'database' && n.id !== node.id,
  );
  const tableById = new Map(otherTables.map((t) => [t.id, t]));

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    const newId = `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const col: DatabaseColumn = {
      id: newId,
      name: trimmed,
      type: newColType,
      required: true,
      notes: '',
    };
    updateDatabaseData(node.id, {
      columns: [...node.data.columns, col],
    });
    setNewColName('');
    setExpandedColId(newId);
  };

  const updateColumn = (colId: string, partial: Partial<DatabaseColumn>) => {
    updateDatabaseData(node.id, {
      columns: node.data.columns.map((c) => (c.id === colId ? { ...c, ...partial } : c)),
    });
  };

  const removeColumn = (colId: string) => {
    if (expandedColId === colId) setExpandedColId(null);
    updateDatabaseData(node.id, {
      columns: node.data.columns.filter((c) => c.id !== colId),
    });
  };

  const handleTogglePrimaryKey = (col: DatabaseColumn) => {
    const flags = getEffectiveColumnFlags(col);
    if (flags.isPrimaryKey) {
      updateColumn(col.id, { isPrimaryKey: false });
    } else {
      updateColumn(col.id, { isPrimaryKey: true, required: true, isUnique: true });
    }
  };

  const handleSelectFkTable = (col: DatabaseColumn, targetTableId: string) => {
    if (!targetTableId) {
      updateColumn(col.id, { foreignKey: undefined });
      return;
    }
    const targetTable = tableById.get(targetTableId);
    const defaultTargetCol = targetTable ? getTableTargetColumns(targetTable.data)[0]?.name ?? 'id' : 'id';
    updateColumn(col.id, {
      foreignKey: {
        targetTableId,
        targetColumn:
          col.foreignKey?.targetTableId === targetTableId
            ? col.foreignKey.targetColumn
            : defaultTargetCol,
        cardinality: col.foreignKey?.cardinality ?? 'one_to_many',
        onDelete: col.foreignKey?.onDelete ?? 'restrict',
      },
    });
  };

  return (
    <InspectorLayout
      icon={<Database className="h-4 w-4" />}
      iconBadgeClass="bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
      typeLabel="Tabel Data"
      title={node.data.name.trim() || 'Tabel Tanpa Nama'}
      deleteLabel="Hapus tabel ini"
      onDelete={() => void deleteNode(node.id)}
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="db-table-name" className="mb-1.5">
            Nama Tabel
          </Label>
          <Input
            id="db-table-name"
            value={node.data.name}
            onChange={(e) => updateDatabaseData(node.id, { name: e.target.value })}
            className="font-mono"
            placeholder="Contoh: produk, transaksi"
          />
        </div>

        <div>
          <Label htmlFor="db-table-desc" className="mb-1.5">
            Kegunaan
          </Label>
          <Input
            id="db-table-desc"
            value={node.data.description}
            onChange={(e) => updateDatabaseData(node.id, { description: e.target.value })}
            placeholder="Contoh: Menyimpan daftar barang dan harganya"
            className="text-xs"
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label htmlFor="db-id-type">Primary Key (id)</Label>
        <Select
          id="db-id-type"
          value={currentIdType}
          onChange={(e) => updateDatabaseData(node.id, { idType: e.target.value as DatabaseIdType })}
          className="h-8 bg-background/60 text-xs"
        >
          {DATABASE_ID_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Otomatis unik & wajib. {lang === 'id' ? currentIdOption.descriptionId : currentIdOption.descriptionEn}
        </p>
        <code className="block overflow-x-auto rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-[10px] text-foreground">
          {idPrismaDef.prismaLine}
        </code>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <div>
          <Label>Kolom ({node.data.columns.length})</Label>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Klik baris kolom untuk mengubah aturan, batas karakter, atau Foreign Key.
          </p>
        </div>

        <form onSubmit={handleAddColumn} className="flex gap-1.5">
          <Input
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            aria-label="Nama kolom baru"
            placeholder="Nama kolom..."
            className="h-8 min-w-0 flex-1 bg-background/60 px-2.5 font-mono text-xs"
          />
          <Select
            value={newColType}
            onChange={(e) => setNewColType(e.target.value as ColumnType)}
            aria-label="Tipe kolom baru"
            className="h-8 w-[112px] shrink-0 bg-background/60 px-2 text-xs"
          >
            {COLUMN_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>
                {lang === 'id' ? t.labelId : t.labelEn}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" variant="secondary" className="h-8 shrink-0 px-2.5">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah</span>
          </Button>
        </form>

        <p className="text-[11px] text-muted-foreground">
          Sistem otomatis menambah <span className="font-mono">id</span>,{' '}
          <span className="font-mono">created_at</span>, dan{' '}
          <span className="font-mono">updated_at</span>.
        </p>

        {node.data.columns.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
            Belum ada kolom kustom. Ketik nama kolom di atas lalu tekan Tambah.
          </p>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {node.data.columns.map((col) => {
              const flags = getEffectiveColumnFlags(col);
              const fk = col.foreignKey;
              const targetTable = fk ? tableById.get(fk.targetTableId) : undefined;
              const isExpanded = expandedColId === col.id;

              const summaryParts: string[] = [];
              if (flags.isPrimaryKey) summaryParts.push('PK');
              if (flags.required && !flags.isPrimaryKey) summaryParts.push('Wajib');
              else if (!flags.required) summaryParts.push('Opsional');
              if (flags.isUnique && !flags.isPrimaryKey) summaryParts.push('Unik');
              if (flags.isIndexed) summaryParts.push('Index');
              if (col.defaultValue?.trim()) summaryParts.push(`Default: ${col.defaultValue.trim()}`);
              const notePreview = col.notes.trim();

              return (
                <div key={col.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedColId((cur) => (cur === col.id ? null : col.id))}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isExpanded ? 'bg-muted/55' : 'hover:bg-muted/35',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-xs font-semibold text-foreground">
                          {col.name.trim() || 'tanpa_nama'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {summaryParts.join(' · ')}
                        {fk && targetTable && (
                          <>
                            {summaryParts.length > 0 ? ' · ' : ''}
                            <span className="font-medium text-teal-700 dark:text-teal-300">
                              FK → {targetTable.data.name}.{fk.targetColumn}
                            </span>
                          </>
                        )}
                        {notePreview && !fk ? ` · ${notePreview}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatColumnTypeShortLabel(col)}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 text-muted-foreground transition-transform duration-150',
                          isExpanded && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-border/70 bg-muted/25 px-3 py-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor={`col-name-${col.id}`} className="mb-1 text-[11px]">
                            Nama Kolom
                          </Label>
                          <Input
                            id={`col-name-${col.id}`}
                            value={col.name}
                            onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                            className="h-8 bg-card px-2 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <Label htmlFor={`col-type-${col.id}`} className="mb-1 text-[11px]">
                            Tipe Data
                          </Label>
                          <Select
                            id={`col-type-${col.id}`}
                            value={col.type}
                            onChange={(e) => updateColumn(col.id, { type: e.target.value as ColumnType })}
                            className="h-8 bg-card px-2 text-xs"
                          >
                            {COLUMN_TYPE_OPTIONS.map((t) => (
                              <option key={t.value} value={t.value}>
                                {lang === 'id' ? t.labelId : t.labelEn}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      {col.type === 'text' && (
                        <div>
                          <Label htmlFor={`col-max-${col.id}`} className="mb-1 text-[11px]">
                            Maks. Karakter (opsional)
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id={`col-max-${col.id}`}
                              type="text"
                              inputMode="numeric"
                              value={col.maxLength ?? ''}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D+/g, '');
                                updateColumn(col.id, {
                                  maxLength: digits ? sanitizeMaxLength(Number(digits)) : undefined,
                                });
                              }}
                              placeholder="Tanpa batas"
                              className="h-8 w-28 shrink-0 bg-card px-2.5 font-mono text-xs"
                            />
                            {col.maxLength ? (
                              <code className="truncate rounded bg-muted px-2 py-1 font-mono text-[10px] text-foreground">
                                {getPrismaColumnTypeHint('text', dbCfg.engine, col.maxLength)}
                              </code>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                Kosongkan jika bebas
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <fieldset className="space-y-1.5">
                        <legend className="text-[11px] font-medium text-foreground">
                          Aturan Kolom
                        </legend>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-0.5">
                          <label
                            className={cn(
                              'flex items-center gap-2 text-xs text-foreground',
                              flags.isPrimaryKey ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={flags.required}
                              disabled={flags.isPrimaryKey}
                              onChange={(e) => updateColumn(col.id, { required: e.target.checked })}
                              className="h-3.5 w-3.5 accent-emerald-700"
                            />
                            <span>Wajib diisi</span>
                          </label>

                          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                            <input
                              type="checkbox"
                              checked={flags.isPrimaryKey}
                              onChange={() => handleTogglePrimaryKey(col)}
                              className="h-3.5 w-3.5 accent-emerald-700"
                            />
                            <span>Primary Key</span>
                          </label>

                          <label
                            className={cn(
                              'flex items-center gap-2 text-xs text-foreground',
                              flags.isPrimaryKey ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={flags.isUnique}
                              disabled={flags.isPrimaryKey}
                              onChange={(e) => updateColumn(col.id, { isUnique: e.target.checked })}
                              className="h-3.5 w-3.5 accent-emerald-700"
                            />
                            <span>Unik</span>
                          </label>

                          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                            <input
                              type="checkbox"
                              checked={flags.isIndexed}
                              onChange={(e) => updateColumn(col.id, { isIndexed: e.target.checked })}
                              className="h-3.5 w-3.5 accent-emerald-700"
                            />
                            <span>Index</span>
                          </label>
                        </div>
                        {flags.isPrimaryKey && (
                          <p className="text-[11px] text-muted-foreground">
                            Primary Key otomatis mengaktifkan Wajib diisi dan Unik.
                          </p>
                        )}
                      </fieldset>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor={`col-default-${col.id}`} className="mb-1 text-[11px]">
                            Nilai Default
                          </Label>
                          <Input
                            id={`col-default-${col.id}`}
                            value={col.defaultValue ?? ''}
                            onChange={(e) => updateColumn(col.id, { defaultValue: e.target.value })}
                            placeholder="Opsional"
                            className="h-8 bg-card px-2 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <Label htmlFor={`col-note-${col.id}`} className="mb-1 text-[11px]">
                            Catatan
                          </Label>
                          <Input
                            id={`col-note-${col.id}`}
                            value={col.notes}
                            onChange={(e) => updateColumn(col.id, { notes: e.target.value })}
                            placeholder="Opsional"
                            className="h-8 bg-card px-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-border/60 pt-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor={`fk-tbl-${col.id}`} className="text-[11px]">
                            Foreign Key (opsional)
                          </Label>
                          {fk && (
                            <button
                              type="button"
                              onClick={() => updateColumn(col.id, { foreignKey: undefined })}
                              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                            >
                              <Unlink className="h-3 w-3" aria-hidden="true" />
                              Lepas FK
                            </button>
                          )}
                        </div>

                        {otherTables.length === 0 ? (
                          <p className="text-[11px] text-muted-foreground">
                            Tambahkan tabel lain di kanvas untuk menghubungkan Foreign Key.
                          </p>
                        ) : (
                          <>
                            <Select
                              id={`fk-tbl-${col.id}`}
                              value={fk?.targetTableId ?? ''}
                              onChange={(e) => handleSelectFkTable(col, e.target.value)}
                              className="h-8 bg-card px-2 font-mono text-xs"
                            >
                              <option value="">Tidak terhubung</option>
                              {otherTables.map((tbl) => (
                                <option key={tbl.id} value={tbl.id}>
                                  {tbl.data.name}
                                </option>
                              ))}
                            </Select>

                            {fk && targetTable && (
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label htmlFor={`fk-col-${col.id}`} className="mb-1 text-[11px]">
                                    Kolom Target
                                  </Label>
                                  <Select
                                    id={`fk-col-${col.id}`}
                                    value={fk.targetColumn}
                                    onChange={(e) =>
                                      updateColumn(col.id, {
                                        foreignKey: { ...fk, targetColumn: e.target.value },
                                      })
                                    }
                                    className="h-8 bg-card px-2 font-mono text-xs"
                                  >
                                    {getTableTargetColumns(targetTable.data).map((opt) => (
                                      <option key={opt.name} value={opt.name}>
                                        {opt.name}
                                        {opt.isPrimaryKey ? ' (PK)' : opt.isUnique ? ' (UQ)' : ''}
                                      </option>
                                    ))}
                                  </Select>
                                </div>

                                <div>
                                  <Label htmlFor={`fk-card-${col.id}`} className="mb-1 text-[11px]">
                                    Relasi
                                  </Label>
                                  <Select
                                    id={`fk-card-${col.id}`}
                                    value={fk.cardinality}
                                    onChange={(e) =>
                                      updateColumn(col.id, {
                                        foreignKey: {
                                          ...fk,
                                          cardinality: e.target.value as DbCardinality,
                                        },
                                      })
                                    }
                                    className="h-8 bg-card px-2 text-xs"
                                  >
                                    <option value="one_to_many">1 : N (Satu ke Banyak)</option>
                                    <option value="one_to_one">1 : 1 (Satu ke Satu)</option>
                                    <option value="many_to_many">M : N (Banyak ke Banyak)</option>
                                  </Select>
                                </div>

                                <div className="col-span-2">
                                  <Label htmlFor={`fk-del-${col.id}`} className="mb-1 text-[11px]">
                                    Saat {targetTable.data.name} dihapus (On Delete)
                                  </Label>
                                  <Select
                                    id={`fk-del-${col.id}`}
                                    value={fk.onDelete}
                                    onChange={(e) =>
                                      updateColumn(col.id, {
                                        foreignKey: {
                                          ...fk,
                                          onDelete: e.target.value as DbOnDeleteAction,
                                        },
                                      })
                                    }
                                    className="h-8 bg-card px-2 text-xs"
                                  >
                                    {ON_DELETE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {lang === 'id' ? opt.labelId : opt.labelEn}
                                      </option>
                                    ))}
                                  </Select>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center justify-end border-t border-border/60 pt-2">
                        <button
                          type="button"
                          onClick={() => removeColumn(col.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus kolom
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label>Relasi ({relations.length})</Label>
        {relations.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Belum ada relasi. Atur Foreign Key di dalam kolom atau tarik garis ke tabel lain.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card text-xs">
            {relations.map((rel) => {
              const hasCols = rel.edge.sourceColumn && rel.edge.targetColumn;
              return (
                <li key={rel.edge.id}>
                  <button
                    type="button"
                    onClick={() => setSelection(null, rel.edge.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {hasCols
                          ? `${rel.sourceName}.${rel.edge.sourceColumn} → ${rel.targetName}.${rel.edge.targetColumn}`
                          : rel.sentence}
                      </p>
                      {rel.edge.onDelete && (
                        <p className="text-[11px] text-muted-foreground">
                          onDelete: {getOnDeletePrismaAction(rel.edge.onDelete)}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      {formatDbCardinalityTag(rel.edge.cardinality)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </InspectorLayout>
  );
}
