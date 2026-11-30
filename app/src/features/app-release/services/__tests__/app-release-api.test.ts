import { createApiClient, type ApiClient, type ApiFetch } from '@/services/api';

import { fetchAppReleaseConfig } from '../app-release-api';

function clientReturning(body: unknown, status = 200) {
  const fetchImpl = jest.fn<ReturnType<ApiFetch>, Parameters<ApiFetch>>(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));

  return {
    client: createApiClient({
      baseUrl: 'https://api.example.test',
      tokens: { accessToken: async () => 'secret-token', refresh: async () => null },
      fetchImpl,
    }),
    fetchImpl,
  };
}

describe('fetchAppReleaseConfig', () => {
  it('reads the public configuration without sending the session', async () => {
    const { client, fetchImpl } = clientReturning({
      min_supported_version: '0.6.0',
      update_url: 'https://apps.example.test/picky',
    });

    await expect(fetchAppReleaseConfig(client)).resolves.toEqual({
      minSupportedVersion: '0.6.0',
      updateUrl: 'https://apps.example.test/picky',
    });

    expect(fetchImpl.mock.calls[0]![0]).toBe('https://api.example.test/api/v1/app/config');
    expect(fetchImpl.mock.calls[0]![1].headers).not.toHaveProperty('Authorization');
  });

  it('accepts a missing update URL', async () => {
    for (const updateUrl of [null, undefined]) {
      const { client } = clientReturning({
        min_supported_version: '0.6.0',
        update_url: updateUrl,
      });

      await expect(fetchAppReleaseConfig(client)).resolves.toEqual({
        minSupportedVersion: '0.6.0',
        updateUrl: null,
      });
    }
  });

  it('refuses a response whose minimum version is not a version', async () => {
    const { client } = clientReturning({ min_supported_version: 'latest' });

    await expect(fetchAppReleaseConfig(client)).resolves.toBeNull();
  });

  it('drops an update URL that is not https', async () => {
    const { client } = clientReturning({
      min_supported_version: '0.6.0',
      update_url: 'javascript:alert(1)',
    });

    await expect(fetchAppReleaseConfig(client)).resolves.toEqual({
      minSupportedVersion: '0.6.0',
      updateUrl: null,
    });
  });

  it('refuses a body that is not an object', async () => {
    const { client } = clientReturning(null);

    await expect(fetchAppReleaseConfig(client)).resolves.toBeNull();
  });

  it('refuses an update URL that is not text', async () => {
    const { client } = clientReturning({
      min_supported_version: '0.6.0',
      update_url: 42,
    });

    await expect(fetchAppReleaseConfig(client)).resolves.toBeNull();
  });

  it('answers null when the transport itself throws', async () => {
    const client: ApiClient = {
      request: async () => {
        throw new Error('a programming error, not a network one');
      },
    };

    await expect(fetchAppReleaseConfig(client)).resolves.toBeNull();
  });

  it('answers null when the server cannot be reached', async () => {
    const client = createApiClient({
      baseUrl: 'https://api.example.test',
      tokens: { accessToken: async () => null, refresh: async () => null },
      fetchImpl: async () => {
        throw new Error('offline');
      },
    });

    await expect(fetchAppReleaseConfig(client)).resolves.toBeNull();
  });
});
