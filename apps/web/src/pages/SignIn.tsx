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
      {['X', 'O', null, 'O', 'X', null, null, null, 'X'].map((cell, index) => (
        <div
          key={index}
          className="grid aspect-square place-items-center rounded-[8px] p-[16%]"
          style={{ background: 'var(--cell)', border: '1px solid var(--border)' }}
        >
          {cell && (
            <Glyph
              mark={cell as 'X' | 'O'}
              set="neon"
              color={cell === 'X' ? 'var(--markX)' : 'var(--markO)'}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function SignIn() {
  const navigate = useNavigate();
  const { login, playAsGuest, busy, error, clearError } = useAuth();
  const signedIn = useIsSignedIn();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    clearError();
    if (await login(identifier.trim(), password)) navigate('/home');
  };

  const guest = async () => {
    clearError();
    if (await playAsGuest()) navigate('/home');
  };

  // A player with a live session has nothing to sign in for.
  if (signedIn) return <Navigate to="/home" replace />;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to keep your rating, streak and look in sync."
      board={<DemoBoard />}
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="tta-link">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3" noValidate>
        <div>
          <label htmlFor="identifier" className="mb-1 block text-xs font-medium">
            Username or email
          </label>
          <input
            id="identifier"
            className="tta-input"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="arena_player"
            required
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-xs font-medium">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              className="tta-input pr-10"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
            />
            <button
              type="button"
              onClick={() => setShow((value) => !value)}
              aria-label={show ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5"
              style={{ color: 'var(--textDim)' }}
            >
              <Icon name="eye" size={15} />
            </button>
          </div>
        </div>

        <FieldError message={error} />

        <button type="submit" className="tta-btn tta-btn-primary w-full" disabled={busy}>
          {busy ? <Spinner label="Signing in" /> : 'Sign in'}
        </button>
      </form>

      <div className="my-4 flex items-center gap-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        <span className="tta-hairline flex-1" />
        or
        <span className="tta-hairline flex-1" />
      </div>

      <button type="button" onClick={guest} className="tta-btn tta-btn-ghost w-full" disabled={busy}>
        <Icon name="user" size={15} /> Play as a guest
      </button>
      <p className="mt-2 text-center text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
        Guest accounts can play online but stay out of the ranked board.
      </p>
    </AuthLayout>
  );
}
