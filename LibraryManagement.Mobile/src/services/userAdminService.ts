import type { AuthResponse, Role } from '@/types/api';
import type { MemberOption, UserAccount } from '@/types/staff';
import api from './api';

// Admin only: manage accounts and roles (the API answers 403 to anyone else).

// Admin and Librarian: the active members, so staff pick one by name instead of typing an ID.
export async function getMembers(): Promise<MemberOption[]> {
  const { data } = await api.get<MemberOption[]>('/members');
  return data;
}

export async function getUsers(): Promise<UserAccount[]> {
  const { data } = await api.get<UserAccount[]>('/users');
  return data;
}

export async function updateUser(
  userId: number,
  body: { fullName: string; role: Role; isActive: boolean; address: string },
): Promise<void> {
  await api.put(`/users/${userId}`, body);
}

export async function deleteUser(userId: number): Promise<void> {
  await api.delete(`/users/${userId}`);
}

// Creating an account is a registration (always a Member); the role and address are set right after, like the web app.
export async function createUser(input: {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  isActive: boolean;
  address: string;
}): Promise<void> {
  const { data } = await api.post<AuthResponse>(
    '/auth/register',
    { fullName: input.fullName, email: input.email, password: input.password },
    { skipAuth: true },
  );

  if (input.role !== 'Member' || input.address.trim() || !input.isActive) {
    await updateUser(data.userId, {
      fullName: input.fullName,
      role: input.role,
      isActive: input.isActive,
      address: input.address,
    });
  }
}
