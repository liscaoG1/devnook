import { groupByCategory } from '../app/categories';
import type { RegistryEntry } from '../app/registry';
import type { AppRoute } from '../app/routes';
import { createIcon, type IconName } from './icons';

export type Theme = 'system' | 'light' | 'dark';

const THEMES: readonly Theme[] = ['system', 'light', 'dark'];
const THEME_LABELS: Record<Theme, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const VIEW_LABELS: Record<'all-tools' | 'favorites' | 'recent' | 'pipelines', string> = {
  'all-tools': 'All tools',
  favorites: 'Favorites',
  recent: 'Recent',
  pipelines: 'Pipelines',
};

export interface AppShell {
  main: HTMLElement;
  setRoute(route: AppRoute, activeTool?: RegistryEntry): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createBrandMark(): HTMLSpanElement {
  const ns = 'http://www.w3.org/2000/svg';
  const mark = element('span', 'jk-brand-mark');
  mark.setAttribute('aria-hidden', 'true');

  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 34 34');
  svg.setAttribute('focusable', 'false');

  const arch = document.createElementNS(ns, 'path');
  arch.setAttribute('class', 'jk-brand-arch');
  arch.setAttribute('d', 'M13 24 V16.2 A4.25 4.25 0 0 1 21.5 16.2 V24');

  const dot = document.createElementNS(ns, 'circle');
  dot.setAttribute('class', 'jk-brand-dot');
  dot.setAttribute('cx', '24.5');
  dot.setAttribute('cy', '9.5');
  dot.setAttribute('r', '2.2');

  svg.append(arch, dot);
  mark.appendChild(svg);
  return mark;
}

function createBrand(className: string): HTMLAnchorElement {
  const brand = element('a', className);
  brand.href = '#/';
  brand.setAttribute('aria-label', 'DevNook — home');
  brand.append(
    createBrandMark(),
    element('span', 'jk-brand-word', 'DevNook'),
    element('span', 'jk-brand-chip', 'local'),
  );
  return brand;
}

function createSearchButton(
  className: string,
  label: string,
  onSearch: () => void,
): HTMLButtonElement {
  const button = element('button', className);
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', `${label} (Command K)`);
  button.append(
    createIcon('search', 16),
    element('span', 'jk-search-label', label),
    element('kbd', 'jk-kbd', '⌘K'),
  );
  button.addEventListener('click', onSearch);
  return button;
}

interface CategoryElement {
  root: HTMLElement;
  toggle: HTMLButtonElement;
  list: HTMLUListElement;
  tools: readonly RegistryEntry[];
  populated: boolean;
  toolLinks: Map<string, HTMLAnchorElement>;
}

/**
 * Persistent application chrome: sidebar, top bar, breadcrumbs, mobile bottom
 * navigation, theme control, and the main content landmark. Views render into
 * `main`; `setRoute` keeps navigation and breadcrumb state in sync.
 */
export function createAppShell(
  container: HTMLElement,
  options: {
    tools: readonly RegistryEntry[];
    initialTheme: Theme;
    onSearch: () => void;
    onThemeChange?: (theme: Theme) => void;
    initialDensity?: string;
    onDensityChange?: (density: string) => void;
    onPrefetchTool?: (entry: RegistryEntry) => void;
  },
): AppShell {
  const skipLink = element('a', 'jk-skip-link', 'Skip to tools');
  skipLink.href = '#jk-main';

  // --- sidebar ------------------------------------------------------------

  const sidebar = element('aside', 'jk-sidebar');
  sidebar.setAttribute('aria-label', 'Sidebar');

  const sidebarBrand = createBrand('jk-sidebar-brand');

  const sidebarBody = element('div', 'jk-sidebar-body');
  const sidebarSearch = createSearchButton(
    'jk-sidebar-search',
    'Search everything',
    options.onSearch,
  );

  const sideNav = element('nav', 'jk-side-nav');
  sideNav.setAttribute('aria-label', 'Primary');
  const primaryItems: Array<{
    route: 'home' | 'all-tools' | 'favorites' | 'recent' | 'pipelines';
    label: string;
    icon: IconName;
  }> = [
    { route: 'home', label: 'Home', icon: 'home' },
    { route: 'all-tools', label: 'All tools', icon: 'grid' },
    { route: 'favorites', label: 'Favorites', icon: 'star' },
    { route: 'recent', label: 'Recent', icon: 'clock' },
    { route: 'pipelines', label: 'Pipelines', icon: 'git-branch' },
  ];
  const sideLinks: HTMLAnchorElement[] = [];
  for (const item of primaryItems) {
    const link = element('a', 'jk-side-nav-item');
    link.href = item.route === 'home' ? '#/' : `#/${item.route}`;
    link.dataset.route = item.route;
    link.append(createIcon(item.icon, 17), element('span', '', item.label));
    sideNav.appendChild(link);
    sideLinks.push(link);
  }

  const toolsById = new Map<string, RegistryEntry>(
    options.tools.map((tool) => [tool.id, tool]),
  );

  function populateCategory(category: CategoryElement): void {
    if (category.populated) return;
    category.populated = true;
    const target: Node =
      typeof document.createDocumentFragment === 'function'
        ? document.createDocumentFragment()
        : category.list;
    for (const tool of category.tools) {
      const item = document.createElement('li');
      const link = element('a', 'jk-side-tool-link', tool.name);
      link.href = `#/${tool.id}`;
      link.dataset.toolId = tool.id;
      item.appendChild(link);
      target.appendChild(item);
      category.toolLinks.set(tool.id, link);
    }
    if (target !== category.list) category.list.appendChild(target);
  }

  const groupsLabel = element('p', 'jk-side-label', 'Tools');
  const groupsRoot = element('div', 'jk-side-groups');
  const categoryElements = new Map<string, CategoryElement>();

  for (const group of groupByCategory(options.tools)) {
    const root = element('div', 'jk-side-group');
    root.dataset.category = group.meta.slug;

    const listId = `jk-side-list-${group.meta.slug}`;
    const toggle = element('button', 'jk-side-group-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', listId);

    const tile = element('span', `jk-cat-tile cat-${group.meta.slug}`);
    tile.append(createIcon(group.meta.icon, 15));
    const count = element(
      'span',
      'jk-side-group-count',
      String(group.tools.length),
    );
    const chevron = element('span', 'jk-side-chevron');
    chevron.append(createIcon('chevron', 14));

    toggle.append(tile, element('span', 'jk-side-group-name', group.meta.name), count, chevron);

    const list = element('ul', 'jk-side-tool-list');
    list.id = listId;
    list.hidden = true;
    const category: CategoryElement = {
      root,
      toggle,
      list,
      tools: group.tools,
      populated: false,
      toolLinks: new Map(),
    };

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      if (!expanded) populateCategory(category);
      toggle.setAttribute('aria-expanded', String(!expanded));
      list.hidden = expanded;
    });

    root.append(toggle, list);
    groupsRoot.appendChild(root);
    categoryElements.set(group.meta.name, category);
  }

  if (options.onPrefetchTool) {
    const prefetchFromEvent = (event: Event): void => {
      const target = event.target as
        | { closest?: (sel: string) => Element | null; dataset?: DOMStringMap }
        | null;
      const link =
        typeof target?.closest === 'function'
          ? (target.closest('a.jk-side-tool-link') as HTMLElement | null)
          : target?.dataset?.toolId !== undefined
            ? (target as unknown as HTMLElement)
            : null;
      const id = link?.dataset?.toolId;
      if (!id) return;
      const entry = toolsById.get(id);
      if (entry) options.onPrefetchTool?.(entry);
    };
    groupsRoot.addEventListener('pointerenter', prefetchFromEvent, {
      capture: true,
    });
    groupsRoot.addEventListener('focusin', prefetchFromEvent);
  }

  sidebarBody.append(sidebarSearch, sideNav, groupsLabel, groupsRoot);

  const sidebarFoot = element('div', 'jk-sidebar-foot');
  sidebarFoot.append(
    element(
      'p',
      'jk-sidebar-privacy',
      'Runs locally · no uploads · no accounts',
    ),
  );

  sidebar.append(sidebarBrand, sidebarBody, sidebarFoot);

  // --- workspace ----------------------------------------------------------

  const workspace = element('div', 'jk-workspace');
  const topbar = element('header', 'jk-topbar');
  const mobileBrand = createBrand('jk-mobile-brand');

  const breadcrumbs = element('nav', 'jk-breadcrumbs');
  breadcrumbs.setAttribute('aria-label', 'Breadcrumb');

  const topbarSearch = createSearchButton(
    'jk-topbar-search',
    'Search tools',
    options.onSearch,
  );

  const topbarActions = element('div', 'jk-topbar-actions');
  const localPill = element('span', 'jk-local-pill', 'Local');
  localPill.title = 'Everything runs in this browser';

  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const triggerSwitchPulse = (
    button: HTMLButtonElement,
    timerRef: { id: ReturnType<typeof setTimeout> | undefined },
  ): void => {
    if (reducedMotionQuery?.matches) return;
    if (timerRef.id !== undefined) clearTimeout(timerRef.id);
    button.classList.remove('is-switching');
    const activate = (): void => {
      button.classList.add('is-switching');
      timerRef.id = setTimeout(() => {
        button.classList.remove('is-switching');
        timerRef.id = undefined;
      }, 220);
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(activate);
    } else {
      activate();
    }
  };

  const themeButton = element('button', 'jk-theme-button');
  themeButton.type = 'button';
  const themePulseTimer: { id: ReturnType<typeof setTimeout> | undefined } = {
    id: undefined,
  };
  let theme = options.initialTheme;
  const darkQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  function applyTheme(): void {
    const resolved =
      theme === 'system'
        ? darkQuery?.matches
          ? 'dark'
          : 'light'
        : theme;
    document.documentElement.dataset.theme = resolved;
  }

  darkQuery?.addEventListener?.('change', () => {
    if (theme === 'system') applyTheme();
  });

  function syncThemeButton(): void {
    const iconName: IconName =
      theme === 'system' ? 'auto' : theme === 'light' ? 'sun' : 'moon';
    const label = THEME_LABELS[theme];
    themeButton.replaceChildren(
      createIcon(iconName, 16),
      element('span', 'jk-theme-label', label),
    );
    themeButton.setAttribute(
      'aria-label',
      `Theme: ${label}. Activate to switch between system, light, and dark.`,
    );
    themeButton.title = `Theme: ${label}`;
  }

  themeButton.addEventListener('click', () => {
    const index = THEMES.indexOf(theme);
    theme = THEMES[(index + 1) % THEMES.length];
    applyTheme();
    syncThemeButton();
    triggerSwitchPulse(themeButton, themePulseTimer);
    options.onThemeChange?.(theme);
  });
  applyTheme();
  syncThemeButton();

  // Density toggle (comfortable <-> compact), persisted by the caller.
  let density = options.initialDensity === 'compact' ? 'compact' : 'comfortable';
  const densityButton = element('button', 'jk-density-button');
  densityButton.type = 'button';
  const densityPulseTimer: { id: ReturnType<typeof setTimeout> | undefined } = {
    id: undefined,
  };
  const applyDensity = (): void => {
    container.classList.toggle('jk-density-compact', density === 'compact');
    densityButton.setAttribute('aria-pressed', String(density === 'compact'));
    densityButton.setAttribute(
      'aria-label',
      `Compact density ${density === 'compact' ? 'on' : 'off'}`,
    );
    densityButton.title = 'Compact density';
    densityButton.replaceChildren(createIcon('rows', 16));
  };
  densityButton.addEventListener('click', () => {
    density = density === 'compact' ? 'comfortable' : 'compact';
    applyDensity();
    triggerSwitchPulse(densityButton, densityPulseTimer);
    options.onDensityChange?.(density);
  });
  applyDensity();

  topbarActions.append(localPill, densityButton, themeButton);
  topbar.append(mobileBrand, breadcrumbs, topbarSearch, topbarActions);

  const main = element('main', 'jk-main');
  main.id = 'jk-main';
  main.tabIndex = -1;

  const footer = element('footer', 'jk-app-footer');
  footer.append(
    element(
      'p',
      'jk-app-footer-privacy',
      'Runs locally — nothing is uploaded.',
    ),
  );

  workspace.append(topbar, main, footer);

  // --- mobile navigation --------------------------------------------------

  const mobileNav = element('nav', 'jk-mobile-nav');
  mobileNav.setAttribute('aria-label', 'Mobile');
  const mobileLinks: HTMLAnchorElement[] = [];
  for (const item of primaryItems) {
    if (item.route === 'favorites') {
      const search = element('button', 'jk-mobile-search');
      search.type = 'button';
      search.setAttribute('aria-haspopup', 'dialog');
      search.setAttribute('aria-label', 'Search tools (Command K)');
      search.append(createIcon('search', 20));
      search.addEventListener('click', options.onSearch);
      mobileNav.appendChild(search);
    }
    const link = element('a', 'jk-mobile-nav-item');
    link.href = item.route === 'home' ? '#/' : `#/${item.route}`;
    link.dataset.route = item.route;
    link.append(createIcon(item.icon, 19), element('span', '', item.label));
    mobileNav.appendChild(link);
    mobileLinks.push(link);
  }

  container.classList.add('jk-app-shell');
  const backTop = element('button', 'jk-back-top');
  backTop.type = 'button';
  backTop.hidden = true;
  backTop.setAttribute('aria-label', 'Back to top');
  backTop.title = 'Back to top';
  backTop.appendChild(createIcon('arrow-up', 18));
  backTop.addEventListener('click', () => {
    const reduced = reducedMotionQuery?.matches ?? false;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
  let lastBackTopHidden = true;
  window.addEventListener(
    'scroll',
    () => {
      const nextHidden = window.scrollY <= 600;
      if (nextHidden !== lastBackTopHidden) {
        lastBackTopHidden = nextHidden;
        backTop.hidden = nextHidden;
      }
    },
    { passive: true },
  );

  container.replaceChildren(skipLink, sidebar, workspace, mobileNav, backTop);

  // --- routing state ------------------------------------------------------

  let activeNavLinks: HTMLElement[] = [];
  let activeCategory: CategoryElement | null = null;
  let activeToolLink: HTMLAnchorElement | null = null;

  function clearCurrentState(): void {
    for (const node of activeNavLinks) {
      node.removeAttribute('aria-current');
    }
    activeNavLinks = [];
    if (activeCategory) {
      activeCategory.root.classList.remove('is-active');
      activeCategory = null;
    }
    if (activeToolLink) {
      activeToolLink.classList.remove('is-active');
      activeToolLink.removeAttribute('aria-current');
      activeToolLink = null;
    }
  }

  function addCrumb(
    text: string,
    href: string | undefined,
    current: boolean,
  ): void {
    if (breadcrumbs.childElementCount > 0) {
      const separator = element('span', 'jk-crumb-sep', '/');
      separator.setAttribute('aria-hidden', 'true');
      breadcrumbs.appendChild(separator);
    }
    let node: HTMLElement;
    if (href !== undefined) {
      const link = element('a', 'jk-crumb', text);
      link.href = href;
      node = link;
    } else {
      node = element('span', 'jk-crumb', text);
    }
    if (current) {
      node.classList.add('is-current');
      node.setAttribute('aria-current', 'page');
    }
    breadcrumbs.appendChild(node);
  }

  function setRoute(route: AppRoute, activeTool?: RegistryEntry): void {
    clearCurrentState();

    const routeKey =
      route.kind === 'home' ||
      route.kind === 'all-tools' ||
      route.kind === 'favorites' ||
      route.kind === 'recent' ||
      route.kind === 'pipelines'
        ? route.kind
        : null;
    if (routeKey) {
      for (const link of sideLinks) {
        if (link.dataset.route === routeKey) {
          link.setAttribute('aria-current', 'page');
          activeNavLinks.push(link);
        }
      }
      for (const link of mobileLinks) {
        if (link.dataset.route === routeKey) {
          link.setAttribute('aria-current', 'page');
          activeNavLinks.push(link);
        }
      }
    }

    breadcrumbs.replaceChildren();
    if (route.kind === 'home') {
      addCrumb('Dashboard', undefined, true);
    } else if (route.kind === 'tool') {
      addCrumb('Home', '#/', false);
      addCrumb(activeTool?.category ?? 'Tools', undefined, false);
      addCrumb(activeTool?.name ?? route.id, undefined, true);
    } else if (route.kind === 'unknown') {
      addCrumb('Home', '#/', false);
      addCrumb('Not found', undefined, true);
    } else {
      addCrumb('Home', '#/', false);
      addCrumb(VIEW_LABELS[route.kind], undefined, true);
    }

    if (route.kind === 'tool' && activeTool) {
      const category = categoryElements.get(activeTool.category);
      if (category) {
        populateCategory(category);
        category.root.classList.add('is-active');
        category.toggle.setAttribute('aria-expanded', 'true');
        category.list.hidden = false;
        activeCategory = category;
        const link = category.toolLinks.get(route.id);
        if (link) {
          link.classList.add('is-active');
          link.setAttribute('aria-current', 'page');
          activeToolLink = link;
        }
      }
    }
  }

  return { main, setRoute };
}
