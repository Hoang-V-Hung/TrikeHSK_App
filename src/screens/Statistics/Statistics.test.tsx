import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeScreen } from '@/components/templates';
import { StatisticsContent } from './Statistics';

jest.mock('@/components/templates', () => ({
  SafeScreen: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock('@/components/molecules', () => ({ ScreenHeader: () => null }));
jest.mock('@/screens/Home/components', () => ({
  VocabularyStatsCard: () => null,
}));
jest.mock('@/services/feedback/appAlert', () => ({ AppAlert: {} }));
jest.mock('@/services/analytics/useAnalytics', () => ({
  useDashboardStats: () => ({ data: {} }),
}));
jest.mock('@/services/analytics/recording', () => ({
  getPendingStudyCount: () => 0,
  subscribeStudyEvents: () => () => {},
}));
jest.mock('./components/LearningTimeCard', () => ({
  LearningTimeCard: () => null,
}));
jest.mock('./components/WeeklyChartCard', () => ({
  WeeklyChartCard: () => null,
}));
jest.mock('./components/ActivityTimeCard', () => ({
  ActivityTimeCard: () => null,
}));
jest.mock('@/theme', () => ({
  useTheme: () => ({ colors: { surface: 'white' } }),
  hs: (value: number) => value,
  vs: (value: number) => value,
}));

test('keeps the statistics header below the status bar without padding the tab bar edge', () => {
  render(<StatisticsContent />);
  expect(screen.UNSAFE_getByType(SafeScreen).props.edges).toEqual([
    'top',
    'left',
    'right',
  ]);
});
