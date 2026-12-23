import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

function toHex({ r, g, b, a }: Rgba): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

function nonNegative(value: unknown, fallback: number): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
}

export function generateNeoBrutalism(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const bgText = String(
    options.bgColor ??
      options.background ??
      options.backgroundColor ??
      options.bg ??
      '#ffd02f',
  ).trim();
  const bg = parseColor(bgText);
  if (!bg) {
    return {
      status: 'error',
      error: { message: `"${bgText}" is not a recognized color` },
    };
  }
  const borderWidth = nonNegative(
    options.borderWidth ?? options.border,
    3,
  );
  const shadowSize = nonNegative(options.shadowSize ?? options.shadow, 6);
  const radius = nonNegative(options.radius ?? options.borderRadius, 0);
  const output = [
    `background: ${toHex(bg)};`,
    `border: ${borderWidth}px solid #000;`,
    `border-radius: ${radius}px;`,
    `box-shadow: ${shadowSize}px ${shadowSize}px 0 #000;`,
  ].join('\n');
  return { status: 'ok', output };
}

export const generateNeoBrutalist = generateNeoBrutalism;
export const generateNeoBrutalismGenerator = generateNeoBrutalism;

const tool: ToolModule = {
  id: 'neo-brutalism-generator',
  name: 'Neo-Brutalism Generator',
  category: 'Design',
  description:
    'Bold neo-brutalist surfaces with thick black borders and hard offset shadows.',
  keywords: ['neo-brutalism', 'neobrutalism', 'brutalist', 'border', 'shadow', 'css', 'generator'],
  sample: 'Generate neo-brutalism',
  outputExtension: '.css',
  options: [
    { key: 'bgColor', label: 'Background color', kind: 'text', default: '#ffd02f' },
    { key: 'borderWidth', label: 'Border width (px)', kind: 'number', default: 3 },
    { key: 'shadowSize', label: 'Shadow size (px)', kind: 'number', default: 6 },
    { key: 'radius', label: 'Border radius (px)', kind: 'number', default: 0 },
  ],
  transform: generateNeoBrutalism,
};

export default tool;
