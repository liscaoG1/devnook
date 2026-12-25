function isSimpleIdent(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

export function formatJsonPathSegment(key: string | number): string {
  if (typeof key === 'number') return `[${key}]`;
  return isSimpleIdent(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

export function formatJsPathSegment(key: string | number): string {
  if (typeof key === 'number') return `[${key}]`;
  return isSimpleIdent(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

function copyWithFeedback(button: HTMLButtonElement, text: string, original: string): void {
  void navigator.clipboard?.writeText(text);
  button.textContent = 'Copied';
  setTimeout(() => {
    button.textContent = original;
  }, 1100);
}

function createCopyChip(label: string, path: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'jk-json-tree-chip';
  btn.textContent = label;
  btn.title = `Copy ${path}`;
  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    copyWithFeedback(btn, path, label);
  });
  return btn;
}

function formatPrimitive(value: unknown): { text: string; cls: string } {
  if (value === null) return { text: 'null', cls: 'is-null' };
  if (typeof value === 'string') return { text: JSON.stringify(value), cls: 'is-string' };
  if (typeof value === 'number') return { text: String(value), cls: 'is-number' };
  if (typeof value === 'boolean') return { text: String(value), cls: 'is-bool' };
  return { text: String(value), cls: '' };
}

function renderNode(
  keyLabel: string | number | null,
  value: unknown,
  jsonPath: string,
  jsPath: string,
  depth: number,
): HTMLElement {
  const isArray = Array.isArray(value);
  const isObject = !isArray && value !== null && typeof value === 'object';

  if (isArray || isObject) {
    const entries: Array<[string | number, unknown]> = isArray
      ? (value as unknown[]).map((v, i) => [i, v])
      : Object.entries(value as Record<string, unknown>);

    const details = document.createElement('details');
    details.className = 'jk-json-tree-branch';
    if (depth < 2) details.open = true;

    const summary = document.createElement('summary');
    summary.className = 'jk-json-tree-row';

    if (keyLabel !== null) {
      const keySpan = document.createElement('span');
      keySpan.className = 'jk-json-tree-key';
      keySpan.textContent = typeof keyLabel === 'number' ? `[${keyLabel}]` : keyLabel;
      summary.appendChild(keySpan);
    }

    const typeSpan = document.createElement('span');
    typeSpan.className = 'jk-json-tree-meta';
    typeSpan.textContent = isArray
      ? `Array(${entries.length})`
      : `{${entries.length} ${entries.length === 1 ? 'key' : 'keys'}}`;
    summary.appendChild(typeSpan);

    const actions = document.createElement('span');
    actions.className = 'jk-json-tree-actions';
    actions.append(
      createCopyChip('$.path', jsonPath),
      createCopyChip('js', jsPath),
    );
    summary.appendChild(actions);
    details.appendChild(summary);

    const childrenWrap = document.createElement('div');
    childrenWrap.className = 'jk-json-tree-children';
    const maxRender = 250;
    for (let i = 0; i < Math.min(entries.length, maxRender); i += 1) {
      const [k, childVal] = entries[i];
      childrenWrap.appendChild(
        renderNode(
          k,
          childVal,
          `${jsonPath}${formatJsonPathSegment(k)}`,
          `${jsPath}${formatJsPathSegment(k)}`,
          depth + 1,
        ),
      );
    }
    if (entries.length > maxRender) {
      const trunc = document.createElement('p');
      trunc.className = 'jk-json-tree-truncated';
      trunc.textContent = `… ${entries.length - maxRender} more items truncated for responsiveness.`;
      childrenWrap.appendChild(trunc);
    }
    details.appendChild(childrenWrap);
    return details;
  }

  const leaf = document.createElement('div');
  leaf.className = 'jk-json-tree-leaf jk-json-tree-row';

  if (keyLabel !== null) {
    const keySpan = document.createElement('span');
    keySpan.className = 'jk-json-tree-key';
    keySpan.textContent = typeof keyLabel === 'number' ? `[${keyLabel}]` : `${keyLabel}:`;
    leaf.appendChild(keySpan);
  }

  const formatted = formatPrimitive(value);
  const valSpan = document.createElement('span');
  valSpan.className = `jk-json-tree-val ${formatted.cls}`;
  valSpan.textContent = formatted.text;
  leaf.appendChild(valSpan);

  const actions = document.createElement('span');
  actions.className = 'jk-json-tree-actions';
  actions.append(
    createCopyChip('$.path', jsonPath),
    createCopyChip('js', jsPath),
  );
  leaf.appendChild(actions);
  return leaf;
}

/**
 * Renders an interactive, collapsible JSON Tree with 1-click JSONPath and JS
 * property-accessor copy buttons.
 */
export function renderJsonTree(container: HTMLElement, rawJson: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    const msg = document.createElement('p');
    msg.className = 'jk-preview-empty';
    msg.textContent = 'Output is not valid JSON.';
    container.replaceChildren(msg);
    return;
  }

  const root = document.createElement('div');
  root.className = 'jk-json-tree';
  root.appendChild(renderNode(null, parsed, '$', 'data', 0));
  container.replaceChildren(root);
}
