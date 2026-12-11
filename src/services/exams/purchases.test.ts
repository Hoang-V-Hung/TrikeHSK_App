import { websiteUrl } from '../../../app.json';
import { instance } from '../instance';
import { accountScope, isOffline } from '../offline/store';
import {
  checkoutExam,
  getPurchaseExam,
  isPaymentReturn,
  isPayosSuccessPage,
  isPayosUrl,
  pendingExamPayments,
  readExamPayment,
  savePendingExamPayment,
} from './purchases';

jest.mock('../instance', () => ({
  instance: { get: jest.fn(), post: jest.fn() },
}));
jest.mock('../media', () => ({ resolveMediaUrl: jest.fn() }));
jest.mock('../offline/store', () => {
  const memory = new Map<string, unknown>();
  return {
    isOffline: jest.fn(),
    accountScope: jest.fn(),
    readOffline: (key: string, fallback: unknown, scope: string) =>
      memory.get(scope + ':' + key) ?? fallback,
    writeOffline: (key: string, value: unknown, scope: string) =>
      memory.set(scope + ':' + key, value),
  };
});

test('recognizes only the success page for the active payOS link', () => {
  expect(isPayosSuccessPage(url + '/success/', url)).toBe(true);
  expect(isPayosSuccessPage(url + '/success?lang=vi', url + '?lang=vi')).toBe(
    true,
  );
  expect(
    isPayosSuccessPage(
      'https://next.pay.payos.vn/web/1234567890123456/success',
      url,
    ),
  ).toBe(true);
  expect(isPayosSuccessPage(url, url)).toBe(false);
  expect(isPayosSuccessPage(url + '/cancel/', url)).toBe(false);
  expect(isPayosSuccessPage(url + '/success/anything', url)).toBe(false);
  expect(
    isPayosSuccessPage(
      'https://pay.payos.vn/web/0000000000000000/success/',
      url,
    ),
  ).toBe(false);
  expect(
    isPayosSuccessPage(
      url.replace('pay.payos.vn', 'pay.payos.vn.example.org') + '/success/',
      url,
    ),
  ).toBe(false);
});

const id = '30567ba5-abde-4f8e-913d-83c778ea21ef';
const url = 'https://pay.payos.vn/web/1234567890123456';
const order = {
  id,
  examId: 2,
  examTitle: 'Đề 2',
  amount: 2000,
  currency: 'VND',
  status: 'pending',
  accessGranted: false,
  checkoutUrl: url,
};
const signal = new AbortController().signal;
const section = {
  order: 1,
  questionCount: 2,
  skill: 'READING',
  skills: ['READING'],
  sectionQuestions: [],
};
const locked = {
  id: 2,
  title: 'Đề 2',
  hskLevel: 1,
  totalQuestions: 2,
  sections: [section],
  access: {
    canAttempt: false,
    isPurchased: false,
    isFree: false,
    price: 2000,
    currency: 'VND',
  },
};

function detail(data: unknown, cached = false) {
  (instance.get as jest.Mock).mockResolvedValue({
    headers: { get: () => (cached ? '1' : null) },
    json: async () => data,
  });
  return getPurchaseExam(2, signal);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(accountScope).mockReturnValue('api|1');
  jest.mocked(isOffline).mockReturnValue(false);
});

test('accepts the exact payOS authority and only the return for this exam and order', () => {
  expect(isPayosUrl(url)).toBe(true);
  for (const address of [
    'https://pay.payos.vn.example.org/web',
    'https://someone@pay.payos.vn/web',
    'https://pay.payos.vn:8123/web',
    'http://pay.payos.vn/web',
  ]) {
    expect(isPayosUrl(address)).toBe(false);
  }
  const callback = websiteUrl + '/exams/2?payment=' + id;
  expect(isPaymentReturn(callback + '&status=PAID', 2, id)).toBe(true);
  expect(
    isPaymentReturn(callback.replace('/2?', '/2/?') + '&status=PAID', 2, id),
  ).toBe(true);
  for (const address of [
    callback.replace('/2?', '/3?'),
    callback + '&payment=another',
    callback.replace(websiteUrl, 'https://example.org'),
  ]) {
    expect(isPaymentReturn(address, 2, id)).toBe(false);
  }
});

test('requires matching exam, order, status and VND amount from the API', () => {
  expect(readExamPayment(order, 2, id)).toEqual(order);
  for (const change of [
    { id: 'c02c4f86-3a2c-48ab-8b5f-ce083c7dfbc8' },
    { examId: 8 },
    { status: 'paid' },
    { accessGranted: true },
    { currency: 'USD' },
    { amount: 0 },
    { checkoutUrl: 'https://example.org' },
  ]) {
    expect(() => readExamPayment({ ...order, ...change }, 2, id)).toThrow();
  }
});

test('checks all skills supplied by the backend and accepts existing per-section labels', async () => {
  await expect(detail(locked)).resolves.toMatchObject({
    id: '2',
    access: locked.access,
  });
  await expect(
    detail({
      ...locked,
      sections: [{ ...section, skills: ['READING', 'SPEAKING'] }],
    }),
  ).rejects.toThrow(/kỹ năng/);
  await expect(
    detail({ ...locked, sections: [{ ...section, skills: undefined }] }),
  ).resolves.toMatchObject({ readingCount: 2 });
  await expect(
    detail({
      ...locked,
      sections: [{ ...section, skill: undefined, skills: undefined }],
    }),
  ).rejects.toThrow(/kỹ năng/);
  await expect(
    detail({
      ...locked,
      sections: [{ ...section, skill: 'SPEAKING', skills: undefined }],
    }),
  ).rejects.toThrow(/kỹ năng/);
  await expect(detail({ ...locked, sections: [] })).rejects.toThrow();
  await expect(
    detail({
      ...locked,
      totalQuestions: 1,
      sections: [{ ...section, questionCount: 1, skills: undefined }],
    }),
  ).resolves.toMatchObject({ totalQuestions: 1 });
  await expect(detail({ ...locked, access: undefined })).rejects.toThrow();
  await expect(detail({ ...locked, id: 7 })).rejects.toThrow();
  await expect(detail({ ...locked, totalQuestions: 0 })).rejects.toThrow();
  await expect(detail(locked, true)).rejects.toThrow(/kết nối/);
  jest.mocked(isOffline).mockReturnValue(true);
  await expect(detail(locked)).rejects.toThrow(/kết nối/);
});

test('accepts the deployed shape of HSK 1 exam H11334 with twenty questions in each section', async () => {
  const sections = [
    {
      order: 1,
      title: 'Nghe hiểu',
      questionCount: 20,
      skill: 'LISTENING',
      sectionQuestions: [],
    },
    {
      order: 2,
      title: 'Đọc hiểu',
      questionCount: 20,
      skill: 'READING',
      sectionQuestions: [],
    },
  ];
  (instance.get as jest.Mock).mockResolvedValue({
    headers: { get: () => null },
    json: async () => ({
      ...locked,
      id: 19,
      totalQuestions: 40,
      sections,
    }),
  });
  await expect(getPurchaseExam(19, signal)).resolves.toMatchObject({
    id: '19',
    totalQuestions: 40,
    listeningCount: 20,
    readingCount: 20,
  });
});

test('creates an order for the selected exam without supplying price or user id', async () => {
  (instance.post as jest.Mock).mockReturnValue({ json: async () => order });
  await expect(checkoutExam(2, signal)).resolves.toEqual(order);
  expect(instance.post).toHaveBeenCalledWith('exam-payments/exams/2/checkout', {
    signal,
    retry: 0,
  });
  (instance.post as jest.Mock).mockReturnValue({
    json: async () => ({ accessGranted: true }),
  });
  await expect(checkoutExam(2, signal)).resolves.toBeNull();
});

test('restores open order IDs only within their backend, account and level', () => {
  savePendingExamPayment(1, 2, id, 'api|1');
  expect(pendingExamPayments(1)).toEqual([{ examId: 2, paymentId: id }]);
  expect(pendingExamPayments(2)).toEqual([]);
  for (const scope of ['api|2', 'other-api|1']) {
    jest.mocked(accountScope).mockReturnValue(scope);
    expect(pendingExamPayments(1)).toEqual([]);
    savePendingExamPayment(1, 2, null, 'api|1');
  }
  jest.mocked(accountScope).mockReturnValue('api|1');
  expect(pendingExamPayments(1)).toHaveLength(1);
  savePendingExamPayment(1, 2, null, 'api|1');
  expect(pendingExamPayments(1)).toEqual([]);
});
