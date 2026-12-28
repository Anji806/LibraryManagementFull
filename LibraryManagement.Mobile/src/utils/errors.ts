import { isAxiosError } from 'axios';

// Turns an API failure into a message for the user (mirrors the web app's wording).
export function getApiErrorMessage(error: unknown, fallback = 'The request could not be completed.'): string {
  if (!isAxiosError(error)) return fallback;

  const status = error.response?.status;
  const data = error.response?.data as
    | { message?: unknown; title?: unknown; errors?: Record<string, unknown> }
    | undefined;

  if (!status) return 'Could not connect to the library service. Check your connection and try again.';
  if (status === 401) return 'Your session is no longer valid. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.';

  if (typeof data?.message === 'string') return data.message;

  if (status === 400) {
    if (typeof data?.title === 'string') return data.title;
    if (data?.errors && typeof data.errors === 'object') {
      const first = Object.values(data.errors).flat().find((value) => typeof value === 'string');
      if (typeof first === 'string') return first;
    }
    return 'Please check the submitted information and try again.';
  }

  if (status >= 500) return 'The library service encountered an error. Please try again later.';
  return fallback;
}
