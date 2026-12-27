import { useEffect, useState } from 'react';
import {
  AppWindow,
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  ChevronDown,
  FolderKanban,
  LayoutPanelTop,
  Link2,
  MousePointerClick,
  PanelBottom,
  PanelLeft,
  PanelTop,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  PAGE_CTX_NAV_ITEM_KIND_LABELS,
  PAGE_CTX_NAV_TYPE_LABELS,
  resolveNavItemTargetPageWithMeta,
  sanitizeNavTargetUrl,
} from '@/shared/pageNavigation';
import type { ResolvedPageRoute } from '@/shared/pageRoutes';
import type {
  PageContextNavItem,
  PageContextNavItemKind,
  PageContextNavType,
  PageContextNavigation,
  PageNodeData,
  VcmNode,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { InspectorCard } from './InspectorLayout';

const NAV_TYPE_OPTIONS: Array<{
  value: PageContextNavType;
  hintContext: string;
  hintPage: string;
  Icon: typeof PanelLeft;
}> = [
  {
    value: 'none',
    hintContext: 'Halaman berdiri tanpa menu bersama',
    hintPage: 'Halaman tanpa menu tambahan sendiri',
    Icon: Ban,
  },
  {
    value: 'sidebar',
    hintContext: 'Menu di samping kiri (admin/dashboard)',
    hintPage: 'Menu samping kiri khusus halaman ini',
    Icon: PanelLeft,
  },
  {
    value: 'navbar',
    hintContext: 'Menu mendatar di bagian atas',
    hintPage: 'Bar menu atas khusus halaman ini',
    Icon: PanelTop,
  },
  {
    value: 'bottom_navbar',
    hintContext: 'Tab di bagian bawah (cocok untuk HP)',
    hintPage: 'Tab bawah khusus halaman ini',
    Icon: PanelBottom,
  },
  {
    value: 'sidebar_navbar',
    hintContext: 'Menu samping kiri ditambah bar atas',
    hintPage: 'Menu samping dan bar atas di halaman ini',
    Icon: LayoutPanelTop,
  },
];

const NAV_ITEM_KINDS: Array<{
  value: PageContextNavItemKind;
  badgeClass: string;
  Icon: typeof FolderKanban;
}> = [
  {
    value: 'page',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
    Icon: FolderKanban,
  },
  {
    value: 'modal',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
    Icon: AppWindow,
  },
  {
    value: 'link',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    Icon: Link2,
  },
  {
    value: 'action',
    badgeClass: 'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
    Icon: MousePointerClick,
  },
];

function makeNavItemId(): string {
  return `nav_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

interface NavigationEditorProps {
  scope: 'context' | 'page';
  ownerId: string;
  contextId: string | null;
  value: PageContextNavigation;
  allPages: VcmNode<PageNodeData>[];
  childPages?: VcmNode<PageNodeData>[];
  pageRouteMap: Map<string, ResolvedPageRoute>;
  inheritedShellNotice?: string;
  onChange: (next: PageContextNavigation) => void;
  onNotify?: (message: string) => void;
}

export function NavigationEditor({
  scope,
  ownerId,
  contextId,
  value,
  allPages,
  childPages = [],
  pageRouteMap,
  inheritedShellNotice,
  onChange,
  onNotify,
}: NavigationEditorProps) {
  const [expandedMenuId, setExpandedMenuId] = useState<string | null>(null);

  useEffect(() => {
    setExpandedMenuId(null);
  }, [ownerId]);

  const idPrefix = `${scope}-nav-${ownerId}`;
  const isContext = scope === 'context';
  const prioritizedPages = isContext ? childPages : allPages.filter((pg) => pg.id !== ownerId);
  const childIdSet = new Set(prioritizedPages.map((pg) => pg.id));
  const otherPages = isContext ? allPages.filter((pg) => !childIdSet.has(pg.id)) : [];
  const chipPages = isContext ? [...childPages, ...otherPages] : prioritizedPages;

  const linkedPageIds = new Set(
    value.items
      .filter((item) => item.kind === 'page')
      .map((item) => resolveNavItemTargetPageWithMeta(item, contextId, allPages).page?.id)
      .filter((id): id is string => Boolean(id)),
  );
  const unlinkedChildPages = isContext
    ? childPages.filter((pg) => !linkedPageIds.has(pg.id))
    : [];

  const handleAddMenuItem = () => {
    const newItem: PageContextNavItem = {
      id: makeNavItemId(),
      label: '',
      kind: 'page',
      description: '',
    };
    onChange({ ...value, items: [...value.items, newItem] });
    setExpandedMenuId(newItem.id);
  };

  const handleFillFromChildPages = () => {
    if (unlinkedChildPages.length === 0) return;
    const additions: PageContextNavItem[] = unlinkedChildPages.map((pg) => ({
      id: makeNavItemId(),
      label: pg.data.name,
      kind: 'page',
      targetPageId: pg.id,
      description: '',
    }));
    onChange({ ...value, items: [...value.items, ...additions] });
    onNotify?.(`${additions.length} menu ditambahkan dari halaman grup`);
  };

  const handleTogglePageMenu = (pg: VcmNode<PageNodeData>) => {
    const existing = value.items.find(
      (item) =>
        item.kind === 'page' &&
        resolveNavItemTargetPageWithMeta(item, contextId, allPages).page?.id === pg.id,
    );
    if (existing) {
      if (expandedMenuId === existing.id) {
        setExpandedMenuId(null);
      }
      onChange({
        ...value,
        items: value.items.filter((item) => item.id !== existing.id),
      });
      return;
    }
    const newItem: PageContextNavItem = {
      id: makeNavItemId(),
      label: pg.data.name,
      kind: 'page',
      targetPageId: pg.id,
      description: '',
    };
    onChange({ ...value, items: [...value.items, newItem] });
  };

  const handleUpdateMenuItem = (
    itemId: string,
    partial: Partial<PageContextNavItem>,
  ) => {
    onChange({
      ...value,
      items: value.items.map((item) =>
        item.id === itemId ? { ...item, ...partial } : item,
      ),
    });
  };

  const handleMoveMenuItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= value.items.length) return;
    const next = [...value.items];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChange({ ...value, items: next });
  };

  const handleRemoveMenuItem = (itemId: string) => {
    if (expandedMenuId === itemId) {
      setExpandedMenuId(null);
    }
    onChange({
      ...value,
      items: value.items.filter((item) => item.id !== itemId),
    });
  };

  const getMenuPreview = (item: PageContextNavItem): string => {
    if (item.kind === 'page') {
      const res = resolveNavItemTargetPageWithMeta(item, contextId, allPages);
      if (res.page) {
        const url = pageRouteMap.get(res.page.id)?.fullUrl ?? '/';
        return res.matchedByName ? `Otomatis ke ${url}` : `Ke ${url}`;
      }
      const customUrl = item.targetUrl ? sanitizeNavTargetUrl(item.targetUrl) : '';
      return customUrl ? `Ke ${customUrl}` : 'Pilih halaman tujuan';
    }
    if (item.kind === 'modal') {
      return item.description?.trim()
        ? `Buka modal: ${item.description.trim()}`
        : 'Buka modal di halaman ini';
    }
    if (item.kind === 'link') {
      const cleanUrl = item.targetUrl ? sanitizeNavTargetUrl(item.targetUrl) : '';
      return cleanUrl ? `Tautan: ${cleanUrl}` : 'Isi alamat tautan';
    }
    return item.description?.trim()
      ? `Aksi: ${item.description.trim()}`
      : 'Tombol aksi langsung';
  };

  const typeSection = (
    <div className="space-y-3">
      {inheritedShellNotice && (
        <p className="rounded-lg border border-sky-500/25 bg-sky-500/8 px-3 py-2 text-xs leading-relaxed text-sky-900 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-200">
          {inheritedShellNotice}
        </p>
      )}

      <div>
        <Label>Bentuk Navigasi</Label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {isContext
            ? 'Pilih menu bersama yang tampil di semua halaman grup ini.'
            : 'Default tanpa menu. Aktifkan hanya jika halaman ini perlu navigasi sendiri.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-1.5">
        {NAV_TYPE_OPTIONS.map((opt) => {
          const active = value.type === opt.value;
          const Icon = opt.Icon;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...value, type: opt.value })}
              className={cn(
                'flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'border-sky-500/80 bg-sky-500/10 text-foreground dark:border-sky-400/70 dark:bg-sky-400/15'
                  : 'border-border bg-secondary/25 text-muted-foreground hover:border-ring hover:text-foreground',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  active ? 'text-sky-700 dark:text-sky-300' : 'text-muted-foreground',
                )}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-foreground">
                  {PAGE_CTX_NAV_TYPE_LABELS[opt.value].id}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {isContext ? opt.hintContext : opt.hintPage}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {value.type !== 'none' && (
        <div className="pt-1">
          <Label htmlFor={`${idPrefix}-desc`} className="mb-1.5">
            Catatan tampilan & posisi menu
          </Label>
          <Textarea
            id={`${idPrefix}-desc`}
            rows={2}
            value={value.description}
            onChange={(e) => onChange({ ...value, description: e.target.value })}
            placeholder="Mis. Logo di atas, profil user di bawah, otomatis jadi drawer di HP"
          />
        </div>
      )}
    </div>
  );

  const itemsSection = value.type !== 'none' && (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Label>Daftar Menu ({value.items.length})</Label>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Atur setiap menu agar AI tahu mana halaman, modal, link, atau aksi.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {isContext && unlinkedChildPages.length >= 2 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleFillFromChildPages}
              title="Tambahkan semua halaman di grup ini ke daftar menu"
            >
              Isi semua
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAddMenuItem}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah</span>
          </Button>
        </div>
      </div>

      {chipPages.length > 0 && (
        <div className="space-y-2 rounded-lg border border-border/80 bg-secondary/25 p-3">
          <span className="block text-xs font-medium text-muted-foreground">
            Pilih halaman untuk menu
          </span>
          <div className="flex flex-wrap gap-1.5">
            {chipPages.map((pg) => {
              const isSelected = linkedPageIds.has(pg.id);
              const isOther = isContext && !childIdSet.has(pg.id);
              const url = pageRouteMap.get(pg.id)?.fullUrl ?? '/';
              return (
                <button
                  key={pg.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleTogglePageMenu(pg)}
                  title={`${pg.data.name} (${url})`}
                  className={cn(
                    'inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-sky-600/70 bg-sky-500/15 text-sky-900 dark:border-sky-400/70 dark:bg-sky-400/20 dark:text-sky-100'
                      : isOther
                        ? 'border-dashed border-border bg-card/70 text-muted-foreground hover:border-ring hover:text-foreground'
                        : 'border-border bg-card text-foreground hover:border-sky-500/60 hover:bg-sky-500/8',
                  )}
                >
                  {isSelected ? (
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
                  )}
                  <span className="truncate">{pg.data.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {value.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-secondary/35 px-4 py-5 text-center">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {isContext
              ? 'Belum ada menu. Klik Tambah atau pilih halaman di atas untuk mulai menyusun.'
              : 'Belum ada menu. Klik Tambah atau pilih halaman di atas agar AI tidak mengarang tautan.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border dark:border-white/[0.08]">
          {value.items.map((item, idx) => {
            const isExpanded = expandedMenuId === item.id;
            const kindMeta =
              NAV_ITEM_KINDS.find((k) => k.value === item.kind) ?? NAV_ITEM_KINDS[0];
            const pageResolution = resolveNavItemTargetPageWithMeta(item, contextId, allPages);
            const selectValue = item.targetPageId
              ? item.targetPageId
              : item.targetUrl
                ? '__custom__'
                : '';

            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedMenuId((cur) => (cur === item.id ? null : item.id))
                  }
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    isExpanded
                      ? 'bg-secondary/75 dark:bg-secondary'
                      : 'bg-card hover:bg-secondary/45',
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-sky-500/12 text-xs font-semibold text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
                    {idx + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-foreground">
                        {item.label.trim() || 'Menu tanpa nama'}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold',
                          kindMeta.badgeClass,
                        )}
                      >
                        {PAGE_CTX_NAV_ITEM_KIND_LABELS[item.kind].id}
                      </span>
                    </div>
                    {!isExpanded && (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {getMenuPreview(item)}
                      </span>
                    )}
                  </div>

                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150',
                      isExpanded && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>

                {isExpanded && (
                  <div className="space-y-3.5 border-t border-border/80 bg-secondary/45 px-3.5 py-3.5 dark:bg-secondary/55">
                    <div>
                      <Label htmlFor={`${idPrefix}-label-${item.id}`} className="mb-1.5 text-xs">
                        Nama menu
                      </Label>
                      <Input
                        id={`${idPrefix}-label-${item.id}`}
                        value={item.label}
                        onChange={(e) =>
                          handleUpdateMenuItem(item.id, { label: e.target.value })
                        }
                        placeholder="Mis. Dashboard, Tambah Unit, Panduan"
                        className="h-9 bg-card text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Saat diklik membuka apa?</Label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {NAV_ITEM_KINDS.map((k) => {
                          const active = item.kind === k.value;
                          const KIcon = k.Icon;
                          return (
                            <button
                              key={k.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                handleUpdateMenuItem(item.id, {
                                  kind: k.value,
                                  ...(k.value === 'page' ? {} : { targetPageId: undefined }),
                                })
                              }
                              className={cn(
                                'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                active
                                  ? 'border-foreground/70 bg-card text-foreground shadow-2xs'
                                  : 'border-border bg-card/60 text-muted-foreground hover:border-ring hover:text-foreground',
                              )}
                            >
                              <KIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{PAGE_CTX_NAV_ITEM_KIND_LABELS[k.value].id}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {item.kind === 'page' && (
                      <div className="space-y-2.5">
                        <div>
                          <Label
                            htmlFor={`${idPrefix}-target-${item.id}`}
                            className="mb-1.5 text-xs"
                          >
                            Halaman tujuan
                          </Label>
                          <Select
                            id={`${idPrefix}-target-${item.id}`}
                            value={selectValue}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                handleUpdateMenuItem(item.id, {
                                  targetPageId: undefined,
                                  targetUrl: item.targetUrl || '/',
                                });
                              } else if (!val) {
                                handleUpdateMenuItem(item.id, {
                                  targetPageId: undefined,
                                  targetUrl: undefined,
                                });
                              } else {
                                const chosenPage = allPages.find((pg) => pg.id === val);
                                const prevPage = pageResolution.page;
                                const shouldAutoLabel =
                                  Boolean(chosenPage) &&
                                  (!item.label.trim() ||
                                    (prevPage !== null &&
                                      item.label.trim() === prevPage.data.name));
                                handleUpdateMenuItem(item.id, {
                                  targetPageId: val,
                                  targetUrl: undefined,
                                  ...(shouldAutoLabel && chosenPage
                                    ? { label: chosenPage.data.name }
                                    : {}),
                                });
                              }
                            }}
                            className="bg-card"
                          >
                            <option value="">Otomatis cocokkan dari nama menu</option>
                            {isContext ? (
                              <>
                                {childPages.length > 0 && (
                                  <optgroup label="Di grup ini">
                                    {childPages.map((pg) => (
                                      <option key={pg.id} value={pg.id}>
                                        {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                {otherPages.length > 0 && (
                                  <optgroup label="Halaman lain">
                                    {otherPages.map((pg) => (
                                      <option key={pg.id} value={pg.id}>
                                        {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                              </>
                            ) : (
                              prioritizedPages.map((pg) => (
                                <option key={pg.id} value={pg.id}>
                                  {pg.data.name} ({pageRouteMap.get(pg.id)?.fullUrl ?? '/'})
                                </option>
                              ))
                            )}
                            <option value="__custom__">Tulis alamat sendiri...</option>
                          </Select>
                        </div>

                        {!item.targetPageId &&
                          pageResolution.matchedByName &&
                          pageResolution.page && (
                            <p className="text-xs text-sky-700 dark:text-sky-300">
                              Cocok otomatis dengan halaman{' '}
                              <span className="font-semibold">
                                {pageResolution.page.data.name}
                              </span>{' '}
                              (
                              <code className="font-mono">
                                {pageRouteMap.get(pageResolution.page.id)?.fullUrl ?? '/'}
                              </code>
                              ).
                            </p>
                          )}

                        {selectValue === '__custom__' && (
                          <div>
                            <Label
                              htmlFor={`${idPrefix}-custom-url-${item.id}`}
                              className="mb-1.5 text-xs"
                            >
                              Alamat halaman
                            </Label>
                            <Input
                              id={`${idPrefix}-custom-url-${item.id}`}
                              value={item.targetUrl ?? ''}
                              onChange={(e) =>
                                handleUpdateMenuItem(item.id, { targetUrl: e.target.value })
                              }
                              onBlur={(e) => {
                                const cleaned = sanitizeNavTargetUrl(e.target.value);
                                if (cleaned !== (item.targetUrl ?? '')) {
                                  handleUpdateMenuItem(item.id, { targetUrl: cleaned });
                                }
                              }}
                              placeholder="Mis. /pengaturan atau /bantuan"
                              className="h-9 bg-card font-mono text-xs"
                            />
                          </div>
                        )}

                        <div>
                          <Label
                            htmlFor={`${idPrefix}-note-${item.id}`}
                            className="mb-1.5 text-xs"
                          >
                            Catatan (opsional)
                          </Label>
                          <Input
                            id={`${idPrefix}-note-${item.id}`}
                            value={item.description ?? ''}
                            onChange={(e) =>
                              handleUpdateMenuItem(item.id, { description: e.target.value })
                            }
                            placeholder="Mis. Tampilkan badge jumlah pesanan baru"
                            className="h-9 bg-card text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {item.kind === 'modal' && (
                      <div>
                        <Label
                          htmlFor={`${idPrefix}-modal-desc-${item.id}`}
                          className="mb-1.5 text-xs"
                        >
                          Isi & fungsi modal
                        </Label>
                        <Textarea
                          id={`${idPrefix}-modal-desc-${item.id}`}
                          rows={3}
                          value={item.description ?? ''}
                          onChange={(e) =>
                            handleUpdateMenuItem(item.id, { description: e.target.value })
                          }
                          placeholder="Mis. Popup form tambah data baru tanpa pindah halaman"
                          className="bg-card text-sm leading-relaxed"
                        />
                      </div>
                    )}

                    {item.kind === 'link' && (
                      <div className="space-y-2.5">
                        <div>
                          <Label
                            htmlFor={`${idPrefix}-link-url-${item.id}`}
                            className="mb-1.5 text-xs"
                          >
                            Alamat tautan (URL)
                          </Label>
                          <Input
                            id={`${idPrefix}-link-url-${item.id}`}
                            value={item.targetUrl ?? ''}
                            onChange={(e) =>
                              handleUpdateMenuItem(item.id, { targetUrl: e.target.value })
                            }
                            onBlur={(e) => {
                              const cleaned = sanitizeNavTargetUrl(e.target.value);
                              if (cleaned !== (item.targetUrl ?? '')) {
                                handleUpdateMenuItem(item.id, { targetUrl: cleaned });
                              }
                            }}
                            placeholder="Mis. https://docs.contoh.com atau /bantuan"
                            className="h-9 bg-card font-mono text-xs"
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor={`${idPrefix}-link-note-${item.id}`}
                            className="mb-1.5 text-xs"
                          >
                            Catatan (opsional)
                          </Label>
                          <Input
                            id={`${idPrefix}-link-note-${item.id}`}
                            value={item.description ?? ''}
                            onChange={(e) =>
                              handleUpdateMenuItem(item.id, { description: e.target.value })
                            }
                            placeholder="Mis. Buka di tab baru"
                            className="h-9 bg-card text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {item.kind === 'action' && (
                      <div>
                        <Label
                          htmlFor={`${idPrefix}-action-desc-${item.id}`}
                          className="mb-1.5 text-xs"
                        >
                          Apa yang terjadi saat diklik?
                        </Label>
                        <Textarea
                          id={`${idPrefix}-action-desc-${item.id}`}
                          rows={2}
                          value={item.description ?? ''}
                          onChange={(e) =>
                            handleUpdateMenuItem(item.id, { description: e.target.value })
                          }
                          placeholder="Mis. Keluar akun (logout) lalu kembali ke /login"
                          className="bg-card text-sm leading-relaxed"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={idx === 0}
                          onClick={() => handleMoveMenuItem(idx, idx - 1)}
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          <span>Naik</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          disabled={idx === value.items.length - 1}
                          onClick={() => handleMoveMenuItem(idx, idx + 1)}
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          <span>Turun</span>
                        </Button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveMenuItem(item.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hapus menu</span>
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
  );

  if (isContext) {
    return (
      <>
        <InspectorCard>{typeSection}</InspectorCard>
        {itemsSection && <InspectorCard>{itemsSection}</InspectorCard>}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {typeSection}
      {itemsSection && <div className="border-t border-border/70 pt-4">{itemsSection}</div>}
    </div>
  );
}
