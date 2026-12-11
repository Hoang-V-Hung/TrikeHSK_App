import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ms, vs, useTheme } from '@/theme';
import {
  formatExamPrice,
  hasExamPrice,
  payosEnabled,
} from '@/services/exams/purchases';
import type { ExamResult, HskExam } from '../../types';

interface Props {
  item: HskExam;
  order?: 'pending' | 'checking' | 'paid';
  width: number;
  onPress: () => void;
  result?: ExamResult;
  onHistoryPress?: () => void;
}

export function HskExamCard({
  item,
  order,
  width,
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
  const details = `${item.totalQuestions ?? 0} câu hỏi`;
  const duration = `${item.timeLimit} phút`;
  const watermarkSize = Math.min(76, width * 0.44);
  const examNumber =
    title.match(/\bH\d*(\d{2})\b/i)?.[1] ?? String(item.level).padStart(2, '0');
  const inset = width < 155 ? 10 : 14;

  return (
    <View style={{ width, marginBottom: vs(28) }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`HSK ${item.level}, ${title}, ${duration}, ${details}, ${action}`}
        activeOpacity={0.75}
        onPress={onPress}
        style={{
          backgroundColor: colors.dialogBackground,
          borderColor: result ? colors.success : '#111827',
          borderWidth: 1.5,
          borderRadius: ms(8),
          flexGrow: 1,
          justifyContent: 'space-between',
          minHeight: vs(160),
          overflow: 'hidden',
          padding: inset,
          gap: 12,
        }}
      >
        <Text
          accessible={false}
          importantForAccessibility="no"
          allowFontScaling={false}
          numberOfLines={1}
          style={{
            position: 'absolute',
            bottom: 4,
            right: 8,
            fontSize: watermarkSize,
            lineHeight: watermarkSize * 1.15,
            fontWeight: '900',
            color: 'rgba(239, 68, 68, 0.08)',
          }}
        >
          {examNumber}
        </Text>
        <View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Text
              style={{ color: '#111827', fontSize: ms(16), fontWeight: '800' }}
            >
              HSK {item.level} ·
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                flexShrink: 1,
              }}
            >
              <Text
                style={{
                  color: colors.red500,
                  fontSize: ms(14),
                  fontWeight: '700',
                  flexShrink: 1,
                }}
              >
                {duration}
              </Text>
              <Svg height={ms(14)} width={ms(14)} viewBox="0 0 24 24">
                <Circle
                  cx="12"
                  cy="12"
                  r="10"
                  fill="none"
                  stroke={colors.red500}
                  strokeWidth={2}
                />
                <Path
                  d="M12 6v6l3 2"
                  fill="none"
                  stroke={colors.red500}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>
          <Text
            style={{
              color: '#111827',
              fontSize: ms(16),
              fontWeight: '800',
              marginTop: 2,
            }}
          >
            {title}
          </Text>
        </View>
        <Text style={{ color: '#374151', fontSize: ms(14), fontWeight: '600' }}>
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
            paddingHorizontal: inset,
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
