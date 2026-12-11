import React from 'react';
import { fireEvent, render, waitFor, act } from '@testing-library/react-native';
import { WebView } from 'react-native-webview';
import { websiteUrl } from '../../../../../app.json';
import { instance } from '@/services/instance';
import { accountScope, isOffline } from '@/services/offline/store';
import { getAuthSessionVersion } from '@/services/storage';
import {
  pendingExamPayments,
  savePendingExamPayment,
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
const open = () =>
  render(
    <ExamPurchaseModal
      examId={2}
      level={1}
      onExamChange={onExamChange}
      onClose={jest.fn()}
    />,
  );

beforeEach(() => {
  jest.clearAllMocks();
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

test('double confirmation creates one order, returning from payOS checks the backend, and reopening restores the order', async () => {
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
  expect(sheet.getByText('Tiếp tục thanh toán')).toBeTruthy();
  expect(onExamChange).not.toHaveBeenCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ canAttempt: true }),
    }),
  );
  sheet.unmount();
  const restored = open();
  await restored.findByText('Tiếp tục thanh toán');
  expect(instance.post).toHaveBeenCalledTimes(1);
  purchaseStatus = 'paid';
  fireEvent.press(restored.getByText('Kiểm tra lại'));
  await restored.findByText(/Đang cập nhật quyền/);
  unlocked = true;
  fireEvent.press(restored.getByText('Kiểm tra lại'));
  await restored.findByText('Về danh sách đề');
  expect(pendingExamPayments(1)).toEqual([]);
  expect(onExamChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      access: expect.objectContaining({ isPurchased: true }),
    }),
  );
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
