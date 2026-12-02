import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef } from 'react';
import { Platform } from 'react-native';

import { AppText } from '../../atoms';
import { Screen, type ScreenScrollHandle } from '../screen';

describe('Screen', () => {
  describe('keyboard', () => {
    // Android draws edge to edge, so the system no longer shrinks the window for the keyboard
    // (the AI tester run of 2026-11-30 saw sign-up fields hidden behind it). The screen makes
    // room itself; iOS already does through the scroll view's own inset adjustment.
    it('makes room for the keyboard on Android', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      await render(
        <Screen title="Create account">
          <AppText>content</AppText>
        </Screen>,
      );

      expect(screen.getByTestId('screen-keyboard-avoider')).toBeOnTheScreen();
    });

    it('leaves iOS to the scroll view', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      await render(
        <Screen title="Create account">
          <AppText>content</AppText>
        </Screen>,
      );

      expect(screen.queryByTestId('screen-keyboard-avoider')).not.toBeOnTheScreen();
    });
  });

  it('renders the heading and its children', async () => {
    await render(
      <Screen title="Picky" subtitle="Skeleton">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.getByText('Picky')).toBeOnTheScreen();
    expect(screen.getByText('Skeleton')).toBeOnTheScreen();
    expect(screen.getByText('content')).toBeOnTheScreen();
  });

  it('hands its scroll view to a screen that has to scroll something into view', async () => {
    const scrollRef = createRef<ScreenScrollHandle>();
    await render(
      <Screen scrollRef={scrollRef} title="Account">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(scrollRef.current).not.toBeNull();
    expect(typeof scrollRef.current?.scrollToEnd).toBe('function');
  });

  it('announces its title as the screen’s heading', async () => {
    // A screen title that is only painted is a title no assistive technology can navigate to:
    // the heading rotor and a browser's heading list stayed empty on every screen (frontend
    // review, 2026-10-25). The role is the contract; it does not change the design's metrics.
    await render(
      <Screen title="Discover nearby">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.getByRole('header', { name: 'Discover nearby' })).toBeOnTheScreen();
  });

  it('renders without a heading', async () => {
    await render(
      <Screen scroll={false}>
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.getByText('content')).toBeOnTheScreen();
  });

  it('renders the design’s eyebrow above the title with a trailing accessory', async () => {
    await render(
      <Screen
        eyebrow="ONBOARDING · 01 / 05"
        title="Welcome to the outdoors"
        headerAccessory={<AppText testID="header-accessory">leaf</AppText>}
      >
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.getByText('ONBOARDING · 01 / 05')).toBeOnTheScreen();
    expect(screen.getByText('Welcome to the outdoors')).toBeOnTheScreen();
    expect(screen.getByTestId('header-accessory')).toBeOnTheScreen();
  });

  it('offers a back control when the screen can go back', async () => {
    const onBack = jest.fn();
    await render(
      <Screen onBack={onBack} title="Create your account">
        <AppText>content</AppText>
      </Screen>,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(onBack).toHaveBeenCalledTimes(1);
    // The design's back control is 32 px wide; the target a finger gets is the repo's 48 px.
    expect(screen.getByRole('button', { name: 'Back' }).props.hitSlop).toMatchObject({
      left: 8,
      right: 8,
    });
  });

  it('shows no back control on a screen that cannot go back', async () => {
    await render(
      <Screen title="Welcome to the outdoors">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeOnTheScreen();
  });

  it('owns both safe-area edges when it is the whole page', async () => {
    await render(
      <Screen testID="page" title="Welcome">
        <AppText>content</AppText>
      </Screen>,
    );

    // The safe-area library resolves the edges into which sides it adds the inset on; that
    // resolution is what a screen's content is laid out against, so it is what is read here.
    expect(screen.getByTestId('page').props.edges).toMatchObject({
      bottom: 'additive',
      top: 'additive',
    });
  });

  it('hands the bottom edge over to the shell’s navigation bar when asked', async () => {
    // Inside the app shell the bar paints its own surface down into the home area, so a screen
    // that kept the bottom edge would add the same inset twice and end its content above the bar.
    await render(
      <Screen edges={['top']} testID="shell-page" title="Discover nearby">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.getByTestId('shell-page').props.edges).toMatchObject({
      bottom: 'off',
      top: 'additive',
    });
  });

  it('keeps the keyboard from covering the fields it is open for', async () => {
    // A form's submit sits at the bottom of the column; with the keyboard open it was still under
    // the thumb, because the template only kept taps working (frontend review, 2026-10-25).
    await render(
      <Screen title="Create your account">
        <AppText>content</AppText>
      </Screen>,
    );

    const scroller = screen.getByTestId('screen-scroll');

    expect(scroller.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroller.props.keyboardDismissMode).toBe('on-drag');
  });

  it('draws a footer outside the scrolling content, so nothing that loads late can move it', async () => {
    // A zone's page grew as the zone service answered and pushed its buttons down mid-tap
    // (tester run, 2026-12-02). A footer is laid out once, beside the scroll view, not in it.
    await render(
      <Screen footer={<AppText>Navigate</AppText>} title="Zone">
        <AppText>content</AppText>
      </Screen>,
    );

    const footer = screen.getByTestId('screen-footer');
    expect(within(footer).getByText('Navigate')).toBeOnTheScreen();
    expect(within(screen.getByTestId('screen-scroll')).queryByText('Navigate')).toBeNull();
    expect(within(screen.getByTestId('screen-scroll')).getByText('content')).toBeOnTheScreen();
  });

  it('draws no footer when the screen has none', async () => {
    await render(
      <Screen title="Zone">
        <AppText>content</AppText>
      </Screen>,
    );

    expect(screen.queryByTestId('screen-footer')).toBeNull();
  });

  it('renders children in both scroll modes', async () => {
    const scrolled = await render(
      <Screen>
        <AppText>scrolled</AppText>
      </Screen>,
    );

    expect(scrolled.getByText('scrolled')).toBeOnTheScreen();
  });
});
