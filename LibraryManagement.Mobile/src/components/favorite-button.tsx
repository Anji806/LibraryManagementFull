import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFavoritesStore, useIsFavorite } from '@/store/favoritesStore';
import { haptics } from '@/utils/haptics';

type Props = { bookId: number; title: string; size?: number };

// Heart toggle. Favorites are stored on this device (the API has no favorites feature).
export function FavoriteButton({ bookId, title, size = 36 }: Props) {
  const theme = useTheme();
  const favorite = useIsFavorite(bookId);
  const toggle = useFavoritesStore((state) => state.toggle);

  return (
    <Pressable
      onPress={() => {
        // firmer when adding, lighter when removing
        if (favorite) haptics.tap();
        else haptics.press();
        toggle(bookId);
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityState={{ selected: favorite }}
      accessibilityLabel={favorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
      style={({ pressed }) => [
        styles.button,
        Shadow.card,
        { width: size, height: size, backgroundColor: theme.backgroundElement },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}>
      <Ionicons
        name={favorite ? 'heart' : 'heart-outline'}
        size={size * 0.55}
        color={favorite ? theme.danger : theme.textSecondary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
