import React from 'react';
import { Switch, Text, View } from 'react-native';
import { ms, vs } from '@/theme';

interface Props {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

export function SettingsSwitchRow({ label, value, onValueChange }: Props) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        columnGap: 12,
        minHeight: 44,
        marginBottom: vs(6),
      }}
    >
      <Text
        style={{
          flex: 1,
          minWidth: 0,
          color: '#000000',
          fontSize: ms(16),
          fontWeight: '700',
        }}
      >
        {label}
      </Text>
      <Switch
        accessibilityLabel={label}
        style={{ flexShrink: 0 }}
        onValueChange={onValueChange}
        thumbColor="#FFFFFF"
        trackColor={{ false: '#D1D5DB', true: '#1E293B' }}
        value={value}
      />
    </View>
  );
}
