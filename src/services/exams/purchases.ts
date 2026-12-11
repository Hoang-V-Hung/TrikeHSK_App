import { z } from 'zod';
import { websiteUrl, examCheckout } from '../../../app.json';
import { instance } from '../instance';
import {
  accountScope,
  isOffline,
  readOffline,
  writeOffline,
} from '../offline/store';
import type { HskExam } from '@/screens/Education/types';
import { transformBackendExamToApp } from './transformers';
import type { BackendExam, ExamAccess } from './types';

export const payosEnabled = examCheckout === 'payos';
export const formatExamPrice = (amount: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
    amount,
  );

export function hasExamPrice(access?: ExamAccess): access is ExamAccess {
  return (
    access?.canAttempt === false &&
    access.isPurchased === false &&
    access.currency === 'VND' &&
    Number.isSafeInteger(access.price) &&
    access.price > 0
  );
}

export function examSaleIssue(exam: HskExam): string | undefined {
  if (!exam.totalQuestions) return 'Đề thi chưa có câu hỏi.';
  if (exam.unsupportedSkills?.length)
    return 'Ứng dụng chưa hỗ trợ đủ kỹ năng của đề này.';
  if (exam.access?.canAttempt !== true && !hasExamPrice(exam.access))
    return 'Chưa xác định được quyền hoặc giá đề. Vui lòng tải lại.';
  return undefined;
}

export async function getPurchaseExam(examId: number, signal: AbortSignal) {
  const response = await instance.get('exams/' + examId, {
    signal,
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (isOffline() || response.headers.get('X-HSK-Offline') === '1')
    throw new Error('Hãy kết nối mạng để kiểm tra quyền mua đề.');
  const detail = await response.json<BackendExam>();
  if (detail.id !== examId) throw new Error('Máy chủ trả về sai đề thi.');
  const exam = transformBackendExamToApp(detail, true);
  const problem = examSaleIssue(exam);
  if (problem) throw new Error(problem);
  if (!exam.access?.canAttempt) {
    const sections = detail.sections ?? [];
    const count = sections.reduce(
      (total, section) => total + (section.questionCount ?? 0),
      0,
    );
    const complete = sections.every(
      (section) =>
        section.questionCount === 0 ||
        (Number.isSafeInteger(section.questionCount) &&
          (section.questionCount ?? 0) > 0 &&
          (section.skills === undefined
            ? !!section.skill
            : section.skills.length > 0)),
    );
    if (!complete || count !== exam.totalQuestions)
      throw new Error('Chưa xác định đủ kỹ năng của đề để mở thanh toán.');
  }
  return exam;
}

const payosHosts = new Set([
  'pay.payos.vn',
  'next.pay.payos.vn',
  'dev.pay.payos.vn',
  'next.dev.pay.payos.vn',
]);
export function isPayosUrl(value: string): boolean {
  // Compare the complete authority, including on RN runtimes with a partial URL implementation.
  const match = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i.exec(value);
  return (
    !!match && !/[\s\\]/.test(value) && payosHosts.has(match[1].toLowerCase())
  );
}

export function isPayosSuccessPage(
  value: string,
  checkoutUrl: string,
): boolean {
  if (!isPayosUrl(value) || !isPayosUrl(checkoutUrl)) return false;
  const checkoutPath = new URL(checkoutUrl).pathname.replace(/\/$/, '');
  const destination = new URL(value).pathname.replace(/\/$/, '');
  return (
    /^\/web\/[a-z0-9-]+$/i.test(checkoutPath) &&
    destination === checkoutPath + '/success'
  );
}

export function isPaymentReturn(
  value: string,
  examId: number,
  paymentId: string,
): boolean {
  try {
    const url = new URL(value);
    const payments = url.searchParams.getAll('payment');
    return (
      !url.username &&
      !url.password &&
      url.origin === new URL(websiteUrl).origin &&
      url.pathname.replace(/\/$/, '') === '/exams/' + examId &&
      payments.length === 1 &&
      payments[0] === paymentId
    );
  } catch {
    return false;
  }
}

export function isPaidPaymentReturn(value: string): boolean {
  try {
    return new URL(value).searchParams.get('status') === 'PAID';
  } catch {
    return false;
  }
}

const paymentSchema = z.object({
  id: z.string().uuid(),
  examId: z.number().int().positive(),
  examTitle: z.string(),
  amount: z.number().int().positive(),
  currency: z.literal('VND'),
  status: z.enum(['creating', 'pending', 'paid', 'cancelled', 'expired']),
  accessGranted: z.boolean(),
  checkoutUrl: z.string().nullable(),
});
export type ExamPayment = z.infer<typeof paymentSchema>;
export const isOpenPayment = (payment: ExamPayment) =>
  payment.status === 'creating' || payment.status === 'pending';

export function readExamPayment(
  data: unknown,
  examId: number,
  paymentId?: string,
): ExamPayment {
  const result = paymentSchema.safeParse(data);
  if (
    !result.success ||
    result.data.examId !== examId ||
    (paymentId && result.data.id !== paymentId) ||
    result.data.accessGranted !== (result.data.status === 'paid') ||
    (result.data.checkoutUrl !== null && !isPayosUrl(result.data.checkoutUrl))
  ) {
    throw new Error(
      'Thông tin giao dịch không khớp. Vui lòng kiểm tra lại đơn.',
    );
  }
  return result.data;
}

export async function checkoutExam(examId: number, signal: AbortSignal) {
  const data = await instance
    .post('exam-payments/exams/' + examId + '/checkout', { signal, retry: 0 })
    .json<unknown>();
  if (
    z
      .object({ accessGranted: z.literal(true) })
      .strict()
      .safeParse(data).success
  )
    return null;
  return readExamPayment(data, examId);
}

export async function getExamPayment(
  examId: number,
  id: string,
  signal: AbortSignal,
) {
  const data = await instance
    .get('exam-payments/' + encodeURIComponent(id), {
      signal,
      headers: { 'Cache-Control': 'no-cache' },
    })
    .json<unknown>();
  return readExamPayment(data, examId, id);
}

export type TrackedExamPayment = {
  examId: number;
  paymentId: string;
  state?: 'checking' | 'paid';
};
export const trackedExamPayments = (level: number, scope = accountScope()) =>
  readOffline<TrackedExamPayment[]>('exam-payments:' + level, [], scope);

export const pendingExamPayments = (level: number, scope = accountScope()) =>
  trackedExamPayments(level, scope).filter((entry) => entry.state !== 'paid');

export function savePendingExamPayment(
  level: number,
  examId: number,
  paymentId: string | null,
  scope: string,
  state?: TrackedExamPayment['state'],
) {
  if (scope !== accountScope()) return;
  const entries = trackedExamPayments(level, scope);
  const last = entries.find((entry) => entry.examId === examId);
  const nextState =
    last && last.paymentId === paymentId && (last.state === 'paid' || !state)
      ? last.state
      : state;
  if ((last?.paymentId ?? null) === paymentId && last?.state === nextState)
    return;
  const rest = entries.filter((entry) => entry.examId !== examId);
  if (paymentId)
    rest.unshift({ examId, paymentId, ...(nextState && { state: nextState }) });
  writeOffline('exam-payments:' + level, rest, scope);
}
