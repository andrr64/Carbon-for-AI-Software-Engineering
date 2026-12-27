import { useMemo } from 'react';
import { CornerDownRight } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { resolveEndpointHierarchy } from '@/shared/endpointRoutes';
import type { EndpointToEndpointEdge } from '@/shared/types';
import { useProjectStore } from '@/store/useProjectStore';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InspectorCard, InspectorLayout } from './InspectorLayout';

interface EndpointLinkInspectorProps {
  edge: EndpointToEndpointEdge;
}

export function EndpointLinkInspector({ edge }: EndpointLinkInspectorProps) {
  const { project, updateEndpointLink, deleteEdge } = useProjectStore(
    useShallow((s) => ({
      project: s.project,
      updateEndpointLink: s.updateEndpointLink,
      deleteEdge: s.deleteEdge,
    })),
  );
  const epRouteMap = useMemo(
    () => (project ? resolveEndpointHierarchy(project.nodes) : new Map()),
    [project?.nodes],
  );

  if (!project) return null;

  const sourceNode = project.nodes.find((n) => n.id === edge.source);
  const targetNode = project.nodes.find((n) => n.id === edge.target);
  const srcName = sourceNode?.data.name ?? 'Proses Induk';
  const tgtName = targetNode?.data.name ?? 'Sub-proses';
  const srcPath = epRouteMap.get(edge.source)?.fullPath ?? '/api';
  const tgtPath = epRouteMap.get(edge.target)?.fullPath ?? '/api';

  return (
    <InspectorLayout
      icon={<CornerDownRight className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
      typeLabel="Sub-proses API"
      title={`${srcName} → ${tgtName}`}
      scrollResetKey={edge.id}
      deleteLabel="Hapus hubungan induk-anak"
      deleteConfirmTitle="Hapus hubungan induk-anak?"
      deleteConfirmDescription={`"${tgtName}" tidak lagi menjadi sub-proses dari "${srcName}".`}
      onDelete={() => deleteEdge(edge.id)}
    >
      <InspectorCard>
        <div className="space-y-3 border-b border-border/70 pb-4 text-[13px]">
          <div>
            <span className="text-xs text-muted-foreground">Proses Induk</span>
            <p className="font-medium text-foreground">{srcName}</p>
            <code className="font-mono text-xs text-muted-foreground">{srcPath}</code>
          </div>
          <div>
            <span className="text-xs text-muted-foreground">Sub-proses (Anak)</span>
            <p className="font-medium text-foreground">{tgtName}</p>
            <code className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-300">
              {tgtPath}
            </code>
          </div>
        </div>

        <div>
          <Label htmlFor="ep-link-label" className="mb-1.5">
            Catatan / label (opsional)
          </Label>
          <Input
            id="ep-link-label"
            value={edge.label ?? ''}
            onChange={(e) => updateEndpointLink(edge.id, e.target.value)}
            placeholder="Mis. Sub-route detail, riwayat stok"
          />
        </div>
      </InspectorCard>
    </InspectorLayout>
  );
}
