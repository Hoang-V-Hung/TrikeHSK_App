import React, { useEffect, useSyncExternalStore } from 'react';
import { ScrollView, View } from 'react-native';
import { ScreenHeader } from '@/components/molecules';
import { SafeScreen } from '@/components/templates';
import { AppAlert } from '@/services/feedback/appAlert';

import { useTheme, hs, vs } from '@/theme';

import { ActivityTimeCard } from './components/ActivityTimeCard';
import { LearningTimeCard } from './components/LearningTimeCard';
import { WeeklyChartCard } from './components/WeeklyChartCard';
import { VocabularyStatsCard } from '@/screens/Home/components';
import { useDashboardStats } from '@/services/analytics/useAnalytics';
import { getPendingStudyCount, subscribeStudyEvents } from '@/services/analytics/recording';

export function StatisticsContent() {
  const { colors } = useTheme();
  const { data: dashboardData, isError } = useDashboardStats();
  const pendingCount = useSyncExternalStore(subscribeStudyEvents, getPendingStudyCount, getPendingStudyCount);
  const dataStatus = isError ? 'Không tải được' : !dashboardData ? 'Đang tải…' : undefined;
  useEffect(() => { if (isError) AppAlert.error('Chưa tải được thống kê', 'Vui lòng kiểm tra kết nối và thử lại.'); }, [isError]);

  return (
    <SafeScreen edges={['top', 'left', 'right']} style={{ backgroundColor: colors.surface }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: vs(24) }}
        showsVerticalScrollIndicator={false}
      >
        {/* ================= HEADER ================= */}
        <ScreenHeader variant="page" title="Thống kê học tập" subtitle="Toàn bộ hành trình học của bạn, tính đến hôm nay." />

        {/* ================= CARDS ================= */}
        <LearningTimeCard
          dataStatus={dataStatus}
          timeToday={dashboardData?.timeToday ?? 0}
          time7Days={dashboardData?.time7Days ?? 0}
          timeTotal={dashboardData?.timeTotal ?? 0}
          timeTodaySeconds={dashboardData?.timeTodaySeconds}
          time7DaysSeconds={dashboardData?.time7DaysSeconds}
          timeTotalSeconds={dashboardData?.timeTotalSeconds}
          pendingCount={pendingCount}
        />
        <WeeklyChartCard
          dataStatus={dataStatus}
          chart7Days={dashboardData?.chart7DaysSeconds?.map(seconds => seconds / 3600) ?? dashboardData?.chart7Days ?? []}
          chart7Dates={dashboardData?.chart7Dates}
          averagePerDay={dashboardData?.weekAverageSeconds !== undefined ? dashboardData.weekAverageSeconds / 3600 : dashboardData?.averagePerDay ?? 0}
          totalDaysStudied={dashboardData?.weekDaysStudied ?? dashboardData?.totalDaysStudied ?? 0}
          longestStreak={dashboardData?.weekLongestStreak ?? dashboardData?.longestStreak ?? 0}
        />
        <ActivityTimeCard dataStatus={dataStatus} activityTimes={dashboardData?.activityTimes} />
        
        <View style={{ paddingHorizontal: hs(16), marginBottom: vs(16) }}>
          <VocabularyStatsCard />
        </View>

      </ScrollView>
    </SafeScreen>
  );
}

export default StatisticsContent;
