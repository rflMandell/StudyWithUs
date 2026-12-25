import * as FileSystem from 'expo-file-system';
import { generateUUID } from '@studywithus/shared/utils';

export const OFFLINE_MEDIA_DIR = `${
  FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? 'file:///offline/'
}offline-media/`;

function normalizeExtension(raw?: string | null): string {
  if (!raw) {
    return '';
  }
  const cleaned = raw.split('?')[0]?.split('#')[0]?.replace(/^\.+/, '').trim().toLowerCase() ?? '';
  return /^[a-z0-9]{1,10}$/.test(cleaned) ? cleaned : '';
}

function resolveExtension(sourceUri: string, extension?: string): string {
  const explicit = normalizeExtension(extension);
  if (explicit) {
    return explicit;
  }

  const sanitizedUri = sourceUri.split('?')[0]?.split('#')[0] ?? '';
  const lastSegment = sanitizedUri.split('/').pop() ?? '';
  const dotIndex = lastSegment.lastIndexOf('.');
  if (dotIndex > 0 && dotIndex < lastSegment.length - 1) {
    const inferred = normalizeExtension(lastSegment.slice(dotIndex + 1));
    if (inferred) {
      return inferred;
    }
  }

  return 'jpg';
}

function isAlreadyExistsError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /already exists|eexist/i.test(message);
}

export async function persistLocalMedia(
  sourceUri: string,
  extension?: string
): Promise<string> {
  try {
    await FileSystem.makeDirectoryAsync(OFFLINE_MEDIA_DIR, { intermediates: true });
  } catch (error) {
    if (!isAlreadyExistsError(error)) {
      throw error;
    }
  }

  const resolvedExt = resolveExtension(sourceUri, extension);
  const destUri = `${OFFLINE_MEDIA_DIR}${generateUUID()}.${resolvedExt}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

export async function ensureLocalMediaExists(localUri: string): Promise<boolean> {
  if (!localUri) {
    return false;
  }
  try {
    const info = await FileSystem.getInfoAsync(localUri);
    return Boolean(info.exists);
  } catch {
    return false;
  }
}

export async function removeLocalMedia(localUri: string): Promise<void> {
  if (!localUri) {
    return;
  }
  try {
    await FileSystem.deleteAsync(localUri, { idempotent: true });
  } catch {
    // Cleanup failures should not break offline queue publishing.
  }
}
