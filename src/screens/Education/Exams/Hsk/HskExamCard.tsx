import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ms, useTheme } from '@/theme';
import {
  formatExamPrice,
  hasExamPrice,
  payosEnabled,
} from '@/services/exams/purchases';
import type { ExamResult, HskExam } from '../../types';

interface Props {
  item: HskExam;
  order?: 'pending' | 'checking' | 'paid';
  compact: boolean;
  onPress: () => void;
  result?: ExamResult;
  onHistoryPress?: () => void;
}

export function HskExamCard({
  item,
  order,
  compact,
  onPress,
  result,
  onHistoryPress,
}: Props) {
  const { colors } = useTheme();
  const access = item.access;
  let action = 'Kiểm tra quyền';
  if (!item.totalQuestions) action = 'Chưa có câu hỏi';
  else if (item.unsupportedSkills?.length) action = 'Chưa hỗ trợ trên app';
  else if (access?.canAttempt) {
    action = access.isFree
      ? 'Miễn phí · Làm bài'
      : access.isPurchased
        ? 'Đã mua · Làm bài'
        : 'Làm bài';
  } else if (order) {
    action =
      order === 'pending'
        ? 'Đơn đang chờ · Kiểm tra'
        : 'Kiểm tra quyền làm bài';
  } else if (hasExamPrice(access)) {
    action = payosEnabled
      ? `Mua đề · ${formatExamPrice(access.price)}`
      : 'Đề đã khóa';
  }
  const title =
    item.name
      .replace(/^HSK\s+\d+\s*·\s*/i, '')
      .replace(/\s*·\s*\d+\s*câu$/i, '') || item.name;
  const details = `${item.totalQuestions ?? 0} câu hỏi · ${item.timeLimit} phút`;

  return (
    <View style={{ width: compact ? '100%' : '49%', marginBottom: 12 }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${details}, ${action}`}
        activeOpacity={0.75}
        onPress={onPress}
        style={{
          backgroundColor: colors.dialogBackground,
          borderColor: colors.dialogBorder,
          borderWidth: 1,
          borderRadius: 12,
          padding: 14,
          gap: 8,
        }}
      >
        <Text
          style={{
            color: colors.dialogText,
            fontSize: ms(17),
            fontWeight: '700',
          }}
        >
          {title}
        </Text>
        <Text style={{ color: colors.gray400, fontSize: ms(14) }}>
          {details}
        </Text>
        <Text
          style={{
            color: colors.primaryAction,
            fontSize: ms(14),
            fontWeight: '700',
          }}
        >
          {action}
        </Text>
      </TouchableOpacity>
      {result && (
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.75}
          onPress={onHistoryPress}
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            minHeight: 44,
            gap: 8,
            paddingHorizontal: 14,
            paddingVertical: 8,
          }}
        >
          <Text
            style={{
              color: colors.primaryAction,
              fontSize: ms(14),
              fontWeight: '600',
            }}
          >
            Lịch sử làm bài
          </Text>
          <Text
            style={{
              color: colors.dialogText,
              fontSize: ms(14),
              fontWeight: '700',
            }}
          >
            {result.score === null ? 'Chưa chấm tự động' : `${result.score}%`}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
