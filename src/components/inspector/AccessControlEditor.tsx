import { Globe, Lock } from 'lucide-react';
import type { AccessControl, ProjectRole } from '@/shared/types';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

interface AccessControlEditorProps {
  label?: string;
  value: AccessControl;
  roles: ProjectRole[];
  onChange: (next: AccessControl) => void;
}

export function AccessControlEditor({
  label = 'Siapa yang boleh buka?',
  value,
  roles,
  onChange,
}: AccessControlEditorProps) {
  const toggleRole = (roleId: string) => {
    const exists = value.roleIds.includes(roleId);
    const nextIds = exists
      ? value.roleIds.filter((id) => id !== roleId)
      : [...value.roleIds, roleId];
    onChange({
      ...value,
      roleIds: nextIds,
    });
  };

  return (
    <div className="space-y-3">
      <Label>{label}</Label>

      <div className="grid grid-cols-2 rounded-lg border border-border/60 bg-secondary p-0.5">
        <button
          type="button"
          aria-pressed={value.visibility === 'public'}
          onClick={() => onChange({ ...value, visibility: 'public' })}
          className={cn(
            'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value.visibility === 'public'
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Globe
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0',
              value.visibility === 'public'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground',
            )}
          />
          <span>Semua Orang</span>
        </button>

        <button
          type="button"
          aria-pressed={value.visibility === 'private'}
          onClick={() => onChange({ ...value, visibility: 'private' })}
          className={cn(
            'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value.visibility === 'private'
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Lock
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0',
              value.visibility === 'private'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground',
            )}
          />
          <span>Harus Login</span>
        </button>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {value.visibility === 'public'
          ? 'Siapa saja bisa membuka tanpa perlu masuk akun.'
          : 'Pengguna harus login terlebih dahulu.'}
      </p>

      {value.visibility === 'private' && (
        <div className="space-y-2.5 border-l-2 border-border pl-3.5">
          <div className="flex flex-col gap-2 text-[13px]">
            <label className="flex cursor-pointer items-center gap-2.5 text-foreground">
              <input
                type="radio"
                checked={value.allRoles}
                onChange={() => onChange({ ...value, allRoles: true })}
                className="h-4 w-4 accent-primary"
              />
              <span>Semua akun yang terdaftar</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-foreground">
              <input
                type="radio"
                checked={!value.allRoles}
                onChange={() => onChange({ ...value, allRoles: false })}
                className="h-4 w-4 accent-primary"
              />
              <span>Hanya peran (role) tertentu</span>
            </label>
          </div>

          {!value.allRoles && (
            <div className="space-y-2 pt-1">
              {roles.length === 0 ? (
                <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                  Belum ada peran (role). Tambah dulu di tab Pengaturan PRD.
                </p>
              ) : (
                roles.map((role) => {
                  const checked = value.roleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-background/60 px-3 py-2 text-[13px] text-foreground transition-colors hover:border-ring"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRole(role.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span className="truncate font-medium">{role.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
