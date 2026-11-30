import axios, { isAxiosError } from 'axios';

import { API_URL } from '@/constants/config';
import { useAuthStore } from '@/store/authStore';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Send the request without the Authorization header (login, register...). */
    skipAuth?: boolean;
  }
}

// The one Axios instance every service uses.
const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && !config.skipAuth) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired or revoked token ends the session; the navigation guard then shows the login screen.
api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error) && error.response?.status === 401 && !error.config?.skipAuth) {
      void useAuthStore.getState().clearSession();
    }
    return Promise.reject(error);
  },
);

export default api;
