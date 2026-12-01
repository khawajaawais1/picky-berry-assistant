import { expect, test, type Page } from '@playwright/test';

import { fakeAccountService } from './fake-api';
import {
  FRAME_VIEWPORT,
  LARGEST_FONT_SCALE,
  applyFontScale,
  measureFigures,
  type FigureMeasurement,
} from './measure';

/**
 * The two analytics cards at the design's text size and at 200 %, measured in the built app.
 *
 * The layout harness (`layout.spec.ts`) opens every screen on a freshly loaded export with no
 * session, which is the honest state of a first visit — and that is why these cards were never
 * in CI: `/visits` and `/zone-reports` ask the API for analytics, a session lives in the process
 * rather than in web storage (ADR-028), and so both screens drew their “could not be read”
 * states there. The cards' figures were only ever checked by hand, and the 200 % break shipped.
 *
 * This is the session half of that harness, like `accessibility.spec.ts`: it signs in through
 * the app's own form against the fake account service, walks to each card the way a picker does
 * (Discover's zone card → the zone's reports; the Visits tab), and measures **every figure** at
 * both text sizes. The failure it guards is a value that wraps inside its own box — “10 h
 * 20 min” broken across three lines — because the row already moves a figure that no longer
 * fits to a line of its own.
 */

/** The picker's card: four figures in two rows. */
const MY_FIGURES = [
  'my-analytics-visits',
  'my-analytics-stay',
  'my-analytics-median',
  'my-analytics-reports',
] as const;

/** The zone's card: three figures over the visits chart, two over the reports. */
const ZONE_FIGURES = [
  'zone-trends-visits',
  'zone-trends-visitors',
  'zone-trends-median',
  'zone-trends-reports',
  'zone-trends-rating',
] as const;

/** Signs in through screen 01b, the form a returning picker really uses. */
async function signIn(page: Page): Promise<void> {
  await fakeAccountService(page);
  await page.goto('/sign-in');
  await page.getByRole('textbox', { name: 'Email address' }).fill('aino@example.fi');
  await page.getByRole('textbox', { name: 'Password' }).fill('berries1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/discover$/);
}

/**
 * The zone reports screen through the two controls a picker presses: frame 06's card opens the
 * zone (frame 07), and its own action opens the list. A fresh `goto` would be shorter and would
 * also drop the in-memory session this run acquired, which is the point of the walk.
 */
async function openZoneReports(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Open zone Laajavuori 7 details' }).first().click();
  await expect(page).toHaveURL(/\/zone-details\?/);
  await page.getByRole('button', { name: 'See the zone’s reports' }).click();
  await expect(page).toHaveURL(/\/zone-reports\?/);
}

/** Every way a figure can fail, in one list so a run names all of them rather than the first. */
function problems(
  measurements: FigureMeasurement[],
  expected: readonly string[],
  scale: number,
): string[] {
  const found = measurements.filter((measurement) => measurement.found);

  return [
    ...expected
      .filter((testID) => !measurements.some((measurement) => measurement.testID === testID))
      .map((testID) => `${testID} was not measured`),
    ...(found.length === expected.length
      ? []
      : [`only ${found.length} of ${expected.length} figures were drawn`]),
    ...found.flatMap(({ testID, lines, height, clipped }) => [
      ...(lines > 1
        ? [`${testID} occupies ${lines} lines at ${scale * 100} % (${height} px)`]
        : []),
      ...(clipped ? [`${testID} is cut off horizontally at ${scale * 100} %`] : []),
    ]),
  ];
}

async function measureCard(
  page: Page,
  testID: string,
  figures: readonly string[],
  scale: number,
): Promise<void> {
  await expect(page.getByTestId(testID)).toBeVisible();

  // Without this the case would pass by measuring the design's type and calling it 200 %.
  if (scale > 1) {
    expect(await applyFontScale(page, scale)).toBeGreaterThan(0);
  }

  expect(problems(await measureFigures(page, figures), figures, scale)).toEqual([]);
}

for (const scale of [1, LARGEST_FONT_SCALE]) {
  test(`every analytics figure stays on one line at ${scale * 100} % text`, async ({ browser }) => {
    const context = await browser.newContext({
      colorScheme: 'light',
      locale: 'en-US',
      viewport: FRAME_VIEWPORT,
    });
    const page = await context.newPage();

    await signIn(page);
    await openZoneReports(page);
    await measureCard(page, 'zone-trends', ZONE_FIGURES, scale);

    // The picker's own card, reached through the bar — still the same session, and the same
    // scaled text size once this run is the 200 % one.
    await page.getByRole('tab', { name: 'Visits' }).click();
    await expect(page).toHaveURL(/\/visits$/);
    await measureCard(page, 'my-analytics', MY_FIGURES, scale);

    await context.close();
  });
}
