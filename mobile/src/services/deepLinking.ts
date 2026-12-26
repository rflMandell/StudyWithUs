export const SUPPORTED_DEEP_LINK_HOSTS = [
  'studywithus.app',
  'www.studywithus.app',
  'studywithus.com',
  'www.studywithus.com',
  'localhost',
] as const;

const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z\d+\-.]*):/;
function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}
const TRAVERSAL_IN_PATH_PATTERN = /(?:^|\/)\.\.(?:\/|$)|%2e%2e/i;

function isSupportedHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/:\d+$/, '');
  return (SUPPORTED_DEEP_LINK_HOSTS as readonly string[]).includes(normalized);
}

function normalizeSegment(rawSegment: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return null;
  }

  const trimmed = decoded.trim();
  if (
    trimmed.length === 0 ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    hasControlChars(trimmed)
  ) {
    return null;
  }

  return decoded;
}

function normalizeQueryValue(rawValue: string | null): string | null {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const trimmed = rawValue.trim();
  if (trimmed.length === 0 || hasControlChars(trimmed)) {
    return null;
  }
  return trimmed;
}

function readNotificationString(
  data: Record<string, unknown>,
  key: string,
): string | null {
  const value = data[key];
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || hasControlChars(trimmed)) {
    return null;
  }
  return trimmed;
}

function readNotificationParam(
  data: Record<string, unknown>,
  key: string,
): string | null {
  const value = readNotificationString(data, key);
  return value ? normalizeSegment(value) : null;
}

export function resolveDeepLinkUrl(rawUrl: string | null | undefined): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.includes('\\') ||
    hasControlChars(trimmed)
  ) {
    return null;
  }

  const schemeMatch = SCHEME_PATTERN.exec(trimmed);
  if (!schemeMatch) {
    return null;
  }

  const rawScheme = schemeMatch[1].toLowerCase();
  if (rawScheme !== 'studywithus' && rawScheme !== 'https' && rawScheme !== 'http') {
    return null;
  }

  const beforeQuery = trimmed.split(/[?#]/, 1)[0] ?? '';
  if (TRAVERSAL_IN_PATH_PATTERN.test(beforeQuery)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase().replace(/:\d+$/, '');

  if (protocol === 'https:') {
    if (!isSupportedHost(hostname)) {
      return null;
    }
  } else if (protocol === 'http:') {
    if (hostname !== 'localhost') {
      return null;
    }
  } else if (protocol !== 'studywithus:') {
    return null;
  }

  const pathSegments = parsed.pathname.split('/').filter(Boolean);
  const segments =
    protocol === 'studywithus:' && hostname.length > 0 && !isSupportedHost(hostname)
      ? [hostname, ...pathSegments]
      : pathSegments;

  if (segments.length === 1) {
    const single = segments[0].toLowerCase();
    if (single === 'explore') {
      return '/explore';
    }
    if (single === 'notifications') {
      return '/notifications';
    }
    if (single === 'analytics') {
      return '/analytics';
    }
    if (single === 'gamification') {
      return '/(tabs)/gamification';
    }
    if (single === 'pomodoro') {
      const params: string[] = [];
      const communityId = normalizeQueryValue(parsed.searchParams.get('communityId'));
      if (communityId) {
        params.push(`communityId=${encodeURIComponent(communityId)}`);
      }
      const subject = normalizeQueryValue(parsed.searchParams.get('subject'));
      if (subject) {
        params.push(`subject=${encodeURIComponent(subject)}`);
      }
      const autoStart = normalizeQueryValue(parsed.searchParams.get('autoStart'));
      if (autoStart) {
        params.push(`autoStart=${encodeURIComponent(autoStart)}`);
      }
      return params.length > 0 ? `/pomodoro?${params.join('&')}` : '/pomodoro';
    }
    if (single === 'checkin') {
      const communityId = normalizeQueryValue(parsed.searchParams.get('communityId'));
      return communityId
        ? `/(tabs)?compose=1&communityId=${encodeURIComponent(communityId)}`
        : '/(tabs)?compose=1';
    }
    if (single === 'paywall' || single === 'premium') {
      const source = normalizeQueryValue(parsed.searchParams.get('source'));
      return source ? `/paywall?source=${encodeURIComponent(source)}` : '/paywall';
    }
    return null;
  }

  if (segments.length !== 2) {
    return null;
  }

  const head = segments[0].toLowerCase();
  const tail = segments[1];

  if (head === 'posts') {
    const postId = normalizeSegment(tail);
    if (!postId) {
      return null;
    }
    const commentId = normalizeQueryValue(parsed.searchParams.get('commentId'));
    const base = `/posts/${encodeURIComponent(postId)}`;
    return commentId ? `${base}?commentId=${encodeURIComponent(commentId)}` : base;
  }

  if (head === 'u' || head === 'profile') {
    const identifier = normalizeSegment(tail);
    if (!identifier) {
      return null;
    }
    return `/u/${encodeURIComponent(identifier)}`;
  }

  if (head === 'communities') {
    const communityId = normalizeSegment(tail);
    if (!communityId) {
      return null;
    }
    const invite = normalizeQueryValue(parsed.searchParams.get('invite'));
    const base = `/communities/${encodeURIComponent(communityId)}`;
    return invite ? `${base}?invite=${encodeURIComponent(invite)}` : base;
  }

  if (head === 'security' && tail.toLowerCase() === 'two-factor') {
    const mode = normalizeQueryValue(parsed.searchParams.get('mode'));
    return mode
      ? `/security/two-factor?mode=${encodeURIComponent(mode)}`
      : '/security/two-factor';
  }

  return null;
}

export function resolveNotificationDeepLink(
  data: Record<string, unknown> | null | undefined,
): string | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  if (typeof data.url === 'string') {
    return resolveDeepLinkUrl(data.url);
  }

  if (typeof data.deepLink === 'string') {
    return resolveDeepLinkUrl(data.deepLink);
  }

  const referenceType = readNotificationString(data, 'referenceType')?.toUpperCase() ?? null;
  const referenceId = readNotificationParam(data, 'referenceId');
  const checkinId = readNotificationParam(data, 'checkinId');
  const postId = readNotificationParam(data, 'postId');
  const type = readNotificationString(data, 'type')?.toUpperCase() ?? null;

  if (referenceType === 'CHECKIN' && referenceId) {
    return `/posts/${encodeURIComponent(referenceId)}`;
  }

  if (referenceType === 'COMMENT') {
    const targetPostId = checkinId ?? postId;
    if (targetPostId && referenceId) {
      return `/posts/${encodeURIComponent(targetPostId)}?commentId=${encodeURIComponent(referenceId)}`;
    }
    if (referenceId) {
      return `/posts/${encodeURIComponent(referenceId)}`;
    }
    return null;
  }

  if (referenceType === 'COMMUNITY' && referenceId) {
    return `/communities/${encodeURIComponent(referenceId)}`;
  }

  if (referenceType === 'USER' && referenceId) {
    return `/u/${encodeURIComponent(referenceId)}`;
  }

  if (referenceType === 'FOLLOW_REQUEST') {
    return '/(tabs)/profile';
  }

  if (
    referenceType === 'BADGE' ||
    referenceType === 'CHALLENGE' ||
    referenceType === 'LEAGUE_SEASON'
  ) {
    return '/(tabs)';
  }

  if (type === 'STREAK_RISK') {
    return '/(tabs)';
  }

  if (type === 'POMODORO_COMPLETE' || type === 'STUDY_REMINDER') {
    return '/pomodoro';
  }

  if (type === 'STREAK_PROTECTION') {
    return '/(tabs)?compose=1';
  }

  if (type === 'SUBSCRIPTION_EXPIRING' || type === 'BILLING_ISSUE') {
    return '/paywall?source=settings';
  }

  return null;
}
