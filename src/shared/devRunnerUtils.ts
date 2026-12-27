import type { DevLogEntry, DevLogStream, DevRunnerSnapshot } from './types';

export const MAX_DEV_LOG_LINES = 1000;
export const MAX_DEV_LOG_LINE_CHARS = 2000;

const ANSI_OSC_REGEX = /\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)/g;
const ANSI_CSI_REGEX = /\u001B\[[0-?]*[ -/]*[@-~]/g;
const ANSI_SINGLE_REGEX = /\u001B[@-Z\\-_]/g;
const LOCALHOST_URL_REGEX =
  /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d{1,5})?(?:\/[^\s'"`<>)]*)?/i;

export function stripAnsiCodes(input: string): string {
  return input
    .replace(ANSI_OSC_REGEX, '')
    .replace(ANSI_CSI_REGEX, '')
    .replace(ANSI_SINGLE_REGEX, '')
    .replace(/\r/g, '');
}

export function isAllowedLocalDevUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') return false;
    if (parsed.port) {
      const port = Number(parsed.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function extractLocalhostUrl(line: string): string | null {
  const clean = stripAnsiCodes(line);
  const match = clean.match(LOCALHOST_URL_REGEX);
  if (!match) return null;
  const candidate = match[0]
    .replace(/[.,;:'"!?)]+$/g, '')
    .replace(/^(https?:\/\/)(?:0\.0\.0\.0|\[::1?\])/i, '$1localhost');
  return isAllowedLocalDevUrl(candidate) ? candidate : null;
}

export function createEmptyDevRunnerSnapshot(
  folderPath: string | null = null,
): DevRunnerSnapshot {
  return {
    folderPath,
    status: 'idle',
    pid: null,
    exitCode: null,
    detectedUrl: null,
    errorMessage: null,
    logs: [],
  };
}

export function appendLogLines(
  existing: DevLogEntry[],
  rawText: string,
  stream: DevLogStream,
  nextIdRef: { current: number },
  maxLines = MAX_DEV_LOG_LINES,
  ts = new Date().toISOString(),
): {
  logs: DevLogEntry[];
  added: DevLogEntry[];
  detectedUrl: string | null;
} {
  const normalized = stripAnsiCodes(rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n'));
  const parts = normalized.split('\n');
  if (parts.length > 1 && parts[parts.length - 1] === '') {
    parts.pop();
  }

  const added: DevLogEntry[] = [];
  let detectedUrl: string | null = null;

  for (const part of parts) {
    const trimmedLine = part.slice(0, MAX_DEV_LOG_LINE_CHARS);
    const entry: DevLogEntry = {
      id: nextIdRef.current++,
      ts,
      stream,
      text: trimmedLine,
    };
    added.push(entry);
    if (!detectedUrl) {
      const maybeUrl = extractLocalhostUrl(trimmedLine);
      if (maybeUrl) detectedUrl = maybeUrl;
    }
  }

  if (added.length === 0) {
    return { logs: existing, added: [], detectedUrl: null };
  }

  const combined = [...existing, ...added];
  const safeMax = Math.max(1, maxLines);
  const logs = combined.length > safeMax ? combined.slice(combined.length - safeMax) : combined;
  return { logs, added, detectedUrl };
}

export function extractPortFromUrl(rawUrl: string | null | undefined): number | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.port) {
      const port = Number(parsed.port);
      return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
    }
    if (parsed.protocol === 'https:') return 443;
    if (parsed.protocol === 'http:') return 80;
    return null;
  } catch {
    return null;
  }
}

export function parseWindowsNetstatPidsForPort(output: string, port: number): number[] {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return [];
  const pids = new Set<number>();
  const portSuffix = `:${port}`;

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.toUpperCase().startsWith('TCP')) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 5) continue;
    const localAddr = cols[1];
    const state = cols[3].toUpperCase();
    const pidText = cols[4];
    if (state !== 'LISTENING') continue;
    if (!localAddr.endsWith(portSuffix)) continue;
    const pid = Number(pidText);
    if (Number.isInteger(pid) && pid > 0) {
      pids.add(pid);
    }
  }

  return Array.from(pids);
}

export function parsePosixLsofPids(output: string): number[] {
  const pids = new Set<number>();
  for (const rawLine of output.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!/^\d+$/.test(trimmed)) continue;
    const pid = Number(trimmed);
    if (Number.isInteger(pid) && pid > 0) {
      pids.add(pid);
    }
  }
  return Array.from(pids);
}
