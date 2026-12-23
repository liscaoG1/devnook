import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor } from './color-converter';

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();

export function generateButton(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const colorText = String(options.color ?? '#336699').trim();
  const parsed = parseColor(colorText);
  if (!parsed) {
    return {
      status: 'error',
      error: { message: `"${colorText}" is not a recognized color` },
    };
  }
  const hex = `#${hex2(parsed.r)}${hex2(parsed.g)}${hex2(parsed.b)}`;
  const style = String(options.style ?? 'solid');
  const num = (key: string, fallback: number): number => {
    const n = Number(options[key] ?? fallback);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
  };
  const radius = num('radius', 8);
  const padX = num('padX', 20);
  const padY = num('padY', 10);

  const lines: string[] = [
    '.btn {',
    '  display: inline-block;',
    `  padding: ${padY}px ${padX}px;`,
    `  border-radius: ${radius}px;`,
    '  font-weight: 600;',
    '  cursor: pointer;',
  ];
  if (style === 'outline') {
    lines.push('  background: transparent;', `  border: 2px solid ${hex};`, `  color: ${hex};`);
  } else if (style === 'soft') {
    lines.push(
      `  background: color-mix(in srgb, ${hex} 14%, transparent);`,
      '  border: 2px solid transparent;',
      `  color: ${hex};`,
    );
  } else {
    lines.push(`  background: ${hex};`, '  border: 2px solid transparent;', '  color: #ffffff;');
  }
  lines.push('}');
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'button-generator',
  name: 'CSS Button Generator',
  category: 'Design',
  description: 'Solid, outline, and soft button CSS snippets.',
  keywords: ['button', 'css', 'generator', 'ui'],
  sample: 'Generate button',
  outputExtension: '.css',
  options: [
    {
      key: 'style',
      label: 'Style',
      kind: 'select',
      choices: [
        { value: 'solid', label: 'Solid' },
        { value: 'outline', label: 'Outline' },
        { value: 'soft', label: 'Soft' },
      ],
      default: 'solid',
    },
    { key: 'color', label: 'Color', kind: 'text', default: '#336699' },
    { key: 'radius', label: 'Radius (px)', kind: 'number', default: 8 },
    { key: 'padX', label: 'Padding X (px)', kind: 'number', default: 20 },
    { key: 'padY', label: 'Padding Y (px)', kind: 'number', default: 10 },
  ],
  transform: generateButton,
};

export default tool;
