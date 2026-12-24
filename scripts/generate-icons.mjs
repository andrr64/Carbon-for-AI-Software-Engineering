import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_SVG = path.join(ROOT_DIR, 'public', 'icon.svg');
const BUILD_DIR = path.join(ROOT_DIR, 'build');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const ALL_SIZES = [...ICO_SIZES, 512];

function buildIcoBuffer(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(entries.length, 4); // count

  const dirEntries = [];
  let offset = 6 + 16 * entries.length;

  for (const { size, buffer } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size === 256 ? 0 : size, 0);
    entry.writeUInt8(size === 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bit count
    entry.writeUInt32LE(buffer.length, 8); // bytes in res
    entry.writeUInt32LE(offset, 12); // image offset
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.buffer)]);
}

function addSvgDimensions(svgText, size) {
  return svgText.replace(
    /<svg\b([^>]*)>/,
    (match, attrs) => {
      if (/\bwidth\s*=/.test(attrs) && /\bheight\s*=/.test(attrs)) {
        return match
          .replace(/\bwidth="[^"]*"/, `width="${size}"`)
          .replace(/\bheight="[^"]*"/, `height="${size}"`);
      }
      return `<svg${attrs} width="${size}" height="${size}">`;
    },
  );
}

async function runElectronWorker() {
  const { app, BrowserWindow } = await import('electron');

  await app.whenReady();

  const svgSource = fs.readFileSync(SOURCE_SVG, 'utf8');
  const svgBySize = Object.fromEntries(
    ALL_SIZES.map((size) => [
      size,
      `data:image/svg+xml;base64,${Buffer.from(addSvgDimensions(svgSource, size), 'utf8').toString('base64')}`,
    ]),
  );

  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
    },
  });

  try {
    await win.loadURL('about:blank');

    const rendered = await win.webContents.executeJavaScript(`
      (async () => {
        const sources = ${JSON.stringify(svgBySize)};
        const out = {};
        for (const [sizeStr, dataUrl] of Object.entries(sources)) {
          const size = Number(sizeStr);
          const img = new Image();
          img.decoding = 'sync';
          await new Promise((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Failed to load SVG at ' + size));
            img.src = dataUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          const pngDataUrl = canvas.toDataURL('image/png');
          out[size] = pngDataUrl.replace(/^data:image\\/png;base64,/, '');
        }
        return out;
      })()
    `);

    const buffersBySize = new Map();
    for (const size of ALL_SIZES) {
      buffersBySize.set(size, Buffer.from(rendered[size], 'base64'));
    }

    fs.mkdirSync(BUILD_DIR, { recursive: true });
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });

    const png512 = buffersBySize.get(512);
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), png512);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.png'), png512);

    const icoBuffer = buildIcoBuffer(
      ICO_SIZES.map((size) => ({ size, buffer: buffersBySize.get(size) })),
    );
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), icoBuffer);
    fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.ico'), icoBuffer);

    console.log('Generated icon assets:');
    console.log(`- build/icon.png (${png512.length} bytes)`);
    console.log(`- public/icon.png (${png512.length} bytes)`);
    console.log(`- build/icon.ico (${icoBuffer.length} bytes)`);
    console.log(`- public/icon.ico (${icoBuffer.length} bytes)`);
  } finally {
    win.close();
    app.quit();
  }
}

if (process.argv.includes('--electron-worker')) {
  runElectronWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  const require = createRequire(import.meta.url);
  const electronBinary = require('electron');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  const child = spawn(electronBinary, [__filename, '--electron-worker'], {
    stdio: 'inherit',
    env,
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}
