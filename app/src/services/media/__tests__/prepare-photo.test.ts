import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_EDGE,
  preparePhoto,
  targetPhotoSize,
  type PhotoResizeInput,
  type PhotoResizer,
} from '../prepare-photo';

/**
 * What a feedback photo must be before the API will take it: at most 1280 px on its longest
 * edge, a JPEG, and no larger than the server's own ceiling. The resize is the one native call,
 * injected here so the rule is testable without an image.
 */
describe('targetPhotoSize', () => {
  it('scales a landscape photo so its longest edge reaches the ceiling', () => {
    expect(targetPhotoSize(4000, 3000)).toEqual({ width: MAX_PHOTO_EDGE, height: 960 });
  });

  it('scales a portrait photo the same way', () => {
    expect(targetPhotoSize(3000, 4000)).toEqual({ width: 960, height: MAX_PHOTO_EDGE });
  });

  it('scales a square photo on both edges', () => {
    expect(targetPhotoSize(2000, 2000)).toEqual({ width: 1280, height: 1280 });
  });

  it('rounds the shorter edge, and never leaves it at zero', () => {
    expect(targetPhotoSize(3000, 2000)).toEqual({ width: 1280, height: 853 });
    // A panorama's short edge rounds to 0.4 px; a 0 px side is an image no decoder can read.
    expect(targetPhotoSize(3000, 1)).toEqual({ width: 1280, height: 1 });
  });

  it('never enlarges a photo that already fits', () => {
    expect(targetPhotoSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(targetPhotoSize(1280, 720)).toEqual({ width: 1280, height: 720 });
  });

  it('refuses a source whose dimensions are not usable', () => {
    expect(targetPhotoSize(0, 600)).toBeNull();
    expect(targetPhotoSize(600, Number.NaN)).toBeNull();
    expect(targetPhotoSize(-10, 600)).toBeNull();
  });
});

describe('preparePhoto', () => {
  function resizerReturning(size: number): jest.MockedFunction<PhotoResizer> {
    return jest.fn(async (input: PhotoResizeInput) => ({
      uri: 'file:///cache/prepared.jpg',
      width: input.width,
      height: input.height,
      size,
    }));
  }

  const SOURCE = { uri: 'file:///camera/IMG_0001.heic', width: 4032, height: 3024 };

  it('asks for a 1280 px JPEG and returns the part to upload', async () => {
    const resize = resizerReturning(512_000);

    const result = await preparePhoto(SOURCE, resize);

    expect(resize).toHaveBeenCalledWith({ uri: SOURCE.uri, width: 1280, height: 960 });
    expect(result).toEqual({
      ok: true,
      photo: {
        uri: 'file:///cache/prepared.jpg',
        name: 'feedback-photo.jpg',
        type: 'image/jpeg',
        width: 1280,
        height: 960,
        size: 512_000,
      },
    });
  });

  it('accepts a prepared photo exactly at the server’s ceiling', async () => {
    const result = await preparePhoto(SOURCE, resizerReturning(MAX_PHOTO_BYTES));

    expect(result.ok).toBe(true);
  });

  it('refuses a prepared photo one byte over the ceiling', async () => {
    const result = await preparePhoto(SOURCE, resizerReturning(MAX_PHOTO_BYTES + 1));

    expect(result).toEqual({ ok: false, reason: 'too-large' });
  });

  it('reads a resizer that cannot produce an image as unreadable', async () => {
    const resize = resizerReturning(512_000);
    resize.mockRejectedValueOnce(new Error('no decoder for this file'));
    expect(await preparePhoto(SOURCE, resize)).toEqual({ ok: false, reason: 'unreadable' });

    const empty = resizerReturning(512_000);
    empty.mockResolvedValueOnce(null);
    expect(await preparePhoto(SOURCE, empty)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('refuses a size no saved file can have', async () => {
    expect(await preparePhoto(SOURCE, resizerReturning(-1))).toEqual({
      ok: false,
      reason: 'unreadable',
    });
    expect(await preparePhoto(SOURCE, resizerReturning(Number.NaN))).toEqual({
      ok: false,
      reason: 'unreadable',
    });
  });

  it('refuses an unreadable source without asking the resizer', async () => {
    const resize = resizerReturning(512_000);

    const result = await preparePhoto({ uri: 'file:///broken.heic', width: 0, height: 0 }, resize);

    expect(result).toEqual({ ok: false, reason: 'unreadable' });
    expect(resize).not.toHaveBeenCalled();
  });
});
