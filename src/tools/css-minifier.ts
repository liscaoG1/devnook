import type { ToolModule, ToolOptions, TransformResult } from './types';
import { scanCss } from './css-formatter';

export function minifyCss(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const segments = scanCss(input);
  let out = '';
  let depth = 0;
  for (const segment of segments) {
    if (segment.kind === 'comment') {
      if (segment.raw.startsWith('/*!')) out += segment.raw;
      continue;
    }
    if (segment.kind === 'string') {
      out += segment.raw;
      continue;
    }
    const collapsed = segment.raw.replace(/\s+/g, ' ');
    // Remove spaces around structural punctuation. Space before ':' is
    // only removed inside declaration blocks (depth > 0); at selector
    // level `a :hover` is a descendant combinator and must keep it.
    const chunks = collapsed.split(/([{}])/);
    for (let c = 0; c < chunks.length; c += 1) {
      const chunk = chunks[c];
      if (chunk === '{') {
        out = out.replace(/\s+$/, '');
        depth += 1;
        out += chunk;
        continue;
      }
      if (chunk === '}') {
        out = out.replace(/\s+$/, '').replace(/;$/, '');
        depth = Math.max(0, depth - 1);
        out += chunk;
        continue;
      }
      let processed = chunk
        .replace(depth === 0 ? /\s*([;,>+~])\s*/g : /\s*([;,])\s*/g, '$1')
        .replace(/:\s+/g, ':')
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')');
      if (depth > 0) processed = processed.replace(/\s+:/g, ':');
      if (chunks[c - 1] === '{') processed = processed.replace(/^\s+/, '');
      out += processed;
    }
  }
  out = out.replace(/;}/g, '}');
  return { status: 'ok', output: out.trim() };
}

const tool: ToolModule = {
  id: 'css-minifier',
  name: 'CSS Minifier',
  category: 'Format & convert',
  description: 'Minify CSS: strip comments and collapse whitespace safely.',
  keywords: ['css', 'minify', 'minifier', 'compress'],
  sample: 'a { color: red; } /* note */',
  outputExtension: '.css',
  options: [],
  transform: minifyCss,
};

export default tool;
