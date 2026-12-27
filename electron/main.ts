import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BrowserWindow,
  Menu,
  app,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  session,
  shell,
} from 'electron';
import { isAllowedLocalDevUrl } from '../src/shared/devRunnerUtils';
import type { DatabasePingPayload, RenameImagePair, VcmProject } from '../src/shared/types';
import { DevRunnerManager } from './devRunner';
import {
  abortMergeOrRebase,
  addToGitignore,
  commitGitChanges,
  continueMergeCommit,
  createGitBranch,
  fetchGitRepo,
  getGitDiffFile,
  getGitLog,
  getGitStatus,
  initGitRepo,
  listGitBranches,
  listGitStashes,
  pullGitRepo,
  pushGitRepo,
  resolveGitConflict,
  revertAllGitChanges,
  revertGitFiles,
  safeRollbackToCommit,
  setGitIdentity,
  setGitRemote,
  stageResolvedCarbonDocs,
  stashPopGit,
  stashPushGit,
  switchGitBranch,
} from './gitService';
import {
  ExternalProjectChangeError,
  deleteDesignImage,
  listPrismaMigrationFolders,
  loadRecentProjects,
  openOrInitProject,
  pingDatabaseConnection,
  readDesignImageDataUrl,
  readProjectHistory,
  removeRecentProject,
  renameDesignImages,
  sanitizeLoadedProject,
  saveDesignImage,
  syncProjectFiles,
} from './projectFs';
import {
  AuthorizedFolderRegistry,
  buildCspHeader,
  isAllowedNavigationUrl,
  isValidIpcSender,
} from './security';

let mainWindow: BrowserWindow | null = null;
const activeSyncPromises = new Set<Promise<unknown>>();
let allowWindowClose = false;
let quitCleanupDone = false;
const authorizedFolders = new AuthorizedFolderRegistry();
const devRunner = new DevRunnerManager({
  onLog: (folderPath, entries) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('vcm:dev-log', { folderPath, entries });
    }
  },
  onStatus: (snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('vcm:dev-status', snapshot);
    }
  },
  getRegistryPath: () => path.join(app.getPath('userData'), 'dev-processes.json'),
});
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const APP_INDEX_HTML_PATH = path.join(__dirname, '../dist/index.html');
const APP_INDEX_HTML_URL = pathToFileURL(APP_INDEX_HTML_PATH).href;
const MAX_CLIPBOARD_TEXT_CHARS = 500_000;
const CARBON_REPO_URL = 'https://github.com/andrr64/Carbon-for-AI-Software-Engineering';

function sendOpenAbout(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('vcm:open-about');
  }
}

function setupApplicationMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { label: 'About Carbon', click: sendOpenAbout },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: 'About Carbon', click: sendOpenAbout },
        {
          label: 'GitHub Repository',
          click: () => {
            void shell.openExternal(CARBON_REPO_URL);
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function assertIpcSender(event: Electron.IpcMainInvokeEvent): void {
  if (!isValidIpcSender(event.senderFrame?.url, DEV_SERVER_URL, APP_INDEX_HTML_URL)) {
    throw new Error('Unauthorized IPC sender frame.');
  }
}

function getRecentStorePath(): string {
  return path.join(app.getPath('userData'), 'recent-projects.json');
}

function getAppIconPath(): string | undefined {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(__dirname, '../dist/icon.ico'),
          path.join(__dirname, '../public/icon.ico'),
          path.join(__dirname, '../build/icon.ico'),
          path.join(__dirname, '../dist/icon.png'),
          path.join(__dirname, '../public/icon.png'),
        ]
      : [
          path.join(__dirname, '../dist/icon.png'),
          path.join(__dirname, '../public/icon.png'),
          path.join(__dirname, '../build/icon.png'),
        ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}

function createWindow(): void {
  allowWindowClose = false;
  const iconPath = getAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#f8f8f7',
    title: 'Carbon',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigationUrl(url, DEV_SERVER_URL, APP_INDEX_HTML_URL)) {
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.on('close', (event) => {
    if (allowWindowClose) return;
    const needsSyncDrain = activeSyncPromises.size > 0;
    const needsDevStop = devRunner.getSnapshot().pid !== null;
    if (!needsSyncDrain && !needsDevStop) return;
    event.preventDefault();
    void Promise.allSettled([
      ...Array.from(activeSyncPromises),
      devRunner.stopAll(),
    ]).finally(() => {
      allowWindowClose = true;
      mainWindow?.close();
    });
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`Failed to load ${validatedURL} (${errorCode}): ${errorDescription}`);
  });

  if (DEV_SERVER_URL) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(APP_INDEX_HTML_PATH);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('vcm:pick-directory', async (event) => {
    assertIpcSender(event);
    const targetWindow = mainWindow ?? BrowserWindow.getFocusedWindow();
    const result = targetWindow
      ? await dialog.showOpenDialog(targetWindow, {
          properties: ['openDirectory', 'createDirectory'],
        })
      : await dialog.showOpenDialog({
          properties: ['openDirectory', 'createDirectory'],
        });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const pickedPath = result.filePaths[0];
    authorizedFolders.authorize(pickedPath);
    return pickedPath;
  });

  ipcMain.handle('vcm:open-or-init-project', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return {
        ok: false,
        code: 'IO_ERROR',
        message: 'Akses folder ditolak: pilih folder melalui dialog atau daftar proyek terbaru.',
      };
    }
    return openOrInitProject(folderPath, getRecentStorePath());
  });

  ipcMain.handle(
    'vcm:sync-project',
    async (
      event,
      folderPath: string,
      project: VcmProject,
      options?: { forceOverwrite?: boolean },
    ) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        const sanitized = sanitizeLoadedProject(project);
        if (!sanitized) {
          throw new Error('Invalid project payload.');
        }
        const syncPromise = syncProjectFiles(folderPath, sanitized, getRecentStorePath(), {
          forceOverwrite: Boolean(options?.forceOverwrite),
        });
        activeSyncPromises.add(syncPromise);
        try {
          await syncPromise;
        } finally {
          activeSyncPromises.delete(syncPromise);
        }
        return { ok: true };
      } catch (err) {
        if (err instanceof ExternalProjectChangeError) {
          return {
            ok: false,
            code: 'EXTERNAL_CHANGE' as const,
            error: err.message,
          };
        }
        return {
          ok: false,
          code: 'IO_ERROR' as const,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  ipcMain.handle(
    'vcm:save-design-image',
    async (event, folderPath: string, filename: string, pngBase64: string) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        await saveDesignImage(folderPath, filename, pngBase64);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  ipcMain.handle(
    'vcm:rename-design-images',
    async (event, folderPath: string, pairs: RenameImagePair[]) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        if (!Array.isArray(pairs)) {
          throw new Error('Invalid rename image pairs payload.');
        }
        await renameDesignImages(folderPath, pairs);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  ipcMain.handle(
    'vcm:delete-design-image',
    async (event, folderPath: string, filename: string) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        await deleteDesignImage(folderPath, filename);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  ipcMain.handle(
    'vcm:read-design-image-data-url',
    async (event, folderPath: string, filename: string) => {
      assertIpcSender(event);
      if (!authorizedFolders.isAuthorized(folderPath)) {
        return null;
      }
      return readDesignImageDataUrl(folderPath, filename);
    },
  );

  ipcMain.handle('vcm:list-recent-projects', async (event) => {
    assertIpcSender(event);
    return loadRecentProjects(getRecentStorePath());
  });

  ipcMain.handle('vcm:remove-recent-project', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (typeof folderPath !== 'string') {
      return loadRecentProjects(getRecentStorePath());
    }
    const updated = await removeRecentProject(getRecentStorePath(), folderPath);
    authorizedFolders.revoke(folderPath);
    return updated;
  });

  ipcMain.handle('vcm:read-project-history', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return [];
    }
    return readProjectHistory(folderPath);
  });

  ipcMain.handle(
    'vcm:ping-database',
    async (event, folderPath: string, payload: DatabasePingPayload) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await pingDatabaseConnection(folderPath, payload);
      } catch (err) {
        return {
          ok: false,
          latencyMs: 0,
          message: err instanceof Error ? err.message : 'Gagal mengecek koneksi database.',
        };
      }
    },
  );

  ipcMain.handle('vcm:list-prisma-migrations', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return [];
    }
    return listPrismaMigrationFolders(folderPath);
  });

  ipcMain.handle('vcm:git-status', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return {
        installed: false,
        isRepo: false,
        isNestedInParentRepo: false,
        branch: '',
        isDetached: false,
        hasUnbornHead: false,
        hasConflicts: false,
        inMerge: false,
        inRebase: false,
        stashCount: 0,
        branches: [],
        ahead: 0,
        behind: 0,
        changes: [],
        error: 'Akses folder ditolak.',
      };
    }
    return getGitStatus(folderPath);
  });

  ipcMain.handle('vcm:git-init', async (event, folderPath: string, allowNested?: boolean) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await initGitRepo(folderPath, Boolean(allowNested));
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal memulai repositori Git.',
      };
    }
  });

  ipcMain.handle('vcm:git-fetch', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await fetchGitRepo(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal melakukan fetch dari remote.',
      };
    }
  });

  ipcMain.handle(
    'vcm:git-pull',
    async (event, folderPath: string, mode?: 'ff_only' | 'merge') => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await pullGitRepo(folderPath, mode === 'merge' ? 'merge' : 'ff_only');
      } catch (err) {
        return {
          ok: false,
          code: 'ERROR',
          message: err instanceof Error ? err.message : 'Gagal mengambil update dari remote.',
        };
      }
    },
  );

  ipcMain.handle(
    'vcm:git-resolve-conflict',
    async (
      event,
      folderPath: string,
      relPath: string,
      resolution: 'ours' | 'theirs' | 'mark_resolved',
    ) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        const safeResolution =
          resolution === 'ours' || resolution === 'theirs' ? resolution : 'mark_resolved';
        return await resolveGitConflict(folderPath, relPath, safeResolution);
      } catch (err) {
        return {
          ok: false,
          code: 'ERROR',
          message: err instanceof Error ? err.message : 'Gagal menyelesaikan konflik.',
        };
      }
    },
  );

  ipcMain.handle('vcm:git-stage-carbon-docs', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await stageResolvedCarbonDocs(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal menyinkronkan dokumen Carbon.',
      };
    }
  });

  ipcMain.handle('vcm:git-abort-merge', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await abortMergeOrRebase(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal membatalkan merge/rebase.',
      };
    }
  });

  ipcMain.handle(
    'vcm:git-continue-merge',
    async (event, folderPath: string, message?: string) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await continueMergeCommit(folderPath, message);
      } catch (err) {
        return {
          ok: false,
          code: 'ERROR',
          message: err instanceof Error ? err.message : 'Gagal menyelesaikan merge.',
        };
      }
    },
  );

  ipcMain.handle('vcm:git-list-branches', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) return [];
    return listGitBranches(folderPath);
  });

  ipcMain.handle('vcm:git-switch-branch', async (event, folderPath: string, branchName: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await switchGitBranch(folderPath, branchName);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal berpindah branch.',
      };
    }
  });

  ipcMain.handle('vcm:git-create-branch', async (event, folderPath: string, branchName: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await createGitBranch(folderPath, branchName);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal membuat branch baru.',
      };
    }
  });

  ipcMain.handle('vcm:git-add-gitignore', async (event, folderPath: string, pattern: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await addToGitignore(folderPath, pattern);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal memperbarui .gitignore.',
      };
    }
  });

  ipcMain.handle('vcm:git-stash-list', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) return [];
    return listGitStashes(folderPath);
  });

  ipcMain.handle('vcm:git-stash-push', async (event, folderPath: string, message?: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await stashPushGit(folderPath, message);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal menyimpan sementara (stash).',
      };
    }
  });

  ipcMain.handle('vcm:git-stash-pop', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await stashPopGit(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal memulihkan simpanan sementara.',
      };
    }
  });

  ipcMain.handle(
    'vcm:git-set-identity',
    async (event, folderPath: string, name: string, email: string) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await setGitIdentity(folderPath, name, email);
      } catch (err) {
        return {
          ok: false,
          code: 'ERROR',
          message: err instanceof Error ? err.message : 'Gagal menyimpan identitas Git.',
        };
      }
    },
  );

  ipcMain.handle('vcm:git-set-remote', async (event, folderPath: string, url: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await setGitRemote(folderPath, url);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal menyimpan remote Git.',
      };
    }
  });

  ipcMain.handle('vcm:git-diff-file', async (event, folderPath: string, relPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await getGitDiffFile(folderPath, relPath);
    } catch (err) {
      return {
        ok: false,
        path: relPath,
        content: '',
        truncated: false,
        isBinary: false,
        error: err instanceof Error ? err.message : 'Gagal membaca diff file.',
      };
    }
  });

  ipcMain.handle('vcm:git-revert-files', async (event, folderPath: string, paths: string[]) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await revertGitFiles(folderPath, paths);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal membatalkan perubahan.',
      };
    }
  });

  ipcMain.handle('vcm:git-revert-all', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await revertAllGitChanges(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal membatalkan semua perubahan.',
      };
    }
  });

  ipcMain.handle(
    'vcm:git-commit',
    async (event, folderPath: string, paths: string[], message: string, description?: string) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await commitGitChanges(folderPath, paths, message, description);
      } catch (err) {
        return {
          ok: false,
          code: 'ERROR',
          message: err instanceof Error ? err.message : 'Gagal membuat commit.',
        };
      }
    },
  );

  ipcMain.handle('vcm:git-push', async (event, folderPath: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await pushGitRepo(folderPath);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal mengirim commit ke remote.',
      };
    }
  });

  ipcMain.handle(
    'vcm:git-log',
    async (event, folderPath: string, limit?: number, offset?: number) => {
      try {
        assertIpcSender(event);
        authorizedFolders.assertAuthorized(folderPath);
        return await getGitLog(folderPath, limit, offset);
      } catch (err) {
        return {
          ok: false,
          commits: [],
          hasMore: false,
          error: err instanceof Error ? err.message : 'Gagal membaca riwayat commit.',
        };
      }
    },
  );

  ipcMain.handle('vcm:git-rollback', async (event, folderPath: string, targetHash: string) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      return await safeRollbackToCommit(folderPath, targetHash);
    } catch (err) {
      return {
        ok: false,
        code: 'ERROR',
        message: err instanceof Error ? err.message : 'Gagal melakukan rollback commit.',
      };
    }
  });

  ipcMain.handle('vcm:dev-start', async (event, folderPath: string) => {
    assertIpcSender(event);
    authorizedFolders.assertAuthorized(folderPath);
    return devRunner.start(folderPath);
  });

  ipcMain.handle('vcm:dev-stop', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return { ok: true, snapshot: devRunner.getSnapshot(folderPath) };
    }
    return devRunner.stop(folderPath);
  });

  ipcMain.handle('vcm:dev-restart', async (event, folderPath: string) => {
    assertIpcSender(event);
    authorizedFolders.assertAuthorized(folderPath);
    return devRunner.restart(folderPath);
  });

  ipcMain.handle('vcm:dev-status', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return devRunner.getSnapshot();
    }
    return devRunner.getSnapshot(folderPath);
  });

  ipcMain.handle('vcm:dev-clear-logs', async (event, folderPath: string) => {
    assertIpcSender(event);
    if (!authorizedFolders.isAuthorized(folderPath)) {
      return devRunner.getSnapshot();
    }
    return devRunner.clearLogs(folderPath);
  });

  ipcMain.handle('vcm:dev-list-running', async (event) => {
    assertIpcSender(event);
    return devRunner.listTrackedProcesses();
  });

  ipcMain.handle('vcm:dev-kill-process', async (event, pid: number) => {
    assertIpcSender(event);
    if (typeof pid !== 'number' || !Number.isInteger(pid)) {
      return { ok: false, processes: devRunner.listTrackedProcesses() };
    }
    return devRunner.killTrackedProcess(pid);
  });

  ipcMain.handle('vcm:dev-kill-all', async (event) => {
    assertIpcSender(event);
    return devRunner.killAllTrackedProcesses();
  });

  ipcMain.handle('vcm:open-local-url', async (event, url: string) => {
    assertIpcSender(event);
    if (!isAllowedLocalDevUrl(url)) {
      return { ok: false, error: 'Hanya URL localhost yang diizinkan.' };
    }
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('vcm:get-app-info', async (event) => {
    assertIpcSender(event);
    return {
      name: 'Carbon',
      version: app.getVersion(),
      description: 'Visual 3-layer software architecture & AI context studio',
      author: 'Derza Andreas',
      license: 'Apache-2.0',
      repositoryUrl: CARBON_REPO_URL,
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      chromeVersion: process.versions.chrome,
      platform: process.platform,
    };
  });

  ipcMain.handle('vcm:open-repo-url', async (event) => {
    assertIpcSender(event);
    await shell.openExternal(CARBON_REPO_URL);
    return { ok: true };
  });

  ipcMain.handle('vcm:copy-text', async (event, text: string) => {
    assertIpcSender(event);
    if (typeof text === 'string') {
      clipboard.writeText(text.slice(0, MAX_CLIPBOARD_TEXT_CHARS));
    }
  });
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.carbon.studio');
  }
  if (process.platform === 'darwin') {
    const iconPath = getAppIconPath();
    if (iconPath) {
      app.dock?.setIcon(nativeImage.createFromPath(iconPath));
    }
  }

  const recents = await loadRecentProjects(getRecentStorePath());
  authorizedFolders.authorizeAll(recents.map((r) => r.folderPath));

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);

  const cspHeader = buildCspHeader(DEV_SERVER_URL);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspHeader],
      },
    });
  });

  setupApplicationMenu();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', (event) => {
  if (quitCleanupDone || devRunner.getSnapshot().pid === null) return;
  event.preventDefault();
  quitCleanupDone = true;
  void devRunner.stopAll().finally(() => {
    app.quit();
  });
});

app.on('will-quit', () => {
  devRunner.stopAllSync();
});

process.on('exit', () => {
  devRunner.stopAllSync();
});

process.on('SIGINT', () => {
  devRunner.stopAllSync();
  process.exit(130);
});

process.on('SIGTERM', () => {
  devRunner.stopAllSync();
  process.exit(0);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
