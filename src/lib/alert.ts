import { Alert as RNAlert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/**
 * Drop-in replacement for React Native's `Alert`. RN Web implements
 * `Alert.alert` as a no-op, so on web we fall back to the browser's
 * blocking `alert` / `confirm` dialogs.
 */
function alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
  if (Platform.OS !== 'web') {
    RNAlert.alert(title, message, buttons, options);
    return;
  }
  if (typeof window === 'undefined') return;
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];

  if (list.length <= 1) {
    window.alert(text);
    list[0]?.onPress?.();
    return;
  }

  const cancel = list.find((b) => b.style === 'cancel');
  const actions = list.filter((b) => b !== cancel);
  const primary = actions.find((b) => b.style === 'destructive') ?? actions[actions.length - 1];
  if (window.confirm(primary?.text ? `${text}\n\n(OK = ${primary.text})` : text)) {
    primary?.onPress?.();
  } else {
    cancel?.onPress?.();
  }
}

export const Alert = { alert };

export function showAlert(title: string, message?: string, onOk?: () => void): void {
  alert(title, message, onOk ? [{ text: 'OK', onPress: onOk }] : [{ text: 'OK' }]);
}

export function showConfirm(
  title: string,
  message: string,
  onConfirm: () => void,
  opts?: { confirmLabel?: string; cancelLabel?: string; destructive?: boolean }
): void {
  alert(title, message, [
    { text: opts?.cancelLabel ?? 'Cancel', style: 'cancel' },
    {
      text: opts?.confirmLabel ?? 'Confirm',
      style: opts?.destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}
