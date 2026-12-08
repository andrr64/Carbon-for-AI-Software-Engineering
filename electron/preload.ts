import { contextBridge, ipcRenderer } from 'electron';
import type { RenameImagePair, VcmApi, VcmProject } from '../src/shared/types';

const api: VcmApi = {
  pickDirectory: () => ipcRenderer.invoke('vcm:pick-directory'),
  openOrInitProject: (folderPath: string) =>
    ipcRenderer.invoke('vcm:open-or-init-project', folderPath),
  syncProject: (folderPath: string, project: VcmProject) =>
    ipcRenderer.invoke('vcm:sync-project', folderPath, project),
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
  copyText: (text: string) => ipcRenderer.invoke('vcm:copy-text', text),
};

contextBridge.exposeInMainWorld('vcmApi', api);
