import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor } from './color-converter';

const NAMED_COLORS = new Set([
  'black', 'silver', 'gray', 'grey', 'white', 'maroon', 'red', 'purple',
  'fuchsia', 'magenta', 'green', 'lime', 'olive', 'yellow', 'navy', 'blue',
  'teal', 'aqua', 'cyan', 'orange', 'pink', 'brown', 'gold', 'violet',
  'indigo', 'coral', 'salmon', 'khaki', 'beige', 'ivory', 'turquoise',
  'tan', 'skyblue', 'hotpink', 'crimson', 'lavender', 'plum', 'orchid',
  'slategray', 'tomato', 'transparent',
]);

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

interface Stop {
  css: string;
  position?: string;
}

const hex2 = (n: number): string => n.toString(16).padStart(2, '0').toUpperCase();

function parseStop(line: string): Stop | { error: string } {
  const trimmed = line.trim();
  const posMatch = /^(.*?)\s+(\d+(?:\.\d+)?%)$/.exec(trimmed);
  const colorText = (posMatch ? posMatch[1] : trimmed).trim();
  const position = posMatch?.[2];

  if (colorText.startsWith('#')) {
    const parsed = parseColor(colorText);
    if (!parsed) return { error: `Invalid color "${colorText}"` };
    const hasAlpha = parsed.a < 1;
    const css = `#${hex2(parsed.r)}${hex2(parsed.g)}${hex2(parsed.b)}${
      hasAlpha ? hex2(Math.round(parsed.a * 255)) : ''
    }`;
    return { css, position };
  }
  if (/^(rgb|hsl|hsv)a?\(/i.test(colorText)) {
    const parsed = parseColor(colorText);
    if (!parsed) return { error: `Invalid color "${colorText}"` };
    if (/^hsv\(/i.test(colorText)) {
      const alpha = Math.round(parsed.a * 100) / 100;
      const css =
        alpha < 1
          ? `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${alpha})`
          : `rgb(${parsed.r}, ${parsed.g}, ${parsed.b})`;
      return { css, position };
    }
    return { css: colorText, position };
  }
  if (NAMED_COLORS.has(colorText.toLowerCase())) {
    return { css: colorText.toLowerCase(), position };
  }
  return { error: `Unknown color "${colorText}"` };
}

export function generateGradient(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const lines = input.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return fail('At least two color stops are needed');
  const stops: Stop[] = [];
  for (const line of lines) {
    const parsed = parseStop(line);
    if ('error' in parsed) return fail(parsed.error);
    stops.push(parsed);
  }
  const type = String(options.type ?? 'linear');
  const rawAngle = Number(options.angle ?? 90);
  const angle = Math.round(Number.isFinite(rawAngle) ? rawAngle : 90);
  const rendered = stops
    .map((stop, i) => {
      const pos = stop.position ?? `${Math.round((i / (stops.length - 1)) * 100)}%`;
      return `${stop.css} ${pos}`;
    })
    .join(', ');
  let fn: string;
  if (type === 'radial') fn = `radial-gradient(circle, ${rendered})`;
  else if (type === 'conic') fn = `conic-gradient(from ${angle}deg, ${rendered})`;
  else fn = `linear-gradient(${angle}deg, ${rendered})`;
  return { status: 'ok', output: `background: ${fn};` };
}

const tool: ToolModule = {
  id: 'gradient-generator',
  name: 'CSS Gradient Generator',
  category: 'Design',
  description: 'Build CSS linear, radial, and conic gradients from color stops.',
  keywords: ['gradient', 'css', 'linear', 'radial', 'conic', 'background'],
  sample: '#ff8fc7\n#7873f5',
  outputExtension: '.css',
  options: [
    {
      key: 'type',
      label: 'Type',
      kind: 'select',
      choices: [
        { value: 'linear', label: 'Linear' },
        { value: 'radial', label: 'Radial' },
        { value: 'conic', label: 'Conic' },
      ],
      default: 'linear',
    },
    { key: 'angle', label: 'Angle (deg)', kind: 'number', default: 90 },
  ],
  transform: generateGradient,
};

export default tool;
