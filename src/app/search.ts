import type { RegistryEntry } from './registry';

/**
 * Case-insensitive tool search. Ranking, best first:
 *   1. exact name match
 *   2. name prefix match
 *   3. name substring match
 *   4. keyword match
 * Registry order is preserved within each tier. An empty (or
 * whitespace-only) query returns the entries in registry order.
 */
export function searchTools(
  query: string,
  entries: RegistryEntry[],
): RegistryEntry[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [...entries];

  function tier(entry: RegistryEntry): number {
    const name = entry.name.toLowerCase();
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (name.includes(q)) return 2;
    if (entry.keywords.some((k) => k.toLowerCase().includes(q))) return 3;
    return -1;
  }

  return entries
    .map((entry, index) => ({ entry, index, tier: tier(entry) }))
    .filter((r) => r.tier >= 0)
    .sort((a, b) => a.tier - b.tier || a.index - b.index)
    .map((r) => r.entry);
}
