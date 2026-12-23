import type { ToolModule, ToolOptions, TransformResult } from './types';

function num(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function generateShadow(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const x = num(options.x, 0);
  const y = num(options.y, 8);
  const blur = Math.max(0, num(options.blur, 24));
  const spread = num(options.spread, 0);
  const color = String(options.color ?? '').trim() || 'rgba(0, 0, 0, 0.2)';
  const layers = Math.max(1, Math.min(5, Math.floor(num(options.layers, 1))));

  const shadows: string[] = [];
  for (let i = 0; i < layers; i += 1) {
    const factor = 1 + i * 0.5;
    shadows.push(
      `${Math.round(x * factor)}px ${Math.round(y * factor)}px ${Math.round(blur * factor)}px ${Math.round(spread * factor)}px ${color}`,
    );
  }
  return { status: 'ok', output: `box-shadow: ${shadows.join(', ')};` };
}

const tool: ToolModule = {
  id: 'shadow-generator',
  name: 'CSS Shadow Generator',
  category: 'Design',
  description: 'Layered CSS box-shadow snippets with offsets, blur, and spread.',
  keywords: ['shadow', 'css', 'box-shadow', 'generator'],
  sample: 'Generate shadow',
  outputExtension: '.css',
  options: [
    { key: 'x', label: 'Offset X (px)', kind: 'number', default: 0 },
    { key: 'y', label: 'Offset Y (px)', kind: 'number', default: 8 },
    { key: 'blur', label: 'Blur (px)', kind: 'number', default: 24 },
    { key: 'spread', label: 'Spread (px)', kind: 'number', default: 0 },
    { key: 'layers', label: 'Layers', kind: 'number', default: 1 },
    { key: 'color', label: 'Color', kind: 'text', default: 'rgba(0, 0, 0, 0.2)' },
  ],
  transform: generateShadow,
};

export default tool;
