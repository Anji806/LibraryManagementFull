import { useQuery } from '@tanstack/react-query';

import { getMembers, getUsers } from '@/services/userAdminService';

// The active members, for choosing who to lend to or look up (Admin and Librarian).
export function useMembers() {
  return useQuery({ queryKey: ['members', 'active'], queryFn: getMembers });
}

// All accounts. Admin only: the member picker and the Users screen use it.
export function useUsers(enabled = true) {
  return useQuery({ queryKey: ['users', 'list'], queryFn: getUsers, enabled });
}
