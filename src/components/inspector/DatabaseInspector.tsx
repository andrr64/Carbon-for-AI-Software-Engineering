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
import { InspectorDisclosure } from './InspectorDisclosure';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface DatabaseInspectorProps {
  node: VcmNode<DatabaseNodeData>;
}

export function DatabaseInspector({ node }: DatabaseInspectorProps) {
  const { project, updateDatabaseData, deleteNode, requestDelete, setSelection, showToast } =
    useProjectStore();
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
      icon={<Database className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
      typeLabel="Tabel Data"
      title={node.data.name.trim() || 'Tabel Tanpa Nama'}
      scrollResetKey={node.id}
      deleteLabel="Hapus tabel ini"
      deleteConfirmTitle={`Hapus Tabel "${node.data.name.trim() || 'Tanpa Nama'}"?`}
      deleteConfirmDescription={`Tabel ini beserta ${node.data.columns.length} kolom dan ${relations.length} relasi terkait akan dihapus.`}
      onDelete={() => void deleteNode(node.id)}
    >
      <InspectorCard>
        <div>
          <Label htmlFor="db-table-name" className="mb-1.5">
            Nama Tabel
          </Label>
          <Input
            id="db-table-name"
            value={node.data.name}
            onChange={(e) => updateDatabaseData(node.id, { name: e.target.value })}
            className="font-mono"
            placeholder="Mis. produk, pelanggan, pesanan"
          />
        </div>

        <div>
          <Label htmlFor="db-table-desc" className="mb-1.5">
            Untuk menyimpan apa?
          </Label>
          <Input
            id="db-table-desc"
            value={node.data.description}
            onChange={(e) => updateDatabaseData(node.id, { description: e.target.value })}
            placeholder="Mis. Daftar barang beserta stok dan harganya"
          />
        </div>
      </InspectorCard>

      <InspectorCard>
        <div>
          <Label>Data di Tabel Ini ({node.data.columns.length})</Label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Klik baris data untuk mengatur aturan atau menghapusnya.
          </p>
        </div>

        <form onSubmit={handleAddColumn} className="flex gap-1.5">
          <Input
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            aria-label="Nama data baru"
            placeholder="Nama data..."
            className="h-9 min-w-0 flex-1 bg-background/60 px-2.5 font-mono text-sm"
          />
          <Select
            value={newColType}
            onChange={(e) => setNewColType(e.target.value as ColumnType)}
            aria-label="Jenis data baru"
            className="h-9 w-[124px] shrink-0 bg-background/60 px-2 text-xs"
          >
            {COLUMN_TYPE_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>
                {lang === 'id' ? t.labelId : t.labelEn}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" variant="secondary" className="h-9 shrink-0 px-3">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah</span>
          </Button>
        </form>

        <p className="text-xs text-muted-foreground">
          Nomor ID dan waktu simpan dibuat otomatis.
        </p>

        {node.data.columns.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border bg-secondary/30 px-4 py-4 text-center text-xs leading-relaxed text-muted-foreground">
            Belum ada data. Ketik nama data di atas lalu tekan Tambah.
          </p>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border dark:border-white/[0.08]">
            {node.data.columns.map((col) => {
              const flags = getEffectiveColumnFlags(col);
              const fk = col.foreignKey;
              const targetTable = fk ? tableById.get(fk.targetTableId) : undefined;
              const isExpanded = expandedColId === col.id;

              const summaryParts: string[] = [];
              if (flags.isPrimaryKey) summaryParts.push('Kunci utama');
              if (flags.required && !flags.isPrimaryKey) summaryParts.push('Wajib diisi');
              else if (!flags.required) summaryParts.push('Opsional');
              if (flags.isUnique && !flags.isPrimaryKey) summaryParts.push('Tidak boleh sama');
              if (flags.isIndexed) summaryParts.push('Diindeks');
              if (col.defaultValue?.trim()) summaryParts.push(`Default: ${col.defaultValue.trim()}`);
              const notePreview = col.notes.trim();

              const techParts: string[] = [];
              if (flags.isPrimaryKey) techParts.push('Kunci utama');
              if (flags.isIndexed) techParts.push('Index');
              if (col.defaultValue?.trim()) techParts.push('Default terisi');
              if (fk && targetTable) techParts.push(`Terhubung ke ${targetTable.data.name}`);
              const techSummary =
                techParts.length > 0 ? techParts.join(', ') : 'Kunci utama, Index, Foreign Key';

              return (
                <div key={col.id}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedColId((cur) => (cur === col.id ? null : col.id))}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isExpanded ? 'bg-muted/55' : 'hover:bg-muted/35',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[13px] font-semibold text-foreground">
                        {col.name.trim() || 'tanpa_nama'}
                      </span>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {summaryParts.join(' · ')}
                        {fk && targetTable && (
                          <>
                            {summaryParts.length > 0 ? ' · ' : ''}
                            <span className="font-medium text-teal-700 dark:text-teal-300">
                              Terhubung ke {targetTable.data.name}
                            </span>
                          </>
                        )}
                        {notePreview && !fk ? ` · ${notePreview}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatColumnTypeShortLabel(col)}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 text-muted-foreground transition-transform duration-150',
                          isExpanded && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="space-y-4 border-t border-border/80 bg-secondary/45 px-3.5 py-3.5 dark:bg-secondary/55">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <Label htmlFor={`col-name-${col.id}`} className="mb-1 text-xs">
                            Nama data
                          </Label>
                          <Input
                            id={`col-name-${col.id}`}
                            value={col.name}
                            onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                            className="h-9 bg-card px-2.5 font-mono text-sm"
                          />
                        </div>
                        <div>
                          <Label htmlFor={`col-type-${col.id}`} className="mb-1 text-xs">
                            Jenis data
                          </Label>
                          <Select
                            id={`col-type-${col.id}`}
                            value={col.type}
                            onChange={(e) => updateColumn(col.id, { type: e.target.value as ColumnType })}
                            className="h-9 bg-card px-2 text-sm"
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
                          <Label htmlFor={`col-max-${col.id}`} className="mb-1 text-xs">
                            Batas jumlah huruf (opsional)
                          </Label>
                          <div className="flex items-center gap-2.5">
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
                              className="h-9 w-32 shrink-0 bg-card px-2.5 font-mono text-sm"
                            />
                            <span className="text-xs text-muted-foreground">
                              {col.maxLength
                                ? `Maksimal ${col.maxLength} huruf`
                                : 'Kosongkan jika bebas'}
                            </span>
                          </div>
                        </div>
                      )}

                      <fieldset className="space-y-2">
                        <legend className="text-xs font-medium text-foreground">
                          Aturan dasar
                        </legend>
                        <div className="space-y-2 pt-0.5">
                          <label
                            className={cn(
                              'flex items-center gap-2.5 text-[13px] text-foreground',
                              flags.isPrimaryKey ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={flags.required}
                              disabled={flags.isPrimaryKey}
                              onChange={(e) => updateColumn(col.id, { required: e.target.checked })}
                              className="h-4 w-4 accent-emerald-700"
                            />
                            <span>Wajib diisi</span>
                          </label>

                          <label
                            className={cn(
                              'flex items-center gap-2.5 text-[13px] text-foreground',
                              flags.isPrimaryKey ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={flags.isUnique}
                              disabled={flags.isPrimaryKey}
                              onChange={(e) => updateColumn(col.id, { isUnique: e.target.checked })}
                              className="h-4 w-4 accent-emerald-700"
                            />
                            <span>Tidak boleh sama (Unik)</span>
                          </label>
                        </div>
                        {flags.isPrimaryKey && (
                          <p className="text-xs text-muted-foreground">
                            Kunci utama otomatis wajib diisi dan tidak boleh sama.
                          </p>
                        )}
                      </fieldset>

                      <div>
                        <Label htmlFor={`col-note-${col.id}`} className="mb-1 text-xs">
                          Catatan (opsional)
                        </Label>
                        <Input
                          id={`col-note-${col.id}`}
                          value={col.notes}
                          onChange={(e) => updateColumn(col.id, { notes: e.target.value })}
                          placeholder="Mis. Nomor HP aktif untuk WhatsApp"
                          className="h-9 bg-card px-2.5 text-sm"
                        />
                      </div>

                      <InspectorDisclosure
                        className="border-t border-border/60 pt-3"
                        title="Pengaturan lanjutan (Teknis)"
                        summary={techSummary}
                        defaultOpen={Boolean(
                          fk || flags.isPrimaryKey || flags.isIndexed || col.defaultValue?.trim(),
                        )}
                      >
                        <div className="space-y-2">
                          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-foreground">
                            <input
                              type="checkbox"
                              checked={flags.isPrimaryKey}
                              onChange={() => handleTogglePrimaryKey(col)}
                              className="h-4 w-4 accent-emerald-700"
                            />
                            <span>Primary Key (Kunci utama)</span>
                          </label>

                          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-foreground">
                            <input
                              type="checkbox"
                              checked={flags.isIndexed}
                              onChange={(e) => updateColumn(col.id, { isIndexed: e.target.checked })}
                              className="h-4 w-4 accent-emerald-700"
                            />
                            <span>Index pencarian cepat</span>
                          </label>
                        </div>

                        <div>
                          <Label htmlFor={`col-default-${col.id}`} className="mb-1 text-xs">
                            Nilai bawaan (Default)
                          </Label>
                          <Input
                            id={`col-default-${col.id}`}
                            value={col.defaultValue ?? ''}
                            onChange={(e) => updateColumn(col.id, { defaultValue: e.target.value })}
                            placeholder="Kosongkan jika tidak ada"
                            className="h-9 bg-card px-2.5 font-mono text-sm"
                          />
                        </div>

                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor={`fk-tbl-${col.id}`} className="text-xs">
                              Hubungkan ke tabel lain (Foreign Key)
                            </Label>
                            {fk && (
                              <button
                                type="button"
                                onClick={() => updateColumn(col.id, { foreignKey: undefined })}
                                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-red-600 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
                              >
                                <Unlink className="h-3 w-3" aria-hidden="true" />
                                Lepas
                              </button>
                            )}
                          </div>

                          {otherTables.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              Buat tabel lain di kanvas untuk menghubungkan data.
                            </p>
                          ) : (
                            <>
                              <Select
                                id={`fk-tbl-${col.id}`}
                                value={fk?.targetTableId ?? ''}
                                onChange={(e) => handleSelectFkTable(col, e.target.value)}
                                className="h-9 bg-card px-2.5 font-mono text-sm"
                              >
                                <option value="">Tidak terhubung</option>
                                {otherTables.map((tbl) => (
                                  <option key={tbl.id} value={tbl.id}>
                                    {tbl.data.name}
                                  </option>
                                ))}
                              </Select>

                              {fk && targetTable && (
                                <div className="grid grid-cols-2 gap-2.5">
                                  <div>
                                    <Label htmlFor={`fk-col-${col.id}`} className="mb-1 text-xs">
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
                                      className="h-9 bg-card px-2 font-mono text-xs"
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
                                    <Label htmlFor={`fk-card-${col.id}`} className="mb-1 text-xs">
                                      Jenis Hubungan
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
                                      className="h-9 bg-card px-2 text-xs"
                                    >
                                      <option value="one_to_many">1 : N (Satu ke Banyak)</option>
                                      <option value="one_to_one">1 : 1 (Satu ke Satu)</option>
                                      <option value="many_to_many">M : N (Banyak ke Banyak)</option>
                                    </Select>
                                  </div>

                                  <div className="col-span-2">
                                    <Label htmlFor={`fk-del-${col.id}`} className="mb-1 text-xs">
                                      Saat {targetTable.data.name} dihapus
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
                                      className="h-9 bg-card px-2 text-xs"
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
                      </InspectorDisclosure>

                      <div className="flex items-center justify-end border-t border-border/60 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            requestDelete({
                              title: `Hapus Kolom "${col.name.trim() || 'tanpa_nama'}"?`,
                              description: fk
                                ? 'Kolom ini beserta relasi foreign key-nya akan dihapus dari tabel.'
                                : 'Kolom ini akan dihapus dari tabel.',
                              confirmLabel: 'Ya, Hapus',
                              onConfirm: () => {
                                removeColumn(col.id);
                                showToast('Kolom dihapus');
                              },
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus data ini
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </InspectorCard>

      <InspectorCard>
        <Label>Terhubung ke Tabel Lain ({relations.length})</Label>
        {relations.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Belum ada hubungan. Tarik garis ke tabel lain atau atur lewat Pengaturan lanjutan pada data.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border dark:border-white/[0.08]">
            {relations.map((rel) => {
              const hasCols = rel.edge.sourceColumn && rel.edge.targetColumn;
              return (
                <li key={rel.edge.id}>
                  <button
                    type="button"
                    onClick={() => setSelection(null, rel.edge.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 bg-card px-3.5 py-2.5 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {rel.sentence}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {hasCols
                          ? `${rel.sourceName}.${rel.edge.sourceColumn} → ${rel.targetName}.${rel.edge.targetColumn}`
                          : `${rel.sourceName} ↔ ${rel.targetName}`}
                        {rel.edge.onDelete
                          ? ` · onDelete: ${getOnDeletePrismaAction(rel.edge.onDelete)}`
                          : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {formatDbCardinalityTag(rel.edge.cardinality)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </InspectorCard>

      <InspectorCard>
        <InspectorDisclosure
          title="Pengaturan lanjutan tabel"
          summary={`Format ID otomatis: ${currentIdType}`}
          defaultOpen={false}
        >
          <div className="space-y-2">
            <Label htmlFor="db-id-type">Format ID otomatis (Primary Key)</Label>
            <Select
              id="db-id-type"
              value={currentIdType}
              onChange={(e) => updateDatabaseData(node.id, { idType: e.target.value as DatabaseIdType })}
              className="h-9 bg-background/60 text-sm"
            >
              {DATABASE_ID_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Otomatis unik dan wajib diisi.{' '}
              {lang === 'id' ? currentIdOption.descriptionId : currentIdOption.descriptionEn}
            </p>
            <code className="block overflow-x-auto rounded-md bg-secondary/70 px-2.5 py-1.5 font-mono text-xs text-foreground">
              {idPrismaDef.prismaLine}
            </code>
          </div>
        </InspectorDisclosure>
      </InspectorCard>
    </InspectorLayout>
  );
}
