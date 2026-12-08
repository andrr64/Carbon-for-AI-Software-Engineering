import { app, BrowserWindow, clipboard, dialog, ipcMain } from 'electron';
import path from 'node:path';
import type { RenameImagePair, VcmProject } from '../src/shared/types';
import {
  deleteDesignImage,
  loadRecentProjects,
  openOrInitProject,
  readDesignImageDataUrl,
  removeRecentProject,
  renameDesignImages,
  saveDesignImage,
  syncProjectFiles,
} from './projectFs';

let mainWindow: BrowserWindow | null = null;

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
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`Failed to load ${validatedURL} (${errorCode}): ${errorDescription}`);
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('vcm:pick-directory', async () => {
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
    return result.filePaths[0];
  });

  ipcMain.handle('vcm:open-or-init-project', async (_event, folderPath: string) => {
    return openOrInitProject(folderPath, getRecentStorePath());
  });

  ipcMain.handle('vcm:sync-project', async (_event, folderPath: string, project: VcmProject) => {
    try {
      await syncProjectFiles(folderPath, project, getRecentStorePath());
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
    async (_event, folderPath: string, filename: string, pngBase64: string) => {
      try {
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
    async (_event, folderPath: string, pairs: RenameImagePair[]) => {
      try {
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
    async (_event, folderPath: string, filename: string) => {
      try {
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
    async (_event, folderPath: string, filename: string) => {
      return readDesignImageDataUrl(folderPath, filename);
    },
  );

  ipcMain.handle('vcm:list-recent-projects', async () => {
    return loadRecentProjects(getRecentStorePath());
  });

  ipcMain.handle('vcm:remove-recent-project', async (_event, folderPath: string) => {
    return removeRecentProject(getRecentStorePath(), folderPath);
  });

  ipcMain.handle('vcm:copy-text', async (_event, text: string) => {
    clipboard.writeText(text);
  });
}

app.whenReady().then(() => {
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
