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

/**
 * Resolves either a hash route (`#/json-formatter`) or a clean path route
 * (`/devnook/tools/json-formatter/`) into a typed `AppRoute`.
 * Hash routes take precedence so in-app navigation and legacy bookmarks work identically.
 */
export function parseAppLocation(
  pathname: string,
  hash: string,
  knownIds: readonly string[],
  basePath = '/',
): AppRoute {
  if (hash && hash !== '#' && hash !== '#/') {
    return parseAppRoute(hash, knownIds);
  }
  const normBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  let rel = pathname;
  if (normBase !== '/' && rel.startsWith(normBase)) {
    rel = rel.slice(normBase.length);
  } else if (rel.startsWith('/')) {
    rel = rel.slice(1);
  }
  rel = rel.replace(/\/+$/, '').replace(/\/index\.html$/, '').replace(/^index\.html$/, '');
  if (!rel) return { kind: 'home' };

  if (rel.startsWith('tools/')) {
    const toolId = rel.slice('tools/'.length).split('/')[0] ?? '';
    if (!toolId) return { kind: 'all-tools' };
    return knownIds.includes(toolId)
      ? { kind: 'tool', id: toolId }
      : { kind: 'unknown', id: toolId };
  }

  const segment = rel.split('/')[0] ?? '';
  if (RESERVED.has(segment)) {
    return {
      kind: segment as 'all-tools' | 'favorites' | 'recent' | 'pipelines',
    };
  }
  if (knownIds.includes(segment)) return { kind: 'tool', id: segment };
  return { kind: 'unknown', id: segment };
}
