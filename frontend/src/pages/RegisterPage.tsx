import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await register(email, name, password);
      navigate('/products');
    } catch {
      setError('Could not create account. Email may already be in use.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8 bg-paper-soft">
      <form onSubmit={onSubmit} className="card w-full max-w-md p-8">
        <h2 className="text-2xl text-ink">Create your account</h2>
        <p className="text-sm text-brown-500 mt-1">Start managing your catalog.</p>

        {error && (
          <div className="mt-6 rounded-lg border border-brown-200 bg-brown-50 px-3 py-2 text-sm text-brown-600">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div>
            <label className="label">Full name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={255}
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={255}
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              maxLength={128}
            />
          </div>
        </div>

        <button type="submit" className="btn-forest w-full mt-6" disabled={loading}>
          {loading ? 'Creating…' : 'Create account'}
        </button>

        <p className="text-sm text-brown-500 mt-6 text-center">
          Have an account?{' '}
          <Link to="/login" className="text-forest-500 hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
