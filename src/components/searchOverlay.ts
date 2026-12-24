import { getCategoryMeta } from '../app/categories';
import { TOOLS, type RegistryEntry } from '../app/registry';
import { searchTools } from '../app/search';
import { createIcon } from './icons';
import { getToolIcon } from './toolIcons';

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
const TOOLS_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));
const TOOL_IDS = TOOLS.map((t) => t.id);

export function createSearchOverlay(handlers: {
  onNavigate: (id: string) => void;
  getPriorityIds?: () => string[];
  onPrefetch?: (entry: RegistryEntry) => void;
}): SearchOverlay {
  const abort = new AbortController();
  const { signal } = abort;

  interface OverlayDom {
    overlay: HTMLDivElement;
    input: HTMLInputElement;
    list: HTMLUListElement;
    empty: HTMLDivElement;
  }

  let dom: OverlayDom | null = null;
  let results: RegistryEntry[] = [];
  let items: HTMLLIElement[] = [];
  let activeIndex = 0;
  let previouslyFocused: Element | null = null;
  let rafId: number | null = null;

  function cancelPendingRender(): void {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function ensureDom(): OverlayDom {
    if (dom) return dom;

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

    const findItemIndex = (target: EventTarget | null): number => {
      const el = target as
        | { closest?: (sel: string) => Element | null; dataset?: DOMStringMap }
        | null;
      const item =
        typeof el?.closest === 'function'
          ? (el.closest('li.jk-search-result') as HTMLElement | null)
          : el?.dataset?.index !== undefined
            ? (el as unknown as HTMLElement)
            : null;
      if (!item) return -1;
      const raw = item.dataset?.index;
      if (raw === undefined) return -1;
      const parsed = Number(raw);
      return Number.isInteger(parsed) ? parsed : -1;
    };

    list.addEventListener(
      'click',
      (event) => {
        const index = findItemIndex(event.target);
        if (index >= 0) choose(index);
      },
      { signal },
    );

    list.addEventListener(
      'mousemove',
      (event) => {
        const index = findItemIndex(event.target);
        if (index < 0 || index === activeIndex) return;
        activeIndex = index;
        updateActive(false);
      },
      { signal },
    );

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
        cancelPendingRender();
        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            activeIndex = 0;
            renderResults();
          });
        } else {
          activeIndex = 0;
          renderResults();
        }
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
          updateActive(true);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (results.length === 0) return;
          activeIndex = (activeIndex - 1 + results.length) % results.length;
          updateActive(true);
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

    dom = { overlay, input, list, empty };
    return dom;
  }

  function updateActive(shouldScroll: boolean): void {
    if (!dom) return;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const active = index === activeIndex;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    }
    if (activeIndex >= 0 && activeIndex < results.length) {
      dom.input.setAttribute(
        'aria-activedescendant',
        `${RESULT_ID_PREFIX}${activeIndex}`,
      );
      if (shouldScroll) {
        items[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
      }
      handlers.onPrefetch?.(results[activeIndex]);
    } else {
      dom.input.removeAttribute('aria-activedescendant');
    }
  }

  function renderResults(): void {
    if (!dom) return;
    const { input, list, empty } = dom;
    if (input.value.trim() === '') {
      // Empty query: favorites + recents first (caller-supplied priority
      // ids), then the rest of the registry in order — capped for DOM size.
      const seen = new Set<string>();
      const ordered: RegistryEntry[] = [];
      const priority = handlers.getPriorityIds?.() ?? [];
      for (const id of priority) {
        if (ordered.length >= MAX_RENDERED_RESULTS) break;
        if (seen.has(id)) continue;
        seen.add(id);
        const entry = TOOLS_BY_ID.get(id);
        if (entry) ordered.push(entry);
      }
      for (const id of TOOL_IDS) {
        if (ordered.length >= MAX_RENDERED_RESULTS) break;
        if (seen.has(id)) continue;
        seen.add(id);
        const entry = TOOLS_BY_ID.get(id);
        if (entry) ordered.push(entry);
      }
      results = ordered;
    } else {
      results = searchTools(input.value, TOOLS).slice(0, MAX_RENDERED_RESULTS);
    }
    activeIndex = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);
    if (activeIndex < 0 && results.length > 0) activeIndex = 0;

    list.replaceChildren();
    items = [];
    const fragment: Node =
      typeof document.createDocumentFragment === 'function'
        ? document.createDocumentFragment()
        : list;

    results.forEach((entry, index) => {
      const item = document.createElement('li');
      item.className = 'jk-search-result';
      item.id = `${RESULT_ID_PREFIX}${index}`;
      item.dataset.kind = entry.kind;
      item.dataset.index = String(index);
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');

      const meta = getCategoryMeta(entry.category);
      const tile = document.createElement('span');
      tile.className = `jk-category-tile jk-cat-tile cat-${meta.slug}`;
      tile.setAttribute('aria-hidden', 'true');
      tile.appendChild(createIcon(getToolIcon(entry), 16));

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
      items.push(item);
      fragment.appendChild(item);
    });

    if (fragment !== list) list.appendChild(fragment);
    empty.hidden = results.length > 0;
    updateActive(false);
  }

  function choose(index: number): void {
    const entry = results[index];
    if (!entry) return;
    close();
    handlers.onNavigate(entry.id);
  }

  function open(): void {
    const current = ensureDom();
    if (!current.overlay.hidden) return;
    previouslyFocused = document.activeElement;
    current.overlay.hidden = false;
    current.input.value = '';
    activeIndex = 0;
    renderResults();
    current.input.focus();
  }

  function close(): void {
    if (!dom || dom.overlay.hidden) return;
    cancelPendingRender();
    dom.overlay.hidden = true;
    const target = previouslyFocused;
    previouslyFocused = null;
    if (target instanceof HTMLElement && document.contains(target)) target.focus();
  }

  document.addEventListener(
    'keydown',
    (event) => {
      const isCommandK =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (isCommandK) {
        event.preventDefault();
        if (!dom || dom.overlay.hidden) open();
        else close();
        return;
      }
      if (event.key === 'Escape' && dom && !dom.overlay.hidden) {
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
      cancelPendingRender();
      abort.abort();
      dom?.overlay.remove();
      dom = null;
      items = [];
    },
  };
}
