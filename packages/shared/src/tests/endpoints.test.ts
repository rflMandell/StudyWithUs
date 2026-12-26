import { describe, expect, it } from 'vitest';
import { API_ENDPOINTS, API_HEADERS, AUTH_EXCLUDED_REFRESH_PATHS } from '../api/endpoints';

describe('API_ENDPOINTS', () => {
  it('encodes special characters in NOTIFICATIONS.DEVICE_BY_TOKEN', () => {
    const rawToken = 'fcm/token+abc?version=1&x=2';
    expect(API_ENDPOINTS.NOTIFICATIONS.DEVICE_BY_TOKEN(rawToken)).toBe(
      `/notifications/devices/${encodeURIComponent(rawToken)}`
    );
    expect(API_ENDPOINTS.NOTIFICATIONS.DEVICE_BY_TOKEN(rawToken)).toBe(
      '/notifications/devices/fcm%2Ftoken%2Babc%3Fversion%3D1%26x%3D2'
    );
    expect(API_ENDPOINTS.NOTIFICATIONS.DEVICES).toBe('/notifications/devices');
    expect(API_ENDPOINTS.NOTIFICATIONS.MARK_READ('notif-42')).toBe('/notifications/notif-42/read');
  });

  it('builds STREAKS dynamic endpoints including FREE_DAY', () => {
    expect(API_ENDPOINTS.STREAKS.ME).toBe('/users/me/streak');
    expect(API_ENDPOINTS.STREAKS.COMMUNITY_ME('comm-1')).toBe('/communities/comm-1/streaks/me');
    expect(API_ENDPOINTS.STREAKS.FREE_DAYS('comm-1')).toBe('/communities/comm-1/free-days');
    expect(API_ENDPOINTS.STREAKS.FREE_DAY('comm-1', 0)).toBe('/communities/comm-1/free-days/0');
    expect(API_ENDPOINTS.STREAKS.FREE_DAY('comm-1', 6)).toBe('/communities/comm-1/free-days/6');
  });

  it('builds COMMUNITIES join request approval/rejection and member endpoints', () => {
    expect(API_ENDPOINTS.COMMUNITIES.JOIN_REQUESTS('comm-1')).toBe(
      '/communities/comm-1/join-requests'
    );
    expect(API_ENDPOINTS.COMMUNITIES.JOIN_REQUEST_APPROVE('comm-1', 'req-9')).toBe(
      '/communities/comm-1/join-requests/req-9/approve'
    );
    expect(API_ENDPOINTS.COMMUNITIES.JOIN_REQUEST_REJECT('comm-1', 'req-9')).toBe(
      '/communities/comm-1/join-requests/req-9/reject'
    );
    expect(API_ENDPOINTS.COMMUNITIES.MEMBER_BY_ID('comm-1', 'user-2')).toBe(
      '/communities/comm-1/members/user-2'
    );
    expect(API_ENDPOINTS.COMMUNITIES.MEMBER_ROLE('comm-1', 'user-2')).toBe(
      '/communities/comm-1/members/user-2/role'
    );
    expect(API_ENDPOINTS.COMMUNITIES.COVER_UPLOAD('comm-1')).toBe(
      '/communities/comm-1/cover/upload'
    );
    expect(API_ENDPOINTS.COMMUNITIES.BANNER_UPLOAD('comm-1')).toBe(
      '/communities/comm-1/banner/upload'
    );
  });

  it('exposes expected SUBSCRIPTIONS endpoints', () => {
    expect(API_ENDPOINTS.SUBSCRIPTIONS).toEqual({
      ME: '/subscriptions',
      INITIATE: '/subscriptions',
      CANCEL: '/subscriptions/cancel',
      SYNC: '/subscriptions/sync',
    });
  });

  it('builds CHECKINS static and dynamic endpoints', () => {
    expect(API_ENDPOINTS.CHECKINS.BASE).toBe('/checkins');
    expect(API_ENDPOINTS.CHECKINS.BY_ID('chk-1')).toBe('/checkins/chk-1');
    expect(API_ENDPOINTS.CHECKINS.LIKE('chk-1')).toBe('/checkins/chk-1/like');
    expect(API_ENDPOINTS.CHECKINS.BY_COMMUNITY('comm-7')).toBe('/communities/comm-7/checkins');
  });

  it('builds remaining dynamic resource endpoints consistently', () => {
    expect(API_ENDPOINTS.USERS.BY_ID('u-1')).toBe('/users/u-1');
    expect(API_ENDPOINTS.USERS.USER_LEVEL('u-1')).toBe('/users/u-1/level');
    expect(API_ENDPOINTS.USERS.BADGES('u-1')).toBe('/users/u-1/badges');
    expect(API_ENDPOINTS.USERS.CHECKINS('u-1')).toBe('/users/u-1/checkins');

    expect(API_ENDPOINTS.FOLLOWS.BY_USER('u-2')).toBe('/follows/u-2');
    expect(API_ENDPOINTS.FOLLOWS.STATUS('u-2')).toBe('/follows/u-2/status');
    expect(API_ENDPOINTS.FOLLOWS.ACCEPT_REQUEST('r-1')).toBe('/follows/requests/r-1/accept');
    expect(API_ENDPOINTS.FOLLOWS.REJECT_REQUEST('r-1')).toBe('/follows/requests/r-1/reject');

    expect(API_ENDPOINTS.COMMENTS.BY_CHECKIN('chk-1')).toBe('/checkins/chk-1/comments');
    expect(API_ENDPOINTS.COMMENTS.BY_ID('cmt-1')).toBe('/comments/cmt-1');
    expect(API_ENDPOINTS.COMMENTS.LIKE('cmt-1')).toBe('/comments/cmt-1/like');

    expect(API_ENDPOINTS.LEAGUES.POOL('pool-3')).toBe('/leagues/pools/pool-3');
    expect(API_ENDPOINTS.CHALLENGES.BY_COMMUNITY('comm-1')).toBe('/communities/comm-1/challenges');
    expect(API_ENDPOINTS.CHALLENGES.JOIN('ch-1')).toBe('/challenges/ch-1/join');
    expect(API_ENDPOINTS.CHALLENGES.PROGRESS_ME('ch-1')).toBe('/challenges/ch-1/progress/me');

    expect(API_ENDPOINTS.REPORTS.BY_ID('rep-1')).toBe('/reports/rep-1');
    expect(API_ENDPOINTS.REPORTS.RESOLVE('rep-1')).toBe('/reports/rep-1/resolve');
    expect(API_ENDPOINTS.REPORTS.DISMISS('rep-1')).toBe('/reports/rep-1/dismiss');

    expect(API_ENDPOINTS.FEED.COMMUNITY('comm-1')).toBe('/communities/comm-1/feed');
    expect(API_ENDPOINTS.MEDIA.CONFIRM('med-1')).toBe('/uploads/med-1/confirm');
    expect(API_ENDPOINTS.RANKING.BY_COMMUNITY('comm-1')).toBe('/communities/comm-1/ranking');
    expect(API_ENDPOINTS.RANKING.ME('comm-1')).toBe('/communities/comm-1/ranking/me');

    expect(API_HEADERS.TRACE_ID).toBe('X-Trace-Id');
    expect(AUTH_EXCLUDED_REFRESH_PATHS).toContain('/auth/oauth/');
  });
});
