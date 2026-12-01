import * as FileSystem from 'expo-file-system/legacy';

import { expoBasemapFileSystem } from '../expo-basemap-file-system';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///app/files/',
  deleteAsync: jest.fn(async () => {}),
  downloadAsync: jest.fn(),
  getInfoAsync: jest.fn(),
}));

const downloadAsync = jest.mocked(FileSystem.downloadAsync);
const deleteAsync = jest.mocked(FileSystem.deleteAsync);
const getInfoAsync = jest.mocked(FileSystem.getInfoAsync);

beforeEach(() => jest.clearAllMocks());

describe('the offline map’s file system on the phone', () => {
  it('keeps a file the server answered with', async () => {
    downloadAsync.mockResolvedValue({ status: 200, uri: 'x', headers: {}, mimeType: null });

    await expect(
      expoBasemapFileSystem.download('https://example.org/a.pbf', 'file:///app/files/a.pbf'),
    ).resolves.toBeUndefined();
    expect(deleteAsync).not.toHaveBeenCalled();
  });

  it('refuses an error page the download saved in place of the file, and deletes it', async () => {
    // `downloadAsync` resolves on any answer, a 404 included, and writes its body to the file.
    downloadAsync.mockResolvedValue({ status: 404, uri: 'x', headers: {}, mimeType: null });

    await expect(
      expoBasemapFileSystem.download('https://example.org/a.pbf', 'file:///app/files/a.pbf'),
    ).rejects.toThrow('404');
    expect(deleteAsync).toHaveBeenCalledWith('file:///app/files/a.pbf', { idempotent: true });
  });

  it('measures a file, and calls a folder or a missing file 0 bytes', async () => {
    getInfoAsync
      .mockResolvedValueOnce({
        exists: true,
        isDirectory: false,
        size: 1234,
        uri: 'a',
        modificationTime: 0,
      })
      .mockResolvedValueOnce({
        exists: true,
        isDirectory: true,
        size: 0,
        uri: 'b',
        modificationTime: 0,
      })
      .mockResolvedValueOnce({ exists: false, isDirectory: false, uri: 'c' });

    expect(await expoBasemapFileSystem.size('a')).toBe(1234);
    expect(await expoBasemapFileSystem.size('b')).toBe(0);
    expect(await expoBasemapFileSystem.size('c')).toBe(0);
  });

  it('lives in the app’s own documents folder', () => {
    expect(expoBasemapFileSystem.root).toBe('file:///app/files/');
  });
});
