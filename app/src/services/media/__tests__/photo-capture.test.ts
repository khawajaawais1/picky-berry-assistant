import { photoFromAsset } from '../photo-capture';

/**
 * The pure half of the frame 10 picker: what a platform asset means to the app. The Expo
 * adapter around it is `expo-photo-capture.test.ts`.
 */
describe('photoFromAsset', () => {
  it('reads the URI and the dimensions the platform reported', () => {
    expect(photoFromAsset({ uri: 'file:///library/IMG_1.jpg', width: 3024, height: 4032 })).toEqual(
      { uri: 'file:///library/IMG_1.jpg', width: 3024, height: 4032 },
    );
  });

  it('refuses an asset with no file to read', () => {
    expect(photoFromAsset(null)).toBeNull();
    expect(photoFromAsset(undefined)).toBeNull();
    expect(photoFromAsset({ uri: '' })).toBeNull();
  });

  it('keeps a platform that could not measure the file, for the resize to refuse', () => {
    // `expo-image-picker` reports 0 × 0 when it could not read the file; guessing a shape here
    // would be inventing one, so the zeroes travel and `preparePhoto` answers unreadable.
    expect(photoFromAsset({ uri: 'file:///library/IMG_1.heic' })).toEqual({
      uri: 'file:///library/IMG_1.heic',
      width: 0,
      height: 0,
    });
  });
});
