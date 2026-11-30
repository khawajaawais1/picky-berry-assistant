import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from 'react-native';

import type { ApiClient } from '@/services/api';
import { useTranslation } from '@/services/i18n';

import { isVersionBelow } from '../domain/version';
import { fetchAppReleaseConfig, type AppReleaseConfig } from '../services/app-release-api';
import { AppUpdateScreen } from './app-update-screen';

export type AppReleaseGateProps = {
  /** The unauthenticated transport the check reads through. */
  client: ApiClient;
  /** This build's version (`Constants.expoConfig.version`), or null when it cannot be read. */
  currentVersion: string | null;
  children: ReactNode;
};

/**
 * The app's front door: asks the API which builds it still serves, and covers this one with
 * an upgrade screen when the answer is “a newer build”.
 *
 * **Nothing is blocked while the answer is pending.** The app renders immediately and the
 * check runs beside it; a picker who opens the app offline stays in the app. The same rule
 * applies to every failure: no signal, a refused request, a body the app cannot read, or a
 * build whose own version is unknown all leave the app usable. Only a valid answer that names
 * a newer minimum covers it (the reasoning is in `version.ts` and `app-release-api.ts`). A
 * minimum with no update URL is one of those failures: it cannot send a picker anywhere, so it
 * never covers the app.
 *
 * The upgrade screen is a `Modal`, not a replacement for the tree: the router's root navigator
 * must stay mounted, and a screen rendered in its place would unmount the navigation state it
 * is protecting. The modal also blocks the app underneath on both platforms.
 */
export function AppReleaseGate({ client, currentVersion, children }: AppReleaseGateProps) {
  const { t } = useTranslation();
  const [required, setRequired] = useState<AppReleaseConfig | null>(null);

  useEffect(() => {
    if (currentVersion === null) return;

    let active = true;
    void fetchAppReleaseConfig(client).then((config) => {
      if (!active || config === null) return;
      if (!isVersionBelow(currentVersion, config.minSupportedVersion)) return;

      // A floor without an update page has no way out: blocking would strand testers on a
      // screen whose only instruction cannot install anything. An unactionable floor is
      // therefore treated like every other incomplete answer: availability wins and the app
      // stays usable.
      if (config.updateUrl === null) return;

      setRequired(config);
    });

    return () => {
      active = false;
    };
  }, [client, currentVersion]);

  return (
    <>
      {children}
      {required ? (
        <Modal
          animationType="fade"
          // The browser names the dialog from this; its visible heading is the same sentence.
          aria-label={t('appUpdate.title')}
          // Android's back button must not dismiss the only way out of an unsupported build.
          onRequestClose={() => undefined}
          visible
        >
          <AppUpdateScreen updateUrl={required.updateUrl} onContinue={() => setRequired(null)} />
        </Modal>
      ) : null}
    </>
  );
}
