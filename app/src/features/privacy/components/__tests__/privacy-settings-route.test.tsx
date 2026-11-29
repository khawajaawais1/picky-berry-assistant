import { render } from '@testing-library/react-native';

import PrivacySettingsRoute from '@/app/(app)/privacy-settings';

const mockScreen = jest.fn((_props: Record<string, unknown>) => null);

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('@/features/privacy', () => ({
  appAccountApi: {},
  PrivacySettingsScreen: (props: Record<string, unknown>) => mockScreen(props),
}));

jest.mock('@/services/sign-out', () => ({ signOut: jest.fn() }));

describe('the privacy settings route', () => {
  it('offers no marketplace row, because the API no longer serves the marketplace', async () => {
    await render(<PrivacySettingsRoute />);

    const props = mockScreen.mock.calls[0]?.[0];
    expect(props).toBeDefined();
    // The screen draws its marketplace row only when it is given somewhere to go.
    expect(props?.onOpenMarketplace).toBeUndefined();
    // The route's other destinations are untouched.
    expect(props?.onOpenSync).toEqual(expect.any(Function));
    expect(props?.onOpenSavedSpots).toEqual(expect.any(Function));
  });
});
