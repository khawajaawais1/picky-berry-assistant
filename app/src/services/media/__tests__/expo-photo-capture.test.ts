import * as ImagePicker from 'expo-image-picker';

import { expoPhotoCapture } from '../expo-photo-capture';

jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

const ASSET = { uri: 'file:///camera/IMG_0001.heic', width: 4032, height: 3024 };

function picked() {
  return { canceled: false, assets: [ASSET] };
}

function cancelled() {
  return { canceled: true, assets: null };
}

const camera = ImagePicker.launchCameraAsync as jest.MockedFunction<
  typeof ImagePicker.launchCameraAsync
>;
const library = ImagePicker.launchImageLibraryAsync as jest.MockedFunction<
  typeof ImagePicker.launchImageLibraryAsync
>;
const permission = ImagePicker.requestCameraPermissionsAsync as jest.MockedFunction<
  typeof ImagePicker.requestCameraPermissionsAsync
>;

beforeEach(() => jest.clearAllMocks());

describe('expoPhotoCapture', () => {
  it('asks for the camera permission before opening the camera', async () => {
    permission.mockResolvedValue({ granted: true } as never);
    camera.mockResolvedValue(picked() as never);

    await expect(expoPhotoCapture.takePhoto()).resolves.toEqual({ ok: true, photo: ASSET });
    expect(permission).toHaveBeenCalledTimes(1);
    expect(camera).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'] }));
  });

  it('reports a refused permission without opening the camera', async () => {
    permission.mockResolvedValue({ granted: false } as never);

    await expect(expoPhotoCapture.takePhoto()).resolves.toEqual({
      ok: false,
      reason: 'permission',
    });
    expect(camera).not.toHaveBeenCalled();
  });

  it('reports a device with no camera to open', async () => {
    permission.mockResolvedValue({ granted: true } as never);
    camera.mockRejectedValue(new Error('this simulator has no camera'));

    await expect(expoPhotoCapture.takePhoto()).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('reads a photo chosen from the library', async () => {
    library.mockResolvedValue(picked() as never);

    await expect(expoPhotoCapture.choosePhoto()).resolves.toEqual({ ok: true, photo: ASSET });
  });

  it('reports a library that cannot open', async () => {
    library.mockRejectedValue(new Error('no picker on this platform'));

    await expect(expoPhotoCapture.choosePhoto()).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('treats a dismissed picker as a cancelled pick, not a failure', async () => {
    library.mockResolvedValue(cancelled() as never);

    await expect(expoPhotoCapture.choosePhoto()).resolves.toEqual({
      ok: false,
      reason: 'cancelled',
    });
  });

  it('reports an asset with no file as unavailable instead of sending nothing', async () => {
    library.mockResolvedValue({ canceled: false, assets: [{ width: 0, height: 0 }] } as never);

    await expect(expoPhotoCapture.choosePhoto()).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });
});
