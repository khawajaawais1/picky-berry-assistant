/**
 * One visit report as the picker's screen captures it, and the rule every store applies before it
 * keeps one. Its own module so the report queue and its SQLite outbox can both depend on it
 * without depending on each other. Plain module, deliberately: no React and no storage here.
 */

/** How the picker rated what they found, from frame 10's five options (1 “None” … 5 “Lots”). */
export const YIELD_RATINGS = [1, 2, 3, 4, 5] as const;

export type YieldRating = (typeof YIELD_RATINGS)[number];

/**
 * The scale's own top, for the screens that print a rating as “4 / 5” (frame 13's queued report).
 * Derived from the design's list rather than written out again: when a sixth option arrives, the
 * printed maximum follows it.
 */
export const YIELD_RATING_MAX: YieldRating = YIELD_RATINGS[YIELD_RATINGS.length - 1] as YieldRating;

/** One visit report, as the picker's own screen captures it and the queue keeps it. */
export type VisitReport = {
  /** The zone the visit was in, by the API's id for it. */
  zoneId: string;
  /** What the picker said they found, 1–5. */
  yieldRating: YieldRating;
  /** The species the report is about, as an identifier the catalogue names. */
  speciesId: string;
  /** What the picker said they harvested, exactly as typed, or `''` when they left it empty. */
  amountText: string;
  /** How long the visit lasted, in whole minutes — what the history rows print beside it. */
  minutes: number;
  /** When the visit ended — the moment the report was saved, ISO-8601. */
  recordedAt: string;
  /**
   * The app's own id for the report, generated when it is queued: the API stores a report once
   * per id, so a send retried after a lost answer cannot record it twice.
   */
  clientId?: string;
  /** The tracked visit the report belongs to, when there was one. */
  visitId?: string;
  /** The zone's name as the tracker knew it, for the history row. */
  zoneName?: string;
};

/**
 * A report is validated where it enters storage, not where it is typed: this is the boundary,
 * and a stored entry the app could not have produced would be one it cannot later explain.
 */
export function validateReport(report: VisitReport): void {
  if (typeof report.zoneId !== 'string' || report.zoneId === '') {
    throw new RangeError('a report needs the zone its visit was in');
  }

  if (typeof report.speciesId !== 'string' || report.speciesId === '') {
    throw new RangeError('a report needs the species it is about');
  }

  if (
    typeof report.yieldRating !== 'number' ||
    !YIELD_RATINGS.includes(report.yieldRating) ||
    !Number.isInteger(report.yieldRating)
  ) {
    throw new RangeError(
      `a yield rating is one of the design's five options (${YIELD_RATINGS.join(', ')}), got ${report.yieldRating}`,
    );
  }

  if (typeof report.amountText !== 'string') {
    throw new RangeError('an amount is the picker’s own text, empty when they skipped it');
  }

  if (!Number.isInteger(report.minutes) || report.minutes < 0) {
    throw new RangeError(`a visit lasts a whole number of minutes, got ${report.minutes}`);
  }

  if (
    typeof report.recordedAt !== 'string' ||
    report.recordedAt === '' ||
    Number.isNaN(Date.parse(report.recordedAt))
  ) {
    throw new RangeError('a report needs the ISO-8601 time it was recorded');
  }
}
