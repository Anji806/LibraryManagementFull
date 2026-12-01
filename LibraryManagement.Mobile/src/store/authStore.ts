import { secureStorage } from '@/utils/secure-storage';
import { create } from 'zustand';

import type { AuthResponse, AuthUser } from '@/types/api';

const TOKEN_KEY = 'auth.token';
const USER_KEY = 'auth.user';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: Status;
  token: string | null;
  user: AuthUser | null;
  hydrate: () => Promise<void>;
  setSession: (auth: AuthResponse) => Promise<void>;
  updateUser: (patch: Partial<AuthUser>) => Promise<void>;
  clearSession: () => Promise<void>;
}

// A JWT's exp claim (seconds); null when it can't be read.
function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(payload)) as { exp?: number };
    return typeof json.exp === 'number' ? json.exp : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  token: null,
  user: null,

  // Restores a saved sign-in on app start (dropping it if the token has expired).
  async hydrate() {
    try {
      const [token, rawUser] = await Promise.all([
        secureStorage.getItem(TOKEN_KEY),
        secureStorage.getItem(USER_KEY),
      ]);
      const exp = token ? tokenExpiry(token) : null;
      const expired = exp !== null && exp * 1000 <= Date.now();

      if (token && rawUser && !expired) {
        set({ status: 'signedIn', token, user: JSON.parse(rawUser) as AuthUser });
        return;
      }
    } catch {
      /* unreadable storage: treat as signed out */
    }
    set({ status: 'signedOut', token: null, user: null });
  },

  async setSession({ token, ...user }) {
    await Promise.all([
      secureStorage.setItem(TOKEN_KEY, token),
      secureStorage.setItem(USER_KEY, JSON.stringify(user)),
    ]);
    set({ status: 'signedIn', token, user });
  },

  async updateUser(patch) {
    const current = get().user;
    if (!current) return;
    const next = { ...current, ...patch };
    set({ user: next });
    await secureStorage.setItem(USER_KEY, JSON.stringify(next));
  },

  async clearSession() {
    set({ status: 'signedOut', token: null, user: null });
    await Promise.all([
      secureStorage.removeItem(TOKEN_KEY).catch(() => undefined),
      secureStorage.removeItem(USER_KEY).catch(() => undefined),
    ]);
  },
}));
