import {
  resolveDeepLinkUrl,
  resolveNotificationDeepLink,
} from '@/services/deepLinking';

describe('resolveDeepLinkUrl', () => {
  describe('custom scheme URLs', () => {
    it('resolves posts route', () => {
      expect(resolveDeepLinkUrl('studywithus://posts/123')).toBe('/posts/123');
    });

    it('resolves triple-slash posts route with commentId query param', () => {
      expect(resolveDeepLinkUrl('studywithus:///posts/123?commentId=c9')).toBe(
        '/posts/123?commentId=c9',
      );
    });

    it('resolves user profile route by username', () => {
      expect(resolveDeepLinkUrl('studywithus://u/ana.silva')).toBe('/u/ana.silva');
    });

    it('resolves community route with invite query param', () => {
      expect(resolveDeepLinkUrl('studywithus://communities/c1?invite=XYZ')).toBe(
        '/communities/c1?invite=XYZ',
      );
    });

    it('resolves legacy profile alias route to /u/:identifier', () => {
      expect(resolveDeepLinkUrl('studywithus://profile/u1')).toBe('/u/u1');
    });

    it('resolves security two-factor route with mode query param', () => {
      expect(resolveDeepLinkUrl('studywithus://security/two-factor?mode=recovery')).toBe(
        '/security/two-factor?mode=recovery',
      );
    });

    it('resolves pomodoro route', () => {
      expect(resolveDeepLinkUrl('studywithus://pomodoro')).toBe('/pomodoro');
    });

    it('resolves pomodoro route with communityId and subject query params', () => {
      expect(
        resolveDeepLinkUrl('studywithus://pomodoro?communityId=c1&subject=Calculo%20I'),
      ).toBe('/pomodoro?communityId=c1&subject=Calculo%20I');
    });

    it('resolves checkin route', () => {
      expect(resolveDeepLinkUrl('studywithus://checkin')).toBe('/(tabs)?compose=1');
    });
  });

  describe('universal and app link URLs', () => {
    it('resolves https studywithus.app post URL', () => {
      expect(resolveDeepLinkUrl('https://studywithus.app/posts/abc')).toBe('/posts/abc');
    });

    it('resolves https www.studywithus.app user URL', () => {
      expect(resolveDeepLinkUrl('https://www.studywithus.app/u/rafael')).toBe('/u/rafael');
    });

    it('resolves https studywithus.app community URL with invite param', () => {
      expect(resolveDeepLinkUrl('https://studywithus.app/communities/c2?invite=INV1')).toBe(
        '/communities/c2?invite=INV1',
      );
    });

    it('resolves http localhost post URL for local development', () => {
      expect(resolveDeepLinkUrl('http://localhost:3000/posts/local-1')).toBe(
        '/posts/local-1',
      );
    });

    it('resolves https studywithus.app pomodoro URL with subject and autoStart params', () => {
      expect(
        resolveDeepLinkUrl(
          'https://studywithus.app/pomodoro?subject=Algoritmos&autoStart=1',
        ),
      ).toBe('/pomodoro?subject=Algoritmos&autoStart=1');
    });

    it('resolves https studywithus.app checkin URL with communityId param', () => {
      expect(
        resolveDeepLinkUrl('https://studywithus.app/checkin?communityId=c42'),
      ).toBe('/(tabs)?compose=1&communityId=c42');
    });
  });

  describe('rejections', () => {
    it.each([
      ['empty string', ''],
      ['whitespace only', '   '],
      ['null', null],
      ['undefined', undefined],
      ['unknown host', 'https://evil.com/posts/1'],
      ['javascript scheme', 'javascript:alert(1)'],
      ['tel scheme', 'tel:123'],
      ['mailto scheme', 'mailto:a@b.com'],
      ['insecure http on production host', 'http://studywithus.app/posts/1'],
      ['path traversal with ..', 'studywithus://posts/../admin'],
      ['encoded path traversal', 'https://studywithus.app/u/%2e%2e'],
      ['unknown route', 'https://studywithus.app/admin'],
    ])('rejects %s', (_label, input) => {
      expect(resolveDeepLinkUrl(input)).toBeNull();
    });
  });
});

describe('resolveNotificationDeepLink', () => {
  it('prefers explicit url payload', () => {
    expect(
      resolveNotificationDeepLink({
        url: 'https://studywithus.app/posts/from-url',
        referenceType: 'COMMUNITY',
        referenceId: 'c1',
      }),
    ).toBe('/posts/from-url');
  });

  it('rejects invalid explicit url without falling back', () => {
    expect(
      resolveNotificationDeepLink({
        url: 'https://evil.com/posts/1',
        referenceType: 'COMMUNITY',
        referenceId: 'c1',
      }),
    ).toBeNull();
  });

  it('uses explicit deepLink payload', () => {
    expect(
      resolveNotificationDeepLink({
        deepLink: 'studywithus://communities/c1?invite=INV',
      }),
    ).toBe('/communities/c1?invite=INV');
  });

  it('resolves CHECKIN referenceType', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'CHECKIN',
        referenceId: 'chk-42',
      }),
    ).toBe('/posts/chk-42');
  });

  it('resolves COMMENT referenceType with checkinId', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'COMMENT',
        referenceId: 'cmt-9',
        checkinId: 'chk-77',
      }),
    ).toBe('/posts/chk-77?commentId=cmt-9');
  });

  it('resolves COMMENT referenceType with postId', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'COMMENT',
        referenceId: 'cmt-10',
        postId: 'post-88',
      }),
    ).toBe('/posts/post-88?commentId=cmt-10');
  });

  it('resolves COMMENT referenceType without checkinId or postId', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'COMMENT',
        referenceId: 'fallback-post-1',
      }),
    ).toBe('/posts/fallback-post-1');

    expect(
      resolveNotificationDeepLink({
        referenceType: 'COMMENT',
      }),
    ).toBeNull();
  });

  it('resolves COMMUNITY referenceType', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'COMMUNITY',
        referenceId: 'comm-5',
      }),
    ).toBe('/communities/comm-5');
  });

  it('resolves USER referenceType', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'USER',
        referenceId: 'ana.silva',
      }),
    ).toBe('/u/ana.silva');
  });

  it('resolves FOLLOW_REQUEST referenceType', () => {
    expect(
      resolveNotificationDeepLink({
        referenceType: 'FOLLOW_REQUEST',
      }),
    ).toBe('/(tabs)/profile');
  });

  it.each(['BADGE', 'CHALLENGE', 'LEAGUE_SEASON'])(
    'resolves %s referenceType to home tabs',
    (referenceType) => {
      expect(resolveNotificationDeepLink({ referenceType })).toBe('/(tabs)');
    },
  );

  it('resolves STREAK_RISK notification type to home tabs', () => {
    expect(
      resolveNotificationDeepLink({
        type: 'STREAK_RISK',
      }),
    ).toBe('/(tabs)');
  });

  it('resolves POMODORO_COMPLETE notification type to /pomodoro', () => {
    expect(
      resolveNotificationDeepLink({
        type: 'POMODORO_COMPLETE',
      }),
    ).toBe('/pomodoro');
  });

  it('resolves STUDY_REMINDER notification type to /pomodoro', () => {
    expect(
      resolveNotificationDeepLink({
        type: 'STUDY_REMINDER',
      }),
    ).toBe('/pomodoro');
  });

  it('resolves STREAK_PROTECTION notification type to checkin composer', () => {
    expect(
      resolveNotificationDeepLink({
        type: 'STREAK_PROTECTION',
      }),
    ).toBe('/(tabs)?compose=1');
  });

  it('prefers explicit url over notification type', () => {
    expect(
      resolveNotificationDeepLink({
        url: 'studywithus://checkin?communityId=c99',
        type: 'POMODORO_COMPLETE',
      }),
    ).toBe('/(tabs)?compose=1&communityId=c99');
  });

  it('returns null for empty, nullish, or unknown payloads', () => {
    expect(resolveNotificationDeepLink(null)).toBeNull();
    expect(resolveNotificationDeepLink(undefined)).toBeNull();
    expect(resolveNotificationDeepLink({})).toBeNull();
    expect(
      resolveNotificationDeepLink({
        referenceType: 'UNKNOWN_TYPE',
        referenceId: 'x1',
      }),
    ).toBeNull();
  });
});
