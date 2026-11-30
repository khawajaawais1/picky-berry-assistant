/**
 * Public API of the `visits` feature.
 *
 * Everything else in this folder is an implementation detail. The domain is pure
 * and deterministic: a caller feeds it presence samples (from a location source)
 * and consumes visits and events. Device, storage and network stay behind adapters, so the
 * lifecycle and geofence-set rules remain verifiable without a device or a backend.
 *
 * What changed on 2026-10-12: the position an app can read is now real
 * (`src/services/location`, behind a port and the picker's consent, ADR-045),
 * `presenceSamplesFor` is the rule that joins it to this domain — a containment
 * answer in, the tracker's samples out, with what was left closed before what was
 * entered is opened — and `useVisitPresence` is the whole chain in one hook: fixes
 * in, visits and events out. ADR-066 now mounts that hook over the zone service's
 * rings and sends finalized visits through the durable outbox. The foreground
 * geofence set is selected locally (20 nearest, refreshed after 2 km), so a live
 * coordinate never leaves the device.
 */
export {
  DEFAULT_VISIT_POLICY,
  parseVisitPolicy,
  type VisitPolicy,
  type VisitPolicyParseResult,
} from './domain/visit-policy';

export {
  findContainingZone,
  isPointInPolygon,
  type Point,
  type ZonePolygon,
  type ZoneResolution,
  type ZoneRing,
} from './domain/zone-containment';

export {
  useVisitPresence,
  type UseVisitPresenceOptions,
  type VisitPresenceState,
} from './hooks/use-visit-presence';

export { presenceSamplesFor } from './domain/position-presence';

export {
  applyPresence,
  createVisitTrackerState,
  defaultLocalDayOf,
  finalizeExpired,
  type CandidateEntry,
  type PresenceSegment,
  type Visit,
  type VisitEvent,
  type VisitTrackerDeps,
  type VisitTrackerResult,
  type VisitTrackerState,
  type ZonePresenceSample,
} from './domain/visit-lifecycle';

// The team API's visits (ADR-065, the API integration plan's phase 4).
export {
  parseVisitPage,
  parseVisitRecord,
  visitSubmission,
  VISIT_REJECT_REASONS,
  type VisitPage,
  type VisitRecord,
  type VisitRejectReason,
  type VisitSubmission,
} from './domain/visit-submission';
export {
  createVisitsApi,
  VISIT_PAGE_SIZE,
  VisitsReadError,
  type SubmitOutcome,
  type VisitsApi,
} from './services/visits-api';
export { appVisitsApi } from './services/app-visits-api';
export { useVisitSync, type UseVisitSyncOptions } from './hooks/use-visit-sync';
export {
  clearLastFinalized,
  endTrackedVisit,
  useVisitSession,
  type VisitSessionCandidate,
  type VisitSessionSnapshot,
  type VisitSessionVisit,
} from './hooks/use-visit-session';
export { VisitTracker, type VisitTrackerProps } from './components/visit-tracker';
export { AppVisitTracking } from './components/app-visit-tracking';
export { ReportSync } from './components/report-sync';
export { ReportPrompt, type ReportPromptProps } from './components/report-prompt';
