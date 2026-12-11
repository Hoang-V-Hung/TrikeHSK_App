import React from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { examsApi } from '@/services/exams/api';
import { HskExamCard } from './HskExamCard';
import ExamPurchaseModal from './ExamPurchaseModal';
import { HskExamListView } from './HskExamListView';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@/theme', () => ({
  ms: (value: number) => value,
  vs: (value: number) => value,
  hs: (value: number) => value,
  useTheme: () => ({ colors: {} }),
  useControlSizes: () => ({ touchTarget: 48 }),
}));
jest.mock('@/components/molecules', () => ({ ScreenHeader: () => null }));
jest.mock('@/components/atoms/IconButton', () => () => null);
jest.mock('@/components/atoms/PopupCloseIcon', () => () => null);
jest.mock('@/components/atoms/InputError', () => () => null);
jest.mock('./ExamPurchaseModal', () => () => null);
jest.mock('@/services/media', () => ({ resolveMediaUrl: jest.fn() }));
jest.mock('@/services/offline/store', () => ({
  isOffline: () => false,
  readOffline: () => [],
  accountScope: () => 'api|1',
}));
jest.mock('@/services/instance', () => ({ instance: {} }));
jest.mock('@/services/feedback/appAlert', () => ({
  AppAlert: { error: jest.fn() },
}));
jest.mock('@/services/exams/api', () => ({
  examsApi: { getExams: jest.fn() },
}));

const getExams = jest.mocked(examsApi.getExams);
const initialPlatform = Platform.OS;
const sample = {
  id: 2,
  hskLevel: 1,
  title: 'HSK 1 · Đề mẫu CTI · 40 câu',
  totalQuestions: 40,
};
const exam = {
  id: 19,
  hskLevel: 1,
  title: 'HSK 1 · Đề H11334 · 40 câu',
  totalQuestions: 40,
};

afterEach(() => {
  Platform.OS = initialPlatform;
});

test.each([
  {
    os: 'ios',
    width: 320,
    fontScale: 1,
    sideInset: 0,
    cardWidth: 142.08,
  },
  {
    os: 'ios',
    width: 390,
    fontScale: 1,
    sideInset: 0,
    cardWidth: 175.68,
  },
  {
    os: 'ios',
    width: 390,
    fontScale: 1.3,
    sideInset: 0,
    cardWidth: 175.68,
  },
  {
    os: 'android',
    width: 360,
    fontScale: 1,
    sideInset: 0,
    cardWidth: 161.28,
  },
  {
    os: 'ios',
    width: 320,
    fontScale: 1.6,
    sideInset: 0,
    cardWidth: 142.08,
  },
  {
    os: 'ios',
    width: 844,
    fontScale: 1,
    sideInset: 47,
    cardWidth: 348.48,
  },
] as const)(
  'keeps the original grid and clips the ordinal at $os $width dp with font scale $fontScale',
  async ({ os, width, fontScale, sideInset, cardWidth }) => {
    Platform.OS = os;
    jest
      .mocked(useWindowDimensions)
      .mockReturnValue({ width, height: 844, fontScale, scale: 2 });
    jest.mocked(useSafeAreaInsets).mockReturnValue({
      top: 44,
      left: sideInset,
      right: sideInset,
      bottom: 34,
    });
    getExams.mockResolvedValue({
      data: [sample, exam],
      totalPages: 1,
      page: 1,
      limit: 10,
      total: 2,
    });
    render(<HskExamListView hskLevel={1} onBack={jest.fn()} />);
    await screen.findByText(sample.title);
    expect(screen.getByText(exam.title).props.numberOfLines).toBe(2);
    expect(screen.getByText('01').props.allowFontScaling).toBe(false);
    expect(screen.getByText('02').props.numberOfLines).toBe(1);
    expect(screen.queryByText('34')).toBeNull();
    expect(screen.getAllByText('40 phút')).toHaveLength(2);
    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: /Đề H11334/ }).props.style,
      ),
    ).toMatchObject({ overflow: 'hidden', borderWidth: 1.5 });
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(2);
    for (const card of screen.UNSAFE_getAllByType(HskExamCard)) {
      expect(card.props.width).toBeCloseTo(cardWidth, 2);
    }
    expect(screen.UNSAFE_getByType(SafeAreaView).props.edges).toContain('top');
  },
);

test('continues numbering in server display order on the next page', async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, fontScale: 1, scale: 3 });
  jest
    .mocked(useSafeAreaInsets)
    .mockReturnValue({ top: 47, left: 0, right: 0, bottom: 34 });
  const pagination = { totalPages: 2, limit: 10, total: 3 };
  getExams.mockResolvedValueOnce({
    ...pagination,
    page: 1,
    data: [sample, exam],
  });
  getExams.mockResolvedValueOnce({
    ...pagination,
    page: 2,
    data: [{ ...exam, id: 15, title: 'HSK 1 · Đề H11329 · 40 câu' }],
  });
  render(<HskExamListView hskLevel={1} onBack={jest.fn()} />);
  await screen.findByText('02');
  fireEvent(screen.UNSAFE_getByType(FlatList), 'endReached');
  expect(await screen.findByText('03')).toBeTruthy();
  expect(
    screen
      .UNSAFE_getAllByType(HskExamCard)
      .map((card) => [card.props.item.id, card.props.ordinal]),
  ).toEqual([
    ['2', 1],
    ['19', 2],
    ['15', 3],
  ]);
});

test('returning from checkout hides the modal while keeping its pending order attached to the list', async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, fontScale: 1, scale: 3 });
  jest
    .mocked(useSafeAreaInsets)
    .mockReturnValue({ top: 47, left: 0, right: 0, bottom: 34 });
  getExams.mockResolvedValue({
    totalPages: 1,
    page: 1,
    limit: 10,
    total: 1,
    data: [
      {
        ...exam,
        access: {
          canAttempt: false,
          isPurchased: false,
          isFree: false,
          price: 2000,
          currency: 'VND',
        },
      },
    ],
  });
  render(<HskExamListView hskLevel={1} onBack={jest.fn()} />);
  await screen.findByText(exam.title);
  const card = screen.getByRole('button', { name: /Đề H11334/ });
  fireEvent.press(card);
  const purchase = () => screen.UNSAFE_getByType(ExamPurchaseModal);
  expect(purchase().props).toMatchObject({ examId: exam.id, visible: true });
  act(() => purchase().props.onReturnToList());
  expect(purchase().props).toMatchObject({ examId: exam.id, visible: false });
  fireEvent.press(card);
  expect(purchase().props).toMatchObject({ examId: exam.id, visible: true });
});
