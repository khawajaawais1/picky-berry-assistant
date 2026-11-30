import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  clearVisitSession,
  publishVisitSession,
  type VisitSessionVisit,
} from '@/features/visits/hooks/use-visit-session';

import { ReportPrompt } from '../report-prompt';

/**
 * A visit can end while the picker is on another screen: the grace window passes, or the app
 * returns to the foreground after it did. The report screen only opens by itself from the active
 * visit screen, so without this prompt that visit was sent to the server and the picker was never
 * asked how the picking went (visit-detection check, 2026-11-30).
 */
const FINALIZED: VisitSessionVisit = {
  visitId: '25aca230-ddb0-41b7-806b-3f9d68c4d218',
  zoneId: '000f7e42-40f0-5113-ae21-da9d6f68b362',
  zoneName: 'Ylistönmäki 1',
  openedAt: Date.parse('2026-11-29T23:00:29.000Z'),
  endedAt: Date.parse('2026-11-30T00:01:54.000Z'),
};

describe('ReportPrompt', () => {
  beforeEach(() => clearVisitSession());

  it('stays out of the way while there is no finished visit to report', async () => {
    await render(<ReportPrompt onOpen={jest.fn()} />);

    expect(screen.queryByText(/Add a report/)).not.toBeOnTheScreen();
  });

  it('asks about a visit that ended while the picker was elsewhere, naming the zone', async () => {
    await render(<ReportPrompt onOpen={jest.fn()} />);

    await act(async () => publishVisitSession({ lastFinalized: FINALIZED }));

    expect(screen.getByText('How was Ylistönmäki 1?')).toBeOnTheScreen();
  });

  it('opens the report when the picker accepts', async () => {
    const onOpen = jest.fn();
    await render(<ReportPrompt onOpen={onOpen} />);
    await act(async () => publishVisitSession({ lastFinalized: FINALIZED }));

    await fireEvent.press(screen.getByRole('button', { name: 'Add a report' }));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('lets the picker decline, and does not ask about the same visit again', async () => {
    await render(<ReportPrompt onOpen={jest.fn()} />);
    await act(async () => publishVisitSession({ lastFinalized: FINALIZED }));

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

    expect(screen.queryByText('How was Ylistönmäki 1?')).not.toBeOnTheScreen();
    // The tracker republishes its reading when its visits change; the declined visit stays gone.
    await act(async () => publishVisitSession({ lastFinalized: FINALIZED }));
    expect(screen.queryByText('How was Ylistönmäki 1?')).not.toBeOnTheScreen();
  });

  it('does not ask while a visit is still going on', async () => {
    await render(<ReportPrompt onOpen={jest.fn()} />);

    await act(async () =>
      publishVisitSession({
        active: { ...FINALIZED, endedAt: null, visitId: 'b' },
        lastFinalized: FINALIZED,
      }),
    );

    expect(screen.queryByText('How was Ylistönmäki 1?')).not.toBeOnTheScreen();
  });

  it('stays quiet on the screens that already handle the report', async () => {
    await render(<ReportPrompt onOpen={jest.fn()} suppressed />);

    await act(async () => publishVisitSession({ lastFinalized: FINALIZED }));

    expect(screen.queryByText('How was Ylistönmäki 1?')).not.toBeOnTheScreen();
  });
});
