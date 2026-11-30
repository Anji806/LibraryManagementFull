import { useQuery } from '@tanstack/react-query';

import { getBookStats } from '@/services/bookService';
import { getUserSummaries } from '@/services/userService';
import type { Role } from '@/types/api';

// Library totals. They change when books are borrowed or returned, so they refresh with the catalog.
export function useBookStats() {
  return useQuery({ queryKey: ['books', 'stats'], queryFn: getBookStats });
}

// Registered and active accounts: an admin-only figure, so only an admin asks for it.
export function useUserCounts(role?: Role) {
  return useQuery({
    queryKey: ['users', 'counts'],
    queryFn: async () => {
      const users = await getUserSummaries();
      return { total: users.length, active: users.filter((user) => user.isActive).length };
    },
    enabled: role === 'Admin',
  });
}
