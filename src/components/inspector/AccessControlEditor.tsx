import { Globe, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AccessControl, ProjectRole } from '../../shared/types';

interface AccessControlEditorProps {
  value: AccessControl;
  roles: ProjectRole[];
  onChange: (next: AccessControl) => void;
}

export function AccessControlEditor({ value, roles, onChange }: AccessControlEditorProps) {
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
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChange({ ...value, visibility: 'public' })}
          className={cn(
            'flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition',
            value.visibility === 'public'
              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Globe className="h-3.5 w-3.5" />
            <span>Public (Bebas)</span>
          </span>
          <span className="text-[11px] opacity-85">Siapa saja bisa buka tanpa login</span>
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...value, visibility: 'private' })}
          className={cn(
            'flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition',
            value.visibility === 'private'
              ? 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Lock className="h-3.5 w-3.5" />
            <span>Private (Terbatas)</span>
          </span>
          <span className="text-[11px] opacity-85">Hanya pengguna yang sudah login</span>
        </button>
      </div>

      {value.visibility === 'private' && (
        <div className="space-y-2.5 rounded-lg border border-border bg-card p-3">
          <p className="text-xs font-medium text-foreground">Siapa saja yang diizinkan?</p>
          <div className="flex flex-col gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="radio"
                checked={value.allRoles}
                onChange={() => onChange({ ...value, allRoles: true })}
                className="accent-primary"
              />
              <span>Semua Pengguna Terdaftar (All Roles)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="radio"
                checked={!value.allRoles}
                onChange={() => onChange({ ...value, allRoles: false })}
                className="accent-primary"
              />
              <span>Pilih Jenis Pengguna Tertentu</span>
            </label>
          </div>

          {!value.allRoles && (
            <div className="space-y-1.5 border-t border-border pt-2">
              {roles.length === 0 ? (
                <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                  Belum ada daftar pengguna (Role). Tambahkan dulu di tab Pengaturan PRD.
                </p>
              ) : (
                roles.map((role) => {
                  const checked = value.roleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground hover:border-ring"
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
