import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

// Machado et al. (2009) simulation matrices at severity 1.0 (full dichromacy).
// Achromatopsia uses the standard luminance row for all three channels.
const MATRICES = {
  protanopia: [
    [0.567, 0.433, 0],
    [0.558, 0.442, 0],
    [0, 0.242, 0.758],
  ],
  deuteranopia: [
    [0.625, 0.375, 0],
    [0.7, 0.3, 0],
    [0, 0.3, 0.7],
  ],
  tritanopia: [
    [0.95, 0.05, 0],
    [0, 0.433, 0.567],
    [0, 0.475, 0.525],
  ],
  achromatopsia: [
    [0.299, 0.587, 0.114],
    [0.299, 0.587, 0.114],
    [0.299, 0.587, 0.114],
  ],
} as const;

export type VisionType = keyof typeof MATRICES;

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

function toHex({ r, g, b, a }: Rgba): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

function applyMatrix(
  { r, g, b, a }: Rgba,
  matrix: readonly (readonly number[])[],
): Rgba {
  const channel = (row: readonly number[]): number =>
    row[0] * r + row[1] * g + row[2] * b;
  return {
    r: channel(matrix[0]),
    g: channel(matrix[1]),
    b: channel(matrix[2]),
    a,
  };
}

export function simulateColorBlindness(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const vision = String(
    options.vision ?? options.type ?? options.deficiency ?? 'protanopia',
  )
    .trim()
    .toLowerCase();
  if (!(vision in MATRICES)) {
    return {
      status: 'error',
      error: { message: `Unknown vision type "${vision}"` },
    };
  }
  const matrix = MATRICES[vision as VisionType];
  const lines: string[] = [];
  const rawLines = input.split('\n');
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].trim();
    if (line === '') continue;
    const color = parseColor(line);
    if (!color) {
      return {
        status: 'error',
        error: { message: `Invalid color "${line}" on line ${i + 1}`, line: i + 1 },
      };
    }
    lines.push(`${toHex(color)} → ${toHex(applyMatrix(color, matrix))}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

export const generateColorBlindnessSimulator = simulateColorBlindness;
export const simulateVision = simulateColorBlindness;

const tool: ToolModule = {
  id: 'color-blindness-simulator',
  name: 'Color Blindness Simulator',
  category: 'Design',
  description:
    'Preview colors as they appear with protanopia, deuteranopia, tritanopia, or achromatopsia.',
  keywords: [
    'color blindness',
    'colorblind',
    'protanopia',
    'deuteranopia',
    'tritanopia',
    'achromatopsia',
    'accessibility',
    'simulation',
    'color',
  ],
  sample: '#FF0000\n#00FF00\n#0000FF',
  outputExtension: '.txt',
  options: [
    {
      key: 'vision',
      label: 'Vision type',
      kind: 'select',
      choices: [
        { value: 'protanopia', label: 'Protanopia (red-blind)' },
        { value: 'deuteranopia', label: 'Deuteranopia (green-blind)' },
        { value: 'tritanopia', label: 'Tritanopia (blue-blind)' },
        { value: 'achromatopsia', label: 'Achromatopsia (total color blindness)' },
      ],
      default: 'protanopia',
    },
  ],
  transform: simulateColorBlindness,
};

export default tool;
