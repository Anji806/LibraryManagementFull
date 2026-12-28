import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { resolveApiAssetUrl } from '@/services/userService';
import { useAuthStore } from '@/store/authStore';
import { ThemedText } from './themed-text';

type Props = {
  fullName?: string | null;
  profilePhotoUrl?: string | null;
  size: number;
  borderWidth?: number;
  borderColor?: string;
};

export function getInitials(fullName?: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/**
 * Circular user avatar displaying the authenticated profile photo when available,
 * with a clean Forest Green initials fallback.
 */
export function UserAvatar({ fullName, profilePhotoUrl, size, borderWidth = 0, borderColor }: Props) {
  const theme = useTheme();
  const token = useAuthStore((state) => state.token);
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const uri = resolveApiAssetUrl(profilePhotoUrl);
  const showImage = Boolean(uri && token && uri !== failedUri);
  const radius = size / 2;
  const fontSize = Math.max(14, Math.round(size * 0.36));

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: theme.primary,
          borderWidth,
          borderColor: borderColor ?? 'transparent',
        },
      ]}>
      {showImage && uri && token ? (
        <Image
          source={/^https?:/i.test(uri) ? { uri, headers: { Authorization: `Bearer ${token}` } } : { uri }}
          style={{ width: '100%', height: '100%', borderRadius: radius }}
          contentFit="cover"
          transition={180}
          onError={() => setFailedUri(uri)}
          accessibilityLabel={`Profile photo of ${fullName ?? 'user'}`}
        />
      ) : (
        <ThemedText
          style={{
            color: theme.onPrimary,
            fontFamily: Fonts.heading,
            fontSize,
            lineHeight: Math.round(fontSize * 1.2),
          }}>
          {getInitials(fullName)}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
