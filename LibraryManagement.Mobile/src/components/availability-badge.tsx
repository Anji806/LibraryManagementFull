import type { Book } from '@/types/api';
import { Badge } from './badge';

export function AvailabilityBadge({ book, long }: { book: Pick<Book, 'availableCopies' | 'totalCopies'>; long?: boolean }) {
  const available = book.availableCopies > 0;
  const label = !available
    ? 'Unavailable'
    : long
      ? `${book.availableCopies} of ${book.totalCopies} available`
      : 'Available';
  return <Badge label={label} tone={available ? 'success' : 'danger'} />;
}
