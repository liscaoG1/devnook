import { describe, expect, it } from 'vitest';
import {
  MAX_HEX_PREVIEW_BYTES,
  TEXT_SAMPLE_BYTES,
  classifyJsonText,
  guessFromExtension,
  hexPreview,
  inspectFile,
  sniffMagic,
  sniffText,
  type FormatGuess,
} from './inspect';

const encoder = new TextEncoder();

function text(value: string): Uint8Array {
  return encoder.encode(value);
}

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function ascii(value: string): Uint8Array {
  return encoder.encode(value);
}

function pngBytes(width = 640, height = 480, extra = 8): Uint8Array {
  const output = new Uint8Array(24 + extra);
  output.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  output.set(ascii('IHDR'), 12);
  const view = new DataView(output.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return output;
}

describe('guessFromExtension', () => {
  const cases: Array<[string, string, string]> = [
    ['photo.png', 'PNG image', 'image/png'],
    ['photo.JPG', 'JPEG image', 'image/jpeg'],
    ['photo.jpeg', 'JPEG image', 'image/jpeg'],
    ['anim.gif', 'GIF image', 'image/gif'],
    ['photo.webp', 'WebP image', 'image/webp'],
    ['icon.svg', 'SVG image', 'image/svg+xml'],
    ['doc.pdf', 'PDF document', 'application/pdf'],
    ['bundle.zip', 'ZIP archive', 'application/zip'],
    ['backup.tar.gz', 'GZIP archive', 'application/gzip'],
    ['data.sqlite', 'SQLite database', 'application/vnd.sqlite3'],
    ['data.sqlite3', 'SQLite database', 'application/vnd.sqlite3'],
    ['tool.elf', 'ELF binary', 'application/x-elf'],
    ['lib.so', 'ELF shared library', 'application/x-elf'],
    ['app.exe', 'Windows PE executable', 'application/vnd.microsoft.portable-executable'],
    ['lib.dylib', 'Mach-O binary', 'application/x-mach-binary'],
    ['sound.wav', 'WAV audio', 'audio/wav'],
    ['song.mp3', 'MP3 audio', 'audio/mpeg'],
    ['clip.mp4', 'MP4 video', 'video/mp4'],
    ['font.woff', 'WOFF font', 'font/woff'],
    ['font.woff2', 'WOFF2 font', 'font/woff2'],
    ['font.ttf', 'TrueType font', 'font/ttf'],
    ['font.otf', 'OpenType font', 'font/otf'],
    ['data.json', 'JSON document', 'application/json'],
    ['capture.har', 'HAR archive', 'application/json'],
    ['app.js.map', 'Source Map', 'application/json'],
    ['notes.txt', 'Plain text', 'text/plain'],
    ['README.md', 'Markdown', 'text/markdown'],
    ['index.html', 'HTML document', 'text/html'],
    ['site.css', 'CSS stylesheet', 'text/css'],
    ['app.js', 'JavaScript', 'text/javascript'],
    ['app.ts', 'TypeScript', 'text/x-typescript'],
    ['data.xml', 'XML document', 'application/xml'],
    ['table.csv', 'CSV text', 'text/csv'],
    ['config.yaml', 'YAML', 'application/yaml'],
    ['config.toml', 'TOML', 'application/toml'],
    ['run.sh', 'Shell script', 'text/x-shellscript'],
    ['main.py', 'Python source', 'text/x-python'],
  ];

  it('recognises common developer formats case-insensitively', () => {
    for (const [name, label, mime] of cases) {
      expect(guessFromExtension(name), name).toEqual({
        label,
        mime,
        source: 'extension',
      });
    }
  });

  it('returns null for unknown, missing or empty extensions', () => {
    expect(guessFromExtension('archive.unknown')).toBeNull();
    expect(guessFromExtension('README')).toBeNull();
    expect(guessFromExtension('file.')).toBeNull();
    expect(guessFromExtension('.gitignore')).toBeNull();
    expect(guessFromExtension('')).toBeNull();
    expect(guessFromExtension('file.constructor')).toBeNull();
    expect(guessFromExtension('file.__proto__')).toBeNull();
    expect(guessFromExtension('file.toString')).toBeNull();
  });

  it('uses only the basename extension', () => {
    expect(guessFromExtension('dir.png/notes.txt')).toEqual({
      label: 'Plain text',
      mime: 'text/plain',
      source: 'extension',
    });
    expect(guessFromExtension('C:\\docs\\table.csv')).toEqual({
      label: 'CSV text',
      mime: 'text/csv',
      source: 'extension',
    });
  });
});

describe('sniffMagic', () => {
  const magicCases: Array<[string, Uint8Array, FormatGuess]> = [
    [
      'PNG',
      bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
      { label: 'PNG image', mime: 'image/png', source: 'magic' },
    ],
    [
      'JPEG',
      bytes(0xff, 0xd8, 0xff, 0xe0),
      { label: 'JPEG image', mime: 'image/jpeg', source: 'magic' },
    ],
    [
      'GIF87a',
      ascii('GIF87a123'),
      { label: 'GIF image', mime: 'image/gif', source: 'magic' },
    ],
    [
      'GIF89a',
      ascii('GIF89a123'),
      { label: 'GIF image', mime: 'image/gif', source: 'magic' },
    ],
    [
      'WebP',
      concat(ascii('RIFF'), bytes(0, 0, 0, 0), ascii('WEBP')),
      { label: 'WebP image', mime: 'image/webp', source: 'magic' },
    ],
    [
      'WAV',
      concat(ascii('RIFF'), bytes(0, 0, 0, 0), ascii('WAVE')),
      { label: 'WAV audio', mime: 'audio/wav', source: 'magic' },
    ],
    [
      'PDF',
      ascii('%PDF-1.7'),
      { label: 'PDF document', mime: 'application/pdf', source: 'magic' },
    ],
    [
      'ZIP (local file)',
      bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00),
      { label: 'ZIP archive', mime: 'application/zip', source: 'magic' },
    ],
    [
      'ZIP (empty archive)',
      bytes(0x50, 0x4b, 0x05, 0x06),
      { label: 'ZIP archive', mime: 'application/zip', source: 'magic' },
    ],
    [
      'GZIP',
      bytes(0x1f, 0x8b, 0x08, 0x00),
      { label: 'GZIP archive', mime: 'application/gzip', source: 'magic' },
    ],
    [
      'SQLite',
      concat(ascii('SQLite format 3'), bytes(0)),
      {
        label: 'SQLite database',
        mime: 'application/vnd.sqlite3',
        source: 'magic',
      },
    ],
    [
      'ELF',
      bytes(0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01),
      { label: 'ELF binary', mime: 'application/x-elf', source: 'magic' },
    ],
    [
      'PE',
      bytes(0x4d, 0x5a, 0x90, 0x00),
      {
        label: 'Windows PE executable',
        mime: 'application/vnd.microsoft.portable-executable',
        source: 'magic',
      },
    ],
    [
      'Mach-O 32 BE',
      bytes(0xfe, 0xed, 0xfa, 0xce),
      { label: 'Mach-O binary', mime: 'application/x-mach-binary', source: 'magic' },
    ],
    [
      'Mach-O 32 LE',
      bytes(0xce, 0xfa, 0xed, 0xfe),
      { label: 'Mach-O binary', mime: 'application/x-mach-binary', source: 'magic' },
    ],
    [
      'Mach-O 64 BE',
      bytes(0xfe, 0xed, 0xfa, 0xcf),
      { label: 'Mach-O binary', mime: 'application/x-mach-binary', source: 'magic' },
    ],
    [
      'Mach-O 64 LE',
      bytes(0xcf, 0xfa, 0xed, 0xfe),
      { label: 'Mach-O binary', mime: 'application/x-mach-binary', source: 'magic' },
    ],
    [
      'Mach-O universal',
      bytes(0xca, 0xfe, 0xba, 0xbe),
      { label: 'Mach-O binary', mime: 'application/x-mach-binary', source: 'magic' },
    ],
    [
      'MP3 (ID3)',
      ascii('ID3\x04'),
      { label: 'MP3 audio', mime: 'audio/mpeg', source: 'magic' },
    ],
    [
      'MP3 (frame sync)',
      bytes(0xff, 0xfb, 0x90, 0x64),
      { label: 'MP3 audio', mime: 'audio/mpeg', source: 'magic' },
    ],
    [
      'MP4',
      concat(bytes(0, 0, 0, 0x18), ascii('ftypisom')),
      { label: 'MP4 video', mime: 'video/mp4', source: 'magic' },
    ],
    [
      'WOFF',
      ascii('wOFF'),
      { label: 'WOFF font', mime: 'font/woff', source: 'magic' },
    ],
    [
      'WOFF2',
      ascii('wOF2'),
      { label: 'WOFF2 font', mime: 'font/woff2', source: 'magic' },
    ],
    [
      'TTF',
      bytes(0x00, 0x01, 0x00, 0x00),
      { label: 'TrueType font', mime: 'font/ttf', source: 'magic' },
    ],
    [
      'OTF',
      ascii('OTTO'),
      { label: 'OpenType font', mime: 'font/otf', source: 'magic' },
    ],
  ];

  it('identifies listed signatures', () => {
    for (const [name, input, expected] of magicCases) {
      expect(sniffMagic(input), name).toEqual(expected);
    }
  });

  it('does not confuse JPEG with MP3 frame sync', () => {
    expect(sniffMagic(bytes(0xff, 0xd8, 0xff, 0xe1))?.label).toBe('JPEG image');
  });

  it('returns null for truncated signatures and unknown input', () => {
    const truncated: Uint8Array[] = [
      new Uint8Array(0),
      bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a),
      concat(ascii('RIFF'), bytes(0, 0, 0, 0)),
      concat(ascii('RIFF'), bytes(0, 0, 0, 0), ascii('WEB')),
      ascii('SQLite format 3'),
      concat(bytes(0, 0, 0), ascii('ftyp')),
      ascii('%PDF'),
      ascii('GIF89'),
      bytes(0x4d),
      ascii('wOF'),
      bytes(0x00, 0x01, 0x00),
      ascii('hello world'),
      bytes(0x00, 0x01, 0x02, 0x03),
    ];
    for (const input of truncated) {
      expect(sniffMagic(input), String(input.length)).toBeNull();
    }
  });
});

describe('classifyJsonText', () => {
  it('classifies HAR archives by a log.entries array', () => {
    expect(classifyJsonText('{"log":{"version":"1.2","entries":[]}}')).toBe('HAR');
    expect(classifyJsonText('{"log":{"entries":[{"request":{}}]}}')).toBe('HAR');
    expect(classifyJsonText('{"log":{"entries":"nope"}}')).toBe('JSON');
    expect(classifyJsonText('{"log":null}')).toBe('JSON');
  });

  it('classifies Source Map v3 documents', () => {
    expect(classifyJsonText('{"version":3,"sources":[]}')).toBe('Source Map');
    expect(classifyJsonText('{"version":2,"sources":[]}')).toBe('JSON');
    expect(classifyJsonText('{"version":3,"sources":"not-array"}')).toBe('JSON');
  });

  it('classifies other valid JSON and rejects invalid text', () => {
    expect(classifyJsonText('{"a":1}')).toBe('JSON');
    expect(classifyJsonText('[1,2,3]')).toBe('JSON');
    expect(classifyJsonText('null')).toBe('JSON');
    expect(classifyJsonText('"text"')).toBe('JSON');
    expect(classifyJsonText('42')).toBe('JSON');
    expect(classifyJsonText('')).toBeNull();
    expect(classifyJsonText('{oops')).toBeNull();
    expect(classifyJsonText('not json')).toBeNull();
  });

  it('does not pollute prototypes while parsing JSON', () => {
    expect(classifyJsonText('{"__proto__":{"polluted":true}}')).toBe('JSON');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('sniffText', () => {
  it('detects plain UTF-8 text, whitespace and empty input', () => {
    expect(sniffText(text('hello world'))).toEqual({
      label: 'Plain text',
      mime: 'text/plain',
      source: 'text',
    });
    expect(sniffText(text('  \n\t '))?.label).toBe('Plain text');
    expect(sniffText(text('héllo 🌍'))?.label).toBe('Plain text');
    expect(sniffText(new Uint8Array())).toBeNull();
  });

  it('handles a UTF-8 BOM and rejects invalid UTF-8 or binary bytes', () => {
    expect(sniffText(concat(bytes(0xef, 0xbb, 0xbf), text('hello')))?.label).toBe(
      'Plain text',
    );
    expect(sniffText(bytes(0xff, 0xfe, 0xfd))).toBeNull();
    expect(sniffText(bytes(0x00, 0x01, 0x02, 0x03))).toBeNull();
    expect(sniffText(text('abc\u0000def'))).toBeNull();
    expect(sniffText(concat(text('abc'), bytes(0x01), text('def')))).toBeNull();
  });

  it('detects SVG, HTML and XML text families', () => {
    expect(
      sniffText(text('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')),
    ).toEqual({ label: 'SVG image', mime: 'image/svg+xml', source: 'text' });
    expect(sniffText(text('<!-- icon -->\n<svg width="10"></svg>'))).toEqual({
      label: 'SVG image',
      mime: 'image/svg+xml',
      source: 'text',
    });
    expect(sniffText(text('<!DOCTYPE html><html><body>hi</body></html>'))).toEqual({
      label: 'HTML document',
      mime: 'text/html',
      source: 'text',
    });
    expect(sniffText(text('<html lang="en"><body>x</body></html>'))?.label).toBe(
      'HTML document',
    );
    expect(sniffText(text('<div class="card">hello</div>'))?.label).toBe(
      'HTML document',
    );
    expect(sniffText(text('<?xml version="1.0"?><root/>'))).toEqual({
      label: 'XML document',
      mime: 'application/xml',
      source: 'text',
    });
    expect(sniffText(text('<note><to>you</to></note>'))?.label).toBe(
      'XML document',
    );
  });

  it('classifies parseable JSON, HAR and Source Map content', () => {
    expect(sniffText(text('  {"a":1}'))).toEqual({
      label: 'JSON document',
      mime: 'application/json',
      source: 'json',
    });
    expect(sniffText(text('[1,2,3]'))?.label).toBe('JSON document');
    expect(sniffText(text('{"log":{"version":"1.2","entries":[]}}'))).toEqual({
      label: 'HAR archive',
      mime: 'application/json',
      source: 'json',
    });
    expect(sniffText(text('{"version":3,"sources":[]}'))).toEqual({
      label: 'Source Map',
      mime: 'application/json',
      source: 'json',
    });
    expect(sniffText(text('{invalid json'))?.label).toBe('Plain text');
  });

  it('reports JSON-like text for a truncated JSON sample', () => {
    const prefix = '{"items":[';
    const padded =
      prefix +
      '"' +
      'x'.repeat(TEXT_SAMPLE_BYTES) +
      '"]}';
    expect(sniffText(text(padded))).toEqual({
      label: 'JSON-like text',
      mime: 'application/json',
      source: 'text',
    });
  });

  it('tolerates a multibyte character split at the sample boundary', () => {
    const head = 'a'.repeat(TEXT_SAMPLE_BYTES - 1);
    const input = text(`${head}é-tail`);
    expect(sniffText(input)?.label).toBe('Plain text');
  });

  it('detects CSV-ish text only with consistent multiple rows', () => {
    expect(sniffText(text('name,age,city\nalice,30,paris\nbob,25,rome'))).toEqual({
      label: 'CSV text',
      mime: 'text/csv',
      source: 'text',
    });
    expect(sniffText(text('one,two'))?.label).toBe('Plain text');
    expect(sniffText(text('a,b\nc,d,e'))?.label).toBe('Plain text');
    expect(sniffText(text('just some prose, with a comma.'))?.label).toBe('Plain text');
  });

  it('treats binary image bytes as non-text', () => {
    expect(sniffText(pngBytes())).toBeNull();
  });
});

describe('hexPreview', () => {
  it('formats leading bytes as lowercase space-separated pairs', () => {
    expect(hexPreview(bytes(0x00, 0x0f, 0xab, 0xff))).toBe('00 0f ab ff');
    expect(hexPreview(new Uint8Array())).toBe('');
  });

  it('limits output to 32 bytes by default and supports a custom limit', () => {
    expect(MAX_HEX_PREVIEW_BYTES).toBe(32);
    const long = new Uint8Array(40).map((_, index) => index);
    const preview = hexPreview(long);
    expect(preview.split(' ')).toHaveLength(32);
    expect(preview.endsWith('1f')).toBe(true);
    expect(hexPreview(long, 4)).toBe('00 01 02 03');
    expect(hexPreview(long, 0)).toBe('');
  });
});

describe('inspectFile', () => {
  const timestamp = Date.UTC(2026, 0, 2, 3, 4, 5);

  it('aggregates a PNG image with dimensions and timestamp normalisation', () => {
    const bytesValue = pngBytes(640, 480, 16);
    const result = inspectFile('photo.PNG', bytesValue, timestamp);
    expect(result).toMatchObject({
      name: 'photo.PNG',
      extension: 'png',
      size: bytesValue.length,
      lastModified: timestamp,
      lastModifiedIso: new Date(timestamp).toISOString(),
      extensionGuess: { label: 'PNG image', mime: 'image/png', source: 'extension' },
      magicGuess: { label: 'PNG image', mime: 'image/png', source: 'magic' },
      textGuess: null,
      detectedGuess: { label: 'PNG image', mime: 'image/png', source: 'magic' },
      dimensions: { width: 640, height: 480 },
      disagree: false,
      note: null,
      hexPreviewByteCount: 32,
      previewTruncated: true,
    });
    expect(result.hexPreview.startsWith('89 50 4e 47 0d 0a 1a 0a')).toBe(true);
    expect(result.lastModifiedDisplay).not.toBe('—');
    expect(result.lastModifiedDisplay).toBe(
      new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeStyle: 'medium',
      }).format(new Date(timestamp)),
    );
  });

  it('keeps a truncated PNG signature with unknown dimensions', () => {
    const result = inspectFile(
      'truncated.png',
      bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
      timestamp,
    );
    expect(result.magicGuess?.label).toBe('PNG image');
    expect(result.dimensions).toBeNull();
    expect(result.disagree).toBe(false);
    expect(result.hexPreviewByteCount).toBe(8);
    expect(result.previewTruncated).toBe(false);
  });

  it('extracts SVG dimensions from text and agrees with the extension', () => {
    const svg = text('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect/></svg>');
    const result = inspectFile('icon.svg', svg, timestamp);
    expect(result.extensionGuess?.label).toBe('SVG image');
    expect(result.magicGuess).toBeNull();
    expect(result.textGuess).toEqual({
      label: 'SVG image',
      mime: 'image/svg+xml',
      source: 'text',
    });
    expect(result.detectedGuess?.label).toBe('SVG image');
    expect(result.dimensions).toEqual({ width: 120, height: 80 });
    expect(result.disagree).toBe(false);
    expect(result.note).toBeNull();
  });

  it('flags an extension/magic disagreement with a readable note', () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00);
    const result = inspectFile('not-really.png', zip, timestamp);
    expect(result.extensionGuess?.label).toBe('PNG image');
    expect(result.magicGuess?.label).toBe('ZIP archive');
    expect(result.textGuess).toBeNull();
    expect(result.detectedGuess?.label).toBe('ZIP archive');
    expect(result.dimensions).toBeNull();
    expect(result.disagree).toBe(true);
    expect(result.note).toContain('PNG image');
    expect(result.note).toContain('ZIP archive');
  });

  it('classifies HAR, source map and JSON files by content', () => {
    const har = text('{"log":{"version":"1.2","entries":[]}}');
    const harResult = inspectFile('capture.har', har, timestamp);
    expect(harResult.extensionGuess).toEqual({
      label: 'HAR archive',
      mime: 'application/json',
      source: 'extension',
    });
    expect(harResult.magicGuess).toBeNull();
    expect(harResult.textGuess).toEqual({
      label: 'HAR archive',
      mime: 'application/json',
      source: 'json',
    });
    expect(harResult.disagree).toBe(false);
    expect(harResult.note).toBeNull();

    const map = text('{"version":3,"sources":["a.ts"]}');
    const mapResult = inspectFile('app.js.map', map, timestamp);
    expect(mapResult.extensionGuess?.label).toBe('Source Map');
    expect(mapResult.textGuess?.label).toBe('Source Map');
    expect(mapResult.note).toBeNull();

    const plainJson = text('{"hello":"world"}');
    const jsonResult = inspectFile('data.unknown', plainJson, timestamp);
    expect(jsonResult.extensionGuess).toBeNull();
    expect(jsonResult.textGuess?.label).toBe('JSON document');
    expect(jsonResult.detectedGuess?.label).toBe('JSON document');
    expect(jsonResult.disagree).toBe(false);
  });

  it('flags plain text masquerading as an image but not Markdown as plain text', () => {
    const fakePng = inspectFile('fake.png', text('hello'), timestamp);
    expect(fakePng.extensionGuess?.label).toBe('PNG image');
    expect(fakePng.magicGuess).toBeNull();
    expect(fakePng.textGuess?.label).toBe('Plain text');
    expect(fakePng.disagree).toBe(true);
    expect(fakePng.note).toContain('PNG image');
    expect(fakePng.note).toContain('Plain text');

    const markdown = inspectFile('notes.md', text('# Title\n\nHello'), timestamp);
    expect(markdown.extensionGuess?.label).toBe('Markdown');
    expect(markdown.textGuess?.label).toBe('Plain text');
    expect(markdown.disagree).toBe(false);
    expect(markdown.note).toBeNull();
  });

  it('flags HTML hidden behind a .txt extension', () => {
    const result = inspectFile('page.txt', text('<html><body>hi</body></html>'), timestamp);
    expect(result.extensionGuess?.label).toBe('Plain text');
    expect(result.textGuess?.label).toBe('HTML document');
    expect(result.disagree).toBe(true);
    expect(result.note).toContain('Plain text');
    expect(result.note).toContain('HTML document');
  });

  it('handles unknown binary, empty and missing-timestamp inputs', () => {
    const binary = inspectFile('blob.xyz', bytes(0x01, 0x02, 0x00, 0xff), NaN);
    expect(binary).toMatchObject({
      extension: 'xyz',
      size: 4,
      lastModified: null,
      lastModifiedIso: null,
      lastModifiedDisplay: '—',
      extensionGuess: null,
      magicGuess: null,
      textGuess: null,
      detectedGuess: null,
      dimensions: null,
      hexPreview: '01 02 00 ff',
      hexPreviewByteCount: 4,
      previewTruncated: false,
      disagree: false,
      note: null,
    });

    const empty = inspectFile('README', new Uint8Array(), 0);
    expect(empty).toMatchObject({
      extension: '',
      size: 0,
      extensionGuess: null,
      magicGuess: null,
      textGuess: null,
      detectedGuess: null,
      dimensions: null,
      hexPreview: '',
      hexPreviewByteCount: 0,
      previewTruncated: false,
      disagree: false,
      note: null,
      lastModified: 0,
      lastModifiedIso: new Date(0).toISOString(),
    });
  });

  it('clamps preview metadata for short files', () => {
    const result = inspectFile('tiny.txt', text('hi'), timestamp);
    expect(result.hexPreview).toBe('68 69');
    expect(result.hexPreviewByteCount).toBe(2);
    expect(result.previewTruncated).toBe(false);
    expect(result.size).toBe(2);
    expect(result.textGuess?.label).toBe('Plain text');
  });
});
