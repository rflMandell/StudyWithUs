import { useCallback, useEffect, useRef } from 'react';
import { type Href, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@/context/AuthContext';
import {
  resolveDeepLinkUrl,
  resolveNotificationDeepLink,
} from '@/services/deepLinking';

export function useDeepLinkHandler(): void {
  const router = useRouter();
  const { status, needsOnboarding, setPendingDeepLink } = useAuth();

  const handledUrlsRef = useRef<Set<string>>(new Set());
  const handledNotificationIdsRef = useRef<Set<string>>(new Set());

  const statusRef = useRef(status);
  const needsOnboardingRef = useRef(needsOnboarding);
  const setPendingDeepLinkRef = useRef(setPendingDeepLink);

  statusRef.current = status;
  needsOnboardingRef.current = needsOnboarding;
  setPendingDeepLinkRef.current = setPendingDeepLink;

  const navigateToRoute = useCallback(
    (route: string) => {
      if (statusRef.current === 'authenticated' && !needsOnboardingRef.current) {
        router.push(route as Href);
      } else {
        setPendingDeepLinkRef.current(route);
      }
    },
    [router],
  );

  const handleUrl = useCallback(
    (url: string) => {
      if (!url || handledUrlsRef.current.has(url)) {
        return;
      }
      handledUrlsRef.current.add(url);

      const route = resolveDeepLinkUrl(url);
      if (route) {
        navigateToRoute(route);
      }
    },
    [navigateToRoute],
  );

  const handleNotificationResponse = useCallback(
    (response: Notifications.NotificationResponse) => {
      const identifier = response.notification.request.identifier;
      if (!identifier || handledNotificationIdsRef.current.has(identifier)) {
        return;
      }
      handledNotificationIdsRef.current.add(identifier);

      const rawData: unknown = response.notification.request.content.data;
      const payload =
        rawData !== null && typeof rawData === 'object'
          ? (rawData as Record<string, unknown>)
          : null;

      const route = resolveNotificationDeepLink(payload);
      if (route) {
        navigateToRoute(route);
      }
    },
    [navigateToRoute],
  );

  useEffect(() => {
    let cancelled = false;

    try {
      Linking.getInitialURL()
        .then((url) => {
          if (!cancelled && url) {
            handleUrl(url);
          }
        })
        .catch(() => undefined);
    } catch {
      // Ignore environments where initial URL lookup is unavailable (e.g. web/tests).
    }

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleUrl(url);
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [handleUrl]);

  useEffect(() => {
    let cancelled = false;

    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (!cancelled && response) {
            handleNotificationResponse(response);
          }
        })
        .catch(() => undefined);
    } catch {
      // Ignore environments where notifications are unavailable (e.g. web/unconfigured native).
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        handleNotificationResponse(response);
      },
    );

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [handleNotificationResponse]);
}
