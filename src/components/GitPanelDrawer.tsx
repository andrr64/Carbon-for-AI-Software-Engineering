import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudDownload,
  Download,
  Eye,
  EyeOff,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  History,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { isValidBranchName, validateRemoteUrl } from '@/shared/gitSafety';
import type {
  GitCommitEntry,
  GitDiffResult,
  GitFileChange,
  GitFileStatusKind,
  GitRepoStatus,
  GitSecretFinding,
} from '@/shared/types';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { Button } from '@/components/ui/button';

interface GitPanelDrawerProps {
  open: boolean;
  onClose: () => void;
  onStatusChange?: (status: GitRepoStatus | null) => void;
}

type DrawerTab = 'changes' | 'history';

type ConfirmState =
  | { kind: 'revert_file'; file: GitFileChange }
  | { kind: 'revert_all'; count: number }
  | { kind: 'rollback'; commit: GitCommitEntry }
  | { kind: 'init_nested' }
  | { kind: 'pull_merge' }
  | { kind: 'abort_merge' };

const STATUS_LABELS: Record<GitFileStatusKind, string> = {
  modified: 'Ubah',
  added: 'Baru',
  deleted: 'Hapus',
  renamed: 'Pindah',
  untracked: 'Baru',
  conflicted: 'Konflik',
};

const STATUS_BADGE_CLASSES: Record<GitFileStatusKind, string> = {
  modified: 'bg-amber-500/12 text-amber-800 dark:text-amber-200',
  added: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  deleted: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  renamed: 'bg-sky-500/12 text-sky-800 dark:text-sky-200',
  untracked: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  conflicted: 'bg-rose-500/20 text-rose-800 dark:text-rose-200',
};

const NON_IGNORABLE_FILES = new Set([
  '.carbon/project.json',
  '.vcm/project.json',
  '.gitignore',
  '.gitattributes',
]);

const PAGE_SIZE = 30;

function formatCommitDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDiffLineClass(line: string): string {
  if (line.startsWith('<<<<<<<') || line.startsWith('>>>>>>>')) {
    return 'bg-amber-500/20 font-semibold text-amber-950 dark:text-amber-100';
  }
  if (line === '=======') {
    return 'bg-violet-500/20 font-semibold text-violet-950 dark:text-violet-100';
  }
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) {
    return 'bg-secondary/70 font-semibold text-foreground';
  }
  if (line.startsWith('@@')) {
    return 'bg-sky-500/10 text-sky-800 dark:text-sky-300';
  }
  if (line.startsWith('+')) {
    return 'bg-emerald-500/12 text-emerald-900 dark:text-emerald-200';
  }
  if (line.startsWith('-')) {
    return 'bg-rose-500/12 text-rose-900 dark:text-rose-200';
  }
  return 'text-foreground/85';
}

function isProjectJsonPath(relPath: string): boolean {
  return relPath === '.carbon/project.json' || relPath === '.vcm/project.json';
}

export function GitPanelDrawer({ open, onClose, onStatusChange }: GitPanelDrawerProps) {
  const folderPath = useProjectStore((s) => s.folderPath);
  const project = useProjectStore((s) => s.project);
  const flushPendingSync = useProjectStore((s) => s.flushPendingSync);
  const cancelPendingSync = useProjectStore((s) => s.cancelPendingSync);
  const reloadCurrentProjectFromDisk = useProjectStore((s) => s.reloadCurrentProjectFromDisk);
  const showToast = useProjectStore((s) => s.showToast);

  const [tab, setTab] = useState<DrawerTab>('changes');
  const [status, setStatus] = useState<GitRepoStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'success';
    text: string;
    action?: 'pull';
  } | null>(null);
  const [secretFindings, setSecretFindings] = useState<GitSecretFinding[]>([]);

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [commitMessage, setCommitMessage] = useState('');
  const [commitDescription, setCommitDescription] = useState('');

  const [showBranchMenu, setShowBranchMenu] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');

  const [showIdentityForm, setShowIdentityForm] = useState(false);
  const [identityName, setIdentityName] = useState('');
  const [identityEmail, setIdentityEmail] = useState('');

  const [showRemoteForm, setShowRemoteForm] = useState(false);
  const [remoteUrlInput, setRemoteUrlInput] = useState('');

  const [commits, setCommits] = useState<GitCommitEntry[]>([]);
  const [hasMoreCommits, setHasMoreCommits] = useState(false);
  const [loadingCommits, setLoadingCommits] = useState(false);

  const [diffPreview, setDiffPreview] = useState<GitDiffResult | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const refreshStatus = useCallback(
    async (options?: { flushFirst?: boolean; syncSelection?: boolean }) => {
      if (!folderPath || !window.vcmApi?.gitStatus) return null;
      setLoading(true);
      try {
        if (options?.flushFirst) {
          await flushPendingSync();
        }
        const next = await window.vcmApi.gitStatus(folderPath);
        setStatus(next);
        onStatusChange?.(next);

        if (next.isRepo) {
          setIdentityName((prev) => prev || next.userName || '');
          setIdentityEmail((prev) => prev || next.userEmail || '');
          setRemoteUrlInput((prev) => prev || next.remoteUrl || '');
          setSelectedPaths((prev) => {
            const nonConflicted = next.changes.filter((c) => c.status !== 'conflicted');
            if (options?.syncSelection !== false) {
              return new Set(nonConflicted.filter((c) => !c.isSensitive).map((c) => c.path));
            }
            const valid = new Set(nonConflicted.map((c) => c.path));
            const kept = new Set<string>();
            for (const p of prev) {
              if (valid.has(p)) kept.add(p);
            }
            return kept;
          });
        }
        return next;
      } catch (err) {
        setFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Gagal membaca status Git.',
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [folderPath, flushPendingSync, onStatusChange],
  );

  const loadCommits = useCallback(
    async (offset = 0) => {
      if (!folderPath || !window.vcmApi?.gitLog) return;
      setLoadingCommits(true);
      try {
        const res = await window.vcmApi.gitLog(folderPath, PAGE_SIZE, offset);
        if (res.ok) {
          setCommits((prev) => (offset === 0 ? res.commits : [...prev, ...res.commits]));
          setHasMoreCommits(res.hasMore);
        } else if (res.error) {
          setFeedback({ kind: 'error', text: res.error });
        }
      } finally {
        setLoadingCommits(false);
      }
    },
    [folderPath],
  );

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setSecretFindings([]);
    setConfirmState(null);
    setDiffPreview(null);
    setShowBranchMenu(false);
    void (async () => {
      const next = await refreshStatus({ flushFirst: true, syncSelection: true });
      if (next?.isRepo) {
        await loadCommits(0);
      }
    })();
  }, [open, refreshStatus, loadCommits]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (confirmState) {
        setConfirmState(null);
      } else if (diffPreview) {
        setDiffPreview(null);
      } else if (showBranchMenu) {
        setShowBranchMenu(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, confirmState, diffPreview, showBranchMenu, onClose]);

  const conflictedFiles = useMemo(
    () => (status?.changes ?? []).filter((c) => c.status === 'conflicted'),
    [status],
  );
  const regularChanges = useMemo(
    () => (status?.changes ?? []).filter((c) => c.status !== 'conflicted'),
    [status],
  );

  const selectedList = useMemo(() => Array.from(selectedPaths), [selectedPaths]);
  const sensitiveSelected = useMemo(
    () =>
      regularChanges
        .filter((c) => selectedPaths.has(c.path) && c.isSensitive)
        .map((c) => c.path),
    [regularChanges, selectedPaths],
  );

  if (!open) return null;

  const isBusy = Boolean(busyAction);
  const canWrite = Boolean(status?.installed && status?.isRepo && !status?.isNestedInParentRepo);
  const hasDbMigrations = (project?.dbMigrations?.length ?? 0) > 0;
  const allNonSensitiveChecked = Boolean(
    regularChanges.length &&
      regularChanges.filter((c) => !c.isSensitive).every((c) => selectedPaths.has(c.path)),
  );
  const mainBranchCandidate =
    status?.branches.find((b) => b === 'main') ??
    status?.branches.find((b) => b === 'master') ??
    status?.branches[0];

  const togglePath = (relPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(relPath)) next.delete(relPath);
      else next.add(relPath);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allNonSensitiveChecked) {
      setSelectedPaths(new Set());
    } else {
      setSelectedPaths(new Set(regularChanges.filter((c) => !c.isSensitive).map((c) => c.path)));
    }
  };

  const handleInitRepo = async (allowNested = false) => {
    if (!folderPath) return;
    setBusyAction('init');
    setFeedback(null);
    setSecretFindings([]);
    try {
      const res = await window.vcmApi.gitInit(folderPath, allowNested);
      if (res.ok) {
        showToast('Git berhasil diaktifkan');
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveIdentity = async () => {
    if (!folderPath) return;
    setBusyAction('identity');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitSetIdentity(folderPath, identityName, identityEmail);
      if (res.ok) {
        setShowIdentityForm(false);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: false });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveRemote = async () => {
    if (!folderPath) return;
    const check = validateRemoteUrl(remoteUrlInput);
    if (!check.ok) {
      setFeedback({ kind: 'error', text: check.reason });
      return;
    }
    setBusyAction('remote');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitSetRemote(folderPath, check.url);
      if (res.ok) {
        setShowRemoteForm(false);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: false });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleFetch = async () => {
    if (!folderPath) return;
    setBusyAction('fetch');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitFetch(folderPath);
      if (res.ok) {
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: false });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async (mode: 'ff_only' | 'merge' = 'ff_only') => {
    if (!folderPath) return;
    if (!status?.remoteUrl) {
      setShowRemoteForm(true);
      setFeedback({
        kind: 'error',
        text: 'Tambahkan URL remote repositori sebelum mengambil update (pull).',
      });
      return;
    }

    setBusyAction('pull');
    setFeedback(null);
    try {
      cancelPendingSync();
      const res = await window.vcmApi.gitPull(folderPath, mode);
      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else if (res.code === 'DIVERGED') {
        setConfirmState({ kind: 'pull_merge' });
      } else {
        setFeedback({ kind: 'error', text: res.message });
        await refreshStatus({ syncSelection: true });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenDiff = async (file: GitFileChange) => {
    if (!folderPath) return;
    setLoadingDiff(true);
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitDiffFile(folderPath, file.path);
      setDiffPreview(res);
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleIgnoreFile = async (relPath: string) => {
    if (!folderPath) return;
    setBusyAction('ignore');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitAddToGitignore(folderPath, relPath);
      if (res.ok) {
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveConflict = async (
    file: GitFileChange,
    resolution: 'ours' | 'theirs' | 'mark_resolved',
  ) => {
    if (!folderPath) return;
    setBusyAction(`resolve:${file.path}`);
    setFeedback(null);
    try {
      cancelPendingSync();
      const res = await window.vcmApi.gitResolveConflict(folderPath, file.path, resolution);
      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
          await window.vcmApi.gitStageCarbonDocs(folderPath);
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleContinueMerge = async () => {
    if (!folderPath) return;
    setBusyAction('continue_merge');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitContinueMerge(folderPath, commitMessage || undefined);
      if (res.ok) {
        setCommitMessage('');
        setCommitDescription('');
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        if (res.code === 'IDENTITY_MISSING') setShowIdentityForm(true);
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchBranch = async (branchName: string) => {
    if (!folderPath) return;
    setBusyAction('branch');
    setFeedback(null);
    setShowBranchMenu(false);
    try {
      cancelPendingSync();
      const res = await window.vcmApi.gitSwitchBranch(folderPath, branchName);
      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBranch = async () => {
    if (!folderPath) return;
    if (!isValidBranchName(newBranchName)) {
      setFeedback({
        kind: 'error',
        text: 'Nama branch tidak valid. Gunakan huruf, angka, tanda hubung (-), atau garis miring (/).',
      });
      return;
    }
    setBusyAction('branch');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitCreateBranch(folderPath, newBranchName);
      if (res.ok) {
        setNewBranchName('');
        setShowBranchMenu(false);
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleStashPush = async () => {
    if (!folderPath) return;
    setBusyAction('stash');
    setFeedback(null);
    setShowBranchMenu(false);
    try {
      cancelPendingSync();
      const res = await window.vcmApi.gitStashPush(folderPath);
      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
      } else {
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleStashPop = async () => {
    if (!folderPath) return;
    setBusyAction('stash');
    setFeedback(null);
    setShowBranchMenu(false);
    try {
      cancelPendingSync();
      const res = await window.vcmApi.gitStashPop(folderPath);
      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
      } else {
        setFeedback({ kind: 'error', text: res.message });
        await refreshStatus({ syncSelection: true });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCommit = async () => {
    if (!folderPath) return;
    setSecretFindings([]);
    if (!commitMessage.trim()) {
      setFeedback({ kind: 'error', text: 'Tulis pesan checkpoint (commit) terlebih dahulu.' });
      return;
    }
    if (selectedList.length === 0) {
      setFeedback({ kind: 'error', text: 'Centang minimal satu file untuk disimpan.' });
      return;
    }
    if (sensitiveSelected.length > 0) {
      setFeedback({
        kind: 'error',
        text: `File sensitif tercentang (${sensitiveSelected.join(', ')}). Hapus centang file tersebut sebelum commit.`,
      });
      return;
    }

    setBusyAction('commit');
    setFeedback(null);
    try {
      const flushed = await flushPendingSync();
      if (!flushed) {
        setFeedback({
          kind: 'error',
          text: 'Simpan otomatis ditahan karena .carbon/project.json berubah dari luar. Muat ulang dari disk terlebih dahulu.',
        });
        return;
      }
      const res = await window.vcmApi.gitCommit(
        folderPath,
        selectedList,
        commitMessage,
        commitDescription || undefined,
      );
      if (res.ok) {
        setCommitMessage('');
        setCommitDescription('');
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        if (res.code === 'IDENTITY_MISSING') {
          setShowIdentityForm(true);
        }
        if (res.code === 'SECRET_CONTENT' && res.secretFindings) {
          setSecretFindings(res.secretFindings);
        }
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePush = async () => {
    if (!folderPath) return;
    if (!status?.remoteUrl) {
      setShowRemoteForm(true);
      setFeedback({
        kind: 'error',
        text: 'Tambahkan URL remote repositori (mis. GitHub) sebelum push.',
      });
      return;
    }

    setBusyAction('push');
    setFeedback(null);
    try {
      const res = await window.vcmApi.gitPush(folderPath);
      if (res.ok) {
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: false });
        await loadCommits(0);
      } else {
        if (res.code === 'NO_REMOTE') {
          setShowRemoteForm(true);
        }
        setFeedback({
          kind: 'error',
          text: res.message,
          ...(res.code === 'NON_FAST_FORWARD' ? { action: 'pull' as const } : {}),
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirm = async () => {
    if (!folderPath || !confirmState) return;
    const action = confirmState;
    setConfirmState(null);

    if (action.kind === 'init_nested') {
      await handleInitRepo(true);
      return;
    }
    if (action.kind === 'pull_merge') {
      await handlePull('merge');
      return;
    }

    setBusyAction(action.kind);
    setFeedback(null);
    try {
      cancelPendingSync();
      let res;
      if (action.kind === 'revert_file') {
        res = await window.vcmApi.gitRevertFiles(folderPath, [action.file.path]);
      } else if (action.kind === 'revert_all') {
        res = await window.vcmApi.gitRevertAll(folderPath);
      } else if (action.kind === 'abort_merge') {
        res = await window.vcmApi.gitAbortMergeOrRebase(folderPath);
      } else {
        res = await window.vcmApi.gitRollbackToCommit(folderPath, action.commit.hash);
      }

      if (res.ok) {
        if (res.shouldReloadProject) {
          await reloadCurrentProjectFromDisk();
        }
        showToast(res.message);
        setFeedback({ kind: 'success', text: res.message });
        await refreshStatus({ syncSelection: true });
        await loadCommits(0);
      } else {
        if (res.code === 'IDENTITY_MISSING') {
          setShowIdentityForm(true);
        }
        setFeedback({ kind: 'error', text: res.message });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const showMissingIdentityBanner = Boolean(
    canWrite && (!status?.userName || !status?.userEmail || showIdentityForm),
  );
  const rollbackBlocked = Boolean(
    status &&
      (status.hasConflicts || status.inMerge || status.inRebase || status.changes.length > 0),
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="git-drawer-title"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="git-drawer-title" className="text-sm font-semibold text-foreground">
                Git & Versi Proyek
              </h2>
              {status?.isRepo ? (
                <div className="relative flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <button
                    type="button"
                    disabled={!canWrite || isBusy}
                    onClick={() => setShowBranchMenu((prev) => !prev)}
                    aria-expanded={showBranchMenu}
                    aria-label={`Kelola branch (aktif: ${status.branch})`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-mono text-foreground hover:bg-secondary disabled:opacity-60"
                  >
                    <span className="max-w-[130px] truncate">{status.branch}</span>
                    <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                  {status.ahead > 0 && <span>· {status.ahead} belum push</span>}
                  {status.behind > 0 && (
                    <span className="text-amber-800 dark:text-amber-300">
                      · {status.behind} tertinggal
                    </span>
                  )}
                </div>
              ) : (
                <p className="truncate text-[11px] text-muted-foreground">
                  Simpan checkpoint, pull, push, dan rollback aman
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                void refreshStatus({ flushFirst: false, syncSelection: false });
                if (status?.isRepo) void loadCommits(0);
              }}
              disabled={loading || isBusy}
              className="h-8 w-8"
              aria-label="Muat ulang status Git"
              title="Muat ulang status Git"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
                aria-hidden="true"
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8"
              aria-label="Tutup panel Git"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        {/* Branch & Stash Popover */}
        {showBranchMenu && status?.isRepo && canWrite && (
          <div className="mx-4 mt-2 space-y-3 rounded-xl border border-border bg-background p-3 shadow-sm">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-foreground">Pindah Branch</p>
              <ul className="max-h-32 divide-y divide-border overflow-y-auto rounded-md border border-border bg-card">
                {status.branches.length === 0 ? (
                  <li className="px-2.5 py-2 text-[11px] text-muted-foreground">
                    Belum ada commit (branch utama akan dibuat saat commit pertama).
                  </li>
                ) : (
                  status.branches.map((branchName) => {
                    const isCurrent = branchName === status.branch && !status.isDetached;
                    return (
                      <li key={branchName}>
                        <button
                          type="button"
                          disabled={isCurrent || isBusy}
                          onClick={() => void handleSwitchBranch(branchName)}
                          className="flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-left font-mono text-[11px] text-foreground hover:bg-accent disabled:cursor-default disabled:opacity-70"
                        >
                          <span className="truncate">{branchName}</span>
                          {isCurrent && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="git-new-branch"
                className="block text-[11px] font-semibold text-foreground"
              >
                Buat Branch Baru
              </label>
              <div className="flex gap-1.5">
                <input
                  id="git-new-branch"
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateBranch();
                  }}
                  placeholder="fitur/halaman-profil"
                  className="min-w-0 flex-1 rounded-md border border-input bg-card px-2 py-1 font-mono text-xs text-foreground placeholder:text-muted-foreground"
                />
                <Button
                  type="button"
                  size="xs"
                  disabled={isBusy || !newBranchName.trim()}
                  onClick={() => void handleCreateBranch()}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Buat</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isBusy || status.changes.length === 0 || status.hasConflicts}
                onClick={() => void handleStashPush()}
              >
                <Archive className="h-3 w-3" aria-hidden="true" />
                <span>Simpan Sementara (Stash)</span>
              </Button>
              {status.stashCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isBusy || status.hasConflicts}
                  onClick={() => void handleStashPop()}
                >
                  <ArchiveRestore className="h-3 w-3" aria-hidden="true" />
                  <span>Pulihkan ({status.stashCount})</span>
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Feedback banner */}
        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
              feedback.kind === 'error'
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
            )}
          >
            {feedback.kind === 'error' ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="leading-relaxed">{feedback.text}</p>
              {feedback.action === 'pull' && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => void handlePull('ff_only')}
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Ambil Update (Pull)</span>
                </Button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Initial loading */}
        {!status && loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Memeriksa status Git...</span>
          </div>
        ) : !status?.installed ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-foreground">Git belum terinstal</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Instal Git di komputer ini terlebih dahulu, lalu buka ulang Carbon atau klik Cek Ulang.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshStatus()}
            >
              Cek Ulang
            </Button>
          </div>
        ) : !status.isRepo ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <GitBranch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-foreground">
              Proyek ini belum memakai Git
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Aktifkan Git agar kamu bisa menyimpan checkpoint, membatalkan perubahan salah, pull &
              push ke GitHub, serta rollback aman. Aturan <code className="font-mono">.gitignore</code>{' '}
              (<code className="font-mono">.env</code>, <code className="font-mono">node_modules</code>,{' '}
              <code className="font-mono">dist</code>, <code className="font-mono">*.db</code>) dan{' '}
              <code className="font-mono">.gitattributes</code> otomatis disiapkan.
            </p>
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleInitRepo(false)}
            >
              {busyAction === 'init' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>Mulai Gunakan Git</span>
            </Button>
          </div>
        ) : (
          <>
            {/* Nested repo warning with explicit separate-repo action */}
            {status.isNestedInParentRepo && (
              <div
                role="alert"
                className="mx-4 mt-3 space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">Folder berada di dalam repositori Git lain</p>
                    <p className="leading-relaxed">
                      Root Git saat ini ada di{' '}
                      <code className="break-all font-mono">{status.topLevel}</code>. Aksi tulis
                      dikunci agar file di luar proyek tidak ikut berubah.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => setConfirmState({ kind: 'init_nested' })}
                >
                  Pisahkan & Buat Repo Git di Sini
                </Button>
              </div>
            )}

            {/* Detached HEAD recovery strip */}
            {status.isDetached && canWrite && (
              <div
                role="alert"
                className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100"
              >
                <span>Mode Detached HEAD aktif.</span>
                <div className="flex items-center gap-1.5">
                  {mainBranchCandidate && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isBusy}
                      onClick={() => void handleSwitchBranch(mainBranchCandidate)}
                    >
                      Kembali ke {mainBranchCandidate}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setShowBranchMenu(true)}
                  >
                    Buat Branch
                  </Button>
                </div>
              </div>
            )}

            {/* Remote status strip with Fetch */}
            <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-[11px]">
              <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {status.remoteUrl ? (
                  <span className="truncate font-mono text-foreground" title={status.remoteUrl}>
                    {status.remoteUrl}
                  </span>
                ) : (
                  <span>Remote origin belum diatur</span>
                )}
              </div>
              {canWrite && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {status.remoteUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleFetch()}
                      title="Cek pembaruan remote (Fetch)"
                      aria-label="Fetch pembaruan dari remote"
                      className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40"
                    >
                      <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Fetch</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRemoteForm((prev) => !prev)}
                    className="shrink-0 cursor-pointer text-[11px] font-medium text-foreground underline underline-offset-2 hover:opacity-80"
                  >
                    {status.remoteUrl ? 'Ubah' : 'Atur'}
                  </button>
                </div>
              )}
            </div>

            {showRemoteForm && canWrite && (
              <div className="mx-4 mt-2 space-y-2 rounded-lg border border-border bg-background/50 p-3">
                <label
                  htmlFor="git-remote-url"
                  className="block text-[11px] font-medium text-foreground"
                >
                  URL Remote Repositori (HTTPS atau SSH)
                </label>
                <input
                  id="git-remote-url"
                  type="text"
                  value={remoteUrlInput}
                  onChange={(e) => setRemoteUrlInput(e.target.value)}
                  placeholder="https://github.com/user/repo.git"
                  className="w-full rounded-md border border-input bg-card px-2.5 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground"
                />
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  Jangan masukkan token atau password di URL. Autentikasi memakai Credential Manager /
                  SSH bawaan sistem.
                </p>
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowRemoteForm(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => void handleSaveRemote()}
                  >
                    Simpan Remote
                  </Button>
                </div>
              </div>
            )}

            {/* Inline Git identity setup */}
            {showMissingIdentityBanner && (
              <div className="mx-4 mt-2 space-y-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3">
                <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Atur Identitas Penulis Git (sekali saja untuk proyek ini)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="git-user-name" className="sr-only">
                      Nama penulis Git
                    </label>
                    <input
                      id="git-user-name"
                      type="text"
                      value={identityName}
                      onChange={(e) => setIdentityName(e.target.value)}
                      placeholder="Nama kamu"
                      className="w-full rounded-md border border-input bg-card px-2 py-1 text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label htmlFor="git-user-email" className="sr-only">
                      Email penulis Git
                    </label>
                    <input
                      id="git-user-email"
                      type="email"
                      value={identityEmail}
                      onChange={(e) => setIdentityEmail(e.target.value)}
                      placeholder="email@contoh.com"
                      className="w-full rounded-md border border-input bg-card px-2 py-1 text-xs text-foreground"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-1.5">
                  {status.userName && status.userEmail && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setShowIdentityForm(false)}
                    >
                      Batal
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => void handleSaveIdentity()}
                  >
                    Simpan Identitas
                  </Button>
                </div>
              </div>
            )}

            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Tab panel Git"
              className="mt-3 flex shrink-0 border-b border-border px-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'changes'}
                onClick={() => setTab('changes')}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                  tab === 'changes'
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Perubahan</span>
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px]',
                    conflictedFiles.length > 0
                      ? 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
                      : 'bg-secondary text-foreground',
                  )}
                >
                  {status.changes.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'history'}
                onClick={() => {
                  setTab('history');
                  void loadCommits(0);
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                  tab === 'history'
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Riwayat Commit</span>
              </button>
            </div>

            {tab === 'changes' ? (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Active Merge / Conflict Section */}
                {(conflictedFiles.length > 0 || status.inMerge || status.inRebase) && (
                  <section
                    aria-label="Penyelesaian konflik"
                    className="shrink-0 space-y-2 border-b border-rose-500/35 bg-rose-500/[0.06] px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {conflictedFiles.length > 0
                            ? `Konflik (${conflictedFiles.length})`
                            : status.inRebase
                              ? 'Rebase Sedang Berjalan'
                              : 'Semua Konflik Terselesaikan'}
                        </span>
                      </div>
                      {canWrite && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={isBusy}
                          onClick={() => setConfirmState({ kind: 'abort_merge' })}
                          className="text-rose-700 hover:bg-rose-500/15 hover:text-rose-800 dark:text-rose-300"
                        >
                          Batalkan {status.inRebase ? 'Rebase' : 'Merge'}
                        </Button>
                      )}
                    </div>

                    {conflictedFiles.length > 0 ? (
                      <ul className="divide-y divide-rose-500/20 rounded-lg border border-rose-500/25 bg-card">
                        {conflictedFiles.map((file) => {
                          const isProjectFile = isProjectJsonPath(file.path);
                          return (
                            <li key={file.path} className="space-y-2 p-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="min-w-0 flex-1 truncate font-mono text-[11px] font-medium text-foreground"
                                  title={file.path}
                                >
                                  {file.path}
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 shrink-0"
                                  onClick={() => void handleOpenDiff(file)}
                                  aria-label={`Preview konflik ${file.path}`}
                                  title="Preview konflik"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              </div>
                              {isProjectFile && (
                                <p className="text-[10px] leading-relaxed text-muted-foreground">
                                  Setelah dipilih, Carbon otomatis meregenerasi ulang{' '}
                                  <code className="font-mono">docs/specs/*.md</code>,{' '}
                                  <code className="font-mono">AGENTS.md</code>, dan{' '}
                                  <code className="font-mono">GEMINI.md</code>.
                                </p>
                              )}
                              {canWrite && (
                                <div className="flex flex-wrap gap-1.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="xs"
                                    disabled={isBusy}
                                    onClick={() => void handleResolveConflict(file, 'ours')}
                                  >
                                    {isProjectFile ? 'Pakai Kanvas Saya' : 'Versi Saya'}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="xs"
                                    disabled={isBusy}
                                    onClick={() => void handleResolveConflict(file, 'theirs')}
                                  >
                                    {isProjectFile ? 'Pakai Kanvas Remote' : 'Versi Remote'}
                                  </Button>
                                  {!isProjectFile && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="xs"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleResolveConflict(file, 'mark_resolved')
                                      }
                                    >
                                      Tandai Selesai
                                    </Button>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      status.inMerge &&
                      canWrite && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleContinueMerge()}
                          className="w-full"
                        >
                          {busyAction === 'continue_merge' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>Selesaikan Merge (Commit)</span>
                        </Button>
                      )
                    )}
                  </section>
                )}

                {/* Commit composer */}
                <div className="shrink-0 space-y-2 border-b border-border px-4 py-3">
                  <div>
                    <label htmlFor="git-commit-message" className="sr-only">
                      Pesan commit
                    </label>
                    <input
                      id="git-commit-message"
                      type="text"
                      value={commitMessage}
                      maxLength={200}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          void handleCommit();
                        }
                      }}
                      placeholder="Pesan checkpoint (contoh: tambah halaman login)"
                      disabled={!canWrite || isBusy}
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label htmlFor="git-commit-desc" className="sr-only">
                      Catatan tambahan commit (opsional)
                    </label>
                    <textarea
                      id="git-commit-desc"
                      rows={2}
                      value={commitDescription}
                      onChange={(e) => setCommitDescription(e.target.value)}
                      placeholder="Catatan tambahan (opsional)"
                      disabled={!canWrite || isBusy}
                      className="w-full resize-none rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground disabled:opacity-50"
                    />
                  </div>

                  {sensitiveSelected.length > 0 && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-800 dark:text-rose-200"
                    >
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        File sensitif tercentang ({sensitiveSelected.join(', ')}). Hapus centang
                        sebelum commit agar kredensial tidak bocor.
                      </span>
                    </div>
                  )}

                  {secretFindings.length > 0 && (
                    <div
                      role="alert"
                      className="space-y-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-800 dark:text-rose-200"
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Commit diblokir: terdeteksi pola kredensial/secret</span>
                      </div>
                      <ul className="list-disc pl-4 font-mono text-[10px]">
                        {secretFindings.slice(0, 6).map((f) => (
                          <li key={`${f.path}:${f.line}:${f.rule}`}>
                            {f.path}:{f.line} ({f.rule})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        !canWrite ||
                        isBusy ||
                        status.hasConflicts ||
                        status.inMerge ||
                        selectedList.length === 0 ||
                        !commitMessage.trim() ||
                        sensitiveSelected.length > 0
                      }
                      onClick={() => void handleCommit()}
                      className="flex-1"
                    >
                      {busyAction === 'commit' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Commit ({selectedList.length})</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        !canWrite ||
                        isBusy ||
                        status.hasUnbornHead ||
                        status.hasConflicts ||
                        status.inMerge ||
                        status.inRebase
                      }
                      onClick={() => void handlePull('ff_only')}
                      title="Ambil pembaruan terbaru dari remote (Pull)"
                      className={cn(
                        status.behind > 0 &&
                          'border-amber-500/45 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200',
                      )}
                    >
                      {busyAction === 'pull' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Pull{status.behind > 0 ? ` (${status.behind})` : ''}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canWrite || isBusy || status.hasUnbornHead}
                      onClick={() => void handlePush()}
                      title={
                        status.remoteUrl
                          ? `Kirim commit ke ${status.remoteUrl}`
                          : 'Atur URL remote dan kirim commit'
                      }
                    >
                      {busyAction === 'push' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Push{status.ahead > 0 ? ` (${status.ahead})` : ''}</span>
                    </Button>
                  </div>
                </div>

                {/* Changed files header */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/40 px-4 py-2 text-[11px]">
                  <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={allNonSensitiveChecked}
                      onChange={toggleSelectAll}
                      disabled={regularChanges.length === 0 || !canWrite}
                      className="h-3.5 w-3.5 accent-emerald-600"
                    />
                    <span>
                      {regularChanges.length === 0
                        ? 'Tidak ada perubahan lain'
                        : `${selectedList.length}/${regularChanges.length} dipilih`}
                    </span>
                  </label>

                  <div className="flex items-center gap-3">
                    {status.stashCount > 0 && canWrite && (
                      <button
                        type="button"
                        disabled={isBusy || status.hasConflicts}
                        onClick={() => void handleStashPop()}
                        className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline disabled:opacity-40 dark:text-sky-300"
                      >
                        <ArchiveRestore className="h-3 w-3" aria-hidden="true" />
                        <span>Stash ({status.stashCount})</span>
                      </button>
                    )}

                    {regularChanges.length > 0 && canWrite && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmState({ kind: 'revert_all', count: regularChanges.length })
                        }
                        className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline disabled:opacity-40 dark:text-rose-300"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Batalkan Semua</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {regularChanges.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                      <CheckCircle2
                        className="h-7 w-7 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-medium text-foreground">
                        {conflictedFiles.length > 0
                          ? 'Tidak ada perubahan di luar konflik'
                          : 'Semua perubahan sudah tersimpan'}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Working tree bersih. Kamu bisa pull, push, atau rollback dari tab Riwayat
                        Commit.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {regularChanges.map((file) => {
                        const checked = selectedPaths.has(file.path);
                        const canIgnore =
                          canWrite &&
                          file.status === 'untracked' &&
                          !NON_IGNORABLE_FILES.has(file.path);
                        return (
                          <li
                            key={file.path}
                            className="flex items-center gap-2 px-4 py-2.5 text-xs transition-colors hover:bg-accent/40"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canWrite || isBusy}
                              onChange={() => togglePath(file.path)}
                              aria-label={`Pilih ${file.path}`}
                              className="h-3.5 w-3.5 shrink-0 accent-emerald-600"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className="truncate font-mono text-[11px] text-foreground"
                                title={file.oldPath ? `${file.oldPath} -> ${file.path}` : file.path}
                              >
                                {file.path}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <span
                                  className={cn(
                                    'rounded px-1.5 py-0.5 text-[10px] font-medium',
                                    STATUS_BADGE_CLASSES[file.status],
                                  )}
                                >
                                  {STATUS_LABELS[file.status]}
                                </span>
                                {file.isCarbonMeta && (
                                  <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                    Carbon
                                  </span>
                                )}
                                {file.isSensitive && (
                                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 dark:text-rose-200">
                                    Sensitif
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-0.5">
                              {canIgnore && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  disabled={isBusy}
                                  onClick={() => void handleIgnoreFile(file.path)}
                                  aria-label={`Abaikan ${file.path} di .gitignore`}
                                  title="Abaikan file ini di .gitignore"
                                >
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                disabled={loadingDiff}
                                onClick={() => void handleOpenDiff(file)}
                                aria-label={`Lihat perubahan ${file.path}`}
                                title="Lihat perubahan (diff)"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                              {canWrite && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-rose-700 hover:bg-rose-500/10 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200"
                                  disabled={isBusy}
                                  onClick={() => setConfirmState({ kind: 'revert_file', file })}
                                  aria-label={`Batalkan perubahan ${file.path}`}
                                  title="Batalkan perubahan file ini"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto">
                {rollbackBlocked && canWrite && (
                  <div
                    role="status"
                    className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-[11px] text-amber-950 dark:text-amber-100"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Commit atau batalkan perubahan terlebih dahulu sebelum melakukan rollback.
                    </span>
                  </div>
                )}

                {loadingCommits && commits.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Memuat riwayat commit...</span>
                  </div>
                ) : commits.length === 0 ? (
                  <p className="px-6 py-12 text-center text-xs text-muted-foreground">
                    Belum ada commit pada repositori ini. Simpan checkpoint pertamamu di tab
                    Perubahan.
                  </p>
                ) : (
                  <>
                    <ul className="divide-y divide-border">
                      {commits.map((commit) => (
                        <li key={commit.hash} className="space-y-2 px-4 py-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 font-medium leading-snug text-foreground">
                              {commit.message}
                            </p>
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              {commit.shortHash}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                              <span>{commit.author}</span>
                              <span>·</span>
                              <span>{formatCommitDate(commit.date)}</span>
                              {commit.isHead && (
                                <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-medium text-sky-800 dark:text-sky-200">
                                  Saat Ini
                                </span>
                              )}
                              {commit.isUnpushed && (
                                <span className="rounded bg-amber-500/12 px-1.5 py-0.5 font-medium text-amber-800 dark:text-amber-200">
                                  Belum di-push
                                </span>
                              )}
                            </div>

                            {!commit.isHead && canWrite && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={isBusy || rollbackBlocked}
                                onClick={() => setConfirmState({ kind: 'rollback', commit })}
                                title={
                                  rollbackBlocked
                                    ? 'Commit atau batalkan perubahan dulu sebelum rollback'
                                    : `Kembalikan isi proyek ke versi ${commit.shortHash} sebagai commit baru`
                                }
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Rollback</span>
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>

                    {hasMoreCommits && (
                      <div className="border-t border-border p-3 text-center">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={loadingCommits}
                          onClick={() => void loadCommits(commits.length)}
                        >
                          {loadingCommits && (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          )}
                          <span>Muat lebih banyak</span>
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* Diff preview sub-modal */}
        {diffPreview && (
          <div
            onClick={() => setDiffPreview(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="git-diff-title"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
            >
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                <h3
                  id="git-diff-title"
                  className="truncate font-mono text-xs font-semibold text-foreground"
                >
                  {diffPreview.path}
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setDiffPreview(null)}
                  aria-label="Tutup preview diff"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </header>
              <div className="min-h-0 flex-1 overflow-auto bg-background p-3 font-mono text-[11px] leading-relaxed">
                {diffPreview.error ? (
                  <p className="text-rose-700 dark:text-rose-300">{diffPreview.error}</p>
                ) : diffPreview.isBinary ? (
                  <p className="text-muted-foreground">
                    File biner (mis. gambar desain). Preview teks tidak tersedia.
                  </p>
                ) : !diffPreview.content.trim() ? (
                  <p className="text-muted-foreground">Tidak ada perbedaan teks untuk ditampilkan.</p>
                ) : (
                  <>
                    {diffPreview.content.split('\n').map((line, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          'whitespace-pre-wrap break-all px-2 py-0.5',
                          getDiffLineClass(line),
                        )}
                      >
                        {line || ' '}
                      </div>
                    ))}
                    {diffPreview.truncated && (
                      <p className="mt-2 px-2 text-amber-800 dark:text-amber-200">
                        Preview dipotong karena file terlalu besar.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Confirmation sub-modal */}
        {confirmState && (
          <div
            onClick={() => setConfirmState(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="git-confirm-title"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xl"
            >
              <div className="space-y-2">
                <h3 id="git-confirm-title" className="text-sm font-semibold text-foreground">
                  {confirmState.kind === 'revert_file' && 'Batalkan perubahan file ini?'}
                  {confirmState.kind === 'revert_all' &&
                    `Batalkan semua ${confirmState.count} perubahan?`}
                  {confirmState.kind === 'rollback' &&
                    `Rollback ke versi ${confirmState.commit.shortHash}?`}
                  {confirmState.kind === 'init_nested' && 'Pisahkan menjadi repositori Git sendiri?'}
                  {confirmState.kind === 'pull_merge' && 'Gabungkan perubahan remote?'}
                  {confirmState.kind === 'abort_merge' &&
                    `Batalkan proses ${status?.inRebase ? 'rebase' : 'merge'}?`}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {confirmState.kind === 'revert_file' &&
                    (confirmState.file.status === 'untracked' ||
                    confirmState.file.status === 'added'
                      ? `File baru "${confirmState.file.path}" akan dihapus dari disk. Aksi ini tidak bisa dibatalkan.`
                      : `Perubahan lokal pada "${confirmState.file.path}" akan dikembalikan ke versi commit terakhir.`)}
                  {confirmState.kind === 'revert_all' &&
                    'Semua file yang diubah akan dikembalikan ke commit terakhir, dan file baru yang belum di-commit akan dihapus.'}
                  {confirmState.kind === 'rollback' &&
                    `Isi proyek akan dikembalikan ke kondisi commit "${confirmState.commit.message}" dan disimpan sebagai commit baru. Riwayat commit lama tetap aman dan bisa dikembalikan lagi.`}
                  {confirmState.kind === 'init_nested' &&
                    'Folder proyek ini akan dibuatkan repositori Git terpisah (.git baru) agar tidak mengganggu repositori induk.'}
                  {confirmState.kind === 'pull_merge' &&
                    'Lokal dan remote sama-sama memiliki commit baru. Carbon akan menjalankan penggabungan (merge). Jika muncul konflik, kamu bisa memilih Versi Saya atau Versi Remote.'}
                  {confirmState.kind === 'abort_merge' &&
                    'Seluruh perubahan penggabungan yang sedang berjalan akan dibatalkan dan proyek kembali ke kondisi sebelum merge/rebase.'}
                </p>

                {confirmState.kind === 'rollback' && hasDbMigrations && (
                  <p className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-950 dark:text-amber-100">
                    Catatan: Git hanya mengembalikan file proyek. Isi dan tabel database lokal
                    (PostgreSQL/SQLite) tidak ikut di-rollback.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmState(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant={
                    confirmState.kind === 'rollback' ||
                    confirmState.kind === 'pull_merge' ||
                    confirmState.kind === 'init_nested'
                      ? 'default'
                      : 'destructive'
                  }
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void executeConfirm()}
                >
                  {confirmState.kind === 'rollback'
                    ? 'Ya, Rollback Aman'
                    : confirmState.kind === 'init_nested'
                      ? 'Ya, Pisahkan Repo'
                      : confirmState.kind === 'pull_merge'
                        ? 'Ya, Gabungkan'
                        : confirmState.kind === 'abort_merge'
                          ? 'Ya, Batalkan'
                          : 'Ya, Batalkan Perubahan'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
