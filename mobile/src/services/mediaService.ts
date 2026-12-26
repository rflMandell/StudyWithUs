import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  MediaAssetResponse,
  MediaPurpose,
  UploadUrlResponse,
} from '@studywithus/shared/types';

import { api } from '@/services/api';

export const MAX_RAW_IMAGE_BYTES = 50 * 1024 * 1024;
export const MAX_FINAL_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 1920;

const UNKNOWN_DIMENSION_RESIZE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const QUALITY_LADDER = [0.85, 0.72, 0.6] as const;
const DEFAULT_BASE_FILENAME = 'checkin-photo';

export type UploadStage =
  | 'compressing'
  | 'requesting_url'
  | 'uploading'
  | 'confirming'
  | 'done';

export interface OptimizedImage {
  uri: string;
  filename: string;
  contentType: 'image/webp' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  width: number;
  height: number;
}

export interface KnownImageDimensions {
  width?: number;
  height?: number;
}

function getExtensionForContentType(contentType: OptimizedImage['contentType']): string {
  switch (contentType) {
    case 'image/webp':
      return '.webp';
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
  }
}

function normalizeFilename(
  rawFilename: string | undefined,
  contentType: OptimizedImage['contentType'],
): string {
  const extension = getExtensionForContentType(contentType);
  const withoutQuery = (rawFilename ?? '').split(/[?#]/)[0] ?? '';
  const basename = withoutQuery.split(/[/\\]/).pop() ?? '';
  const withoutExtension = basename.replace(/\.[^.]+$/, '');
  const sanitized = withoutExtension
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 64);

  const base = sanitized.length > 0 ? sanitized : DEFAULT_BASE_FILENAME;
  return `${base}${extension}`;
}

function resolveResizeActions(
  knownDimensions: KnownImageDimensions | undefined,
  rawSizeBytes: number,
): ImageManipulator.Action[] {
  const width = knownDimensions?.width;
  const height = knownDimensions?.height;

  if (typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0) {
    if (width <= MAX_IMAGE_DIMENSION && height <= MAX_IMAGE_DIMENSION) {
      return [];
    }
    return width >= height
      ? [{ resize: { width: MAX_IMAGE_DIMENSION } }]
      : [{ resize: { height: MAX_IMAGE_DIMENSION } }];
  }

  if (typeof width === 'number' && width > MAX_IMAGE_DIMENSION) {
    return [{ resize: { width: MAX_IMAGE_DIMENSION } }];
  }

  if (typeof height === 'number' && height > MAX_IMAGE_DIMENSION) {
    return [{ resize: { height: MAX_IMAGE_DIMENSION } }];
  }

  if (rawSizeBytes > UNKNOWN_DIMENSION_RESIZE_THRESHOLD_BYTES) {
    return [{ resize: { width: MAX_IMAGE_DIMENSION } }];
  }

  return [];
}

async function runCompressionLadder(
  uri: string,
  actions: ImageManipulator.Action[],
  format: ImageManipulator.SaveFormat,
  contentType: 'image/webp' | 'image/jpeg',
  preferredFilename: string | undefined,
): Promise<OptimizedImage> {
  const filename = normalizeFilename(preferredFilename, contentType);
  let lastAttempt: OptimizedImage | null = null;

  for (const quality of QUALITY_LADDER) {
    const manipulated = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: quality,
      format,
    });
    const outputInfo = await FileSystem.getInfoAsync(manipulated.uri);
    if (!outputInfo.exists) {
      throw new Error('Falha ao acessar a imagem otimizada.');
    }

    const sizeBytes = typeof outputInfo.size === 'number' ? outputInfo.size : 0;
    const candidate: OptimizedImage = {
      uri: manipulated.uri,
      filename,
      contentType,
      sizeBytes,
      width: manipulated.width,
      height: manipulated.height,
    };

    lastAttempt = candidate;
    if (sizeBytes <= MAX_FINAL_IMAGE_BYTES) {
      return candidate;
    }
  }

  if (!lastAttempt) {
    throw new Error('Não foi possível comprimir a imagem.');
  }
  return lastAttempt;
}

export async function compressAndOptimizeImage(
  uri: string,
  preferredFilename?: string,
  knownDimensions?: KnownImageDimensions,
): Promise<OptimizedImage> {
  const rawInfo = await FileSystem.getInfoAsync(uri);
  if (!rawInfo.exists) {
    throw new Error('Arquivo de imagem não encontrado.');
  }
  if (rawInfo.isDirectory) {
    throw new Error('O arquivo selecionado não é uma imagem válida.');
  }

  const rawSizeBytes = typeof rawInfo.size === 'number' ? rawInfo.size : 0;
  if (rawSizeBytes > MAX_RAW_IMAGE_BYTES) {
    throw new Error('A imagem selecionada excede o limite máximo de 50 MB.');
  }

  const actions = resolveResizeActions(knownDimensions, rawSizeBytes);
  const candidateName = preferredFilename ?? uri;

  let optimized: OptimizedImage;
  try {
    optimized = await runCompressionLadder(
      uri,
      actions,
      ImageManipulator.SaveFormat.WEBP,
      'image/webp',
      candidateName,
    );
  } catch {
    optimized = await runCompressionLadder(
      uri,
      actions,
      ImageManipulator.SaveFormat.JPEG,
      'image/jpeg',
      candidateName,
    );
  }

  if (optimized.sizeBytes > MAX_FINAL_IMAGE_BYTES) {
    throw new Error('A imagem continua maior que 5 MB mesmo após compressão.');
  }

  return optimized;
}

export async function uploadMediaAsset(
  localUri: string,
  purpose: MediaPurpose,
  targetId?: string | null,
  onStageChange?: (stage: UploadStage) => void,
): Promise<MediaAssetResponse> {
  onStageChange?.('compressing');
  const optimized = await compressAndOptimizeImage(localUri);

  onStageChange?.('requesting_url');
  const { data: presigned } = await api.post<UploadUrlResponse>(
    API_ENDPOINTS.MEDIA.UPLOADS,
    {
      purpose,
      filename: optimized.filename,
      contentType: optimized.contentType,
      sizeBytes: optimized.sizeBytes,
      ...(targetId ? { targetId } : {}),
    },
  );

  onStageChange?.('uploading');
  const headers =
    presigned.requiredHeaders && Object.keys(presigned.requiredHeaders).length > 0
      ? presigned.requiredHeaders
      : { 'Content-Type': optimized.contentType };

  const uploadResult = await FileSystem.uploadAsync(presigned.presignedUrl, optimized.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });

  if (uploadResult.status < 200 || uploadResult.status >= 300) {
    throw new Error(
      `Falha ao enviar a imagem para o armazenamento (status ${uploadResult.status}).`,
    );
  }

  onStageChange?.('confirming');
  const { data: confirmedAsset } = await api.post<MediaAssetResponse>(
    API_ENDPOINTS.MEDIA.CONFIRM(presigned.mediaId),
  );

  onStageChange?.('done');
  return confirmedAsset;
}

export async function uploadCheckinMedia(
  localUri: string,
  communityId?: string | null,
  onStageChange?: (stage: UploadStage) => void,
): Promise<MediaAssetResponse> {
  return uploadMediaAsset(localUri, 'CHECKIN', communityId, onStageChange);
}
