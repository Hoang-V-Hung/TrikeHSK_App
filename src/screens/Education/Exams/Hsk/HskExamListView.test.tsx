import React from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { render, screen } from '@testing-library/react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { examsApi } from '@/services/exams/api';
import { HskExamCard } from './HskExamCard';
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

afterEach(() => {
  Platform.OS = initialPlatform;
});

test.each([
  {
    os: 'ios',
    width: 320,
    fontScale: 1,
    sideInset: 0,
    columns: 2,
    cardWidth: 140,
  },
  {
    os: 'ios',
    width: 390,
    fontScale: 1,
    sideInset: 0,
    columns: 2,
    cardWidth: 175,
  },
  {
    os: 'ios',
    width: 390,
    fontScale: 1.3,
    sideInset: 0,
    columns: 2,
    cardWidth: 175,
  },
  {
    os: 'android',
    width: 360,
    fontScale: 1,
    sideInset: 0,
    columns: 2,
    cardWidth: 160,
  },
  {
    os: 'ios',
    width: 320,
    fontScale: 1.6,
    sideInset: 0,
    columns: 1,
    cardWidth: 296,
  },
  {
    os: 'ios',
    width: 844,
    fontScale: 1,
    sideInset: 47,
    columns: 2,
    cardWidth: 355,
  },
] as const)(
  'keeps titles readable at $os $width dp with font scale $fontScale',
  async ({ os, width, fontScale, sideInset, columns, cardWidth }) => {
    Platform.OS = os;
    jest
      .mocked(useWindowDimensions)
      .mockReturnValue({ width, height: 844, fontScale, scale: 2 });
    jest
      .mocked(useSafeAreaInsets)
      .mockReturnValue({
        top: 44,
        left: sideInset,
        right: sideInset,
        bottom: 34,
      });
    getExams.mockResolvedValue({
      data: [
        {
          id: 11,
          hskLevel: 1,
          title: 'HSK 1 · Đề H11329 · 40 câu',
          totalQuestions: 40,
        },
        {
          id: 19,
          hskLevel: 1,
          title: 'HSK 1 · Đề H11334 · 40 câu',
          totalQuestions: 40,
        },
      ],
      totalPages: 1,
      page: 1,
      limit: 10,
      total: 2,
    });
    render(<HskExamListView hskLevel={1} onBack={jest.fn()} />);
    await screen.findByText('Đề H11329');
    expect(screen.getByText('Đề H11334')).toBeTruthy();
    expect(screen.getByText('Đề H11329').props.numberOfLines).toBeUndefined();
    expect(screen.getByText('29').props.allowFontScaling).toBe(false);
    expect(screen.getByText('34').props.numberOfLines).toBe(1);
    expect(screen.getAllByText('40 phút')).toHaveLength(2);
    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: /HSK 1, Đề H11329/ }).props.style,
      ),
    ).toMatchObject({ overflow: 'hidden', borderWidth: 1.5 });
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(columns);
    expect(
      screen.UNSAFE_getAllByType(HskExamCard).map((card) => card.props.width),
    ).toEqual([cardWidth, cardWidth]);
    expect(screen.UNSAFE_getByType(SafeAreaView).props.edges).toContain('top');
  },
);
