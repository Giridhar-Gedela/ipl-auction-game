import { useState } from 'react';
import { LogOut, Shield, UserCheck, X } from 'lucide-react';
import type { AuthUser } from '../../shared/types';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { api } from '../utils/apiClient';

interface AuthModalProps {
  isOpen: boolean;
  currentUser: AuthUser | null;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
  onSignOut: () => Promise<void>;
}

export function AuthModal({
  isOpen,
  currentUser,
  onClose,
  onAuthenticated,
  onSignOut,
}: AuthModalProps) {
  const [tab, setTab] = useState<'guest' | 'login' | 'register'>('guest');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (tab === 'guest') {
        if (!username.trim()) {
          throw new Error('Please enter a franchise owner nickname.');
        }
        if (isSupabaseConfigured && supabase) {
          await supabase.auth.signOut().catch(() => {});
        }
        const res = await api.guestLogin(username.trim());
        onAuthenticated(res.user, res.token);
        onClose();
        return;
      }

      if (tab === 'login') {
        if (isSupabaseConfigured && supabase) {
          const cleanEmail = email.trim();
          if (!cleanEmail) {
            throw new Error('Please enter your email address.');
          }
          const { data, error: authErr } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          if (authErr) throw new Error(authErr.message);
          if (!data.session || !data.user) {
            throw new Error('Unable to start session. Please verify your email and try again.');
          }
          const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
          const displayName =
            typeof meta.username === 'string' && meta.username.trim()
              ? meta.username.trim()
              : data.user.email?.split('@')[0] || 'FranchiseOwner';
          onAuthenticated(
            {
              id: data.user.id,
              username: displayName,
              email: data.user.email ?? undefined,
              isGuest: false,
            },
            data.session.access_token,
          );
          onClose();
          return;
        }

        const res = await api.login(username.trim(), password);
        onAuthenticated(res.user, res.token);
        onClose();
        return;
      }

      // Create Account
      if (isSupabaseConfigured && supabase) {
        const cleanEmail = email.trim();
        const cleanUsername = username.trim();
        if (!cleanUsername || cleanUsername.length < 2) {
          throw new Error('Owner name must be at least 2 characters.');
        }
        if (!cleanEmail) {
          throw new Error('Email address is required.');
        }
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              username: cleanUsername,
            },
          },
        });
        if (signUpErr) throw new Error(signUpErr.message);

        if (data.session && data.user) {
          onAuthenticated(
            {
              id: data.user.id,
              username: cleanUsername,
              email: data.user.email ?? cleanEmail,
              isGuest: false,
            },
            data.session.access_token,
          );
          onClose();
          return;
        }

        setNotice(
          'Account created! Check your inbox to confirm your email address, then sign in.',
        );
        setTab('login');
        return;
      }

      const res = await api.register(username.trim(), password, email.trim() || undefined);
      onAuthenticated(res.user, res.token);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#111114] border border-zinc-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#D4AF37]" />
            <h2 id="auth-modal-title" className="font-display text-2xl font-semibold text-zinc-100">
              Franchise Owner Sign In
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {currentUser && (
          <div className="mb-4 rounded-lg bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-100 truncate">
                Signed in as {currentUser.username}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {currentUser.isGuest
                  ? 'Guest session'
                  : currentUser.email || 'Supabase account'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setLoading(true);
                await onSignOut();
                setLoading(false);
              }}
              className="px-2.5 py-1.5 rounded-md bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#09090B] rounded-lg mb-5 border border-zinc-800">
          <button
            type="button"
            onClick={() => {
              setTab('guest');
              setError(null);
              setNotice(null);
            }}
            className={`py-2 px-3 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'guest' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Quick Guest
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
              setNotice(null);
            }}
            className={`py-2 px-3 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'login' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
              setNotice(null);
            }}
            className={`py-2 px-3 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === 'register' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {(tab === 'guest' || tab === 'register' || !isSupabaseConfigured) && (
            <div>
              <label htmlFor="auth-username" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Owner Name / Username
              </label>
              <input
                id="auth-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. NawabOwner"
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          )}

          {((tab === 'login' && isSupabaseConfigured) || tab === 'register') && (
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-300 mb-1.5">
                {isSupabaseConfigured ? 'Email' : 'Email (optional)'}
              </label>
              <input
                id="auth-email"
                type="email"
                required={isSupabaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          )}

          {tab !== 'guest' && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          )}

          {notice && (
            <div className="rounded-lg bg-emerald-950/60 border border-emerald-800/70 px-3.5 py-2.5 text-xs text-emerald-200">
              {notice}
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-semibold text-sm py-2.5 px-4 transition-colors"
          >
            <UserCheck className="w-4 h-4" />
            {loading
              ? 'Connecting...'
              : tab === 'guest'
                ? 'Continue as Guest Owner'
                : tab === 'login'
                  ? 'Sign In'
                  : 'Create Owner Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
