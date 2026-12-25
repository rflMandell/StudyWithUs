import { AppState, type AppStateStatus, type NativeEventSubscription } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { focusManager, onlineManager } from '@tanstack/react-query';

export interface NetworkStatus {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  isOnline: boolean;
}

export function toNetworkStatus(state: NetInfoState): NetworkStatus {
  const isConnected = Boolean(state.isConnected);
  const isInternetReachable =
    typeof state.isInternetReachable === 'boolean' ? state.isInternetReachable : null;
  return {
    isConnected,
    isInternetReachable,
    isOnline: isConnected && isInternetReachable !== false,
  };
}

export async function getNetworkStatus(): Promise<NetworkStatus> {
  const state = await NetInfo.fetch();
  return toNetworkStatus(state);
}

export function subscribeNetworkStatus(
  listener: (status: NetworkStatus) => void
): () => void {
  return NetInfo.addEventListener((state) => {
    listener(toNetworkStatus(state));
  });
}

export function setupQueryNetworkManagers(): () => void {
  let unsubscribeNetInfo: (() => void) | null = null;
  let appStateSubscription: NativeEventSubscription | null = null;

  onlineManager.setEventListener((setOnline) => {
    unsubscribeNetInfo?.();
    unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      setOnline(toNetworkStatus(state).isOnline);
    });
    return () => {
      unsubscribeNetInfo?.();
      unsubscribeNetInfo = null;
    };
  });

  focusManager.setEventListener((handleFocus) => {
    appStateSubscription?.remove();
    const onAppStateChange = (status: AppStateStatus) => {
      handleFocus(status === 'active');
    };
    appStateSubscription = AppState.addEventListener('change', onAppStateChange);
    return () => {
      appStateSubscription?.remove();
      appStateSubscription = null;
    };
  });

  return () => {
    unsubscribeNetInfo?.();
    unsubscribeNetInfo = null;
    appStateSubscription?.remove();
    appStateSubscription = null;
    onlineManager.setEventListener(() => undefined);
    focusManager.setEventListener(() => undefined);
  };
}
