import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

const CSS_FILES = [
  'src/styles.css',
  'src/styles/workbench-motion.css',
  'src/styles/files-motion.css',
  'src/components/workbench.css',
  'src/files/fileTools.css',
] as const;

const MODULAR_MOTION_FILES = [
  'src/styles/workbench-motion.css',
  'src/styles/files-motion.css',
] as const;

const FORBIDDEN_LAYOUT_PROPERTIES = new Set([
  'all',
  'bottom',
  'column-gap',
  'font-size',
  'gap',
  'height',
  'left',
  'margin',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'margin-top',
  'max-height',
  'max-width',
  'min-height',
  'min-width',
  'padding',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'padding-top',
  'right',
  'row-gap',
  'top',
  'width',
]);

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

interface CssRule {
  selector: string;
  body: string;
  inReducedMotion: boolean;
}

interface KeyframeBlock {
  name: string;
  body: string;
}

function findMatchingBrace(text: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseCss(
  rawCss: string,
): { rules: CssRule[]; keyframes: KeyframeBlock[]; reducedMotionBlocks: string[] } {
  const css = stripCssComments(rawCss);
  const rules: CssRule[] = [];
  const keyframes: KeyframeBlock[] = [];
  const reducedMotionBlocks: string[] = [];

  function walk(block: string, inReducedMotion: boolean): void {
    let i = 0;
    while (i < block.length) {
      while (i < block.length && /\s/.test(block[i])) i += 1;
      if (i >= block.length) break;

      const braceOpen = block.indexOf('{', i);
      const semicolon = block.indexOf(';', i);

      if (semicolon !== -1 && (braceOpen === -1 || semicolon < braceOpen)) {
        i = semicolon + 1;
        continue;
      }
      if (braceOpen === -1) break;

      const header = block.slice(i, braceOpen).trim();
      const braceClose = findMatchingBrace(block, braceOpen);
      if (braceClose === -1) break;

      const inner = block.slice(braceOpen + 1, braceClose);
      if (header.startsWith('@keyframes')) {
        const name = header.replace(/^@keyframes\s+/, '').trim();
        keyframes.push({ name, body: inner });
      } else if (header.startsWith('@media')) {
        const isReduced = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/.test(header);
        if (isReduced) {
          reducedMotionBlocks.push(inner);
        }
        walk(inner, inReducedMotion || isReduced);
      } else if (header.startsWith('@')) {
        walk(inner, inReducedMotion);
      } else {
        rules.push({ selector: header, body: inner, inReducedMotion });
      }
      i = braceClose + 1;
    }
  }

  walk(css, false);
  return { rules, keyframes, reducedMotionBlocks };
}

function parseDeclarations(body: string): Array<{ prop: string; value: string }> {
  const declarations: Array<{ prop: string; value: string }> = [];
  let start = 0;
  let parenDepth = 0;

  for (let i = 0; i <= body.length; i += 1) {
    const ch = body[i] ?? ';';
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if ((ch === ';' || i === body.length) && parenDepth === 0) {
      const segment = body.slice(start, i).trim();
      start = i + 1;
      if (!segment) continue;
      const colon = segment.indexOf(':');
      if (colon === -1) continue;
      const prop = segment.slice(0, colon).trim().toLowerCase();
      const value = segment.slice(colon + 1).trim();
      declarations.push({ prop, value });
    }
  }

  return declarations;
}

function splitTopLevelCommas(value: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let parenDepth = 0;

  for (let i = 0; i <= value.length; i += 1) {
    const ch = value[i] ?? ',';
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if ((ch === ',' || i === value.length) && parenDepth === 0) {
      const item = value.slice(start, i).trim();
      if (item) parts.push(item);
      start = i + 1;
    }
  }

  return parts;
}

function extractTransitionProperties(value: string): string[] {
  const stripped = value.replace(/!important\s*$/i, '').trim();
  if (stripped === 'none') return ['none'];
  return splitTopLevelCommas(stripped)
    .map((layer) => layer.split(/\s+/)[0]?.toLowerCase() ?? '')
    .filter(Boolean);
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i <= selector.length; i += 1) {
    const ch = selector[i] ?? ',';
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;
    else if ((ch === ',' || i === selector.length) && parenDepth === 0 && bracketDepth === 0) {
      const part = selector.slice(start, i).trim().replace(/\s+/g, ' ');
      if (part) parts.push(part);
      start = i + 1;
    }
  }

  return parts;
}

function extractKeyframeProperties(body: string): string[] {
  const props: string[] = [];
  const { rules } = parseCss(body);
  for (const rule of rules) {
    for (const decl of parseDeclarations(rule.body)) {
      props.push(decl.prop);
    }
  }
  return props;
}

function collectProductionTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectProductionTsFiles(full));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.d.ts')
    ) {
      results.push(full);
    }
  }
  return results;
}

function stripTsComments(source: string): string {
  let out = '';
  let i = 0;
  let state: 'code' | 'line' | 'block' | 'single' | 'double' | 'template' = 'code';

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1] ?? '';

    if (state === 'line') {
      if (ch === '\n') {
        out += '\n';
        state = 'code';
      }
      i += 1;
      continue;
    }

    if (state === 'block') {
      if (ch === '*' && next === '/') {
        state = 'code';
        i += 2;
      } else {
        if (ch === '\n') out += '\n';
        i += 1;
      }
      continue;
    }

    if (state === 'single' || state === 'double' || state === 'template') {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += next;
        i += 2;
        continue;
      }
      if (
        (state === 'single' && ch === "'") ||
        (state === 'double' && ch === '"') ||
        (state === 'template' && ch === '`')
      ) {
        state = 'code';
      }
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      state = 'line';
      i += 2;
    } else if (ch === '/' && next === '*') {
      state = 'block';
      i += 2;
    } else {
      out += ch;
      if (ch === "'") state = 'single';
      else if (ch === '"') state = 'double';
      else if (ch === '`') state = 'template';
      i += 1;
    }
  }

  return out;
}

describe('CSS bundling contract', () => {
  it('imports core and modular motion stylesheets in src/main.ts', () => {
    const mainSource = readRepoFile('src/main.ts');
    expect(mainSource).toMatch(/import\s+['"]\.\/styles\.css['"];/);
    expect(mainSource).toMatch(/import\s+['"]\.\/styles\/workbench-motion\.css['"];/);
    expect(mainSource).toMatch(/import\s+['"]\.\/styles\/files-motion\.css['"];/);
  });
});

describe('GPU-composited motion & zero layout-property transitions', () => {
  it('animates only transform and opacity across all @keyframes blocks', () => {
    let totalKeyframes = 0;
    const definedKeyframes = new Set<string>();

    for (const file of CSS_FILES) {
      const { keyframes } = parseCss(readRepoFile(file));
      totalKeyframes += keyframes.length;
      for (const frame of keyframes) {
        definedKeyframes.add(frame.name);
        const props = extractKeyframeProperties(frame.body);
        expect(props.length, `${file} @keyframes ${frame.name}`).toBeGreaterThan(0);
        for (const prop of props) {
          expect(
            ['transform', 'opacity'],
            `${file} @keyframes ${frame.name} animates disallowed property "${prop}"`,
          ).toContain(prop);
        }
      }
    }

    expect(totalKeyframes).toBeGreaterThan(0);
    for (const expectedName of [
      'jk-content-enter',
      'jk-star-pop',
      'jk-scrim-in',
      'jk-panel-in',
      'jk-banner-in',
      'jk-menu-in',
      'jk-pane-in',
      'jk-float-in',
      'jk-crumb-in',
      'jk-pop-in',
      'jk-pulse-opacity',
      'jk-bar-grow',
    ]) {
      expect(definedKeyframes.has(expectedName), `Missing @keyframes ${expectedName}`).toBe(
        true,
      );
    }
  });

  it('allows only transform and opacity transitions in modular motion stylesheets', () => {
    for (const file of MODULAR_MOTION_FILES) {
      const { rules } = parseCss(readRepoFile(file));
      for (const rule of rules) {
        for (const decl of parseDeclarations(rule.body)) {
          if (decl.prop !== 'transition' && decl.prop !== 'transition-property') {
            continue;
          }
          const props = extractTransitionProperties(decl.value);
          if (rule.inReducedMotion) {
            expect(props, `${file} ${rule.selector}`).toEqual(['none']);
          } else {
            for (const prop of props) {
              expect(
                ['transform', 'opacity'],
                `${file} (${rule.selector}) transitions disallowed property "${prop}"`,
              ).toContain(prop);
            }
          }
        }
      }
    }
  });

  it('has zero layout-geometry transitions across all CSS files and fixes .jk-skip-link', () => {
    for (const file of CSS_FILES) {
      const { rules } = parseCss(readRepoFile(file));
      for (const rule of rules) {
        for (const decl of parseDeclarations(rule.body)) {
          if (decl.prop !== 'transition' && decl.prop !== 'transition-property') {
            continue;
          }
          const props = extractTransitionProperties(decl.value);
          for (const prop of props) {
            expect(
              FORBIDDEN_LAYOUT_PROPERTIES.has(prop),
              `${file} (${rule.selector}) transitions layout property "${prop}"`,
            ).toBe(false);
          }
        }
      }
    }

    const { rules: styleRules } = parseCss(readRepoFile('src/styles.css'));
    const skipLinkRule = styleRules.find((rule) =>
      splitSelectorList(rule.selector).includes('.jk-skip-link'),
    );
    expect(skipLinkRule).toBeDefined();
    const skipLinkDecls = parseDeclarations(skipLinkRule!.body);
    const skipTransition = skipLinkDecls.find((d) => d.prop === 'transition');
    expect(skipTransition).toBeDefined();
    const skipProps = extractTransitionProperties(skipTransition!.value);
    expect(skipProps).toContain('transform');
    expect(skipProps).toContain('opacity');
    expect(skipProps).not.toContain('top');
  });
});

describe('Motion tokens & prefers-reduced-motion coverage', () => {
  it('defines shared motion tokens in src/styles.css', () => {
    const styles = readRepoFile('src/styles.css');
    for (const token of [
      '--jk-ease-out',
      '--jk-ease-spring',
      '--jk-dur-fast',
      '--jk-dur-base',
    ]) {
      expect(styles).toContain(`${token}:`);
    }
  });

  it('includes @media (prefers-reduced-motion: reduce) in every stylesheet', () => {
    for (const file of CSS_FILES) {
      const { reducedMotionBlocks } = parseCss(readRepoFile(file));
      expect(
        reducedMotionBlocks.length,
        `${file} must include @media (prefers-reduced-motion: reduce)`,
      ).toBeGreaterThan(0);
    }
  });

  it('neutralizes every transition, animation, and transform selector in modular motion stylesheets', () => {
    for (const file of MODULAR_MOTION_FILES) {
      const { rules } = parseCss(readRepoFile(file));

      const transitionedSelectors = new Set<string>();
      const animatedSelectors = new Set<string>();
      const transformedSelectors = new Set<string>();

      const reducedTransitionSelectors = new Set<string>();
      const reducedAnimationSelectors = new Set<string>();
      const reducedTransformSelectors = new Set<string>();

      for (const rule of rules) {
        const selectors = splitSelectorList(rule.selector);
        const decls = parseDeclarations(rule.body);
        for (const decl of decls) {
          if (!rule.inReducedMotion) {
            if (
              (decl.prop === 'transition' || decl.prop === 'transition-property') &&
              decl.value !== 'none'
            ) {
              for (const sel of selectors) transitionedSelectors.add(sel);
            } else if (
              (decl.prop === 'animation' || decl.prop === 'animation-name') &&
              decl.value !== 'none'
            ) {
              for (const sel of selectors) animatedSelectors.add(sel);
            } else if (decl.prop === 'transform' && decl.value !== 'none') {
              for (const sel of selectors) transformedSelectors.add(sel);
            }
          } else {
            if (
              (decl.prop === 'transition' || decl.prop === 'transition-property') &&
              decl.value === 'none'
            ) {
              for (const sel of selectors) reducedTransitionSelectors.add(sel);
            } else if (
              (decl.prop === 'animation' || decl.prop === 'animation-name') &&
              decl.value === 'none'
            ) {
              for (const sel of selectors) reducedAnimationSelectors.add(sel);
            } else if (decl.prop === 'transform' && decl.value === 'none') {
              for (const sel of selectors) reducedTransformSelectors.add(sel);
            }
          }
        }
      }

      for (const sel of transitionedSelectors) {
        expect(
          reducedTransitionSelectors.has(sel),
          `${file} missing transition: none in reduced motion for "${sel}"`,
        ).toBe(true);
      }
      for (const sel of animatedSelectors) {
        expect(
          reducedAnimationSelectors.has(sel),
          `${file} missing animation: none in reduced motion for "${sel}"`,
        ).toBe(true);
      }
      for (const sel of transformedSelectors) {
        expect(
          reducedTransformSelectors.has(sel),
          `${file} missing transform: none in reduced motion for "${sel}"`,
        ).toBe(true);
      }
    }
  });

  it('covers core motion selectors and preserves .jk-mobile-search resting offset in src/styles.css', () => {
    const { rules } = parseCss(readRepoFile('src/styles.css'));
    const reducedRules = rules.filter((r) => r.inReducedMotion);

    const hasGlobalReset = reducedRules.some((rule) => {
      const selectors = splitSelectorList(rule.selector);
      const decls = parseDeclarations(rule.body);
      const hasStar =
        selectors.includes('*') &&
        selectors.includes('*::before') &&
        selectors.includes('*::after');
      const hasAnimNone = decls.some(
        (d) => d.prop === 'animation' && d.value.startsWith('none'),
      );
      const hasTransNone = decls.some(
        (d) => d.prop === 'transition' && d.value.startsWith('none'),
      );
      return hasStar && hasAnimNone && hasTransNone;
    });
    expect(hasGlobalReset).toBe(true);

    const reducedTransformValues = new Map<string, string>();
    for (const rule of reducedRules) {
      const decls = parseDeclarations(rule.body);
      const transformDecl = decls.find((d) => d.prop === 'transform');
      if (!transformDecl) continue;
      for (const sel of splitSelectorList(rule.selector)) {
        reducedTransformValues.set(sel, transformDecl.value);
      }
    }

    for (const sel of [
      '.jk-sidebar-brand:hover .jk-brand-mark',
      '.jk-sidebar-brand:active .jk-brand-mark',
      '.jk-mobile-brand:hover .jk-brand-mark',
      '.jk-mobile-brand:active .jk-brand-mark',
      '.jk-sidebar-search:active',
      '.jk-topbar-search:active',
      '.jk-side-nav-item:active',
      '.jk-side-group-toggle:active',
      '.jk-side-tool-link:active',
      '.jk-mobile-nav-item:active',
      '.jk-theme-button:active',
      '.jk-density-button:active',
      '.jk-search-result:active',
      '.jk-search-result:hover .jk-category-tile',
      '.jk-search-result.is-active .jk-category-tile',
      '.jk-back-top:hover',
      '.jk-back-top:active',
      '.jk-button:active:not(:disabled)',
      '.jk-chip:active:not(:disabled)',
    ]) {
      expect(
        reducedTransformValues.get(sel),
        `src/styles.css reduced motion should reset transform for "${sel}"`,
      ).toBe('none');
    }

    expect(reducedTransformValues.get('.jk-mobile-search')).toBe('translateY(-12px)');
    expect(reducedTransformValues.get('.jk-mobile-search:active')).toBe('translateY(-12px)');
  });
});

describe('Repository security & storage hygiene', () => {
  it('isolates browser storage usage exclusively to src/app/store.ts', () => {
    const files = collectProductionTsFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(0);

    const storageToken = new RegExp(`\\b${'local'}${'Storage'}\\b`);
    const offending: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
      if (rel === 'src/app/store.ts') continue;
      const code = stripTsComments(readFileSync(file, 'utf8'));
      if (storageToken.test(code)) {
        offending.push(rel);
      }
    }

    expect(offending).toEqual([]);
  });

  it('contains zero unsafe HTML or eval sinks in production TypeScript files', () => {
    const files = collectProductionTsFiles(SRC_DIR);
    const htmlToken = new RegExp(`\\b${'inner'}${'HTML'}\\b`);
    const evalToken = new RegExp(`\\b${'ev'}${'al'}\\s*\\(`);
    const offendingHtml: string[] = [];
    const offendingEval: string[] = [];

    for (const file of files) {
      const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
      const code = stripTsComments(readFileSync(file, 'utf8'));
      if (htmlToken.test(code)) {
        offendingHtml.push(rel);
      }
      if (evalToken.test(code)) {
        offendingEval.push(rel);
      }
    }

    expect(offendingHtml).toEqual([]);
    expect(offendingEval).toEqual([]);
  });
});
