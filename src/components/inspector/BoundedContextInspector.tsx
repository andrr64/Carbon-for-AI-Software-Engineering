import { Box, Plus } from 'lucide-react';
import type { BoundedContextNodeData, EndpointNodeData, VcmNode } from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { InspectorLayout } from './InspectorLayout';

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

  return (
    <InspectorLayout
      icon={<Box className="h-4 w-4" />}
      iconBadgeClass="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
      typeLabel="Kelompok Domain"
      title={node.data.name.trim() || 'Kelompok Tanpa Nama'}
      deleteLabel="Hapus kelompok ini"
      onDelete={() => void deleteNode(node.id)}
    >
      <div className="space-y-3">
        <div>
          <Label className="mb-1.5">Nama Kelompok</Label>
          <Input
            value={node.data.name}
            onChange={(e) => updateBoundedContextData(node.id, { name: e.target.value })}
            placeholder="Contoh: Transaksi, Stok Barang"
          />
        </div>

        <div>
          <Label className="mb-1.5">Penjelasan</Label>
          <Textarea
            rows={3}
            value={node.data.description}
            onChange={(e) => updateBoundedContextData(node.id, { description: e.target.value })}
            placeholder="Apa saja tugas kelompok ini..."
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-border/70 pt-4">
        <Label>Warna Penanda</Label>
        <div className="flex items-center gap-2">
          {PRESET_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => updateBoundedContextData(node.id, { color })}
              className={cn(
                'h-6 w-6 cursor-pointer rounded-full border-2 transition-transform',
                node.data.color === color ? 'scale-110 border-foreground' : 'border-transparent',
              )}
              style={{ backgroundColor: color }}
              aria-label={`Pilih warna ${color}`}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <Label>Proses di Dalam ({childEndpoints.length})</Label>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => addEndpointToContext(node.id)}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah proses</span>
          </Button>
        </div>

        {childEndpoints.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
            Belum ada proses. Klik Tambah proses atau geser kotak Endpoint ke dalam kelompok ini.
          </p>
        ) : (
          <div className="space-y-1.5">
            {childEndpoints.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => setSelection(ep.id, null)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2 text-left text-xs text-foreground transition-colors hover:border-ring hover:bg-background"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500/80" />
                  <span className="truncate font-medium">{ep.data.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] uppercase text-muted-foreground">
                  {ep.data.crud.join(', ') || '-'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </InspectorLayout>
  );
}
