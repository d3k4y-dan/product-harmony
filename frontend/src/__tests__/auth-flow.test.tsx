import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, cleanup } from '@testing-library/react';

afterEach(() => cleanup());
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { authService } from '../services/auth.service';
import { api } from '../services/api';

vi.mock('../services/auth.service', () => ({
  authService: { login: vi.fn(), me: vi.fn(), refresh: vi.fn(), logout: vi.fn() },
}));
vi.mock('../lib/toast', () => ({ toast: vi.fn() }));

const svc = authService as unknown as Record<string, ReturnType<typeof vi.fn>>;
const user = { id: 'ref_x', email: 'a@b.co', name: 'Ann', role: null, is_bootstrap: false };

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return <div>secret page {auth.user?.name}</div>;
}

function renderApp(path = '/') {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<div>login page</div>} />
          <Route path="/" element={<ProtectedRoute><Probe /></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset());
  svc.logout.mockResolvedValue(undefined);
  svc.refresh.mockResolvedValue(user);
  localStorage.clear();
});

describe('cookie auth flow (frontend)', () => {
  it('api client sends cookies and no Authorization header', () => {
    expect(api.defaults.withCredentials).toBe(true);
    expect(JSON.stringify(api.defaults.headers)).not.toMatch(/Bearer/);
  });

  it('shows a loading state while /auth/me is pending, then hydrates', async () => {
    let resolve!: (u: typeof user) => void;
    svc.me.mockReturnValue(new Promise((r) => (resolve = r)));
    renderApp();
    expect(screen.getByText('Loading…')).toBeTruthy();
    await act(async () => resolve(user));
    expect(await screen.findByText('secret page Ann')).toBeTruthy();
  });

  it('protected route redirects to /login without a session', async () => {
    svc.me.mockRejectedValue(new Error('401'));
    renderApp();
    expect(await screen.findByText('login page')).toBeTruthy();
  });

  it('login and logout update state and never touch localStorage', async () => {
    svc.me.mockResolvedValue(user);
    svc.login.mockResolvedValue(user);
    const spy = vi.spyOn(Storage.prototype, 'setItem');
    renderApp();
    await screen.findByText('secret page Ann');
    await act(() => auth.login('a@b.co', 'secret1'));
    expect(svc.login).toHaveBeenCalledWith('a@b.co', 'secret1');
    act(() => auth.logout());
    expect(svc.logout).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('login page')).toBeTruthy());
    expect(spy).not.toHaveBeenCalled();
  });

  it('ends the session after the idle window expires', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    svc.me.mockResolvedValue(user);
    renderApp();
    await screen.findByText('secret page Ann');
    await act(async () => {
      vi.advanceTimersByTime(10 * 60 * 1000 + 31_000);
    });
    expect(svc.logout).toHaveBeenCalled();
    expect(screen.getByText('login page')).toBeTruthy();
    vi.useRealTimers();
  });
});
