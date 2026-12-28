import { secureStorage } from '@/utils/secure-storage';

const KEY = 'library.deviceId';

function randomId() {
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

let cached: string | null = null;

// Identifies this app install to the API's two-device limit. Not proof of identity.
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  try {
    let id = await secureStorage.getItem(KEY);
    if (!id) {
      id = randomId();
      await secureStorage.setItem(KEY, id);
    }
    cached = id;
  } catch {
    cached = randomId();
  }
  return cached;
}
