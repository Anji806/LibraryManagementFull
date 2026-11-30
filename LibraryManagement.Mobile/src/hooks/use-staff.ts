import { useQuery } from '@tanstack/react-query';

import { getUsers } from '@/services/userAdminService';

// All accounts. Admin only: the member picker and the Users screen use it.
export function useUsers(enabled = true) {
  return useQuery({ queryKey: ['users', 'list'], queryFn: getUsers, enabled });
}
