import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { getThemeVersion } from './tokens';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Like StyleSheet.create, but the factory re-runs after a theme switch so styles that
 * read from the live `colors` object pick up the new palette on the next render.
 */
export function themedStyles<T extends NamedStyles<T>>(factory: () => T): T {
  let cache: T | null = null;
  let version = -1;
  return new Proxy({} as T, {
    get(_target, key) {
      const current = getThemeVersion();
      if (!cache || version !== current) {
        cache = StyleSheet.create(factory() as never) as T;
        version = current;
      }
      return cache[key as keyof T];
    },
  });
}
