import type { ToolModule, ToolOptions, TransformResult } from './types';

const trimNum = (n: number): string => String(Math.round(n * 1000) / 1000);

export function generateClamp(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const num = (key: string, fallback: number): number => {
    const n = Number(options[key] ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  };
  const minSize = num('minSize', 16);
  const maxSize = num('maxSize', 24);
  const minViewport = num('minViewport', 360);
  const maxViewport = num('maxViewport', 1200);

  if (minSize < 0 || maxSize < minSize) {
    return {
      status: 'error',
      error: { message: 'Min size must be >= 0 and <= max size' },
    };
  }
  if (minViewport < 0 || maxViewport <= minViewport) {
    return {
      status: 'error',
      error: { message: 'Max viewport must be greater than min viewport' },
    };
  }

  const slope = (maxSize - minSize) / (maxViewport - minViewport);
  const intercept = minSize - slope * minViewport;
  const vw = slope * 100;
  const middle =
    Math.abs(vw) < 0.0005
      ? `${trimNum(minSize)}px`
      : Math.abs(intercept) < 0.0005
        ? `${trimNum(vw)}vw`
        : intercept <= -0.0005
          ? `calc(${trimNum(vw)}vw - ${trimNum(Math.abs(intercept))}px)`
          : `calc(${trimNum(intercept)}px + ${trimNum(vw)}vw)`;
  return {
    status: 'ok',
    output: `font-size: clamp(${trimNum(minSize)}px, ${middle}, ${trimNum(maxSize)}px);`,
  };
}

const tool: ToolModule = {
  id: 'clamp-generator',
  name: 'CSS clamp() Generator',
  category: 'Design',
  description: 'Fluid font sizes and spacing between two viewport widths.',
  keywords: ['clamp', 'css', 'fluid', 'responsive', 'font size'],
  sample: 'Generate clamp',
  outputExtension: '.css',
  options: [
    { key: 'minSize', label: 'Min size (px)', kind: 'number', default: 16 },
    { key: 'maxSize', label: 'Max size (px)', kind: 'number', default: 24 },
    { key: 'minViewport', label: 'Min viewport (px)', kind: 'number', default: 360 },
    { key: 'maxViewport', label: 'Max viewport (px)', kind: 'number', default: 1200 },
  ],
  transform: generateClamp,
};

export default tool;
