import { useState } from 'react';
import { Linking, View } from 'react-native';

import { AppButton, AppText } from '@/components/atoms';
import { StatusMessage } from '@/components/molecules';
import { Screen } from '@/components/templates';
import { useTranslation } from '@/services/i18n';

export type AppUpdateScreenProps = {
  /** The store page the API named, or null when the deployment configured none. */
  updateUrl: string | null;
  /** Opens a URL; a test can record the press without leaving the app. */
  openUrl?: (url: string) => Promise<unknown>;
  /**
   * Lets the tester use this build after the update page could not be opened. The gate passes
   * this to clear its block; without it the screen can only offer another attempt.
   */
  onContinue?: () => void;
};

/**
 * The screen a build below the API's minimum supported version shows instead of the app.
 *
 * The design has no frame for an update, so this is app-drawn like the error screen. It says
 * what is not lost — the saved spots and reports stay on the phone — because a picker may meet
 * it offline in a forest, and then only the app store can help them. The gate only mounts this
 * screen when the API named an update page; the no-URL fallback is kept for a defensive render,
 * where a button that goes nowhere would be worse than an instruction. If the page itself
 * refuses to open, the screen offers another attempt and, through the gate, a way to continue
 * with this build instead of trapping the tester on an unactionable screen.
 */
export function AppUpdateScreen({
  updateUrl,
  openUrl = (url) => Linking.openURL(url),
  onContinue,
}: AppUpdateScreenProps) {
  const { t } = useTranslation();
  const [storeOpenFailed, setStoreOpenFailed] = useState(false);

  const openStorePage = () => {
    if (!updateUrl) return;
    // A store page the OS refuses to open must not become an unhandled rejection or a dead
    // button. Clear the failure before a retry so a successful second attempt restores the
    // action; a second failure returns to the retry/continue panel.
    setStoreOpenFailed(false);
    void openUrl(updateUrl).catch(() => setStoreOpenFailed(true));
  };

  return (
    <Screen eyebrow={t('appUpdate.eyebrow')} title={t('appUpdate.title')}>
      <View className="w-full gap-md">
        <AppText tone="muted" variant="bodySmall">
          {t('appUpdate.body')}
        </AppText>

        {updateUrl && !storeOpenFailed ? (
          <AppButton label={t('appUpdate.action')} onPress={openStorePage} />
        ) : storeOpenFailed ? (
          <View className="w-full gap-sm">
            <StatusMessage testID="app-update-open-failed" variant="bodySmall">
              {t('appUpdate.openFailed')}
            </StatusMessage>
            <AppButton label={t('appUpdate.retry')} onPress={openStorePage} />
            {onContinue ? (
              <AppButton label={t('appUpdate.continue')} onPress={onContinue} variant="secondary" />
            ) : null}
          </View>
        ) : (
          <AppText variant="bodySmall">{t('appUpdate.manual')}</AppText>
        )}
      </View>
    </Screen>
  );
}
