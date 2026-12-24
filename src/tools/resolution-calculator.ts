import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

function gcd(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

export function calculateResolution(
  input: string,
  _options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const text = input.trim();
  const m = /^(\d+)\s*[x×:]\s*(\d+)$/i.exec(text);
  if (!m) {
    return fail(`"${text}" is not a resolution like "1920x1080"`);
  }
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    return fail('Width and height must be positive safe integers');
  }

  const megapixels = ((width * height) / 1_000_000).toFixed(2);
  const g = gcd(width, height);
  const lines = [
    `Megapixels: ${megapixels}`,
    `Aspect ratio: ${width / g}:${height / g} (${fmt(width / height)})`,
  ];

  if (secondary !== undefined && secondary.trim() !== '') {
    const diagonalText = secondary.trim();
    const diagonal = Number(diagonalText);
    if (!Number.isFinite(diagonal)) return fail(`"${diagonalText}" is not a number`);
    if (diagonal <= 0) return fail('Diagonal must be greater than zero');
    const ppi = Math.sqrt(width * width + height * height) / diagonal;
    lines.push(`PPI: ${ppi.toFixed(2)}`);
  }

  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'resolution-calculator',
  name: 'Resolution Calculator',
  category: 'Calculators',
  description:
    'Megapixels and simplified aspect ratio for a resolution like 1920x1080 (x, ×, or : separators); PPI is added when a diagonal in inches is given as the second input.',
  keywords: ['resolution', 'megapixels', 'aspect ratio', 'ppi', 'pixels', 'display'],
  sample: '1920x1080',
  secondarySample: '21.5',
  outputExtension: '.txt',
  options: [],
  transform: calculateResolution,
};

export default tool;
