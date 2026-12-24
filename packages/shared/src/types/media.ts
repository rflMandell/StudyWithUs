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
