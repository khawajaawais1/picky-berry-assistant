/**
 * What a feedback photo has to be before it can be uploaded (feature 6.4).
 *
 * The API accepts one multipart `photo` of at most `MAX_PHOTO_BYTES` and answers `413
 * PHOTO_TOO_LARGE` past it; its own message asks clients to “resize to about 1280 px JPEG”.
 * This module is that request, made before the upload rather than by the server: a phone
 * photo is several megabytes and several thousand pixels wide, and sending it whole would
 * waste the picker's data and be refused.
 *
 * The one native call — decoding, resizing and re-encoding — is **injected** (`PhotoResizer`),
 * so the rule is a pure function of the source's dimensions and the result's size. The Expo
 * adapter lives beside this file and is the only part that touches the image.
 *
 * Re-encoding to JPEG has a privacy consequence worth stating: the pipeline decodes into a
 * bitmap and writes a new file, so the original's EXIF (including any GPS the camera wrote)
 * does not travel with the upload. That is the same rule the server applies to what it
 * receives (SECURITY.md §7); here it happens before the bytes leave the phone.
 */

/** The server's own ceiling (`MAX_PHOTO_BYTES`, 4 MB). */
export const MAX_PHOTO_BYTES = 4_000_000;

/** The longest edge the API's message asks for: “resize to about 1280 px JPEG”. */
export const MAX_PHOTO_EDGE = 1280;

/** The file name the multipart part is sent under. */
export const PHOTO_FILE_NAME = 'feedback-photo.jpg';

/** A picked image, as the picker reports it. */
export type PhotoSource = {
  uri: string;
  width: number;
  height: number;
};

/** What the native resize produced. */
export type ResizedPhoto = {
  uri: string;
  width: number;
  height: number;
  /** The JPEG's size in bytes, which decides whether the server will take it. */
  size: number;
};

export type PhotoResizeInput = {
  uri: string;
  width: number;
  height: number;
};

/**
 * The single native call the preparation needs. Returns `null` when the source cannot be
 * decoded into a JPEG; rejects for the platform's own failures, which the caller reads the
 * same way.
 */
export type PhotoResizer = (input: PhotoResizeInput) => Promise<ResizedPhoto | null>;

/** The photo as the upload needs it: the RN `FormData` file part's own fields. */
export type PreparedPhoto = {
  uri: string;
  name: string;
  type: 'image/jpeg';
  width: number;
  height: number;
  size: number;
};

export type PreparePhotoResult =
  | { ok: true; photo: PreparedPhoto }
  /** `too-large`: still over the ceiling after the resize. `unreadable`: no image came out. */
  | { ok: false; reason: 'too-large' | 'unreadable' };

/**
 * The size to resize to: the longest edge at most `maxEdge`, the aspect ratio kept, and a
 * photo that already fits left alone (never enlarged). `null` when the source's dimensions
 * are not a usable image, which a picker can report as `0 × 0` on a platform that did not
 * read the file.
 *
 * A side is never rounded down to 0: a 3000 × 1 panorama's short edge is one pixel, not a
 * zero-width image no decoder can read.
 */
export function targetPhotoSize(
  width: number,
  height: number,
  maxEdge: number = MAX_PHOTO_EDGE,
): { width: number; height: number } | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  const longest = Math.max(width, height);

  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = maxEdge / longest;

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Prepares one picked photo for upload: resize to the ceiling, JPEG, then refuse it if it is
 * still over the server's limit. A failure is a value, not a throw — the report can be saved
 * without the photo, so the picker is told why rather than shown a broken screen.
 */
export async function preparePhoto(
  source: PhotoSource,
  resize: PhotoResizer,
): Promise<PreparePhotoResult> {
  const target = targetPhotoSize(source.width, source.height);

  if (target === null) return { ok: false, reason: 'unreadable' };

  let prepared: ResizedPhoto | null;

  try {
    prepared = await resize({ uri: source.uri, ...target });
  } catch {
    // The decoder refused the file (an unsupported codec, a corrupt download) or the platform
    // failed mid-resize. Either way there is no image to upload.
    return { ok: false, reason: 'unreadable' };
  }

  if (prepared === null) return { ok: false, reason: 'unreadable' };

  if (!Number.isFinite(prepared.size) || prepared.size < 0) {
    return { ok: false, reason: 'unreadable' };
  }

  if (prepared.size > MAX_PHOTO_BYTES) return { ok: false, reason: 'too-large' };

  return {
    ok: true,
    photo: {
      uri: prepared.uri,
      name: PHOTO_FILE_NAME,
      type: 'image/jpeg',
      width: prepared.width,
      height: prepared.height,
      size: prepared.size,
    },
  };
}
