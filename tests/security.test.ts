import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuthorizedFolderRegistry,
  buildCspHeader,
  isAllowedNavigationUrl,
  normalizeFolderKey,
} from '../electron/security';

describe('electron security hardening', () => {
  it('authorizes and validates folder paths cleanly and handles win32 case-insensitivity', () => {
    const winRegistry = new AuthorizedFolderRegistry('win32');
    const sampleDir = path.resolve('C:/Users/Builder/Projects/MyApp');
    winRegistry.authorize(sampleDir);

    expect(winRegistry.isAuthorized(sampleDir)).toBe(true);
    expect(winRegistry.isAuthorized('c:/users/builder/projects/myapp')).toBe(true);
    expect(winRegistry.isAuthorized('C:/Users/Builder/Projects/OtherApp')).toBe(false);
    expect(() => winRegistry.assertAuthorized('C:/Windows/System32')).toThrow(
      'Unauthorized folder path access denied.',
    );

    const posixRegistry = new AuthorizedFolderRegistry('linux');
    posixRegistry.authorizeAll(['/tmp/project-a', '/tmp/project-b']);
    expect(posixRegistry.isAuthorized('/tmp/project-a')).toBe(true);
    expect(posixRegistry.isAuthorized('/tmp/project-b')).toBe(true);
    expect(posixRegistry.isAuthorized('/etc/passwd')).toBe(false);
    expect(normalizeFolderKey('/tmp/project-a/../project-a', 'linux')).toBe(
      path.resolve('/tmp/project-a'),
    );
  });

  it('builds strict production CSP and dev-server-aware CSP', () => {
    const prodCsp = buildCspHeader();
    expect(prodCsp).toContain("default-src 'self'");
    expect(prodCsp).toContain("script-src 'self'");
    expect(prodCsp).not.toContain('unsafe-eval');
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");

    const devCsp = buildCspHeader('http://127.0.0.1:5173');
    expect(devCsp).toContain('http://127.0.0.1:5173');
    expect(devCsp).toContain('ws://127.0.0.1:5173');
    expect(devCsp).toContain("object-src 'none'");
  });

  it('allows only local file:// or configured dev origin navigations', () => {
    expect(isAllowedNavigationUrl('file:///D:/app/dist/index.html')).toBe(true);
    expect(isAllowedNavigationUrl('https://evil.example.com/phish')).toBe(false);
    expect(isAllowedNavigationUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedNavigationUrl('not a url')).toBe(false);

    expect(
      isAllowedNavigationUrl('http://127.0.0.1:5173/index.html', 'http://127.0.0.1:5173'),
    ).toBe(true);
    expect(
      isAllowedNavigationUrl('https://127.0.0.1:5173/index.html', 'http://127.0.0.1:5173'),
    ).toBe(false);
  });
});
