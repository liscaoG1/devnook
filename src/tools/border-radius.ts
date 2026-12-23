import type { ToolModule, ToolOptions, TransformResult } from './types';

export function generateBorderRadius(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const num = (key: string): number => {
    const n = Number(options[key] ?? 0);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };
  const tl = num('tl');
  const tr = num('tr');
  const br = num('br');
  const bl = num('bl');
  let values: string;
  if (tl === tr && tr === br && br === bl) {
    values = `${tl}px`;
  } else if (tl === br && tr === bl) {
    values = `${tl}px ${tr}px`;
  } else if (tr === bl) {
    values = `${tl}px ${tr}px ${br}px`;
  } else {
    values = `${tl}px ${tr}px ${br}px ${bl}px`;
  }
  return { status: 'ok', output: `border-radius: ${values};` };
}

const tool: ToolModule = {
  id: 'border-radius',
  name: 'Border Radius Generator',
  category: 'Design',
  description: 'Per-corner border-radius CSS with shorthand collapsing.',
  keywords: ['border', 'radius', 'css', 'corners'],
  sample: 'Generate radius',
  outputExtension: '.css',
  options: [
    { key: 'tl', label: 'Top-left (px)', kind: 'number', default: 12 },
    { key: 'tr', label: 'Top-right (px)', kind: 'number', default: 12 },
    { key: 'br', label: 'Bottom-right (px)', kind: 'number', default: 12 },
    { key: 'bl', label: 'Bottom-left (px)', kind: 'number', default: 12 },
  ],
  transform: generateBorderRadius,
};

export default tool;
