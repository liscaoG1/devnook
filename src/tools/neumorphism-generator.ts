import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

const LIGHT_SHADOW = 'rgba(255,255,255,0.9)';

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

function toHex({ r, g, b, a }: Rgba): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`;
}

function nonNegative(value: unknown, fallback: number): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
}

export function generateNeumorphism(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const bgText = String(
    options.bgColor ??
      options.background ??
      options.backgroundColor ??
      options.bg ??
      '#e0e0e5',
  ).trim();
  const bg = parseColor(bgText);
  if (!bg) {
    return {
      status: 'error',
      error: { message: `"${bgText}" is not a recognized color` },
    };
  }
  const distance = nonNegative(options.distance, 6);
  const blur = nonNegative(options.blur, 12);
  const dark: Rgba = {
    r: bg.r * 0.82,
    g: bg.g * 0.82,
    b: bg.b * 0.82,
    a: bg.a,
  };
  const neg = distance === 0 ? '0px' : `-${distance}px`;
  const output = [
    `background: ${toHex(bg)};`,
    `box-shadow: ${neg} ${neg} ${blur}px ${LIGHT_SHADOW}, ${distance}px ${distance}px ${blur}px ${toHex(dark)};`,
  ].join('\n');
  return { status: 'ok', output };
}

export const generateNeumorphic = generateNeumorphism;
export const generateNeumorphismGenerator = generateNeumorphism;

const tool: ToolModule = {
  id: 'neumorphism-generator',
  name: 'Neumorphism Generator',
  category: 'Design',
  description:
    'Soft extruded neumorphic shadow from a background color, distance, and blur.',
  keywords: ['neumorphism', 'neu', 'soft ui', 'shadow', 'css', 'generator'],
  sample: 'Generate neumorphism',
  outputExtension: '.css',
  options: [
    { key: 'bgColor', label: 'Background color', kind: 'text', default: '#e0e0e5' },
    { key: 'distance', label: 'Distance (px)', kind: 'number', default: 6 },
    { key: 'blur', label: 'Blur (px)', kind: 'number', default: 12 },
  ],
  transform: generateNeumorphism,
};

export default tool;
