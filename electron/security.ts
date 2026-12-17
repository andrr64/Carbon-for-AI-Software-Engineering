import path from 'node:path';

export function normalizeFolderKey(
  folderPath: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const resolved = path.resolve(folderPath);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export class AuthorizedFolderRegistry {
  private readonly allowed = new Set<string>();
  private readonly platform: NodeJS.Platform;

  constructor(platform: NodeJS.Platform = process.platform) {
    this.platform = platform;
  }

  authorize(folderPath: string): void {
    if (!folderPath || typeof folderPath !== 'string') return;
    this.allowed.add(normalizeFolderKey(folderPath, this.platform));
  }

  authorizeAll(folderPaths: string[]): void {
    for (const folderPath of folderPaths) {
      this.authorize(folderPath);
    }
  }

  revoke(folderPath: string): void {
    if (!folderPath || typeof folderPath !== 'string') return;
    this.allowed.delete(normalizeFolderKey(folderPath, this.platform));
  }

  isAuthorized(folderPath: string): boolean {
    if (!folderPath || typeof folderPath !== 'string') return false;
    return this.allowed.has(normalizeFolderKey(folderPath, this.platform));
  }

  assertAuthorized(folderPath: string): void {
    if (!this.isAuthorized(folderPath)) {
      throw new Error('Unauthorized folder path access denied.');
    }
  }
}

export function buildCspHeader(devServerUrl?: string): string {
  if (!devServerUrl) {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
  }

  const parsed = new URL(devServerUrl);
  const httpOrigin = parsed.origin;
  const wsOrigin = `${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}`;

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${httpOrigin}`,
    `style-src 'self' 'unsafe-inline' ${httpOrigin}`,
    `img-src 'self' data: blob: ${httpOrigin}`,
    `font-src 'self' data: ${httpOrigin}`,
    `connect-src 'self' ${httpOrigin} ${wsOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
}

function normalizeFilePathname(pathname: string, platform: NodeJS.Platform = process.platform): string {
  const decoded = decodeURIComponent(pathname);
  return platform === 'win32' ? decoded.toLowerCase() : decoded;
}

export function isAllowedNavigationUrl(
  targetUrl: string,
  devServerUrl?: string,
  allowedFileUrl?: string,
): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol === 'file:') {
      const decodedRaw = decodeURIComponent(targetUrl);
      const decodedPath = decodeURIComponent(parsed.pathname);
      if (
        decodedRaw.includes('\0') ||
        decodedPath.includes('\0') ||
        /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(decodedRaw) ||
        decodedPath.split(/[\\/]/).some((segment) => segment === '..')
      ) {
        return false;
      }
      if (allowedFileUrl) {
        const allowedParsed = new URL(allowedFileUrl);
        if (allowedParsed.protocol !== 'file:') return false;
        return (
          parsed.origin === allowedParsed.origin &&
          normalizeFilePathname(parsed.pathname) === normalizeFilePathname(allowedParsed.pathname)
        );
      }
      return true;
    }
    if (devServerUrl) {
      const devOrigin = new URL(devServerUrl).origin;
      return parsed.origin === devOrigin;
    }
    return false;
  } catch {
    return false;
  }
}

export function isValidIpcSender(
  senderUrl: string | undefined,
  devServerUrl?: string,
  allowedFileUrl?: string,
): boolean {
  if (!senderUrl || typeof senderUrl !== 'string') return false;
  return isAllowedNavigationUrl(senderUrl, devServerUrl, allowedFileUrl);
}
