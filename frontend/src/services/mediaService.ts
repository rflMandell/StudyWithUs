import { api } from './api';

export type MediaPurpose = 'AVATAR' | 'USER_BANNER' | 'CHECKIN' | 'COMMUNITY_COVER' | 'COMMUNITY_BANNER';

export interface UploadUrlResponse {
  mediaId: string;
  storageKey: string;
  presignedUrl: string;
  expiresAt: string;
  requiredHeaders: Record<string, string>;
}

export interface MediaAssetResponse {
  id: string;
  ownerId: string;
  purpose: MediaPurpose;
  status: string;
  storageKey: string;
  thumbnailKey?: string | null;
  url: string;
  thumbnailUrl?: string | null;
  detectedMimeType?: string | null;
  sizeBytes?: number | null;
}

const BASE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const HEIC_IMAGE_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];
const ALLOWED_IMAGE_TYPES = [...BASE_IMAGE_TYPES, ...HEIC_IMAGE_TYPES];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_RAW_IMAGE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB safety cap before resize/compression
const MAX_IMAGE_DIMENSION = 1920;
const WEBP_QUALITY_STEPS = [0.85, 0.72, 0.6];
const JPEG_FALLBACK_QUALITY_STEPS = [0.85, 0.72, 0.6];

function getNormalizedMimeType(file: File): string {
  return (file.type || '').toLowerCase().trim();
}

function isHeicFile(file: File): boolean {
  const mime = getNormalizedMimeType(file);
  if (HEIC_IMAGE_TYPES.includes(mime)) {
    return true;
  }
  return !mime && /\.(heic|heif)$/i.test(file.name);
}

function replaceExtension(filename: string, ext: string): string {
  const lastDot = filename.lastIndexOf('.');
  const baseName = lastDot > 0 ? filename.slice(0, lastDot) : filename;
  return `${baseName}.${ext}`;
}

function toWebpFilename(filename: string): string {
  return replaceExtension(filename, 'webp');
}

function calculateTargetDimensions(
  width: number,
  height: number
): { width: number; height: number; resized: boolean } {
  const maxDim = Math.max(width, height);
  if (maxDim <= MAX_IMAGE_DIMENSION || maxDim <= 0) {
    return { width, height, resized: false };
  }
  const scale = MAX_IMAGE_DIMENSION / maxDim;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

async function encodeWithQualitySteps(
  canvas: HTMLCanvasElement,
  mimeType: string,
  qualitySteps: number[]
): Promise<Blob | null> {
  let latestBlob: Blob | null = null;
  for (const quality of qualitySteps) {
    const blob = await canvasToBlob(canvas, mimeType, quality);
    if (!blob) {
      return null;
    }
    latestBlob = blob;
    if (blob.type !== mimeType || blob.size <= MAX_IMAGE_SIZE_BYTES) {
      return blob;
    }
  }
  return latestBlob;
}

interface DecodedImage {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, targetWidth: number, targetHeight: number) => void;
  close: () => void;
}

function decodeWithImgElement(file: File): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, targetWidth, targetHeight) => ctx.drawImage(img, 0, 0, targetWidth, targetHeight),
        close: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível decodificar a imagem para conversão em WebP.'));
    };
    img.src = url;
  });
}

async function decodeImage(file: File): Promise<DecodedImage> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, targetWidth, targetHeight) => ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight),
        close: () => bitmap.close(),
      };
    }

    return await decodeWithImgElement(file);
  } catch {
    if (isHeicFile(file)) {
      throw new Error(
        'Este navegador não conseguiu decodificar a imagem HEIC/HEIF nativamente. Converta para JPEG ou PNG e tente novamente.'
      );
    }
    throw new Error('Não foi possível decodificar a imagem para conversão em WebP.');
  }
}

export const mediaService = {
  validateImageFile(file: File): void {
    const mime = getNormalizedMimeType(file);
    const supported = ALLOWED_IMAGE_TYPES.includes(mime) || isHeicFile(file);
    if (!supported) {
      throw new Error('Formato inválido. Anexe uma imagem JPEG, PNG, WebP ou HEIC.');
    }
    if (file.size <= 0) {
      throw new Error('O arquivo de imagem está vazio.');
    }
    if (file.size > MAX_RAW_IMAGE_SIZE_BYTES) {
      throw new Error('A imagem excede o tamanho máximo suportado de 50 MB.');
    }
  },

  async convertToWebP(file: File): Promise<File> {
    this.validateImageFile(file);

    const mime = getNormalizedMimeType(file);
    if (mime === 'image/webp' && file.size <= MAX_IMAGE_SIZE_BYTES) {
      const normalizedName = toWebpFilename(file.name);
      if (file.name === normalizedName) {
        return file;
      }
      return new File([file], normalizedName, {
        type: 'image/webp',
        lastModified: file.lastModified,
      });
    }

    const decoded = await decodeImage(file);
    try {
      const { width: targetWidth, height: targetHeight, resized } = calculateTargetDimensions(
        decoded.width,
        decoded.height
      );

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Contexto 2D indisponível para converter a imagem em WebP.');
      }

      decoded.draw(ctx, targetWidth, targetHeight);

      const blob = await encodeWithQualitySteps(canvas, 'image/webp', WEBP_QUALITY_STEPS);
      if (!blob) {
        throw new Error('Falha ao converter a imagem para o formato WebP.');
      }

      if (blob.type === 'image/webp') {
        if (blob.size <= 0 || blob.size > MAX_IMAGE_SIZE_BYTES) {
          throw new Error('A imagem convertida para WebP excede o limite de 5 MB.');
        }

        return new File([blob], toWebpFilename(file.name), {
          type: 'image/webp',
          lastModified: Date.now(),
        });
      }

      // Safari fallback when canvas.toBlob('image/webp') does not produce image/webp
      if ((mime === 'image/jpeg' || mime === 'image/png') && file.size <= MAX_IMAGE_SIZE_BYTES && !resized) {
        return file;
      }

      const jpegBlob = await encodeWithQualitySteps(canvas, 'image/jpeg', JPEG_FALLBACK_QUALITY_STEPS);
      if (!jpegBlob) {
        throw new Error('Falha ao comprimir a imagem para JPEG.');
      }
      if (jpegBlob.size <= 0 || jpegBlob.size > MAX_IMAGE_SIZE_BYTES) {
        throw new Error('A imagem comprimida excede o limite de 5 MB.');
      }

      return new File([jpegBlob], replaceExtension(file.name, 'jpg'), {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
    } finally {
      decoded.close();
    }
  },

  async uploadImage(file: File, purpose: MediaPurpose, targetId?: string): Promise<MediaAssetResponse> {
    const webpFile = await this.convertToWebP(file);

    const { data: presigned } = await api.post<UploadUrlResponse>('/uploads', {
      purpose,
      filename: webpFile.name,
      contentType: webpFile.type,
      sizeBytes: webpFile.size,
      targetId,
    });

    const uploadResponse = await fetch(presigned.presignedUrl, {
      method: 'PUT',
      headers: presigned.requiredHeaders || { 'Content-Type': webpFile.type },
      body: webpFile,
    });

    if (!uploadResponse.ok) {
      throw new Error('Falha ao enviar a imagem para o armazenamento S3.');
    }

    const { data: confirmed } = await api.post<MediaAssetResponse>(`/uploads/${presigned.mediaId}/confirm`);
    return confirmed;
  },
};
