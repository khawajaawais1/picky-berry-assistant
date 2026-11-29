import { render, screen } from '@testing-library/react-native';

import { DailyChart } from '../daily-chart';

const DAYS = [
  { date: '2026-11-01', visits: 2 },
  { date: '2026-11-02', visits: 1 },
  { date: '2026-11-03', visits: 4 },
];

describe('DailyChart', () => {
  it('draws a bar for every day and names the window’s ends', async () => {
    await render(<DailyChart days={DAYS} />);

    expect(screen.getByText('Daily visits')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^daily-bar-/)).toHaveLength(3);
    expect(screen.getByText('1 Nov')).toBeOnTheScreen();
    expect(screen.getByText('3 Nov')).toBeOnTheScreen();
  });

  it('scales the busiest day to the full height', async () => {
    await render(<DailyChart days={DAYS} />);

    expect(screen.getByTestId('daily-bar-2')).toHaveStyle({ height: 44 });
    expect(screen.getByTestId('daily-bar-1')).toHaveStyle({ height: 11 });
  });

  it('names every day for assistive technology, in the singular for one', async () => {
    await render(<DailyChart days={DAYS} />);

    expect(screen.getByLabelText('1 Nov: 2 visits')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 Nov: 1 visit')).toBeOnTheScreen();
    expect(screen.getByLabelText('3 Nov: 4 visits')).toBeOnTheScreen();
  });

  it('marks a hidden day as hidden, never as a zero bar', async () => {
    await render(
      <DailyChart
        days={[
          { date: '2026-11-01', visits: null },
          { date: '2026-11-02', visits: 3 },
        ]}
      />,
    );

    const hidden = screen.getByTestId('daily-bar-0');
    // A masked block, not an outline: a full-height outline would read as the tallest bar.
    expect(hidden).toHaveStyle({ height: 44, backgroundColor: '#EAECFA' });
    expect(screen.getByLabelText('1 Nov: hidden')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 Nov: 3 visits')).toBeOnTheScreen();
  });

  it('keeps a quiet day visible as a floor-height bar that says zero', async () => {
    await render(
      <DailyChart
        days={[
          { date: '2026-11-01', visits: 0 },
          { date: '2026-11-02', visits: 5 },
        ]}
      />,
    );

    expect(screen.getByTestId('daily-bar-0')).toHaveStyle({ height: 2 });
    expect(screen.getByLabelText('1 Nov: 0 visits')).toBeOnTheScreen();
  });

  it('draws nothing for a window with no days', async () => {
    await render(<DailyChart days={[]} />);

    expect(screen.queryByTestId('daily-chart')).toBeNull();
  });
});
