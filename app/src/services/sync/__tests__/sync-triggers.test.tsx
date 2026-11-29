import { act, render } from '@testing-library/react-native';
import * as Network from 'expo-network';
import { AppState, type AppStateStatus } from 'react-native';

import { SyncTriggers } from '../sync-triggers';

type NetworkListener = (state: Network.NetworkState) => void;

/** The listener the component handed to `expo-network`, so a test can change the connection. */
function networkListener(): NetworkListener {
  const listener = (Network.addNetworkStateListener as jest.Mock).mock.calls.at(-1)?.[0];
  if (!listener) throw new Error('SyncTriggers did not listen for the connection');
  return listener as NetworkListener;
}

/** Captures the AppState listener the component registers, so a test can bring the app back. */
function captureAppState() {
  let listener: ((state: AppStateStatus) => void) | null = null;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    listener = handler as (state: AppStateStatus) => void;
    return { remove };
  });
  return {
    remove,
    become: async (state: AppStateStatus) => act(async () => listener?.(state)),
  };
}

function fakeSync() {
  return { sync: jest.fn(async () => ({ failed: [], finishedAt: '2026-08-28T10:55:00.000Z' })) };
}

describe('SyncTriggers', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('syncs once when the app shell opens, and draws nothing', async () => {
    captureAppState();
    const sync = fakeSync();

    const { toJSON } = await render(<SyncTriggers sync={sync} />);

    expect(sync.sync).toHaveBeenCalledTimes(1);
    expect(toJSON()).toBeNull();
  });

  it('syncs when the connection comes back after being lost', async () => {
    captureAppState();
    const sync = fakeSync();
    await render(<SyncTriggers sync={sync} />);
    const changeTo = async (state: Network.NetworkState) =>
      act(async () => networkListener()(state));

    await changeTo({ isConnected: false });
    expect(sync.sync).toHaveBeenCalledTimes(1);

    await changeTo({ isConnected: true, isInternetReachable: true });
    expect(sync.sync).toHaveBeenCalledTimes(2);
  });

  it('treats a network with no internet behind it as still offline', async () => {
    captureAppState();
    const sync = fakeSync();
    await render(<SyncTriggers sync={sync} />);
    const changeTo = async (state: Network.NetworkState) =>
      act(async () => networkListener()(state));

    await changeTo({ isConnected: false });
    await changeTo({ isConnected: true, isInternetReachable: false });
    expect(sync.sync).toHaveBeenCalledTimes(1);

    await changeTo({ isConnected: true, isInternetReachable: true });
    expect(sync.sync).toHaveBeenCalledTimes(2);
  });

  it('does not sync again for a connection that was never lost', async () => {
    captureAppState();
    const sync = fakeSync();
    await render(<SyncTriggers sync={sync} />);
    const changeTo = async (state: Network.NetworkState) =>
      act(async () => networkListener()(state));

    // The platform's first answer, then a switch from Wi-Fi to mobile data.
    await changeTo({ isConnected: true, isInternetReachable: true });
    await changeTo({ isConnected: true, isInternetReachable: true });

    expect(sync.sync).toHaveBeenCalledTimes(1);
  });

  it('syncs when the app returns to the foreground', async () => {
    const appState = captureAppState();
    const sync = fakeSync();
    await render(<SyncTriggers sync={sync} />);

    await appState.become('background');
    expect(sync.sync).toHaveBeenCalledTimes(1);

    await appState.become('active');
    expect(sync.sync).toHaveBeenCalledTimes(2);
  });

  it('stops listening when it unmounts', async () => {
    const appState = captureAppState();
    const removeNetwork = jest.fn();
    (Network.addNetworkStateListener as jest.Mock).mockReturnValueOnce({ remove: removeNetwork });

    const view = await render(<SyncTriggers sync={fakeSync()} />);
    await view.unmount();

    expect(removeNetwork).toHaveBeenCalledTimes(1);
    expect(appState.remove).toHaveBeenCalledTimes(1);
  });
});
