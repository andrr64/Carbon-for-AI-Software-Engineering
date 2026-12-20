import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Server } from 'lucide-react';
import type {
  BoundedContextNodeData,
  CrudOperation,
  EndpointNodeData,
  VcmNode,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorLayout } from './InspectorLayout';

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
    meaning: 'Tambah data',
    activeClass: 'border-emerald-500/60 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  },
  {
    value: 'read',
    label: 'Read',
    meaning: 'Ambil data',
    activeClass: 'border-sky-500/60 bg-sky-500/12 text-sky-800 dark:text-sky-200',
  },
  {
    value: 'update',
    label: 'Update',
    meaning: 'Ubah data',
    activeClass: 'border-amber-500/60 bg-amber-500/12 text-amber-800 dark:text-amber-200',
  },
  {
    value: 'delete',
    label: 'Delete',
    meaning: 'Hapus data',
    activeClass: 'border-rose-500/60 bg-rose-500/12 text-rose-800 dark:text-rose-200',
  },
];

export function EndpointInspector({ node }: EndpointInspectorProps) {
  const { project, updateEndpointData, deleteNode } = useProjectStore();
  const [showRules, setShowRules] = useState(() =>
    Boolean(node.data.validationRules.trim() || node.data.expectedResult.trim()),
  );

  useEffect(() => {
    setShowRules(Boolean(node.data.validationRules.trim() || node.data.expectedResult.trim()));
  }, [node.id]);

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
    <InspectorLayout
      icon={<Server className="h-4 w-4" />}
      iconBadgeClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
      typeLabel="Proses Server"
      title={node.data.name.trim() || 'Proses Tanpa Nama'}
      deleteLabel="Hapus proses ini"
      onDelete={() => void deleteNode(node.id)}
    >
      <div className="space-y-3">
        <div>
          <Label htmlFor="endpoint-name" className="mb-1.5">Nama Proses</Label>
          <Input
            id="endpoint-name"
            value={node.data.name}
            onChange={(e) => updateEndpointData(node.id, { name: e.target.value })}
            placeholder="Contoh: Simpan Transaksi, Ambil Daftar Barang"
          />
        </div>

        <div>
          <Label htmlFor="endpoint-desc" className="mb-1.5">Alur &amp; Aturan</Label>
          <Textarea
            id="endpoint-desc"
            rows={3}
            value={node.data.description}
            onChange={(e) => updateEndpointData(node.id, { description: e.target.value })}
            placeholder="Jelaskan apa yang dikerjakan sistem saat aksi ini dijalankan..."
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label>Operasi Data</Label>
        <div className="grid grid-cols-2 gap-1.5">
          {CRUD_OPTIONS.map((opt) => {
            const active = node.data.crud.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCrud(opt.value)}
                className={cn(
                  'flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors',
                  active
                    ? opt.activeClass
                    : 'border-border bg-background/50 text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="text-xs font-semibold">{opt.label}</span>
                <span className="text-[11px] opacity-80">{opt.meaning}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-border/70 pt-4">
        <Label htmlFor="endpoint-context" className="mb-1.5">Kelompok Domain</Label>
        <Select
          id="endpoint-context"
          value={node.data.boundedContextId ?? ''}
          onChange={(e) =>
            updateEndpointData(node.id, {
              boundedContextId: e.target.value || null,
            })
          }
        >
          <option value="">Berdiri sendiri</option>
          {contexts.map((ctx) => (
            <option key={ctx.id} value={ctx.id}>
              {ctx.data.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="border-t border-border/70 pt-4">
        <AccessControlEditor
          value={node.data.access}
          roles={project.prd.roles}
          onChange={(access) => updateEndpointData(node.id, { access })}
        />
      </div>

      <div className="border-t border-border/70 pt-3">
        <button
          type="button"
          aria-expanded={showRules}
          onClick={() => setShowRules((v) => !v)}
          className="flex w-full cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {showRules ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Syarat &amp; hasil (opsional)</span>
        </button>

        {showRules && (
          <div className="mt-3 space-y-3">
            <div>
              <Label htmlFor="endpoint-validation" className="mb-1.5">Syarat / validasi</Label>
              <Textarea
                id="endpoint-validation"
                rows={3}
                value={node.data.validationRules}
                onChange={(e) => updateEndpointData(node.id, { validationRules: e.target.value })}
                placeholder="Contoh: Stok barang harus cukup, jumlah beli minimal 1"
                className="min-h-[68px]"
              />
            </div>

            <div>
              <Label htmlFor="endpoint-expected" className="mb-1.5">Hasil yang diharapkan</Label>
              <Textarea
                id="endpoint-expected"
                rows={3}
                value={node.data.expectedResult}
                onChange={(e) => updateEndpointData(node.id, { expectedResult: e.target.value })}
                placeholder="Contoh: Nomor nota muncul dan stok barang otomatis berkurang"
                className="min-h-[68px]"
              />
            </div>
          </div>
        )}
      </div>
    </InspectorLayout>
  );
}
