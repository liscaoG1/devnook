import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

function toHex({ r, g, b, a }: Rgba): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

export function generateMeshGradient(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const rawLines = input.split('\n');
  const colors: Rgba[] = [];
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
    colors.push(color);
  }
  if (colors.length < 2) {
    return {
      status: 'error',
      error: { message: 'At least two colors are needed' },
    };
  }
  const seedRaw = Number(options.seed ?? 42);
  const seed = Number.isFinite(seedRaw) ? Math.trunc(seedRaw) : 42;
  const rand = mulberry32(seed);
  const position = (): number => 30 + Math.round(rand() * 40);
  const layers = colors.slice(0, 8).map(
    (color) =>
      `radial-gradient(at ${position()}% ${position()}%, ${toHex(color)} 0%, transparent 70%)`,
  );
  return { status: 'ok', output: `background: ${layers.join(', ')};` };
}

export const generateMesh = generateMeshGradient;
export const generateMeshGradientCss = generateMeshGradient;

const tool: ToolModule = {
  id: 'mesh-gradient-generator',
  name: 'Mesh Gradient Generator',
  category: 'Design',
  description:
    'Layered radial-gradient mesh backgrounds from color lines, positioned deterministically by seed.',
  keywords: ['mesh', 'gradient', 'css', 'radial', 'background', 'generator'],
  sample: '#FF8FC7\n#7873F5\n#4ADEDE\n#FEE140',
  outputExtension: '.css',
  options: [{ key: 'seed', label: 'Seed', kind: 'number', default: 42 }],
  transform: generateMeshGradient,
};

export default tool;
