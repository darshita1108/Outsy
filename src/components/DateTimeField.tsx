import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../store/themeStore';
import { radius, shadows, spacing, typography } from '../theme/tokens';
import { toLocalDateString, toLocalTimeString } from '../lib/validation';
import { formatFieldValue, toPickerDate } from './DateTimeField.shared';

export { formatFieldValue, toPickerDate } from './DateTimeField.shared';

export interface DateTimeFieldProps {
  label: string;
  mode: 'date' | 'time';
  /** 'YYYY-MM-DD' for dates, 'HH:mm' for times, '' when unset. */
  value: string;
  onChange: (value: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  /** Where the picker opens when no value is set yet. */
  initialPickerDate?: Date;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  minuteInterval?: 1 | 5 | 10 | 15 | 30;
}

export function DateTimeField({
  label,
  mode,
  value,
  onChange,
  minimumDate,
  maximumDate,
  initialPickerDate,
  placeholder,
  error,
  hint,
  minuteInterval = 5,
}: DateTimeFieldProps) {
  const theme = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const pickerDate = toPickerDate(mode, value, initialPickerDate);
  const display = formatFieldValue(mode, value);

  const emit = (d: Date) =>
    onChange(mode === 'date' ? toLocalDateString(d) : toLocalTimeString(d));

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: pickerDate,
        mode,
        is24Hour: false,
        minimumDate: mode === 'date' ? minimumDate : undefined,
        maximumDate: mode === 'date' ? maximumDate : undefined,
        onChange: (event: DateTimePickerEvent, d?: Date) => {
          if (event.type === 'set' && d) emit(d);
        },
      });
    } else {
      if (!value) emit(pickerDate);
      setIosOpen(true);
    }
  };

  return (
    <View style={styles.group}>
      <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}${display ? `, ${display}` : ''}`}
        onPress={open}
        style={[
          styles.field,
          {
            backgroundColor: theme.surface,
            borderColor: error ? theme.error : iosOpen ? theme.text : theme.borderStrong,
          },
        ]}
      >
        <Ionicons
          name={mode === 'date' ? 'calendar-outline' : 'time-outline'}
          size={18}
          color={theme.textMuted}
        />
        <Text style={[styles.value, { color: display ? theme.text : theme.textMuted }]}>
          {display ?? placeholder ?? (mode === 'date' ? 'Select date' : 'Select time')}
        </Text>
        <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
      </Pressable>

      {/* Full-width centered modal prevents iOS inline calendar arrows from ever overflowing narrow cards */}
      {Platform.OS === 'ios' ? (
        <Modal
          visible={iosOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIosOpen(false)}
        >
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
            onPress={() => setIosOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.iosModalCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                shadows.elevated,
              ]}
            >
              <View style={[styles.iosModalHeader, { borderBottomColor: theme.border }]}>
                <Text style={[typography.h3, { color: theme.text }]}>{label}</Text>
                <Pressable
                  onPress={() => setIosOpen(false)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Done selecting"
                  style={[styles.donePill, { backgroundColor: theme.primary }]}
                >
                  <Text style={[typography.captionStrong, { color: theme.primaryText }]}>
                    Done
                  </Text>
                </Pressable>
              </View>
              <View style={styles.pickerWrap}>
                <DateTimePicker
                  value={pickerDate}
                  mode={mode}
                  display={mode === 'date' ? 'inline' : 'spinner'}
                  minimumDate={mode === 'date' ? minimumDate : undefined}
                  maximumDate={mode === 'date' ? maximumDate : undefined}
                  minuteInterval={minuteInterval}
                  themeVariant={theme.mode === 'dark' ? 'dark' : 'light'}
                  accentColor={theme.primary}
                  style={styles.nativePicker}
                  onChange={(_e, d) => d && emit(d)}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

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
  group: { gap: 6, width: '100%' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
    paddingHorizontal: 13,
  },
  value: { flex: 1, fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  iosModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  iosModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  donePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  pickerWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  nativePicker: {
    width: '100%',
    alignSelf: 'center',
  },
});
