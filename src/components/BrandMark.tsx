import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../store/themeStore';
import { fontFamilies } from '../theme/tokens';

const BRAND_PIN = require('../../assets/brand-pin.png');

export function OutsyLogoMark({ size = 28 }: { size?: number }) {
  return (
    <Image
      source={BRAND_PIN}
      fadeDuration={0}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityLabel="OUTSY logo"
    />
  );
}

export function OutsyBrandLockup({
  size = 'md',
  lightText = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  lightText?: boolean;
}) {
  const theme = useTheme();
  const cfg =
    size === 'sm'
      ? { icon: 24, fontSize: 25, gap: 6, letterSpacing: -0.7 }
      : size === 'lg'
      ? { icon: 34, fontSize: 36, gap: 8, letterSpacing: -0.9 }
      : { icon: 28, fontSize: 28, gap: 7, letterSpacing: -0.8 };

  return (
    <View style={[styles.row, { gap: cfg.gap }]}>
      <OutsyLogoMark size={cfg.icon} />
      <Text
        style={[
          styles.wordmark,
          {
            fontSize: cfg.fontSize,
            letterSpacing: cfg.letterSpacing,
            color: lightText ? '#FAF6F1' : theme.text,
          },
        ]}
      >
        outsy
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  wordmark: {
    fontFamily: fontFamilies.serifBold,
  },
});
