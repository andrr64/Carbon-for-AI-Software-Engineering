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
  label = 'Hak Akses',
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
    <div className="space-y-2.5">
      <Label>{label}</Label>

      <div className="grid grid-cols-2 rounded-lg border border-border/60 bg-secondary p-0.5">
        <button
          type="button"
          aria-pressed={value.visibility === 'public'}
          onClick={() => onChange({ ...value, visibility: 'public' })}
          className={cn(
            'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
            value.visibility === 'public'
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Globe
            aria-hidden="true"
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              value.visibility === 'public'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground',
            )}
          />
          <span>Public</span>
        </button>

        <button
          type="button"
          aria-pressed={value.visibility === 'private'}
          onClick={() => onChange({ ...value, visibility: 'private' })}
          className={cn(
            'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
            value.visibility === 'private'
              ? 'bg-card text-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Lock
            aria-hidden="true"
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              value.visibility === 'private'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground',
            )}
          />
          <span>Private</span>
        </button>
      </div>

      <p className="text-[11px] text-muted-foreground">
        {value.visibility === 'public'
          ? 'Siapa saja bisa mengakses tanpa login.'
          : 'Hanya pengguna yang sudah login.'}
      </p>

      {value.visibility === 'private' && (
        <div className="space-y-2 border-l-2 border-border pl-3">
          <div className="flex flex-col gap-1.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="radio"
                checked={value.allRoles}
                onChange={() => onChange({ ...value, allRoles: true })}
                className="accent-primary"
              />
              <span>Semua role terdaftar</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="radio"
                checked={!value.allRoles}
                onChange={() => onChange({ ...value, allRoles: false })}
                className="accent-primary"
              />
              <span>Role tertentu</span>
            </label>
          </div>

          {!value.allRoles && (
            <div className="space-y-1.5 pt-1">
              {roles.length === 0 ? (
                <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                  Belum ada role. Tambahkan terlebih dahulu di tab Pengaturan PRD.
                </p>
              ) : (
                roles.map((role) => {
                  const checked = value.roleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-xs text-foreground transition-colors hover:border-ring"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRole(role.id)}
                        className="accent-primary"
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
