import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  focusManager,
  onlineManager,
  QueryClient,
} from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';
import { API_BASE_URL } from '../config';
import { clearAuthSession, saveAuthSession } from '../storage';
import { cacheResponse } from './cache';
import { setBackendReachable } from './store';
import { offlineFetch } from './transport';
import { useIsOffline, useOfflineRuntime } from './useOffline';

jest.mock('./sync', () => ({ syncOfflineEvents: jest.fn() }));

let changeAppState: (state: AppStateStatus) => void;
const networkError = new TypeError('Network request failed');

function renderRuntime() {
  const client = new QueryClient();
  return renderHook(() => {
    useOfflineRuntime(client);
    return useIsOffline();
  });
}

const advance = (delay: number) =>
  act(() => jest.advanceTimersByTimeAsync(delay));

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    changeAppState = handler;
    return { remove: jest.fn() };
  });
  jest.spyOn(global, 'fetch');
});

afterEach(() => {
  cleanup();
  clearAuthSession();
  setBackendReachable(true);
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('keeps the app online when the first check times out and the retry reaches the API', async () => {
  jest
    .mocked(fetch)
    .mockImplementationOnce(
      (_, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(networkError));
        }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const { result } = renderRuntime();

  await advance(4000);
  expect(result.current).toBe(false);
  await advance(1000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenLastCalledWith(
    API_BASE_URL,
    expect.objectContaining({ method: 'HEAD' }),
  );
  expect(result.current).toBe(false);
});

test('enters offline mode after two failures and tries to reconnect within five seconds', async () => {
  jest
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockRejectedValueOnce(networkError)
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const { result } = renderRuntime();

  await advance(0);
  expect(result.current).toBe(false);
  await advance(1000);
  expect(result.current).toBe(true);
  expect(onlineManager.isOnline()).toBe(false);
  await advance(5000);
  expect(result.current).toBe(false);
  expect(onlineManager.isOnline()).toBe(true);
});

test('starts a fresh check on resume and ignores the old result', async () => {
  let rejectOldCheck!: (reason: unknown) => void;
  jest
    .mocked(fetch)
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectOldCheck = reject;
        }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const { result } = renderRuntime();
  const oldSignal = jest.mocked(fetch).mock.calls[0][1]?.signal;

  act(() => changeAppState('background'));
  expect(oldSignal?.aborted).toBe(true);
  await advance(30000);
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => changeAppState('active'));
  rejectOldCheck(networkError);
  await advance(1000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(result.current).toBe(false);
});

test('a live API reply takes precedence over the probe failures', async () => {
  jest
    .mocked(fetch)
    .mockRejectedValueOnce(networkError)
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockRejectedValueOnce(networkError);
  const { result } = renderRuntime();

  await advance(0);
  await act(async () => {
    const reply = await offlineFetch(API_BASE_URL + '/auth/me');
    expect(reply.status).toBe(401);
  });
  await advance(1000);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(result.current).toBe(false);
});

test('a failed GET can use saved data while the rest of the app stays online', async () => {
  const lesson = { id: 12, title: 'HSK 1' };
  saveAuthSession({ token: 'test-token', user: { id: 54 } });
  cacheResponse(
    `response:${new URL(API_BASE_URL).pathname}/practice-sets/12?`,
    lesson,
    `${API_BASE_URL}|54`,
  );
  jest
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockRejectedValueOnce(networkError)
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const { result } = renderRuntime();

  await advance(0);
  await act(async () => {
    const reply = await offlineFetch(API_BASE_URL + '/practice-sets/12');
    expect(reply.headers.get('X-HSK-Offline')).toBe('1');
    expect(await reply.json()).toEqual(lesson);
  });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(result.current).toBe(false);
});
