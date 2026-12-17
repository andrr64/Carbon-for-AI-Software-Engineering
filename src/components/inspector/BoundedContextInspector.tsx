import { Box, Plus, Server, Trash2 } from 'lucide-react';
import type { BoundedContextNodeData, EndpointNodeData, VcmNode } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PropertyStepDeck, type PropertyStepItem } from './PropertyStepDeck';

interface BoundedContextInspectorProps {
  node: VcmNode<BoundedContextNodeData>;
}

const PRESET_COLORS = ['#6366f1', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];

export function BoundedContextInspector({ node }: BoundedContextInspectorProps) {
  const {
    project,
    updateBoundedContextData,
    addEndpointToContext,
    setSelection,
    deleteNode,
  } = useProjectStore();

  const childEndpoints =
    project?.nodes.filter(
      (n): n is VcmNode<EndpointNodeData> =>
        n.type === 'endpoint' && n.data.boundedContextId === node.id,
    ) ?? [];

  const steps: PropertyStepItem[] = [
    {
      id: 'identity',
      shortTitle: 'Identitas',
      tag: 'Wajib',
      title: 'Identitas Kelompok Domain',
      description:
        'Kotak ini mengelompokkan fitur yang masih satu topik (misalnya Transaksi atau Gudang).',
      content: (
        <>
          <div>
            <Label className="mb-1.5">Nama Kelompok</Label>
            <Input
              value={node.data.name}
              onChange={(e) => updateBoundedContextData(node.id, { name: e.target.value })}
              placeholder="Contoh: Transaksi, Stok Barang"
            />
          </div>

          <div>
            <Label className="mb-1.5">Penjelasan Singkat</Label>
            <Textarea
              rows={4}
              value={node.data.description}
              onChange={(e) => updateBoundedContextData(node.id, { description: e.target.value })}
              placeholder="Apa saja tugas kelompok ini..."
            />
          </div>
        </>
      ),
    },
    {
      id: 'members-color',
      shortTitle: 'Isi & Warna',
      badge: childEndpoints.length > 0 ? String(childEndpoints.length) : undefined,
      tag: 'Pengaturan',
      title: 'Isi Kelompok & Warna',
      description: 'Proses di dalam kotak ini otomatis ikut bergerak jika kotak digeser.',
      content: (
        <>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Proses di Dalam ({childEndpoints.length})</Label>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => addEndpointToContext(node.id)}
              >
                <Plus className="h-3 w-3 text-violet-500 dark:text-violet-400" />
                <span>Tambah Proses</span>
              </Button>
            </div>

            {childEndpoints.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                Belum ada proses di dalam kotak ini. Klik Tambah Proses atau geser kotak Endpoint masuk ke sini.
              </p>
            ) : (
              <div className="space-y-1.5">
                {childEndpoints.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => setSelection(ep.id, null)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-ring"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Server className="h-3.5 w-3.5 shrink-0 text-violet-500 dark:text-violet-400" />
                      <span className="truncate font-medium">{ep.data.name}</span>
                    </span>
                    <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
                      {ep.data.crud.join(', ') || '-'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3">
            <Label className="mb-2">Warna Penanda</Label>
            <div className="flex items-center gap-2">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => updateBoundedContextData(node.id, { color })}
                  className={cn(
                    'h-7 w-7 cursor-pointer rounded-full border-2 transition',
                    node.data.color === color ? 'scale-110 border-foreground' : 'border-transparent',
                  )}
                  style={{ backgroundColor: color }}
                  aria-label={`Pilih warna ${color}`}
                />
              ))}
            </div>
          </div>
        </>
      ),
    },
  ];

  return (
    <PropertyStepDeck
      resetKey={node.id}
      header={
        <div className="flex items-center gap-2">
          <Box className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
          <h2 className="text-sm font-semibold text-foreground">Kelompok Domain (Bounded Context)</h2>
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
          <span>Hapus Kelompok Domain Ini</span>
        </Button>
      }
    />
  );
}
