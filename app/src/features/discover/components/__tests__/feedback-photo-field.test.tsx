import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ApiResult } from '@/services/api';
import type { AnalyzePhotoInput, PhotoAnalysis } from '@/services/media/media-api';
import type { PhotoCapture, PhotoPick } from '@/services/media/photo-capture';
import type { PhotoResizeInput, PhotoResizer, ResizedPhoto } from '@/services/media/prepare-photo';

import { FeedbackPhotoField, MAX_FEEDBACK_PHOTOS } from '../feedback-photo-field';

/**
 * Frame 10's “Add a berry photo” row, made real: the picker takes or chooses a photo, the app
 * resizes it to the API's rule, and the detector's count comes back as a hint. A photo that
 * cannot be captured, resized or checked is a sentence — never a reason the report cannot be
 * saved.
 */

const SUBMISSION_ID = '00000000-0000-4000-8000-0000000000aa';

const PICKED = { uri: 'file:///camera/IMG_0001.heic', width: 4032, height: 3024 };

function analysis(total = 3): PhotoAnalysis {
  return {
    photoId: 'photo',
    submissionId: SUBMISSION_ID,
    counts: { bilberry: total },
    total,
    modelVersion: 'v1',
  };
}

function captureReturning(pick: PhotoPick): PhotoCapture {
  return {
    takePhoto: async () => pick,
    choosePhoto: async () => pick,
  };
}

function recordingResizer(size = 420_000): jest.MockedFunction<PhotoResizer> {
  return jest.fn(async (input: PhotoResizeInput) => ({
    uri: 'file:///cache/prepared.jpg',
    width: input.width,
    height: input.height,
    size,
  }));
}

function recordingMedia(
  result: ApiResult<PhotoAnalysis> = { ok: true, status: 201, data: analysis() },
) {
  const analyze = jest.fn(
    async (_input: AnalyzePhotoInput): Promise<ApiResult<PhotoAnalysis>> => result,
  );
  return { analyze };
}

async function renderField({
  capture = captureReturning({ ok: true, photo: PICKED }),
  resize = recordingResizer(),
  mediaApi = recordingMedia(),
  queuePhoto,
  unqueuePhoto,
}: {
  capture?: PhotoCapture;
  resize?: PhotoResizer;
  mediaApi?: ReturnType<typeof recordingMedia>;
  queuePhoto?: () => Promise<void>;
  unqueuePhoto?: () => Promise<void>;
} = {}) {
  await render(
    <FeedbackPhotoField
      queuePhoto={queuePhoto}
      unqueuePhoto={unqueuePhoto}
      capture={capture}
      mediaApi={mediaApi}
      resize={resize}
      submissionId={SUBMISSION_ID}
    />,
  );

  return { capture, resize, mediaApi };
}

describe('FeedbackPhotoField', () => {
  it('draws the frame’s row and its two ways to add a photo', async () => {
    await renderField();

    expect(screen.getByText('Add a berry photo')).toBeOnTheScreen();
    expect(screen.getByText('Optional · helps check ripeness')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Choose photo' })).toBeOnTheScreen();
  });

  it('takes a photo, sizes it to the API rule and shows the detected count', async () => {
    const { resize, mediaApi } = await renderField();

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(screen.getByText('3 berries detected · a hint only')).toBeOnTheScreen(),
    );
    expect(resize).toHaveBeenCalledWith({ uri: PICKED.uri, width: 1280, height: 960 });
    expect(mediaApi.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ submissionId: SUBMISSION_ID }),
    );
  });

  it('names a single detected berry in the singular', async () => {
    await renderField({
      mediaApi: recordingMedia({ ok: true, status: 201, data: analysis(1) }),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(screen.getByText('1 berry detected · a hint only')).toBeOnTheScreen(),
    );
  });

  it('says when the camera permission was refused', async () => {
    await renderField({
      capture: captureReturning({ ok: false, reason: 'permission' }),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(screen.getByText('Picky needs camera access to take a photo.')).toBeOnTheScreen(),
    );
  });

  it('says when this device has no camera to open', async () => {
    await renderField({
      capture: captureReturning({ ok: false, reason: 'unavailable' }),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Choose photo' }));

    await waitFor(() =>
      expect(screen.getByText('The camera is not available on this device.')).toBeOnTheScreen(),
    );
  });

  it('says nothing when the picker changed their mind', async () => {
    await renderField({
      capture: captureReturning({ ok: false, reason: 'cancelled' }),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() => expect(screen.queryByTestId('report-photo-notice')).not.toBeOnTheScreen());
    expect(screen.queryByTestId('report-photo-0')).not.toBeOnTheScreen();
  });

  it('refuses a photo that is still over the ceiling after the resize, without sending it', async () => {
    const { mediaApi } = await renderField({ resize: recordingResizer(4_000_001) });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(screen.getByText('That photo is too large. Try another one.')).toBeOnTheScreen(),
    );
    expect(mediaApi.analyze).not.toHaveBeenCalled();
  });

  it('refuses a photo the resizer could not read', async () => {
    const resize: jest.MockedFunction<PhotoResizer> = jest.fn(
      async (_input: PhotoResizeInput): Promise<ResizedPhoto | null> => null,
    );

    await renderField({ resize });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(screen.getByText('That photo could not be read. Try another one.')).toBeOnTheScreen(),
    );
  });

  it('names a stopped analysis and keeps the photo on the report', async () => {
    await renderField({
      mediaApi: recordingMedia({
        ok: false,
        error: { kind: 'http', status: 503, code: 'ML_UNAVAILABLE', requestId: null },
      }),
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(
        screen.getByText('Photo analysis is unavailable right now. You can still save the report.'),
      ).toBeOnTheScreen(),
    );
    expect(screen.getByText('Photo 1')).toBeOnTheScreen();
  });

  it('retries a failed check with the key the photo already used', async () => {
    const mediaApi = recordingMedia({
      ok: false,
      error: { kind: 'network' },
    });
    mediaApi.analyze
      .mockResolvedValueOnce({ ok: false, error: { kind: 'network' } })
      .mockResolvedValueOnce({ ok: true, status: 201, data: analysis(7) });

    await renderField({ mediaApi });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
    await waitFor(() =>
      expect(
        screen.getByText('Photo analysis needs a connection. You can still save the report.'),
      ).toBeOnTheScreen(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Check photo 1 again' }));

    await waitFor(() =>
      expect(screen.getByText('7 berries detected · a hint only')).toBeOnTheScreen(),
    );
    expect(mediaApi.analyze).toHaveBeenCalledTimes(2);
    expect(mediaApi.analyze.mock.calls[0]![0].photoId).toBe(
      mediaApi.analyze.mock.calls[1]![0].photoId,
    );
  });

  it('removes a photo the picker took back', async () => {
    await renderField();

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
    await waitFor(() => expect(screen.getByText('Photo 1')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo 1' }));

    expect(screen.queryByText('Photo 1')).not.toBeOnTheScreen();
  });

  it('stops at the server’s five-photo limit rather than letting the sixth be refused', async () => {
    await renderField();

    for (let index = 0; index < MAX_FEEDBACK_PHOTOS; index += 1) {
      await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));
    }

    await waitFor(() =>
      expect(
        screen.getByText(`You can add up to ${MAX_FEEDBACK_PHOTOS} photos.`),
      ).toBeOnTheScreen(),
    );
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeOnTheScreen();
    expect(screen.getByText('Photo 5')).toBeOnTheScreen();
  });

  it('keeps a photo taken offline and says it will be checked when the connection returns', async () => {
    const queuePhoto = jest.fn().mockResolvedValue(undefined);
    await renderField({
      mediaApi: recordingMedia({ ok: false, error: { kind: 'network' } }),
      queuePhoto,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() =>
      expect(
        screen.getByText('Saved on this phone. It will be checked when you’re back online.'),
      ).toBeOnTheScreen(),
    );
    expect(queuePhoto).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/needs a connection/)).not.toBeOnTheScreen();
  });
});
