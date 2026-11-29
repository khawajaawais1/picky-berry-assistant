import { render, screen } from '@testing-library/react-native';

import { AnalyticsMetric, AnalyticsMetricRow } from '../analytics-metric';

describe('AnalyticsMetric', () => {
  it('keeps its own width when its figure cannot shrink into half a row', async () => {
    await render(<AnalyticsMetric label="Time in zones" value="10 h 20 min" />);

    // At 200 % text the figure is wider than half the card: it must push the row to wrap
    // instead of breaking “20 min” across lines.
    expect(screen.getByTestId('analytics-metric')).toHaveStyle({ flexGrow: 1, flexShrink: 0 });
  });

  it('still prints the value over its own label', async () => {
    await render(<AnalyticsMetric label="Visits" testID="value" value="18" />);

    expect(screen.getByTestId('value')).toHaveTextContent('18');
    expect(screen.getByText('Visits')).toBeOnTheScreen();
  });
});

describe('AnalyticsMetricRow', () => {
  it('wraps its metrics rather than squeezing them', async () => {
    await render(
      <AnalyticsMetricRow testID="row">
        <AnalyticsMetric label="Visits" value="18" />
        <AnalyticsMetric label="Time in zones" value="10 h 20 min" />
      </AnalyticsMetricRow>,
    );

    expect(screen.getByTestId('row')).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
  });
});
