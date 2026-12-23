export const MIN_SPLIT = 30;
export const MAX_SPLIT = 70;
export const DEFAULT_SPLIT = 50;

/** Clamps a split percentage into the supported 30–70 range. */
export function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SPLIT;
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, Math.round(value)));
}

/** Maps a pointer position to a clamped split percentage for a container. */
export function splitPercentFromClientX(
  rect: { left: number; width: number },
  clientX: number,
): number {
  if (!Number.isFinite(rect.width) || rect.width <= 0) return DEFAULT_SPLIT;
  return clampSplitPercent(((clientX - rect.left) / rect.width) * 100);
}

/** Resolves a keyboard step for the split separator, or null when unhandled. */
export function nextSplitForKey(key: string, current: number): number | null {
  if (key === 'Home') return MIN_SPLIT;
  if (key === 'End') return MAX_SPLIT;
  if (key === 'ArrowLeft') return clampSplitPercent(current - 2);
  if (key === 'ArrowRight') return clampSplitPercent(current + 2);
  return null;
}

export interface SplitControllerOptions {
  container: HTMLElement;
  separator: HTMLElement;
  getSplit(): number;
  saveSplit(value: number): void;
}

export interface SplitController {
  set(value: number): void;
  get(): number;
  destroy(): void;
}

/**
 * Pointer/keyboard controller for the vertical workbench splitter. It only
 * changes a CSS custom property and never touches user content.
 */
export function createSplitController(options: SplitControllerOptions): SplitController {
  const abort = new AbortController();
  const { signal } = abort;
  const { container, separator } = options;
  let value = clampSplitPercent(options.getSplit());
  let dragging = false;
  let dragPointer: number | null = null;

  separator.setAttribute('role', 'separator');
  separator.setAttribute('aria-orientation', 'vertical');
  separator.setAttribute('aria-valuemin', String(MIN_SPLIT));
  separator.setAttribute('aria-valuemax', String(MAX_SPLIT));
  separator.setAttribute('aria-label', 'Resize input and output panes');
  separator.tabIndex = 0;

  function apply(): void {
    container.style.setProperty('--jk-split', `${value}%`);
    separator.setAttribute('aria-valuenow', String(value));
    separator.setAttribute('aria-valuetext', `${value}% input width`);
  }

  function set(next: number, persist = false): void {
    value = clampSplitPercent(next);
    apply();
    if (persist) options.saveSplit(value);
  }

  function stopDragging(event?: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    if (
      dragPointer !== null &&
      typeof separator.hasPointerCapture === 'function' &&
      separator.hasPointerCapture(dragPointer)
    ) {
      try {
        separator.releasePointerCapture(dragPointer);
      } catch {
        // The pointer may already be gone.
      }
    }
    dragPointer = null;
    if (event) options.saveSplit(value);
  }

  separator.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      dragging = true;
      dragPointer = event.pointerId;
      try {
        separator.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is an enhancement; dragging still works without it.
      }
      event.preventDefault();
    },
    { signal },
  );

  separator.addEventListener(
    'pointermove',
    (event) => {
      if (!dragging || event.pointerId !== dragPointer) return;
      const rect = container.getBoundingClientRect();
      set(splitPercentFromClientX(rect, event.clientX));
    },
    { signal },
  );

  separator.addEventListener('pointerup', (event) => stopDragging(event), { signal });
  separator.addEventListener('pointercancel', (event) => stopDragging(event), { signal });
  separator.addEventListener(
    'lostpointercapture',
    () => stopDragging(),
    { signal },
  );

  separator.addEventListener(
    'keydown',
    (event) => {
      const next = nextSplitForKey(event.key, value);
      if (next === null) return;
      event.preventDefault();
      set(next, true);
    },
    { signal },
  );

  separator.addEventListener('dblclick', () => set(DEFAULT_SPLIT, true), { signal });

  apply();

  return {
    set(next: number): void {
      set(next);
    },
    get(): number {
      return value;
    },
    destroy(): void {
      abort.abort();
    },
  };
}

export interface MobilePaneTab {
  key: string;
  label: string;
  element: HTMLElement;
}

export interface MobilePaneTabsOptions {
  idPrefix: string;
  tablist: HTMLElement;
  panes: readonly MobilePaneTab[];
  onChange?: (key: string) => void;
}

export interface MobilePaneTabs {
  setActive(key: string, options?: { focus?: boolean }): void;
  activeKey(): string;
  destroy(): void;
}

/**
 * Accessible tab controller for the mobile input/output panes. Visibility is
 * owned by the caller; this controller only manages selection and ARIA state.
 */
export function createMobilePaneTabs(options: MobilePaneTabsOptions): MobilePaneTabs {
  const abort = new AbortController();
  const { signal } = abort;
  const { idPrefix, tablist, panes } = options;
  const buttons = new Map<string, HTMLButtonElement>();
  let active = panes[0]?.key ?? '';

  if (panes.length === 0) {
    return {
      setActive: () => undefined,
      activeKey: () => active,
      destroy: () => abort.abort(),
    };
  }

  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Editor panes');

  for (const pane of panes) {
    pane.element.id = `${idPrefix}-panel-${pane.key}`;
    pane.element.setAttribute('role', 'tabpanel');
    pane.element.setAttribute('aria-labelledby', `${idPrefix}-tab-${pane.key}`);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'jk-pane-tab';
    button.id = `${idPrefix}-tab-${pane.key}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', `${idPrefix}-panel-${pane.key}`);
    button.setAttribute('aria-selected', 'false');
    button.tabIndex = -1;
    button.textContent = pane.label;
    button.dataset.pane = pane.key;
    button.addEventListener('click', () => setActive(pane.key), { signal });
    buttons.set(pane.key, button);
    tablist.appendChild(button);
  }

  function setActive(key: string, settings: { focus?: boolean } = {}): void {
    if (!buttons.has(key)) return;
    active = key;
    for (const [candidate, button] of buttons) {
      const selected = candidate === key;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    if (settings.focus) buttons.get(key)?.focus();
    options.onChange?.(key);
  }

  tablist.addEventListener(
    'keydown',
    (event) => {
      const order = panes.map((pane) => pane.key);
      const index = order.indexOf(active);
      let nextIndex: number | null = null;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + order.length) % order.length;
      else if (event.key === 'ArrowRight') nextIndex = (index + 1) % order.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = order.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      setActive(order[nextIndex], { focus: true });
    },
    { signal },
  );

  setActive(active);

  return {
    setActive,
    activeKey: () => active,
    destroy(): void {
      abort.abort();
      tablist.replaceChildren();
    },
  };
}
