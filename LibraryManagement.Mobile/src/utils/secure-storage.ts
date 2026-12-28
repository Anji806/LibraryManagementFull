import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Tokens live in the device keychain / keystore (Expo SecureStore) on Android and iOS.
// SecureStore has no web implementation, so the browser preview (development only) falls back to
// localStorage, which is NOT secure storage.
const isWeb = Platform.OS === 'web';

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    if (isWeb) return window.localStorage.getItem(key);
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (isWeb) return window.localStorage.setItem(key, value);
    return SecureStore.setItemAsync(key, value);
  },

  async removeItem(key: string): Promise<void> {
    if (isWeb) return window.localStorage.removeItem(key);
    return SecureStore.deleteItemAsync(key);
  },
};
