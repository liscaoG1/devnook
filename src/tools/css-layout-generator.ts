import type { ToolModule, ToolOptions, TransformResult } from './types';

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCssLayout(input: string, options: ToolOptions): TransformResult {
  const mode = String(options.mode ?? 'grid') === 'flexbox' ? 'flexbox' : 'grid';
  const columns = clampInt(options.columns, 3, 1, 12);
  const gap = clampInt(options.gap, 16, 0, 96);
  const itemCount = clampInt(options.itemCount, 6, 1, 16);
  const wrap = options.wrap !== false;
  const justify = String(options.justify ?? 'stretch');
  const align = String(options.align ?? 'stretch');

  const rawLabels = input
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const labels =
    rawLabels.length > 0
      ? rawLabels.slice(0, 24)
      : Array.from({ length: itemCount }, (_, i) => `Item ${i + 1}`);

  const containerRules: string[] =
    mode === 'grid'
      ? [
          '  display: grid;',
          wrap
            ? `  grid-template-columns: repeat(auto-fit, minmax(min(100%, ${Math.max(120, Math.round(540 / columns))}px), 1fr));`
            : `  grid-template-columns: repeat(${columns}, minmax(0, 1fr));`,
          `  gap: ${gap}px;`,
          `  justify-items: ${justify === 'space-between' ? 'stretch' : justify};`,
          `  align-items: ${align};`,
        ]
      : [
          '  display: flex;',
          `  flex-wrap: ${wrap ? 'wrap' : 'nowrap'};`,
          `  gap: ${gap}px;`,
          `  justify-content: ${justify};`,
          `  align-items: ${align};`,
        ];

  const itemFlex =
    mode === 'flexbox'
      ? `  flex: 1 1 ${Math.max(100, Math.round(540 / columns))}px;\n`
      : '';

  const css = [
    '.layout-container {',
    ...containerRules,
    '}',
    '',
    '.layout-item {',
    itemFlex + '  padding: 16px;',
    '  border: 1px solid #d7d0c3;',
    '  border-radius: 10px;',
    '  background: #fdfcf8;',
    '  font-family: system-ui, sans-serif;',
    '  font-weight: 600;',
    '}',
  ].join('\n');

  const itemsHtml = labels
    .map((label) => `  <div class="layout-item">${escapeHtml(label)}</div>`)
    .join('\n');

  const output = [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<style>',
    css,
    '</style>',
    '</head>',
    '<body>',
    '<div class="layout-container">',
    itemsHtml,
    '</div>',
    '</body>',
    '</html>',
  ].join('\n');

  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'css-layout-generator',
  name: 'CSS Grid & Flexbox Playground',
  category: 'Design',
  description:
    'Generate responsive CSS Grid or Flexbox layouts with alignment, gap, and live previewable HTML/CSS.',
  keywords: ['css', 'grid', 'flexbox', 'layout', 'playground', 'responsive', 'columns'],
  sample: 'Header\nMetrics\nSidebar\nMain Content\nActivity\nFooter',
  outputExtension: '.html',
  options: [
    {
      key: 'mode',
      label: 'Layout mode',
      kind: 'select',
      choices: [
        { value: 'grid', label: 'CSS Grid' },
        { value: 'flexbox', label: 'Flexbox' },
      ],
      default: 'grid',
    },
    { key: 'columns', label: 'Columns', kind: 'number', default: 3 },
    { key: 'gap', label: 'Gap (px)', kind: 'number', default: 16 },
    {
      key: 'justify',
      label: 'Justify',
      kind: 'select',
      choices: [
        { value: 'stretch', label: 'stretch' },
        { value: 'start', label: 'start' },
        { value: 'center', label: 'center' },
        { value: 'end', label: 'end' },
        { value: 'space-between', label: 'space-between' },
      ],
      default: 'stretch',
    },
    {
      key: 'align',
      label: 'Align',
      kind: 'select',
      choices: [
        { value: 'stretch', label: 'stretch' },
        { value: 'start', label: 'start' },
        { value: 'center', label: 'center' },
        { value: 'end', label: 'end' },
      ],
      default: 'stretch',
    },
    { key: 'wrap', label: 'Responsive wrap / auto-fit', kind: 'checkbox', default: true },
    { key: 'itemCount', label: 'Default items', kind: 'number', default: 6 },
  ],
  transform: buildCssLayout,
};

export default tool;
