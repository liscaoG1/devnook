export type PaneName = 'primary' | 'secondary' | 'output';

export interface TwoPaneLayoutOptions {
  className: string;
  inputLabel: string;
  outputLabel: string;
  secondaryLabel?: string;
  showSecond?: boolean;
  getSplit(): number;
  saveSplit(value: number): void;
}

export interface TwoPaneLayoutHandle {
  element: HTMLElement;
  primaryPane: HTMLElement;
  secondaryPane?: HTMLElement;
  outputPane: HTMLElement;
  mobileTabs: HTMLElement;
  setActivePane(pane: PaneName): void;
  destroy(): void;
}

const MIN_SPLIT = 30;
const MAX_SPLIT = 70;
const DEFAULT_SPLIT = 50;
let layoutCounter = 0;

function clampSplit(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SPLIT;
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, Math.round(value)));
}

function pane(
  className: string,
  id: string,
  tabId: string,
): HTMLElement {
  const section = document.createElement('section');
  section.className = `jk-file-pane ${className}`;
  section.id = id;
  section.setAttribute('role', 'tabpanel');
  section.setAttribute('aria-labelledby', tabId);
  return section;
}

function tab(id: string, panelId: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'jk-file-tab';
  button.id = id;
  button.setAttribute('role', 'tab');
  button.setAttribute('aria-controls', panelId);
  button.setAttribute('aria-selected', 'false');
  button.tabIndex = -1;
  button.textContent = label;
  return button;
}

/**
 * Creates the shared two-pane workbench: resizable desktop split, pointer and
 * keyboard separator, and mobile pane tabs. Storage access stays behind the
 * supplied callbacks.
 */
export function createTwoPaneLayout(options: TwoPaneLayoutOptions): TwoPaneLayoutHandle {
  const controller = new AbortController();
  const { signal } = controller;
  const instance = (layoutCounter += 1);
  const base = `jk-file-layout-${instance}`;
  const showSecond = Boolean(options.showSecond);

  const element = document.createElement('div');
  element.className = `jk-file-layout ${options.className}`;
  element.dataset.active = 'primary';

  const panes = document.createElement('div');
  panes.className = 'jk-file-panes';

  const inputs = document.createElement('div');
  inputs.className = 'jk-file-inputs';

  const primaryId = `${base}-primary`;
  const secondaryId = `${base}-secondary`;
  const outputId = `${base}-output`;
  const primaryTabId = `${base}-tab-primary`;
  const secondaryTabId = `${base}-tab-secondary`;
  const outputTabId = `${base}-tab-output`;

  const primaryPane = pane('jk-file-primary', primaryId, primaryTabId);
  inputs.appendChild(primaryPane);

  let secondaryPane: HTMLElement | undefined;
  if (showSecond) {
    secondaryPane = pane('jk-file-secondary', secondaryId, secondaryTabId);
    inputs.appendChild(secondaryPane);
  }

  const separator = document.createElement('div');
  separator.className = 'jk-file-separator';
  separator.setAttribute('role', 'separator');
  separator.setAttribute('aria-orientation', 'vertical');
  separator.setAttribute('aria-label', 'Resize workbench panes');
  separator.setAttribute('aria-valuemin', String(MIN_SPLIT));
  separator.setAttribute('aria-valuemax', String(MAX_SPLIT));
  separator.tabIndex = 0;

  const outputPane = pane('jk-file-output', outputId, outputTabId);

  panes.append(inputs, separator, outputPane);

  const tabs = document.createElement('div');
  tabs.className = 'jk-file-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Workbench panes');

  const primaryTab = tab(primaryTabId, primaryId, options.inputLabel);
  const secondaryTab = showSecond
    ? tab(secondaryTabId, secondaryId, options.secondaryLabel ?? 'Second input')
    : null;
  const outputTab = tab(outputTabId, outputId, options.outputLabel);

  const tabEntries: Array<{ name: PaneName; button: HTMLButtonElement }> = [
    { name: 'primary', button: primaryTab },
  ];
  if (secondaryTab) tabEntries.push({ name: 'secondary', button: secondaryTab });
  tabEntries.push({ name: 'output', button: outputTab });

  for (const entry of tabEntries) tabs.appendChild(entry.button);

  element.append(tabs, panes);

  let ratio = clampSplit(options.getSplit());

  function applyRatio(value: number, persist: boolean): void {
    ratio = clampSplit(value);
    element.style.setProperty('--jk-split', `${ratio}%`);
    separator.setAttribute('aria-valuenow', String(ratio));
    if (persist) options.saveSplit(ratio);
  }

  function setActivePane(nextPane: PaneName): void {
    const available = tabEntries.some((entry) => entry.name === nextPane);
    const active: PaneName = available ? nextPane : 'primary';
    element.dataset.active = active;
    for (const entry of tabEntries) {
      const selected = entry.name === active;
      entry.button.setAttribute('aria-selected', String(selected));
      entry.button.tabIndex = selected ? 0 : -1;
    }
  }

  for (const entry of tabEntries) {
    entry.button.addEventListener('click', () => setActivePane(entry.name), { signal });
  }

  tabs.addEventListener(
    'keydown',
    (event) => {
      const currentIndex = tabEntries.findIndex(
        (entry) => entry.button.getAttribute('aria-selected') === 'true',
      );
      let nextIndex = currentIndex;
      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabEntries.length;
      else if (event.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + tabEntries.length) % tabEntries.length;
      } else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabEntries.length - 1;
      else return;

      event.preventDefault();
      const next = tabEntries[nextIndex];
      setActivePane(next.name);
      next.button.focus();
    },
    { signal },
  );

  let dragging = false;
  let pointerId: number | null = null;

  function ratioFromPointer(clientX: number): number {
    const rect = panes.getBoundingClientRect();
    if (rect.width <= 0) return ratio;
    return ((clientX - rect.left) / rect.width) * 100;
  }

  separator.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragging = true;
      pointerId = event.pointerId;
      separator.setPointerCapture(event.pointerId);
      separator.classList.add('is-dragging');
    },
    { signal },
  );

  separator.addEventListener(
    'pointermove',
    (event) => {
      if (!dragging || event.pointerId !== pointerId) return;
      applyRatio(ratioFromPointer(event.clientX), false);
    },
    { signal },
  );

  function endDrag(event: PointerEvent): void {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    separator.classList.remove('is-dragging');
    if (separator.hasPointerCapture(event.pointerId)) {
      separator.releasePointerCapture(event.pointerId);
    }
    options.saveSplit(ratio);
  }

  separator.addEventListener('pointerup', endDrag, { signal });
  separator.addEventListener('pointercancel', endDrag, { signal });

  separator.addEventListener(
    'dblclick',
    () => {
      applyRatio(DEFAULT_SPLIT, true);
    },
    { signal },
  );

  separator.addEventListener(
    'keydown',
    (event) => {
      let next = ratio;
      if (event.key === 'ArrowLeft') next = ratio - 2;
      else if (event.key === 'ArrowRight') next = ratio + 2;
      else if (event.key === 'Home') next = MIN_SPLIT;
      else if (event.key === 'End') next = MAX_SPLIT;
      else return;

      event.preventDefault();
      applyRatio(next, true);
    },
    { signal },
  );

  applyRatio(ratio, false);
  setActivePane('primary');

  return {
    element,
    primaryPane,
    secondaryPane,
    outputPane,
    mobileTabs: tabs,
    setActivePane,
    destroy(): void {
      controller.abort();
      element.remove();
    },
  };
}
