import type { DocumentPickerAsset } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

// The app's own copy of the data file, in its private folder. A new version is written beside it first and then
// swapped in, so an interrupted save cannot damage the good copy.
const main = () => new File(Paths.document, 'library-data.json');
const partial = () => new File(Paths.document, 'library-data.new.json');

export function loadText(): string | null {
  const file = main();
  return file.exists ? file.textSync() : null;
}

export function saveText(content: string): void {
  const next = partial();
  next.create({ overwrite: true });
  next.writeSync(content);
  next.moveSync(main(), { overwrite: true });
}

export const readPicked = (asset: DocumentPickerAsset): Promise<string> => new File(asset.uri).text();

/** Opens the phone's share sheet, to save a copy of the data to Files, Drive, etc. */
export async function shareCopy(): Promise<void> {
  await Sharing.shareAsync(main().uri, { mimeType: 'application/json', dialogTitle: 'Save a copy of the library' });
}

// ---- profile photos: one small JPEG per person, beside the data ----

const photoFolder = () => new Directory(Paths.document, 'profile-photos');

export const photoUri = (name: string): string => new File(photoFolder(), name).uri;

export async function savePhoto(name: string, photo: { uri: string }): Promise<void> {
  photoFolder().create({ intermediates: true, idempotent: true });
  await new File(photo.uri).copy(new File(photoFolder(), name));
}

/** Deletes photos nobody uses any more (replaced, removed, or of a deleted account). */
export function prunePhotos(keep: string[]): void {
  try {
    if (!photoFolder().exists) return;
    for (const item of photoFolder().list()) if (item instanceof File && !keep.includes(item.name)) item.delete();
  } catch {
    /* clean-up is best effort */
  }
}
