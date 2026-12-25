import { groupByCategory, getCategoryMeta, type CategoryGroup } from './app/categories';
import { TOOLS, type RegistryEntry } from './app/registry';
import { parseAppLocation, type AppRoute } from './app/routes';
import { createSessionCache, type SessionLike } from './app/sessions';
import { createStore, type PipelineStep } from './app/store';
import { createToolLoader } from './app/toolLoader';
import { createAppShell, type Theme } from './components/appShell';
import { createIcon } from './components/icons';
import { renderPipelinesView } from './components/pipelinesView';
import { createSearchOverlay } from './components/searchOverlay';
import type { SendTarget } from './components/shell';
import { createCategoryCard, createToolCard } from './components/toolCard';
import type { FileToolModule } from './files/types';
import type { ToolModule } from './tools/types';
import './styles.css';
import './styles/workbench-motion.css';
import './styles/files-motion.css';

const CATEGORY_GROUPS = groupByCategory(TOOLS);
const TOOLS_BY_ID = new Map<string, RegistryEntry>(
  TOOLS.map((entry) => [entry.id, entry]),
);
const TOOL_IDS = TOOLS.map((entry) => entry.id);

const THEMES = ['system', 'light', 'dark'] as const;

function normalizeTheme(value: string): Theme {
  return (THEMES as readonly string[]).includes(value)
    ? (value as Theme)
    : 'system';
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

function boot(app: HTMLElement): void {
  const store = createStore();
  const initialTheme = normalizeTheme(store.loadTheme());
  const sessions = createSessionCache();
  const toolLoader = createToolLoader();

  interface ToolSession extends SessionLike {
    host: HTMLDivElement;
    setInput?: (text: string) => void;
  }

  // In-memory pipe buffer for "Send to…" tool chaining. Never touches URL or storage.
  let pendingPipe: { targetId: string; text: string } | null = null;
  let sessionChain: PipelineStep[] = [];
  let pendingPipelineDraft: PipelineStep[] | null = null;
  let textSendTargets: SendTarget[] | null = null;
  function getTextSendTargets(): SendTarget[] {
    if (!textSendTargets) {
      textSendTargets = TOOLS.filter((entry) => entry.kind === 'text').map(
        (entry) => ({
          id: entry.id,
          name: entry.name,
          category: entry.category,
        }),
      );
    }
    return textSendTargets;
  }

  const reducedMotionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  function handleSendTo(
    sourceToolId: string,
    targetId: string,
    text: string,
    sourceOptions?: Record<string, string | number | boolean>,
  ): void {
    const tail = sessionChain[sessionChain.length - 1];
    if (!tail || tail.toolId !== sourceToolId) {
      sessionChain.push({ toolId: sourceToolId, options: sourceOptions ?? {} });
    }
    sessionChain.push({ toolId: targetId, options: {} });
    pendingPipe = { targetId, text };
    window.location.hash = `#/${targetId}`;
  }

  function handleSavePipeline(
    sourceToolId: string,
    sourceOptions: Record<string, string | number | boolean>,
  ): void {
    const draft = [...sessionChain];
    const tail = draft[draft.length - 1];
    if (!tail || tail.toolId !== sourceToolId) {
      draft.push({ toolId: sourceToolId, options: sourceOptions });
    }
    sessionChain = [];
    pendingPipelineDraft = draft;
    window.location.hash = '#/pipelines';
  }

  function prefetchEntry(entry: RegistryEntry): void {
    toolLoader.prefetch(entry);
  }

  const searchOverlay = createSearchOverlay({
    onNavigate: (id) => {
      window.location.hash = `#/${id}`;
    },
    onPrefetch: prefetchEntry,
    getPriorityIds: () => {
      const favorites = store.loadFavorites();
      const recents = store.loadRecents().filter((id) => !favorites.includes(id));
      return [...favorites, ...recents];
    },
  });

  const shell = createAppShell(app, {
    tools: TOOLS,
    initialTheme,
    onSearch: () => searchOverlay.open(),
    onThemeChange: (theme) => store.saveTheme(theme),
    initialDensity: store.loadDensity(),
    onDensityChange: (density) => store.saveDensity(density),
    onPrefetchTool: prefetchEntry,
  });
  const main = shell.main;

  let renderToken = 0;
  let pendingFocus: string | null = null;
  let currentRoute: AppRoute = { kind: 'home' };
  let homeBrowser: HTMLElement | null = null;
  let homeFavoritesSection: HTMLElement | null = null;
  let lastRouteKey: string | null = null;
  let routeEnterRaf: number | null = null;
  let routeEnterTimer: ReturnType<typeof setTimeout> | undefined;

  function entriesFor(ids: string[]): RegistryEntry[] {
    return ids
      .map((id) => TOOLS_BY_ID.get(id))
      .filter((entry): entry is RegistryEntry => entry !== undefined);
  }

  function isStarred(id: string): boolean {
    return store.loadFavorites().includes(id);
  }

  function syncStarButtonState(
    button: HTMLButtonElement,
    entry: RegistryEntry,
    starred: boolean,
  ): void {
    const icon = button.querySelector('svg');
    if (icon) icon.style.fill = starred ? 'currentColor' : 'none';
    button.setAttribute('aria-pressed', String(starred));
    button.setAttribute(
      'aria-label',
      `${starred ? 'Remove from favorites' : 'Add to favorites'}: ${entry.name}`,
    );
    button.title = starred ? 'Remove from favorites' : 'Add to favorites';
  }

  function syncStarsInContainer(
    root: ParentNode,
    entry: RegistryEntry,
    starred: boolean,
  ): void {
    for (const button of root.querySelectorAll<HTMLButtonElement>('.jk-star')) {
      if (button.dataset.toolId === entry.id) {
        syncStarButtonState(button, entry, starred);
      }
    }
  }

  function handleToggleStar(entry: RegistryEntry): void {
    const activeEl = document.activeElement;
    const clickedInHomeFavorites =
      activeEl instanceof HTMLElement &&
      homeFavoritesSection !== null &&
      homeFavoritesSection.contains(activeEl);

    const nextFavorites = store.toggleFavorite(entry.id);
    const favoriteSet = new Set(nextFavorites);
    const nowStarred = favoriteSet.has(entry.id);

    if (currentRoute.kind === 'home' && homeBrowser) {
      const anchorEl =
        !clickedInHomeFavorites && activeEl instanceof HTMLElement
          ? activeEl
          : null;
      const beforeTop = anchorEl ? anchorEl.getBoundingClientRect().top : null;

      syncStarsInContainer(main, entry, nowStarred);

      const favEntries = entriesFor(nextFavorites);
      if (favEntries.length > 0) {
        const nextSection = createToolSection(
          'Favorites',
          favEntries,
          'star',
          'jk-favorites-section',
          favoriteSet,
        );
        if (homeFavoritesSection) {
          homeFavoritesSection.replaceWith(nextSection);
        } else {
          homeBrowser.insertAdjacentElement('afterend', nextSection);
        }
        homeFavoritesSection = nextSection;
      } else if (homeFavoritesSection) {
        homeFavoritesSection.remove();
        homeFavoritesSection = null;
      }

      if (anchorEl && beforeTop !== null) {
        const delta = anchorEl.getBoundingClientRect().top - beforeTop;
        if (delta !== 0) window.scrollBy(0, delta);
      }

      if (clickedInHomeFavorites) {
        const slug = getCategoryMeta(entry.category).slug;
        renderSectionNow(slug);
        pendingFocus = entry.id;
        focusPending();
      }
      return;
    }

    if (currentRoute.kind === 'all-tools' || currentRoute.kind === 'recent') {
      syncStarsInContainer(main, entry, nowStarred);
      return;
    }

    const prevScrollY = window.scrollY;
    pendingFocus = entry.id;
    renderRoute({ scroll: false });
    window.scrollTo({ top: prevScrollY });
  }

  function focusPending(): void {
    if (pendingFocus === null) return;
    const id = pendingFocus;
    pendingFocus = null;
    const stars = Array.from(
      main.querySelectorAll<HTMLButtonElement>('.jk-star'),
    ).filter((button) => button.dataset.toolId === id);
    const target =
      stars.length > 0
        ? stars[stars.length - 1]
        : main.querySelector<HTMLElement>('.jk-page-title');
    target?.focus();
  }

  function createToolStar(entry: RegistryEntry): HTMLButtonElement {
    const button = element('button', 'jk-star jk-tool-star');
    button.type = 'button';
    button.dataset.toolId = entry.id;
    const icon = createIcon('star', 20);
    button.appendChild(icon);

    function sync(): void {
      syncStarButtonState(button, entry, isStarred(entry.id));
    }

    sync();
    button.addEventListener('click', () => {
      store.toggleFavorite(entry.id);
      sync();
    });
    return button;
  }

  function createToolSection(
    title: string,
    entries: RegistryEntry[],
    iconName: 'star' | 'clock' | null,
    id?: string,
    favoriteSet?: ReadonlySet<string>,
  ): HTMLElement {
    const section = element('section', 'jk-section');
    if (id !== undefined) section.id = id;

    const head = element('div', 'jk-section-head');
    const heading = element('h2', 'jk-section-title');
    if (iconName !== null) {
      const iconWrap = element('span', 'jk-section-icon');
      iconWrap.append(createIcon(iconName, 15));
      heading.appendChild(iconWrap);
    }
    heading.appendChild(document.createTextNode(title));
    head.append(
      heading,
      element(
        'span',
        'jk-section-count',
        `${entries.length} ${entries.length === 1 ? 'tool' : 'tools'}`,
      ),
    );

    const resolvedFavorites = favoriteSet ?? new Set(store.loadFavorites());
    const grid = element('div', 'jk-tool-grid');
    for (const entry of entries) {
      grid.appendChild(
        createToolCard(entry, {
          starred: resolvedFavorites.has(entry.id),
          onToggleStar: handleToggleStar,
          onPrefetch: prefetchEntry,
        }),
      );
    }

    section.append(head, grid);
    return section;
  }

  function createCategorySection(
    group: CategoryGroup,
    favoriteSet: ReadonlySet<string>,
  ): HTMLElement {
    const section = createToolSection(
      group.meta.name,
      group.tools,
      null,
      `jk-cat-${group.meta.slug}`,
      favoriteSet,
    );
    const heading = section.querySelector<HTMLElement>('.jk-section-title');
    if (heading) {
      const tile = element('span', `jk-cat-tile cat-${group.meta.slug}`);
      tile.append(createIcon(group.meta.icon, 15));
      heading.prepend(tile);
    }
    section.insertBefore(
      element('p', 'jk-section-desc', group.meta.description),
      section.lastElementChild,
    );
    return section;
  }

  // Below-the-fold category sections render lazily: a lightweight
  // placeholder reserves space until it nears the viewport, then the real
  // section (with its cards) swaps in. `renderSectionNow(slug)` forces a
  // specific section (used by the chip rail jump).
  const deferredRenderers = new Map<string, () => void>();
  const pendingPlaceholders = new Map<Element, () => void>();
  let deferredObserver: IntersectionObserver | null = null;

  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  const renderNearPlaceholders = (): void => {
    let rendered = 0;
    for (const [node, renderNow] of [...pendingPlaceholders]) {
      if (node.getBoundingClientRect().top <= window.innerHeight + 600) {
        pendingPlaceholders.delete(node);
        deferredObserver?.unobserve(node);
        renderNow();
        rendered += 1;
      }
    }
    // Rendering grows the page and can push the next placeholders out of
    // range with no further scroll events — keep settling until stable.
    if (rendered > 0 && pendingPlaceholders.size > 0) {
      settleTimer = setTimeout(renderNearPlaceholders, 250);
    }
  };

  const sectionObserver = (): IntersectionObserver | null => {
    if (typeof IntersectionObserver === 'undefined') return null;
    if (!deferredObserver) {
      // Instant jumps (End key, scrollbar drag, programmatic scroll) can
      // skip past placeholders without them ever intersecting; render
      // anything near/above the viewport once scrolling settles.
      window.addEventListener(
        'scroll',
        () => {
          if (settleTimer !== undefined) clearTimeout(settleTimer);
          settleTimer = setTimeout(renderNearPlaceholders, 250);
        },
        { passive: true },
      );
    }
    deferredObserver ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const renderNow = pendingPlaceholders.get(entry.target);
          if (renderNow) {
            pendingPlaceholders.delete(entry.target);
            deferredObserver?.unobserve(entry.target);
            renderNow();
          }
        }
      },
      { rootMargin: '600px' },
    );
    return deferredObserver;
  };

  function appendDeferredSection(
    parent: HTMLElement,
    slug: string,
    render: () => HTMLElement,
  ): void {
    const placeholder = element('div', 'jk-section-placeholder');
    placeholder.id = `jk-cat-${slug}`;
    placeholder.dataset.category = slug;
    placeholder.setAttribute('aria-hidden', 'true');
    parent.appendChild(placeholder);

    let rendered = false;
    const renderNow = (): void => {
      if (rendered) return;
      rendered = true;
      // Scroll anchoring: if this placeholder sits above the viewport,
      // growing it to full height would push visible content down —
      // compensate by the height delta so the reading position holds.
      const phRect = placeholder.getBoundingClientRect();
      const phHeight = placeholder.offsetHeight;
      const aboveViewport = phRect.bottom <= 0;
      const section = render();
      if (!reducedMotionQuery?.matches && !aboveViewport) {
        section.classList.add('jk-section-enter');
        const cleanup = (): void => {
          section.classList.remove('jk-section-enter');
        };
        section.addEventListener('animationend', cleanup, { once: true });
        setTimeout(cleanup, 220);
      }
      placeholder.replaceWith(section);
      if (aboveViewport) {
        const delta = section.offsetHeight - phHeight;
        if (delta !== 0) window.scrollBy(0, delta);
      }
      deferredRenderers.set(slug, () => undefined);
    };
    deferredRenderers.set(slug, renderNow);

    const observer = sectionObserver();
    if (!observer) {
      renderNow();
      return;
    }
    pendingPlaceholders.set(placeholder, renderNow);
    observer.observe(placeholder);
  }

  /** Renders a deferred section on demand and returns its element. */
  function renderSectionNow(slug: string): HTMLElement | null {
    deferredRenderers.get(slug)?.();
    return document.getElementById(`jk-cat-${slug}`);
  }

  function resetDeferredSections(): void {
    deferredRenderers.clear();
    for (const node of pendingPlaceholders.keys()) {
      deferredObserver?.unobserve(node);
    }
    pendingPlaceholders.clear();
  }

  const CHIP_LABELS: Record<string, string> = {
    format: 'Format',
    encode: 'Encode',
    test: 'Test',
    generate: 'Generate',
    calculators: 'Calculators',
    text: 'Text',
    design: 'Design',
    files: 'Files',
  };

  function createChipRail(): HTMLElement {
    const rail = element('nav', 'jk-chip-rail');
    rail.setAttribute('aria-label', 'Categories');
    const chips: Array<{ slug: string; button: HTMLButtonElement }> = [];
    const sectionCache = new Map<string, HTMLElement | null>();

    for (const group of CATEGORY_GROUPS) {
      const slug = group.meta.slug;
      const chip = element('button', `jk-chip cat-${slug}`);
      chip.type = 'button';
      chip.dataset.category = slug;
      chip.append(
        element('span', 'jk-chip-dot'),
        document.createTextNode(CHIP_LABELS[slug] ?? group.meta.name),
      );
      chip.addEventListener('click', () => {
        const target = renderSectionNow(slug);
        if (!target) return;
        sectionCache.set(slug, target);
        // Instant jump (not the CSS smooth scroll): deferred sections
        // above the target may still swap placeholders for real content,
        // shifting layout — jump twice (now + next frame) to settle.
        target.scrollIntoView({ block: 'start', behavior: 'auto' });
        requestAnimationFrame(() => {
          target.scrollIntoView({ block: 'start', behavior: 'auto' });
        });
        // Sections above the target swap placeholders for full-height
        // content shortly after the jump; re-jump once settled.
        window.setTimeout(() => {
          target.scrollIntoView({ block: 'start', behavior: 'auto' });
        }, 350);
      });
      rail.appendChild(chip);
      chips.push({ slug, button: chip });
    }

    let wasConnected = false;
    let lastActiveSlug: string | null | undefined = undefined;
    let scrollRaf: number | null = null;

    const updateActive = (): void => {
      if (!document.contains(rail)) {
        // The rail is detached only transiently during its own creation
        // (before the view is appended); remove the listener only once
        // it has actually been live in the document.
        if (wasConnected) {
          window.removeEventListener('scroll', onScroll);
          if (scrollRaf !== null) {
            cancelAnimationFrame(scrollRaf);
            scrollRaf = null;
          }
        }
        return;
      }
      wasConnected = true;
      let activeSlug: string | null = null;
      for (const { slug } of chips) {
        let target = sectionCache.get(slug) ?? null;
        if (!target || !target.isConnected) {
          target = document.getElementById(`jk-cat-${slug}`);
          sectionCache.set(slug, target);
        }
        if (target && target.getBoundingClientRect().top <= 180) {
          activeSlug = slug;
        }
      }
      if (activeSlug === lastActiveSlug) return;
      lastActiveSlug = activeSlug;
      for (const { slug, button } of chips) {
        const active = slug === activeSlug;
        button.classList.toggle('is-active', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      }
    };

    const onScroll = (): void => {
      if (scrollRaf !== null) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        updateActive();
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateActive();
    return rail;
  }

  function createCategoryBrowser(): HTMLElement {
    const section = element('section', 'jk-category-section');
    const head = element('div', 'jk-section-head');
    head.append(
      element('h2', 'jk-section-title', 'Browse by category'),
      element(
        'span',
        'jk-section-count',
        `${CATEGORY_GROUPS.length} categories`,
      ),
    );

    const grid = element('div', 'jk-category-grid');
    for (const group of CATEGORY_GROUPS) {
      grid.appendChild(
        createCategoryCard(group, (slug) => {
          const target = renderSectionNow(slug);
          target?.scrollIntoView({ block: 'start' });
        }),
      );
    }

    section.append(head, grid);
    return section;
  }

  function createPrivacyRow(
    iconName: 'shield' | 'check' | 'download',
    title: string,
    copy: string,
  ): HTMLLIElement {
    const item = document.createElement('li');
    const iconWrap = element('span', 'jk-privacy-icon');
    iconWrap.append(createIcon(iconName, 17));
    const text = element('span', 'jk-privacy-text');
    text.append(
      element('strong', '', title),
      element('span', 'jk-privacy-desc', copy),
    );
    item.append(iconWrap, text);
    return item;
  }

  function createHero(): HTMLElement {
    const hero = element('section', 'jk-hero');
    const copy = element('div', 'jk-hero-copy');
    const heading = element('h1', 'jk-hero-title');
    heading.append(
      document.createTextNode('Developer tools. Right in your '),
      element('span', 'jk-mark', 'browser.'),
    );

    const facts = element('ul', 'jk-facts');
    for (const [strongText, rest] of [
      [String(TOOLS.length), 'tools'],
      ['Text & files', 'both local'],
      ['No', 'accounts'],
      ['No', 'uploads'],
    ]) {
      const fact = document.createElement('li');
      fact.append(
        element('strong', '', strongText),
        document.createTextNode(` ${rest}`),
      );
      facts.appendChild(fact);
    }

    const actions = element('div', 'jk-hero-actions');
    const primary = element('a', 'jk-button jk-button-primary');
    primary.href = '#/all-tools';
    primary.append(
      document.createTextNode(`All ${TOOLS.length} tools`),
      createIcon('arrow-right', 16),
    );
    const secondary = element('button', 'jk-button jk-button-secondary');
    secondary.type = 'button';
    secondary.append(
      createIcon('search', 15),
      document.createTextNode('Search tools'),
      element('kbd', 'jk-kbd', '⌘K'),
    );
    secondary.addEventListener('click', () => searchOverlay.open());
    actions.append(primary, secondary);

    copy.append(
      element('p', 'jk-eyebrow', 'DevNook'),
      heading,
      element(
        'p',
        'jk-hero-lead',
        'Format, convert, inspect and generate — text and local files in ' +
          'a private developer workspace that never sends your data anywhere.',
      ),
      facts,
      actions,
    );

    const privacy = element('aside', 'jk-privacy-card');
    const stamp = element('span', 'jk-local-stamp');
    stamp.append(createIcon('shield', 13), document.createTextNode('100% local'));
    const privacyList = element('ul', 'jk-privacy-list');
    privacyList.append(
      createPrivacyRow(
        'shield',
        'Local processing',
        'Text and files stay in this tab; nothing touches a server.',
      ),
      createPrivacyRow(
        'check',
        'No accounts or tracking',
        'No sign-in, no analytics, no third-party requests.',
      ),
      createPrivacyRow(
        'download',
        'Offline after first load',
        'The app and visited tools keep working without a network.',
      ),
    );
    privacy.append(
      stamp,
      element('h2', 'jk-privacy-title', 'Private by default.'),
      element(
        'p',
        'jk-privacy-lead',
        'A developer toolbox that respects the code you paste — and the files you drop.',
      ),
      privacyList,
    );

    hero.append(copy, privacy);
    return hero;
  }

  function renderHome(notice?: string): void {
    document.title = 'DevNook — Developer tools';

    const view = element('div', 'jk-view jk-home');
    view.appendChild(createChipRail());

    if (notice) {
      const box = element('div', 'jk-notice', notice);
      box.setAttribute('role', 'status');
      view.appendChild(box);
    }

    const browser = createCategoryBrowser();
    homeBrowser = browser;
    view.append(createHero(), browser);

    const favoriteIds = store.loadFavorites();
    const favoriteSet = new Set(favoriteIds);
    const favorites = entriesFor(favoriteIds);
    if (favorites.length > 0) {
      const favSection = createToolSection(
        'Favorites',
        favorites,
        'star',
        'jk-favorites-section',
        favoriteSet,
      );
      homeFavoritesSection = favSection;
      view.appendChild(favSection);
    } else {
      homeFavoritesSection = null;
    }

    const recents = entriesFor(store.loadRecents());
    if (recents.length > 0) {
      view.appendChild(
        createToolSection('Recent', recents, 'clock', undefined, favoriteSet),
      );
    }

    for (const group of CATEGORY_GROUPS) {
      appendDeferredSection(view, group.meta.slug, () =>
        createCategorySection(group, new Set(store.loadFavorites())),
      );
    }

    main.replaceChildren(view);
  }

  function createPageHead(
    eyebrow: string,
    title: string,
    intro: string,
  ): HTMLElement {
    const head = element('header', 'jk-page-head');
    const heading = element('h1', 'jk-page-title', title);
    heading.tabIndex = -1;
    head.append(
      element('p', 'jk-eyebrow', eyebrow),
      heading,
      element('p', 'jk-page-intro', intro),
    );
    return head;
  }

  function renderAllTools(): void {
    document.title = 'All tools — DevNook';
    const favoriteSet = new Set(store.loadFavorites());
    const page = element('div', 'jk-view');
    page.append(
      createPageHead(
        'Tool index',
        'All developer tools',
        `${TOOLS.length} tools, all local. Text and files stay in this browser — nothing is uploaded.`,
      ),
      createChipRail(),
    );
    for (const group of CATEGORY_GROUPS) {
      appendDeferredSection(page, group.meta.slug, () =>
        createCategorySection(group, favoriteSet),
      );
    }
    main.replaceChildren(page);
  }

  function createEmptyState(
    kind: 'favorites' | 'recent',
  ): HTMLElement {
    const favorites = kind === 'favorites';
    const empty = element('div', 'jk-empty');
    const iconWrap = element('div', 'jk-empty-icon');
    iconWrap.append(createIcon(favorites ? 'star' : 'clock', 22));
    const title = favorites ? 'No favorites yet.' : 'No recent tools yet.';
    const copy = favorites
      ? 'Star a tool to pin it here.'
      : 'Open a tool and it will show up here.';
    const browse = element('a', 'jk-button jk-button-primary');
    browse.href = '#/all-tools';
    browse.append(
      document.createTextNode(`Browse all ${TOOLS.length} tools`),
      createIcon('arrow-right', 15),
    );
    empty.append(
      iconWrap,
      element('h2', '', title),
      element('p', '', copy),
      browse,
    );
    return empty;
  }

  function renderListing(kind: 'favorites' | 'recent'): void {
    const favorites = kind === 'favorites';
    const title = favorites ? 'Favorites' : 'Recent';
    document.title = `${title} — DevNook`;
    const entries = entriesFor(
      favorites ? store.loadFavorites() : store.loadRecents(),
    );

    const page = element('div', 'jk-view');
    page.append(
      createPageHead(
        favorites ? 'Saved tools' : 'Recently opened',
        title,
        entries.length > 0
          ? `${entries.length} ${entries.length === 1 ? 'tool' : 'tools'}, all running locally.`
          : 'Tools you open or star stay in this browser.',
      ),
    );

    if (entries.length === 0) {
      page.appendChild(createEmptyState(kind));
    } else {
      const favoriteSet = new Set(store.loadFavorites());
      const grid = element('div', 'jk-tool-grid');
      for (const entry of entries) {
        grid.appendChild(
          createToolCard(entry, {
            starred: favoriteSet.has(entry.id),
            onToggleStar: handleToggleStar,
            onPrefetch: prefetchEntry,
          }),
        );
      }
      page.appendChild(grid);
    }

    main.replaceChildren(page);
  }

  function renderTool(entry: RegistryEntry, token: number): void {
    document.title = `${entry.name} — DevNook`;
    const meta = getCategoryMeta(entry.category);

    const page = element('div', 'jk-tool-page');
    page.dataset.kind = entry.kind;
    const header = element('header', 'jk-tool-head');
    header.dataset.kind = entry.kind;
    const copy = element('div', 'jk-tool-copy');
    const chip = element('span', `jk-category-chip cat-${meta.slug}`);
    chip.append(createIcon(meta.icon, 13), document.createTextNode(meta.name));
    copy.append(
      chip,
      element('h1', 'jk-tool-title', entry.name),
      element('p', 'jk-tool-description', entry.description),
    );

    if (entry.kind === 'file') {
      const assurance = element('div', 'jk-tool-assurance');
      const assuranceLine = element('p', 'jk-tool-assurance-line');
      assuranceLine.append(
        createIcon('shield', 14),
        document.createTextNode(
          'Files stay on this device — nothing is uploaded.',
        ),
      );
      const assuranceNote = element(
        'p',
        'jk-tool-assurance-note',
        `${entry.inputDescription} Works offline once loaded.`,
      );
      assurance.append(assuranceLine, assuranceNote);
      copy.appendChild(assurance);
    }

    header.append(copy, createToolStar(entry));

    const mount = element('div', 'jk-tool-mount');
    page.append(header, mount);
    main.replaceChildren(page);

    const existing = sessions.get(entry.id) as ToolSession | undefined;
    if (existing) {
      mount.setAttribute('aria-busy', 'false');
      mount.appendChild(existing.host);
      if (pendingPipe && pendingPipe.targetId === entry.id) {
        const piped = pendingPipe.text;
        pendingPipe = null;
        existing.setInput?.(piped);
      }
      store.recordRecent(entry.id);
      return;
    }

    mount.setAttribute('aria-busy', 'true');
    let showedLoading = false;
    let loadingTimer: ReturnType<typeof setTimeout> | undefined;
    loadingTimer = setTimeout(() => {
      if (token !== renderToken || mount.childElementCount > 0) return;
      showedLoading = true;
      const loading = element('p', 'jk-loading', 'Loading tool…');
      loading.setAttribute('role', 'status');
      mount.appendChild(loading);
    }, 120);

    void (async () => {
      let handle: { destroy(): void } | null = null;
      const host = element('div', 'jk-tool-session');
      host.dataset.toolId = entry.id;

      try {
        let handleTarget: { destroy(): void };
        let setInputFn: ((text: string) => void) | undefined;
        if (entry.kind === 'text') {
          const [loaded, { createToolShell }] = await Promise.all([
            toolLoader.load(entry),
            import('./components/shell'),
          ]);
          if (token !== renderToken) return;

          const module = loaded.default;
          if (!module || module.id !== entry.id) {
            throw new Error('The tool module did not match its registry entry.');
          }
          const textModule = module as ToolModule;
          if (typeof textModule.transform !== 'function') {
            throw new Error('The tool module is not a text tool.');
          }
          const shellHandle = createToolShell(host, textModule, {
            sendTargets: getTextSendTargets(),
            onSendTo: (targetId, text, optionsSnapshot) =>
              handleSendTo(entry.id, targetId, text, optionsSnapshot),
            onSavePipeline: handleSavePipeline,
            preferences: {
              getSplit: () => store.loadSplit(),
              saveSplit: (ratio) => store.saveSplit(ratio),
              getHighlight: () => store.loadHighlight(),
              saveHighlight: (enabled) => store.saveHighlight(enabled),
            },
          });
          handleTarget = shellHandle;
          setInputFn = (text: string) => shellHandle.setInput(text);
        } else {
          const loaded = await toolLoader.load(entry);
          if (token !== renderToken) return;

          const module = loaded.default;
          if (!module || module.id !== entry.id) {
            throw new Error('The tool module did not match its registry entry.');
          }
          const fileModule = module as FileToolModule;
          if (typeof fileModule.mount !== 'function') {
            throw new Error('The tool module is not a file tool.');
          }
          handleTarget = fileModule.mount(host, {
            getSplit: () => store.loadSplit(),
            saveSplit: (ratio: number) => store.saveSplit(ratio),
          });
        }
        handle = handleTarget;

        if (token !== renderToken) {
          handle.destroy();
          host.remove();
          return;
        }

        if (loadingTimer !== undefined) clearTimeout(loadingTimer);
        const sessionHandle = handle;
        const session: ToolSession = {
          id: entry.id,
          kind: entry.kind,
          host,
          setInput: setInputFn,
          destroy(): void {
            sessionHandle.destroy();
            host.remove();
          },
        };
        sessions.add(session);
        if (
          !reducedMotionQuery?.matches &&
          (showedLoading ||
            (!main.classList.contains('jk-route-enter') &&
              routeEnterRaf === null))
        ) {
          host.classList.add('jk-tool-session-enter');
          const cleanup = (): void => {
            host.classList.remove('jk-tool-session-enter');
          };
          host.addEventListener('animationend', cleanup, { once: true });
          setTimeout(cleanup, 220);
        }
        mount.replaceChildren(host);
        mount.setAttribute('aria-busy', 'false');
        if (pendingPipe && pendingPipe.targetId === entry.id) {
          const piped = pendingPipe.text;
          pendingPipe = null;
          setInputFn?.(piped);
        }
        store.recordRecent(entry.id);
      } catch (error) {
        if (token !== renderToken) {
          handle?.destroy();
          host.remove();
          return;
        }
        if (loadingTimer !== undefined) clearTimeout(loadingTimer);
        mount.replaceChildren();
        mount.setAttribute('aria-busy', 'false');
        const failure = element(
          'div',
          'jk-notice jk-notice-error',
          'Could not load this tool.' +
            (error instanceof Error ? ` ${error.message}` : ''),
        );
        failure.setAttribute('role', 'alert');
        mount.appendChild(failure);
      }
    })();
  }

  // Purely decorative enter transition: the DOM commit above is synchronous,
  // so focus, input and tool switching are never delayed. Reduced-motion
  // users get an instant swap, and the class is removed once it finishes.
  function playRouteEnter(): void {
    if (reducedMotionQuery?.matches) return;
    if (routeEnterRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(routeEnterRaf);
      routeEnterRaf = null;
    }
    if (routeEnterTimer !== undefined) {
      clearTimeout(routeEnterTimer);
      routeEnterTimer = undefined;
    }
    main.classList.remove('jk-route-enter');
    const activate = (): void => {
      routeEnterRaf = null;
      main.classList.add('jk-route-enter');
      routeEnterTimer = setTimeout(() => {
        main.classList.remove('jk-route-enter');
        routeEnterTimer = undefined;
      }, 180);
    };
    if (typeof requestAnimationFrame === 'function') {
      routeEnterRaf = requestAnimationFrame(activate);
    } else {
      activate();
    }
  }

  function renderRoute(options: { scroll?: boolean } = {}): void {
    const token = ++renderToken;
    resetDeferredSections();
    homeBrowser = null;
    homeFavoritesSection = null;
    main.replaceChildren();

    const route = parseAppLocation(
      window.location.pathname,
      window.location.hash,
      TOOL_IDS,
      import.meta.env.BASE_URL,
    );
    currentRoute = route;
    const entry =
      route.kind === 'tool' ? TOOLS_BY_ID.get(route.id) : undefined;
    if (entry) {
      document.title = `${entry.name} — DevNook`;
    } else if (route.kind === 'pipelines') {
      document.title = 'Saved Pipelines — DevNook';
    } else if (route.kind === 'all-tools') {
      document.title = 'All Tools — DevNook';
    } else {
      document.title = 'DevNook — Developer tools';
    }
    const routeKey = route.kind === 'tool' ? `tool:${route.id ?? ''}` : route.kind;
    const routeChanged = lastRouteKey !== null && lastRouteKey !== routeKey;
    lastRouteKey = routeKey;
    shell.setRoute(route, entry);

    if (route.kind === 'home') {
      renderHome();
    } else if (route.kind === 'all-tools') {
      renderAllTools();
    } else if (route.kind === 'favorites' || route.kind === 'recent') {
      renderListing(route.kind);
    } else if (route.kind === 'pipelines') {
      const draftSteps = pendingPipelineDraft ?? undefined;
      pendingPipelineDraft = null;
      renderPipelinesView(main, {
        tools: TOOLS,
        loadTool: async (id) => {
          const target = TOOLS_BY_ID.get(id);
          if (!target || target.kind !== 'text') return null;
          const loaded = await toolLoader.load(target);
          return (loaded.default as ToolModule) ?? null;
        },
        loadPipelines: () => store.loadPipelines(),
        savePipelines: (pipelines) => store.savePipelines(pipelines),
        draftSteps,
      });
    } else if (route.kind === 'tool' && entry) {
      renderTool(entry, token);
    } else if (route.kind === 'tool') {
      currentRoute = { kind: 'home' };
      renderHome('That tool was not found. Choose one of the tools below.');
    } else {
      currentRoute = { kind: 'home' };
      renderHome('That tool was not found. Choose one of the tools below.');
    }

    if (routeChanged) playRouteEnter();
    if (options.scroll !== false) window.scrollTo({ top: 0 });
    focusPending();
  }

  window.addEventListener('hashchange', () => renderRoute());
  renderRoute();
  toolLoader.prefetchIds(
    [...store.loadFavorites(), ...store.loadRecents()],
    (id) => TOOLS_BY_ID.get(id),
  );
}

const app = document.querySelector<HTMLDivElement>('#app');
if (app) boot(app);

// Production-only offline support. The service worker caches static assets
// only; user content never appears in a URL or request body.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline support is optional; the app works without it.
    });
  });
}
