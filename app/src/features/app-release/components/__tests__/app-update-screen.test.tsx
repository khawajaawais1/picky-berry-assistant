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

  it('offers retry and continue when the store page cannot open', async () => {
    const openUrl = jest
      .fn()
      .mockRejectedValueOnce(new Error('store page unavailable'))
      .mockResolvedValueOnce(true);
    const onContinue = jest.fn();
    await render(
      <AppUpdateScreen
        onContinue={onContinue}
        openUrl={openUrl}
        updateUrl="https://apps.example.test/picky"
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen(),
    );
    expect(
      screen.getByText('The update page didn’t open. Try again, or continue with this version.'),
    ).toBeOnTheScreen();
    // The sentence arrives after a press, so it has to be a live region rather than paint alone.
    expect(screen.getByRole('status')).toHaveTextContent(
      'The update page didn’t open. Try again, or continue with this version.',
    );
    expect(screen.getByRole('button', { name: 'Continue without updating' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Update Picky' })).toBeOnTheScreen();
  });

  it('lets the tester continue after the store page fails to open', async () => {
    const openUrl = jest.fn(async () => {
      throw new Error('store page unavailable');
    });
    const onContinue = jest.fn();
    await render(
      <AppUpdateScreen
        onContinue={onContinue}
        openUrl={openUrl}
        updateUrl="https://apps.example.test/picky"
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Update Picky' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continue without updating' })).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Continue without updating' }));

    expect(onContinue).toHaveBeenCalledTimes(1);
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
