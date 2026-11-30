import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { AppUpdateScreen } from '../app-update-screen';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('AppUpdateScreen', () => {
  it('explains that the build is too old and that saved data stays on the phone', async () => {
    await render(<AppUpdateScreen updateUrl={null} />);

    expect(screen.getByText('PICKY · UPDATE REQUIRED')).toBeOnTheScreen();
    expect(screen.getByText('Update Picky to keep picking')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'This version can no longer reach the zone service. Your saved spots and reports stay on this phone.',
      ),
    ).toBeOnTheScreen();
  });

  it('opens the store page the server named', async () => {
    const openUrl = jest.fn(async () => true);
    await render(<AppUpdateScreen openUrl={openUrl} updateUrl="https://apps.example.test/picky" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));

    expect(openUrl).toHaveBeenCalledWith('https://apps.example.test/picky');
  });

  it('falls back to the manual instruction when the store page cannot open', async () => {
    const openUrl = jest.fn(async () => {
      throw new Error('store page unavailable');
    });
    await render(<AppUpdateScreen openUrl={openUrl} updateUrl="https://apps.example.test/picky" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));

    await waitFor(() =>
      expect(
        screen.getByText('Open your app store and update Picky to keep using it.'),
      ).toBeOnTheScreen(),
    );
    expect(screen.queryByRole('button', { name: 'Update Picky' })).not.toBeOnTheScreen();
  });

  it('uses the platform linker when no opener is given', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
    await render(<AppUpdateScreen updateUrl="https://apps.example.test/picky" />);

    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));

    expect(openURL).toHaveBeenCalledWith('https://apps.example.test/picky');
  });

  it('tells the picker how to update when no store page was configured', async () => {
    await render(<AppUpdateScreen updateUrl={null} />);

    expect(screen.queryByRole('button', { name: 'Update Picky' })).not.toBeOnTheScreen();
    expect(
      screen.getByText('Open your app store and update Picky to keep using it.'),
    ).toBeOnTheScreen();
  });
});
