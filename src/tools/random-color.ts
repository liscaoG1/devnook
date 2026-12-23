import type { ToolModule, ToolOptions, TransformResult } from './types';

const hex2 = (n: number): string => n.toString(16).padStart(2, '0').toUpperCase();

function randomByte(): number {
  const buf = new Uint8Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

export function randomColors(
  _input: string,
  options: ToolOptions,
): TransformResult {
  let count = Math.trunc(Number(options.count ?? 5));
  if (!Number.isFinite(count) || count < 1) count = 1;
  const warnings: string[] = [];
  if (count > 1000) {
    count = 1000;
    warnings.push('Count clamped to 1000.');
  }
  const format = String(options.format ?? 'hex');
  const lines: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const r = randomByte();
    const g = randomByte();
    const b = randomByte();
    if (format === 'rgb') {
      lines.push(`rgb(${r}, ${g}, ${b})`);
    } else if (format === 'hsl') {
      const rn = r / 255, gn = g / 255, bn = b / 255;
      const max = Math.max(rn, gn, bn);
      const min = Math.min(rn, gn, bn);
      const d = max - min;
      const l = (max + min) / 2;
      const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      let h = 0;
      if (d !== 0) {
        if (max === rn) h = 60 * (((gn - bn) / d) % 6);
        else if (max === gn) h = 60 * ((bn - rn) / d + 2);
        else h = 60 * ((rn - gn) / d + 4);
      }
      const hue = Math.round(((h % 360) + 360) % 360);
      lines.push(`hsl(${hue}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`);
    } else {
      lines.push(`#${hex2(r)}${hex2(g)}${hex2(b)}`);
    }
  }
  return {
    status: 'ok',
    output: lines.join('\n'),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'random-color',
  name: 'Random Color Generator',
  category: 'Generate',
  description: 'Generate random colors as HEX, RGB, or HSL values.',
  keywords: ['random', 'color', 'generator', 'hex', 'rgb'],
  sample: 'Generate colors',
  outputExtension: '.txt',
  options: [
    { key: 'count', label: 'Count', kind: 'number', default: 5 },
    {
      key: 'format',
      label: 'Format',
      kind: 'select',
      choices: [
        { value: 'hex', label: 'HEX' },
        { value: 'rgb', label: 'RGB' },
        { value: 'hsl', label: 'HSL' },
      ],
      default: 'hex',
    },
  ],
  transform: randomColors,
};

export default tool;
