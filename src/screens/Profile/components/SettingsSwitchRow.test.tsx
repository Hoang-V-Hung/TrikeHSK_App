import React from 'react';
import { StyleSheet, Switch } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DisplaySettingsCard } from './DisplaySettingsCard';
import { PrivacySettingsCard } from './PrivacySettingsCard';

jest.mock('@/theme', () => ({
  hs: (value: number) => value,
  ms: (value: number) => value,
  vs: (value: number) => value,
}));

test('settings labels can wrap in the remaining space while reserving room for both switches', () => {
  const setAnonymousActivity = jest.fn();
  const setShowPinyin = jest.fn();
  const labels = [
    'Hiển thị hoạt động ẩn danh trên trang chủ',
    'Hiện pinyin trong bài học',
  ];
  render(
    <>
      <PrivacySettingsCard
        anonymousActivity
        setAnonymousActivity={setAnonymousActivity}
      />
      <DisplaySettingsCard showPinyin setShowPinyin={setShowPinyin} />
    </>,
  );
  for (const label of labels) {
    const text = screen.getByText(label);
    expect(StyleSheet.flatten(text.props.style)).toMatchObject({
      flex: 1,
      minWidth: 0,
    });
    expect(text.props.numberOfLines).toBeUndefined();
    expect(screen.getByLabelText(label)).toBeTruthy();
    fireEvent(screen.getByLabelText(label), 'valueChange', false);
  }
  for (const toggle of screen.UNSAFE_getAllByType(Switch)) {
    expect(StyleSheet.flatten(toggle.props.style)).toMatchObject({
      flexShrink: 0,
    });
  }
  expect(setAnonymousActivity).toHaveBeenCalledWith(false);
  expect(setShowPinyin).toHaveBeenCalledWith(false);
});
