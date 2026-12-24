import { getCategoryMeta, type CategoryGroup } from '../app/categories';
import type { RegistryEntry } from '../app/registry';
import { createIcon } from './icons';
import { getToolIcon } from './toolIcons';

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

function createCategoryTile(
  meta: ReturnType<typeof getCategoryMeta>,
  size: number,
): HTMLSpanElement {
  const tile = element('span', `jk-cat-tile cat-${meta.slug}`);
  tile.append(createIcon(meta.icon, size));
  return tile;
}

export interface ToolCardOptions {
  starred: boolean;
  onToggleStar: (entry: RegistryEntry) => void;
  onPrefetch?: (entry: RegistryEntry) => void;
}

/**
 * One tool card: pastel category tile, name, description, Open affordance, and
 * a star outside the link so keyboard users can favorite without navigating.
 */
export function createToolCard(
  entry: RegistryEntry,
  options: ToolCardOptions,
): HTMLElement {
  const meta = getCategoryMeta(entry.category);
  const card = element('article', 'jk-card');
  card.dataset.toolId = entry.id;
  card.dataset.category = meta.slug;
  card.dataset.kind = entry.kind;

  const link = element('a', 'jk-card-link');
  link.href = `#/${entry.id}`;

  const iconTile = element('span', `jk-card-icon cat-${meta.slug}`);
  iconTile.append(createIcon(getToolIcon(entry), 18));

  const text = element('span', 'jk-card-text');
  text.append(
    element('span', 'jk-card-name', entry.name),
    element('span', 'jk-card-desc', entry.description),
  );

  if (entry.kind === 'file') {
    const metaRow = element('span', 'jk-card-meta');
    const cue = element('span', 'jk-file-cue');
    cue.setAttribute('aria-label', 'File tool: works with local files');
    cue.append(createIcon('file', 11), document.createTextNode('File'));
    metaRow.appendChild(cue);
    text.appendChild(metaRow);
  }

  const open = element('span', 'jk-card-open');
  open.append(document.createTextNode('Open'), createIcon('arrow-right', 13));
  link.append(iconTile, text, open);

  if (options.onPrefetch) {
    link.addEventListener('pointerenter', () => options.onPrefetch?.(entry));
    link.addEventListener('focus', () => options.onPrefetch?.(entry));
  }

  const star = element('button', 'jk-star');
  star.type = 'button';
  star.dataset.toolId = entry.id;
  const starIcon = createIcon('star', 17);
  starIcon.style.fill = options.starred ? 'currentColor' : 'none';
  star.append(starIcon);
  star.setAttribute('aria-pressed', String(options.starred));
  star.setAttribute(
    'aria-label',
    `${options.starred ? 'Remove from favorites' : 'Add to favorites'}: ${entry.name}`,
  );
  star.title = options.starred ? 'Remove from favorites' : 'Add to favorites';
  star.addEventListener('click', () => options.onToggleStar(entry));

  card.append(link, star);
  return card;
}

/** One pastel category card used on the home dashboard. */
export function createCategoryCard(
  group: CategoryGroup,
  onSelect: (slug: string) => void,
): HTMLButtonElement {
  const { meta } = group;
  const button = element('button', `jk-category-card cat-${meta.slug}`);
  button.type = 'button';
  button.dataset.category = meta.slug;

  const iconTile = element('span', 'jk-category-icon');
  iconTile.append(createIcon(meta.icon, 20));

  const copy = element('span', 'jk-category-copy');
  copy.append(
    element('span', 'jk-category-name', meta.name),
    element('span', 'jk-category-desc', meta.description),
  );

  const metaLine = element('span', 'jk-category-meta');
  metaLine.append(
    element(
      'span',
      'jk-category-count',
      `${group.tools.length} ${group.tools.length === 1 ? 'tool' : 'tools'}`,
    ),
    createIcon('arrow-right', 15),
  );

  button.append(iconTile, copy, metaLine);
  button.addEventListener('click', () => onSelect(meta.slug));
  return button;
}

export { createCategoryTile };
