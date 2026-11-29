import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

import type { PhotoResizeInput, PhotoResizer, ResizedPhoto } from './prepare-photo';

/**
 * The resize on a phone: `expo-image-manipulator` (SDK 58's contextual API) decodes the picked
 * file, resizes it to the target the rule computed, and saves a JPEG to the cache.
 *
 * The JPEG is written to a **new** file, so the original's EXIF — including any GPS the camera
 * wrote — does not travel with it; the app never uploads the picked file itself.
 *
 * The saved file's byte count is read with `expo-file-system`'s legacy `getInfoAsync`, because
 * the manipulator answers dimensions and a URI but not bytes, and the API's ceiling is about
 * bytes. A saved file the platform cannot measure is `null`: the rule then refuses it as
 * unreadable rather than guessing a size.
 */
export const expoPhotoResizer: PhotoResizer = async ({
  uri,
  width,
  height,
}: PhotoResizeInput): Promise<ResizedPhoto | null> => {
  const context = ImageManipulator.manipulate(uri).resize({ width, height });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  // The legacy info call always reports a file's size; its option type only names the MD5 flag.
  const info = await FileSystem.getInfoAsync(saved.uri);

  if (!info.exists || typeof info.size !== 'number') return null;

  return {
    uri: saved.uri,
    width: saved.width,
    height: saved.height,
    size: info.size,
  };
};
