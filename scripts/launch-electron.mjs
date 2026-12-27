import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronBinary = require('electron');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const watchDirs = [path.join(rootDir, 'electron'), path.join(rootDir, 'src', 'shared')];
const WATCH_EXT_RE = /\.(ts|tsx|cjs|mjs)$/i;
const REBUILD_DEBOUNCE_MS = 300;

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
env.VITE_DEV_SERVER_URL = env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';

let child = null;
let restarting = false;
let shuttingDown = false;
let building = false;
let rebuildQueued = false;
let debounceTimer = null;
const watchers = [];

function closeWatchers() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  while (watchers.length > 0) {
    const watcher = watchers.pop();
    try {
      watcher.close();
    } catch {
      // ignore watcher close errors
    }
  }
}

function stopChild() {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      child = null;
      resolve();
      return;
    }
    const target = child;
    const onExit = () => {
      if (child === target) child = null;
      resolve();
    };
    target.once('exit', onExit);
    target.kill();
  });
}

function startElectron() {
  if (shuttingDown) return;
  const proc = spawn(electronBinary, ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    env,
  });
  child = proc;

  proc.on('exit', (code, signal) => {
    if (child === proc) {
      child = null;
    }
    if (restarting || shuttingDown) {
      return;
    }
    closeWatchers();
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

function runBuildElectron() {
  return new Promise((resolve) => {
    const buildProc = spawn('npm', ['run', 'build:electron'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    buildProc.on('error', () => resolve(1));
    buildProc.on('exit', (code) => resolve(code ?? 1));
  });
}

async function rebuildAndRestart() {
  if (shuttingDown) return;
  if (building) {
    rebuildQueued = true;
    return;
  }
  building = true;
  try {
    console.log('[carbon-dev] Main process code changed, rebuilding & restarting Electron...');
    const code = await runBuildElectron();
    if (shuttingDown) return;
    if (code !== 0) {
      console.error(
        `[carbon-dev] build:electron failed (exit ${code}); keeping current Electron window.`,
      );
      return;
    }
    restarting = true;
    await stopChild();
    restarting = false;
    startElectron();
  } finally {
    building = false;
    if (rebuildQueued && !shuttingDown) {
      rebuildQueued = false;
      void rebuildAndRestart();
    }
  }
}

function scheduleRebuild() {
  if (shuttingDown) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void rebuildAndRestart();
  }, REBUILD_DEBOUNCE_MS);
}

for (const dir of watchDirs) {
  try {
    const watcher = fs.watch(dir, { recursive: true }, (_eventType, filename) => {
      if (!filename) return;
      if (!WATCH_EXT_RE.test(filename.toString())) return;
      scheduleRebuild();
    });
    watcher.on('error', (err) => {
      console.warn(`[carbon-dev] Watcher error in ${dir}:`, err);
    });
    watchers.push(watcher);
  } catch (err) {
    console.warn(`[carbon-dev] Could not watch ${dir}:`, err);
  }
}

function handleShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  closeWatchers();
  void stopChild().then(() => {
    process.exit(signal === 'SIGINT' ? 130 : 0);
  });
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

startElectron();
