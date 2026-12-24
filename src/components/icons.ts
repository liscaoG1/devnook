export type IconName =
  | 'home'
  | 'grid'
  | 'star'
  | 'clock'
  | 'search'
  | 'sun'
  | 'moon'
  | 'auto'
  | 'chevron'
  | 'arrow-right'
  | 'braces'
  | 'key'
  | 'split'
  | 'sparkles'
  | 'shield'
  | 'upload'
  | 'download'
  | 'copy'
  | 'play'
  | 'trash'
  | 'swap'
  | 'check'
  | 'x'
  | 'info'
  | 'calculator'
  | 'text'
  | 'palette'
  | 'rows'
  | 'arrow-up'
  | 'files'
  | 'image'
  | 'file'
  | 'zip'
  | 'table'
  | 'code'
  | 'database'
  | 'lock'
  | 'link'
  | 'globe'
  | 'terminal'
  | 'hash'
  | 'qr'
  | 'git-branch'
  | 'diff'
  | 'sliders'
  | 'calendar'
  | 'bar-chart'
  | 'eye'
  | 'wand'
  | 'fingerprint'
  | 'dice'
  | 'scissors'
  | 'layers'
  | 'minimize'
  | 'maximize'
  | 'book'
  | 'ruler';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Stroke path data per icon. Kept as plain strings so icons stay tiny and
 * are built with createElementNS — no HTML parsing or innerHTML anywhere.
 */
const ICON_PATHS: Record<IconName, readonly string[]> = {
  home: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5'],
  grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  star: ['m12 3 2.7 5.9 6.3.7-4.8 4.3 1.4 6.1L12 16.9 6.4 20l1.4-6.1L3 9.6l6.3-.7z'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'm20 20-4.2-4.2'],
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    'M12 2v2',
    'M12 20v2',
    'M4.9 4.9l1.4 1.4',
    'M17.7 17.7l1.4 1.4',
    'M2 12h2',
    'M20 12h2',
    'M4.9 19.1l1.4-1.4',
    'M17.7 6.3l1.4-1.4',
  ],
  moon: ['M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'],
  auto: ['M4 5h16v10H4z', 'M9 20h6', 'M12 15v5'],
  chevron: ['m9 6 6 6-6 6'],
  'arrow-right': ['M5 12h14', 'm13 6 6 6-6 6'],
  braces: [
    'M8 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1',
    'M16 3h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1',
  ],
  key: [
    'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    'm11 12 9-9',
    'm17 6 3 3',
    'm14 9 2 2',
  ],
  split: ['M4 8h12', 'm13 5 3 3-3 3', 'M20 16H8', 'm11 13-3 3 3 3'],
  sparkles: [
    'm12 3 1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z',
    'm18 15 .9 2.1 2.1.9-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
    'm5.5 15 .7 1.8 1.8.7-1.8.7L5.5 20l-.7-1.8L3 17.5l1.8-.7z',
  ],
  shield: ['M12 3 4.5 6v5.5c0 4.6 3.2 7.9 7.5 9.5 4.3-1.6 7.5-4.9 7.5-9.5V6z'],
  upload: ['M12 16V4', 'm7 9 5-5 5 5', 'M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'],
  download: [
    'M12 4v12',
    'm7 11 5 5 5-5',
    'M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  ],
  copy: [
    'M9 9h10v12H9z',
    'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  ],
  play: ['m8 5 11 7-11 7z'],
  trash: [
    'M4 7h16',
    'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
    'M6 7l1 14h10l1-14',
    'M10 11v6',
    'M14 11v6',
  ],
  swap: [
    'M7 4 4 7l3 3',
    'M4 7h11a4 4 0 0 1 4 4',
    'M17 20l3-3-3-3',
    'M20 17H9a4 4 0 0 1-4-4',
  ],
  check: ['m4 12 5 5L20 6'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v5', 'M12 8h.01'],
  calculator: [
    'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M7.5 7.5h9',
    'M7.5 12h.01',
    'M12 12h.01',
    'M16.5 12h.01',
    'M7.5 16h.01',
    'M12 16h.01',
    'M16.5 16h.01',
  ],
  text: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  palette: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M8.5 10h.01',
    'M12 7.5h.01',
    'M15.5 10h.01',
    'M9 14.5h.01',
    'M13 15h.01',
  ],
  rows: ['M4 6h16', 'M4 12h16', 'M4 18h16', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  'arrow-up': ['M12 19V5', 'm6 11 6-6 6 6'],
  files: [
    'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    'M3 10h18',
  ],
  image: [
    'M4 5h16v14H4z',
    'm4 16 4.5-4.5a2 2 0 0 1 2.8 0L16 16',
    'm14 13 1.5-1.5a2 2 0 0 1 2.8 0L20 13',
    'M15 9h.01',
  ],
  file: ['M7 3h7l4 4v14H7z', 'M14 3v4h4'],
  zip: ['M3 6h18v4H3z', 'M5 10v10h14V10', 'M10 14h4'],
  table: ['M4 5h16v14H4z', 'M4 10h16', 'M4 15h16', 'M10 5v14'],
  code: ['m9 8-4 4 4 4', 'm15 8 4 4-4 4', 'M13 5l-2 14'],
  database: [
    'M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3-7 1.3-7 3z',
    'M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
    'M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6',
  ],
  lock: [
    'M5 11h14v9H5z',
    'M8 11V7a4 4 0 0 1 8 0v4',
    'M12 15v2',
  ],
  link: [
    'M10 13a5 5 0 0 0 7.5.5l2.5-2.5a5 5 0 0 0-7.1-7.1L11.5 5.3',
    'M14 11a5 5 0 0 0-7.5-.5L4 13a5 5 0 0 0 7.1 7.1l1.4-1.4',
  ],
  globe: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M3.5 9h17',
    'M3.5 15h17',
    'M12 3a13 13 0 0 1 0 18',
    'M12 3a13 13 0 0 0 0 18',
  ],
  terminal: ['m4 17 6-6-6-6', 'M12 19h8'],
  hash: ['M4 9h16', 'M4 15h16', 'M10 3 8 21', 'M16 3l-2 18'],
  qr: [
    'M4 4h6v6H4z',
    'M14 4h6v6h-6z',
    'M4 14h6v6H4z',
    'M14 14h3v3h-3z',
    'M17 17h3v3h-3z',
    'M14 20h1',
    'M20 14v1',
  ],
  'git-branch': [
    'M6 3v12',
    'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M18 9a9 9 0 0 1-9 9',
  ],
  diff: ['M6 5v6', 'M3 8h6', 'M3 16h6', 'M15 5v14', 'M12 12h6'],
  sliders: [
    'M4 7h16',
    'M4 17h16',
    'M9 4v6',
    'M15 14v6',
  ],
  calendar: [
    'M4 5h16v15H4z',
    'M8 3v4',
    'M16 3v4',
    'M4 10h16',
  ],
  'bar-chart': ['M4 20h16', 'M7 16v-5', 'M12 16V8', 'M17 16V5'],
  eye: [
    'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z',
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  ],
  wand: [
    'M15 4 4 15l5 5L20 9z',
    'm12 7 5 5',
    'M5 5h.01',
    'M19 16h.01',
  ],
  fingerprint: [
    'M12 11v4',
    'M8 12a4 4 0 0 1 8 0v3',
    'M5 12a7 7 0 0 1 14 0v2',
    'M12 3a9 9 0 0 0-9 9',
  ],
  dice: [
    'M4 4h16v16H4z',
    'M9 9h.01',
    'M15 9h.01',
    'M9 15h.01',
    'M15 15h.01',
  ],
  scissors: [
    'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M20 4 8.1 15.9',
    'M14.5 14.5 20 20',
    'M8.1 8.1 12 12',
  ],
  layers: [
    'M12 3 3 8l9 5 9-5z',
    'M3 13l9 5 9-5',
    'M3 18l9 5 9-5',
  ],
  minimize: [
    'M4 14h6v6',
    'M20 10h-6V4',
    'M14 10 21 3',
    'M3 21l7-7',
  ],
  maximize: [
    'M15 3h6v6',
    'M9 21H3v-6',
    'M21 3l-7 7',
    'M3 21l7-7',
  ],
  book: [
    'M4 5a2 2 0 0 1 2-2h13v17H6a2 2 0 0 0-2 2z',
    'M4 18h15',
  ],
  ruler: [
    'M4 8h16v8H4z',
    'M8 8v3',
    'M12 8v4',
    'M16 8v3',
  ],
};

/** Builds a decorative, currentColor SVG icon with no HTML parsing. */
export function createIcon(name: IconName, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('jk-icon');

  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}
