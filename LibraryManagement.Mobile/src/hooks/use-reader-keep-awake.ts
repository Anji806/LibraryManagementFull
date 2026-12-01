import { useKeepAwake } from 'expo-keep-awake';

// Keeps the screen on while a book is open.
export function useReaderKeepAwake() {
  useKeepAwake();
}
