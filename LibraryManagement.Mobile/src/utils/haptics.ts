import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Subtle vibration for interactions. Every call is fire-and-forget and safe anywhere: it does nothing on the web
// or on a device without a haptic engine, and a failure never reaches the caller.
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

let enabled = true;

/** Lets a setting switch haptics off. */
export function setHapticsEnabled(value: boolean) {
  enabled = value;
}

function run(action: () => Promise<void>) {
  if (!supported || !enabled) return;
  void action().catch(() => undefined);
}

export const haptics = {
  /** A light tap: pressing a button or opening something. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A firmer tap: a significant action such as favouriting. */
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A tick: changing a selection, a tab, a chip or a switch. */
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
