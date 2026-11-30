import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { OfflineBasemap, OfflineBasemapState } from '../offline-basemap';
import { useOfflineBasemap } from '../use-offline-basemap';

/** A store the test moves by hand. */
function fakeBasemap(initial: OfflineBasemapState = { status: 'unknown' }) {
  let state = initial;
  const listeners = new Set<() => void>();
  const store: OfflineBasemap = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: jest.fn(async () => {
      state = { status: 'none' };
      listeners.forEach((listener) => listener());
    }),
    download: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
  };
  const move = (next: OfflineBasemapState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  return { move, store };
}

describe('useOfflineBasemap', () => {
  it('looks for a kept map once, the first time it is read', async () => {
    const { store } = fakeBasemap();

    const { result } = await renderHook(() => useOfflineBasemap(store));

    await waitFor(() => expect(result.current).toEqual({ status: 'none' }));
    expect(store.load).toHaveBeenCalledTimes(1);
  });

  it('does not look again once the state is known', async () => {
    const { store } = fakeBasemap({ status: 'none' });

    await renderHook(() => useOfflineBasemap(store));

    expect(store.load).not.toHaveBeenCalled();
  });

  it('follows the map as it downloads', async () => {
    const { move, store } = fakeBasemap({ status: 'none' });
    const { result } = await renderHook(() => useOfflineBasemap(store));

    await act(async () => move({ status: 'downloading', done: 3, total: 10 }));

    expect(result.current).toEqual({ status: 'downloading', done: 3, total: 10 });
  });

  it('is no map at all on a build that cannot keep one', async () => {
    const { result } = await renderHook(() => useOfflineBasemap(undefined));

    expect(result.current).toEqual({ status: 'none' });
  });
});
