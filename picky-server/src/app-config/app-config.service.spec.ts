import { appConfigFromEnv } from './app-config.service';

describe('appConfigFromEnv', () => {
  it('serves an inert configuration when nothing is configured', () => {
    expect(appConfigFromEnv({} as NodeJS.ProcessEnv)).toEqual({
      min_supported_version: '0.0.0',
      update_url: null,
    });
  });

  it('serves the minimum version and https update URL the deployment configures', () => {
    expect(
      appConfigFromEnv({
        APP_MIN_SUPPORTED_VERSION: ' 0.6.0 ',
        APP_UPDATE_URL: ' https://apps.example.fi/picky ',
      } as NodeJS.ProcessEnv),
    ).toEqual({
      min_supported_version: '0.6.0',
      update_url: 'https://apps.example.fi/picky',
    });
  });

  it('ignores a malformed minimum version instead of blocking every launch', () => {
    expect(
      appConfigFromEnv({
        APP_MIN_SUPPORTED_VERSION: 'latest',
      } as NodeJS.ProcessEnv),
    ).toEqual({ min_supported_version: '0.0.0', update_url: null });
  });

  it('drops an update URL that is not https', () => {
    for (const updateUrl of [
      'http://apps.example.fi/picky',
      'javascript:alert(1)',
      'apps.example.fi/picky',
    ]) {
      expect(
        appConfigFromEnv({
          APP_UPDATE_URL: updateUrl,
        } as NodeJS.ProcessEnv),
      ).toMatchObject({ update_url: null });
    }
  });
});
