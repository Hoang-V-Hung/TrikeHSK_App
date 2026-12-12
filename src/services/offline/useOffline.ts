import { useEffect, useSyncExternalStore } from 'react';
import { AppState, NativeEventEmitter } from 'react-native';
import {
  focusManager,
  onlineManager,
  type QueryClient,
} from '@tanstack/react-query';
import { subscribeAuthSession } from '../storage';
import { offlineFiles, warmLessonMedia } from './cache';
import { API_BASE_URL } from '../config';
import {
  backendResponseVersion,
  getPendingEvents,
  isOffline,
  offlineRevision,
  setBackendReachable,
  subscribeBackendFailure,
  subscribeOffline,
} from './store';
import { syncOfflineEvents } from './sync';

export const useOffline = () =>
  useSyncExternalStore(subscribeOffline, offlineRevision, offlineRevision);
export const useIsOffline = () =>
  useSyncExternalStore(subscribeOffline, isOffline, isOffline);

const PROBE_TIMEOUT = 4000;
const CONFIRM_AFTER = 1000;
const RETRY_OFFLINE_AFTER = 5000;
const CHECK_ONLINE_AFTER = 30000;

export function useOfflineRuntime(client: QueryClient) {
  useEffect(() => {
    let alive = true;
    let state = AppState.currentState;
    let probeController: AbortController | undefined;
    let probeTimer: ReturnType<typeof setTimeout> | undefined;
    let confirmationPending = false;
    const synchronize = () => syncOfflineEvents();
    const stopProbe = () => {
      clearTimeout(probeTimer);
      confirmationPending = false;
      const previous = probeController;
      probeController = undefined;
      previous?.abort();
    };
    const probe = async (
      confirming = false,
      version = backendResponseVersion(),
    ) => {
      confirmationPending = false;
      const controller = new AbortController();
      probeController = controller;
      const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT);
      let reachable = false;
      try {
        // The API root may return 404. Any response below 500 confirms reachability.
        const response = await fetch(API_BASE_URL, {
          method: 'HEAD',
          headers: { 'Cache-Control': 'no-cache' },
          signal: controller.signal,
        });
        reachable = response.status < 500;
      } catch {
        // A timeout or network error counts as one failed check.
      } finally {
        clearTimeout(timeout);
      }
      if (probeController !== controller) return;
      probeController = undefined;
      let needsConfirmation = false;
      if (reachable) {
        setBackendReachable(true);
        void warmLessonMedia(null);
      } else if (version === backendResponseVersion()) {
        // A real API reply received during these checks takes precedence.
        needsConfirmation = !confirming && !isOffline();
        if (!needsConfirmation) setBackendReachable(false);
      }
      confirmationPending = needsConfirmation;
      probeTimer = needsConfirmation
        ? setTimeout(() => void probe(true, version), CONFIRM_AFTER)
        : setTimeout(
            () => {
              void probe();
              void synchronize();
            },
            isOffline() ? RETRY_OFFLINE_AFTER : CHECK_ONLINE_AFTER,
          );
    };
    const refresh = (delay = 0) => {
      stopProbe();
      if (state === 'background' || state === 'inactive') return;
      if (delay) probeTimer = setTimeout(() => void probe(), delay);
      else void probe();
    };
    // Android's network events can arrive in bursts during a Wi-Fi/cellular handoff.
    const connection = offlineFiles
      ? new NativeEventEmitter(offlineFiles as never).addListener(
          'hskOfflineConnection',
          () => refresh(300),
        )
      : undefined;
    let wasOffline = isOffline();
    let previousPending = getPendingEvents().length;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      const offline = isOffline();
      const changedMode = wasOffline !== offline;
      wasOffline = offline;
      const pending = getPendingEvents().length;
      if (pending < previousPending && !offline) {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          if (!alive) return;
          void client.invalidateQueries({ queryKey: ['analytics'] });
          void client.invalidateQueries({ queryKey: ['auth', 'profile'] });
          void client.invalidateQueries({ queryKey: ['leaderboard'] });
        }, 250);
      }
      previousPending = pending;
      onlineManager.setOnline(!offline);
      if (changedMode) {
        void client.invalidateQueries();
        if (!offline) {
          void synchronize();
          void warmLessonMedia(null);
        }
      }
    };
    const unsubscribe = subscribeOffline(changed);
    const unsubscribeFailures = subscribeBackendFailure(() => {
      if (!probeController && !confirmationPending && !isOffline()) refresh();
    });
    const auth = subscribeAuthSession(() => {
      refresh();
      void synchronize();
    });
    const foreground = AppState.addEventListener('change', (nextState) => {
      state = nextState;
      focusManager.setFocused(state === 'active');
      if (state === 'active') {
        refresh();
        void synchronize();
      } else stopProbe();
    });
    refresh();
    changed();
    void synchronize();
    return () => {
      alive = false;
      stopProbe();
      connection?.remove();
      foreground.remove();
      auth();
      unsubscribe();
      unsubscribeFailures();
      clearTimeout(refreshTimer);
    };
  }, [client]);
}
