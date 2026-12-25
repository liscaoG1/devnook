import { parseHashRoute } from './router';

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'all-tools' }
  | { kind: 'favorites' }
  | { kind: 'recent' }
  | { kind: 'pipelines' }
  | { kind: 'tool'; id: string }
  | { kind: 'unknown'; id: string };

const RESERVED = new Set(['all-tools', 'favorites', 'recent', 'pipelines']);

/**
 * Resolves a hash into a typed view. Route names and tool ids are the only
 * values read from the URL; trailing path/query/fragment is discarded.
 */
export function parseAppRoute(
  hash: string,
  knownIds: readonly string[],
): AppRoute {
  const id = parseHashRoute(hash);
  if (id === '') return { kind: 'home' };
  if (RESERVED.has(id)) {
    return {
      kind: id as 'all-tools' | 'favorites' | 'recent' | 'pipelines',
    };
  }
  if (knownIds.includes(id)) return { kind: 'tool', id };
  return { kind: 'unknown', id };
}
