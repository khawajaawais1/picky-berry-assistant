import * as ImagePicker from 'expo-image-picker';

import { photoFromAsset, type PhotoCapture, type PhotoPick } from './photo-capture';

/**
 * The picker on a phone: `expo-image-picker` (SDK 58), camera and photo library.
 *
 * The camera asks for its permission on the picker's press — the only moment the app may ask —
 * and a refusal is reported as `permission` so the screen can say why nothing opened. The
 * library needs no permission to launch (the platform's own picker grants access to the one
 * file the picker chooses), and the app takes no camera-roll access beyond that file.
 *
 * A platform that cannot open either (a simulator with no camera, a web build without one)
 * answers `unavailable` instead of throwing.
 */
export const expoPhotoCapture: PhotoCapture = {
  async takePhoto(): Promise<PhotoPick> {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { ok: false, reason: 'permission' };

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        // The resize happens after the pick; the picker's own crop UI is not part of the frame.
        quality: 1,
      });

      return pickFrom(result);
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
  },

  async choosePhoto(): Promise<PhotoPick> {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });

      return pickFrom(result);
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
  },
};

function pickFrom(result: ImagePicker.ImagePickerResult): PhotoPick {
  if (result.canceled) return { ok: false, reason: 'cancelled' };

  const photo = photoFromAsset(result.assets[0]);

  return photo === null ? { ok: false, reason: 'unavailable' } : { ok: true, photo };
}
