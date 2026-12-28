import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';

export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
  placeholder: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳', placeholder: '98765 43210' },
  { code: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸', placeholder: '(415) 555-0100' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧', placeholder: '7700 900077' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦', placeholder: '(416) 555-0100' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪', placeholder: '50 123 4567' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬', placeholder: '8123 4567' },
  { code: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺', placeholder: '412 345 678' },
  { code: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪', placeholder: '151 23456789' },
  { code: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷', placeholder: '6 12 34 56 78' },
  { code: 'NL', name: 'Netherlands', dialCode: '+31', flag: '🇳🇱', placeholder: '6 12345678' },
  { code: 'ES', name: 'Spain', dialCode: '+34', flag: '🇪🇸', placeholder: '612 34 56 78' },
  { code: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹', placeholder: '312 345 6789' },
  { code: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵', placeholder: '90 1234 5678' },
  { code: 'KR', name: 'South Korea', dialCode: '+82', flag: '🇰🇷', placeholder: '10 1234 5678' },
  { code: 'TH', name: 'Thailand', dialCode: '+66', flag: '🇹🇭', placeholder: '81 234 5678' },
  { code: 'ID', name: 'Indonesia', dialCode: '+62', flag: '🇮🇩', placeholder: '812 3456 7890' },
  { code: 'BR', name: 'Brazil', dialCode: '+55', flag: '🇧🇷', placeholder: '11 91234 5678' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', flag: '🇲🇽', placeholder: '55 1234 5678' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦', placeholder: '82 123 4567' },
  { code: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿', placeholder: '21 123 4567' },
];

export function getDefaultCountry(): CountryOption {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    if (tz.startsWith('America/Toronto') || tz.startsWith('America/Vancouver')) {
      return COUNTRY_OPTIONS.find((c) => c.code === 'CA') ?? COUNTRY_OPTIONS[0];
    }
    if (tz.startsWith('America/')) {
      return COUNTRY_OPTIONS.find((c) => c.code === 'US') ?? COUNTRY_OPTIONS[0];
    }
    if (tz.startsWith('Europe/London')) {
      return COUNTRY_OPTIONS.find((c) => c.code === 'GB') ?? COUNTRY_OPTIONS[0];
    }
    if (tz.startsWith('Asia/Dubai')) {
      return COUNTRY_OPTIONS.find((c) => c.code === 'AE') ?? COUNTRY_OPTIONS[0];
    }
    if (tz.startsWith('Asia/Singapore')) {
      return COUNTRY_OPTIONS.find((c) => c.code === 'SG') ?? COUNTRY_OPTIONS[0];
    }
  } catch {
    // Fallback to India
  }
  return COUNTRY_OPTIONS[0];
}

/**
 * Combines a selected country dial code + local phone input into E.164 format.
 * If the user pasted a full `+...` number, respects the leading `+` directly.
 */
export function buildE164Phone(dialCode: string, localInput: string): string {
  const trimmed = localInput.trim();
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  return `${dialCode}${digits}`;
}

export function PhoneInputField({
  label = 'Phone number',
  country,
  onSelectCountry,
  value,
  onChangeText,
  hint,
}: {
  label?: string;
  country: CountryOption;
  onSelectCountry: (c: CountryOption) => void;
  value: string;
  onChangeText: (text: string) => void;
  hint?: string;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={[styles.label, { color: theme.text }]}>{label}</Text> : null}

      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: theme.surface,
            borderColor: focused ? theme.primary : theme.borderStrong,
          },
        ]}
      >
        {/* Country Code Trigger */}
        <Pressable
          onPress={() => {
            setQuery('');
            setPickerOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Select country code, currently ${country.name} ${country.dialCode}`}
          style={({ pressed }) => [
            styles.countryBtn,
            { backgroundColor: pressed ? theme.surfaceMuted : 'transparent' },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Text style={styles.flagText}>{country.flag}</Text>
          <Text style={[styles.dialText, { color: theme.text }]}>{country.dialCode}</Text>
          <Ionicons name="chevron-down" size={14} color={theme.textMuted} />
        </Pressable>

        <View style={[styles.vertDivider, { backgroundColor: theme.border }]} />

        {/* Local Phone Number */}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={country.placeholder}
          placeholderTextColor={theme.textMuted}
          keyboardType="phone-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.numberInput,
            { color: theme.text },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
          ]}
        />

        {value.length > 0 ? (
          <Pressable
            onPress={() => onChangeText('')}
            hitSlop={8}
            accessibilityLabel="Clear phone number"
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={17} color={theme.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {hint ? <Text style={[typography.micro, { color: theme.textMuted }]}>{hint}</Text> : null}

      {/* Country Picker Sheet */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={() => setPickerOpen(false)} />
          <SafeAreaView
            edges={['bottom']}
            style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }, shadows.elevated]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[typography.h2, { color: theme.text }]}>Select country</Text>
              <Pressable
                onPress={() => setPickerOpen(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close country picker"
                style={[styles.closeCircle, { backgroundColor: theme.surfaceMuted }]}
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </Pressable>
            </View>

            <View style={[styles.searchWrap, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
              <Ionicons name="search-outline" size={17} color={theme.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search country or +code..."
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                style={[
                  styles.searchInput,
                  { color: theme.text },
                  Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
                ]}
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.list}
              renderItem={({ item }) => {
                const selected = item.code === country.code;
                return (
                  <Pressable
                    onPress={() => {
                      onSelectCountry(item);
                      setPickerOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.countryRow,
                      {
                        backgroundColor: selected
                          ? theme.blush
                          : pressed
                          ? theme.surfaceMuted
                          : 'transparent',
                      },
                      Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                    ]}
                  >
                    <Text style={styles.rowFlag}>{item.flag}</Text>
                    <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.rowDial, { color: theme.textSecondary }]}>
                      {item.dialCode}
                    </Text>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={18} color={theme.coral} />
                    ) : null}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    No countries match “{query}”
                  </Text>
                </View>
              }
            />
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: { gap: 6 },
  label: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  inputBox: {
    height: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  countryBtn: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
  },
  flagText: { fontSize: 19 },
  dialText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 15,
  },
  vertDivider: {
    width: 1,
    height: 24,
  },
  numberInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    fontFamily: fontFamilies.bodyMed,
    fontSize: 15.5,
    letterSpacing: 0.2,
  },
  clearBtn: {
    paddingRight: 12,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '72%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    height: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontFamily: fontFamilies.body,
    fontSize: 14.5,
  },
  list: {
    flexGrow: 0,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radius.md,
  },
  rowFlag: { fontSize: 21 },
  rowName: {
    flex: 1,
    fontFamily: fontFamilies.bodyMed,
    fontSize: 15,
  },
  rowDial: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 14,
  },
  emptyWrap: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
});
