import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mediaService } from '../services/mediaService';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    post: vi.fn(),
  },
}));

describe('mediaService WebP conversion', () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();

    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 200,
      height: 150,
      close: vi.fn(),
    } as unknown as ImageBitmap);

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);

    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
      const blob = new Blob(['RIFF\x00\x00\x00\x00WEBP'], { type: type || 'image/webp' });
      callback(blob);
    });
  });

  afterEach(() => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('converts a PNG file to WebP before requesting presigned URL and uploading to Object Storage', async () => {
    const pngFile = new File(['png-bytes'], 'avatar.png', { type: 'image/png' });

    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          mediaId: 'media-1',
          storageKey: 'uploads/avatar/u1/avatar.webp',
          presignedUrl: 'http://localhost:9000/studywithus-media/uploads/avatar/u1/avatar.webp',
          expiresAt: '2026-11-24T00:00:00Z',
          requiredHeaders: { 'Content-Type': 'image/webp' },
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 'media-1',
          ownerId: 'u1',
          purpose: 'AVATAR',
          status: 'PROCESSED',
          storageKey: 'uploads/avatar/u1/avatar.webp',
          url: 'http://localhost:9000/studywithus-media/uploads/avatar/u1/avatar.webp',
          detectedMimeType: 'image/webp',
        },
      });

    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true } as Response);

    const result = await mediaService.uploadImage(pngFile, 'AVATAR');

    expect(api.post).toHaveBeenNthCalledWith(1, '/uploads', expect.objectContaining({
      purpose: 'AVATAR',
      filename: 'avatar.webp',
      contentType: 'image/webp',
    }));

    const fetchCall = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(fetchCall[1]?.method).toBe('PUT');
    expect((fetchCall[1]?.body as File).type).toBe('image/webp');
    expect((fetchCall[1]?.body as File).name).toBe('avatar.webp');
    expect(result.storageKey).toBe('uploads/avatar/u1/avatar.webp');
  });

  it('converts a JPEG file to WebP for check-in attachments', async () => {
    const jpgFile = new File(['jpg-bytes'], 'study-notes.jpg', { type: 'image/jpeg' });
    const converted = await mediaService.convertToWebP(jpgFile);

    expect(converted.type).toBe('image/webp');
    expect(converted.name).toBe('study-notes.webp');
  });

  it('keeps an already-WebP file as WebP without re-encoding', async () => {
    const webpFile = new File(['webp-bytes'], 'cover.webp', { type: 'image/webp' });
    const result = await mediaService.convertToWebP(webpFile);

    expect(result).toBe(webpFile);
    expect(globalThis.createImageBitmap).not.toHaveBeenCalled();
  });

  it('resizes an image larger than 1920px and compresses a > 5 MB JPEG into a <= 5 MB WebP file', async () => {
    const drawImageMock = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: drawImageMock,
    } as unknown as CanvasRenderingContext2D);

    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 3840,
      height: 2160,
      close: vi.fn(),
    } as unknown as ImageBitmap);

    const toBlobMock = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type, quality) => {
      // Simulate first quality (0.85) still > 5 MB, second quality (0.72) <= 5 MB
      const size = quality === 0.85 ? 6 * 1024 * 1024 : 2 * 1024 * 1024;
      const blob = new Blob([new Uint8Array(size)], { type: type || 'image/webp' });
      callback(blob);
    });

    const largeJpg = new File([new Uint8Array(12 * 1024 * 1024)], 'camera-photo.jpg', {
      type: 'image/jpeg',
    });

    const converted = await mediaService.convertToWebP(largeJpg);

    expect(drawImageMock).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1080);
    expect(toBlobMock).toHaveBeenNthCalledWith(1, expect.any(Function), 'image/webp', 0.85);
    expect(toBlobMock).toHaveBeenNthCalledWith(2, expect.any(Function), 'image/webp', 0.72);
    expect(converted.type).toBe('image/webp');
    expect(converted.name).toBe('camera-photo.webp');
    expect(converted.size).toBeLessThanOrEqual(5 * 1024 * 1024);
  });

  it('accepts HEIC/HEIF files (with MIME type or empty type + .heic extension) and converts to WebP', async () => {
    const heicWithMime = new File(['heic-bytes'], 'iphone-photo.HEIC', { type: 'image/heic' });
    const convertedMime = await mediaService.convertToWebP(heicWithMime);
    expect(convertedMime.type).toBe('image/webp');
    expect(convertedMime.name).toBe('iphone-photo.webp');

    const heicWithoutMime = new File(['heic-bytes'], 'vacation.heic', { type: '' });
    const convertedExt = await mediaService.convertToWebP(heicWithoutMime);
    expect(convertedExt.type).toBe('image/webp');
    expect(convertedExt.name).toBe('vacation.webp');
  });

  it('throws a clear Portuguese error when browser cannot decode HEIC/HEIF natively', async () => {
    globalThis.createImageBitmap = vi.fn().mockRejectedValue(new Error('Unsupported'));
    const heifFile = new File(['heif-bytes'], 'photo.heif', { type: 'image/heif' });

    await expect(mediaService.convertToWebP(heifFile)).rejects.toThrow(
      /HEIC\/HEIF/i
    );
  });

  it('falls back to original file when browser does not support WebP canvas encoding (e.g. Safari)', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      const pngFallbackBlob = new Blob(['png-fallback-bytes'], { type: 'image/png' });
      callback(pngFallbackBlob);
    });

    const jpgFile = new File(['jpg-bytes'], 'banner.jpg', { type: 'image/jpeg' });
    const result = await mediaService.convertToWebP(jpgFile);

    expect(result).toBe(jpgFile);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('banner.jpg');
  });

  it('compresses to JPEG <= 5 MB on Safari fallback when file > 5 MB or HEIC', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
      if (type === 'image/webp') {
        callback(new Blob(['png-fallback'], { type: 'image/png' }));
        return;
      }
      callback(new Blob([new Uint8Array(1024 * 1024)], { type: 'image/jpeg' }));
    });

    const largeJpg = new File([new Uint8Array(8 * 1024 * 1024)], 'large.jpg', { type: 'image/jpeg' });
    const compressedJpg = await mediaService.convertToWebP(largeJpg);
    expect(compressedJpg.type).toBe('image/jpeg');
    expect(compressedJpg.name).toBe('large.jpg');
    expect(compressedJpg.size).toBeLessThanOrEqual(5 * 1024 * 1024);

    const heicFile = new File(['heic-bytes'], 'portrait.heic', { type: 'image/heic' });
    const compressedHeic = await mediaService.convertToWebP(heicFile);
    expect(compressedHeic.type).toBe('image/jpeg');
    expect(compressedHeic.name).toBe('portrait.jpg');
    expect(compressedHeic.size).toBeLessThanOrEqual(5 * 1024 * 1024);
  });

  it('rejects converted output if it still exceeds 5 MB after quality reduction', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => {
      const oversized = new Blob([new Uint8Array(6 * 1024 * 1024)], { type: type || 'image/webp' });
      callback(oversized);
    });

    const jpgFile = new File(['jpg-bytes'], 'huge.jpg', { type: 'image/jpeg' });
    await expect(mediaService.convertToWebP(jpgFile)).rejects.toThrow(
      'A imagem convertida para WebP excede o limite de 5 MB.'
    );
  });

  it('rejects unsupported file formats', async () => {
    const gifFile = new File(['gif-bytes'], 'anim.gif', { type: 'image/gif' });
    await expect(mediaService.convertToWebP(gifFile)).rejects.toThrow(
      'Formato inválido. Anexe uma imagem JPEG, PNG, WebP ou HEIC.'
    );

    const exeFile = new File(['exe-bytes'], 'virus.exe', { type: 'application/x-msdownload' });
    await expect(mediaService.convertToWebP(exeFile)).rejects.toThrow(
      'Formato inválido. Anexe uma imagem JPEG, PNG, WebP ou HEIC.'
    );
  });
});
