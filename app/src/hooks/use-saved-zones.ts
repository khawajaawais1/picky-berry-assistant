import { useCallback, useEffect, useRef, useState } from 'react';

import {
  clearSavedZones,
  readSavedZones,
  removeSavedZone,
  saveZone,
  type SavedZone,
} from '@/services/saved-zones';

/**
 * The zones the picker has saved ([saved-zones.ts](../services/saved-zones.ts)), as a screen
 * uses them.
 *
 * It lives with the other shared hooks rather than in a feature because the record is the
 * picker's own and outlives one screen: frame 07's bookmark writes it, and both the surface
 * that lists the plan (frame 14's “Saved spots” row, ADR-030) and the settings row that
 * counts it read the same record.
 * A read in flight and a failure a screen has to show are UI state, while the service stays
 * plain storage any caller can use.
 *
 * The same rule as the consent record's hook: a failed write leaves the state showing what is
 * **stored** — re-read, not assumed — so the bookmark can never claim a zone was saved when the
 * device did not keep it, and `error` reports it rather than swallowing it.
 */
/**
 * What one press of the bookmark did: the zone was `saved` or `removed` on this device, the
 * device `failed` to keep the change, or the press was `ignored` because another write was
 * still running. Only the first two may be confirmed to the picker.
 */
export type SavedZoneToggle = 'saved' | 'removed' | 'failed' | 'ignored';

export type SavedZonesState = {
  /** The picker's plan, in the order they saved it. */
  zones: SavedZone[];
  /**
   * True while the record is being read. Screens must treat this as “nothing is known yet”:
   * a bookmark must not claim a state before the store has answered.
   */
  loading: boolean;
  /** True when the device would not let the app read or write the record. */
  error: boolean;
  /**
   * True while a toggle's write is in flight. A control that can be pressed twice must not
   * act twice on the plan it read before the first press changed it.
   */
  busy: boolean;
  /** Whether one zone is in the plan, as the screen's own control asks. */
  isSaved: (zoneId: string) => boolean;
  /**
   * Saves the zone under the berry it is being read on, or removes it if it is saved, and
   * answers what the press did. It never rejects: a failure is `failed`, and `error` says so.
   */
  toggle: (zoneId: string, speciesId: string) => Promise<SavedZoneToggle>;
  /** Deletes the whole plan — the user's way out. */
  clear: () => Promise<void>;
};

export function useSavedZones(): SavedZonesState {
  const [zones, setZones] = useState<SavedZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  // A ref as well as the state: the guard has to hold in the same tick as the first press,
  // before React has painted the disabled control that would stop the second one.
  const pending = useRef(false);

  useEffect(() => {
    let active = true;

    readSavedZones()
      .then((stored) => {
        if (active) setZones(stored);
      })
      .catch(() => {
        // A store the app cannot read is an empty plan as far as a screen may act, and it is
        // reported rather than presented as the picker's own.
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const isSaved = useCallback(
    (zoneId: string) => zones.some((zone) => zone.zoneId === zoneId),
    [zones],
  );

  const toggle = useCallback(
    async (zoneId: string, speciesId: string): Promise<SavedZoneToggle> => {
      if (pending.current) return 'ignored';

      pending.current = true;
      setBusy(true);

      const saved = zones.some((zone) => zone.zoneId === zoneId);

      try {
        setZones(saved ? await removeSavedZone(zoneId) : await saveZone(zoneId, speciesId));
        setError(false);
        return saved ? 'removed' : 'saved';
      } catch {
        setError(true);
        // Show what is stored, not what was attempted: re-reading is the only honest answer
        // when the write did not happen.
        await readSavedZones()
          .then(setZones)
          .catch(() => setZones([]));
        return 'failed';
      } finally {
        pending.current = false;
        setBusy(false);
      }
    },
    [zones],
  );

  const clear = useCallback(async () => {
    try {
      await clearSavedZones();
      setZones([]);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  return { busy, clear, error, isSaved, loading, toggle, zones };
}
