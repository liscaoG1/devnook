import type { FileToolHandle, FileToolModule } from '../types';

export interface KeyboardSnapshot {
  key: string;
  code: string;
  location: number;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  keyCode: number;
}

export function formatLocationName(location: number): string {
  switch (location) {
    case 0:
      return '0 (Standard)';
    case 1:
      return '1 (Left)';
    case 2:
      return '2 (Right)';
    case 3:
      return '3 (Numpad)';
    default:
      return String(location);
  }
}

export function formatComboLabel(snap: KeyboardSnapshot): string {
  const parts: string[] = [];
  if (snap.ctrlKey) parts.push('Ctrl');
  if (snap.metaKey) parts.push('Meta/⌘');
  if (snap.altKey) parts.push('Alt');
  if (snap.shiftKey) parts.push('Shift');
  const keyLabel = snap.key === ' ' ? 'Space' : snap.key;
  if (!['Control', 'Meta', 'Alt', 'Shift'].includes(snap.key)) {
    parts.push(keyLabel);
  }
  return parts.join(' + ') || keyLabel;
}

export function formatKeyGuardSnippet(snap: KeyboardSnapshot): string {
  const checks: string[] = [`e.key === ${JSON.stringify(snap.key)}`];
  if (snap.ctrlKey || snap.metaKey) {
    checks.push('(e.metaKey || e.ctrlKey)');
  } else {
    checks.push('!e.metaKey && !e.ctrlKey');
  }
  checks.push(snap.altKey ? 'e.altKey' : '!e.altKey');
  checks.push(snap.shiftKey ? 'e.shiftKey' : '!e.shiftKey');

  return [
    "window.addEventListener('keydown', (e: KeyboardEvent) => {",
    `  if (${checks.join(' && ')}) {`,
    '    e.preventDefault();',
    '    // Handle shortcut',
    '  }',
    '});',
  ].join('\n');
}

export function detectShortcutConflicts(snap: KeyboardSnapshot): string[] {
  const warnings: string[] = [];
  const lower = snap.key.toLowerCase();
  const cmdOrCtrl = snap.metaKey || snap.ctrlKey;

  if (cmdOrCtrl && !snap.altKey) {
    if (lower === 'w') warnings.push('Reserved by browsers: closes the current tab.');
    else if (lower === 't') warnings.push('Reserved by browsers: opens a new tab.');
    else if (lower === 'n') warnings.push('Reserved by browsers: opens a new window.');
    else if (lower === 'r') warnings.push('Browser shortcut: reloads the page.');
    else if (lower === 'q') warnings.push('OS/Browser shortcut: quits the browser on macOS/Linux.');
    else if (lower === 'l') warnings.push('Browser shortcut: focuses the address bar.');
  }
  if (snap.key === 'F5') {
    warnings.push('Browser shortcut: reloads the page.');
  }
  if (snap.altKey && snap.key === 'Tab') {
    warnings.push('OS-reserved: switches windows; web apps usually do not receive this.');
  }
  if (snap.key === 'Escape') {
    warnings.push('Commonly expected to dismiss modals, menus, or active selections.');
  }
  return warnings;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const tool: FileToolModule = {
  id: 'keyboard-inspector',
  name: 'KeyboardEvent & Shortcut Inspector',
  category: 'Test & compare',
  description:
    'Inspect live KeyboardEvent properties (key, code, location, modifiers), OS shortcut conflicts, and copyable TS guards.',
  keywords: ['keyboard', 'keycode', 'code', 'event', 'shortcut', 'hotkey', 'keydown'],
  inputDescription: 'Click the capture pad and press any key or shortcut — runs locally in memory.',
  mount(container): FileToolHandle {
    const root = el('div', 'jk-kb-root');

    const pad = el('div', 'jk-kb-pad');
    pad.tabIndex = 0;
    pad.setAttribute('role', 'region');
    pad.setAttribute('aria-label', 'Keyboard capture pad');

    const hero = el('div', 'jk-kb-hero', 'Click here and press any key…');
    const hint = el('p', 'jk-kb-hint', 'Captures keydown events locally. Modifiers, codes, and TS guard snippets update live.');

    const preventLabel = el('label', 'jk-kb-prevent');
    const preventCheck = document.createElement('input');
    preventCheck.type = 'checkbox';
    preventCheck.checked = true;
    preventLabel.append(preventCheck, document.createTextNode(' Prevent browser default while pad is focused'));

    pad.append(hero, hint);

    const warnBox = el('div', 'jk-kb-warn');
    warnBox.hidden = true;

    const propsGrid = el('dl', 'jk-kb-grid');

    const snippetCard = el('div', 'jk-kb-snippet-card');
    const snippetHead = el('div', 'jk-kb-snippet-head');
    snippetHead.appendChild(el('span', 'jk-kb-section-label', 'TypeScript keydown guard'));
    const copyBtn = el('button', 'jk-btn', 'Copy snippet');
    copyBtn.type = 'button';
    copyBtn.disabled = true;
    snippetHead.appendChild(copyBtn);
    const snippetPre = el('pre', 'jk-kb-pre', '// Press a key to generate a guard snippet');
    snippetCard.append(snippetHead, snippetPre);

    const historyCard = el('div', 'jk-kb-history-card');
    historyCard.appendChild(el('span', 'jk-kb-section-label', 'Recent keystrokes'));
    const historyList = el('div', 'jk-kb-history');
    historyCard.appendChild(historyList);

    let lastSnippet = '';
    const history: KeyboardSnapshot[] = [];

    function renderSnapshot(snap: KeyboardSnapshot): void {
      hero.textContent = formatComboLabel(snap);

      const rows: Array<[string, string]> = [
        ['event.key', JSON.stringify(snap.key)],
        ['event.code', snap.code || '(empty)'],
        ['event.location', formatLocationName(snap.location)],
        ['Modifiers', [
          snap.ctrlKey ? 'ctrl' : null,
          snap.metaKey ? 'meta' : null,
          snap.altKey ? 'alt' : null,
          snap.shiftKey ? 'shift' : null,
        ].filter(Boolean).join(', ') || 'none'],
        ['event.repeat', String(snap.repeat)],
        ['keyCode (legacy)', String(snap.keyCode)],
      ];

      propsGrid.replaceChildren();
      for (const [k, v] of rows) {
        const item = el('div', 'jk-kb-cell');
        item.append(el('dt', 'jk-kb-dt', k), el('dd', 'jk-kb-dd', v));
        propsGrid.appendChild(item);
      }

      const conflicts = detectShortcutConflicts(snap);
      if (conflicts.length > 0) {
        warnBox.textContent = conflicts.join(' ');
        warnBox.hidden = false;
      } else {
        warnBox.hidden = true;
      }

      lastSnippet = formatKeyGuardSnippet(snap);
      snippetPre.textContent = lastSnippet;
      copyBtn.disabled = false;
    }

    function renderHistory(): void {
      historyList.replaceChildren();
      for (const snap of history) {
        const chip = el('button', 'jk-kb-chip', formatComboLabel(snap));
        chip.type = 'button';
        chip.addEventListener('click', () => renderSnapshot(snap));
        historyList.appendChild(chip);
      }
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (preventCheck.checked) {
        event.preventDefault();
      }
      const snap: KeyboardSnapshot = {
        key: event.key,
        code: event.code,
        location: event.location,
        repeat: event.repeat,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        keyCode: event.keyCode,
      };
      renderSnapshot(snap);
      history.unshift(snap);
      if (history.length > 12) history.pop();
      renderHistory();
    };

    pad.addEventListener('keydown', onKeyDown);

    copyBtn.addEventListener('click', () => {
      if (!lastSnippet) return;
      void navigator.clipboard?.writeText(lastSnippet);
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy snippet';
      }, 1100);
    });

    root.append(pad, preventLabel, warnBox, propsGrid, snippetCard, historyCard);
    container.replaceChildren(root);

    return {
      destroy(): void {
        pad.removeEventListener('keydown', onKeyDown);
        root.remove();
      },
    };
  },
};

export default tool;
