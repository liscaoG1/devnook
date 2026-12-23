/**
 * Parses a location hash into a tool id.
 *
 * '' | '#' | '#/' -> '' (home). '#/json-formatter' -> 'json-formatter'.
 * Anything after the first path segment (trailing junk, query, fragment)
 * is dropped, so routes only ever carry a tool id — never user content.
 */
export function parseHashRoute(hash: string): string {
  const withoutHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const withoutSlash = withoutHash.startsWith('/')
    ? withoutHash.slice(1)
    : withoutHash;
  const firstSegment = withoutSlash.split(/[/ ?#]/)[0] ?? '';
  return firstSegment;
}
