import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, FlatList, ActivityIndicator, Modal, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Keyboard, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppAlert } from '@/services/feedback/appAlert';
import { ScreenHeader } from '@/components/molecules';
import { HskExamCard } from './HskExamCard';
import ExamPurchaseModal from './ExamPurchaseModal';
import { examSaleIssue, payosEnabled, pendingExamPayments, trackedExamPayments } from '@/services/exams/purchases';
import { isOffline } from '@/services/offline/store';
import { examsApi, ExamResponseMismatchError } from '@/services/exams/api';
import { transformBackendExamToApp } from '@/services/exams/transformers';
import { HskExam, ExamResult } from '../../types';
import { ms, hs, vs, useTheme, useControlSizes } from '@/theme';
import InputError from '@/components/atoms/InputError';
import IconButton from '@/components/atoms/IconButton';
import PopupCloseIcon from '@/components/atoms/PopupCloseIcon';

interface Props {
  hskLevel: number;
  onBack: () => void;
  onSelectExam?: (examId: string, durationMin: number) => void;
  examResults?: Record<string, ExamResult>;
  onViewResult?: (examId: string) => void;
}

export const HskExamListView = ({ hskLevel, onBack, onSelectExam, examResults, onViewResult }: Props) => {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const gridPadding = hs(12);
  const cardWidth = (width - left - right - gridPadding * 2) * 0.48;
  const controlSizes = useControlSizes();
  // Align the icon with the first line, regardless of how many lines the title wraps to.
  const closeButtonTop = ms(24) + (ms(26) * fontScale - controlSizes.touchTarget) / 2;
  const [fullList, setFullList] = useState<HskExam[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const generation = useRef(0);
  const requestInFlight = useRef(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedExam, setSelectedExam] = useState<HskExam | null>(null);
  const [purchase, setPurchase] = useState<{ id: number; visible: boolean }>();
  const closePurchase = useCallback(() => setPurchase(undefined), []);
  const returnToList = useCallback(() => {
    setPurchase(current => current?.visible ? { ...current, visible: false } : current);
  }, []);
  const refreshedExams = useRef(new Map<string, HskExam>());
  const updateExam = useCallback((detail: HskExam) => {
    refreshedExams.current.set(detail.id, detail);
    setFullList(list => list.map(item => item.id === detail.id ? detail : item));
  }, []);
  const [examTime, setExamTime] = useState<string>('');
  const [examTimeError, setExamTimeError] = useState<string>();

  const loadPage = useCallback(async (nextPage: number, requestGeneration: number) => {
    requestInFlight.current = true;
    try {
      const response = await examsApi.getExams({ hskLevel, page: nextPage, limit: 10 });
      if (generation.current !== requestGeneration) return;
      const exams = response.data.map((exam) => refreshedExams.current.get(String(exam.id)) ?? transformBackendExamToApp(exam, true));
      setFullList(previous => nextPage === 1 ? exams : [...previous, ...exams]);
      setPage(nextPage);
      setTotalPages(response.totalPages);
    } catch (error) {
      if (generation.current === requestGeneration) AppAlert.error('Không thể tải đề thi', error instanceof ExamResponseMismatchError ? error.message : 'Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      if (generation.current === requestGeneration) {
        requestInFlight.current = false;
        setIsLoading(false);
        setIsLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [hskLevel]);

  useEffect(() => {
    const requestGeneration = ++generation.current;
    refreshedExams.current.clear();
    setFullList([]);
    setPage(0);
    setTotalPages(1);
    setSelectedExam(null);
    const saved = payosEnabled ? pendingExamPayments(hskLevel)[0] : undefined;
    setPurchase(saved ? { id: saved.examId, visible: !saved.state } : undefined);
    setIsLoading(true);
    setIsLoadingMore(false);
    setRefreshing(false);
    void loadPage(1, requestGeneration);
    return () => { generation.current += 1; };
  }, [loadPage, hskLevel]);

  const handlePressExam = (item: HskExam) => {
    if (item.access?.canAttempt !== true && payosEnabled && item.totalQuestions && !item.unsupportedSkills?.length) {
      if (isOffline()) AppAlert.info('Đang ngoại tuyến', 'Kết nối mạng để kiểm tra hoặc mua đề này.');
      else setPurchase({ id: Number(item.id), visible: true });
      return;
    }
    const problem = examSaleIssue(item);
    if (problem || !item.access?.canAttempt) {
      AppAlert.warning('Chưa thể làm đề', problem || 'Đề thi chưa được mở khóa.');
      return;
    }
    setSelectedExam(item);
    setExamTimeError(undefined);
    setExamTime(item.timeLimit.toString());
    console.log('[HskExamListView] selectedExam set, Modal should open');
  };

  const handleStartExam = () => {
    console.log('[HskExamListView] handleStartExam called, selectedExam:', selectedExam?.id);
    if (selectedExam) {
      const duration = Number(examTime);
      if (!/^\d+$/.test(examTime) || !Number.isInteger(duration) || duration < 1 || duration > 180) {
        setExamTimeError('Vui lòng nhập thời gian từ 1 đến 180 phút.');
        return;
      }
      onSelectExam?.(selectedExam.id, duration);
      setSelectedExam(null);
    }
  };

  const handleLoadMore = () => {
    if (!requestInFlight.current && page < totalPages) {
      setIsLoadingMore(true);
      void loadPage(page + 1, generation.current);
    }
  };

  const orders = new Map(trackedExamPayments(hskLevel).map(order => [order.examId, order.state ?? 'pending'] as const));
  const refreshList = () => {
    if (refreshing) return;
    setRefreshing(true);
    refreshedExams.current.clear();
    void loadPage(1, ++generation.current);
  };

  if (isLoading && !purchase) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScreenHeader title={`HSK ${hskLevel} - Đề thi thử`} titleNumberOfLines={2} onBack={onBack} />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#1E3A8A" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title={`HSK ${hskLevel} - Đề thi thử`} titleNumberOfLines={2} onBack={onBack} />

      <FlatList
        data={fullList}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: 'space-between', marginBottom: vs(16) }}
        contentContainerStyle={{ paddingHorizontal: gridPadding, paddingTop: vs(8), paddingBottom: vs(80) }}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={refreshList}
        renderItem={({ item, index }) => (
          <HskExamCard 
            key={item.id} 
            item={item} 
            order={orders.get(Number(item.id))}
            ordinal={index + 1}
            width={cardWidth}
            onPress={() => handlePressExam(item)} 
            result={examResults?.[item.id]}
            onHistoryPress={() => onViewResult?.(item.id)}
          />
        )}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          <View style={{ alignItems: 'center', marginTop: vs(12), marginBottom: vs(16) }}>
            {page >= totalPages && (
              <Text style={{ color: '#9CA3AF', fontSize: ms(14), fontWeight: '500' }}>
                Đã hiển thị toàn bộ {fullList.length} đề thi
              </Text>
            )}
          </View>
        }
      />

      {purchase && <ExamPurchaseModal key={purchase.id} examId={purchase.id} level={hskLevel}
        listedExam={fullList.find(item => Number(item.id) === purchase.id)} onExamChange={updateExam}
        visible={purchase.visible} onReturnToList={returnToList} onClose={closePurchase} />}

      {isLoadingMore && (
        <View style={{
          position: 'absolute', bottom: vs(24), alignSelf: 'center',
          backgroundColor: 'rgba(17, 24, 39, 0.92)', borderRadius: ms(24),
          flexDirection: 'row', alignItems: 'center', paddingHorizontal: hs(16), paddingVertical: vs(10),
        }}>
          <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: hs(8) }} />
          <Text style={{ color: '#FFFFFF', fontSize: ms(14), fontWeight: '700' }}>Đang tải thêm...</Text>
        </View>
      )}

      {/* Time Selection Modal */}
      <Modal
        visible={!!selectedExam}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedExam(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <TouchableOpacity 
            activeOpacity={1} 
            onPress={() => Keyboard.dismiss()} 
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}
          >
            <TouchableOpacity 
              activeOpacity={1} 
              onPress={() => {}} 
              style={{
                width: '80%',
                maxWidth: 420,
                maxHeight: '90%',
                backgroundColor: colors.dialogBackground,
                borderRadius: ms(16),
                position: 'relative'
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: ms(56), paddingVertical: ms(24) }}>
                <Text
                  accessibilityRole="header"
                  textBreakStrategy="balanced"
                  lineBreakStrategyIOS="standard"
                  style={{ flex: 1, minWidth: 0, fontSize: ms(18), lineHeight: ms(26), includeFontPadding: false, fontWeight: '700', color: colors.dialogText, textAlign: 'center' }}
                >
                  {selectedExam?.name}
                </Text>
                <IconButton
                  accessibilityLabel="Đóng chọn thời gian làm bài"
                  style={{ position: 'absolute', top: closeButtonTop, right: ms(8) }}
                  onPress={() => { Keyboard.dismiss(); setSelectedExam(null); }}
                  renderIcon={() => <PopupCloseIcon />}
                />
              </View>
              <ScrollView
                bounces={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={{ paddingHorizontal: ms(24), paddingBottom: ms(28) }}
              >
              <Text style={{ fontSize: ms(14), fontWeight: '700', color: colors.dialogText, marginBottom: vs(8) }}>
                Thời gian (phút)
              </Text>

              <TextInput
                style={{
                  borderWidth: 1.5,
                  borderColor: examTimeError ? colors.red500 : colors.dialogBorder,
                  borderRadius: ms(8),
                  paddingHorizontal: hs(12),
                  paddingVertical: vs(10),
                  fontSize: ms(16),
                  color: colors.dialogText,
                  fontWeight: '600',
                  marginBottom: vs(4),
                  backgroundColor: colors.dialogBackground
                }}
                keyboardType="numeric"
                value={examTime}
                onChangeText={value => { setExamTime(value); setExamTimeError(undefined); }}
              />
              <InputError message={examTimeError} />
              <Text style={{ fontSize: ms(14), color: colors.dialogText, marginBottom: vs(28) }}>
                Từ 1 đến 180 phút
              </Text>

              <TouchableOpacity
                style={{
                  backgroundColor: colors.primaryAction,
                  borderRadius: ms(8),
                  paddingVertical: vs(14),
                  alignItems: 'center'
                }}
                onPress={handleStartExam}
              >
                <Text style={{ color: '#FFFFFF', fontSize: ms(16), fontWeight: '700' }}>Bắt đầu làm bài</Text>
              </TouchableOpacity>
              </ScrollView>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};
