import { useState } from 'react';
import { Database, Plus, X } from 'lucide-react';
import type { ColumnType, DatabaseColumn, DatabaseNodeData, VcmNode } from '@/shared/types';
import { getRelatedDbRelations } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { InspectorLayout } from './InspectorLayout';

interface DatabaseInspectorProps {
  node: VcmNode<DatabaseNodeData>;
}

const COLUMN_TYPES: Array<{ value: ColumnType; label: string }> = [
  { value: 'text', label: 'Teks' },
  { value: 'number', label: 'Angka Bulat' },
  { value: 'decimal', label: 'Desimal / Harga' },
  { value: 'datetime', label: 'Tanggal & Waktu' },
  { value: 'boolean', label: 'Ya / Tidak' },
  { value: 'enum', label: 'Pilihan / Status' },
  { value: 'file_url', label: 'File / URL' },
];

export function DatabaseInspector({ node }: DatabaseInspectorProps) {
  const { project, updateDatabaseData, deleteNode } = useProjectStore();
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<ColumnType>('text');

  if (!project) return null;

  const relations = getRelatedDbRelations(project, new Set([node.id]));

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (!trimmed) return;
    const col: DatabaseColumn = {
      id: `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      type: newColType,
      required: true,
      notes: '',
    };
    updateDatabaseData(node.id, {
      columns: [...node.data.columns, col],
    });
    setNewColName('');
  };

  const updateColumn = (colId: string, partial: Partial<DatabaseColumn>) => {
    updateDatabaseData(node.id, {
      columns: node.data.columns.map((c) => (c.id === colId ? { ...c, ...partial } : c)),
    });
  };

  const removeColumn = (colId: string) => {
    updateDatabaseData(node.id, {
      columns: node.data.columns.filter((c) => c.id !== colId),
    });
  };

  return (
    <InspectorLayout
      icon={<Database className="h-4 w-4" />}
      iconBadgeClass="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
      typeLabel="Tabel Data"
      title={node.data.name.trim() || 'Tabel Tanpa Nama'}
      deleteLabel="Hapus tabel ini"
      onDelete={() => void deleteNode(node.id)}
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="db-table-name" className="mb-1.5">Nama Tabel</Label>
          <Input
            id="db-table-name"
            value={node.data.name}
            onChange={(e) => updateDatabaseData(node.id, { name: e.target.value })}
            className="font-mono"
            placeholder="Contoh: produk, transaksi"
          />
        </div>

        <div>
          <Label htmlFor="db-table-desc" className="mb-1.5">Kegunaan</Label>
          <Input
            id="db-table-desc"
            value={node.data.description}
            onChange={(e) => updateDatabaseData(node.id, { description: e.target.value })}
            placeholder="Contoh: Menyimpan daftar barang dan harganya"
            className="text-xs"
          />
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <div>
          <Label>Kolom ({node.data.columns.length})</Label>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            ID dan timestamp dibuat otomatis oleh sistem.
          </p>
        </div>

        <form onSubmit={handleAddColumn} className="flex gap-1.5">
          <Input
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            aria-label="Nama kolom baru"
            placeholder="Nama kolom (mis. harga)"
            className="h-8 min-w-0 flex-1 bg-background/60 px-2.5 font-mono text-xs"
          />
          <Select
            value={newColType}
            onChange={(e) => setNewColType(e.target.value as ColumnType)}
            aria-label="Tipe kolom baru"
            className="h-8 w-auto bg-background/60 px-2 text-xs"
          >
            {COLUMN_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <Button type="submit" size="sm" variant="secondary" className="h-8 shrink-0 px-2.5">
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah</span>
          </Button>
        </form>

        {node.data.columns.length > 0 && (
          <div className="divide-y divide-border rounded-lg border border-border bg-background/40">
            {node.data.columns.map((col) => (
              <div key={col.id} className="space-y-1.5 p-2.5">
                <div className="flex items-center gap-1.5">
                  <Input
                    value={col.name}
                    onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                    aria-label={`Nama kolom ${col.name}`}
                    className="h-7 min-w-0 flex-1 bg-card px-2 font-mono text-xs"
                  />
                  <Select
                    value={col.type}
                    onChange={(e) => updateColumn(col.id, { type: e.target.value as ColumnType })}
                    aria-label={`Tipe kolom ${col.name}`}
                    className="h-7 w-auto bg-card px-1.5 text-xs"
                  >
                    {COLUMN_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeColumn(col.id)}
                    className="h-7 w-7 shrink-0 hover:bg-destructive/10 hover:text-destructive"
                    aria-label="Hapus kolom"
                    title="Hapus kolom"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex items-center gap-2.5">
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={col.required}
                      onChange={(e) => updateColumn(col.id, { required: e.target.checked })}
                      className="accent-emerald-600"
                    />
                    <span>Wajib</span>
                  </label>
                  <Input
                    value={col.notes}
                    onChange={(e) => updateColumn(col.id, { notes: e.target.value })}
                    aria-label={`Catatan kolom ${col.name}`}
                    placeholder="Catatan tambahan..."
                    className="h-7 min-w-0 flex-1 bg-card px-2 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label>Relasi ({relations.length})</Label>
        {relations.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Belum ada relasi. Tarik garis dari tabel ini ke tabel lain.
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs text-foreground">
            {relations.map((rel) => (
              <li
                key={rel.edge.id}
                className="rounded-md border border-border bg-background/50 px-2.5 py-1.5"
              >
                {rel.sentence}
              </li>
            ))}
          </ul>
        )}
      </div>
    </InspectorLayout>
  );
}
