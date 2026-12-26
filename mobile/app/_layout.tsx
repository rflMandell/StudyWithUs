import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type Href, Stack, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricLockScreen } from '@/components/BiometricLockScreen';
import { Text } from '@/components/ui';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { BiometricProvider, useBiometric } from '@/context/BiometricContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { OfflineSyncProvider } from '@/context/OfflineSyncContext';
import { PomodoroProvider } from '@/context/PomodoroContext';
import { SubscriptionProvider } from '@/context/SubscriptionContext';
import { useDeepLinkHandler } from '@/hooks/useDeepLinkHandler';
import { setupQueryNetworkManagers } from '@/services/networkService';
import { createAppQueryClient, queryPersister } from '@/storage/localStorage';
import { ThemeProvider, useAppFonts, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  useDeepLinkHandler();

  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, colors, spacing } = useTheme();
  const {
    user,
    status,
    isAuthenticated,
    needsOnboarding,
    pendingDeepLink,
    logout,
    setPendingDeepLink,
    consumePendingDeepLink,
  } = useAuth();
  const biometric = useBiometric();

  useEffect(() => {
    if (status === 'loading') {
      return;
    }

    const routeSegments = segments as readonly string[];
    const firstSegment = routeSegments[0];
    const inAuthGroup = firstSegment === '(auth)';
    const inSecurityRoute = firstSegment === 'security';
    const isProtectedDeepLink =
      pathname.startsWith('/posts/') ||
      pathname.startsWith('/u/') ||
      pathname.startsWith('/communities/') ||
      pathname === '/explore' ||
      pathname === '/notifications' ||
      pathname === '/analytics' ||
      pathname === '/gamification' ||
      pathname === '/pomodoro' ||
      pathname === '/paywall' ||
      pathname === '/premium';

    if (status === 'unauthenticated') {
      if (isProtectedDeepLink) {
        setPendingDeepLink(pathname);
        router.replace('/(auth)/login' as Href);
      } else if (!inAuthGroup && !inSecurityRoute) {
        router.replace('/(auth)/login' as Href);
      }
      return;
    }

    if (status === 'authenticated') {
      if (needsOnboarding) {
        const secondSegment = routeSegments[1];
        if (!(inAuthGroup && secondSegment === 'onboarding')) {
          router.replace('/(auth)/onboarding' as Href);
        }
        return;
      }

      if (pendingDeepLink) {
        const next = consumePendingDeepLink();
        if (next) {
          router.replace(next as Href);
        }
      } else if (inAuthGroup) {
        router.replace('/(tabs)' as Href);
      }
    }
  }, [
    consumePendingDeepLink,
    needsOnboarding,
    pathname,
    pendingDeepLink,
    router,
    segments,
    setPendingDeepLink,
    status,
  ]);

  if (status === 'loading') {
    return (
      <>
        <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
        <View
          testID="auth-loading-screen"
          style={[
            styles.loadingContainer,
            { backgroundColor: colors.bgMain, gap: spacing.sm },
          ]}
        >
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="h2" style={{ marginTop: spacing.xs }}>
            StudyWithUs
          </Text>
          <Text variant="bodyMuted">Carregando sessão...</Text>
        </View>
      </>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bgMain },
        }}
      />
      {isAuthenticated && biometric.isLocked ? (
        <BiometricLockScreen
          userName={user?.name}
          onLogout={() => {
            void logout();
          }}
        />
      ) : null}
    </View>
  );
}

function AppShell() {
  const { isAuthenticated } = useAuth();

  return (
    <BiometricProvider isAuthenticated={isAuthenticated}>
      <RootNavigator />
    </BiometricProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();
  const [queryClient] = useState(() => createAppQueryClient());

  useEffect(() => {
    const cleanup = setupQueryNetworkManagers();
    return cleanup;
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{ persister: queryPersister }}
          >
            <AuthProvider>
              <SubscriptionProvider>
                <NotificationProvider>
                  <OfflineSyncProvider>
                    <PomodoroProvider>
                      <AppShell />
                    </PomodoroProvider>
                  </OfflineSyncProvider>
                </NotificationProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
