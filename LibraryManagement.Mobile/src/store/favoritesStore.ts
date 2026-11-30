import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

// The API has no favorites feature, so favorites are kept on this device, separately for each
// signed-in user. They do not sync to other devices or to the web app.
const keyFor = (userId: number) => `favorites.v1.${userId}`;

interface FavoritesState {
  userId: number | null;
  ids: number[];
  load: (userId: number) => Promise<void>;
  toggle: (bookId: number) => void;
  reset: () => void;
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  userId: null,
  ids: [],

  async load(userId) {
    set({ userId, ids: [] });
    try {
      const raw = await AsyncStorage.getItem(keyFor(userId));
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const ids = Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === 'number') : [];
      if (get().userId === userId) set({ ids });
    } catch {
      /* unreadable: start with none */
    }
  },

  toggle(bookId) {
    const { userId, ids } = get();
    if (userId === null) return;
    // Newest favorite first.
    const next = ids.includes(bookId) ? ids.filter((id) => id !== bookId) : [bookId, ...ids];
    set({ ids: next });
    AsyncStorage.setItem(keyFor(userId), JSON.stringify(next)).catch(() => undefined);
  },

  reset() {
    set({ userId: null, ids: [] });
  },
}));

export function useIsFavorite(bookId: number): boolean {
  return useFavoritesStore((state) => state.ids.includes(bookId));
}
