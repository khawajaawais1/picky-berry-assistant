/**
 * Public API of the `app-release` feature: the launch check and the upgrade screen.
 *
 * The check reads `GET /app/config` once per launch and fails open, so the app stays usable
 * without a signal. Routes import only from here; everything else is an implementation detail.
 */
export { AppReleaseGate, type AppReleaseGateProps } from './components/app-release-gate';
export { AppUpdateScreen, type AppUpdateScreenProps } from './components/app-update-screen';
export { fetchAppReleaseConfig, type AppReleaseConfig } from './services/app-release-api';
