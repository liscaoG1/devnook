import type { ToolModule, ToolOptions, TransformResult } from './types';

const RATIOS: Record<string, number> = {
  '1.125': 1.125,
  '1.25': 1.25,
  '1.333': 1.333,
  '1.5': 1.5,
  '1.618': 1.618,
};

const trimNum = (n: number): string => {
  const rounded = Math.round(n * 1000) / 1000;
  return String(rounded);
};

export function generateTypeScale(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const base = Number(options.base ?? 16);
  if (!Number.isFinite(base) || base <= 0) {
    return { status: 'error', error: { message: 'Base size must be a positive number' } };
  }
  const ratio = RATIOS[String(options.ratio ?? '1.25')] ?? 1.25;
  const lines: string[] = [];
  for (let step = -1; step <= 6; step += 1) {
    const px = base * ratio ** step;
    const rem = px / 16;
    lines.push(`step ${step}: ${trimNum(rem)}rem (${trimNum(Math.round(px * 100) / 100)}px)`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'type-scale-generator',
  name: 'Type Scale Generator',
  category: 'Design',
  description: 'Modular typographic scale as rem and px lines.',
  keywords: ['type', 'scale', 'typography', 'font', 'rem'],
  sample: 'Generate scale',
  outputExtension: '.css',
  options: [
    { key: 'base', label: 'Base size (px)', kind: 'number', default: 16 },
    {
      key: 'ratio',
      label: 'Ratio',
      kind: 'select',
      choices: [
        { value: '1.125', label: 'Major second 1.125' },
        { value: '1.25', label: 'Major third 1.25' },
        { value: '1.333', label: 'Perfect fourth 1.333' },
        { value: '1.5', label: 'Perfect fifth 1.5' },
        { value: '1.618', label: 'Golden ratio 1.618' },
      ],
      default: '1.25',
    },
  ],
  transform: generateTypeScale,
};

export default tool;
