import { getCategoryMeta } from '../app/categories';
import { TOOLS, type RegistryEntry } from '../app/registry';
import { searchTools } from '../app/search';
import { createIcon } from './icons';

export interface SearchOverlay {
  open(): void;
  close(): void;
  destroy(): void;
}

const RESULT_ID_PREFIX = 'jk-search-option-';

/**
 * Command-palette style search overlay. Opens with ⌘K / Ctrl+K, filters the
 * registry locally via searchTools, and supports ↑/↓/Enter/Esc. No query is
 * persisted or sent anywhere.
 */
const MAX_RENDERED_RESULTS = 60;

export function createSearchOverlay(handlers: {
  onNavigate: (id: string) => void;
  getPriorityIds?: () => string[];
  onPrefetch?: (entry: RegistryEntry) => void;
}): SearchOverlay {
  const abort = new AbortController();
  const { signal } = abort;

  const overlay = document.createElement('div');
  overlay.className = 'jk-overlay';
  overlay.hidden = true;

  const panel = document.createElement('div');
  panel.className = 'jk-overlay-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Search tools');
  panel.setAttribute('aria-describedby', 'jk-search-hints');

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'jk-search-input';
  input.placeholder = `Search ${TOOLS.length} developer tools…`;
  input.setAttribute('aria-label', 'Search tools');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'jk-search-results');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');

  const searchRow = document.createElement('div');
  searchRow.className = 'jk-search-row';
  const searchIcon = document.createElement('span');
  searchIcon.className = 'jk-search-row-icon';
  searchIcon.setAttribute('aria-hidden', 'true');
  searchIcon.appendChild(createIcon('search', 18));
  const escKey = document.createElement('kbd');
  escKey.className = 'jk-kbd';
  escKey.setAttribute('aria-hidden', 'true');
  escKey.textContent = 'esc';
  searchRow.append(searchIcon, input, escKey);

  const list = document.createElement('ul');
  list.className = 'jk-search-results';
  list.id = 'jk-search-results';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Matching tools');

  const empty = document.createElement('div');
  empty.className = 'jk-search-empty';
  empty.hidden = true;
  const emptyIcon = document.createElement('span');
  emptyIcon.className = 'jk-search-empty-icon';
  emptyIcon.setAttribute('aria-hidden', 'true');
  emptyIcon.appendChild(createIcon('search', 18));
  const emptyText = document.createElement('span');
  emptyText.textContent = 'No tools match that search.';
  empty.append(emptyIcon, emptyText);

  const hints = document.createElement('div');
  hints.className = 'jk-search-hints';
  hints.id = 'jk-search-hints';
  const hintItems: Array<[string, string]> = [
    ['↑↓', 'navigate'],
    ['↵', 'open'],
    ['esc', 'close'],
  ];
  for (const [key, label] of hintItems) {
    const item = document.createElement('span');
    item.className = 'jk-search-hint';
    const kbd = document.createElement('kbd');
    kbd.className = 'jk-kbd';
    kbd.textContent = key;
    item.append(kbd, document.createTextNode(` ${label}`));
    hints.appendChild(item);
  }
  const localNote = document.createElement('span');
  localNote.className = 'jk-search-local';
  localNote.textContent = 'Search stays on this device.';
  hints.appendChild(localNote);

  panel.append(searchRow, list, empty, hints);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  let results: RegistryEntry[] = [];
  let activeIndex = 0;
  let previouslyFocused: Element | null = null;

  function updateActive(): void {
    const items = Array.from(list.children) as HTMLElement[];
    items.forEach((item, index) => {
      const active = index === activeIndex;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    if (activeIndex >= 0 && activeIndex < results.length) {
      input.setAttribute('aria-activedescendant', `${RESULT_ID_PREFIX}${activeIndex}`);
      items[activeIndex]?.scrollIntoView({ block: 'nearest' });
      handlers.onPrefetch?.(results[activeIndex]);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function renderResults(): void {
    if (input.value.trim() === '') {
      // Empty query: favorites + recents first (caller-supplied priority
      // ids), then the rest of the registry in order — capped for DOM size.
      const byId = new Map(TOOLS.map((t) => [t.id, t]));
      const seen = new Set<string>();
      const ordered: RegistryEntry[] = [];
      const priority = handlers.getPriorityIds?.() ?? [];
      for (const id of [...priority, ...TOOLS.map((t) => t.id)]) {
        if (seen.has(id)) continue;
        seen.add(id);
        const entry = byId.get(id);
        if (entry) ordered.push(entry);
      }
      results = ordered.slice(0, MAX_RENDERED_RESULTS);
    } else {
      results = searchTools(input.value, TOOLS).slice(0, MAX_RENDERED_RESULTS);
    }
    activeIndex = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);
    if (activeIndex < 0 && results.length > 0) activeIndex = 0;

    list.replaceChildren();
    results.forEach((entry, index) => {
      const item = document.createElement('li');
      item.className = 'jk-search-result';
      item.id = `${RESULT_ID_PREFIX}${index}`;
      item.dataset.kind = entry.kind;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');

      const meta = getCategoryMeta(entry.category);
      const tile = document.createElement('span');
      tile.className = `jk-category-tile jk-cat-tile cat-${meta.slug}`;
      tile.setAttribute('aria-hidden', 'true');
      tile.appendChild(createIcon(meta.icon, 16));

      const name = document.createElement('span');
      name.className = 'jk-search-result-name';
      name.textContent = entry.name;

      const desc = document.createElement('span');
      desc.className = 'jk-search-result-desc';
      desc.textContent = entry.description;

      const text = document.createElement('span');
      text.className = 'jk-search-result-text';
      text.append(name, desc);

      const metaWrap = document.createElement('span');
      metaWrap.className = 'jk-search-result-meta';
      const category = document.createElement('span');
      category.className = 'jk-search-result-category';
      category.textContent = meta.name;
      metaWrap.appendChild(category);
      if (entry.kind === 'file') {
        const cue = document.createElement('span');
        cue.className = 'jk-file-cue jk-search-file-cue';
        cue.setAttribute('aria-label', 'File tool: works with local files');
        cue.append(createIcon('file', 11), document.createTextNode('File'));
        metaWrap.appendChild(cue);
      }

      item.append(tile, text, metaWrap);
      item.addEventListener('click', () => choose(index), { signal });
      item.addEventListener(
        'mousemove',
        () => {
          if (index === activeIndex) return;
          activeIndex = index;
          updateActive();
        },
        { signal },
      );
      list.appendChild(item);
    });

    empty.hidden = results.length > 0;
    updateActive();
  }

  function choose(index: number): void {
    const entry = results[index];
    if (!entry) return;
    close();
    handlers.onNavigate(entry.id);
  }

  function open(): void {
    if (!overlay.hidden) return;
    previouslyFocused = document.activeElement;
    overlay.hidden = false;
    input.value = '';
    activeIndex = 0;
    renderResults();
    input.focus();
  }

  function close(): void {
    if (overlay.hidden) return;
    overlay.hidden = true;
    const target = previouslyFocused;
    previouslyFocused = null;
    if (target instanceof HTMLElement && document.contains(target)) target.focus();
  }

  overlay.addEventListener(
    'click',
    (event) => {
      if (event.target === overlay) close();
    },
    { signal },
  );

  input.addEventListener(
    'input',
    () => {
      activeIndex = 0;
      renderResults();
    },
    { signal },
  );

  // The search input is the only tab stop in the dialog; keep Tab there so
  // focus can never strand behind the modal backdrop.
  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        input.focus();
      }
    },
    { signal },
  );

  input.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (results.length === 0) return;
        activeIndex = (activeIndex + 1) % results.length;
        updateActive();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (results.length === 0) return;
        activeIndex = (activeIndex - 1 + results.length) % results.length;
        updateActive();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(activeIndex);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      const isCommandK =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (isCommandK) {
        event.preventDefault();
        if (overlay.hidden) open();
        else close();
        return;
      }
      if (event.key === 'Escape' && !overlay.hidden) {
        event.preventDefault();
        close();
      }
    },
    { signal },
  );

  return {
    open,
    close,
    destroy(): void {
      abort.abort();
      overlay.remove();
    },
  };
}
