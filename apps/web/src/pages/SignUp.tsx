import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthLayout, FieldError } from './AuthLayout';
import { Glyph } from '../ui/pieces';
import { useAuth, useIsSignedIn } from '../store/auth';
import { Icon } from '../ui/icons';
import { Spinner } from '../ui/components';

function DemoBoard() {
  return (
    <div className="tta-panel grid w-full max-w-[16rem] grid-cols-3 gap-1.5 p-2.5">
      {['X', null, 'O', null, 'X', null, 'O', null, 'X'].map((cell, index) => (
        <div
          key={index}
          className="grid aspect-square place-items-center rounded-[8px] p-[16%]"
          style={{ background: 'var(--cell)', border: '1px solid var(--border)' }}
        >
          {cell && (
            <Glyph mark={cell as 'X' | 'O'} set="geometric" color={cell === 'X' ? 'var(--markX)' : 'var(--markO)'} />
          )}
        </div>
      ))}
    </div>
  );
}

export default function SignUp() {
  const navigate = useNavigate();
  const { register, playAsGuest, busy, error, clearError } = useAuth();
  const signedIn = useIsSignedIn();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    clearError();
    if (await register(username.trim(), password, email.trim() || undefined)) navigate('/home');
  };

  // Already signed in: no second account needed.
  if (signedIn) return <Navigate to="/home" replace />;

  const guest = async () => {
    clearError();
    if (await playAsGuest()) navigate('/home');
  };

  const strength = passwordStrength(password);

  return (
    <AuthLayout
      title="Create your arena account"
      subtitle="One account for web and app. Your look and stats follow you."
      board={<DemoBoard />}
      footer={
        <>
          Already playing?{' '}
          <Link to="/signin" className="tta-link">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div>
          <label htmlFor="username" className="mb-1 block text-xs font-medium">
            Username
          </label>
          <input
            id="username"
            className="tta-input"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="arena_player"
            minLength={3}
            maxLength={20}
            required
          />
          <p className="mt-1 text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
            3–20 letters, numbers or underscores.
          </p>
        </div>

        <div>
          <label htmlFor="email" className="mb-1 block text-xs font-medium">
            Email <span style={{ color: 'var(--textDim)' }}>(optional, for recovery)</span>
          </label>
          <input
            id="email"
            className="tta-input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label htmlFor="new-password" className="mb-1 block text-xs font-medium">
            Password
          </label>
          <input
            id="new-password"
            className="tta-input"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />
          <div className="mt-1.5 flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map((step) => (
              <span
                key={step}
                className="h-1 flex-1 rounded-full"
                style={{
                  background:
                    step < strength.score
                      ? strength.score >= 3
                        ? 'var(--win)'
                        : 'var(--accent)'
                      : 'var(--border)',
                  transition: 'background 150ms ease',
                }}
              />
            ))}
          </div>
          <p className="mt-1 text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
            {strength.hint}
          </p>
        </div>

        <FieldError message={error} />

        <button type="submit" className="tta-btn tta-btn-primary w-full" disabled={busy}>
          {busy ? <Spinner label="Creating account" /> : 'Create account'}
        </button>
      </form>

      <div className="my-4 flex items-center gap-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        <span className="tta-hairline flex-1" />
        or
        <span className="tta-hairline flex-1" />
      </div>

      <button type="button" onClick={guest} className="tta-btn tta-btn-ghost w-full" disabled={busy}>
        <Icon name="user" size={15} /> Start as a guest
      </button>
    </AuthLayout>
  );
}

function passwordStrength(password: string): { score: number; hint: string } {
  if (!password) return { score: 0, hint: 'Use 8 or more characters with a number or symbol.' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  const hints = ['Too weak', 'Weak', 'Good', 'Strong', 'Very strong'];
  return { score, hint: hints[Math.min(score, 4)] };
}
