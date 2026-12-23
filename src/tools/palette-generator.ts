import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

const hex2 = (n: number): string =>
  Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();

function toHex({ r, g, b }: Rgba): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

function rgbToHsl({ r, g, b }: Rgba): { h: number; s: number; l: number } {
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
  return { h: ((h % 360) + 360) % 360, s, l };
}

function hslToRgb(h: number, s: number, l: number): Rgba {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb: [number, number, number];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return {
    r: (rgb[0] + m) * 255,
    g: (rgb[1] + m) * 255,
    b: (rgb[2] + m) * 255,
    a: 1,
  };
}

function mix(a: Rgba, b: Rgba, t: number): Rgba {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: 1,
  };
}

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

export function generatePalette(
  input: string,
  options: ToolOptions,
): TransformResult {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const base = parseColor(text);
  if (!base) {
    return { status: 'error', error: { message: `"${text}" is not a recognized color` } };
  }
  const mode = String(options.mode ?? 'harmonies');
  const { h, s, l } = rgbToHsl(base);
  const shifted = (delta: number): string => toHex(hslToRgb(h + delta, s, l));

  let lines: string[];
  if (mode === 'shades') {
    lines = Array.from({ length: 9 }, (_, i) => toHex(mix(base, BLACK, (i + 1) / 10)));
  } else if (mode === 'tints') {
    lines = Array.from({ length: 9 }, (_, i) => toHex(mix(base, WHITE, (i + 1) / 10)));
  } else if (mode === 'scale') {
    const steps: Array<[string, Rgba]> = [];
    // 50..400 tints, 500 base, 600..950 shades.
    const tintSteps: Array<[string, number]> = [
      ['50', 1], ['100', 0.8], ['200', 0.6], ['300', 0.4], ['400', 0.2],
    ];
    for (const [label, t] of tintSteps) {
      steps.push([label, mix(base, WHITE, t)]);
    }
    steps.push(['500', base]);
    const shadeLabels = ['600', '700', '800', '900', '950'];
    shadeLabels.forEach((label, i) => {
      steps.push([label, mix(base, BLACK, (i + 1) / 5)]);
    });
    lines = steps.map(([label, color]) => `${label} ${toHex(color)}`);
  } else {
    lines = [
      `Base ${toHex(base)}`,
      `Complementary ${shifted(180)}`,
      `Analogous ${shifted(-30)} ${toHex(base)} ${shifted(30)}`,
      `Triadic ${shifted(120)} ${shifted(240)}`,
      `Split complementary ${shifted(150)} ${shifted(210)}`,
      `Square ${shifted(90)} ${shifted(180)} ${shifted(270)}`,
    ];
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'palette-generator',
  name: 'Color Palette Generator',
  category: 'Design',
  description: 'Harmonies, shades, tints, and scales from a base color.',
  keywords: ['palette', 'color', 'harmony', 'shades', 'tints', 'scale'],
  sample: '#336699',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'harmonies', label: 'Harmonies' },
        { value: 'shades', label: 'Shades' },
        { value: 'tints', label: 'Tints' },
        { value: 'scale', label: 'Scale (50-950)' },
      ],
      default: 'harmonies',
    },
  ],
  transform: generatePalette,
};

export default tool;
