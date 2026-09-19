import { api } from './api';
import type { Paginated, UserRow } from '../types/product';

/**
 * Login accounts are read-only here — they are created together with the HR
 * profile from the Employees screen so the two can never diverge.
 */
export const usersService = {
  async list(params: { page?: number; limit?: number } = {}) {
    const { data } = await api.get<Paginated<UserRow>>('/users', { params });
    return data;
  },
};
