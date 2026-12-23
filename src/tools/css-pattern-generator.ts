import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseColor } from './color-converter';

/**
 * A token is accepted when parseColor understands it, or when it still
 * looks like a CSS color: a hex token, a named-color word, or rgb()/rgba().
 */
function isCssColorToken(text: string): boolean {
  if (parseColor(text)) return true;
  if (/^#[\da-f]{3,8}$/i.test(text)) return true;
  if (/^[a-z]+$/i.test(text)) return true;
  if (/^rgba?\([\s\S]+\)$/i.test(text)) return true;
  return false;
}

function patternImage(
  pattern: string,
  color: string,
  size: number,
): string {
  switch (pattern) {
    case 'grid':
      return `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`;
    case 'stripes':
      return `repeating-linear-gradient(0deg, ${color}, ${color} 2px, transparent 2px, transparent ${size}px)`;
    case 'checker':
      return `conic-gradient(${color} 25%, transparent 0 50%, ${color} 0 75%, transparent 0)`;
    case 'diagonal':
      return `repeating-linear-gradient(45deg, ${color}, ${color} 2px, transparent 2px, transparent ${size}px)`;
    case 'dots':
    default:
      return `radial-gradient(circle, ${color} 1px, transparent 1px)`;
  }
}

export function generateCssPattern(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const pattern = String(options.pattern ?? options.type ?? 'dots')
    .trim()
    .toLowerCase();
  const color = String(
    options.color ?? options.foreground ?? '#00000033',
  ).trim();
  const background = String(
    options.background ??
      options.bgColor ??
      options.backgroundColor ??
      options.bg ??
      '#ffffff',
  ).trim();
  if (!isCssColorToken(color)) {
    return {
      status: 'error',
      error: { message: `"${color}" is not a recognized color` },
    };
  }
  if (!isCssColorToken(background)) {
    return {
      status: 'error',
      error: { message: `"${background}" is not a recognized color` },
    };
  }
  const sizeRaw = Number(options.size ?? 24);
  const size = Number.isFinite(sizeRaw)
    ? Math.max(1, Math.round(sizeRaw))
    : 24;
  const output = [
    `background-color: ${background};`,
    `background-image: ${patternImage(pattern, color, size)};`,
    `background-size: ${size}px ${size}px;`,
  ].join('\n');
  return { status: 'ok', output };
}

export const generatePattern = generateCssPattern;
export const generateCssPatternGenerator = generateCssPattern;

const tool: ToolModule = {
  id: 'css-pattern-generator',
  name: 'CSS Pattern Generator',
  category: 'Design',
  description:
    'Seamless background patterns (dots, grid, stripes, checker, diagonal) built from gradients.',
  keywords: ['pattern', 'css', 'background', 'dots', 'grid', 'stripes', 'checker', 'generator'],
  sample: 'Generate pattern',
  outputExtension: '.css',
  options: [
    {
      key: 'pattern',
      label: 'Pattern',
      kind: 'select',
      choices: [
        { value: 'dots', label: 'Dots' },
        { value: 'grid', label: 'Grid' },
        { value: 'stripes', label: 'Stripes' },
        { value: 'checker', label: 'Checker' },
        { value: 'diagonal', label: 'Diagonal' },
      ],
      default: 'dots',
    },
    { key: 'color', label: 'Pattern color', kind: 'text', default: '#00000033' },
    { key: 'background', label: 'Background color', kind: 'text', default: '#ffffff' },
    { key: 'size', label: 'Size (px)', kind: 'number', default: 24 },
  ],
  transform: generateCssPattern,
};

export default tool;
