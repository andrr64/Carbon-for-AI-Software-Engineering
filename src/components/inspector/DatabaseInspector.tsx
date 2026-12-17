import { useState } from 'react';
import { Database, Plus, Trash2 } from 'lucide-react';
import type { ColumnType, DatabaseColumn, DatabaseNodeData, VcmNode } from '@/shared/types';
import { getRelatedDbRelations } from '@/shared/validation';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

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

  const steps: PropertyStepItem[] = [
    {
      id: 'identity',
      shortTitle: 'Identitas',
      tag: 'Wajib',
      title: 'Identitas Tabel Data',
      description: 'Beri nama tempat penyimpanan data ini dan jelaskan isinya.',
      content: (
        <>
          <div>
            <Label className="mb-1.5">Nama Tabel</Label>
            <Input
              value={node.data.name}
              onChange={(e) => updateDatabaseData(node.id, { name: e.target.value })}
              className="font-mono"
              placeholder="Contoh: produk, transaksi"
            />
          </div>

          <div>
            <Label className="mb-1.5">Kegunaan Tabel</Label>
            <Input
              value={node.data.description}
              onChange={(e) => updateDatabaseData(node.id, { description: e.target.value })}
              placeholder="Contoh: Menyimpan daftar barang dan harganya"
              className="text-xs"
            />
          </div>
        </>
      ),
    },
    {
      id: 'columns',
      shortTitle: 'Kolom',
      badge: String(node.data.columns.length),
      tag: 'Pengaturan',
      title: `Daftar Kolom Data (${node.data.columns.length})`,
      description:
        'Nomor ID otomatis serta waktu dibuat & diubah tidak perlu diketik karena sudah ditangani sistem.',
      content: (
        <>
          <form onSubmit={handleAddColumn} className="flex gap-1.5">
            <Input
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Nama data (mis. harga)"
              className="h-9 min-w-0 flex-1 bg-card px-2.5 font-mono text-xs"
            />
            <Select
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as ColumnType)}
              className="h-9 w-auto bg-card px-2"
            >
              {COLUMN_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Button type="submit" size="icon" className="h-9 w-9 shrink-0" title="Tambah kolom">
              <Plus className="h-4 w-4" />
            </Button>
          </form>

          <div className="space-y-2">
            {node.data.columns.map((col) => (
              <div
                key={col.id}
                className="space-y-1.5 rounded-lg border border-border bg-card p-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <Input
                    value={col.name}
                    onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                    className="h-8 min-w-0 flex-1 px-2 font-mono text-xs"
                  />
                  <Select
                    value={col.type}
                    onChange={(e) => updateColumn(col.id, { type: e.target.value as ColumnType })}
                    className="h-8 w-auto px-1.5 text-xs"
                  >
                    {COLUMN_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeColumn(col.id)}
                    className="h-8 w-8 hover:text-rose-500"
                    title="Hapus kolom"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={col.required}
                      onChange={(e) => updateColumn(col.id, { required: e.target.checked })}
                      className="accent-emerald-600"
                    />
                    <span>Wajib diisi</span>
                  </label>
                  <Input
                    value={col.notes}
                    onChange={(e) => updateColumn(col.id, { notes: e.target.value })}
                    placeholder="Catatan tambahan..."
                    className="h-7 min-w-0 flex-1 border-border px-2 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      id: 'relations',
      shortTitle: 'Relasi',
      badge: relations.length > 0 ? String(relations.length) : undefined,
      tag: 'Info',
      title: `Keterkaitan Tabel (${relations.length})`,
      description:
        'Tarik garis dari titik atas atau bawah kotak tabel ini ke tabel lain untuk membuat hubungan data.',
      content:
        relations.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada hubungan dengan tabel lain.</p>
        ) : (
          <ul className="space-y-1.5 text-xs text-teal-700 dark:text-teal-200">
            {relations.map((rel) => (
              <li
                key={rel.edge.id}
                className="rounded-lg border border-border bg-card px-2.5 py-1.5"
              >
                {rel.sentence}
              </li>
            ))}
          </ul>
        ),
    },
  ];

  return (
    <PropertyStepDeck
      resetKey={node.id}
      header={
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold text-foreground">Penyimpanan Data (Database)</h2>
        </div>
      }
      steps={steps}
      footer={
        <Button
          variant="outline"
          onClick={() => void deleteNode(node.id)}
          className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus Tabel Ini</span>
        </Button>
      }
    />
  );
}
