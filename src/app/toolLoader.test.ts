import { describe, expect, it, vi } from 'vitest';
import type { RegistryEntry } from './registry';
import type { ToolModule } from '../tools/types';
import type { FileToolModule } from '../files/types';
import { createToolLoader, type LoadedToolModule } from './toolLoader';

function entry(id: string, load?: () => Promise<LoadedToolModule>): RegistryEntry {
  return {
    kind: 'text',
    id,
    name: id,
    category: 'Test',
    description: '',
    keywords: [],
    load:
      (load ??
        (async () => ({
          default: { id } as unknown as ToolModule,
        }))) as () => Promise<{ default: ToolModule }>,
  };
}

function fileEntry(id: string): RegistryEntry {
  return {
    kind: 'file',
    id,
    name: id,
    category: 'Files & assets',
    description: '',
    keywords: [],
    inputDescription: 'One file.',
    load: async () => ({ default: { id } as unknown as FileToolModule }),
  };
}

describe('tool loader', () => {
  it('de-duplicates concurrent loads into one module import', async () => {
    let resolveLoad: (module: LoadedToolModule) => void = () => {};
    const loadModule = vi.fn(
      () =>
        new Promise<LoadedToolModule>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const loader = createToolLoader({ loadModule });
    const item = entry('a');

    const first = loader.load(item);
    const second = loader.load(item);
    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(loader.pendingCount()).toBe(1);
    expect(loader.isCached('a')).toBe(true);

    const module = { default: { id: 'a' } as unknown as ToolModule };
    resolveLoad(module);
    await expect(first).resolves.toBe(module);
    await expect(second).resolves.toBe(module);

    await expect(loader.load(item)).resolves.toBe(module);
    expect(loadModule).toHaveBeenCalledTimes(1);
  });

  it('shares a prefetched load with a later explicit load', async () => {
    const loadModule = vi.fn(async () => ({
      default: { id: 'a' } as unknown as ToolModule,
    }));
    const loader = createToolLoader({ loadModule });
    const item = entry('a');

    loader.prefetch(item);
    expect(loadModule).toHaveBeenCalledTimes(1);

    await loader.load(item);
    expect(loadModule).toHaveBeenCalledTimes(1);
  });

  it('drops rejected loads so a later attempt retries', async () => {
    const loadModule = vi
      .fn<() => Promise<LoadedToolModule>>()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockResolvedValueOnce({ default: { id: 'a' } as unknown as ToolModule });
    const loader = createToolLoader({ loadModule });
    const item = entry('a');

    await expect(loader.load(item)).rejects.toThrow('chunk failed');
    expect(loader.isCached('a')).toBe(false);

    await expect(loader.load(item)).resolves.toBeDefined();
    expect(loadModule).toHaveBeenCalledTimes(2);
  });

  it('never throws or leaves an unhandled rejection from prefetch', async () => {
    const loadModule = vi.fn(async () => {
      throw new Error('chunk failed');
    });
    const loader = createToolLoader({ loadModule });

    expect(() => loader.prefetch(entry('a'))).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
  });

  it('loads text and file modules through the same cache', async () => {
    const loader = createToolLoader();
    const module = await loader.load(fileEntry('file-a'));
    expect(module.default.id).toBe('file-a');
    expect(loader.isCached('file-a')).toBe(true);
  });

  it('skips cached, pending and unknown ids when prefetching lists', async () => {
    const scheduled: Array<() => void> = [];
    const loadModule = vi.fn(async (item: RegistryEntry) => ({
      default: { id: item.id } as unknown as ToolModule,
    }));
    const loader = createToolLoader({
      loadModule,
      scheduleIdle: (task) => scheduled.push(task),
    });
    const entries = new Map(
      ['a', 'b', 'c'].map((id) => [id, entry(id)] as const),
    );
    const resolve = (id: string) => entries.get(id);

    loader.prefetchIds(['a', 'missing', 'b', 'a'], resolve);
    expect(scheduled).toHaveLength(1);
    expect(loadModule).not.toHaveBeenCalled();

    scheduled.shift()?.();
    expect(loadModule.mock.calls.map(([item]) => item.id)).toEqual(['a', 'b']);

    loader.prefetchIds(['a', 'b', 'c'], resolve);
    expect(scheduled).toHaveLength(1);
    scheduled.shift()?.();
    expect(loadModule.mock.calls.map(([item]) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('limits each prefetch call to four newly scheduled entries', () => {
    const scheduled: Array<() => void> = [];
    const loadModule = vi.fn(async (item: RegistryEntry) => ({
      default: { id: item.id } as unknown as ToolModule,
    }));
    const loader = createToolLoader({
      loadModule,
      scheduleIdle: (task) => scheduled.push(task),
    });
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const entries = new Map(ids.map((id) => [id, entry(id)] as const));

    loader.prefetchIds(ids, (id) => entries.get(id));
    expect(scheduled).toHaveLength(1);

    // Each further call schedules at most four more newly queued ids.
    loader.prefetchIds(ids, (id) => entries.get(id));
    expect(scheduled).toHaveLength(2);

    scheduled.shift()?.();
    expect(loadModule.mock.calls.map(([item]) => item.id)).toEqual(['a', 'b', 'c', 'd']);

    scheduled.shift()?.();
    expect(loadModule.mock.calls.map(([item]) => item.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
      'f',
    ]);

    // Everything is now cached or pending, so nothing new is scheduled.
    loader.prefetchIds(ids, (id) => entries.get(id));
    expect(scheduled).toHaveLength(0);
  });

  it('queues a separate idle task for each new batch', () => {
    const scheduled: Array<() => void> = [];
    const loader = createToolLoader({
      loadModule: async () => ({ default: {} as unknown as ToolModule }),
      scheduleIdle: (task) => scheduled.push(task),
    });
    const resolve = (id: string) => entry(id);

    loader.prefetchIds(['a'], resolve);
    loader.prefetchIds(['b'], resolve);

    expect(scheduled).toHaveLength(2);
  });
});
