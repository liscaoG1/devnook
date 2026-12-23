import { describe, expect, it, vi } from 'vitest';
import { createSessionCache, type SessionLike, type SessionKind } from './sessions';

function session(id: string, kind: SessionKind) {
  return { id, kind, destroy: vi.fn() };
}

describe('session cache', () => {
  it('tracks LRU order and refreshes recency on get', () => {
    const cache = createSessionCache();
    for (const id of ['t1', 't2', 't3']) cache.add(session(id, 'text'));

    expect(cache.ids()).toEqual(['t1', 't2', 't3']);
    expect(cache.get('t1')?.id).toBe('t1');
    expect(cache.ids()).toEqual(['t2', 't3', 't1']);
  });

  it('evicts the least-recently-used session at the six-session limit', () => {
    const cache = createSessionCache();
    const sessions = Array.from({ length: 6 }, (_, index) => session(`t${index + 1}`, 'text'));
    for (const item of sessions) cache.add(item);

    cache.get('t1');
    const evicted = cache.add(session('t7', 'text'));

    expect(evicted).toEqual(['t2']);
    expect(sessions[1].destroy).toHaveBeenCalledTimes(1);
    expect(sessions[0].destroy).not.toHaveBeenCalled();
    expect(cache.ids()).toEqual(['t3', 't4', 't5', 't6', 't1', 't7']);
    expect(cache.size()).toBe(6);
  });

  it('enforces the three-file-session limit independently of total size', () => {
    const cache = createSessionCache();
    const f1 = session('f1', 'file');
    const f2 = session('f2', 'file');
    const f3 = session('f3', 'file');
    cache.add(f1);
    cache.add(f2);
    cache.add(f3);
    cache.add(session('t1', 'text'));

    expect(cache.fileCount()).toBe(3);
    expect(cache.size()).toBe(4);

    const evicted = cache.add(session('f4', 'file'));

    expect(evicted).toEqual(['f1']);
    expect(f1.destroy).toHaveBeenCalledTimes(1);
    expect(cache.ids()).toEqual(['f2', 'f3', 't1', 'f4']);
    expect(cache.fileCount()).toBe(3);
    expect(cache.size()).toBe(4);
  });

  it('evicts the LRU file session, not merely the oldest session', () => {
    const cache = createSessionCache();
    const f1 = session('f1', 'file');
    const f2 = session('f2', 'file');
    const f3 = session('f3', 'file');
    cache.add(f1);
    cache.add(f2);
    cache.add(f3);
    cache.get('f1');

    expect(cache.add(session('f4', 'file'))).toEqual(['f2']);
    expect(f2.destroy).toHaveBeenCalled();
    expect(cache.ids()).toEqual(['f3', 'f1', 'f4']);
  });

  it('removes a session without destroying it and returns it', () => {
    const cache = createSessionCache();
    const item = session('t1', 'text');
    cache.add(item);

    expect(cache.remove('t1')).toBe(item);
    expect(item.destroy).not.toHaveBeenCalled();
    expect(cache.get('t1')).toBeUndefined();
    expect(cache.remove('missing')).toBeUndefined();
  });

  it('destroys every session and empties the cache', () => {
    const cache = createSessionCache();
    const items = [session('t1', 'text'), session('f1', 'file'), session('f2', 'file')];
    for (const item of items) cache.add(item);

    cache.destroyAll();

    for (const item of items) expect(item.destroy).toHaveBeenCalledTimes(1);
    expect(cache.size()).toBe(0);
    expect(cache.ids()).toEqual([]);
  });

  it('replaces a duplicate id, destroying the old session', () => {
    const cache = createSessionCache();
    const old = session('t1', 'text');
    cache.add(old);

    const evicted = cache.add(session('t1', 'text'));

    expect(evicted).toEqual(['t1']);
    expect(old.destroy).toHaveBeenCalledTimes(1);
    expect(cache.size()).toBe(1);
  });
});
