import { expect, test, type Page } from '@playwright/test';

import { fakeAccountService, fakeReasoningService } from './fake-api';

/**
 * Full mobile app workflow E2E suite.
 *
 * Exercises every core user journey end-to-end in a phone-sized viewport (390 × 844) by typing,
 * clicking, toggling and navigating as a real user — the Playwright equivalent of a Cypress
 * workflow suite, running against the built Expo web export with deterministic faked APIs.
 *
 * Run headless:  npm run test:e2e
 * Watch live:    npm run test:e2e:headed
 * Interactive:   npm run test:e2e:ui
 */
test.use({ viewport: { width: 390, height: 844 } });

const REPORT_QUEUE_KEY = 'picky.report-queue.v1';

/** Signs in through the real UI from the welcome screen and lands on `/discover`. */
async function signInAsPicker(
  page: Page,
  { email = 'aino@example.fi', password = 'berries1234' } = {},
) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Already have an account? Sign in' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/discover$/);
  await expect(page.getByRole('tablist')).toBeVisible();
}

/** Completes sign-up and location consent from the welcome screen and lands on `/discover`. */
async function signUpAndConsent(
  page: Page,
  {
    name = 'Aino Korhonen',
    email = 'aino@example.fi',
    password = 'berries1234',
    acceptTracking = true,
  } = {},
) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(page).toHaveURL(/\/create-account$/);

  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('checkbox', { name: /I agree to the Terms/ }).click();
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/location-consent$/);

  if (acceptTracking) {
    await page.getByRole('checkbox', { name: /I consent to visit tracking/ }).click();
    await page.getByRole('button', { name: 'Continue to the map' }).click();
  } else {
    await page.getByRole('button', { name: /Not now/ }).click();
  }

  await expect(page).toHaveURL(/\/discover$/);
  await expect(page.getByRole('tablist')).toBeVisible();
}

test.describe('1. Onboarding & authentication workflows', () => {
  test('new user signs up with validation feedback, toggles password visibility, grants location consent and enters the app', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await page.goto('/');

    await expect(page.getByText('Find. Pick. Share. Sustain.')).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page).toHaveURL(/\/create-account$/);

    // Incomplete form shows what is still needed and disables submission.
    await expect(page.getByText(/Still needed:/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled();

    await page.getByLabel('Your name').fill('Aino Korhonen');
    await page.getByLabel('Email address').fill('aino@example.fi');
    await page.getByRole('textbox', { name: 'Password' }).fill('berries1234');

    // Toggle password visibility on and off.
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible();
    await page.getByRole('button', { name: 'Hide password' }).click();

    await page.getByRole('checkbox', { name: /I agree to the Terms/ }).click();
    await expect(page.getByRole('button', { name: 'Create account' })).toBeEnabled();
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/location-consent$/);
    await expect(page.getByRole('button', { name: 'Continue to the map' })).toBeDisabled();

    await page.getByRole('checkbox', { name: /I consent to visit tracking/ }).click();
    await expect(page.getByRole('button', { name: 'Continue to the map' })).toBeEnabled();
    await page.getByRole('button', { name: 'Continue to the map' }).click();

    await expect(page).toHaveURL(/\/discover$/);
    await expect(page.getByRole('tablist')).toBeVisible();
  });

  test('new user can skip visit tracking and browse with tracking disabled in Privacy settings', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signUpAndConsent(page, { acceptTracking: false });

    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);

    const trackingSwitch = page.getByRole('switch', {
      name: 'Visit tracking while the app is open',
    });
    await expect(trackingSwitch).not.toBeChecked();
  });

  test('returning user resets password (with mismatch check) and signs in', async ({ page }) => {
    await fakeAccountService(page);
    await page.goto('/');

    await page.getByRole('button', { name: 'Already have an account? Sign in' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    // Request a password reset link.
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);

    await page.getByRole('textbox', { name: 'Email address' }).fill('aino@example.fi');
    await page.getByRole('button', { name: 'Request reset link' }).click();
    await expect(page.getByText('Reset request accepted.')).toBeVisible();

    // Open the reset link, verify mismatch rejection on submit, then save a matching password.
    await page.goto('/reset-password?token=harness-reset-token');
    await page.getByRole('textbox', { name: 'New password', exact: true }).fill('newberries99');
    await page
      .getByRole('textbox', { name: 'Confirm new password', exact: true })
      .fill('different99');
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByText('The passwords don’t match.')).toBeVisible();

    await page
      .getByRole('textbox', { name: 'Confirm new password', exact: true })
      .fill('newberries99');
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByText('Password updated.')).toBeVisible();

    // Return to sign-in and sign in with the new password.
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);

    await page.getByRole('textbox', { name: 'Email address' }).fill('aino@example.fi');
    await page.getByRole('textbox', { name: 'Password' }).fill('newberries99');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/discover$/);
  });
});

test.describe('2. Discover, search, filtering, zone details & navigation workflows', () => {
  test('user searches zones, filters by species, switches between map and list views', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signInAsPicker(page);

    // All 50 pilot zones are loaded on Discover.
    await expect(page.getByText(/50 zones/)).toBeVisible();

    // Search narrows the zones and handles no-match cleanly.
    const searchInput = page.getByPlaceholder('Search a place or zone');
    await searchInput.fill('Laajavuori');
    await expect(page.getByText(/zone(s)? match/)).toBeVisible();

    await searchInput.fill('nonexistent-forest-xyz');
    await expect(page.getByText('No zone matches this search')).toBeVisible();

    await searchInput.fill('');
    await expect(page.getByText(/50 zones/)).toBeVisible();

    // Toggle species filter chips; turning off three leaves the last one active.
    await page.getByRole('checkbox', { name: 'Lingonberry' }).click();
    await page.getByRole('checkbox', { name: 'Cloudberry' }).click();
    await page.getByRole('checkbox', { name: 'Crowberry' }).click();
    // Clicking the last remaining species chip keeps it selected.
    const bilberryChip = page.getByRole('checkbox', { name: 'Bilberry' });
    await bilberryChip.click();
    await expect(bilberryChip).toBeChecked();

    // Switch to Zone list view and back to Map view.
    await page.getByRole('button', { name: 'Show zone list' }).click();
    await expect(page.getByRole('button', { name: 'Show map' })).toBeVisible();
    await expect(page.getByText('Laajavuori 1 · Bilberry')).toBeVisible();

    await page.getByRole('button', { name: 'Show map' }).click();
    await expect(page.getByRole('button', { name: 'Show zone list' })).toBeVisible();
  });

  test('user opens zone details, saves spot, views zone reports, previews route and starts a visit', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signUpAndConsent(page, { acceptTracking: true });

    // Open the featured zone card from Discover.
    const openCard = page.getByRole('button', { name: /Open zone .* details/ }).first();
    await expect(openCard).toBeVisible();
    await openCard.click();
    await expect(page).toHaveURL(/\/zone-details\?/);

    // Save the zone and confirm it appears in Saved spots.
    await page.getByRole('button', { name: 'Save zone' }).click();
    await expect(page.getByText('Zone saved. Find it in Saved spots.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove zone from saved zones' })).toBeVisible();

    // Open zone reports & trends from Zone details.
    await page.getByRole('button', { name: 'See the zone’s reports' }).click();
    await expect(page).toHaveURL(/\/zone-reports/);
    await expect(page.getByText('Last 30 days in this zone')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/zone-details\?/);

    // Start walking route, cancel back, then start again and begin visit.
    await page.getByRole('button', { name: /^Navigate/ }).click();
    await expect(page).toHaveURL(/\/route-to-zone/);

    await page.getByRole('button', { name: 'Cancel route' }).click();
    await expect(page).toHaveURL(/\/zone-details\?/);

    await page.getByRole('button', { name: /^Navigate/ }).click();
    await expect(page).toHaveURL(/\/route-to-zone/);

    await page.getByRole('button', { name: 'Start walking' }).click();
    await expect(page).toHaveURL(/\/active-visit/);
    await expect(page.getByText('No visit is running')).toBeVisible();

    // Verify the saved spot is listed under Profile -> Saved spots and can be removed.
    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);
    await page.getByRole('button', { name: 'Saved spots' }).click();
    await expect(page).toHaveURL(/\/saved-spots$/);
    await page
      .getByRole('button', { name: /Open zone .* details/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/zone-details\?/);

    await page.getByRole('button', { name: 'Remove zone from saved zones' }).click();
    await expect(page.getByText('Zone removed from Saved spots.')).toBeVisible();
  });
});

test.describe('3. Visits, analytics & offline sync workflows', () => {
  test('user views season analytics, switches visit period filter, and syncs queued reports in Downloads', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signInAsPicker(page);

    // Seed two local queued reports (one recent, one older) to exercise period filtering and sync.
    const nowIso = new Date().toISOString();
    await page.evaluate(
      ({ key, recent }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              amountText: '1.5',
              clientId: '00000000-0000-4000-8000-000000000901',
              minutes: 45,
              recordedAt: recent,
              speciesId: 'lingonberry',
              yieldRating: 4,
              zoneId: 'cc0e7929-de9f-516a-9049-7a25a1a6d092',
            },
            {
              amountText: '2.0',
              clientId: '00000000-0000-4000-8000-000000000902',
              minutes: 60,
              recordedAt: '2025-08-15T10:00:00.000Z',
              speciesId: 'bilberry',
              yieldRating: 5,
              zoneId: 'cc0e7929-de9f-516a-9049-7a25a1a6d092',
            },
          ]),
        );
      },
      { key: REPORT_QUEUE_KEY, recent: nowIso },
    );

    // Open Visits tab and verify analytics + period filter toggle.
    await page.getByRole('tab', { name: 'Visits' }).click();
    await expect(page).toHaveURL(/\/visits$/);
    await expect(page.getByText('Last 30 days')).toBeVisible();
    await expect(page.getByText('Visit history')).toBeVisible();

    await page.getByRole('radio', { name: 'All visits' }).click();
    await expect(page.getByRole('radio', { name: 'All visits' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('radio', { name: 'This month' }).click();
    await expect(page.getByRole('radio', { name: 'This month' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // Open Offline Sync Centre from Discover's downloads button.
    await page.getByRole('tab', { name: 'Discover' }).click();
    await expect(page).toHaveURL(/\/discover$/);
    await page.getByRole('button', { name: 'Offline maps and downloads' }).click();
    await expect(page).toHaveURL(/\/downloads$/);
    await expect(page.getByText('Ready beyond the signal')).toBeVisible();

    // Trigger sync and verify the queue clears once the fake API accepts the reports.
    const sendNow = page.getByRole('button', { name: 'Send now' });
    if (await sendNow.isVisible()) {
      await sendNow.click();
    }
    await expect(page.getByText('Nothing is waiting to sync.')).toBeVisible();
  });

  test('offline mode keeps queued reports safe and syncs them once back online', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signInAsPicker(page);

    // Intercept report submission to simulate a lost connection while offline.
    let offline = true;
    await page.route('https://picky-api.invalid/api/v1/reports', async (route) => {
      if (offline) {
        await route.abort('internetdisconnected');
        return;
      }
      await route.fallback();
    });

    // Seed a queued report while offline, then open Offline Sync Centre.
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify([
          {
            amountText: '1.2',
            clientId: '00000000-0000-4000-8000-000000000903',
            minutes: 38,
            recordedAt: new Date().toISOString(),
            speciesId: 'bilberry',
            yieldRating: 4,
            zoneId: 'cc0e7929-de9f-516a-9049-7a25a1a6d092',
          },
        ]),
      );
    }, REPORT_QUEUE_KEY);

    await page.getByRole('button', { name: 'Offline maps and downloads' }).click();
    await expect(page).toHaveURL(/\/downloads$/);
    await expect(page.getByText('Waiting to sync · 1 report')).toBeVisible();

    // Attempting to send while offline keeps the report safely queued and notifies the picker.
    await page.getByRole('button', { name: 'Send now' }).click();
    await expect(page.getByText('Waiting to sync · 1 report')).toBeVisible();

    // Reconnect and sync cleanly.
    offline = false;
    await page.getByRole('button', { name: 'Send now' }).click();
    await expect(page.getByText('Nothing is waiting to sync.')).toBeVisible();
  });

  test('GPS visit enters a zone, user ends visit, submits a zone report with species, rating and litres', async ({
    context,
    page,
  }) => {
    await context.grantPermissions(['geolocation']);
    // Emit two high-accuracy GPS fixes inside Laajavuori 1 (6 min apart) so the visit tracker
    // promotes the arrival into an active visit immediately without waiting 5 real minutes.
    await page.addInitScript(() => {
      const makePos = (timestamp: number) => ({
        coords: {
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          latitude: 62.2575,
          longitude: 25.698,
          speed: null,
        },
        timestamp,
      });

      const geo = {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success(makePos(Date.now()));
        },
        watchPosition: (success: (pos: unknown) => void) => {
          const start = Date.now() - 6 * 60 * 1000;
          window.setTimeout(() => success(makePos(start)), 50);
          window.setTimeout(() => success(makePos(Date.now())), 250);
          return 1;
        },
        clearWatch: () => undefined,
      };

      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: geo,
      });
    });

    await fakeAccountService(page);
    await signUpAndConsent(page, { acceptTracking: true });

    // Open zone details -> Navigate -> Start walking to view the live active visit.
    await page
      .getByRole('button', { name: /Open zone .* details/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/zone-details\?/);
    await page.getByRole('button', { name: /^Navigate/ }).click();
    await expect(page).toHaveURL(/\/route-to-zone/);
    await page.getByRole('button', { name: 'Start walking' }).click();
    await expect(page).toHaveURL(/\/active-visit/);

    // Active visit is live in Laajavuori 1; ending it opens Post-visit feedback.
    await expect(page.getByText('ACTIVE VISIT', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'End visit' }).click();
    await expect(page).toHaveURL(/\/post-visit-feedback/);
    await expect(page.getByText('Visit complete')).toBeVisible();

    // Fill out the zone report: choose Bilberry, rate Lots (5/5), enter 1.5 L, and save.
    await page.getByRole('radio', { name: 'Bilberry' }).click();
    await page.getByRole('radio', { name: /Lots/ }).click();
    await page.getByPlaceholder('1.3 l').fill('1.5');
    await page.getByRole('button', { name: 'Save report offline' }).click();

    // Saving lands on Visits with the new Laajavuori 1 · Bilberry report visible.
    await expect(page).toHaveURL(/\/visits$/);
    await expect(page.getByText('Laajavuori 1 · Bilberry').first()).toBeVisible();
  });
});

test.describe('4. Alerts & alert preferences workflows', () => {
  test('user reads explainable reasoning alerts, updates alert preferences, and opens an alerted zone', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await fakeReasoningService(page);
    await signInAsPicker(page);

    await page.getByRole('tab', { name: 'Alerts' }).click();
    await expect(page).toHaveURL(/\/alerts$/);
    await expect(page.getByText('Alerts from the forest')).toBeVisible();

    // Verify explainable alerts from the reasoning backend are rendered in score order.
    await expect(
      page.getByText('Bilberries in Laajavuori 1 are ripe with high yield confidence.'),
    ).toBeVisible();
    await expect(
      page.getByText('Lingonberries in Laajavuori 1 are starting to ripen.'),
    ).toBeVisible();

    // When live profile API is enabled, update alert radius & species interest from the Alerts card.
    const searchRadiusRow = page.getByRole('button', { name: /Search radius/ });
    if (await searchRadiusRow.isVisible()) {
      await searchRadiusRow.click();
      await expect(page).toHaveURL(/\/alert-preferences$/);
      await expect(page.getByRole('heading', { name: 'Alert preferences' })).toBeVisible();

      await page.getByRole('radio', { name: '25 km' }).click();
      await expect(page.getByRole('radio', { name: '25 km' })).toHaveAttribute(
        'aria-checked',
        'true',
      );

      const bilberryPref = page.getByRole('checkbox', { name: 'Bilberry' });
      await bilberryPref.click();
      await expect(bilberryPref).toBeChecked();

      // Update per-user quiet hours preset (PR #170).
      await page.getByRole('radio', { name: '22:00–08:00' }).click();
      await expect(page.getByRole('radio', { name: '22:00–08:00' })).toHaveAttribute(
        'aria-checked',
        'true',
      );

      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page).toHaveURL(/\/alerts$/);
      await expect(page.getByRole('button', { name: 'Search radius, 25 km' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Quiet hours, 22:00–08:00' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Species, Bilberry' })).toBeVisible();
    }

    // Clicking the top alert opens its zone details screen for that zone and species.
    await page.getByRole('button', { name: 'Open Laajavuori 1' }).first().click();
    await expect(page).toHaveURL(/\/zone-details\?/);
    await expect(page).toHaveURL(/species=bilberry/);
    await expect(page.getByRole('heading', { name: 'Laajavuori 1' })).toBeVisible();
  });
});

test.describe('5. Profile, privacy, language, appearance & account lifecycle workflows', () => {
  test('user toggles privacy settings, appearance, language (EN <-> FI), edits name, checks data & signs out', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signUpAndConsent(page, { acceptTracking: true });

    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);

    // 1. Toggle visit tracking switch off and back on.
    const trackingSwitch = page.getByRole('switch', {
      name: 'Visit tracking while the app is open',
    });
    await expect(trackingSwitch).toBeChecked();
    await trackingSwitch.click();
    await expect(trackingSwitch).not.toBeChecked();
    await trackingSwitch.click();
    await expect(trackingSwitch).toBeChecked();

    // 2. Change default spot visibility.
    await page.getByRole('radio', { name: 'Shared' }).click();
    await expect(page.getByRole('radio', { name: 'Shared' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // 3. Switch Appearance theme (Dark -> Light -> System).
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Light' }).click();
    await expect(page.getByRole('radio', { name: 'Light' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('radio', { name: 'System' }).click();

    // 4. Switch language to Finnish (Suomi) and verify UI translates, then back to English.
    await page.getByRole('button', { name: /Language/ }).click();
    await expect(page).toHaveURL(/\/language$/);

    await page.getByRole('radio', { name: 'Suomi' }).click();
    await expect(page.getByRole('heading', { name: 'Kieli' })).toBeVisible();

    await page.getByRole('radio', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'Language' })).toBeVisible();

    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);

    // 5. Account & security: update display name, test wrong password on delete account.
    await page.getByRole('button', { name: 'Account & security' }).click();
    await expect(page).toHaveURL(/\/account-security$/);

    const nameField = page.getByRole('textbox', { name: 'Name' });
    await nameField.fill('Aino Berrypicker');
    await page.getByRole('button', { name: 'Save name' }).click();
    await expect(page.getByText('Name saved.')).toBeVisible();
    await expect(page.getByTestId('account-security-row')).toContainText('Aino Berrypicker');

    // Attempt account deletion with wrong password -> refused cleanly.
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
    await page.getByRole('button', { name: 'Delete account permanently' }).click();
    await expect(page.getByText('That password didn’t match. Nothing was deleted.')).toBeVisible();

    // 6. Inspect Terms & privacy -> Your data.
    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);
    await page.getByRole('button', { name: 'Terms & privacy' }).click();
    await expect(page).toHaveURL(/\/terms-privacy$/);
    await page.getByRole('button', { name: 'Your data' }).click();
    await expect(page).toHaveURL(/\/your-data$/);
    await expect(page.getByTestId('your-data-record-account')).toContainText('aino@example.fi');
    await expect(page.getByRole('button', { name: 'Share a copy' })).toBeVisible();

    // 7. Sign out and verify device records are cleared.
    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('button', { name: 'Sign out and delete' }).click();

    await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
    const storageAfterSignOut = await page.evaluate(() => ({
      consent: localStorage.getItem('picky.privacy-consent.v2'),
      plan: localStorage.getItem('picky.saved-zones.v1'),
      queue: localStorage.getItem('picky.report-queue.v1'),
    }));
    expect(storageAfterSignOut).toEqual({ consent: null, plan: null, queue: null });
  });

  test('user permanently deletes account with valid password and device records are cleared', async ({
    page,
  }) => {
    await fakeAccountService(page);
    await signUpAndConsent(page, { acceptTracking: true });

    await page.getByRole('tab', { name: 'Profile' }).click();
    await expect(page).toHaveURL(/\/privacy-settings$/);
    await page.getByRole('button', { name: 'Account & security' }).click();
    await expect(page).toHaveURL(/\/account-security$/);

    await page.getByRole('textbox', { name: 'Password' }).fill('berries1234');
    await page.getByRole('button', { name: 'Delete account permanently' }).click();

    await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
    const storageAfterDelete = await page.evaluate(() => ({
      consent: localStorage.getItem('picky.privacy-consent.v2'),
      plan: localStorage.getItem('picky.saved-zones.v1'),
      queue: localStorage.getItem('picky.report-queue.v1'),
    }));
    expect(storageAfterDelete).toEqual({ consent: null, plan: null, queue: null });
  });
});
