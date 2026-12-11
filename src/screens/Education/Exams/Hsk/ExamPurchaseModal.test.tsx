import React from 'react';
import { fireEvent, render, waitFor, act } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { websiteUrl } from '../../../../../app.json';
import { instance } from '@/services/instance';
import { accountScope, isOffline } from '@/services/offline/store';
import { getAuthSessionVersion } from '@/services/storage';
import {
  pendingExamPayments,
  savePendingExamPayment,
  trackedExamPayments,
} from '@/services/exams/purchases';
import ExamPurchaseModal from './ExamPurchaseModal';

jest.mock('@/theme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('@/components/atoms/Button', () => {
  const { Text } = require('react-native');
  return ({
    title,
    onPress,
    disabled,
  }: {
    title: string;
    onPress: () => void;
    disabled: boolean;
  }) => <Text onPress={disabled ? undefined : onPress}>{title}</Text>;
});
jest.mock('@/components/molecules', () => ({ ScreenHeader: () => null }));
jest.mock('react-native-webview', () => ({ WebView: jest.fn(() => null) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
}));
jest.mock('@/services/media', () => ({ resolveMediaUrl: jest.fn() }));
jest.mock('@/services/instance', () => ({
  instance: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('@/services/storage', () => ({ getAuthSessionVersion: jest.fn() }));
jest.mock('@/services/offline/useOffline', () => ({
  useIsOffline: () => require('@/services/offline/store').isOffline(),
}));
jest.mock('@/services/offline/store', () => {
  const disk = new Map<string, unknown>();
  return {
    accountScope: jest.fn(),
    isOffline: jest.fn(),
    readOffline: (key: string, fallback: unknown, scope: string) =>
      disk.get(scope + key) ?? fallback,
    writeOffline: (key: string, value: unknown, scope: string) =>
      disk.set(scope + key, value),
  };
});

const id = 'b0284043-23c9-45e4-91d8-3bf4d1f463fe';
const scope = 'api|7';
const order = {
  id,
  examId: 2,
  examTitle: 'Đề luyện 2',
  amount: 2000,
  status: 'pending',
  currency: 'VND',
  accessGranted: false,
  checkoutUrl: 'https://pay.payos.vn/web/example',
};
let purchaseStatus = 'pending';
let unlocked = false;
let price = 2000;
const onExamChange = jest.fn();
const onClose = jest.fn();
const onReturnToList = jest.fn();
const open = () =>
  render(
    <ExamPurchaseModal
      examId={2}
      level={1}
      visible
      onExamChange={onExamChange}
      onReturnToList={onReturnToList}
      onClose={onClose}
    />,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(AppState.addEventListener).mockReturnValue({ remove: jest.fn() });
  unlocked = false;
  price = 2000;
  purchaseStatus = 'pending';
  jest.mocked(accountScope).mockReturnValue(scope);
  jest.mocked(isOffline).mockReturnValue(false);
  jest.mocked(getAuthSessionVersion).mockReturnValue(1);
  savePendingExamPayment(1, 2, null, scope);
  (instance.get as jest.Mock).mockImplementation((path: string) => {
    if (path === 'exam-payments/' + id)
      return {
        json: async () => ({
          ...order,
          status: purchaseStatus,
          accessGranted: purchaseStatus === 'paid',
          checkoutUrl: purchaseStatus === 'pending' ? order.checkoutUrl : null,
        }),
      };
    if (path !== 'exams/2') throw new Error('Unexpected path ' + path);
    return {
      headers: { get: () => null },
      json: async () => ({
        id: 2,
        hskLevel: 1,
        title: order.examTitle,
        totalQuestions: 1,
        sections: [{ order: 1, skill: 'READING', questionCount: 1 }],
        access: {
          canAttempt: unlocked,
          isFree: false,
          isPurchased: unlocked,
          price,
          currency: 'VND',
        },
      }),
    };
  });
  (instance.post as jest.Mock).mockReturnValue({ json: async () => order });
});

test('a success redirect checks the same order, blocks repeat payment and closes only after access is refreshed', async () => {
  const sheet = open();
  const buy = await sheet.findByText('Xác nhận mua đề');
  await act(async () => {
    fireEvent.press(buy);
    fireEvent.press(buy);
  });
  await waitFor(() => expect(WebView).toHaveBeenCalled());
  expect(instance.post).toHaveBeenCalledTimes(1);
  const webProps = (WebView as unknown as jest.Mock).mock.calls.at(-1)[0];
  expect(webProps.source.uri).toBe(order.checkoutUrl);
  await act(async () => {
    expect(
      webProps.onShouldStartLoadWithRequest({
        url: websiteUrl + '/exams/2?payment=' + id + '&status=PAID',
      }),
    ).toBe(false);
  });
  expect(sheet.getByText(/Đang xác nhận giao dịch/)).toBeTruthy();
  expect(onReturnToList).toHaveBeenCalledTimes(1);
  expect(sheet.queryByText('Tiếp tục thanh toán')).toBeNull();
  expect(sheet.queryByText('Xác nhận mua đề')).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  expect(onExamChange).not.toHaveBeenCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ canAttempt: true }),
    }),
  );
  sheet.unmount();
  const restored = open();
  await restored.findByText(/Đang xác nhận giao dịch/);
  expect(instance.post).toHaveBeenCalledTimes(1);
  purchaseStatus = 'paid';
  fireEvent.press(restored.getByText('Kiểm tra lại'));
  await restored.findByText(/đang cập nhật quyền/);
  expect(onClose).not.toHaveBeenCalled();
  expect(restored.queryByText('Xác nhận mua đề')).toBeNull();
  expect(trackedExamPayments(1)).toEqual([
    { examId: 2, paymentId: id, state: 'paid' },
  ]);
  unlocked = true;
  fireEvent.press(restored.getByText('Kiểm tra lại'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(pendingExamPayments(1)).toEqual([]);
  expect(onExamChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ isPurchased: true }),
    }),
  );
});

test('returns to the exam list as soon as payOS shows success while API verification is still in flight', async () => {
  function Screen() {
    const [visible, setVisible] = React.useState(true);
    const returnToList = React.useCallback(() => {
      onReturnToList();
      setVisible(false);
    }, []);
    return (
      <>
        <Text>Danh sách đề</Text>
        <ExamPurchaseModal
          examId={2}
          level={1}
          visible={visible}
          onExamChange={onExamChange}
          onReturnToList={returnToList}
          onClose={onClose}
        />
      </>
    );
  }
  const sheet = render(<Screen />);
  fireEvent.press(await sheet.findByText('Xác nhận mua đề'));
  await waitFor(() => expect(WebView).toHaveBeenCalled());
  const webProps = (WebView as unknown as jest.Mock).mock.calls.at(-1)[0];
  const get = instance.get as jest.Mock;
  const originalGet = get.getMockImplementation()!;
  let resolveStatus!: (value: typeof order) => void;
  get.mockImplementation((path, options) =>
    path === 'exam-payments/' + id
      ? {
          json: () =>
            new Promise((resolve) => {
              resolveStatus = resolve;
            }),
        }
      : originalGet(path, options),
  );

  await act(async () => {
    webProps.onNavigationStateChange({ url: order.checkoutUrl + '/success/' });
  });
  expect(onReturnToList).toHaveBeenCalledTimes(1);
  expect(sheet.getByText('Danh sách đề')).toBeTruthy();
  expect(sheet.queryByText('Kiểm tra thanh toán')).toBeNull();
  expect(trackedExamPayments(1)).toMatchObject([
    { paymentId: id, state: 'checking' },
  ]);
  expect(onClose).not.toHaveBeenCalled();
  expect(onExamChange).not.toHaveBeenCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ canAttempt: true }),
    }),
  );

  unlocked = true;
  await act(async () => {
    resolveStatus({ ...order, status: 'paid', accessGranted: true });
  });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onReturnToList).toHaveBeenCalledTimes(1);
  expect(onExamChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ isPurchased: true }),
    }),
  );
});

test('handles the iOS new-window return and automatically goes back on a confirmed purchase', async () => {
  const sheet = open();
  fireEvent.press(await sheet.findByText('Xác nhận mua đề'));
  await waitFor(() => expect(WebView).toHaveBeenCalled());
  const webProps = (WebView as unknown as jest.Mock).mock.calls.at(-1)[0];
  purchaseStatus = 'paid';
  unlocked = true;
  await act(async () =>
    webProps.onOpenWindow({
      nativeEvent: {
        targetUrl: websiteUrl + '/exams/2/?payment=' + id + '&status=PAID',
      },
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onExamChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ canAttempt: true, isPurchased: true }),
    }),
  );
});

test('checks the order when the WebView rejects a redirect to another origin', async () => {
  const sheet = open();
  fireEvent.press(await sheet.findByText('Xác nhận mua đề'));
  await waitFor(() => expect(WebView).toHaveBeenCalled());
  const webProps = (WebView as unknown as jest.Mock).mock.calls.at(-1)[0];
  purchaseStatus = 'paid';
  unlocked = true;
  await act(async () => {
    expect(
      webProps.onShouldStartLoadWithRequest({
        url: 'https://example.org/return',
        isTopFrame: true,
      }),
    ).toBe(false);
  });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(instance.get).toHaveBeenCalledWith(
    'exam-payments/' + id,
    expect.anything(),
  );
});

test('confirms payment on foreground even when the callback never arrives', async () => {
  let foreground: (state: 'active') => void = () => {};
  jest
    .mocked(AppState.addEventListener)
    .mockImplementation((_event, listener) => {
      foreground = listener;
      return { remove: jest.fn() };
    });
  const sheet = open();
  fireEvent.press(await sheet.findByText('Xác nhận mua đề'));
  await waitFor(() => expect(WebView).toHaveBeenCalled());
  purchaseStatus = 'paid';
  unlocked = true;
  await act(async () => foreground('active'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

test('never offers a new payment when reopening a verified order with delayed access', async () => {
  savePendingExamPayment(1, 2, id, scope, 'paid');
  const sheet = open();
  await sheet.findByText(/đang cập nhật quyền/);
  expect(sheet.queryByText('Xác nhận mua đề')).toBeNull();
  expect(sheet.queryByText('Tiếp tục thanh toán')).toBeNull();
  expect(instance.post).not.toHaveBeenCalled();
  unlocked = true;
  fireEvent.press(sheet.getByText('Kiểm tra lại'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

test('checks access before continuing a pending order and closes if the exam was already unlocked', async () => {
  savePendingExamPayment(1, 2, id, scope);
  const sheet = open();
  const resume = await sheet.findByText('Tiếp tục thanh toán');
  unlocked = true;
  fireEvent.press(resume);
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(instance.post).not.toHaveBeenCalled();
  expect(WebView).not.toHaveBeenCalled();
});

test.each(['expired', 'cancelled'])(
  'allows a new purchase after a %s order',
  async (status) => {
    savePendingExamPayment(1, 2, id, scope);
    purchaseStatus = status;
    const sheet = open();
    await sheet.findByText('Xác nhận mua đề');
    expect(pendingExamPayments(1)).toEqual([]);
    expect(instance.post).not.toHaveBeenCalled();
  },
);

test('requires fresh consent when the catalog price changes', async () => {
  const sheet = open();
  const buy = await sheet.findByText('Xác nhận mua đề');
  price = 5000;
  fireEvent.press(buy);
  await sheet.findByText(/Giá đề đã thay đổi/);
  expect(instance.post).not.toHaveBeenCalled();
});

test('keeps the existing order offline', async () => {
  savePendingExamPayment(1, 2, id, scope);
  jest.mocked(isOffline).mockReturnValue(true);
  const sheet = open();
  await sheet.findByText(/Cần kết nối mạng/);
  expect(pendingExamPayments(1)).toHaveLength(1);
  expect(instance.get).not.toHaveBeenCalled();
});

test('drops a late checkout response after an account switch', async () => {
  let finish!: (response: typeof order) => void;
  (instance.post as jest.Mock).mockReturnValue({
    json: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  const sheet = open();
  fireEvent.press(await sheet.findByText('Xác nhận mua đề'));
  await waitFor(() => expect(instance.post).toHaveBeenCalled());
  jest.mocked(accountScope).mockReturnValue('api|8');
  jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  await act(async () => {
    finish(order);
  });
  expect(pendingExamPayments(1)).toEqual([]);
  expect(WebView).not.toHaveBeenCalled();
});
