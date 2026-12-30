import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../services/api';

interface AuthGateProps {
  children: React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const [checked, setChecked] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = () => {
    api
      .getAuthStatus()
      .then((s) => {
        if (!s.auth_enabled || s.user) {
          setAuthRequired(false);
        } else {
          setAuthRequired(true);
          setNeedsSetup(s.needs_setup);
          setMode(s.needs_setup ? 'register' : 'login');
        }
      })
      .catch(() => setAuthRequired(false))
      .finally(() => setChecked(true));
  };

  useEffect(() => {
    check();
  }, []);

  if (!checked) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-terminal-bg num text-xs text-terminal-amber">
        Initializing MintGrid security context...
      </div>
    );
  }

  if (!authRequired) return <>{children}</>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        await api.register(username, password);
      } else {
        await api.login(username, password);
      }
      setAuthRequired(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-terminal-bg p-4">
      <form onSubmit={submit} className="terminal-panel w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-terminal-border pb-3">
          <div className="flex h-8 w-8 items-center justify-center bg-terminal-amber font-bold text-black num text-xs">
            MG
          </div>
          <div>
            <div className="num text-xs font-bold tracking-[0.16em] text-terminal-amber">MINTGRID SECURITY</div>
            <div className="text-[10px] text-terminal-muted">
              {needsSetup ? 'Create first admin account' : 'Sign in to access your isolated workspace'}
            </div>
          </div>
          <Lock className="ml-auto h-4 w-4 text-terminal-cyan" />
        </div>

        <div className="space-y-2.5 text-[11px]">
          <label className="block space-y-1">
            <span className="num text-[9px] text-terminal-dim">USERNAME</span>
            <input
              required
              minLength={3}
              maxLength={32}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="num w-full border border-terminal-border bg-[#06090e] px-2.5 py-2 text-terminal-text focus:border-terminal-amber focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="num text-[9px] text-terminal-dim">PASSWORD (min 8 chars)</span>
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="num w-full border border-terminal-border bg-[#06090e] px-2.5 py-2 text-terminal-text focus:border-terminal-amber focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <div className="num border border-terminal-red/40 bg-terminal-red/10 px-2.5 py-1.5 text-[10px] text-terminal-red">
            {error}
          </div>
        )}

        <button
          disabled={busy}
          type="submit"
          className="num w-full bg-terminal-amber py-2 text-xs font-bold text-black hover:bg-[#ffaa2b]"
        >
          {busy ? 'VERIFYING...' : mode === 'register' ? 'CREATE ACCOUNT' : 'SIGN IN'}
        </button>

        {!needsSetup && (
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
            className="num w-full text-center text-[10px] text-terminal-cyan hover:underline"
          >
            {mode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}
          </button>
        )}
      </form>
    </div>
  );
};
