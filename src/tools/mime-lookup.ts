import type { ToolModule, ToolOptions, TransformResult } from './types';

export const MIME_BY_EXTENSION: Record<string, string> = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript',
  mjs: 'text/javascript', json: 'application/json', xml: 'application/xml',
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', svg: 'image/svg+xml',
  png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon',
  bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
  m4a: 'audio/mp4', opus: 'audio/opus',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  avi: 'video/x-msvideo', mkv: 'video/x-matroska',
  pdf: 'application/pdf', zip: 'application/zip', gz: 'application/gzip',
  tar: 'application/x-tar', '7z': 'application/x-7z-compressed',
  rar: 'application/vnd.rar', bz2: 'application/x-bzip2', xz: 'application/x-xz',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  rtf: 'application/rtf', wasm: 'application/wasm',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
  yaml: 'application/yaml', yml: 'application/yaml', toml: 'application/toml',
  sh: 'application/x-sh', py: 'text/x-python', java: 'text/x-java',
  c: 'text/x-c', cpp: 'text/x-c++', h: 'text/x-c', php: 'application/x-httpd-php',
  rb: 'text/x-ruby', go: 'text/x-go', rs: 'text/rustscript',
  bin: 'application/octet-stream', exe: 'application/octet-stream',
  dmg: 'application/octet-stream', iso: 'application/octet-stream',
  msg: 'application/vnd.ms-outlook', eml: 'message/rfc822',
  ics: 'text/calendar', vcf: 'text/vcard', eps: 'application/postscript',
  ai: 'application/pdf', ps: 'application/postscript',
  atom: 'application/atom+xml', rss: 'application/rss+xml',
  webmanifest: 'application/manifest+json', map: 'application/json',
};

export function lookupMime(input: string, _options: ToolOptions = {}): TransformResult {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }

  const isType = text.includes('/');
  if (!isType) {
    const ext = text.replace(/^\./, '').toLowerCase();
    const type = MIME_BY_EXTENSION[ext];
    if (!type) {
      return {
        status: 'error',
        error: { message: `Unknown file extension "${text}"` },
      };
    }
    return { status: 'ok', output: `Extension: .${ext}\nType: ${type}` };
  }

  const wanted = text.toLowerCase();
  const exts = Object.entries(MIME_BY_EXTENSION)
    .filter(([, type]) => type === wanted)
    .map(([ext]) => `.${ext}`)
    .sort();
  if (exts.length === 0) {
    return { status: 'error', error: { message: `Unknown MIME type "${text}"` } };
  }
  return {
    status: 'ok',
    output: `Type: ${wanted}\nExtensions: ${exts.join(', ')}`,
  };
}

const tool: ToolModule = {
  id: 'mime-lookup',
  name: 'MIME Type Lookup',
  category: 'Encode & inspect',
  description: 'Find the MIME type for a file extension, or extensions for a type.',
  keywords: ['mime', 'lookup', 'extension', 'content-type', 'file type'],
  sample: '.png',
  outputExtension: '.txt',
  options: [],
  transform: lookupMime,
};

export default tool;
