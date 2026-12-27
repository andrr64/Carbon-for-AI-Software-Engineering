import { contextBridge, ipcRenderer } from 'electron';
import type {
  DatabasePingPayload,
  DevLogEntry,
  DevRunnerSnapshot,
  RenameImagePair,
  VcmApi,
  VcmProject,
} from '../src/shared/types';

const api: VcmApi = {
  pickDirectory: () => ipcRenderer.invoke('vcm:pick-directory'),
  openOrInitProject: (folderPath: string) =>
    ipcRenderer.invoke('vcm:open-or-init-project', folderPath),
  syncProject: (folderPath: string, project: VcmProject, options?: { forceOverwrite?: boolean }) =>
    ipcRenderer.invoke('vcm:sync-project', folderPath, project, options),
  saveDesignImage: (folderPath: string, filename: string, pngBase64: string) =>
    ipcRenderer.invoke('vcm:save-design-image', folderPath, filename, pngBase64),
  renameDesignImages: (folderPath: string, pairs: RenameImagePair[]) =>
    ipcRenderer.invoke('vcm:rename-design-images', folderPath, pairs),
  deleteDesignImage: (folderPath: string, filename: string) =>
    ipcRenderer.invoke('vcm:delete-design-image', folderPath, filename),
  readDesignImageDataUrl: (folderPath: string, filename: string) =>
    ipcRenderer.invoke('vcm:read-design-image-data-url', folderPath, filename),
  listRecentProjects: () => ipcRenderer.invoke('vcm:list-recent-projects'),
  removeRecentProject: (folderPath: string) =>
    ipcRenderer.invoke('vcm:remove-recent-project', folderPath),
  readProjectHistory: (folderPath: string) =>
    ipcRenderer.invoke('vcm:read-project-history', folderPath),
  pingDatabase: (folderPath: string, payload: DatabasePingPayload) =>
    ipcRenderer.invoke('vcm:ping-database', folderPath, payload),
  listPrismaMigrations: (folderPath: string) =>
    ipcRenderer.invoke('vcm:list-prisma-migrations', folderPath),
  gitStatus: (folderPath: string) => ipcRenderer.invoke('vcm:git-status', folderPath),
  gitInit: (folderPath: string, allowNested?: boolean) =>
    ipcRenderer.invoke('vcm:git-init', folderPath, allowNested),
  gitSetIdentity: (folderPath: string, name: string, email: string) =>
    ipcRenderer.invoke('vcm:git-set-identity', folderPath, name, email),
  gitSetRemote: (folderPath: string, url: string) =>
    ipcRenderer.invoke('vcm:git-set-remote', folderPath, url),
  gitFetch: (folderPath: string) => ipcRenderer.invoke('vcm:git-fetch', folderPath),
  gitPull: (folderPath: string, mode?: 'ff_only' | 'merge') =>
    ipcRenderer.invoke('vcm:git-pull', folderPath, mode),
  gitDiffFile: (folderPath: string, relPath: string) =>
    ipcRenderer.invoke('vcm:git-diff-file', folderPath, relPath),
  gitResolveConflict: (
    folderPath: string,
    relPath: string,
    resolution: 'ours' | 'theirs' | 'mark_resolved',
  ) => ipcRenderer.invoke('vcm:git-resolve-conflict', folderPath, relPath, resolution),
  gitStageCarbonDocs: (folderPath: string) =>
    ipcRenderer.invoke('vcm:git-stage-carbon-docs', folderPath),
  gitAbortMergeOrRebase: (folderPath: string) =>
    ipcRenderer.invoke('vcm:git-abort-merge', folderPath),
  gitContinueMerge: (folderPath: string, message?: string) =>
    ipcRenderer.invoke('vcm:git-continue-merge', folderPath, message),
  gitRevertFiles: (folderPath: string, paths: string[]) =>
    ipcRenderer.invoke('vcm:git-revert-files', folderPath, paths),
  gitRevertAll: (folderPath: string) => ipcRenderer.invoke('vcm:git-revert-all', folderPath),
  gitCommit: (folderPath: string, paths: string[], message: string, description?: string) =>
    ipcRenderer.invoke('vcm:git-commit', folderPath, paths, message, description),
  gitPush: (folderPath: string) => ipcRenderer.invoke('vcm:git-push', folderPath),
  gitLog: (folderPath: string, limit?: number, offset?: number) =>
    ipcRenderer.invoke('vcm:git-log', folderPath, limit, offset),
  gitRollbackToCommit: (folderPath: string, targetHash: string) =>
    ipcRenderer.invoke('vcm:git-rollback', folderPath, targetHash),
  gitListBranches: (folderPath: string) => ipcRenderer.invoke('vcm:git-list-branches', folderPath),
  gitSwitchBranch: (folderPath: string, branchName: string) =>
    ipcRenderer.invoke('vcm:git-switch-branch', folderPath, branchName),
  gitCreateBranch: (folderPath: string, branchName: string) =>
    ipcRenderer.invoke('vcm:git-create-branch', folderPath, branchName),
  gitAddToGitignore: (folderPath: string, pattern: string) =>
    ipcRenderer.invoke('vcm:git-add-gitignore', folderPath, pattern),
  gitListStashes: (folderPath: string) => ipcRenderer.invoke('vcm:git-stash-list', folderPath),
  gitStashPush: (folderPath: string, message?: string) =>
    ipcRenderer.invoke('vcm:git-stash-push', folderPath, message),
  gitStashPop: (folderPath: string) => ipcRenderer.invoke('vcm:git-stash-pop', folderPath),
  devStart: (folderPath: string) => ipcRenderer.invoke('vcm:dev-start', folderPath),
  devStop: (folderPath: string) => ipcRenderer.invoke('vcm:dev-stop', folderPath),
  devRestart: (folderPath: string) => ipcRenderer.invoke('vcm:dev-restart', folderPath),
  devGetStatus: (folderPath: string) => ipcRenderer.invoke('vcm:dev-status', folderPath),
  devClearLogs: (folderPath: string) => ipcRenderer.invoke('vcm:dev-clear-logs', folderPath),
  devListRunning: () => ipcRenderer.invoke('vcm:dev-list-running'),
  devKillProcess: (pid: number) => ipcRenderer.invoke('vcm:dev-kill-process', pid),
  devKillAll: () => ipcRenderer.invoke('vcm:dev-kill-all'),
  openLocalUrl: (url: string) => ipcRenderer.invoke('vcm:open-local-url', url),
  onDevLog: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { folderPath: string; entries: DevLogEntry[] },
    ) => {
      listener(payload);
    };
    ipcRenderer.on('vcm:dev-log', handler);
    return () => {
      ipcRenderer.removeListener('vcm:dev-log', handler);
    };
  },
  onDevStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: DevRunnerSnapshot) => {
      listener(snapshot);
    };
    ipcRenderer.on('vcm:dev-status', handler);
    return () => {
      ipcRenderer.removeListener('vcm:dev-status', handler);
    };
  },
  getAppInfo: () => ipcRenderer.invoke('vcm:get-app-info'),
  openRepositoryUrl: () => ipcRenderer.invoke('vcm:open-repo-url'),
  onOpenAbout: (listener) => {
    const handler = () => {
      listener();
    };
    ipcRenderer.on('vcm:open-about', handler);
    return () => {
      ipcRenderer.removeListener('vcm:open-about', handler);
    };
  },
  copyText: (text: string) => ipcRenderer.invoke('vcm:copy-text', text),
};

contextBridge.exposeInMainWorld('vcmApi', api);
