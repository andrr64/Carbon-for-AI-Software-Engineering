import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, app, clipboard, dialog, ipcMain, session } from 'electron';
import type { DatabasePingPayload, RenameImagePair, VcmProject } from '../src/shared/types';
import {
  deleteDesignImage,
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
const authorizedFolders = new AuthorizedFolderRegistry();
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const APP_INDEX_HTML_PATH = path.join(__dirname, '../dist/index.html');
const APP_INDEX_HTML_URL = pathToFileURL(APP_INDEX_HTML_PATH).href;
const MAX_CLIPBOARD_TEXT_CHARS = 500_000;

function assertIpcSender(event: Electron.IpcMainInvokeEvent): void {
  if (!isValidIpcSender(event.senderFrame?.url, DEV_SERVER_URL, APP_INDEX_HTML_URL)) {
    throw new Error('Unauthorized IPC sender frame.');
  }
}

function getRecentStorePath(): string {
  return path.join(app.getPath('userData'), 'recent-projects.json');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#f8f8f7',
    title: 'Carbon',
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

  ipcMain.handle('vcm:sync-project', async (event, folderPath: string, project: VcmProject) => {
    try {
      assertIpcSender(event);
      authorizedFolders.assertAuthorized(folderPath);
      const sanitized = sanitizeLoadedProject(project);
      if (!sanitized) {
        throw new Error('Invalid project payload.');
      }
      await syncProjectFiles(folderPath, sanitized, getRecentStorePath());
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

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

  ipcMain.handle('vcm:copy-text', async (event, text: string) => {
    assertIpcSender(event);
    if (typeof text === 'string') {
      clipboard.writeText(text.slice(0, MAX_CLIPBOARD_TEXT_CHARS));
    }
  });
}

app.whenReady().then(async () => {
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

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
