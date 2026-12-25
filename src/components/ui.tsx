import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadows, spacing, typography } from '../theme/tokens';
import { useTheme } from '../store/themeStore';
import { isSupabaseConfigured } from '../lib/supabase';
import { resolveImageSource } from '../lib/imageSource';

/**
 * Responsive consumer shell: mobile fills 100%, desktop web centers elegantly
 * with generous side breathing room (never stretched ugly 1300px-wide inputs).
 */
export function Screen({
  children,
  scroll = false,
  scrollEnabled = true,
  maxWidth = 760,
  style,
  contentContainerStyle,
  scrollRef,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  scrollEnabled?: boolean;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollRef?: React.Ref<any>;
}) {
  const theme = useTheme();
  const containerStyle: ViewStyle = {
    width: '100%',
    maxWidth,
    alignSelf: 'center',
  };

  return (
    <SafeAreaView
      edges={Platform.OS === 'web' ? [] : ['left', 'right', 'top']}
      style={[{ flex: 1, backgroundColor: theme.background }, style]}
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          scrollEnabled={scrollEnabled}
          directionalLockEnabled
          alwaysBounceHorizontal={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            containerStyle,
            contentContainerStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, containerStyle, contentContainerStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function ConfigBanner() {
  const theme = useTheme();
  if (isSupabaseConfigured) return null;
  return (
    <View
      style={[
        styles.configBanner,
        { backgroundColor: theme.warningSoft, borderColor: theme.borderStrong },
      ]}
    >
      <Ionicons name="alert-circle-outline" size={18} color={theme.warning} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.captionStrong, { color: theme.warning }]}>
          Backend credentials required
        </Text>
        <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
          Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env and apply
          migrations 0001–0004. No mock data is displayed.
        </Text>
      </View>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
  textColor,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
  textColor?: string;
}) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? theme.primaryInk
      : variant === 'accent'
      ? theme.primary
      : variant === 'secondary'
      ? theme.surfaceMuted
      : variant === 'danger'
      ? theme.error
      : variant === 'outline'
      ? theme.surface
      : 'transparent';

  const fg =
    textColor ??
    (variant === 'primary'
      ? theme.primaryInkText
      : variant === 'accent'
      ? theme.primaryText
      : variant === 'danger'
      ? '#FFFFFF'
      : theme.text);

  const borderColor =
    variant === 'outline'
      ? theme.borderStrong
      : variant === 'secondary'
      ? theme.border
      : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSm : size === 'lg' ? styles.buttonLg : styles.buttonMd,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.985 : 1 }],
        },
        Platform.OS === 'web' ? ({ cursor: isDisabled ? 'not-allowed' : 'pointer' } as ViewStyle) : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 15 : 18} color={fg} /> : null}
          <Text
            style={[
              styles.buttonText,
              { color: fg, fontSize: size === 'sm' ? 13 : size === 'lg' ? 15.5 : 14.5 },
            ]}
          >
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function Input({
  label,
  error,
  hint,
  leftIcon,
  rightAction,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  rightAction?: React.ReactNode;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.inputGroup}>
      {label ? (
        <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: theme.surface,
            borderColor: error ? theme.error : focused ? theme.text : theme.borderStrong,
          },
          props.multiline ? { alignItems: 'flex-start', paddingVertical: 4 } : null,
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={focused ? theme.text : theme.textMuted}
            style={{ marginLeft: 12, marginTop: props.multiline ? 10 : 0 }}
          />
        ) : null}
        <TextInput
          placeholderTextColor={theme.textMuted}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[
            styles.inputInner,
            { color: theme.text },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
            props.multiline ? styles.inputMultiline : null,
            style,
          ]}
          {...props}
        />
        {rightAction ? <View style={{ marginRight: 10 }}>{rightAction}</View> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typography.caption, { color: theme.error }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[typography.caption, { color: theme.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const baseStyle: ViewStyle = {
    backgroundColor: theme.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: theme.border,
    ...shadows.card,
  };
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          pressed && { opacity: 0.95, transform: [{ scale: 0.992 }] },
          Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[baseStyle, style]}>{children}</View>;
}

export function Badge({
  label,
  tone = 'primary',
  icon,
}: {
  label: string;
  tone?: 'primary' | 'accent' | 'success' | 'warning' | 'error' | 'neutral' | 'info';
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const theme = useTheme();
  const palette = {
    primary: { bg: theme.surfaceMuted, fg: theme.text },
    accent: { bg: theme.primary, fg: theme.primaryText },
    success: { bg: theme.successSoft, fg: theme.success },
    warning: { bg: theme.warningSoft, fg: theme.warning },
    error: { bg: theme.errorSoft, fg: theme.error },
    neutral: { bg: theme.surfaceMuted, fg: theme.textSecondary },
    info: { bg: theme.infoSoft, fg: theme.info },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={palette.fg} /> : null}
      <Text style={[typography.micro, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.primaryInk : theme.surface,
          borderColor: selected ? theme.primaryInk : theme.border,
          opacity: pressed ? 0.86 : 1,
          minHeight: 38,
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={selected ? theme.primaryInkText : theme.textSecondary}
        />
      ) : null}
      <Text
        style={[
          typography.captionStrong,
          { color: selected ? theme.primaryInkText : theme.textSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: T; label: string }>;
  value: T;
  onChange: (val: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.segmented,
        { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
      ]}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={[
              styles.segBtn,
              active && [
                { backgroundColor: theme.surface },
                theme.mode === 'light' ? shadows.card : null,
              ],
            ]}
          >
            <Text
              style={[
                typography.captionStrong,
                { color: active ? theme.text : theme.textMuted },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function NumberStepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  hint,
  error,
  allowEmpty = false,
  emptyLabel = 'Any',
}: {
  label: string;
  value: number | null;
  onChange: (val: number | null) => void;
  min: number;
  max: number;
  step?: number;
  hint?: string;
  error?: string | null;
  /** When true, stepping below `min` clears the value (e.g. "no age limit"). */
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const theme = useTheme();
  const dec = () => {
    if (value == null) return;
    if (value - step < min) {
      if (allowEmpty) onChange(null);
      return;
    }
    onChange(value - step);
  };
  const inc = () => onChange(value == null ? min : Math.min(max, value + step));
  const canDec = value != null && (allowEmpty || value - step >= min);
  const canInc = value == null || value + step <= max;

  const btn = (icon: 'remove' | 'add', onPress: () => void, enabled: boolean, a11y: string) => (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      style={({ pressed }) => [
        styles.stepBtn,
        { borderColor: theme.borderStrong, backgroundColor: theme.surface, opacity: !enabled ? 0.35 : pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name={icon} size={18} color={theme.text} />
    </Pressable>
  );

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.stepRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
          {hint && !error ? <Text style={[typography.caption, { color: theme.textMuted }]}>{hint}</Text> : null}
        </View>
        {btn('remove', dec, canDec, `Decrease ${label}`)}
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.h3, { color: value == null ? theme.textMuted : theme.text, minWidth: 44, textAlign: 'center' }]}
        >
          {value == null ? emptyLabel : value}
        </Text>
        {btn('add', inc, canInc, `Increase ${label}`)}
      </View>
      {error ? <Text style={[typography.caption, { color: theme.error }]}>{error}</Text> : null}
    </View>
  );
}

export function OptionCard({
  title,
  description,
  icon,
  selected,
  onPress,
}: {
  title: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.optionCard,
        {
          borderColor: selected ? theme.text : theme.border,
          backgroundColor: theme.surface,
          opacity: pressed ? 0.9 : 1,
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      {icon ? <Ionicons name={icon} size={20} color={theme.text} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>{title}</Text>
        {description ? <Text style={[typography.caption, { color: theme.textMuted }]}>{description}</Text> : null}
      </View>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? theme.text : theme.textMuted} />
    </Pressable>
  );
}

export function Avatar({
  uri,
  name,
  size = 40,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
}) {
  const theme = useTheme();
  const initials =
    (name ?? '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?';

  if (uri) {
    return (
      <Image
        source={resolveImageSource(uri)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.surfaceMuted }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.primaryInk,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: theme.primaryInkText,
          fontWeight: '700',
          fontSize: Math.max(12, size * 0.36),
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

export function VerificationBadges({
  phoneVerified,
  identityVerified,
}: {
  phoneVerified?: boolean;
  identityVerified?: boolean;
}) {
  if (!phoneVerified && !identityVerified) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {identityVerified ? (
        <Badge label="ID Verified" tone="success" icon="shield-checkmark" />
      ) : null}
      {phoneVerified ? (
        <Badge label="Phone Verified" tone="info" icon="checkmark-circle" />
      ) : null}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[typography.h2, { color: theme.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[typography.caption, { color: theme.textMuted, marginTop: 2 }]}>{subtitle}</Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[typography.captionStrong, { color: theme.text }]}>{actionLabel} →</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = 'compass-outline',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.emptyState}>
      <View
        style={[
          styles.emptyIconCircle,
          { backgroundColor: theme.accentSoft, borderColor: theme.border, borderWidth: 1 },
        ]}
      >
        <Ionicons name={icon} size={26} color={theme.text} />
      </View>
      <Text style={[typography.h2, { color: theme.text, textAlign: 'center' }]}>{title}</Text>
      <Text
        style={[
          typography.body,
          { color: theme.textMuted, textAlign: 'center', marginTop: 6, maxWidth: 360 },
        ]}
      >
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          variant="primary"
          onPress={onAction}
          style={{ marginTop: spacing.xl, minWidth: 180 }}
        />
      ) : null}
    </Card>
  );
}

export function SkeletonCard() {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: theme.border,
        gap: 12,
      }}
    >
      <View style={{ backgroundColor: theme.surfaceMuted, height: 110, borderRadius: radius.md }} />
      <View style={{ backgroundColor: theme.surfaceMuted, width: '36%', height: 14, borderRadius: 6 }} />
      <View style={{ backgroundColor: theme.surfaceMuted, width: '80%', height: 20, borderRadius: 6 }} />
      <View style={{ backgroundColor: theme.surfaceMuted, width: '55%', height: 14, borderRadius: 6 }} />
    </View>
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (__DEV__) {
      console.error('[OUTSY ErrorBoundary]', error);
    }
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24 }}>
          <EmptyState
            icon="alert-circle-outline"
            title="Something went wrong"
            message="We hit an unexpected hiccup while loading this screen. Your saved plans and messages are safe."
            actionLabel="Try again"
            onAction={() => this.setState({ error: null })}
          />
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  scrollContent: { padding: spacing.lg, paddingBottom: 112, gap: spacing.lg },
  configBanner: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'flex-start',
  },
  button: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSm: { paddingHorizontal: 14, paddingVertical: 8 },
  buttonMd: { paddingHorizontal: 18, paddingVertical: 13 },
  buttonLg: { paddingHorizontal: 22, paddingVertical: 15 },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontWeight: '700', letterSpacing: -0.15 },
  inputGroup: { gap: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
  },
  inputInner: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 15,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.xs,
    alignSelf: 'flex-start',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
});
