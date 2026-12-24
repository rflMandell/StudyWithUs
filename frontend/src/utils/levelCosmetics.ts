import { getAvatarBorderColor } from '@studywithus/shared/utils';

export function getAvatarBorderStyle(borderCode?: string | null): string {
  return `3px solid ${getAvatarBorderColor(borderCode)}`;
}
