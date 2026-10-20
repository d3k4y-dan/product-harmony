import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../hooks/useAuth';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { authService } from '../services/auth.service';

vi.mock('../services/auth.service', () => ({
  authService: { login: vi.fn(), me: vi.fn(), refresh: vi.fn(), logout: vi.fn() },
}));
vi.mock('../lib/toast', () => ({ toast: vi.fn() }));

const svc = authService as unknown as Record<string, ReturnType<typeof vi.fn>>;
const user = { id: 'ref_x', email: 'a@b.co', name: 'Ann', role: null, is_bootstrap: false };
const MIN = 60 * 1000;

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<div>login page</div>} />
          <Route path="/a" element={<ProtectedRoute><div>page A</div></ProtectedRoute>} />
          <Route path="/b" element={<ProtectedRoute><div>page B</div></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  Object.values(svc).forEach((f) => f.mockReset());
  svc.me.mockResolvedValue(user);
  svc.logout.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Keeps the user "active" while time passes. */
async function activeFor(ms: number) {
  for (let t = 0; t < ms; t += 30_000) {
    window.dispatchEvent(new Event('keydown'));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
  }
}

describe('refresh / idle-logout races', () => {
  it('only one refresh is in flight at a time, even across ticks', async () => {
    let resolve!: (u: typeof user) => void;
    svc.refresh.mockReturnValue(new Promise((r) => (resolve = r)));
    renderAt('/a');
    await screen.findByText('page A');
    await activeFor(9 * MIN);
    expect(svc.refresh).toHaveBeenCalledTimes(1);
    await act(async () => resolve(user));
    expect(screen.getByText('page A')).toBeTruthy();
  });

  it('a refresh resolving after idle logout does not revive the session', async () => {
    let resolve!: (u: typeof user) => void;
    svc.refresh.mockReturnValue(new Promise((r) => (resolve = r)));
    renderAt('/b');
    await screen.findByText('page B');
    await activeFor(8.5 * MIN); // refresh starts, then user goes idle
    expect(svc.refresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(10 * MIN + 31_000);
    });
    expect(svc.logout).toHaveBeenCalled();
    expect(screen.getByText('login page')).toBeTruthy();
    await act(async () => resolve(user));
    expect(screen.getByText('login page')).toBeTruthy();
    expect(screen.queryByText('page B')).toBeNull();
  });

  it('a failed (rotated/revoked) refresh signs out on any protected route', async () => {
    svc.refresh.mockRejectedValue(new Error('401'));
    renderAt('/a');
    await screen.findByText('page A');
    await activeFor(9 * MIN);
    expect(svc.logout).toHaveBeenCalled();
    expect(screen.getByText('login page')).toBeTruthy();
  });

  it('concurrent providers (two tabs) each refresh once and stay signed in', async () => {
    svc.refresh.mockResolvedValue(user);
    renderAt('/a');
    renderAt('/b');
    await screen.findByText('page A');
    await screen.findByText('page B');
    await activeFor(9 * MIN);
    expect(svc.refresh).toHaveBeenCalledTimes(2);
    expect(screen.getByText('page A')).toBeTruthy();
    expect(screen.getByText('page B')).toBeTruthy();
  });

  it('active use keeps rotating the session instead of idling out', async () => {
    svc.refresh.mockResolvedValue(user);
    renderAt('/a');
    await screen.findByText('page A');
    await activeFor(25 * MIN);
    expect(svc.refresh.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(svc.logout).not.toHaveBeenCalled();
    expect(screen.getByText('page A')).toBeTruthy();
  });
});
