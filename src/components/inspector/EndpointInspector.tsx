import { useEffect, useRef, useState } from 'react';
import { FileText, Link2, Plus, Server, Shield, ShieldCheck, X } from 'lucide-react';
import type {
  BoundedContextNodeData,
  CrudOperation,
  EndpointNodeData,
  EndpointParam,
  EndpointParamLocation,
  EndpointParamType,
  VcmNode,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AccessControlEditor } from './AccessControlEditor';
import { InspectorLayout, type InspectorTab } from './InspectorLayout';
import { ParamTokenTextarea } from './ParamTokenTextarea';

interface EndpointInspectorProps {
  node: VcmNode<EndpointNodeData>;
}

type EndpointInspectorTabId = 'workflow' | 'params' | 'access';

const CRUD_OPTIONS: Array<{
  value: CrudOperation;
  label: string;
  meaning: string;
  dotClass: string;
}> = [
  {
    value: 'create',
    label: 'Create',
    meaning: 'Tambah',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
  {
    value: 'read',
    label: 'Read',
    meaning: 'Ambil',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
  },
  {
    value: 'update',
    label: 'Update',
    meaning: 'Ubah',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    value: 'delete',
    label: 'Delete',
    meaning: 'Hapus',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
  },
];

const PARAM_TYPES: Array<{ value: EndpointParamType; label: string }> = [
  { value: 'string', label: 'Teks' },
  { value: 'number', label: 'Angka' },
  { value: 'boolean', label: 'Ya/Tidak' },
];

const QUICK_PARAM_PRESETS: Array<{
  label: string;
  name: string;
  in: EndpointParamLocation;
  type: EndpointParamType;
  required: boolean;
  example: string;
}> = [
  { label: '+ id (Path)', name: 'id', in: 'path', type: 'string', required: true, example: '42' },
  { label: '+ cari (Query)', name: 'cari', in: 'query', type: 'string', required: false, example: 'kopi' },
  { label: '+ halaman (Query)', name: 'halaman', in: 'query', type: 'number', required: false, example: '1' },
];

export function EndpointInspector({ node }: EndpointInspectorProps) {
  const { project, updateEndpointData, deleteNode } = useProjectStore();
  const params = node.data.params ?? [];
  const [activeTab, setActiveTab] = useState<EndpointInspectorTabId>('workflow');
  const [newParamName, setNewParamName] = useState('');
  const [newParamIn, setNewParamIn] = useState<EndpointParamLocation>('query');
  const descRef = useRef<HTMLTextAreaElement | null>(null);
  const newParamInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab('workflow');
    setNewParamName('');
    setNewParamIn('query');
  }, [node.id]);

  if (!project) return null;

  const contexts = project.nodes.filter(
    (n): n is VcmNode<BoundedContextNodeData> => n.type === 'bounded_context',
  );
  const pathParams = params.filter((p) => p.in === 'path');
  const queryParams = params.filter((p) => p.in === 'query');

  const toggleCrud = (op: CrudOperation) => {
    const exists = node.data.crud.includes(op);
    const next = exists
      ? node.data.crud.filter((item) => item !== op)
      : [...node.data.crud, op];
    updateEndpointData(node.id, { crud: next });
  };

  const addParam = (draft: Omit<EndpointParam, 'id'>) => {
    const cleanName = draft.name.trim().replace(/^[:?]+/, '');
    if (!cleanName) return;
    const nextParam: EndpointParam = {
      id: `param_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...draft,
      name: cleanName,
      required: draft.in === 'path' ? true : draft.required,
    };
    updateEndpointData(node.id, { params: [...params, nextParam] });
  };

  const insertParamTokenIntoDesc = (paramIn: EndpointParamLocation, name: string) => {
    const token = `${paramIn === 'path' ? ':' : '?'}${name}`;
    const el = descRef.current;
    const current = node.data.description;
    if (!el) {
      const sep = current.length > 0 && !/\s$/.test(current) ? ' ' : '';
      updateEndpointData(node.id, { description: `${current}${sep}${token}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const needLeadSpace = before.length > 0 && !/\s$/.test(before);
    const needTrailSpace = after.length > 0 && !/^\s/.test(after);
    const inserted = `${needLeadSpace ? ' ' : ''}${token}${needTrailSpace ? ' ' : ''}`;
    const nextText = `${before}${inserted}${after}`;
    updateEndpointData(node.id, { description: nextText });
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = before.length + inserted.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const goToParamsTab = () => {
    setActiveTab('params');
    requestAnimationFrame(() => {
      newParamInputRef.current?.focus();
    });
  };

  const handleAddParamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newParamName.trim()) return;
    addParam({
      name: newParamName,
      in: newParamIn,
      type: 'string',
      required: newParamIn === 'path',
      example: '',
    });
    setNewParamName('');
  };

  const updateParam = (paramId: string, partial: Partial<EndpointParam>) => {
    updateEndpointData(node.id, {
      params: params.map((item) => {
        if (item.id !== paramId) return item;
        const merged = { ...item, ...partial };
        if (merged.in === 'path') {
          merged.required = true;
        }
        return merged;
      }),
    });
  };

  const removeParam = (paramId: string) => {
    updateEndpointData(node.id, {
      params: params.filter((item) => item.id !== paramId),
    });
  };

  const renderParamList = (title: string, subtitle: string, items: EndpointParam[]) => (
    <section className="space-y-2">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold text-foreground">{title}</h3>
          <span className="font-mono text-[11px] text-muted-foreground">{items.length}</span>
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
      </div>

      <div className="divide-y divide-border/70 border-y border-border/70">
        {items.map((item) => {
          const isPath = item.in === 'path';
          return (
            <div key={item.id} className="space-y-1.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateParam(item.id, {
                      in: isPath ? 'query' : 'path',
                      required: isPath ? false : true,
                    })
                  }
                  title={isPath ? 'Klik untuk ubah ke Query' : 'Klik untuk ubah ke Path'}
                  aria-label={`Ubah jenis parameter ${item.name}`}
                  className={cn(
                    'shrink-0 cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors',
                    isPath
                      ? 'border-sky-300/80 bg-sky-500/8 text-sky-900 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-200'
                      : 'border-dashed border-violet-300/80 bg-violet-500/8 text-violet-900 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-200',
                  )}
                >
                  {isPath ? ':path' : '?query'}
                </button>

                <Input
                  value={item.name}
                  onChange={(e) => updateParam(item.id, { name: e.target.value })}
                  aria-label={`Nama parameter ${item.name}`}
                  className="h-7 min-w-0 flex-1 bg-background/60 px-2 font-mono text-xs"
                />

                <Select
                  value={item.type}
                  onChange={(e) =>
                    updateParam(item.id, { type: e.target.value as EndpointParamType })
                  }
                  aria-label={`Tipe parameter ${item.name}`}
                  className="h-7 w-auto bg-background/60 px-1.5 text-xs"
                >
                  {PARAM_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeParam(item.id)}
                  className="h-7 w-7 shrink-0 hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Hapus parameter ${item.name}`}
                  title="Hapus parameter"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>

              <div className="flex items-center gap-2.5">
                <label
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground',
                    isPath ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                  )}
                  title={isPath ? 'Parameter Path selalu wajib' : 'Tandai wajib diisi'}
                >
                  <input
                    type="checkbox"
                    checked={isPath ? true : item.required}
                    disabled={isPath}
                    onChange={(e) => updateParam(item.id, { required: e.target.checked })}
                    className="accent-primary"
                  />
                  <span>Wajib</span>
                </label>
                <Input
                  value={item.example}
                  onChange={(e) => updateParam(item.id, { example: e.target.value })}
                  aria-label={`Contoh nilai parameter ${item.name}`}
                  placeholder="Contoh nilai (opsional)"
                  className="h-7 min-w-0 flex-1 bg-background/60 px-2 text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );

  const tabs: InspectorTab[] = [
    {
      id: 'workflow',
      label: 'Cara Kerja',
      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'params',
      label: 'Parameter',
      icon: <Link2 className="h-3.5 w-3.5" aria-hidden="true" />,
      count: params.length,
    },
    {
      id: 'access',
      label: 'Akses & Aturan',
      icon: <Shield className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <InspectorLayout
      icon={<Server className="h-4 w-4" aria-hidden="true" />}
      iconBadgeClass="bg-violet-500/12 text-violet-600 dark:text-violet-400"
      typeLabel="Proses Server"
      title={node.data.name.trim() || 'Proses Tanpa Nama'}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as EndpointInspectorTabId)}
      scrollResetKey={node.id}
      deleteLabel="Hapus proses ini"
      onDelete={() => void deleteNode(node.id)}
    >
      {activeTab === 'workflow' && (
        <>
          <div>
            <Label htmlFor="endpoint-name" className="mb-1.5">
              Nama Proses
            </Label>
            <Input
              id="endpoint-name"
              value={node.data.name}
              onChange={(e) => updateEndpointData(node.id, { name: e.target.value })}
              placeholder="Contoh: Simpan Transaksi, Ambil Daftar Barang"
            />
          </div>

          <div className="space-y-2">
            <Label>Operasi Data</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {CRUD_OPTIONS.map((opt) => {
                const active = node.data.crud.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleCrud(opt.value)}
                    className={cn(
                      'flex cursor-pointer flex-col items-start rounded-lg border px-2 py-1.5 text-left transition-colors',
                      active
                        ? 'border-foreground/70 bg-foreground/6 text-foreground'
                        : 'border-border bg-background/50 text-muted-foreground hover:border-ring hover:text-foreground',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      {active && (
                        <span
                          aria-hidden="true"
                          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', opt.dotClass)}
                        />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{opt.meaning}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 border-t border-border/70 pt-4">
            <div>
              <Label htmlFor="endpoint-desc">Cara Kerja</Label>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Jelaskan alur kerja server. Token parameter bisa disisipkan langsung.
              </p>
            </div>
            <ParamTokenTextarea
              ref={descRef}
              id="endpoint-desc"
              value={node.data.description}
              onChange={(next) => updateEndpointData(node.id, { description: next })}
              params={params}
              placeholder="Contoh: Ambil detail produk berdasarkan :id, atau cari daftar produk memakai ?cari..."
            />

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {params.length === 0 ? (
                <>
                  <span className="text-[11px] text-muted-foreground">
                    Belum ada parameter URL.
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={goToParamsTab}
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Atur Parameter</span>
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-[11px] text-muted-foreground">Sisipkan:</span>
                  {params.map((item) => {
                    const isPath = item.in === 'path';
                    const token = `${isPath ? ':' : '?'}${item.name}`;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => insertParamTokenIntoDesc(item.in, item.name)}
                        title={`Sisipkan ${token} ke Cara Kerja`}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10',
                          isPath
                            ? 'border-sky-300/80 bg-sky-500/8 text-sky-900 dark:border-sky-700 dark:bg-sky-500/15 dark:text-sky-200'
                            : 'border-dashed border-violet-300/80 bg-violet-500/8 text-violet-900 dark:border-violet-700 dark:bg-violet-500/15 dark:text-violet-200',
                        )}
                      >
                        <span className="font-sans text-[9px] font-semibold uppercase tracking-wide opacity-70">
                          {isPath ? 'Path' : 'Query'}
                        </span>
                        <span>{token}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={goToParamsTab}
                    className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    Atur
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'params' && (
        <>
          <div className="space-y-2.5">
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              <strong>Path</strong> untuk ID di alamat (<code className="font-mono">/produk/:id</code>).{' '}
              <strong>Query</strong> untuk filter atau pencarian (<code className="font-mono">?cari=kopi</code>).
            </p>

            <form onSubmit={handleAddParamSubmit} className="flex items-center gap-1.5">
              <div
                role="group"
                aria-label="Jenis parameter baru"
                className="inline-flex shrink-0 rounded-md border border-border/60 bg-secondary p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={newParamIn === 'path'}
                  onClick={() => setNewParamIn('path')}
                  className={cn(
                    'cursor-pointer rounded px-2 py-1 text-[11px] font-medium transition-colors',
                    newParamIn === 'path'
                      ? 'bg-card text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Path
                </button>
                <button
                  type="button"
                  aria-pressed={newParamIn === 'query'}
                  onClick={() => setNewParamIn('query')}
                  className={cn(
                    'cursor-pointer rounded px-2 py-1 text-[11px] font-medium transition-colors',
                    newParamIn === 'query'
                      ? 'bg-card text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Query
                </button>
              </div>

              <Input
                ref={newParamInputRef}
                value={newParamName}
                onChange={(e) => setNewParamName(e.target.value)}
                aria-label="Nama parameter baru"
                placeholder={newParamIn === 'path' ? 'mis. id, slug' : 'mis. cari, halaman'}
                className="h-8 min-w-0 flex-1 bg-background/60 px-2.5 font-mono text-xs"
              />

              <Button type="submit" size="sm" variant="secondary" className="h-8 shrink-0 px-2.5">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah</span>
              </Button>
            </form>
          </div>

          {params.length === 0 ? (
            <div className="space-y-2.5 rounded-lg border border-dashed border-border p-3">
              <p className="text-xs text-muted-foreground">
                Belum ada parameter. Tambahkan di atas atau pilih contoh umum:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PARAM_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      addParam({
                        name: preset.name,
                        in: preset.in,
                        type: preset.type,
                        required: preset.required,
                        example: preset.example,
                      })
                    }
                    className="cursor-pointer rounded-md border border-border bg-background/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {pathParams.length > 0 &&
                renderParamList(
                  'Path Parameter',
                  ':param — bagian dari alamat URL, selalu wajib',
                  pathParams,
                )}
              {queryParams.length > 0 &&
                renderParamList(
                  'Query Parameter',
                  '?param — filter, pencarian, atau halaman',
                  queryParams,
                )}
              <p className="text-[11px] text-muted-foreground">
                Token parameter yang dibuat di sini dapat langsung disisipkan di tab Cara Kerja.
              </p>
            </div>
          )}
        </>
      )}

      {activeTab === 'access' && (
        <>
          <div>
            <Label htmlFor="endpoint-context" className="mb-1.5">
              Kelompok Domain
            </Label>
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

          <div className="space-y-3 border-t border-border/70 pt-4">
            <div>
              <Label htmlFor="endpoint-validation" className="mb-1.5">
                Syarat / Validasi
              </Label>
              <Textarea
                id="endpoint-validation"
                rows={3}
                value={node.data.validationRules}
                onChange={(e) => updateEndpointData(node.id, { validationRules: e.target.value })}
                placeholder="Contoh: Stok barang harus cukup, jumlah beli minimal 1"
                className="min-h-[72px]"
              />
            </div>

            <div>
              <Label htmlFor="endpoint-expected" className="mb-1.5">
                Hasil yang Diharapkan
              </Label>
              <Textarea
                id="endpoint-expected"
                rows={3}
                value={node.data.expectedResult}
                onChange={(e) => updateEndpointData(node.id, { expectedResult: e.target.value })}
                placeholder="Contoh: Nomor nota muncul dan stok barang otomatis berkurang"
                className="min-h-[72px]"
              />
            </div>
          </div>

          <p className="flex items-start gap-2 border-t border-border/70 pt-3 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>
              Prompt endpoint otomatis menyertakan audit keamanan wajib OWASP Top 10:2025 &amp; basic security.
            </span>
          </p>
        </>
      )}
    </InspectorLayout>
  );
}
