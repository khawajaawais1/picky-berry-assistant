import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';

import { createApiClient, type ApiClient, type ApiFetch } from '@/services/api';

import { AppReleaseGate } from '../app-release-gate';

function clientServing(body: unknown) {
  const fetchImpl = jest.fn<ReturnType<ApiFetch>, Parameters<ApiFetch>>(async () => ({
    ok: true,
    status: 200,
    json: async () => body,
  }));

  return {
    client: createApiClient({
      baseUrl: 'https://api.example.test',
      tokens: { accessToken: async () => null, refresh: async () => null },
      fetchImpl,
    }),
    fetchImpl,
  };
}

function offlineClient(): ApiClient {
  return createApiClient({
    baseUrl: 'https://api.example.test',
    tokens: { accessToken: async () => null, refresh: async () => null },
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
}

const CONFIG = {
  min_supported_version: '0.6.0',
  update_url: 'https://apps.example.test/picky',
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('AppReleaseGate', () => {
  it('leaves a supported build alone', async () => {
    const { client, fetchImpl } = clientServing(CONFIG);

    await render(
      <AppReleaseGate client={client} currentVersion="0.6.0">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    await act(async () => undefined);

    expect(screen.getByText('app')).toBeOnTheScreen();
    expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen();
  });

  it('covers an older build with the upgrade screen', async () => {
    const { client } = clientServing(CONFIG);

    await render(
      <AppReleaseGate client={client} currentVersion="0.5.2">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await waitFor(() => expect(screen.getByText('Update Picky to keep picking')).toBeOnTheScreen());
  });

  it('does not block when a newer floor has no update page', async () => {
    const { client, fetchImpl } = clientServing({
      min_supported_version: '0.6.0',
      update_url: null,
    });

    await render(
      <AppReleaseGate client={client} currentVersion="0.5.2">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    await act(async () => undefined);

    expect(screen.getByText('app')).toBeOnTheScreen();
    expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen();
  });

  it('lets the tester continue after the update page fails to open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('store page unavailable'));
    const { client } = clientServing(CONFIG);

    await render(
      <AppReleaseGate client={client} currentVersion="0.5.2">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await waitFor(() => expect(screen.getByText('Update Picky to keep picking')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continue without updating' })).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Continue without updating' }));

    await waitFor(() =>
      expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen(),
    );
    expect(screen.getByText('app')).toBeOnTheScreen();
  });

  it('stays usable when the check cannot reach the server', async () => {
    await render(
      <AppReleaseGate client={offlineClient()} currentVersion="0.5.2">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await act(async () => undefined);

    expect(screen.getByText('app')).toBeOnTheScreen();
    expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen();
  });

  it('stays usable when the server answers with a body the app cannot read', async () => {
    const { client } = clientServing({ min_supported_version: 'latest' });

    await render(
      <AppReleaseGate client={client} currentVersion="0.5.2">
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await act(async () => undefined);

    expect(screen.getByText('app')).toBeOnTheScreen();
    expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen();
  });

  it('does not check a build whose version it cannot read', async () => {
    const { client, fetchImpl } = clientServing(CONFIG);

    await render(
      <AppReleaseGate client={client} currentVersion={null}>
        <Text>app</Text>
      </AppReleaseGate>,
    );

    await act(async () => undefined);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(screen.getByText('app')).toBeOnTheScreen();
    expect(screen.queryByText('Update Picky to keep picking')).not.toBeOnTheScreen();
  });
});
