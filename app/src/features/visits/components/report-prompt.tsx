import { View } from 'react-native';

import { AppButton, AppText } from '@/components/atoms';
import { TextAction } from '@/components/molecules';
import { radii, spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { interpolate, useTranslation } from '@/services/i18n';

import { clearLastFinalized, useVisitSession } from '../hooks/use-visit-session';

export type ReportPromptProps = {
  /** Opens the quick report for the visit that ended. */
  onOpen: () => void;
  /** True on the screens that already open or draw the report, where a second ask would repeat it. */
  suppressed?: boolean;
};

/**
 * Asks how the picking went after a visit that ended while the picker was on another screen.
 *
 * The quick report opens by itself only from the active visit screen. A visit the tracker
 * finalizes anywhere else (the grace window passed, or the app came back to the foreground after
 * it did) was sent to the server but never asked about, so the picker's amount and rating were
 * lost. This is the way back to that report. Declining clears the reading, and the session store
 * keeps the same visit from coming back.
 */
export function ReportPrompt({ onOpen, suppressed = false }: ReportPromptProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const { active, lastFinalized } = useVisitSession();

  if (suppressed || active !== null || lastFinalized === null) {
    return null;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderRadius: radii.lg,
        borderWidth: 1,
        gap: spacing.gap,
        marginHorizontal: spacing.section,
        marginBottom: spacing.gap,
        padding: spacing.section,
      }}
      testID="report-prompt"
    >
      <AppText style={{ fontWeight: '600' }} variant="bodySmall">
        {interpolate(t('visits.reportPrompt.title'), { zone: lastFinalized.zoneName })}
      </AppText>
      <AppText tone="muted" variant="bodySmall">
        {t('visits.reportPrompt.body')}
      </AppText>
      <AppButton
        label={t('visits.reportPrompt.open')}
        onPress={onOpen}
        testID="report-prompt-open"
      />
      <TextAction
        align="center"
        label={t('visits.reportPrompt.dismiss')}
        onPress={clearLastFinalized}
        testID="report-prompt-dismiss"
      />
    </View>
  );
}
