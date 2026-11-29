import type { PhotoSource } from './prepare-photo';

/**
 * Where a feedback photo comes from: the camera or the photo library (feature 6.4).
 *
 * The result separates the three things a pick can do, because the screen says a different
 * sentence for each: a successful pick, a **cancelled** one (the picker changed their mind —
 * silence), and a refusal the picker has to hear (`permission`, or a device with no camera).
 * The picker itself is injected, so the screen is tested without a platform dialog.
 */
export type PhotoPick =
  | { ok: true; photo: PhotoSource }
  | { ok: false; reason: 'cancelled' | 'permission' | 'unavailable' };

export type PhotoCapture = {
  /** Opens the camera, asking for its permission first. */
  takePhoto(): Promise<PhotoPick>;
  /** Opens the system photo library. */
  choosePhoto(): Promise<PhotoPick>;
};

/** The part of an `expo-image-picker` asset this app uses. */
export type PickerAsset = {
  uri?: string | null;
  width?: number | null;
  height?: number | null;
};

/**
 * What a picker asset means to the app, as a pure value: a photo needs a URI; a platform that
 * could not read the file reports `0 × 0` dimensions, which `preparePhoto` refuses as
 * unreadable rather than pretending to know its shape.
 */
export function photoFromAsset(asset: PickerAsset | null | undefined): PhotoSource | null {
  if (!asset || typeof asset.uri !== 'string' || asset.uri === '') return null;

  return {
    uri: asset.uri,
    width: Number(asset.width ?? 0),
    height: Number(asset.height ?? 0),
  };
}
