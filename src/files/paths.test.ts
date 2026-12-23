import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  replaceExtension,
  sanitizeBaseName,
  sanitizeZipPath,
  uniqueName,
  uniqueZipPaths,
} from './paths';

describe('formatBytes', () => {
  it('formats bytes with binary units and compact decimals', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-5)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1.2 * 1024 * 1024)).toBe('1.2 MB');
    expect(formatBytes(100 * 1024 * 1024)).toBe('100 MB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1 GB');
  });
});

describe('sanitizeBaseName', () => {
  it('strips directories and traversal, returning only the basename', () => {
    expect(sanitizeBaseName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeBaseName('C:\\tmp\\evil.txt')).toBe('evil.txt');
    expect(sanitizeBaseName('/tmp/avatar.png')).toBe('avatar.png');
  });

  it('removes control and illegal characters and trims edges', () => {
    expect(sanitizeBaseName('bad\u0000name.txt')).toBe('badname.txt');
    expect(sanitizeBaseName('  spaced name.txt  ')).toBe('spaced name.txt');
    expect(sanitizeBaseName('file<>:"|?*.png')).toBe('file.png');
    expect(sanitizeBaseName('trailing...')).toBe('trailing');
  });

  it('falls back for empty, dot and traversal basenames', () => {
    expect(sanitizeBaseName('')).toBe('file');
    expect(sanitizeBaseName('..')).toBe('file');
    expect(sanitizeBaseName('.')).toBe('file');
    expect(sanitizeBaseName('///')).toBe('file');
    expect(sanitizeBaseName('???', 'asset')).toBe('asset');
  });

  it('preserves unicode and dotfiles', () => {
    expect(sanitizeBaseName('résumé.pdf')).toBe('résumé.pdf');
    expect(sanitizeBaseName('.env')).toBe('.env');
  });

  it('caps very long names while keeping the extension', () => {
    const result = sanitizeBaseName(`${'a'.repeat(300)}.png`);
    expect(result.length).toBeLessThanOrEqual(120);
    expect(result.endsWith('.png')).toBe(true);
  });
});

describe('replaceExtension', () => {
  it('replaces the last extension and preserves earlier dots', () => {
    expect(replaceExtension('photo.jpeg', '.png')).toBe('photo.png');
    expect(replaceExtension('archive.tar.gz', '.zip')).toBe('archive.tar.zip');
    expect(replaceExtension('README', '.png')).toBe('README.png');
    expect(replaceExtension('.env', '.txt')).toBe('.env.txt');
  });

  it('accepts an extension without a leading dot and sanitises the name', () => {
    expect(replaceExtension('../../dir/file.png', 'webp')).toBe('file.webp');
  });
});

describe('uniqueName', () => {
  it('de-duplicates case-insensitively with numeric suffixes before the extension', () => {
    const used = new Set<string>();
    expect(uniqueName('file.png', used)).toBe('file.png');
    expect(uniqueName('file.png', used)).toBe('file-2.png');
    expect(uniqueName('file.png', used)).toBe('file-3.png');
    expect(uniqueName('FILE.png', used)).toBe('FILE-4.png');
    expect(uniqueName('passwd', used)).toBe('passwd');
    expect(uniqueName('passwd', used)).toBe('passwd-2');
  });

  it('sanitises the candidate before adding it', () => {
    const used = new Set<string>();
    expect(uniqueName('../a.txt', used)).toBe('a.txt');
    expect(uniqueName('../a.txt', used)).toBe('a-2.txt');
  });
});

describe('sanitizeZipPath', () => {
  it('normalises separators, strips drives and leading slashes', () => {
    expect(sanitizeZipPath('C:\\tmp\\a.txt')).toBe('tmp/a.txt');
    expect(sanitizeZipPath('/var/log/app.log')).toBe('var/log/app.log');
    expect(sanitizeZipPath('src\\components\\app.tsx')).toBe('src/components/app.tsx');
  });

  it('removes traversal and dot segments while preserving nested paths', () => {
    expect(sanitizeZipPath('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeZipPath('src/./a/../b.ts')).toBe('src/a/b.ts');
    expect(sanitizeZipPath('')).toBe('file');
    expect(sanitizeZipPath('..')).toBe('file');
    expect(sanitizeZipPath('dir/')).toBe('dir');
  });

  it('strips control and illegal characters per segment', () => {
    expect(sanitizeZipPath('src/bad\u0000name.txt')).toBe('src/badname.txt');
    expect(sanitizeZipPath('src/a<b>c.txt')).toBe('src/abc.txt');
  });
});

describe('uniqueZipPaths', () => {
  it('sanitises and de-duplicates full paths in order', () => {
    expect(uniqueZipPaths(['a.txt', 'a.txt', 'dir/a.txt', 'dir/a.txt'])).toEqual([
      'a.txt',
      'a-2.txt',
      'dir/a.txt',
      'dir/a-2.txt',
    ]);
  });

  it('de-duplicates paths that collapse to the same sanitised value', () => {
    expect(uniqueZipPaths(['../../etc/passwd', '/etc/passwd'])).toEqual([
      'etc/passwd',
      'etc/passwd-2',
    ]);
  });

  it('uses a visible fallback for an empty path', () => {
    expect(uniqueZipPaths([''])).toEqual(['file']);
  });
});
