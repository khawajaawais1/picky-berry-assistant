import { Feather } from '@/components/atoms/app-icon';
import { useNetworkState } from 'expo-network';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/atoms';
import { Callout, Card, StatusMessage, TextAction } from '@/components/molecules';
import { Screen } from '@/components/templates';
import { spacing } from '@/constants/theme';
import { applyZoneSnapshot, type ZoneSnapshot, type ZoneSnapshotSource } from '@/features/discover';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useReportQueue } from '@/hooks/use-report-queue';
import {
  useOfflineBasemap,
  type OfflineBasemap,
  type OfflineBasemapState,
} from '@/services/basemap';
import { interpolate, useTranslation, type TranslationKey } from '@/services/i18n';
import { YIELD_RATING_MAX } from '@/services/report-queue';
import {
  readWaitingCounts,
  type SyncCoordinator,
  type SyncPass,
  type WaitingCounts,
} from '@/services/sync';

import { connectionState } from '../domain/connection';
import { queuedReportRows, waitingLabelKey, type QueuedReportRow } from '../domain/queued-reports';
import { formatStorageSize, formatSyncTime, syncSummary } from '../domain/sync-status';
import type { StorageUse } from '../services/storage-use';

export type OfflineSyncScreenProps = {
  onBack?: () => void;
  /**
   * The app's sync (feature 6.9). With it, the screen offers to send everything waiting now and
   * follows every pass, including the ones the app runs on its own. Without it, nothing is offered.
   */
  sync?: Pick<SyncCoordinator, 'sync' | 'lastPass' | 'subscribe'>;
  /** Measures the room the offline data takes. Without it, no storage card is drawn. */
  measureStorage?: () => Promise<StorageUse>;
  /**
   * The offline map (ADR-075). With it, the screen offers to download the pilot area's map onto
   * the phone, shows its progress and size, and offers to delete it. Without it — the web export,
   * which has no MapLibre — no card is drawn.
   */
  offlineMap?: OfflineBasemap;
  /**
   * The zone service's offline snapshot (ADR-065, the plan's phase 6). With it, the screen offers
   * to download the pilot area with every berry's score into the zone cache. Without it, no
   * download is offered.
   */
  snapshotSource?: ZoneSnapshotSource;
};

/**
 * The app's words for the species a stored report can name.
 *
 * Screen 10's chips own the same vocabulary (`features/discover/components/report-copy.ts`), and
 * this screen cannot import it: a feature's internals are its own (AGENTS.md §3). The two entries
 * are the whole of it, and a species the app has no word for is printed as the identifier it is
 * rather than as another berry's name.
 */
const SPECIES_LABEL_KEY: Record<string, TranslationKey> = {
  bilberry: 'report.species.bilberry',
  lingonberry: 'report.species.lingonberry',
  cloudberry: 'report.species.cloudberry',
  crowberry: 'report.species.crowberry',
};

/** The store a screen without the app's sync reads: no pass ever happens. */
const noSubscription = () => () => {};
const noPass = (): SyncPass | null => null;

/**
 * Screen 13 · Account and offline · Downloads (Figma node `5:23530`).
 *
 * The design's sync centre — “Ready beyond the signal” — and the part of it the app can be true
 * about: **what is still waiting on this phone**. Each row is a report screen 10 saved, with its
 * own visit, its own rating and the harvest the picker typed; the heading is the frame's own
 * sentence with the count as its value.
 *
 * This is what makes the queue a record rather than a promise, and it is the answer AGENTS.md §11
 * asks of every stored field — how the user gets a copy of what the app keeps about them
 * (ADR-014).
 *
 * Beside the reports it counts the **visits and photos** still waiting, and sends all of them
 * through the app's sync (feature 6.9): “Send now” runs a pass, and the passes the app runs on its
 * own (launch, the connection returning, the foreground) refresh the screen too. Its **last-sync
 * line** comes from the last pass, kept in memory only (`domain/sync-status.ts` decides what it may
 * say), and its **storage card** measures the room the offline data takes.
 *
 * The frame's **downloaded region, with the tiles and forecast saved with it**, is not drawn: there
 * is no tile cache and no forecast download yet (ADR-031, known issue 30).
 *
 * The frame's **status message** (“You're offline”) is drawn exactly when the device's own network
 * report says so (`domain/connection.ts` decides that), and never when the platform has not
 * answered.
 *
 * Its **core navigation** is the app shell, like every other account-and-offline screen's.
 */
export function OfflineSyncScreen({
  measureStorage,
  offlineMap,
  onBack,
  snapshotSource,
  sync,
}: OfflineSyncScreenProps) {
  const { colors } = useAppTheme();
  const { locale, t } = useTranslation();
  const [queueVersion, setQueueVersion] = useState(0);
  const { error, loading, reports } = useReportQueue(queueVersion);
  const [waiting, setWaiting] = useState<WaitingCounts | null>(null);
  const [countsFailed, setCountsFailed] = useState(false);
  // The web export renders the screen ahead of time, where no pass has run: hence the third getter.
  const lastPass = useSyncExternalStore(
    sync?.subscribe ?? noSubscription,
    sync?.lastPass ?? noPass,
    noPass,
  );
  const [sending, setSending] = useState<'idle' | 'sending' | 'sent'>('idle');
  const network = useNetworkState();
  const offlineMapState = useOfflineBasemap(offlineMap);

  const readCounts = useCallback(() => {
    readWaitingCounts().then(
      (counts) => {
        setWaiting(counts);
        setCountsFailed(false);
      },
      () => setCountsFailed(true),
    );
  }, []);

  useEffect(readCounts, [readCounts]);

  // Every pass, the app's own included (launch, the connection returning, the foreground), changes
  // what is waiting: the screen reads the queues again rather than trusting what it drew.
  useEffect(() => {
    if (!sync) return;
    return sync.subscribe(() => {
      setQueueVersion((version) => version + 1);
      readCounts();
    });
  }, [readCounts, sync]);

  const rows = queuedReportRows(reports, locale);
  const connection = connectionState(network);
  const summary = waiting === null ? null : syncSummary(waiting, lastPass);
  const readFailed = error || countsFailed;
  const canSend =
    sync !== undefined && (summary?.kind === 'waiting' || summary?.kind === 'storage-failed');

  const sendNow = () => {
    if (!sync || sending === 'sending') return;
    setSending('sending');
    // A pass never rejects: what it could not send stays queued, and the summary says so.
    void sync.sync().then(() => setSending('sent'));
  };

  return (
    <Screen
      edges={['top']}
      eyebrow={t('offline.eyebrow')}
      onBack={onBack}
      title={t('offline.title')}
    >
      <View className="w-full gap-section">
        {/*
          The frame's own status message (node 5:23544), and the only part of it the app may
          state: it is drawn when the device reports that there is no reachable connection, and
          left out while the platform has not answered or has said the connection is up.
        */}
        {connection === 'offline' ? (
          <Callout
            icon={<Feather color={colors.warning} name="cloud-off" size={20} />}
            testID="offline-status"
            title={t('offline.status.title')}
            tone="warning"
          >
            {t('offline.status.body')}
          </Callout>
        ) : null}

        <View
          className="w-full gap-cardGap rounded-lg px-section py-section"
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }}
          testID="offline-queued"
        >
          {!loading &&
          !readFailed &&
          (summary?.kind === 'nothing-waiting' || summary?.kind === 'all-sent') ? (
            <AppText tone="muted" variant="bodySmall">
              {t('offline.empty')}
            </AppText>
          ) : null}

          {rows.length > 0 ? (
            <>
              <View className="w-full flex-row items-center gap-gap">
                <Feather color={colors.warning} name="cloud-off" size={22} />
                <AppText className="flex-1" variant="rowTitle">
                  {interpolate(t(waitingLabelKey(rows.length)), { count: String(rows.length) })}
                </AppText>
              </View>

              {rows.map((row, index) => (
                <QueuedReport
                  index={index}
                  key={`${row.zoneName}-${row.date}-${index}`}
                  row={row}
                />
              ))}
            </>
          ) : null}

          {waiting !== null && waiting.visits > 0 ? (
            <AppText testID="offline-waiting-visits" variant="bodySmall">
              {interpolate(
                t(
                  waiting.visits === 1 ? 'offline.waiting.visitsOne' : 'offline.waiting.visitsMany',
                ),
                { count: String(waiting.visits) },
              )}
            </AppText>
          ) : null}
          {waiting !== null && waiting.photos > 0 ? (
            <AppText testID="offline-waiting-photos" variant="bodySmall">
              {interpolate(
                t(
                  waiting.photos === 1 ? 'offline.waiting.photosOne' : 'offline.waiting.photosMany',
                ),
                { count: String(waiting.photos) },
              )}
            </AppText>
          ) : null}

          {summary?.kind === 'waiting' ? (
            <AppText tone="muted" variant="metadata">
              {t('offline.note')}
            </AppText>
          ) : null}

          {summary?.kind === 'all-sent' ? (
            <AppText testID="offline-last-sync" tone="muted" variant="metadata">
              {interpolate(t('offline.sync.allSent'), { time: formatSyncTime(summary.at, locale) })}
            </AppText>
          ) : null}
          {summary?.kind === 'waiting' && summary.lastTriedAt !== null ? (
            <AppText testID="offline-last-sync" tone="muted" variant="metadata">
              {interpolate(t('offline.sync.lastTried'), {
                time: formatSyncTime(summary.lastTriedAt, locale),
              })}
            </AppText>
          ) : null}

          {canSend ? (
            <TextAction
              align="center"
              label={t(sending === 'sending' ? 'offline.sending' : 'offline.retry')}
              onPress={sending === 'sending' ? undefined : sendNow}
              testID="offline-send-now"
            />
          ) : null}
          {sending === 'sent' && summary?.kind === 'waiting' ? (
            <StatusMessage testID="offline-send-failed" tone="danger" variant="caption">
              {t('offline.sync.notAllSent')}
            </StatusMessage>
          ) : null}
          {summary?.kind === 'storage-failed' ? (
            <StatusMessage testID="offline-storage-failed" tone="danger" variant="caption">
              {t('offline.sync.storageFailed')}
            </StatusMessage>
          ) : null}

          {readFailed ? (
            <StatusMessage testID="offline-read-failed" tone="danger" variant="bodySmall">
              {t('common.readFailed')}
            </StatusMessage>
          ) : null}
        </View>

        {offlineMap ? <OfflineMapCard map={offlineMap} state={offlineMapState} /> : null}

        {measureStorage ? (
          <StorageCard
            lastPass={lastPass}
            mapBytes={offlineMapState.status === 'ready' ? offlineMapState.bytes : null}
            measure={measureStorage}
          />
        ) : null}

        {snapshotSource ? <SnapshotDownload source={snapshotSource} /> : null}
      </View>
    </Screen>
  );
}

/**
 * How much room the offline data takes on this phone: the photos waiting to be analysed and the
 * zone scores kept for the map. It is measured again after every pass, since a pass that analyses
 * a photo deletes its file. A measurement that fails says so rather than printing a zero.
 */
function StorageCard({
  lastPass,
  mapBytes,
  measure,
}: {
  lastPass: SyncPass | null;
  /** The kept offline map's size, or null when none is kept. */
  mapBytes: number | null;
  measure: () => Promise<StorageUse>;
}) {
  const { locale, t } = useTranslation();
  const [use, setUse] = useState<StorageUse | 'failed' | null>(null);

  useEffect(() => {
    let current = true;
    measure().then(
      (measured) => {
        if (current) setUse(measured);
      },
      () => {
        if (current) setUse('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [lastPass, measure]);

  return (
    <Card style={{ gap: spacing.cardGap, padding: spacing.section }} testID="offline-storage">
      <AppText style={{ fontWeight: '600' }} variant="cardTitle">
        {t('offline.storage.title')}
      </AppText>
      {use === 'failed' ? (
        <StatusMessage testID="offline-storage-outcome" tone="danger" variant="caption">
          {t('offline.storage.failed')}
        </StatusMessage>
      ) : null}
      {use !== null && use !== 'failed' ? (
        <>
          <AppText tone="muted" variant="bodySmall">
            {interpolate(t('offline.storage.photos'), {
              size: formatStorageSize(use.photosBytes, locale),
            })}
          </AppText>
          <AppText tone="muted" variant="bodySmall">
            {interpolate(t('offline.storage.zones'), {
              size: formatStorageSize(use.zoneScoresBytes, locale),
            })}
          </AppText>
        </>
      ) : null}
      {mapBytes !== null ? (
        <AppText tone="muted" variant="bodySmall">
          {interpolate(t('offline.storage.map'), { size: formatStorageSize(mapBytes, locale) })}
        </AppText>
      ) : null}
    </Card>
  );
}

/**
 * The offline map (feature 6.9, ADR-075): the pilot area's map file with its sprite and fonts,
 * kept on the phone so the map draws in the forest. Each state says only what is true: no map
 * and the way to download one; how far a download has come, with nothing to press while it runs;
 * the kept map's size and day, and the way to delete it; a failed download and the way to retry.
 */
function OfflineMapCard({ map, state }: { map: OfflineBasemap; state: OfflineBasemapState }) {
  const { locale, t } = useTranslation();
  const percent =
    state.status === 'downloading' && state.total > 0
      ? Math.floor((state.done / state.total) * 100)
      : 0;

  return (
    <Card style={{ gap: spacing.cardGap, padding: spacing.section }} testID="offline-map">
      <AppText style={{ fontWeight: '600' }} variant="cardTitle">
        {t('offline.map.title')}
      </AppText>
      <AppText tone="muted" variant="bodySmall">
        {t('offline.map.body')}
      </AppText>

      {state.status === 'downloading' ? (
        <AppText testID="offline-map-progress" variant="bodySmall">
          {interpolate(t('offline.map.downloading'), { percent: String(percent) })}
        </AppText>
      ) : null}

      {state.status === 'ready' ? (
        <>
          <AppText testID="offline-map-saved" variant="bodySmall">
            {interpolate(t('offline.map.saved'), {
              // A time on this phone's clock, so read in local time (server dates are read in UTC).
              date: formatSyncTime(state.downloadedAt, locale),
              size: formatStorageSize(state.bytes, locale),
            })}
          </AppText>
          <TextAction
            align="center"
            label={t('offline.map.delete')}
            onPress={() => void map.remove()}
            testID="offline-map-delete"
          />
        </>
      ) : null}

      {state.status === 'failed' ? (
        <StatusMessage testID="offline-map-failed" tone="danger" variant="caption">
          {t('offline.map.failed')}
        </StatusMessage>
      ) : null}

      {state.status === 'none' || state.status === 'failed' ? (
        <TextAction
          align="center"
          label={t(state.status === 'failed' ? 'offline.map.retry' : 'offline.map.download')}
          onPress={() => void map.download()}
          testID="offline-map-download"
        />
      ) : null}
    </Card>
  );
}

/**
 * One waiting report, as the frame's card prints it: which zone and species it is about, the
 * visit's own line (its day, its length, how plentiful the berries were, what was brought home)
 * and the design's chip saying that the visit and its report travel together.
 *
 * The harvest is left out of the line when the picker recorded none, rather than printed as a
 * zero: the row shows what they said, not what they might have meant.
 */
function QueuedReport({ row, index }: { row: QueuedReportRow; index: number }) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const species = SPECIES_LABEL_KEY[row.speciesId];
  const values = {
    date: row.date,
    max: String(YIELD_RATING_MAX),
    minutes: String(row.minutes),
    yield: String(row.yieldRating),
  };

  return (
    <View className="w-full gap-xs" testID={`offline-report-${index}`}>
      <AppText variant="cardTitle">
        {interpolate(t('offline.row.title'), {
          species: species ? t(species) : row.speciesId,
          zone: row.zoneName || t('discover.season.recorded.unknownZone'),
        })}
      </AppText>
      <AppText tone="muted" variant="caption">
        {row.amountText === ''
          ? interpolate(t('offline.row.metaNoAmount'), values)
          : interpolate(t('offline.row.meta'), { ...values, amount: row.amountText })}
      </AppText>
      {/*
        `min-h-chip`, not `h-chip`: the design's chip is 36 px tall and its own label fits one
        line in it. At the largest system text size the Finnish label wraps to two, and a fixed
        height would clip it — the frame's 36 px is the floor, not the ceiling (ADR-019).
      */}
      <View
        className="min-h-chip flex-row items-center self-start rounded-pill px-gap"
        style={{
          backgroundColor: colors.warningMuted,
          borderColor: colors.warningMuted,
          borderWidth: 1,
        }}
      >
        <AppText style={{ color: colors.warning, fontWeight: '600' }} variant="label">
          {t('offline.row.chip')}
        </AppText>
      </View>
    </View>
  );
}

/** How many distinct zones a snapshot holds, across every berry. */
function snapshotZoneCount(snapshot: ZoneSnapshot): number {
  return new Set(Object.values(snapshot.zones).flatMap((zones) => zones.map((zone) => zone.id)))
    .size;
}

type SnapshotState =
  | { status: 'idle' | 'downloading' | 'failed' }
  | { status: 'saved'; count: number; incremental: boolean };

/**
 * Downloads the pilot area into the zone cache (ADR-065, the plan's phase 6). The first download
 * in a run is full; a later one asks only for what changed since the last, and is merged in. A
 * failed download leaves the cache as it was and says so.
 */
function SnapshotDownload({ source }: { source: ZoneSnapshotSource }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const last = useRef<string | undefined>(undefined);
  const [state, setState] = useState<SnapshotState>({ status: 'idle' });

  const download = async () => {
    if (state.status === 'downloading') return;
    setState({ status: 'downloading' });

    try {
      const snapshot = await source.download(last.current);
      applyZoneSnapshot(queryClient, snapshot);
      last.current = snapshot.generatedAt;
      setState({
        status: 'saved',
        count: snapshotZoneCount(snapshot),
        incremental: snapshot.incremental,
      });
    } catch {
      setState({ status: 'failed' });
    }
  };

  const savedKey: TranslationKey | null =
    state.status !== 'saved'
      ? null
      : state.incremental
        ? state.count === 1
          ? 'offline.snapshot.updatedOne'
          : 'offline.snapshot.updated'
        : state.count === 1
          ? 'offline.snapshot.doneOne'
          : 'offline.snapshot.done';

  return (
    <Card style={{ gap: spacing.cardGap, padding: spacing.section }} testID="offline-snapshot">
      <AppText style={{ fontWeight: '600' }} variant="cardTitle">
        {t('offline.snapshot.title')}
      </AppText>
      <AppText tone="muted" variant="bodySmall">
        {t('offline.snapshot.body')}
      </AppText>
      <TextAction
        align="center"
        label={t('offline.snapshot.action')}
        onPress={state.status === 'downloading' ? undefined : () => void download()}
        testID="offline-snapshot-download"
      />
      {savedKey && state.status === 'saved' ? (
        <AppText testID="offline-snapshot-outcome" tone="muted" variant="caption">
          {interpolate(t(savedKey), { count: String(state.count) })}
        </AppText>
      ) : null}
      {state.status === 'failed' ? (
        <StatusMessage testID="offline-snapshot-outcome" tone="danger" variant="caption">
          {t('offline.snapshot.failed')}
        </StatusMessage>
      ) : null}
    </Card>
  );
}
