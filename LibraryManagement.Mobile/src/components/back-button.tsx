import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const BACK_BUTTON_SIZE = 42;

type Props = {
  /** Defaults to going back, or to `fallbackHref` when there is nothing to go back to. */
  onPress?: () => void;
  fallbackHref?: Href;
};

// The back arrow (←) used on every screen that can go back: the same round button, size and arrow everywhere.
export function BackButton({ onPress, fallbackHref = '/' }: Props) {
  const theme = useTheme();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(fallbackHref));

  return (
    <Pressable
      onPress={onPress ?? goBack}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      hitSlop={6}
      style={({ pressed }) => [styles.button, Shadow.card, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.8 }]}>
      <Ionicons name="arrow-back" size={22} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: BACK_BUTTON_SIZE,
    height: BACK_BUTTON_SIZE,
    borderRadius: BACK_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
