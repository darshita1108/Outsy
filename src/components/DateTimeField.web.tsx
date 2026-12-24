import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/themeStore';
import { radius, typography } from '../theme/tokens';
import { toLocalDateString } from '../lib/validation';
import type { DateTimeFieldProps } from './DateTimeField';

export { formatFieldValue, toPickerDate } from './DateTimeField.shared';
export type { DateTimeFieldProps } from './DateTimeField';

/** Web: real browser date/time controls (calendar + clock popovers), constrained by min/max. */
export function DateTimeField({
  label,
  mode,
  value,
  onChange,
  minimumDate,
  maximumDate,
  error,
  hint,
  minuteInterval = 5,
}: DateTimeFieldProps) {
  const theme = useTheme();

  const input = React.createElement('input', {
    type: mode,
    value,
    'aria-label': label,
    'aria-invalid': Boolean(error),
    min: mode === 'date' && minimumDate ? toLocalDateString(minimumDate) : undefined,
    max: mode === 'date' && maximumDate ? toLocalDateString(maximumDate) : undefined,
    step: mode === 'time' ? minuteInterval * 60 : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onClick: (e: { currentTarget: { showPicker?: () => void } }) => {
      try {
        e.currentTarget.showPicker?.();
      } catch {
        // showPicker is unsupported or blocked; the native control still works
      }
    },
    style: {
      width: '100%',
      boxSizing: 'border-box',
      minHeight: 48,
      padding: '0 13px',
      fontSize: 15,
      fontFamily: 'inherit',
      color: value ? theme.text : theme.textMuted,
      backgroundColor: theme.surface,
      border: `1px solid ${error ? theme.error : theme.borderStrong}`,
      borderRadius: radius.md,
      outline: 'none',
      colorScheme: theme.mode === 'dark' ? 'dark' : 'light',
      cursor: 'pointer',
    },
  });

  return (
    <View style={styles.group}>
      <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
      {input}
      {error ? (
        <Text style={[typography.caption, { color: theme.error }]}>{error}</Text>
      ) : hint ? (
        <Text style={[typography.caption, { color: theme.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function DatePicker(props: Omit<DateTimeFieldProps, 'mode'>) {
  return <DateTimeField {...props} mode="date" />;
}

export function TimePicker(props: Omit<DateTimeFieldProps, 'mode'>) {
  return <DateTimeField {...props} mode="time" />;
}

const styles = StyleSheet.create({
  group: { gap: 6 },
});
