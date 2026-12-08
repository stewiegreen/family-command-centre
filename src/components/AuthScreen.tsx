import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input } from './ui/Input';
import { cn } from '../lib/cn';
import { HAS_BUILT_IN_CONFIG } from '../lib/firebaseConfig';

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'That email and password don’t match. Check both and try again.',
  'auth/wrong-password': 'That email and password don’t match. Check both and try again.',
  'auth/user-not-found': 'That email and password don’t match. Check both and try again.',
  'auth/invalid-email': 'That doesn’t look like an email address.',
  'auth/email-already-in-use': 'That email already has an account. Use Sign in instead.',
  'auth/weak-password': 'Choose a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'Can’t reach the server. Check your connection and try again.',
};

function friendlyError(ex: unknown): string {
  const code = (ex as { code?: string } | null)?.code;
  if (code && AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];
  return ex instanceof Error ? ex.message : 'Sign-in failed. Try again.';
}

export function AuthScreen() {
  const { signIn, signUp, connectCloud, loadCloudConfig, cloudReady } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const ensureCloud = async () => {
    if (cloudReady) return true;
    const cfg = loadCloudConfig();
    if (!cfg) throw new Error('Firebase is not configured in this build.');
    const ok = await connectCloud(cfg);
    if (!ok) throw new Error('Failed to connect to Firebase');
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await ensureCloud();
      if (mode === 'signup') {
        if (!displayName.trim()) throw new Error('Enter your name');
        if (password.length < 6) throw new Error('Password must be at least 6 characters');
        if (!inviteCode.trim()) throw new Error('An invite code is required to create an account');
        await signUp(email, password, displayName.trim(), inviteCode.trim());
      } else {
        await signIn(email, password);
      }
    } catch (ex) {
      setErr(friendlyError(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-page relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% 28%, color-mix(in srgb, #a3e635 12%, transparent), transparent 70%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(163,230,53,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(163,230,53,0.35) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 70% 55% at 50% 30%, black, transparent)',
        }}
      />

      <div className="w-full max-w-md space-y-5 relative z-10">
        <div className="text-center">
          <img
            src="/greenhq-logo.png"
            alt="Green HQ"
            className="w-full max-w-[22rem] sm:max-w-md mx-auto drop-shadow-[0_0_24px_rgba(163,230,53,0.25)]"
          />
          <p className="text-sm text-muted mt-3">
            {HAS_BUILT_IN_CONFIG
              ? 'Sign in with your email — same link works on every phone'
              : 'Each person signs in with their own email'}
          </p>
        </div>

        <Card className="space-y-4">
          <div className="flex gap-2 p-1 bg-surface rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErr('');
              }}
              className={cn(
                'flex-1 py-2 text-sm rounded-lg font-medium transition-colors',
                mode === 'signin' ? 'bg-surface-3 text-fg shadow-sm' : 'text-muted hover:text-fg',
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErr('');
              }}
              className={cn(
                'flex-1 py-2 text-sm rounded-lg font-medium transition-colors',
                mode === 'signup' ? 'bg-surface-3 text-fg shadow-sm' : 'text-muted hover:text-fg',
              )}
            >
              Create account
            </button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-invite" className="text-xs text-muted mb-1 block">Invite code</label>
                  <Input
                    id="auth-invite"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="From a parent in Settings"
                    className="uppercase tracking-widest"
                    autoComplete="off"
                    required
                  />
                  <p className="text-[11px] text-muted mt-1">
                    Required. Ask a parent for a one-time code — accounts without an invite are not
                    created.
                  </p>
                </div>
                <div>
                  <label htmlFor="auth-name" className="text-xs text-muted mb-1 block">Your name</label>
                  <Input
                    id="auth-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex"
                    autoComplete="name"
                    required
                  />
                </div>
              </>
            )}
            <div>
              <label htmlFor="auth-email" className="text-xs text-muted mb-1 block">Email</label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="text-xs text-muted mb-1 block">Password</label>
              <Input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
              />
            </div>
            {err && <p role="alert" className="text-sm text-danger">{err}</p>}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={busy || (mode === 'signup' && !inviteCode.trim())}
            >
              {busy
                ? 'Please wait…'
                : mode === 'signup'
                  ? 'Create account & join'
                  : 'Sign in'}
            </Button>
          </form>
          {mode === 'signin' && (
            <p className="text-xs text-muted text-center">
              First time? You need an invite code from a parent under Create account.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
