import type { ToolModule, ToolOptions, TransformResult } from './types';

export function generateCssNoise(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const opacityRaw = Number(options.opacity ?? options.opacityPercent ?? 50);
  const opacity = Number.isFinite(opacityRaw)
    ? Math.round(Math.max(0, Math.min(100, opacityRaw)))
    : 50;
  const alpha = opacity / 100;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">` +
    `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" ` +
    `numOctaves="4" stitchTiles="stitch"/></filter>` +
    `<rect width="100%" height="100%" filter="url(#n)" opacity="${alpha}"/></svg>`;
  const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return { status: 'ok', output: `background-image: url("${uri}");` };
}

export const generateNoise = generateCssNoise;
export const generateCssNoiseGenerator = generateCssNoise;

const tool: ToolModule = {
  id: 'css-noise-generator',
  name: 'CSS Noise Generator',
  category: 'Design',
  description:
    'Film-grain background texture as an inline SVG feTurbulence data URI.',
  keywords: ['noise', 'grain', 'texture', 'svg', 'feTurbulence', 'css', 'background', 'generator'],
  sample: 'Generate noise',
  outputExtension: '.css',
  options: [
    { key: 'opacity', label: 'Opacity (%)', kind: 'number', default: 50 },
  ],
  transform: generateCssNoise,
};

export default tool;
