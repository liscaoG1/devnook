export type SessionKind = 'text' | 'file';

export interface SessionLike {
  id: string;
  kind: SessionKind;
  destroy(): void;
}

export interface SessionCache {
  get(id: string): SessionLike | undefined;
  add(session: SessionLike): string[];
  remove(id: string): SessionLike | undefined;
  destroyAll(): void;
  size(): number;
  fileCount(): number;
  ids(): string[];
}

const DEFAULT_MAX_SESSIONS = 6;
const DEFAULT_MAX_FILE_SESSIONS = 3;

function positiveInteger(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return Math.max(1, Math.floor(value));
}

/**
 * Bounded LRU cache of mounted tool sessions. The least-recently-used
 * session (and, for file tools, the least-recently-used file session) is
 * destroyed when a limit is exceeded.
 */
export function createSessionCache(options: {
  maxSessions?: number;
  maxFileSessions?: number;
} = {}): SessionCache {
  const maxSessions = positiveInteger(options.maxSessions, DEFAULT_MAX_SESSIONS);
  const maxFileSessions = positiveInteger(
    options.maxFileSessions,
    DEFAULT_MAX_FILE_SESSIONS,
  );

  const byId = new Map<string, SessionLike>();
  const order: string[] = [];

  function touch(id: string): void {
    const index = order.indexOf(id);
    if (index >= 0) order.splice(index, 1);
    order.push(id);
  }

  function countFiles(): number {
    let count = 0;
    for (const session of byId.values()) {
      if (session.kind === 'file') count += 1;
    }
    return count;
  }

  function evict(id: string): string {
    const session = byId.get(id);
    byId.delete(id);
    const index = order.indexOf(id);
    if (index >= 0) order.splice(index, 1);
    if (session) {
      try {
        session.destroy();
      } catch {
        // Eviction stays silent even if a session's teardown fails.
      }
    }
    return id;
  }

  function findLru(kind?: SessionKind): string | null {
    for (const id of order) {
      const session = byId.get(id);
      if (!session) continue;
      if (kind === undefined || session.kind === kind) return id;
    }
    return null;
  }

  return {
    get(id: string): SessionLike | undefined {
      const session = byId.get(id);
      if (session) touch(id);
      return session;
    },

    add(session: SessionLike): string[] {
      const evicted: string[] = [];

      if (byId.has(session.id)) {
        evicted.push(evict(session.id));
      }

      if (session.kind === 'file') {
        while (countFiles() >= maxFileSessions) {
          const victim = findLru('file');
          if (victim === null) break;
          evicted.push(evict(victim));
        }
      }

      while (byId.size >= maxSessions) {
        const victim = findLru();
        if (victim === null) break;
        evicted.push(evict(victim));
      }

      byId.set(session.id, session);
      order.push(session.id);
      return evicted;
    },

    remove(id: string): SessionLike | undefined {
      const session = byId.get(id);
      if (!session) return undefined;
      byId.delete(id);
      const index = order.indexOf(id);
      if (index >= 0) order.splice(index, 1);
      return session;
    },

    destroyAll(): void {
      const sessions = [...byId.values()];
      byId.clear();
      order.length = 0;
      for (const session of sessions) {
        try {
          session.destroy();
        } catch {
          // Continue destroying the remaining sessions.
        }
      }
    },

    size(): number {
      return byId.size;
    },

    fileCount(): number {
      return countFiles();
    },

    ids(): string[] {
      return [...order];
    },
  };
}
