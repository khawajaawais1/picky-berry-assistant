import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

import { expoPhotoResizer } from '../expo-photo-resizer';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system/legacy', () => ({ getInfoAsync: jest.fn() }));

const SAVED = { uri: 'file:///cache/prepared.jpg', width: 1280, height: 960 };

const saveAsync = jest.fn(async () => SAVED);
const renderAsync = jest.fn(async () => ({ saveAsync }));
const context: { renderAsync: jest.Mock; resize: jest.Mock } = { renderAsync, resize: jest.fn() };
context.resize.mockReturnValue(context);

const manipulate = ImageManipulator.manipulate as jest.MockedFunction<
  typeof ImageManipulator.manipulate
>;
const getInfoAsync = FileSystem.getInfoAsync as jest.MockedFunction<typeof FileSystem.getInfoAsync>;

beforeEach(() => {
  jest.clearAllMocks();
  manipulate.mockReturnValue(context as never);
  getInfoAsync.mockResolvedValue({ exists: true, size: 420_000 } as never);
});

describe('expoPhotoResizer', () => {
  it('resizes to the target, saves a JPEG and measures the file', async () => {
    await expect(
      expoPhotoResizer({ uri: 'file:///camera/IMG_0001.heic', width: 1280, height: 960 }),
    ).resolves.toEqual({ ...SAVED, size: 420_000 });

    expect(context.resize).toHaveBeenCalledWith({ width: 1280, height: 960 });
    expect(saveAsync).toHaveBeenCalledWith({ format: SaveFormat.JPEG, compress: 0.8 });
    expect(getInfoAsync).toHaveBeenCalledWith(SAVED.uri);
  });

  it('answers nothing when the saved file cannot be measured', async () => {
    getInfoAsync.mockResolvedValue({ exists: false } as never);

    await expect(
      expoPhotoResizer({ uri: 'file:///camera/IMG_0001.heic', width: 1280, height: 960 }),
    ).resolves.toBeNull();
  });
});
