import { Server, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  BoundedContextNodeData,
  CrudOperation,
  EndpointNodeData,
  VcmNode,
} from '../../shared/types';
import { useProjectStore } from '../../store/useProjectStore';
import { AccessControlEditor } from './AccessControlEditor';
import { PropertySection } from './PropertySection';

interface EndpointInspectorProps {
  node: VcmNode<EndpointNodeData>;
}

const CRUD_OPTIONS: Array<{
  value: CrudOperation;
  label: string;
  meaning: string;
  activeClass: string;
}> = [
  {
    value: 'create',
    label: 'Create',
    meaning: 'Tambah data baru',
    activeClass: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  },
  {
    value: 'read',
    label: 'Read',
    meaning: 'Lihat / ambil data',
    activeClass: 'border-sky-500/60 bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  {
    value: 'update',
    label: 'Update',
    meaning: 'Ubah data yang ada',
    activeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  },
  {
    value: 'delete',
    label: 'Delete',
    meaning: 'Hapus data',
    activeClass: 'border-rose-500/60 bg-rose-500/15 text-rose-800 dark:text-rose-200',
  },
];

export function EndpointInspector({ node }: EndpointInspectorProps) {
  const { project, updateEndpointData, deleteNode } = useProjectStore();

  if (!project) return null;

  const contexts = project.nodes.filter(
    (n): n is VcmNode<BoundedContextNodeData> => n.type === 'bounded_context',
  );

  const toggleCrud = (op: CrudOperation) => {
    const exists = node.data.crud.includes(op);
    const next = exists
      ? node.data.crud.filter((item) => item !== op)
      : [...node.data.crud, op];
    updateEndpointData(node.id, { crud: next });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Server className="h-4 w-4 text-violet-500 dark:text-violet-400" />
        <h2 className="text-sm font-semibold text-foreground">Proses Server (Endpoint)</h2>
      </div>

      <PropertySection
        level={1}
        tag="Wajib"
        title="Identitas Proses"
        description="Beri nama aksi yang dikerjakan di balik layar dan ceritakan alurnya."
      >
        <div>
          <Label className="mb-1.5">Nama Aksi / Proses</Label>
          <Input
            value={node.data.name}
            onChange={(e) => updateEndpointData(node.id, { name: e.target.value })}
            placeholder="Contoh: Simpan Transaksi, Ambil Daftar Barang"
          />
        </div>

        <div>
          <Label className="mb-1.5">Alur & Aturan Proses</Label>
          <Textarea
            rows={3}
            value={node.data.description}
            onChange={(e) => updateEndpointData(node.id, { description: e.target.value })}
            placeholder="Jelaskan apa yang dikerjakan sistem saat aksi ini dijalankan..."
          />
        </div>
      </PropertySection>

      <PropertySection
        level={2}
        tag="Pengaturan"
        title="Jenis Tugas, Kelompok, & Akses"
        description="Pilih jenis operasi datanya dan siapa saja yang diizinkan menjalankan aksi ini."
      >
        <div className="space-y-2">
          <Label>Apa yang dilakukan terhadap data?</Label>
          <div className="grid grid-cols-2 gap-2">
            {CRUD_OPTIONS.map((opt) => {
              const active = node.data.crud.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleCrud(opt.value)}
                  className={cn(
                    'flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-2 text-left transition',
                    active
                      ? opt.activeClass
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[11px] opacity-85">{opt.meaning}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label className="mb-1.5">Masuk ke Kelompok Domain (Bounded Context)</Label>
          <Select
            value={node.data.boundedContextId ?? ''}
            onChange={(e) =>
              updateEndpointData(node.id, {
                boundedContextId: e.target.value || null,
              })
            }
          >
            <option value="">Berdiri Sendiri (Standalone)</option>
            {contexts.map((ctx) => (
              <option key={ctx.id} value={ctx.id}>
                {ctx.data.name}
              </option>
            ))}
          </Select>
        </div>

        <AccessControlEditor
          value={node.data.access}
          roles={project.prd.roles}
          onChange={(access) => updateEndpointData(node.id, { access })}
        />
      </PropertySection>

      <PropertySection
        level={3}
        tag="Opsional"
        title="Syarat & Hasil Diharapkan"
        description="Isi hanya jika ada aturan khusus yang harus dicek sebelum proses berjalan."
        collapsible
        defaultOpen={Boolean(node.data.validationRules.trim() || node.data.expectedResult.trim())}
      >
        <div>
          <Label className="mb-1.5">Syarat / Validasi</Label>
          <Textarea
            rows={2}
            value={node.data.validationRules}
            onChange={(e) => updateEndpointData(node.id, { validationRules: e.target.value })}
            placeholder="Contoh: Stok barang harus cukup, jumlah beli minimal 1"
            className="min-h-[56px]"
          />
        </div>

        <div>
          <Label className="mb-1.5">Hasil yang Diharapkan</Label>
          <Textarea
            rows={2}
            value={node.data.expectedResult}
            onChange={(e) => updateEndpointData(node.id, { expectedResult: e.target.value })}
            placeholder="Contoh: Nomor nota muncul dan stok barang otomatis berkurang"
            className="min-h-[56px]"
          />
        </div>
      </PropertySection>

      <div className="border-t border-border pt-3">
        <Button
          variant="outline"
          onClick={() => void deleteNode(node.id)}
          className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus Proses Server Ini</span>
        </Button>
      </div>
    </div>
  );
}
