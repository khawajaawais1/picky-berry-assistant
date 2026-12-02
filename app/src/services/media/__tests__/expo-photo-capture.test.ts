import * as ImagePicker from 'expo-image-picker';

import { expoPhotoCapture } from '../expo-photo-capture';

jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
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

  it('treats a dismissed camera as a cancelled capture, not a failure', async () => {
    permission.mockResolvedValue({ granted: true } as never);
    camera.mockResolvedValue(cancelled() as never);

    await expect(expoPhotoCapture.takePhoto()).resolves.toEqual({
      ok: false,
      reason: 'cancelled',
    });
  });

  it('reports an asset with no file as unavailable instead of sending nothing', async () => {
    permission.mockResolvedValue({ granted: true } as never);
    camera.mockResolvedValue({ canceled: false, assets: [{ width: 0, height: 0 }] } as never);

    await expect(expoPhotoCapture.takePhoto()).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });
});
