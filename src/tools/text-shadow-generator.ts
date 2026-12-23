import type { ToolModule, ToolOptions, TransformResult } from './types';

export function generateTextShadow(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const num = (key: string, fallback: number): number => {
    const n = Number(options[key] ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  };
  const x = Math.round(num('x', 2));
  const y = Math.round(num('y', 2));
  const hard = Boolean(options.hard);
  const blur = hard ? 0 : Math.max(0, Math.round(num('blur', 4)));
  const color = String(options.color ?? '').trim() || '#000';
  return {
    status: 'ok',
    output: `text-shadow: ${x}px ${y}px ${blur}px ${color};`,
  };
}

const tool: ToolModule = {
  id: 'text-shadow-generator',
  name: 'Text Shadow Generator',
  category: 'Design',
  description: 'Layered and hard-shadow text-shadow CSS snippets.',
  keywords: ['text shadow', 'css', 'typography', 'generator'],
  sample: 'Generate shadow',
  outputExtension: '.css',
  options: [
    { key: 'x', label: 'Offset X (px)', kind: 'number', default: 2 },
    { key: 'y', label: 'Offset Y (px)', kind: 'number', default: 2 },
    { key: 'blur', label: 'Blur (px)', kind: 'number', default: 4 },
    { key: 'hard', label: 'Hard shadow (no blur)', kind: 'checkbox', default: false },
    { key: 'color', label: 'Color', kind: 'text', default: '#000000' },
  ],
  transform: generateTextShadow,
};

export default tool;
