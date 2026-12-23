import type { RegistryEntry } from './registry';
import type { ToolModule } from '../tools/types';
import type { FileToolModule } from '../files/types';

export type LoadedToolModule =
  | { default: ToolModule }
  | { default: FileToolModule };

export interface ToolLoader {
  load(entry: RegistryEntry): Promise<LoadedToolModule>;
  prefetch(entry: RegistryEntry): void;
  prefetchIds(
    ids: readonly string[],
    resolve: (id: string) => RegistryEntry | undefined,
  ): void;
  isCached(id: string): boolean;
  pendingCount(): number;
}

function defaultScheduleIdle(task: () => void): void {
  const requestIdle = (
    globalThis as unknown as {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
    }
  ).requestIdleCallback;

  if (typeof requestIdle === 'function') {
    requestIdle(task, { timeout: 800 });
    return;
  }
  setTimeout(task, 1);
}

/**
 * Deduplicated lazy tool-module loader. Prefetching only imports the chunk;
 * it never mounts a tool or touches user content.
 */
export function createToolLoader(options: {
  maxIdlePrefetch?: number;
  loadModule?: (entry: RegistryEntry) => Promise<LoadedToolModule>;
  scheduleIdle?: (task: () => void) => void;
} = {}): ToolLoader {
  const maxIdlePrefetch =
    options.maxIdlePrefetch !== undefined &&
    Number.isFinite(options.maxIdlePrefetch) &&
    options.maxIdlePrefetch > 0
      ? Math.max(1, Math.floor(options.maxIdlePrefetch))
      : 4;
  const loadModule = options.loadModule ?? ((entry: RegistryEntry) => entry.load());
  const scheduleIdle = options.scheduleIdle ?? defaultScheduleIdle;

  const cache = new Map<string, Promise<LoadedToolModule>>();
  const scheduled = new Set<string>();

  function load(entry: RegistryEntry): Promise<LoadedToolModule> {
    const cached = cache.get(entry.id);
    if (cached) return cached;

    const promise = loadModule(entry);
    cache.set(entry.id, promise);
    void promise.catch(() => {
      if (cache.get(entry.id) === promise) cache.delete(entry.id);
    });
    return promise;
  }

  function prefetch(entry: RegistryEntry): void {
    void load(entry).catch(() => {
      // Prefetch failures are silent; an explicit open retries the load.
    });
  }

  return {
    load,

    prefetch,

    prefetchIds(
      ids: readonly string[],
      resolve: (id: string) => RegistryEntry | undefined,
    ): void {
      const batch: RegistryEntry[] = [];

      for (const id of ids) {
        if (batch.length >= maxIdlePrefetch) break;
        if (cache.has(id) || scheduled.has(id)) continue;
        const entry = resolve(id);
        if (!entry) continue;
        scheduled.add(id);
        batch.push(entry);
      }

      if (batch.length === 0) return;

      try {
        scheduleIdle(() => {
          for (const entry of batch) {
            scheduled.delete(entry.id);
            prefetch(entry);
          }
        });
      } catch {
        for (const entry of batch) {
          scheduled.delete(entry.id);
          prefetch(entry);
        }
      }
    },

    isCached(id: string): boolean {
      return cache.has(id);
    },

    pendingCount(): number {
      return cache.size;
    },
  };
}
