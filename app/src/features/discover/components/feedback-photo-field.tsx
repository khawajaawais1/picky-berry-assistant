import { Feather } from '@/components/atoms/app-icon';
import { useState } from 'react';
import { View } from 'react-native';

import { AppButton, AppText } from '@/components/atoms';
import { StatusMessage, TextAction } from '@/components/molecules';
import { spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  useAnalyzePhoto,
  type PhotoAnalysisFailure,
  type QueuedPhotoInput,
} from '@/hooks/use-analyze-photo';
import { interpolate, useTranslation, type Translation } from '@/services/i18n';
import type { MediaApi } from '@/services/media/media-api';
import type { PhotoCapture } from '@/services/media/photo-capture';
import { preparePhoto, type PhotoResizer } from '@/services/media/prepare-photo';

/**
 * The server's own cap (`MAX_PHOTOS_PER_SUBMISSION`, 5). The app stops at it before the API
 * has to refuse the sixth upload.
 */
export const MAX_FEEDBACK_PHOTOS = 5;

type TranslationKey = Parameters<Translation['t']>[0];

/** A pick that asked for the camera, or one that asked for the library. */
type PhotoSourceKind = 'camera' | 'library';

/** A sentence about the pick or the resize, before anything was analysed. */
type PhotoNotice = 'permission' | 'cameraUnavailable' | 'tooLarge' | 'unreadable';

const NOTICE_KEY: Record<PhotoNotice, TranslationKey> = {
  permission: 'report.photo.notice.permission',
  cameraUnavailable: 'report.photo.notice.cameraUnavailable',
  tooLarge: 'report.photo.notice.tooLarge',
  unreadable: 'report.photo.notice.unreadable',
};

const FAILURE_KEY: Record<PhotoAnalysisFailure, TranslationKey> = {
  'too-large': 'report.photo.failure.tooLarge',
  unavailable: 'report.photo.failure.analysisUnavailable',
  offline: 'report.photo.failure.offline',
  'signed-out': 'report.photo.failure.signedOut',
  refused: 'report.photo.failure.refused',
};

export type FeedbackPhotoFieldProps = {
  /** The report's submission id: the photo is analysed under it and the report sends it. */
  submissionId: string;
  capture: PhotoCapture;
  resize: PhotoResizer;
  mediaApi: Pick<MediaApi, 'analyze'>;
  /** Keeps a photo taken offline so it is analysed when the connection returns. */
  queuePhoto?: (queued: QueuedPhotoInput) => Promise<void>;
  /** Takes a queued photo back out when the picker removes it. */
  unqueuePhoto?: (photoId: string) => Promise<void>;
};

/**
 * Frame 10's **“Add a berry photo”** row (node `5:23259`), made real: the picker takes a photo
 * or chooses one, the app resizes it to the API's JPEG rule, and the analysis' counts come back
 * as a **hint only** — the rating stays the picker's own answer.
 *
 * The row is drawn only when the route supplies the picker, the resize and the media API. That
 * keeps the screen honest on a platform that cannot do it at all, and is the same pattern the
 * analytics cards use (`SeasonInsightsScreenProps.analyticsApi`).
 *
 * **A photo never blocks the report.** A refused permission, a photo too large, an offline
 * phone or a stopped ML service is a sentence beside the photo; “Save report offline” still
 * saves the report, because the evidence is optional and the report is not.
 *
 * The photo list keeps each upload's own idempotency key, so “Check photo 2 again” asks the
 * server for the analysis it already stored rather than running the model on the same bytes
 * twice (`useAnalyzePhoto`).
 */
export function FeedbackPhotoField({
  submissionId,
  capture,
  resize,
  mediaApi,
  queuePhoto,
  unqueuePhoto,
}: FeedbackPhotoFieldProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const { photos, add, retry, remove } = useAnalyzePhoto({
    submissionId,
    mediaApi,
    queuePhoto,
    unqueuePhoto,
  });

  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState<PhotoNotice | null>(null);

  async function pick(kind: PhotoSourceKind) {
    setPicking(true);
    setNotice(null);

    try {
      const picked = kind === 'camera' ? await capture.takePhoto() : await capture.choosePhoto();

      if (!picked.ok) {
        // A cancelled pick is the picker changing their mind: nothing to say.
        if (picked.reason !== 'cancelled') {
          setNotice(picked.reason === 'permission' ? 'permission' : 'cameraUnavailable');
        }
        return;
      }

      const prepared = await preparePhoto(picked.photo, resize);

      if (!prepared.ok) {
        setNotice(prepared.reason === 'too-large' ? 'tooLarge' : 'unreadable');
        return;
      }

      add(prepared.photo);
    } finally {
      setPicking(false);
    }
  }

  return (
    <View className="w-full gap-sm" style={{ borderColor: colors.border }} testID="report-photo">
      <View className="w-full gap-xs">
        <AppText variant="cardTitle">{t('report.photo.title')}</AppText>
        <AppText tone="muted" variant="metadata">
          {t('report.photo.hint')}
        </AppText>
      </View>

      {photos.length < MAX_FEEDBACK_PHOTOS ? (
        // Half the row each, with the design's own inset trimmed so “Choose photo” holds one
        // line at the design's text size; at 200 % both labels wrap and the button grows.
        <View className="w-full flex-row gap-gap">
          <AppButton
            busy={picking}
            icon={<Feather color={colors.accent} name="camera" size={18} />}
            label={t('report.photo.take')}
            onPress={() => void pick('camera')}
            style={{ flex: 1, paddingHorizontal: spacing.sm }}
            testID="report-photo-take"
            variant="secondary"
          />
          <AppButton
            busy={picking}
            icon={<Feather color={colors.accent} name="image" size={18} />}
            label={t('report.photo.choose')}
            onPress={() => void pick('library')}
            style={{ flex: 1, paddingHorizontal: spacing.sm }}
            testID="report-photo-choose"
            variant="secondary"
          />
        </View>
      ) : (
        <AppText testID="report-photo-limit" tone="muted" variant="metadata">
          {interpolate(t('report.photo.limit'), { count: String(MAX_FEEDBACK_PHOTOS) })}
        </AppText>
      )}

      {notice ? (
        <StatusMessage testID="report-photo-notice" tone="danger" variant="bodySmall">
          {t(NOTICE_KEY[notice])}
        </StatusMessage>
      ) : null}

      {photos.map((photo, index) => (
        <View
          className="w-full gap-xs rounded-lg px-section py-section"
          key={photo.photoId}
          style={{ borderColor: colors.border, borderWidth: 1 }}
          testID={`report-photo-${index}`}
        >
          <AppText variant="cardTitle">
            {interpolate(t('report.photo.row'), { number: String(index + 1) })}
          </AppText>

          {photo.status === 'analyzing' ? (
            <AppText tone="muted" variant="metadata">
              {t('report.photo.analyzing')}
            </AppText>
          ) : null}

          {photo.status === 'queued' ? (
            <AppText testID={`report-photo-queued-${index}`} tone="muted" variant="metadata">
              {t('report.photo.queued')}
            </AppText>
          ) : null}

          {photo.status === 'done' ? (
            <AppText testID={`report-photo-counts-${index}`} variant="bodySmall">
              {interpolate(
                t(
                  photo.analysis?.total === 1
                    ? 'report.photo.counts.one'
                    : 'report.photo.counts.many',
                ),
                { count: String(photo.analysis?.total ?? 0) },
              )}
            </AppText>
          ) : null}

          {photo.status === 'failed' ? (
            <StatusMessage tone="danger" variant="bodySmall">
              {t(FAILURE_KEY[photo.failure ?? 'refused'])}
            </StatusMessage>
          ) : null}

          <View className="w-full flex-row items-center gap-gap">
            {photo.status === 'failed' ? (
              <TextAction
                label={interpolate(t('report.photo.retry'), { number: String(index + 1) })}
                onPress={() => retry(photo.photoId)}
              />
            ) : null}
            <TextAction
              label={interpolate(t('report.photo.remove'), { number: String(index + 1) })}
              onPress={() => remove(photo.photoId)}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
