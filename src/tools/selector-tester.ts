import type { ToolModule, ToolOptions, TransformResult } from './types';

interface SimpleNode {
  tag: string;
  attrs: Record<string, string>;
  children: SimpleNode[];
  textParts: string[];
  parent: SimpleNode | null;
}

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Za-z_:][A-Za-z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function parseSimpleDom(markup: string): SimpleNode {
  const root: SimpleNode = {
    tag: '#root',
    attrs: {},
    children: [],
    textParts: [],
    parent: null,
  };
  const stack: SimpleNode[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/?[^>]+>|[^<]+/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(markup)) !== null) {
    const token = match[0];
    if (token.startsWith('<!--') || token.startsWith('<!') || token.startsWith('<?')) {
      continue;
    }
    if (token.startsWith('</')) {
      const closeTag = token.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === closeTag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (token.startsWith('<')) {
      const selfClosing = token.endsWith('/>');
      const inner = token.slice(1, selfClosing ? -2 : -1).trim();
      const spaceIdx = inner.search(/\s/);
      const tag = (spaceIdx === -1 ? inner : inner.slice(0, spaceIdx)).toLowerCase();
      const attrRaw = spaceIdx === -1 ? '' : inner.slice(spaceIdx + 1);
      if (!tag) continue;
      const parent = stack[stack.length - 1];
      const node: SimpleNode = {
        tag,
        attrs: parseAttrs(attrRaw),
        children: [],
        textParts: [],
        parent,
      };
      parent.children.push(node);
      if (!selfClosing && !VOID_TAGS.has(tag)) {
        stack.push(node);
      }
      continue;
    }
    const parent = stack[stack.length - 1];
    parent.textParts.push(token);
  }
  return root;
}

function getText(node: SimpleNode): string {
  const parts: string[] = [...node.textParts];
  for (const child of node.children) {
    parts.push(getText(child));
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function serializeSimpleNode(node: SimpleNode): string {
  const attrStr = Object.entries(node.attrs)
    .map(([k, v]) => (v === '' ? k : `${k}="${v}"`))
    .join(' ');
  const open = attrStr ? `<${node.tag} ${attrStr}>` : `<${node.tag}>`;
  if (VOID_TAGS.has(node.tag)) return open;
  const inner = [
    ...node.textParts.map((t) => t.trim()).filter(Boolean),
    ...node.children.map(serializeSimpleNode),
  ].join('');
  return `${open}${inner}</${node.tag}>`;
}

function walkSimple(node: SimpleNode, out: SimpleNode[]): void {
  for (const child of node.children) {
    out.push(child);
    walkSimple(child, out);
  }
}

function matchesSimplePart(node: SimpleNode, part: string): boolean {
  let rest = part.trim();
  if (!rest || rest === '*') return true;

  // Pseudo-classes
  const pseudoMatches = rest.match(/:[a-z-]+(\([^)]*\))?/gi) ?? [];
  rest = rest.replace(/:[a-z-]+(\([^)]*\))?/gi, '');

  // Attribute selectors
  const attrMatches = rest.match(/\[[^\]]+\]/g) ?? [];
  rest = rest.replace(/\[[^\]]+\]/g, '');

  // Tag, #id, .class
  const classes: string[] = [];
  let id: string | null = null;
  let tag: string | null = null;

  const classRe = /\.([A-Za-z0-9_-]+)/g;
  let cm: RegExpExecArray | null;
  while ((cm = classRe.exec(rest)) !== null) classes.push(cm[1]);
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');

  const idMatch = /#([A-Za-z0-9_-]+)/.exec(rest);
  if (idMatch) {
    id = idMatch[1];
    rest = rest.replace(/#[A-Za-z0-9_-]+/, '');
  }
  if (rest && rest !== '*') tag = rest.toLowerCase();

  if (tag && node.tag !== tag) return false;
  if (id && node.attrs.id !== id) return false;
  if (classes.length > 0) {
    const nodeClasses = new Set((node.attrs.class ?? '').split(/\s+/).filter(Boolean));
    for (const c of classes) {
      if (!nodeClasses.has(c)) return false;
    }
  }

  for (const attrSel of attrMatches) {
    const inner = attrSel.slice(1, -1).trim();
    const opMatch = /^([A-Za-z0-9_.:-]+)\s*([*^$|~]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))$/.exec(inner);
    if (!opMatch) {
      if (!(inner in node.attrs)) return false;
      continue;
    }
    const [, attrName, op, q1, q2, q3] = opMatch;
    if (!(attrName in node.attrs)) return false;
    const actual = node.attrs[attrName];
    const expected = q1 ?? q2 ?? q3 ?? '';
    if (op === '=' && actual !== expected) return false;
    if (op === '^=' && !actual.startsWith(expected)) return false;
    if (op === '$=' && !actual.endsWith(expected)) return false;
    if (op === '*=' && !actual.includes(expected)) return false;
  }

  for (const pseudo of pseudoMatches) {
    const lower = pseudo.toLowerCase();
    const siblings = node.parent?.children ?? [];
    const idx = siblings.indexOf(node);
    if (lower === ':first-child' && idx !== 0) return false;
    if (lower === ':last-child' && idx !== siblings.length - 1) return false;
  }

  return true;
}

function querySimpleCss(root: SimpleNode, selector: string): SimpleNode[] {
  const all: SimpleNode[] = [];
  walkSimple(root, all);
  const groups = selector
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const matched = new Set<SimpleNode>();

  for (const group of groups) {
    const tokens = group.split(/\s*(>)\s*|\s+/).filter(Boolean);
    for (const candidate of all) {
      // Match tokens right-to-left
      let ti = tokens.length - 1;
      if (!matchesSimplePart(candidate, tokens[ti])) continue;
      ti -= 1;
      let cur: SimpleNode | null = candidate;
      let ok = true;
      while (ti >= 0 && cur) {
        if (tokens[ti] === '>') {
          ti -= 1;
          cur = cur.parent;
          if (!cur || cur.tag === '#root' || !matchesSimplePart(cur, tokens[ti])) {
            ok = false;
            break;
          }
          ti -= 1;
        } else {
          let anc: SimpleNode | null = cur.parent;
          let found = false;
          while (anc && anc.tag !== '#root') {
            if (matchesSimplePart(anc, tokens[ti])) {
              cur = anc;
              found = true;
              break;
            }
            anc = anc.parent;
          }
          if (!found) {
            ok = false;
            break;
          }
          ti -= 1;
        }
      }
      if (ok && ti < 0) matched.add(candidate);
    }
  }
  return [...matched];
}

function querySimpleXPath(root: SimpleNode, expr: string): Array<SimpleNode | string> {
  const trimmed = expr.trim();
  const segments =
    trimmed.match(/(?:\/\/|\/)(?:[^/[\]"']|\[[^\]]*\]|"[^"]*"|'[^']*')+/g) ?? [];
  let current: Array<SimpleNode | string> = [root];

  for (const seg of segments) {
    const recursive = seg.startsWith('//');
    const body = seg.replace(/^\/+/, '');
    if (!body) continue;

    if (body === 'text()') {
      current = current
        .filter((n): n is SimpleNode => typeof n !== 'string')
        .map((n) => getText(n));
      continue;
    }
    if (body.startsWith('@')) {
      const attrName = body.slice(1);
      current = current
        .filter((n): n is SimpleNode => typeof n !== 'string' && attrName in n.attrs)
        .map((n) => n.attrs[attrName]);
      continue;
    }

    const predMatch = /^([A-Za-z0-9_:*.-]+)(?:\[(.+)\])?$/.exec(body);
    if (!predMatch) {
      throw new Error(`Unsupported XPath segment "${seg}".`);
    }
    const [, tagName, pred] = predMatch;
    const next: SimpleNode[] = [];

    for (const item of current) {
      if (typeof item === 'string') continue;
      const pool: SimpleNode[] = [];
      if (recursive) {
        walkSimple(item, pool);
      } else {
        pool.push(...item.children);
      }
      const tagFiltered = pool.filter(
        (n) => tagName === '*' || n.tag === tagName.toLowerCase(),
      );
      if (!pred) {
        next.push(...tagFiltered);
      } else if (/^\d+$/.test(pred.trim())) {
        const idx = Number.parseInt(pred.trim(), 10) - 1;
        if (tagFiltered[idx]) next.push(tagFiltered[idx]);
      } else {
        const eqAttr = /^@([A-Za-z0-9_.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')$/.exec(pred.trim());
        const hasAttr = /^@([A-Za-z0-9_.:-]+)$/.exec(pred.trim());
        const containsAttr = /^contains\(\s*@([A-Za-z0-9_.:-]+)\s*,\s*(?:"([^"]*)"|'([^']*)')\s*\)$/.exec(pred.trim());
        for (const n of tagFiltered) {
          if (eqAttr) {
            const val = eqAttr[2] ?? eqAttr[3] ?? '';
            if (n.attrs[eqAttr[1]] === val) next.push(n);
          } else if (hasAttr) {
            if (hasAttr[1] in n.attrs) next.push(n);
          } else if (containsAttr) {
            const sub = containsAttr[2] ?? containsAttr[3] ?? '';
            if ((n.attrs[containsAttr[1]] ?? '').includes(sub)) next.push(n);
          }
        }
      }
    }
    current = next;
  }

  return current;
}

export function testSelector(
  markup: string,
  options: ToolOptions = {},
  selectorInput = '',
): TransformResult {
  const query = selectorInput.trim();
  if (!markup.trim()) {
    return { status: 'error', error: { message: 'Paste HTML or XML markup in the primary pane.' } };
  }
  if (!query) {
    return { status: 'error', error: { message: 'Enter a CSS selector or XPath expression in the second pane.' } };
  }

  const mode = options.mode === 'xpath' ? 'xpath' : 'css';
  const docType = options.docType === 'xml' ? 'application/xml' : 'text/html';
  const extract =
    options.extract === 'text'
      ? 'text'
      : options.extract === 'attributes'
        ? 'attributes'
        : 'markup';

  // Use native DOMParser + XPathEvaluator in browsers for full spec support;
  // fall back to pure-TS parser in Node test environments.
  if (typeof DOMParser !== 'undefined' && typeof document !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(markup, docType);
      if (docType === 'application/xml') {
        const parseErr = doc.querySelector('parsererror');
        if (parseErr) {
          return {
            status: 'error',
            error: { message: parseErr.textContent?.trim() || 'Invalid XML document.' },
          };
        }
      }

      const serializer = new XMLSerializer();
      const items: unknown[] = [];
      if (mode === 'css') {
        const matches = doc.querySelectorAll(query);
        for (const el of matches) {
          if (extract === 'text') {
            items.push((el.textContent ?? '').replace(/\s+/g, ' ').trim());
          } else if (extract === 'attributes') {
            const attrs: Record<string, string> = {};
            for (const attr of el.attributes) attrs[attr.name] = attr.value;
            items.push({ tag: el.tagName.toLowerCase(), attributes: attrs });
          } else {
            items.push(serializer.serializeToString(el));
          }
        }
      } else {
        const snap = doc.evaluate(query, doc, null, 7, null);
        for (let i = 0; i < snap.snapshotLength; i += 1) {
          const node = snap.snapshotItem(i);
          if (!node) continue;
          if (node.nodeType === 1) {
            const el = node as Element;
            if (extract === 'text') {
              items.push((el.textContent ?? '').replace(/\s+/g, ' ').trim());
            } else if (extract === 'attributes') {
              const attrs: Record<string, string> = {};
              for (const attr of el.attributes) attrs[attr.name] = attr.value;
              items.push({ tag: el.tagName.toLowerCase(), attributes: attrs });
            } else {
              items.push(serializer.serializeToString(el));
            }
          } else {
            items.push(node.nodeValue ?? node.textContent ?? '');
          }
        }
      }

      return {
        status: 'ok',
        output: JSON.stringify(
          { mode, query, matchCount: items.length, matches: items },
          null,
          2,
        ),
      };
    } catch (err) {
      return {
        status: 'error',
        error: { message: err instanceof Error ? err.message : 'Invalid selector or XPath expression.' },
      };
    }
  }

  // Node / pure-TS fallback
  try {
    const dom = parseSimpleDom(markup);
    const items: unknown[] = [];
    if (mode === 'css') {
      const matches = querySimpleCss(dom, query);
      for (const el of matches) {
        if (extract === 'text') items.push(getText(el));
        else if (extract === 'attributes') items.push({ tag: el.tag, attributes: el.attrs });
        else items.push(serializeSimpleNode(el));
      }
    } else {
      const matches = querySimpleXPath(dom, query);
      for (const item of matches) {
        if (typeof item === 'string') {
          items.push(item);
        } else if (extract === 'text') {
          items.push(getText(item));
        } else if (extract === 'attributes') {
          items.push({ tag: item.tag, attributes: item.attrs });
        } else {
          items.push(serializeSimpleNode(item));
        }
      }
    }
    return {
      status: 'ok',
      output: JSON.stringify(
        { mode, query, matchCount: items.length, matches: items },
        null,
        2,
      ),
    };
  } catch (err) {
    return {
      status: 'error',
      error: { message: err instanceof Error ? err.message : 'Invalid selector or XPath expression.' },
    };
  }
}

const tool: ToolModule = {
  id: 'selector-tester',
  name: 'CSS & XPath Selector Tester',
  category: 'Test & compare',
  description:
    'Test CSS selectors and XPath queries against HTML or XML markup locally with match extraction.',
  keywords: ['css', 'xpath', 'selector', 'dom', 'html', 'xml', 'query', 'scrape'],
  sample:
    '<nav id="main">\n  <ul class="list">\n    <li data-id="1"><a class="nav-link" href="/docs">Docs</a></li>\n    <li data-id="2"><a class="nav-link active" href="/tools">Tools</a></li>\n  </ul>\n</nav>',
  secondarySample: 'ul.list > li a.nav-link',
  outputExtension: '.json',
  options: [
    {
      key: 'mode',
      label: 'Query language',
      kind: 'select',
      choices: [
        { value: 'css', label: 'CSS Selector' },
        { value: 'xpath', label: 'XPath' },
      ],
      default: 'css',
    },
    {
      key: 'docType',
      label: 'Document',
      kind: 'select',
      choices: [
        { value: 'html', label: 'HTML' },
        { value: 'xml', label: 'XML' },
      ],
      default: 'html',
    },
    {
      key: 'extract',
      label: 'Extract',
      kind: 'select',
      choices: [
        { value: 'markup', label: 'Matched HTML / XML' },
        { value: 'text', label: 'Text content' },
        { value: 'attributes', label: 'Tag & attributes' },
      ],
      default: 'markup',
    },
  ],
  transform: testSelector,
};

export default tool;
