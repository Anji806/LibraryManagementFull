import { Platform } from 'react-native';

// The API address comes from EXPO_PUBLIC_API_URL (see .env.example). Without it we fall back to the
// development machine's API: the Android emulator reaches the host PC at 10.0.2.2, while iOS
// simulators and web can use localhost. A physical phone needs the PC's LAN address in the .env file.
const defaultUrl = Platform.select({
  android: 'http://10.0.2.2:5154/api',
  default: 'http://localhost:5154/api',
});

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || defaultUrl).replace(/\/+$/, '');

/** The app reads its data from one file on the phone instead of the API (build profile "file" in eas.json). */
export const FILE_MODE = process.env.EXPO_PUBLIC_DATA_SOURCE === 'file';

export const PAGE_SIZE = 10;
