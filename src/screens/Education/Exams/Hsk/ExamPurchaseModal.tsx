import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  ScrollView,
  Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import Button from '@/components/atoms/Button';
import { ScreenHeader } from '@/components/molecules';
import { getFormErrors } from '@/services/auth/formErrors';
import { accountScope, isOffline } from '@/services/offline/store';
import { useIsOffline } from '@/services/offline/useOffline';
import { getAuthSessionVersion } from '@/services/storage';
import {
  checkoutExam,
  formatExamPrice,
  getExamPayment,
  getPurchaseExam,
  hasExamPrice,
  isOpenPayment,
  isPaidPaymentReturn,
  isPaymentReturn,
  isPayosSuccessPage,
  isPayosUrl,
  trackedExamPayments,
  savePendingExamPayment,
  type ExamPayment,
} from '@/services/exams/purchases';
import { useTheme } from '@/theme';
import type { HskExam } from '../../types';

interface Props {
  examId: number;
  level: number;
  visible: boolean;
  listedExam?: HskExam;
  onExamChange: (exam: HskExam) => void;
  onReturnToList: () => void;
  onClose: () => void;
}

export default function ExamPurchaseModal({
  examId,
  level,
  visible,
  listedExam,
  onExamChange,
  onReturnToList,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const offline = useIsOffline();
  const [exam, setExam] = useState<HskExam>();
  const [payment, setPayment] = useState<ExamPayment>();
  const [checkoutUrl, setCheckoutUrl] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const inFlight = useRef(false);
  const lifecycle = useRef<AbortController | null>(null);
  const [scope] = useState(accountScope);
  const [session] = useState(getAuthSessionVersion);
  const orderReturned = useRef<string | undefined>(undefined);
  const returnAfterPayment = useCallback(
    (id: string) => {
      if (orderReturned.current === id) return;
      orderReturned.current = id;
      setCheckoutUrl(undefined);
      onReturnToList();
    },
    [onReturnToList],
  );

  const run = useCallback(
    async (action: 'refresh' | 'buy' | 'continue', agreedPrice?: number) => {
      const signal = lifecycle.current?.signal;
      const current = () =>
        !!signal &&
        !signal.aborted &&
        !!scope &&
        accountScope() === scope &&
        getAuthSessionVersion() === session;
      if (!scope) {
        setError('Hãy đăng nhập để mua đề và lưu quyền làm bài.');
        return;
      }
      if (!signal || !current() || inFlight.current) return;
      if (isOffline()) {
        setError('Cần kết nối mạng để kiểm tra hoặc thanh toán đơn.');
        return;
      }
      inFlight.current = true;
      setBusy(true);
      setError('');
      const saved = trackedExamPayments(level, scope).find(
        (entry) => entry.examId === examId,
      );
      try {
        let order: ExamPayment | null = null;
        let detail: HskExam | undefined;
        let confirmed = saved?.state === 'paid';
        if (action !== 'refresh' && !saved?.state) {
          detail = await getPurchaseExam(examId, signal);
          if (!current()) return;
          setExam(detail);
          onExamChange(detail);
          if (!detail.access?.canAttempt) {
            if (action === 'continue' && saved) {
              order = await getExamPayment(examId, saved.paymentId, signal);
            } else {
              if (
                !hasExamPrice(detail.access) ||
                (!saved && detail.access.price !== agreedPrice)
              ) {
                setError(
                  'Giá đề đã thay đổi. Hãy xem lại giá trước khi xác nhận.',
                );
                return;
              }
              order = await checkoutExam(examId, signal);
              confirmed = order === null;
              if (confirmed && current()) setCheckingAccess(true);
            }
            detail = undefined;
          }
        } else if (saved && !confirmed) {
          order = await getExamPayment(examId, saved.paymentId, signal);
        }
        if (!current()) return;
        if (order) {
          setPayment(order);
          if (isOpenPayment(order)) {
            savePendingExamPayment(level, examId, order.id, scope);
            if (action !== 'refresh' && !saved?.state && order.checkoutUrl) {
              if (order.amount === agreedPrice) {
                orderReturned.current = undefined;
                setCheckoutUrl(order.checkoutUrl);
              } else
                setError(
                  'Số tiền trên đơn khác với giá vừa xem. Hãy kiểm tra số tiền trước khi tiếp tục.',
                );
            }
            return;
          }
          setCheckoutUrl(undefined);
          if (order.accessGranted) {
            confirmed = true;
            savePendingExamPayment(level, examId, order.id, scope, 'paid');
            returnAfterPayment(order.id);
          } else if (
            !trackedExamPayments(level, scope).find(
              (entry) => entry.examId === examId,
            )?.state
          ) {
            savePendingExamPayment(level, examId, null, scope);
          }
        }
        detail ??= await getPurchaseExam(examId, signal);
        if (!current()) return;
        setExam(detail);
        if (detail.access?.canAttempt) {
          const id = order?.id ?? saved?.paymentId;
          if (id && detail.access.isPurchased)
            savePendingExamPayment(level, examId, id, scope, 'paid');
          else savePendingExamPayment(level, examId, null, scope);
          onExamChange(detail);
          onClose();
        } else if (confirmed) {
          setError(
            'Hệ thống đang cập nhật quyền làm bài. Vui lòng chờ hoặc kiểm tra lại.',
          );
        } else {
          onExamChange(detail);
        }
      } catch (cause) {
        if (!current()) return;
        const feedback = await getFormErrors(
          cause,
          'Chưa nhận được kết quả từ máy chủ. Vui lòng kiểm tra lại.',
        );
        if (current())
          setError(feedback.form || 'Chưa kiểm tra được giao dịch.');
      } finally {
        if (current()) {
          inFlight.current = false;
          setBusy(false);
        }
      }
    },
    [examId, level, onExamChange, onClose, returnAfterPayment, scope, session],
  );

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    inFlight.current = false;
    void run('refresh');
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run('refresh');
    });
    return () => {
      controller.abort();
      listener.remove();
    };
  }, [run]);

  const pending = payment && isOpenPayment(payment);
  const saved = trackedExamPayments(level, scope).find(
    (entry) => entry.examId === examId,
  );
  const checking = !!saved?.state || checkingAccess;
  const hasReceipt = !!saved;
  useEffect(() => {
    if ((!hasReceipt && !checkingAccess) || offline) return;
    const timer = setInterval(() => {
      if (
        AppState.currentState !== 'background' &&
        AppState.currentState !== 'inactive'
      )
        void run('refresh');
    }, 8000);
    return () => clearInterval(timer);
  }, [hasReceipt, checkingAccess, offline, run]);

  const backFromCheckout = () => {
    setCheckoutUrl(undefined);
    void run('refresh');
  };
  const handleReturn = (url: string) => {
    if (!checkoutUrl || !payment) return false;
    const storeReturn = isPaymentReturn(url, examId, payment.id);
    if (
      isPayosSuccessPage(url, checkoutUrl) ||
      (storeReturn && isPaidPaymentReturn(url))
    ) {
      if (
        !scope ||
        accountScope() !== scope ||
        getAuthSessionVersion() !== session
      )
        return true;
      if (orderReturned.current === payment.id) return true;
      // The checkout page is a signal to return to the app. The API still grants access.
      savePendingExamPayment(level, examId, payment.id, scope, 'checking');
      returnAfterPayment(payment.id);
      void run('refresh');
      return true;
    }
    if (storeReturn) backFromCheckout();
    return storeReturn;
  };
  const handleCheckoutExit = (url: string) => {
    // A return URL can only ask the app to check the current order.
    if (!handleReturn(url)) void run('refresh');
  };
  const amount = pending ? payment.amount : exam?.access?.price;
  const showBuy = !hasReceipt && !checking && hasExamPrice(exam?.access);
  const title =
    exam?.name || listedExam?.name || payment?.examTitle || 'Đề thi HSK';
  const stateText = checking
    ? 'Đang xác nhận giao dịch và kiểm tra quyền làm đề.'
    : pending
      ? 'Đang chờ payOS xác nhận. Nếu đã chuyển khoản, hãy kiểm tra lại trạng thái.'
      : payment?.status === 'cancelled'
        ? 'Đơn đã hủy. Bạn có thể tạo thanh toán mới.'
        : payment?.status === 'expired'
          ? 'Đơn đã hết hạn. Bạn có thể tạo thanh toán mới.'
          : 'Mua một lần để làm lại đề trên điện thoại và web bằng cùng tài khoản.';

  return (
    <Modal
      visible={visible}
      presentationStyle="fullScreen"
      onRequestClose={checkoutUrl ? backFromCheckout : onClose}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.dialogBackground }}
      >
        <ScreenHeader
          title={checkoutUrl ? 'Thanh toán payOS' : 'Quyền làm đề'}
          titleNumberOfLines={2}
          onBack={checkoutUrl ? backFromCheckout : onClose}
        />
        {checkoutUrl ? (
          <>
            <WebView
              source={{ uri: checkoutUrl }}
              originWhitelist={['*']}
              incognito
              allowFileAccess={false}
              mixedContentMode="never"
              setSupportMultipleWindows={false}
              onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
                if (isTopFrame !== false && handleReturn(url)) return false;
                if (url === 'about:blank' || isPayosUrl(url)) return true;
                if (isTopFrame !== false) void run('refresh');
                return false;
              }}
              onNavigationStateChange={({ url }) => handleReturn(url)}
              onOpenWindow={({ nativeEvent }) =>
                handleCheckoutExit(nativeEvent.targetUrl)
              }
              startInLoadingState
              renderLoading={() => (
                <ActivityIndicator accessibilityLabel="Đang tải trang payOS" />
              )}
              onError={() => {
                setCheckoutUrl(undefined);
                setError('Chưa tải được trang payOS. Bạn có thể mở lại đơn.');
              }}
            />
            <Button
              fullWidth
              variant="text"
              title="Mở trong trình duyệt"
              onPress={() => {
                void Linking.openURL(checkoutUrl).catch(() => {
                  setCheckoutUrl(undefined);
                  setError('Thiết bị chưa mở được trình duyệt.');
                });
              }}
            />
            <Button
              fullWidth
              variant="text"
              title="Kiểm tra thanh toán"
              disabled={busy || offline}
              onPress={backFromCheckout}
            />
          </>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
            <Text
              accessibilityRole="header"
              style={{
                color: colors.dialogText,
                fontSize: 22,
                fontWeight: '700',
              }}
            >
              {title}
            </Text>
            {amount !== undefined && (showBuy || (!!pending && !checking)) && (
              <Text
                style={{
                  color: colors.dialogText,
                  fontSize: 24,
                  fontWeight: '700',
                }}
              >
                {formatExamPrice(amount)}
              </Text>
            )}
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.dialogText, fontSize: 16 }}
            >
              {stateText}
            </Text>
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: colors.red500 }}>
                {error}
              </Text>
            )}
            {busy && (
              <ActivityIndicator accessibilityLabel="Đang kiểm tra giao dịch" />
            )}
            <>
              {showBuy && (
                <Button
                  fullWidth
                  title="Xác nhận mua đề"
                  disabled={busy || offline}
                  onPress={() => void run('buy', amount)}
                />
              )}
              {!checking && pending && payment.checkoutUrl && (
                <Button
                  fullWidth
                  title="Tiếp tục thanh toán"
                  disabled={busy || offline}
                  onPress={() => void run('continue', payment.amount)}
                />
              )}
              {!checking && pending && !payment.checkoutUrl && (
                <Button
                  title="Lấy lại liên kết thanh toán"
                  disabled={busy || offline}
                  onPress={() => void run('buy', payment.amount)}
                />
              )}
              {(hasReceipt || checking || !!error || !exam) && (
                <Button
                  fullWidth
                  variant="outline"
                  title="Kiểm tra lại"
                  disabled={busy || offline}
                  onPress={() => void run('refresh')}
                />
              )}
            </>
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}
