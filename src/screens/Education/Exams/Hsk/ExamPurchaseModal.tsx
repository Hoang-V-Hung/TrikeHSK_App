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
  isPaymentReturn,
  isPayosUrl,
  pendingExamPayments,
  savePendingExamPayment,
  type ExamPayment,
} from '@/services/exams/purchases';
import { useTheme } from '@/theme';
import type { HskExam } from '../../types';

interface Props {
  examId: number;
  level: number;
  listedExam?: HskExam;
  onExamChange: (exam: HskExam) => void;
  onClose: () => void;
}

export default function ExamPurchaseModal({
  examId,
  level,
  listedExam,
  onExamChange,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const offline = useIsOffline();
  const [exam, setExam] = useState<HskExam>();
  const [payment, setPayment] = useState<ExamPayment>();
  const [checkoutUrl, setCheckoutUrl] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const lifecycle = useRef<AbortController | null>(null);
  const [scope] = useState(accountScope);
  const [session] = useState(getAuthSessionVersion);

  const run = useCallback(
    async (action: 'refresh' | 'buy', agreedPrice?: number) => {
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
      const saved = pendingExamPayments(level, scope).find(
        (entry) => entry.examId === examId,
      );
      let readingSavedOrder = false;
      try {
        let order: ExamPayment | null = null;
        let detail: HskExam | undefined;
        if (action === 'buy') {
          detail = await getPurchaseExam(examId, signal);
          if (!current()) return;
          setExam(detail);
          onExamChange(detail);
          if (!detail.access?.canAttempt) {
            if (
              !hasExamPrice(detail.access) ||
              detail.access.price !== agreedPrice
            ) {
              setError(
                'Giá đề đã thay đổi. Hãy xem lại giá trước khi xác nhận.',
              );
              return;
            }
            order = await checkoutExam(examId, signal);
            detail = undefined;
          }
        } else if (saved) {
          readingSavedOrder = true;
          order = await getExamPayment(examId, saved.paymentId, signal);
          readingSavedOrder = false;
        }
        if (!current()) return;
        if (order) {
          setPayment(order);
          if (isOpenPayment(order)) {
            savePendingExamPayment(level, examId, order.id, scope);
            if (action === 'buy' && order.checkoutUrl) {
              if (order.amount === agreedPrice)
                setCheckoutUrl(order.checkoutUrl);
              else
                setError(
                  'Số tiền trên đơn khác với giá vừa xem. Hãy kiểm tra số tiền trước khi tiếp tục.',
                );
            }
            return;
          }
          setCheckoutUrl(undefined);
          if (!order.accessGranted)
            savePendingExamPayment(level, examId, null, scope);
        }
        detail ??= await getPurchaseExam(examId, signal);
        if (!current()) return;
        setExam(detail);
        onExamChange(detail);
        if (detail.access?.canAttempt) {
          setCheckoutUrl(undefined);
          setPayment(undefined);
          savePendingExamPayment(level, examId, null, scope);
        } else if (order?.accessGranted || (action === 'buy' && !order)) {
          setError('Đang cập nhật quyền làm bài. Vui lòng kiểm tra lại.');
        }
      } catch (cause) {
        if (!current()) return;
        if (
          readingSavedOrder &&
          (cause as { response?: Response })?.response?.status === 404
        ) {
          savePendingExamPayment(level, examId, null, scope);
          setPayment(undefined);
          setCheckoutUrl(undefined);
        }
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
    [examId, level, onExamChange, scope, session],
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
  useEffect(() => {
    if (!pending || offline) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void run('refresh');
    }, 8000);
    return () => clearInterval(timer);
  }, [pending, offline, run]);

  const backFromCheckout = () => {
    setCheckoutUrl(undefined);
    void run('refresh');
  };
  const amount = pending ? payment.amount : exam?.access?.price;
  const unlocked = exam?.access?.canAttempt === true;
  const pendingId = pendingExamPayments(level, scope).find(
    (entry) => entry.examId === examId,
  )?.paymentId;
  const showBuy = !pendingId && !unlocked && hasExamPrice(exam?.access);
  const title =
    exam?.name || listedExam?.name || payment?.examTitle || 'Đề thi HSK';
  const stateText = unlocked
    ? 'Đề đã mở. Bạn có thể làm bài và làm lại bằng tài khoản này.'
    : pending
      ? 'Đang chờ payOS xác nhận. Nếu đã chuyển khoản, hãy kiểm tra lại trạng thái.'
      : payment?.status === 'cancelled'
        ? 'Đơn đã hủy. Bạn có thể tạo thanh toán mới.'
        : payment?.status === 'expired'
          ? 'Đơn đã hết hạn. Bạn có thể tạo thanh toán mới.'
          : 'Mua một lần để làm lại đề trên điện thoại và web bằng cùng tài khoản.';

  return (
    <Modal
      visible
      presentationStyle="fullScreen"
      onRequestClose={checkoutUrl ? backFromCheckout : onClose}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.dialogBackground }}
      >
        <ScreenHeader
          title={checkoutUrl ? 'Thanh toán payOS' : 'Quyền làm đề'}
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
              onShouldStartLoadWithRequest={({ url }) => {
                if (url === 'about:blank' || isPayosUrl(url)) return true;
                if (payment && isPaymentReturn(url, examId, payment.id))
                  backFromCheckout();
                return false;
              }}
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
            {amount !== undefined && !unlocked && (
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
            {unlocked ? (
              <Button fullWidth title="Về danh sách đề" onPress={onClose} />
            ) : (
              <>
                {showBuy && (
                  <Button
                    fullWidth
                    title="Xác nhận mua đề"
                    disabled={busy || offline}
                    onPress={() => void run('buy', amount)}
                  />
                )}
                {pending && payment.checkoutUrl && (
                  <Button
                    fullWidth
                    title="Tiếp tục thanh toán"
                    disabled={offline}
                    onPress={() =>
                      setCheckoutUrl(payment.checkoutUrl ?? undefined)
                    }
                  />
                )}
                {pending && !payment.checkoutUrl && (
                  <Button
                    title="Lấy lại liên kết thanh toán"
                    disabled={busy || offline}
                    onPress={() => void run('buy', payment.amount)}
                  />
                )}
                {(!!pendingId || !!error || !exam) && (
                  <Button
                    fullWidth
                    variant="outline"
                    title="Kiểm tra lại"
                    disabled={busy || offline}
                    onPress={() => void run('refresh')}
                  />
                )}
              </>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}
