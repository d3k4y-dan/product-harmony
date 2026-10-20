import { api, setCsrfToken } from './api';
import type { AuthUser } from '../types/product';

/** The backend sets/clears the httpOnly session cookie; we only read the user. */
interface AuthResponse {
  user: AuthUser;
}

export const authService = {
  async login(email: string, password: string) {
    const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
    return data.user;
  },
  async me() {
    const { data } = await api.get<AuthUser>('/auth/me');
    return data;
  },
  /** Slides the session forward while the user is active. */
  async refresh() {
    const { data } = await api.post<AuthResponse>('/auth/refresh');
    return data.user;
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setCsrfToken(null);
    }
  },
};
