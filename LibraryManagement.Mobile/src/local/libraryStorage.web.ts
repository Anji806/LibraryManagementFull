import type { DocumentPickerAsset } from 'expo-document-picker';

// Browser preview (development only): the data is kept in localStorage.
const KEY = 'library-data';

export const loadText = (): string | null => window.localStorage.getItem(KEY);
export const saveText = (content: string): void => window.localStorage.setItem(KEY, content);
export const readPicked = (asset: DocumentPickerAsset): Promise<string> => (asset.file as Blob).text();
export async function shareCopy(): Promise<void> {
  throw new Error('Saving a copy works only on the phone.');
}

const PHOTO = 'photo:';
export const photoUri = (name: string): string => window.localStorage.getItem(PHOTO + name) ?? '';
export async function savePhoto(name: string, photo: { uri: string; file?: Blob }): Promise<void> {
  const reader = new FileReader();
  await new Promise((resolve, reject) => {
    reader.onload = resolve;
    reader.onerror = reject;
    reader.readAsDataURL(photo.file as Blob);
  });
  window.localStorage.setItem(PHOTO + name, reader.result as string);
}
export function prunePhotos(keep: string[]): void {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith(PHOTO) && !keep.includes(key.slice(PHOTO.length))) window.localStorage.removeItem(key);
  }
}
