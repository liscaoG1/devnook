import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor } from './color-converter';

const alpha = (percent: unknown, fallback: number): number => {
  const n = Number(percent ?? fallback);
  const v = Number.isFinite(n) ? n : fallback;
  return Math.round(Math.max(0, Math.min(100, v))) / 100;
};

export function generateGlass(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const blurRaw = Number(options.blur ?? 12);
  const blur = Number.isFinite(blurRaw) ? Math.max(0, Math.round(blurRaw)) : 12;
  const color = parseColor(String(options.bgColor ?? '#ffffff'));
  if (!color) {
    return {
      status: 'error',
      error: { message: `"${String(options.bgColor ?? '')}" is not a recognized color` },
    };
  }
  const bgA = alpha(options.bgAlpha, 25);
  const borderA = alpha(options.borderAlpha, 30);
  const output = [
    `background: rgba(${color.r}, ${color.g}, ${color.b}, ${bgA});`,
    `backdrop-filter: blur(${blur}px);`,
    `border: 1px solid rgba(${color.r}, ${color.g}, ${color.b}, ${borderA});`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'glassmorphism-generator',
  name: 'Glassmorphism Generator',
  category: 'Design',
  description: 'Frosted-glass card CSS with backdrop blur and translucent borders.',
  keywords: ['glassmorphism', 'glass', 'blur', 'css', 'generator'],
  sample: 'Generate glass card',
  outputExtension: '.css',
  options: [
    { key: 'blur', label: 'Blur (px)', kind: 'number', default: 12 },
    { key: 'bgColor', label: 'Background color', kind: 'text', default: '#ffffff' },
    { key: 'bgAlpha', label: 'Background alpha (%)', kind: 'number', default: 25 },
    { key: 'borderAlpha', label: 'Border alpha (%)', kind: 'number', default: 30 },
  ],
  transform: generateGlass,
};

export default tool;
