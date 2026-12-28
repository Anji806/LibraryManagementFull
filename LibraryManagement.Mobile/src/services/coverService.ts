import { create } from 'axios';

import { coverByIdUrl } from '@/utils/cover';

// A separate client on purpose: the library API client adds the signed-in user's token to every request,
// and that must never be sent to a third-party site.
const openLibrary = create({ baseURL: 'https://openlibrary.org', timeout: 15000 });

type SearchResult = { docs?: { title?: string; author_name?: string[]; cover_i?: number }[] };

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);

// Finds a cover by title (and author, to pick the right edition) for books whose ISBN has no cover,
// or is not a real ISBN. Returns null when Open Library has nothing.
export async function findCoverByTitle(title: string, author?: string): Promise<string | null> {
  const { data } = await openLibrary.get<SearchResult>('/search.json', {
    params: { title, limit: 8, fields: 'title,author_name,cover_i' },
  });

  const withCover = (data.docs ?? []).filter((doc) => typeof doc.cover_i === 'number');
  if (withCover.length === 0) return null;

  // Prefer a result by the same author when we know the author.
  const wanted = words(author ?? '');
  const sameAuthor = wanted.length
    ? withCover.find((doc) => {
        const names = words((doc.author_name ?? []).join(' '));
        return wanted.some((word) => names.includes(word));
      })
    : undefined;

  const pick = sameAuthor ?? withCover[0];
  return coverByIdUrl(pick.cover_i as number);
}
