import {
  CormorantGaramond_500Medium,
  CormorantGaramond_500Medium_Italic,
  CormorantGaramond_600SemiBold,
  CormorantGaramond_700Bold,
} from '@expo-google-fonts/cormorant-garamond';
import { useFonts } from 'expo-font';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { FILE_MODE } from '@/constants/config';
import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuthStore } from '@/store/authStore';
import { LibraryLoader } from '@/components/auth/library-loader';
import { BackButton } from '@/components/back-button';
import { flushAllPending } from '@/services/pendingProgress';
import { getMyProfile } from '@/services/userService';
import { useFavoritesStore } from '@/store/favoritesStore';
import { haptics } from '@/utils/haptics';

SplashScreen.preventAutoHideAsync();

function createQueryClient() {
  return new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: () => haptics.success(),
      onError: () => haptics.error(),
    }),
    defaultOptions: {
      // In file mode the data is on the phone, so never wait for a network connection.
      ...(FILE_MODE ? { mutations: { networkMode: 'always' as const } } : {}),
      queries: {
        staleTime: 30_000,
        networkMode: FILE_MODE ? 'always' : 'online',
        // Retrying a 4xx (bad request, forbidden, not found) cannot succeed; only retry network/server errors.
        retry: (failureCount, error) =>
          failureCount < 2 && !(isAxiosError(error) && (error.response?.status ?? 500) < 500),
      },
    },
  });
}

function Navigation() {
  const scheme = useColorScheme();
  const theme = useTheme();
  const status = useAuthStore((state) => state.status);
  const role = useAuthStore((state) => state.user?.role);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: theme.background,
      card: theme.background,
      text: theme.text,
      border: theme.border,
      primary: theme.primary,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="reader/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="quotes" />
          <Stack.Screen name="preview/[id]" />
          <Stack.Screen name="progress/[id]" />
          <Stack.Screen
            name="book/[id]"
            options={{
              headerShown: true,
              headerTransparent: true,
              headerTitle: '',
              headerBackVisible: false,
              headerLeft: () => <BackButton />,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedIn' && role === 'Admin'}>
          <Stack.Screen name="admin/users" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedIn' && role === 'Admin' && !FILE_MODE}>
          <Stack.Screen name="admin/login-history" />
          <Stack.Screen name="admin/notifications" />
          <Stack.Screen name="admin/email-test" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.userId);
  const hydrate = useAuthStore((state) => state.hydrate);
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_500Medium,
    CormorantGaramond_500Medium_Italic,
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
  });

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const ready = status !== 'loading' && (fontsLoaded || fontError !== null);

  // Cached data and favorites belong to the signed-in user.
  useEffect(() => {
    if (status === 'signedOut') {
      queryClient.clear();
      useFavoritesStore.getState().reset();
    } else if (status === 'signedIn' && userId !== undefined) {
      void useFavoritesStore.getState().load(userId);
      // Reading positions that could not be sent last time (offline, app closed) go out now.
      void flushAllPending(userId).then((sent) => {
        if (sent > 0) void queryClient.invalidateQueries({ queryKey: ['reading'] });
      });
      // Refresh profile fields (e.g. profilePhotoUrl) in case another session updated them.
      void getMyProfile()
        .then((profile) => {
          void useAuthStore.getState().updateUser({
            fullName: profile.fullName,
            profilePhotoUrl: profile.profilePhotoUrl ?? null,
          });
        })
        .catch(() => undefined);
    }
  }, [status, userId, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {ready ? <Navigation /> : null}
      <LibraryLoader ready={ready} showName={fontsLoaded} onShown={() => void SplashScreen.hideAsync()} />
    </QueryClientProvider>
  );
}
