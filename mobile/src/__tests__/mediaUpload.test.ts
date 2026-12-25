import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { MediaAssetResponse, UploadUrlResponse } from '@studywithus/shared/types';

import { api } from '@/services/api';
import {
  compressAndOptimizeImage,
  MAX_FINAL_IMAGE_BYTES,
  MAX_RAW_IMAGE_BYTES,
  uploadCheckinMedia,
  type UploadStage,
} from '@/services/mediaService';
import { NativeCameraModal } from '@/components/social/NativeCameraModal';
import { ImageLightboxModal } from '@/components/social/ImageLightboxModal';
import { ThemeProvider } from '@/theme';

const mockTakePictureAsync = jest.fn(async () => ({
  uri: 'file:///mock-cache/captured-photo.jpg',
  width: 1920,
  height: 1080,
}));
const mockRequestCameraPermission = jest.fn(async () => ({
  granted: true,
  canAskAgain: true,
  status: 'granted',
  expires: 'never',
}));
const mockUseCameraPermissions = jest.fn(() => [
  { granted: true, canAskAgain: true, status: 'granted', expires: 'never' },
  mockRequestCameraPermission,
]);

jest.mock('react-native-reanimated', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Image: RNImage, View: RNView } = require('react-native') as typeof import('react-native');

  const Animated = {
    View: ReactActual.forwardRef<React.ElementRef<typeof RNView>, Record<string, unknown>>(
      (props, ref) => ReactActual.createElement(RNView, Object.assign({}, props, { ref }) as never),
    ),
    Image: ReactActual.forwardRef<React.ElementRef<typeof RNImage>, Record<string, unknown>>(
      (props, ref) =>
        ReactActual.createElement(RNImage, Object.assign({}, props, { ref }) as never),
    ),
    createAnimatedComponent: <T,>(Component: T) => Component,
  };

  return {
    __esModule: true,
    default: Animated,
    View: Animated.View,
    Image: Animated.Image,
    useSharedValue: <T,>(initialValue: T) =>
      ReactActual.useRef({ value: initialValue }).current,
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    withSpring: <T,>(toValue: T) => toValue,
    withTiming: <T,>(toValue: T) => toValue,
    runOnJS: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useReducedMotion: jest.fn(() => false),
    ReduceMotion: {
      System: 'system',
      Always: 'always',
      Never: 'never',
    },
    Easing: {
      bezier: () => (value: number) => value,
      ease: (value: number) => value,
      linear: (value: number) => value,
      inOut: (fn: (value: number) => number) => fn,
      out: (fn: (value: number) => number) => fn,
    },
  };
});

jest.mock('expo-camera', () => {
  const ReactActual = require('react') as typeof import('react');
  const { View: RNView } = require('react-native') as typeof import('react-native');

  const CameraView = ReactActual.forwardRef(
    (
      { children, style, testID, ...rest }: Record<string, unknown>,
      ref: React.ForwardedRef<{ takePictureAsync: typeof mockTakePictureAsync }>,
    ) => {
      ReactActual.useImperativeHandle(ref, () => ({
        takePictureAsync: mockTakePictureAsync,
      }));
      return ReactActual.createElement(
        RNView,
        {
          ...(rest as object),
          style: style as never,
          testID: (testID as string | undefined) ?? 'mock-camera-view',
        },
        children as React.ReactNode,
      );
    },
  );
  CameraView.displayName = 'CameraView';

  return {
    CameraView,
    useCameraPermissions: () => mockUseCameraPermissions(),
  };
});

const mockFileSystem = FileSystem as typeof FileSystem & {
  __setMockFile: (uri: string, size?: number, isDirectory?: boolean) => void;
};
const mockedManipulateAsync = jest.mocked(ImageManipulator.manipulateAsync);
const mockedUploadAsync = jest.mocked(FileSystem.uploadAsync);
const mockedRequestMediaLibrary = jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync);
const mockedLaunchImageLibrary = jest.mocked(ImagePicker.launchImageLibraryAsync);

function renderWithProviders(ui: React.ReactElement) {
  return render(
    React.createElement(
      SafeAreaProvider,
      null,
      React.createElement(ThemeProvider, { initialMode: 'light', children: ui }),
    ),
  );
}

describe('mediaService, NativeCameraModal, and ImageLightboxModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseCameraPermissions.mockReturnValue([
      { granted: true, canAskAgain: true, status: 'granted', expires: 'never' },
      mockRequestCameraPermission,
    ]);
    mockTakePictureAsync.mockResolvedValue({
      uri: 'file:///mock-cache/captured-photo.jpg',
      width: 1920,
      height: 1080,
    });
    mockedManipulateAsync.mockImplementation(async (uri, _actions, options) => {
      const ext = options?.format === ImageManipulator.SaveFormat.JPEG ? 'jpg' : 'webp';
      const outUri = uri.replace(/\.[^/.]+$/, '') + `-q${Math.round((options?.compress ?? 1) * 100)}.${ext}`;
      mockFileSystem.__setMockFile(outUri, 300_000);
      return { uri: outUri, width: 1280, height: 720 };
    });
  });

  describe('compressAndOptimizeImage', () => {
    it('resizes landscape images larger than 1920px and matches .webp extension', async () => {
      const uri = 'file:///mock-cache/huge-landscape.PNG';
      mockFileSystem.__setMockFile(uri, 2_000_000);

      const result = await compressAndOptimizeImage(uri, 'My Study Photo.png', {
        width: 4000,
        height: 2000,
      });

      expect(mockedManipulateAsync).toHaveBeenCalledWith(
        uri,
        [{ resize: { width: 1920 } }],
        { compress: 0.85, format: ImageManipulator.SaveFormat.WEBP },
      );
      expect(result.contentType).toBe('image/webp');
      expect(result.filename.endsWith('.webp')).toBe(true);
      expect(result.filename).toBe('My-Study-Photo.webp');
    });

    it('resizes portrait images larger than 1920px by height and skips resize when <= 1920px', async () => {
      const portraitUri = 'file:///mock-cache/portrait.jpg';
      mockFileSystem.__setMockFile(portraitUri, 900_000);

      await compressAndOptimizeImage(portraitUri, 'portrait.jpg', {
        width: 1500,
        height: 3000,
      });
      expect(mockedManipulateAsync).toHaveBeenLastCalledWith(
        portraitUri,
        [{ resize: { height: 1920 } }],
        { compress: 0.85, format: ImageManipulator.SaveFormat.WEBP },
      );

      const smallUri = 'file:///mock-cache/small.jpg';
      mockFileSystem.__setMockFile(smallUri, 400_000);
      await compressAndOptimizeImage(smallUri, 'small.jpg', {
        width: 1200,
        height: 900,
      });
      expect(mockedManipulateAsync).toHaveBeenLastCalledWith(smallUri, [], {
        compress: 0.85,
        format: ImageManipulator.SaveFormat.WEBP,
      });
    });

    it('steps down quality ladder (0.85 -> 0.72 -> 0.6) when file stays above 5MB', async () => {
      const uri = 'file:///mock-cache/dense.jpg';
      mockFileSystem.__setMockFile(uri, 10_000_000);

      mockedManipulateAsync.mockImplementation(async (_u, _a, options) => {
        const quality = options?.compress ?? 0.85;
        const outUri = `file:///mock-cache/dense-${quality}.webp`;
        const size = quality >= 0.72 ? MAX_FINAL_IMAGE_BYTES + 1024 : 2_000_000;
        mockFileSystem.__setMockFile(outUri, size);
        return { uri: outUri, width: 1920, height: 1080 };
      });

      const result = await compressAndOptimizeImage(uri, 'dense.jpg', {
        width: 3000,
        height: 2000,
      });

      expect(mockedManipulateAsync.mock.calls.map((c) => c[2]?.compress)).toEqual([
        0.85,
        0.72,
        0.6,
      ]);
      expect(result.sizeBytes).toBe(2_000_000);
      expect(result.contentType).toBe('image/webp');
      expect(result.filename).toBe('dense.webp');
    });

    it('falls back to JPEG with .jpg extension when WebP manipulation throws', async () => {
      const uri = 'file:///mock-cache/fallback.png';
      mockFileSystem.__setMockFile(uri, 500_000);

      mockedManipulateAsync.mockImplementation(async (_u, _a, options) => {
        if (options?.format === ImageManipulator.SaveFormat.WEBP) {
          throw new Error('WEBP not supported on this device');
        }
        const outUri = 'file:///mock-cache/fallback.jpg';
        mockFileSystem.__setMockFile(outUri, 250_000);
        return { uri: outUri, width: 1080, height: 1080 };
      });

      const result = await compressAndOptimizeImage(uri, 'notes.png', {
        width: 1080,
        height: 1080,
      });

      expect(result.contentType).toBe('image/jpeg');
      expect(result.filename).toBe('notes.jpg');
    });

    it('rejects raw files > 50MB, files still > 5MB after max compression, and missing files', async () => {
      await expect(
        compressAndOptimizeImage('file:///mock-cache/missing.jpg'),
      ).rejects.toThrow(/não encontrado/i);

      const dirUri = 'file:///mock-cache/folder';
      mockFileSystem.__setMockFile(dirUri, 0, true);
      await expect(compressAndOptimizeImage(dirUri)).rejects.toThrow(/não é uma imagem válida/i);

      const rawHugeUri = 'file:///mock-cache/raw-51mb.jpg';
      mockFileSystem.__setMockFile(rawHugeUri, MAX_RAW_IMAGE_BYTES + 1);
      await expect(compressAndOptimizeImage(rawHugeUri)).rejects.toThrow(/50 MB/i);

      const stubbornUri = 'file:///mock-cache/stubborn.jpg';
      mockFileSystem.__setMockFile(stubbornUri, 8_000_000);
      mockedManipulateAsync.mockImplementation(async (_u, _a, options) => {
        const outUri = `file:///mock-cache/stubborn-${options?.compress}.webp`;
        mockFileSystem.__setMockFile(outUri, MAX_FINAL_IMAGE_BYTES + 500);
        return { uri: outUri, width: 1920, height: 1080 };
      });
      await expect(compressAndOptimizeImage(stubbornUri)).rejects.toThrow(/5 MB/i);
    });
  });

  describe('uploadCheckinMedia', () => {
    it('runs exact 3-step presigned upload without Authorization header, emits stages, and returns confirmed .webp storageKey', async () => {
      const localUri = 'file:///mock-cache/checkin.jpg';
      mockFileSystem.__setMockFile(localUri, 800_000);

      const stepOrder: string[] = [];
      const stages: UploadStage[] = [];

      const presigned: UploadUrlResponse = {
        mediaId: 'media-uuid-123',
        storageKey: 'checkins/comm-9/initial-raw.jpg',
        presignedUrl: 'https://s3.studywithus.app/upload/media-uuid-123?sig=abc',
        expiresAt: '2026-12-25T23:59:59.000Z',
        requiredHeaders: {
          'Content-Type': 'image/webp',
          'x-amz-acl': 'private',
        },
      };

      const confirmed: MediaAssetResponse = {
        id: 'media-uuid-123',
        ownerId: 'user-1',
        purpose: 'CHECKIN',
        status: 'READY',
        storageKey: 'checkins/comm-9/final-optimized.webp',
        url: 'https://cdn.studywithus.app/checkins/comm-9/final-optimized.webp',
        detectedMimeType: 'image/webp',
        sizeBytes: 300_000,
      };

      const apiPostSpy = jest.spyOn(api, 'post').mockImplementation(async (url: string) => {
        stepOrder.push(`POST ${url}`);
        if (url === '/uploads') {
          return { data: presigned } as never;
        }
        if (url === '/uploads/media-uuid-123/confirm') {
          return { data: confirmed } as never;
        }
        throw new Error(`Unexpected POST ${url}`);
      });

      mockedUploadAsync.mockImplementation(async (url, _fileUri, options) => {
        stepOrder.push(`PUT ${url}`);
        expect(options?.httpMethod).toBe('PUT');
        expect(options?.uploadType).toBe(FileSystem.FileSystemUploadType.BINARY_CONTENT);
        expect(options?.headers).toEqual(presigned.requiredHeaders);
        expect(options?.headers).not.toHaveProperty('Authorization');
        expect(options?.headers).not.toHaveProperty('authorization');
        return { status: 200, body: '', headers: {}, mimeType: 'image/webp' };
      });

      const asset = await uploadCheckinMedia(localUri, 'comm-9', (stage) => {
        stages.push(stage);
      });

      expect(stepOrder).toEqual([
        'POST /uploads',
        `PUT ${presigned.presignedUrl}`,
        'POST /uploads/media-uuid-123/confirm',
      ]);
      expect(stages).toEqual([
        'compressing',
        'requesting_url',
        'uploading',
        'confirming',
        'done',
      ]);
      expect(apiPostSpy).toHaveBeenNthCalledWith(1, '/uploads', {
        purpose: 'CHECKIN',
        filename: 'checkin.webp',
        contentType: 'image/webp',
        sizeBytes: 300_000,
        targetId: 'comm-9',
      });
      expect(asset.storageKey).toBe('checkins/comm-9/final-optimized.webp');
      expect(asset.storageKey).not.toBe(presigned.storageKey);

      apiPostSpy.mockRestore();
    });

    it('throws when S3 PUT returns non-2xx status', async () => {
      const localUri = 'file:///mock-cache/fail-upload.jpg';
      mockFileSystem.__setMockFile(localUri, 200_000);

      const apiPostSpy = jest.spyOn(api, 'post').mockResolvedValueOnce({
        data: {
          mediaId: 'media-fail',
          storageKey: 'checkins/fail.jpg',
          presignedUrl: 'https://s3.studywithus.app/upload/fail',
          expiresAt: '2026-12-25T23:59:59.000Z',
          requiredHeaders: { 'Content-Type': 'image/webp' },
        },
      } as never);

      mockedUploadAsync.mockResolvedValueOnce({
        status: 403,
        body: 'AccessDenied',
        headers: {},
        mimeType: 'text/plain',
      });

      await expect(uploadCheckinMedia(localUri)).rejects.toThrow(/status 403/i);
      expect(apiPostSpy).toHaveBeenCalledTimes(1);

      apiPostSpy.mockRestore();
    });
  });

  describe('NativeCameraModal', () => {
    it('handles permission request and gallery fallback when camera permission is denied', async () => {
      mockUseCameraPermissions.mockReturnValue([
        { granted: false, canAskAgain: true, status: 'denied', expires: 'never' },
        mockRequestCameraPermission,
      ]);

      const onPhotoSelected = jest.fn();
      const { getByTestId } = renderWithProviders(
        React.createElement(NativeCameraModal, {
          visible: true,
          onClose: jest.fn(),
          onPhotoSelected,
        }),
      );

      fireEvent.press(getByTestId('camera-request-permission-button'));
      expect(mockRequestCameraPermission).toHaveBeenCalledTimes(1);

      mockedRequestMediaLibrary.mockResolvedValueOnce({
        granted: true,
        status: 'granted',
        canAskAgain: true,
        expires: 'never',
      } as never);
      mockedLaunchImageLibrary.mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: 'file:///mock-cache/from-gallery.jpg',
            fileName: 'from-gallery.jpg',
            width: 1200,
            height: 900,
          },
        ],
      } as never);

      fireEvent.press(getByTestId('camera-pick-gallery-fallback'));
      await waitFor(() => {
        expect(onPhotoSelected).toHaveBeenCalledWith(
          'file:///mock-cache/from-gallery.jpg',
          'from-gallery.jpg',
        );
      });
    });

    it('captures a photo, allows retake, and calls onPhotoSelected on use photo', async () => {
      const onPhotoSelected = jest.fn();
      const { getByTestId, queryByTestId } = renderWithProviders(
        React.createElement(NativeCameraModal, {
          visible: true,
          onClose: jest.fn(),
          onPhotoSelected,
        }),
      );

      // Capture photo
      fireEvent.press(getByTestId('camera-shutter-button'));
      await waitFor(() => {
        expect(mockTakePictureAsync).toHaveBeenCalledTimes(1);
        expect(getByTestId('camera-retake-button')).toBeTruthy();
        expect(getByTestId('camera-use-photo-button')).toBeTruthy();
      });

      // Retake returns to live camera view
      fireEvent.press(getByTestId('camera-retake-button'));
      expect(queryByTestId('camera-use-photo-button')).toBeNull();
      expect(getByTestId('camera-shutter-button')).toBeTruthy();

      // Capture again and confirm photo
      fireEvent.press(getByTestId('camera-shutter-button'));
      await waitFor(() => {
        expect(getByTestId('camera-use-photo-button')).toBeTruthy();
      });
      fireEvent.press(getByTestId('camera-use-photo-button'));

      expect(onPhotoSelected).toHaveBeenCalledWith(
        'file:///mock-cache/captured-photo.jpg',
        'captured-photo.jpg',
      );
    });
  });

  describe('ImageLightboxModal', () => {
    it('renders fullscreen image, counter "1 / 2", navigates next/prev, and closes', () => {
      const onClose = jest.fn();
      const imageUrls = [
        'https://cdn.studywithus.app/photo-1.webp',
        'https://cdn.studywithus.app/photo-2.webp',
      ];

      const { getByTestId, getByLabelText } = renderWithProviders(
        React.createElement(ImageLightboxModal, {
          visible: true,
          imageUrls,
          onClose,
        }),
      );

      expect(getByLabelText('Imagem 1 de 2')).toBeTruthy();
      expect(getByTestId('lightbox-counter').props.children).toBe('1 / 2');

      fireEvent.press(getByTestId('lightbox-next-button'));
      expect(getByLabelText('Imagem 2 de 2')).toBeTruthy();
      expect(getByTestId('lightbox-counter').props.children).toBe('2 / 2');

      fireEvent.press(getByTestId('lightbox-prev-button'));
      expect(getByLabelText('Imagem 1 de 2')).toBeTruthy();
      expect(getByTestId('lightbox-counter').props.children).toBe('1 / 2');

      fireEvent.press(getByTestId('lightbox-close-button'));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
