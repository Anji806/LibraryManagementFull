import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { findCoverByTitle } from '@/services/coverService';
import { isbnCoverUrl } from '@/utils/cover';

type CoverSource = { coverUrl?: string | null; isbn?: string | null; title: string; author?: string };

const DAY = 24 * 60 * 60 * 1000;

// Picks the picture for a book, trying in order:
//   1. the cover URL stored with the book in the library database,
//   2. the Open Library cover for the book's ISBN,
//   3. an Open Library search by title and author.
// Each step is only tried when the previous picture fails to load; `uri` is null when none works,
// and the caller then shows the designed title tile.
export function useCover({ coverUrl, isbn, title, author }: CoverSource) {
  const [failed, setFailed] = useState<string[]>([]);

  const direct = [coverUrl?.trim() || null, isbnCoverUrl(isbn)].filter((url): url is string => Boolean(url));
  const nextDirect = direct.find((url) => !failed.includes(url));
  const needSearch = nextDirect === undefined && Boolean(title);

  const search = useQuery({
    queryKey: ['cover-search', title, author ?? ''],
    queryFn: () => findCoverByTitle(title, author),
    enabled: needSearch,
    staleTime: Infinity,
    gcTime: DAY,
    retry: false,
  });

  const found = needSearch ? (search.data ?? null) : null;
  const uri = nextDirect ?? (found && !failed.includes(found) ? found : null);

  return {
    uri,
    // The picture could not be loaded: move on to the next source.
    onError: () => {
      if (uri) setFailed((current) => [...current, uri]);
    },
  };
}
