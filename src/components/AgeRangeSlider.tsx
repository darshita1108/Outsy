import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  { label: 'Any', min: 18, max: 65 },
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
  const [trackWidth, setTrackWidth] = useState(280);
  const trackWidthRef = useRef(280);
  const trackElRef = useRef<any>(null);
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null);

  // Store latest callbacks & bounds in refs so PanResponder / pointer listeners never go stale
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onDragRef = useRef(onDragStateChange);
  onDragRef.current = onDragStateChange;
  const boundsRef = useRef({ minBound, maxBound });
  boundsRef.current = { minBound, maxBound };

  const safeMin = Math.max(minBound, Math.min(maxBound - MIN_GAP, Math.round(minValue)));
  const safeMax = Math.min(maxBound, Math.max(minBound + MIN_GAP, Math.round(maxValue)));
  const valuesRef = useRef({ min: safeMin, max: safeMax });
  valuesRef.current = { min: safeMin, max: safeMax };

  const span = Math.max(1, maxBound - minBound);
  const usableWidth = Math.max(1, trackWidth - THUMB_SIZE);
  const pctForValue = (val: number) => ((val - minBound) / span) * 100;
  const xForValue = (val: number) => ((val - minBound) / span) * usableWidth;

  const valueFromOffsetX = (offsetX: number) => {
    const { minBound: lo, maxBound: hi } = boundsRef.current;
    const w = Math.max(1, trackWidthRef.current - THUMB_SIZE);
    const ratio = Math.max(0, Math.min(1, (offsetX - THUMB_SIZE / 2) / w));
    return Math.max(lo, Math.min(hi, Math.round(lo + ratio * (hi - lo))));
  };

  const updateThumb = (thumb: 'min' | 'max', nextVal: number) => {
    const cur = valuesRef.current;
    if (thumb === 'min') {
      const clamped = Math.min(nextVal, cur.max - MIN_GAP);
      if (clamped !== cur.min) {
        valuesRef.current = { ...cur, min: clamped };
        onChangeRef.current(clamped, cur.max);
      }
    } else {
      const clamped = Math.max(nextVal, cur.min + MIN_GAP);
      if (clamped !== cur.max) {
        valuesRef.current = { ...cur, max: clamped };
        onChangeRef.current(cur.min, clamped);
      }
    }
  };

  // Native Web window-level pointer drag (smooth mouse/touch dragging outside 28px thumb!)
  const webDragRef = useRef<'min' | 'max' | null>(null);
  const webTrackRectRef = useRef<{ left: number; width: number }>({ left: 0, width: 280 });

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleMove = (e: PointerEvent) => {
      const thumb = webDragRef.current;
      if (!thumb) return;
      e.preventDefault();
      const { left, width } = webTrackRectRef.current;
      trackWidthRef.current = width > 0 ? width : trackWidthRef.current;
      updateThumb(thumb, valueFromOffsetX(e.clientX - left));
    };
    const handleUp = () => {
      if (!webDragRef.current) return;
      webDragRef.current = null;
      setActiveThumb(null);
      onDragRef.current?.(false);
    };
    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startWebDrag = (thumb: 'min' | 'max') => (e: any) => {
    if (Platform.OS !== 'web') return;
    e.stopPropagation?.();
    const domNode = trackElRef.current as unknown as HTMLElement | null;
    if (domNode?.getBoundingClientRect) {
      const rect = domNode.getBoundingClientRect();
      webTrackRectRef.current = { left: rect.left, width: rect.width };
      trackWidthRef.current = rect.width;
    }
    webDragRef.current = thumb;
    setActiveThumb(thumb);
    onDragRef.current?.(true);
  };

  // Native iOS / Android PanResponders created ONCE (never torn down mid-drag!)
  // Capture + block native responder immediately so parent ScrollView / iOS swipe-back NEVER moves the screen!
  const startXRef = useRef(0);
  const makeNativePan = (thumb: 'min' | 'max') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => Platform.OS !== 'web',
      onStartShouldSetPanResponderCapture: () => Platform.OS !== 'web',
      onMoveShouldSetPanResponder: () => Platform.OS !== 'web',
      onMoveShouldSetPanResponderCapture: () => Platform.OS !== 'web',
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        setActiveThumb(thumb);
        onDragRef.current?.(true);
        const { minBound: lo, maxBound: hi } = boundsRef.current;
        const w = Math.max(1, trackWidthRef.current - THUMB_SIZE);
        const curVal = thumb === 'min' ? valuesRef.current.min : valuesRef.current.max;
        startXRef.current = ((curVal - lo) / Math.max(1, hi - lo)) * w + THUMB_SIZE / 2;
      },
      onPanResponderMove: (_e, g) => {
        updateThumb(thumb, valueFromOffsetX(startXRef.current + g.dx));
      },
      onPanResponderRelease: () => {
        setActiveThumb(null);
        onDragRef.current?.(false);
      },
      onPanResponderTerminate: () => {
        setActiveThumb(null);
        onDragRef.current?.(false);
      },
    });

  const minPan = useMemo(() => makeNativePan('min'), []); // eslint-disable-line react-hooks/exhaustive-deps
  const maxPan = useMemo(() => makeNativePan('max'), []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTrackPress = (e: { nativeEvent: { locationX: number } }) => {
    const tappedVal = valueFromOffsetX(e.nativeEvent.locationX);
    const distToMin = Math.abs(tappedVal - valuesRef.current.min);
    const distToMax = Math.abs(tappedVal - valuesRef.current.max);
    updateThumb(distToMin <= distToMax ? 'min' : 'max', tappedVal);
  };

  const leftPx = xForValue(safeMin);
  const rightPx = xForValue(safeMax);
  const isAny = safeMin === minBound && safeMax === maxBound;
  const displayRange = isAny
    ? 'Any age (18+)'
    : safeMax === maxBound
    ? `${safeMin} – ${maxBound}+ yrs`
    : `${safeMin} – ${safeMax} yrs`;

  const ticks = useMemo(() => {
    const raw = [minBound, 30, 45, maxBound].filter((t) => t >= minBound && t <= maxBound);
    return Array.from(new Set(raw)).sort((a, b) => a - b);
  }, [minBound, maxBound]);

  return (
    <View style={[styles.container, Platform.OS === 'web' ? ({ userSelect: 'none' } as ViewStyle) : null]}>
      <View style={styles.headerRow}>
        <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
        <View
          style={[
            styles.readoutPill,
            { backgroundColor: isAny ? theme.surfaceMuted : theme.primary },
          ]}
        >
          <Text
            style={[
              styles.readoutText,
              { color: isAny ? theme.text : theme.primaryText },
            ]}
          >
            {displayRange}
          </Text>
        </View>
      </View>

      {/* Dual-thumb draggable slider track */}
      <View
        ref={trackElRef}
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
                backgroundColor: isAny ? theme.textMuted : theme.primary,
              },
            ]}
          />
        </Pressable>

        {/* Min Thumb */}
        <View
          {...minPan.panHandlers}
          {...(Platform.OS === 'web' ? ({ onPointerDown: startWebDrag('min') } as any) : {})}
          accessibilityRole="adjustable"
          accessibilityLabel={`Minimum age ${safeMin}`}
          style={[
            styles.thumb,
            {
              left: leftPx,
              backgroundColor: '#FFFFFF',
              borderColor: activeThumb === 'min' ? theme.coral : theme.primary,
              transform: [{ scale: activeThumb === 'min' ? 1.15 : 1 }],
              zIndex: activeThumb === 'min' ? 5 : 2,
            },
            shadows.card,
            Platform.OS === 'web'
              ? ({ cursor: activeThumb === 'min' ? 'grabbing' : 'grab', touchAction: 'none' } as ViewStyle)
              : null,
          ]}
        >
          <View
            style={[
              styles.thumbInnerDot,
              { backgroundColor: activeThumb === 'min' ? theme.coral : theme.primary },
            ]}
          />
        </View>

        {/* Max Thumb */}
        <View
          {...maxPan.panHandlers}
          {...(Platform.OS === 'web' ? ({ onPointerDown: startWebDrag('max') } as any) : {})}
          accessibilityRole="adjustable"
          accessibilityLabel={`Maximum age ${safeMax}`}
          style={[
            styles.thumb,
            {
              left: rightPx,
              backgroundColor: '#FFFFFF',
              borderColor: activeThumb === 'max' ? theme.coral : theme.primary,
              transform: [{ scale: activeThumb === 'max' ? 1.15 : 1 }],
              zIndex: activeThumb === 'max' ? 5 : 3,
            },
            shadows.card,
            Platform.OS === 'web'
              ? ({ cursor: activeThumb === 'max' ? 'grabbing' : 'grab', touchAction: 'none' } as ViewStyle)
              : null,
          ]}
        >
          <View
            style={[
              styles.thumbInnerDot,
              { backgroundColor: activeThumb === 'max' ? theme.coral : theme.primary },
            ]}
          />
        </View>
      </View>

      {/* Mathematically exact tick positions */}
      <View style={styles.ticksTrack}>
        {ticks.map((tick, idx) => {
          const pct = pctForValue(tick);
          const isFirst = idx === 0;
          const isLast = idx === ticks.length - 1;
          return (
            <Text
              key={tick}
              style={[
                typography.micro,
                styles.tickLabel,
                {
                  color: theme.textMuted,
                  left: isFirst ? 2 : isLast ? undefined : `${pct}%` as any,
                  right: isLast ? 2 : undefined,
                  transform: isFirst || isLast ? undefined : [{ translateX: -8 }],
                },
              ]}
            >
              {tick === maxBound ? `${tick}+` : String(tick)}
            </Text>
          );
        })}
      </View>

      {/* One-tap quick range presets (clamped strictly within minBound/maxBound) */}
      {showPresets ? (
        <View style={styles.presetsRow}>
          {AGE_PRESETS.filter((p) => p.label === 'Any' || (p.max > minBound && p.min < maxBound)).map((p) => {
            const targetMin = p.label === 'Any' ? minBound : Math.max(minBound, p.min);
            const targetMax = p.label === 'Any' ? maxBound : Math.min(maxBound, p.max);
            const active = safeMin === targetMin && safeMax === targetMax;
            return (
              <Pressable
                key={p.label}
                onPress={() => onChangeRef.current(targetMin, targetMax)}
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
    fontSize: 13,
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
    height: 6,
    borderRadius: 3,
    width: '100%',
  },
  trackFill: {
    position: 'absolute',
    height: 6,
    borderRadius: 3,
    top: 19,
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
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  ticksTrack: {
    height: 16,
    position: 'relative',
    marginHorizontal: THUMB_SIZE / 2 - 4,
    marginTop: -6,
  },
  tickLabel: {
    position: 'absolute',
    top: 0,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: 2,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  presetText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
  },
});
