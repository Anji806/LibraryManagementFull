import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, Radius, Shadow } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/store/authStore';
import { useNavStore } from '@/store/navStore';
import { haptics } from '@/utils/haptics';

type IconName = keyof typeof Ionicons.glyphMap;

// Icon with a soft pill behind it when the tab is active.
function TabIcon({ name, focused, color }: { name: IconName; focused: boolean; color: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.pill, focused && { backgroundColor: theme.primarySoft }]}>
      <Ionicons name={focused ? (name.replace('-outline', '') as IconName) : name} size={22} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const role = useAuthStore((state) => state.user?.role);
  // Admin and Librarian get the management tabs (like the web menu); Members get the reading tabs.
  const staff = role === 'Admin' || role === 'Librarian';

  const tab = (title: string, icon: IconName) => ({
    title,
    tabBarIcon: ({ focused, color }: { focused: boolean; color: ColorValue }) => (
      <TabIcon name={icon} focused={focused} color={color as string} />
    ),
  });

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          haptics.select();
          useNavStore.getState().setFromQuickAction(false); // a tab-bar press is not a quick action: no back arrow
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarLabelStyle: { fontFamily: Fonts.medium, fontSize: 12 },
        tabBarStyle: [
          styles.bar,
          Shadow.floating,
          { backgroundColor: theme.backgroundElement, height: 66 + insets.bottom, paddingBottom: insets.bottom + 6 },
        ],
      }}>
      <Tabs.Screen name="index" options={staff ? tab('Overview', 'grid-outline') : tab('Home', 'home-outline')} />
      <Tabs.Screen name="explore" options={staff ? tab('Catalog', 'library-outline') : tab('Explore', 'compass-outline')} />
      <Tabs.Screen name="manage" options={{ ...tab('Manage', 'construct-outline'), href: staff ? undefined : null }} />
      <Tabs.Screen name="lending" options={{ ...tab('Lending', 'swap-horizontal-outline'), href: staff ? undefined : null }} />
      <Tabs.Screen name="my-books" options={{ ...tab('My books', 'bookmarks-outline'), href: staff ? null : undefined }} />
      <Tabs.Screen name="favorites" options={{ ...tab('Favorites', 'heart-outline'), href: staff ? null : undefined }} />
      <Tabs.Screen name="profile" options={tab(staff ? 'Account' : 'Profile', 'person-outline')} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 0,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: 8,
  },
  pill: { width: 52, height: 30, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
