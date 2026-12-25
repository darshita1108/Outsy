import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';

const DEFAULT_MIN = 18;
const DEFAULT_MAX = 65;
const THUMB_SIZE = 28;
const MIN_GAP = 2;

const AGE_PRESETS: Array<{ label: string; min: number; max: number }> = [
  { label: '18–25', min: 18, max: 25 },
  { label: '21–30', min: 21, max: 30 },
  { label: '25–35', min: 25, max: 35 },
  { label: '30–45', min: 30, max: 45 },
  { label: '40+', min: 40, max: 65 },
];

export interface AgeRangeSliderProps {
  label?: string;
  minValue: number;
  maxValue: number;
  minBound?: number;
  maxBound?: number;
  showPresets?: boolean;
  onChange: (nextMin: number, nextMax: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export function AgeRangeSlider({
  label = 'Age range',
  minValue,
  maxValue,
  minBound = DEFAULT_MIN,
  maxBound = DEFAULT_MAX,
  showPresets = true,
  onChange,
  onDragStateChange,
}: AgeRangeSliderProps) {
  const theme = useTheme();
  const [trackWidth, setTrackWidth] = useState(260);
  const trackWidthRef = useRef(260);
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null);

  const valuesRef = useRef({ min: minValue, max: maxValue });
  valuesRef.current = {
    min: Math.max(minBound, Math.min(maxBound - MIN_GAP, minValue)),
    max: Math.min(maxBound, Math.max(minBound + MIN_GAP, maxValue)),
  };

  const clampVal = (v: number) => Math.max(minBound, Math.min(maxBound, Math.round(v)));
  const span = Math.max(1, maxBound - minBound);
  const usableWidth = Math.max(1, trackWidth - THUMB_SIZE);

  const xForValue = (val: number) => ((val - minBound) / span) * usableWidth;
  const valueForX = (x: number) => {
    const w = Math.max(1, trackWidthRef.current - THUMB_SIZE);
    const ratio = Math.max(0, Math.min(1, x / w));
    return clampVal(minBound + ratio * span);
  };

  const startXRef = useRef(0);

  const minPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setActiveThumb('min');
          onDragStateChange?.(true);
          const w = Math.max(1, trackWidthRef.current - THUMB_SIZE);
          startXRef.current = ((valuesRef.current.min - minBound) / span) * w;
        },
        onPanResponderMove: (_e, g) => {
          const next = valueForX(startXRef.current + g.dx);
          const clamped = Math.min(next, valuesRef.current.max - MIN_GAP);
          if (clamped !== valuesRef.current.min) {
            onChange(clamped, valuesRef.current.max);
          }
        },
        onPanResponderRelease: () => {
          setActiveThumb(null);
          onDragStateChange?.(false);
        },
        onPanResponderTerminate: () => {
          setActiveThumb(null);
          onDragStateChange?.(false);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minBound, maxBound, span, onChange, onDragStateChange]
  );

  const maxPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setActiveThumb('max');
          onDragStateChange?.(true);
          const w = Math.max(1, trackWidthRef.current - THUMB_SIZE);
          startXRef.current = ((valuesRef.current.max - minBound) / span) * w;
        },
        onPanResponderMove: (_e, g) => {
          const next = valueForX(startXRef.current + g.dx);
          const clamped = Math.max(next, valuesRef.current.min + MIN_GAP);
          if (clamped !== valuesRef.current.max) {
            onChange(valuesRef.current.min, clamped);
          }
        },
        onPanResponderRelease: () => {
          setActiveThumb(null);
          onDragStateChange?.(false);
        },
        onPanResponderTerminate: () => {
          setActiveThumb(null);
          onDragStateChange?.(false);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [minBound, maxBound, span, onChange, onDragStateChange]
  );

  const handleTrackPress = (e: { nativeEvent: { locationX: number } }) => {
    const tappedVal = valueForX(e.nativeEvent.locationX - THUMB_SIZE / 2);
    const distToMin = Math.abs(tappedVal - valuesRef.current.min);
    const distToMax = Math.abs(tappedVal - valuesRef.current.max);
    if (distToMin <= distToMax) {
      onChange(Math.min(tappedVal, valuesRef.current.max - MIN_GAP), valuesRef.current.max);
    } else {
      onChange(valuesRef.current.min, Math.max(tappedVal, valuesRef.current.min + MIN_GAP));
    }
  };

  const safeMin = valuesRef.current.min;
  const safeMax = valuesRef.current.max;
  const leftPx = xForValue(safeMin);
  const rightPx = xForValue(safeMax);
  const displayRange =
    safeMin === minBound && safeMax === maxBound
      ? `${minBound}–${maxBound}+`
      : safeMax === maxBound
      ? `${safeMin}–${maxBound}+`
      : `${safeMin} – ${safeMax}`;

  return (
    <View style={styles.container}>
      {/* Header row with live bold editorial readout */}
      <View style={styles.headerRow}>
        <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
        <View style={[styles.readoutPill, { backgroundColor: theme.surfaceMuted }]}>
          <Text style={[styles.readoutText, { color: theme.text }]}>{displayRange} yrs</Text>
        </View>
      </View>

      {/* Dual-thumb draggable slider track */}
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0) {
            trackWidthRef.current = w;
            setTrackWidth(w);
          }
        }}
        style={styles.sliderArea}
      >
        <Pressable
          onPress={handleTrackPress}
          style={styles.trackHitArea}
          accessibilityLabel={`Adjust ${label}`}
        >
          <View style={[styles.trackBg, { backgroundColor: theme.borderStrong }]} />
          <View
            style={[
              styles.trackFill,
              {
                left: leftPx + THUMB_SIZE / 2,
                width: Math.max(0, rightPx - leftPx),
                backgroundColor: theme.primary,
              },
            ]}
          />
        </Pressable>

        {/* Min Thumb */}
        <View
          {...minPan.panHandlers}
          accessibilityRole="adjustable"
          accessibilityLabel={`Minimum age ${safeMin}`}
          style={[
            styles.thumb,
            {
              left: leftPx,
              backgroundColor: '#FFFFFF',
              borderColor: activeThumb === 'min' ? theme.coral : theme.primary,
              transform: [{ scale: activeThumb === 'min' ? 1.14 : 1 }],
              zIndex: activeThumb === 'min' ? 4 : 2,
            },
            shadows.card,
            Platform.OS === 'web'
              ? ({ cursor: activeThumb === 'min' ? 'grabbing' : 'grab', touchAction: 'none' } as ViewStyle)
              : null,
          ]}
        >
          <View style={[styles.thumbInnerDot, { backgroundColor: activeThumb === 'min' ? theme.coral : theme.primary }]} />
        </View>

        {/* Max Thumb */}
        <View
          {...maxPan.panHandlers}
          accessibilityRole="adjustable"
          accessibilityLabel={`Maximum age ${safeMax}`}
          style={[
            styles.thumb,
            {
              left: rightPx,
              backgroundColor: '#FFFFFF',
              borderColor: activeThumb === 'max' ? theme.coral : theme.primary,
              transform: [{ scale: activeThumb === 'max' ? 1.14 : 1 }],
              zIndex: activeThumb === 'max' ? 4 : 3,
            },
            shadows.card,
            Platform.OS === 'web'
              ? ({ cursor: activeThumb === 'max' ? 'grabbing' : 'grab', touchAction: 'none' } as ViewStyle)
              : null,
          ]}
        >
          <View style={[styles.thumbInnerDot, { backgroundColor: activeThumb === 'max' ? theme.coral : theme.primary }]} />
        </View>
      </View>

      {/* Tick labels */}
      <View style={styles.ticksRow}>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{minBound}</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>30</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>45</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{maxBound}+</Text>
      </View>

      {/* One-tap quick range presets */}
      {showPresets ? (
        <View style={styles.presetsRow}>
          {AGE_PRESETS.map((p) => {
            const active = safeMin === p.min && safeMax === p.max;
            return (
              <Pressable
                key={p.label}
                onPress={() => onChange(p.min, p.max)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.borderStrong,
                  },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: active ? theme.primaryText : theme.textSecondary },
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  readoutPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  readoutText: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 13.5,
  },
  sliderArea: {
    height: 44,
    justifyContent: 'center',
    position: 'relative',
  },
  trackHitArea: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: THUMB_SIZE / 2,
    position: 'relative',
  },
  trackBg: {
    height: 5,
    borderRadius: 3,
    width: '100%',
  },
  trackFill: {
    position: 'absolute',
    height: 5,
    borderRadius: 3,
    top: 19.5,
  },
  thumb: {
    position: 'absolute',
    top: (44 - THUMB_SIZE) / 2,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  ticksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginTop: -6,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: 2,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  presetText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
  },
});
