export const API_HEADERS = {
  AUTHORIZATION: 'Authorization',
  TRACE_ID: 'X-Trace-Id',
  IDEMPOTENCY_KEY: 'Idempotency-Key',
  CONTENT_TYPE: 'Content-Type',
} as const;

export const AUTH_EXCLUDED_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/oauth/',
] as const;

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    OAUTH_GOOGLE: '/auth/oauth/google',
    OAUTH_APPLE: '/auth/oauth/apple',
  },
  USERS: {
    ME: '/users/me',
    SEARCH: '/users/search',
    BY_ID: (userId: string) => `/users/${userId}`,
    AVATAR_UPLOAD: '/users/me/avatar/upload',
    BANNER_UPLOAD: '/users/me/banner/upload',
    PASSWORD: '/users/me/password',
    PRIVACY: '/users/me/privacy',
    DEACTIVATE: '/users/me/deactivate',
    DELETE: '/users/me',
    STREAK: '/users/me/streak',
    POINTS: '/users/me/points',
    POINTS_HISTORY: '/users/me/points/history',
    LEVEL: '/users/me/level',
    USER_LEVEL: (userId: string) => `/users/${userId}/level`,
    COSMETICS: '/users/me/cosmetics',
    BADGES: (userId: string) => `/users/${userId}/badges`,
    CHECKINS: (userId: string) => `/users/${userId}/checkins`,
  },
  FOLLOWS: {
    BY_USER: (targetUserId: string) => `/follows/${targetUserId}`,
    STATUS: (targetUserId: string) => `/follows/${targetUserId}/status`,
    PENDING_REQUESTS: '/follows/requests/pending',
    ACCEPT_REQUEST: (requestId: string) => `/follows/requests/${requestId}/accept`,
    REJECT_REQUEST: (requestId: string) => `/follows/requests/${requestId}/reject`,
  },
  ANALYTICS: {
    STUDY_SUMMARY: '/analytics/study-summary',
    HEATMAP: '/analytics/heatmap',
    SUBJECTS: '/analytics/subjects',
  },
  LEAGUES: {
    ME: '/leagues/me',
    POOL: (poolId: string) => `/leagues/pools/${poolId}`,
    HISTORY: '/leagues/me/history',
    DIVISIONS: '/leagues/divisions',
  },
  BADGES: {
    CATALOG: '/badges',
  },
  CHALLENGES: {
    BY_COMMUNITY: (communityId: string) => `/communities/${communityId}/challenges`,
    JOIN: (challengeId: string) => `/challenges/${challengeId}/join`,
    PROGRESS_ME: (challengeId: string) => `/challenges/${challengeId}/progress/me`,
  },
  REPORTS: {
    BASE: '/reports',
    BY_ID: (reportId: string) => `/reports/${reportId}`,
    RESOLVE: (reportId: string) => `/reports/${reportId}/resolve`,
    DISMISS: (reportId: string) => `/reports/${reportId}/dismiss`,
  },
  AUDIT_LOGS: {
    BASE: '/audit-logs',
  },
  FEED: {
    HOME: '/feed',
    COMMUNITY: (communityId: string) => `/communities/${communityId}/feed`,
  },
  CHECKINS: {
    BASE: '/checkins',
    BY_ID: (checkinId: string) => `/checkins/${checkinId}`,
    LIKE: (checkinId: string) => `/checkins/${checkinId}/like`,
    BY_COMMUNITY: (communityId: string) => `/communities/${communityId}/checkins`,
  },
  COMMENTS: {
    BY_CHECKIN: (checkinId: string) => `/checkins/${checkinId}/comments`,
    BY_ID: (commentId: string) => `/comments/${commentId}`,
    LIKE: (commentId: string) => `/comments/${commentId}/like`,
  },
  COMMUNITIES: {
    BASE: '/communities',
    ME: '/communities/me',
    BY_ID: (communityId: string) => `/communities/${communityId}`,
    COVER_UPLOAD: (communityId: string) => `/communities/${communityId}/cover/upload`,
    BANNER_UPLOAD: (communityId: string) => `/communities/${communityId}/banner/upload`,
    MEMBERS: (communityId: string) => `/communities/${communityId}/members`,
    MEMBER_ME: (communityId: string) => `/communities/${communityId}/members/me`,
    MEMBER_BY_ID: (communityId: string, userId: string) => `/communities/${communityId}/members/${userId}`,
    MEMBER_ROLE: (communityId: string, userId: string) => `/communities/${communityId}/members/${userId}/role`,
    JOIN_REQUESTS: (communityId: string) => `/communities/${communityId}/join-requests`,
    JOIN_REQUEST_APPROVE: (communityId: string, requestId: string) =>
      `/communities/${communityId}/join-requests/${requestId}/approve`,
    JOIN_REQUEST_REJECT: (communityId: string, requestId: string) =>
      `/communities/${communityId}/join-requests/${requestId}/reject`,
  },
  NOTIFICATIONS: {
    BASE: '/notifications',
    PREFERENCES: '/notifications/preferences',
    UNREAD_COUNT: '/notifications/unread-count',
    MARK_READ: (notificationId: string) => `/notifications/${notificationId}/read`,
    READ_ALL: '/notifications/read-all',
    DEVICES: '/notifications/devices',
    DEVICE_BY_TOKEN: (token: string) => `/notifications/devices/${encodeURIComponent(token)}`,
  },
  SECURITY: {
    SESSION: '/admin/security/session',
    TWO_FACTOR_SETUP: '/admin/security/2fa/setup',
    TWO_FACTOR_VERIFY: '/admin/security/2fa/verify',
    TWO_FACTOR_DISABLE: '/admin/security/2fa',
  },
  MEDIA: {
    UPLOADS: '/uploads',
    CONFIRM: (mediaId: string) => `/uploads/${mediaId}/confirm`,
  },
  RANKING: {
    BY_COMMUNITY: (communityId: string) => `/communities/${communityId}/ranking`,
    ME: (communityId: string) => `/communities/${communityId}/ranking/me`,
  },
  STREAKS: {
    ME: '/users/me/streak',
    COMMUNITY_ME: (communityId: string) => `/communities/${communityId}/streaks/me`,
    FREE_DAYS: (communityId: string) => `/communities/${communityId}/free-days`,
    FREE_DAY: (communityId: string, dayOfWeek: number) => `/communities/${communityId}/free-days/${dayOfWeek}`,
  },
  POINTS: {
    SUMMARY: '/users/me/points',
    HISTORY: '/users/me/points/history',
  },
  REALTIME: {
    STREAM: '/realtime/stream',
  },
  SUBSCRIPTIONS: {
    ME: '/subscriptions',
    INITIATE: '/subscriptions',
    CANCEL: '/subscriptions/cancel',
    SYNC: '/subscriptions/sync',
  },
} as const;
