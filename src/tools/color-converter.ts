import type { ToolModule, ToolOptions, TransformResult } from './types';

export interface Rgba {
  r: number; // 0-255
  g: number;
  b: number;
  a: number; // 0-1
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHex(text: string): Rgba | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3 || hex.length === 4) {
    hex = [...hex].map((c) => c + c).join('');
  }
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return { r, g, b, a };
}

function parseRgb(text: string): Rgba | null {
  const match =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/i.exec(
      text,
    );
  if (!match) return null;
  const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (r > 255 || g > 255 || b > 255) return null;
  const a = match[4] === undefined ? 1 : Number(match[4]);
  if (!Number.isFinite(a) || a < 0 || a > 1) return null;
  return { r, g, b, a };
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
  return { r: clamp255((rgb[0] + m) * 255), g: clamp255((rgb[1] + m) * 255), b: clamp255((rgb[2] + m) * 255), a: 1 };
}

function parseHsl(text: string): Rgba | null {
  const match =
    /^hsla?\(\s*(\d+(?:\.\d+)?|\.\d+)\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*,\s*(\d+(?:\.\d+)?|\.\d+)%(?:\s*,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/i.exec(
      text,
    );
  if (!match) return null;
  const h = Number(match[1]);
  const s = Number(match[2]) / 100;
  const l = Number(match[3]) / 100;
  if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l) || s < 0 || s > 1 || l < 0 || l > 1) {
    return null;
  }
  const rgb = hslToRgb(h, s, l);
  if (match[4] !== undefined) {
    const a = Number(match[4]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return null;
    rgb.a = a;
  }
  return rgb;
}

function parseHsv(text: string): Rgba | null {
  const match =
    /^hsv\(\s*(\d+(?:\.\d+)?|\.\d+)\s*,\s*(\d+(?:\.\d+)?|\.\d+)%\s*,\s*(\d+(?:\.\d+)?|\.\d+)%(?:\s*,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/i.exec(
      text,
    );
  if (!match) return null;
  const h = Number(match[1]);
  const s = Number(match[2]) / 100;
  const v = Number(match[3]) / 100;
  if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(v) || s < 0 || s > 1 || v < 0 || v > 1) {
    return null;
  }
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let rgb: [number, number, number];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const out: Rgba = {
    r: clamp255((rgb[0] + m) * 255),
    g: clamp255((rgb[1] + m) * 255),
    b: clamp255((rgb[2] + m) * 255),
    a: 1,
  };
  if (match[4] !== undefined) {
    const a = Number(match[4]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return null;
    out.a = a;
  }
  return out;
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

function rgbToHsv({ r, g, b }: Rgba): { h: number; s: number; v: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  return { h: ((h % 360) + 360) % 360, s, v: max };
}

const hex2 = (n: number): string => clamp255(n).toString(16).padStart(2, '0').toUpperCase();

function formatLines(color: Rgba, primary: string): string {
  const { r, g, b, a } = color;
  const hasAlpha = a < 1;
  const hex = `#${hex2(r)}${hex2(g)}${hex2(b)}${hasAlpha ? hex2(a * 255) : ''}`;
  const rgb = hasAlpha
    ? `rgba(${r}, ${g}, ${b}, ${round2(a)})`
    : `rgb(${r}, ${g}, ${b})`;
  const hsl = rgbToHsl(color);
  const hslText = hasAlpha
    ? `hsla(${Math.round(hsl.h)}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%, ${round2(a)})`
    : `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%)`;
  const hsv = rgbToHsv(color);
  const hsvText = hasAlpha
    ? `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%, ${round2(a)})`
    : `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%)`;

  const lines: Record<string, string> = {
    hex: `HEX ${hex}`,
    rgb: `RGB ${rgb}`,
    hsl: `HSL ${hslText}`,
    hsv: `HSV ${hsvText}`,
  };
  const order = ['hex', 'rgb', 'hsl', 'hsv'].filter((k) => k !== primary);
  return [lines[primary] ?? lines.hex, ...order.map((k) => lines[k])].join('\n');
}

export function parseColor(text: string): Rgba | null {
  const trimmed = text.trim();
  return parseHex(trimmed) ?? parseRgb(trimmed) ?? parseHsl(trimmed) ?? parseHsv(trimmed);
}

export function convertColor(input: string, options: ToolOptions): TransformResult {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const color = parseColor(text);
  if (!color) {
    return {
      status: 'error',
      error: {
        message:
          'Not a recognized color. Expected #rgb, #rrggbb, #rrggbbaa, rgb(), hsl(), or hsv().',
      },
    };
  }
  const primary = String(options.format ?? 'hex');
  return { status: 'ok', output: formatLines(color, primary) };
}

const tool: ToolModule = {
  id: 'color-converter',
  name: 'Color Converter',
  category: 'Format & convert',
  description: 'Convert colors between HEX, RGB, HSL, and HSV.',
  keywords: ['color', 'hex', 'rgb', 'hsl', 'hsv', 'converter'],
  sample: '#336699',
  outputExtension: '.txt',
  options: [
    {
      key: 'format',
      label: 'Primary format',
      kind: 'select',
      choices: [
        { value: 'hex', label: 'HEX' },
        { value: 'rgb', label: 'RGB' },
        { value: 'hsl', label: 'HSL' },
        { value: 'hsv', label: 'HSV' },
      ],
      default: 'hex',
    },
  ],
  transform: convertColor,
};

export default tool;
