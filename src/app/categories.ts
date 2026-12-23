import type { RegistryEntry } from './registry';

export type CategoryIcon =
  | 'braces'
  | 'key'
  | 'split'
  | 'sparkles'
  | 'calculator'
  | 'text'
  | 'palette'
  | 'files';

export interface CategoryMeta {
  name: string;
  slug: string;
  icon: CategoryIcon;
  description: string;
}

export interface CategoryGroup {
  meta: CategoryMeta;
  tools: RegistryEntry[];
}

export const CATEGORY_META: readonly CategoryMeta[] = [
  {
    name: 'Format & convert',
    slug: 'format',
    icon: 'braces',
    description: 'Formatters, converters and parsers for structured data.',
  },
  {
    name: 'Encode & inspect',
    slug: 'encode',
    icon: 'key',
    description: 'Encoders, decoders, hashes and token inspection.',
  },
  {
    name: 'Test & compare',
    slug: 'test',
    icon: 'split',
    description: 'Try patterns and compare text side by side.',
  },
  {
    name: 'Generate',
    slug: 'generate',
    icon: 'sparkles',
    description: 'Crypto-random IDs, passwords and text casing.',
  },
  {
    name: 'Calculators',
    slug: 'calculators',
    icon: 'calculator',
    description: 'Cron schedules, number bases, subnets and permission helpers.',
  },
  {
    name: 'Text',
    slug: 'text',
    icon: 'text',
    description: 'Line tools, counters, find & replace and text cleanup.',
  },
  {
    name: 'Design',
    slug: 'design',
    icon: 'palette',
    description: 'CSS generators, color tools and unit helpers.',
  },
  {
    name: 'Files & assets',
    slug: 'files',
    icon: 'files',
    description:
      'Local image assets, archives, HAR captures and source maps for development.',
  },
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Returns metadata for a category, with a safe fallback for unknown names. */
export function getCategoryMeta(name: string): CategoryMeta {
  return (
    CATEGORY_META.find((category) => category.name === name) ?? {
      name,
      slug: slugify(name),
      icon: 'sparkles',
      description: 'Developer tools.',
    }
  );
}

/**
 * Groups tools by category in the metadata's order, skipping empty categories.
 * Unknown category names are appended in first-seen order so no tool is lost.
 */
export function groupByCategory(
  entries: readonly RegistryEntry[],
): CategoryGroup[] {
  const groups: CategoryGroup[] = CATEGORY_META.map((meta) => ({
    meta,
    tools: entries.filter((entry) => entry.category === meta.name),
  })).filter((group) => group.tools.length > 0);

  const known = new Set(CATEGORY_META.map((meta) => meta.name));
  const fallback = new Map<string, CategoryGroup>();
  for (const entry of entries) {
    if (known.has(entry.category)) continue;
    let group = fallback.get(entry.category);
    if (!group) {
      group = { meta: getCategoryMeta(entry.category), tools: [] };
      fallback.set(entry.category, group);
    }
    group.tools.push(entry);
  }
  groups.push(...fallback.values());
  return groups;
}
