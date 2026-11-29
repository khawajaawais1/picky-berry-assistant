import { render, screen } from '@testing-library/react-native';

import MarketBrowseRoute from '@/app/marketplace';
import MarketChatRoute from '@/app/marketplace-chat';
import MarketListingRoute from '@/app/marketplace-listing';
import MarketOrderRoute from '@/app/marketplace-order';

const mockMarketCall = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useCanGoBack: () => true,
  useLocalSearchParams: () => ({ listing: 'l1', order: 'o1' }),
}));

// The market API is replaced by spies that record any call: the API no longer serves
// `/market/*`, so no marketplace route may reach for it.
jest.mock('@/features/marketplace', () => {
  const actual =
    jest.requireActual<typeof import('@/features/marketplace')>('@/features/marketplace');
  const call = (...args: unknown[]) => mockMarketCall(...args);
  return {
    ...actual,
    appMarketApi: new Proxy({}, { get: () => call }),
  };
});

describe.each([
  ['/marketplace', MarketBrowseRoute],
  ['/marketplace-listing', MarketListingRoute],
  ['/marketplace-chat', MarketChatRoute],
  ['/marketplace-order', MarketOrderRoute],
])('the %s route', (_path, Route) => {
  it('says the marketplace is unavailable and never calls the market API', async () => {
    await render(<Route />);

    expect(screen.getByTestId('marketplace-unavailable')).toHaveTextContent(
      'The marketplace isn’t available right now.',
    );
    expect(mockMarketCall).not.toHaveBeenCalled();
  });
});
