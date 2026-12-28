import { Platform } from 'react-native';

import { API_URL, FILE_MODE } from '@/constants/config';
import { LOCAL_PHOTO } from '@/local/libraryData';
import { photoUri, savePhoto } from '@/local/libraryStorage';
import { useAuthStore } from '@/store/authStore';
import type { SessionInfo, UserProfile, UserSummary } from '@/types/api';
import api from './api';

export type PickedProfilePhoto = {
  uri: string;
  name: string;
  mimeType: string;
  file?: Blob;
};

/** Turns a relative API asset path (e.g. "/api/profile/photo?v=123") into an absolute URL for expo-image. */
export function resolveApiAssetUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith(LOCAL_PHOTO)) return photoUri(path.slice(LOCAL_PHOTO.length));
  if (/^https?:\/\//i.test(path)) return path;
  const origin = API_URL.replace(/\/api\/?$/, '');
  return path.startsWith('/') ? `${origin}${path}` : `${API_URL}/${path}`;
}

export async function getMyProfile(): Promise<UserProfile> {
  const { data } = await api.get<UserProfile>('/profile');
  return data;
}

export async function uploadProfilePhoto(
  photo: PickedProfilePhoto,
  onProgress?: (percent: number) => void,
): Promise<UserProfile> {
  if (FILE_MODE) {
    // No server to upload to: keep the picture on this phone and remember its name with the account.
    const name = `user-${useAuthStore.getState().user?.userId ?? 0}-${Date.now()}.jpg`;
    await savePhoto(name, photo);
    const { data } = await api.put<UserProfile>('/profile/photo', { photo: name });
    return data;
  }

  const form = new FormData();
  if (Platform.OS === 'web' && photo.file) {
    form.append('file', photo.file, photo.name);
  } else {
    form.append('file', { uri: photo.uri, name: photo.name, type: photo.mimeType } as unknown as Blob);
  }

  const { data } = await api.put<UserProfile>('/profile/photo', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
    transformRequest: (body) => body,
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    },
  });
  return data;
}

export async function deleteProfilePhoto(): Promise<UserProfile> {
  const { data } = await api.delete<UserProfile>('/profile/photo');
  return data;
}

export async function getMySessions(): Promise<SessionInfo[]> {
  const { data } = await api.get<SessionInfo[]>('/auth/sessions');
  return data;
}

export async function logoutAllDevices(): Promise<void> {
  await api.post('/auth/logout-all');
}

// Admin only (the API answers 403 to anyone else): all accounts, for the registered / active user counts.
export async function getUserSummaries(): Promise<UserSummary[]> {
  const { data } = await api.get<UserSummary[]>('/users');
  return data;
}
