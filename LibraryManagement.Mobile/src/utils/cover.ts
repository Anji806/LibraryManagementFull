// Open Library serves a cover for most real ISBNs: https://openlibrary.org/dev/docs/api/covers
// `default=false` makes it answer 404 (instead of a blank image) when it has no cover, so the app can
// fall back to something else.
export function isbnCoverUrl(isbn?: string | null): string | null {
  const clean = (isbn ?? '').replace(/[-\s]/g, '');
  // ISBN-10 (may end in X) or ISBN-13. Anything else cannot have a cover.
  if (!/^(\d{9}[\dXx]|\d{13})$/.test(clean)) return null;
  return `https://covers.openlibrary.org/b/isbn/${clean}-L.jpg?default=false`;
}

export function coverByIdUrl(coverId: number): string {
  return `https://covers.openlibrary.org/b/id/${coverId}-L.jpg?default=false`;
}
