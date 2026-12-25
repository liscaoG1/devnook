import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const trimNum = (n: number): string => String(Math.round(n * 1000) / 1000);

function firstNumber(text: string): number | null {
  const match = /-?\d+(?:\.\d+)?/.exec(text);
  return match ? Number(match[0]) : null;
}

function gcd(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

export function convertCssUnits(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const mode = String(options.mode ?? 'px-rem');
  const num = (key: string, fallback: number): number => {
    const n = Number(options[key] ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  };

  switch (mode) {
    case 'px-rem': {
      const px = firstNumber(input);
      if (px === null || !Number.isFinite(px)) return fail('Expected a pixel value like 32 or 32px');
      const root = num('rootPx', 16);
      if (root <= 0) return fail('Root size must be positive');
      return { status: 'ok', output: `${trimNum(px / root)}rem` };
    }
    case 'rem-px': {
      const rem = firstNumber(input);
      if (rem === null || !Number.isFinite(rem)) return fail('Expected a rem value like 1.5rem');
      const root = num('rootPx', 16);
      if (root <= 0) return fail('Root size must be positive');
      return { status: 'ok', output: `${trimNum(rem * root)}px` };
    }
    case 'viewport': {
      const match = /(-?\d+(?:\.\d+)?)\s*(vw|vh|vmin|vmax)/i.exec(input);
      if (!match) return fail('Expected a viewport value like 50vw or 25vh');
      const value = Number(match[1]);
      if (!Number.isFinite(value)) return fail('Expected a finite viewport value');
      const unit = match[2].toLowerCase();
      const w = num('viewportW', 1280);
      const h = num('viewportH', 720);
      const base =
        unit === 'vw' ? w : unit === 'vh' ? h : unit === 'vmin' ? Math.min(w, h) : Math.max(w, h);
      return { status: 'ok', output: `${trimNum((value / 100) * base)}px` };
    }
    case 'grid-snap': {
      const px = firstNumber(input);
      if (px === null || !Number.isFinite(px)) return fail('Expected a pixel value');
      const grid = num('grid', 8);
      if (grid <= 0) return fail('Grid size must be positive');
      const snapped = Math.round(px / grid) * grid;
      return {
        status: 'ok',
        output: `${trimNum(px)}px → ${trimNum(snapped)}px`,
      };
    }
    case 'aspect-ratio': {
      const match = /(\d+)\s*(?:x|×|:|\/)\s*(\d+)/i.exec(input);
      if (!match) return fail('Expected dimensions like 1920x1080');
      const w = Number(match[1]);
      const h = Number(match[2]);
      if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w <= 0 || h <= 0) {
        return fail('Dimensions must be positive safe integers');
      }
      const d = gcd(w, h);
      return {
        status: 'ok',
        output: `${w / d}:${h / d}\n${trimNum((h / w) * 100)}%`,
      };
    }
    case 'dpi': {
      const px = firstNumber(input);
      if (px === null || !Number.isFinite(px)) return fail('Expected a pixel value');
      const dpi = num('dpi', 96);
      if (dpi <= 0) return fail('DPI must be positive');
      const inches = px / dpi;
      return {
        status: 'ok',
        output: `${trimNum(inches)}in (${trimNum(inches * 2.54)}cm)`,
      };
    }
    default:
      return fail(`Unknown mode "${mode}"`);
  }
}

const tool: ToolModule = {
  id: 'css-units',
  name: 'CSS Unit Converter',
  category: 'Design',
  description: 'px⇄rem, viewport units, grid snapping, aspect ratio, and DPI helpers.',
  keywords: ['css', 'units', 'px', 'rem', 'viewport', 'dpi', 'aspect ratio'],
  sample: '32',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'px-rem', label: 'px → rem' },
        { value: 'rem-px', label: 'rem → px' },
        { value: 'viewport', label: 'Viewport → px' },
        { value: 'grid-snap', label: 'Snap to grid' },
        { value: 'aspect-ratio', label: 'Aspect ratio' },
        { value: 'dpi', label: 'Pixels → print size' },
      ],
      default: 'px-rem',
    },
    { key: 'rootPx', label: 'Root font size (px)', kind: 'number', default: 16 },
    { key: 'viewportW', label: 'Viewport width (px)', kind: 'number', default: 1280 },
    { key: 'viewportH', label: 'Viewport height (px)', kind: 'number', default: 720 },
    { key: 'grid', label: 'Grid size (px)', kind: 'number', default: 8 },
    { key: 'dpi', label: 'DPI', kind: 'number', default: 96 },
  ],
  transform: convertCssUnits,
};

export default tool;
