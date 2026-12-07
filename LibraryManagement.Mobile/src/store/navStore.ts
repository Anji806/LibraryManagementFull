import { router } from 'expo-router';
import { create } from 'zustand';

// A quick action on Home / Overview opens one of the tab screens (Catalog, My books, Lending, Manage). Those screens
// have no back button when you reach them from the tab bar, but when you arrive from a quick action they show one,
// which returns to where you came from. Any press on the tab bar clears it again.
interface NavState {
  fromQuickAction: boolean;
  setFromQuickAction: (value: boolean) => void;
}

export const useNavStore = create<NavState>((set) => ({
  fromQuickAction: false,
  setFromQuickAction: (fromQuickAction) => set({ fromQuickAction }),
}));

/** Opens a tab screen from a quick action: the screen will show a back arrow. */
export function openFromQuickAction(href: Parameters<typeof router.navigate>[0]) {
  useNavStore.getState().setFromQuickAction(true);
  router.navigate(href);
}

/** The back handler for a tab screen's header, or undefined when it was opened from the tab bar. */
export function useQuickActionBack(): (() => void) | undefined {
  const fromQuickAction = useNavStore((state) => state.fromQuickAction);
  if (!fromQuickAction) return undefined;

  return () => {
    useNavStore.getState().setFromQuickAction(false);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}
