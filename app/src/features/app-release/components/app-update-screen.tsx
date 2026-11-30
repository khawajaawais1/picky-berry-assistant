import { Linking, View } from 'react-native';

import { AppButton, AppText } from '@/components/atoms';
import { Screen } from '@/components/templates';
import { useTranslation } from '@/services/i18n';

export type AppUpdateScreenProps = {
  /** The store page the API named, or null when the deployment configured none. */
  updateUrl: string | null;
  /** Opens a URL; a test can record the press without leaving the app. */
  openUrl?: (url: string) => void | Promise<unknown>;
};

/**
 * The screen a build below the API's minimum supported version shows instead of the app.
 *
 * The design has no frame for an update, so this is app-drawn like the error screen. It says
 * what is not lost — the saved spots and reports stay on the phone — because a picker may meet
 * it offline in a forest, and then only the app store can help them. When no store page is
 * configured the screen still says how to update rather than offering a button that goes
 * nowhere (the same rule `AppButton` follows with no handler).
 */
export function AppUpdateScreen({
  updateUrl,
  openUrl = (url) => Linking.openURL(url),
}: AppUpdateScreenProps) {
  const { t } = useTranslation();

  return (
    <Screen eyebrow={t('appUpdate.eyebrow')} title={t('appUpdate.title')}>
      <View className="w-full gap-md">
        <AppText tone="muted" variant="bodySmall">
          {t('appUpdate.body')}
        </AppText>

        {updateUrl ? (
          <AppButton label={t('appUpdate.action')} onPress={() => void openUrl(updateUrl)} />
        ) : (
          <AppText variant="bodySmall">{t('appUpdate.manual')}</AppText>
        )}
      </View>
    </Screen>
  );
}
