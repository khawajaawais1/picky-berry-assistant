/**
 * Public API of the `app-release` feature: the launch gate.
 *
 * The gate reads `GET /app/config` once per launch and fails open, so the app stays usable
 * without a signal. Routes import only from here; the upgrade screen is the gate's own
 * implementation detail.
 */
export { AppReleaseGate, type AppReleaseGateProps } from './components/app-release-gate';
