import type { ToolModule, ToolOptions, TransformResult } from './types';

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

export function generateBlob(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const seedRaw = Number(options.seed ?? 42);
  const seed = Number.isFinite(seedRaw) ? Math.trunc(seedRaw) : 42;
  const complexity = String(options.complexity ?? 'detailed');
  const rand = mulberry32(seed);
  const range = complexity === 'simple' ? 12 : 25;
  const pair = (): [number, number] => {
    const first = 50 + Math.round((rand() * 2 - 1) * range);
    return [first, 100 - first];
  };
  const [a, b] = pair();
  const [c, d] = pair();
  const [e, f] = pair();
  const [g, h] = pair();
  return {
    status: 'ok',
    output: `border-radius: ${a}% ${b}% ${c}% ${d}% / ${e}% ${f}% ${g}% ${h}%;`,
  };
}

const tool: ToolModule = {
  id: 'blob-generator',
  name: 'CSS Blob Generator',
  category: 'Design',
  description: 'Organic blob shapes with pure border-radius percentages.',
  keywords: ['blob', 'css', 'border-radius', 'shape', 'generator'],
  sample: 'Generate blob',
  outputExtension: '.css',
  options: [
    { key: 'seed', label: 'Seed', kind: 'number', default: 42 },
    {
      key: 'complexity',
      label: 'Complexity',
      kind: 'select',
      choices: [
        { value: 'simple', label: 'Simple' },
        { value: 'detailed', label: 'Detailed' },
      ],
      default: 'detailed',
    },
  ],
  transform: generateBlob,
};

export default tool;
