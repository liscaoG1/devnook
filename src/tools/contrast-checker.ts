import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor, type Rgba } from './color-converter';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function luminance({ r, g, b }: Rgba): number {
  const channel = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: Rgba, b: Rgba): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

export function checkContrast(
  input: string,
  _options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  if (secondary === undefined || secondary.trim() === '') {
    return fail('Second input is empty; provide the background color');
  }
  const fg = parseColor(input);
  if (!fg) return fail(`Foreground "${input.trim()}" is not a recognized color`);
  const bg = parseColor(secondary);
  if (!bg) return fail(`Background "${secondary.trim()}" is not a recognized color`);

  const ratio = contrastRatio(fg, bg);
  const verdict = (threshold: number): string => (ratio >= threshold ? 'PASS' : 'FAIL');
  const output = [
    `Ratio: ${ratio.toFixed(2)}:1`,
    `AA normal text: ${verdict(4.5)}`,
    `AA large text: ${verdict(3)}`,
    `AAA normal text: ${verdict(7)}`,
    `AAA large text: ${verdict(4.5)}`,
    `UI components: ${verdict(3)}`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'contrast-checker',
  name: 'Contrast Checker',
  category: 'Design',
  description: 'WCAG 2 contrast ratio between foreground and background colors.',
  keywords: ['contrast', 'wcag', 'accessibility', 'aa', 'aaa', 'color'],
  sample: '#1a1a1a',
  secondarySample: '#ffffff',
  outputExtension: '.txt',
  options: [],
  transform: checkContrast,
};

export default tool;
