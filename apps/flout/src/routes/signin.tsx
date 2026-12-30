import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { loginWithGoogle } from 'zitejs/auth';
import { Logo, LOGO_URL, ThemeToggle } from '../components/Brand';
import { ensureMemberForGoogleUser } from '../lib/zite-compat/store';

export const Route = createFileRoute('/signin')({
  head: () => ({ meta: [{ title: 'Sign in — Flout' }] }),
  beforeLoad: ({ context }) => {
    if (context.user) throw redirect({ to: '/home' });
  },
  component: SignIn,
});

function SignIn() {
  const [going, setGoing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleGoogleSignIn = async () => {
    setGoing(true);
    setErrorMsg(null);
    try {
      const user = await loginWithGoogle();
      ensureMemberForGoogleUser(user.id, user.name, user.email, user.image ?? null);
      toast.success(`Welcome, ${user.firstName || user.name}!`);
      await navigate({ to: '/home' });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Your browser blocked the sign-in popup. Please allow popups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('This domain is not yet authorized in Firebase Authentication settings.');
      } else if (code === 'auth/internal-error' || (err instanceof Error && err.message.includes('DB_TIMEOUT'))) {
        setErrorMsg('Browser storage timed out while signing in. Please refresh the page or try again in a fresh tab.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not sign in with Google. Please try again.');
      }
      setGoing(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-5 py-10">
      <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
        <Link to="/" className="glass inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-sm">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <ThemeToggle />
      </div>
      <Orbs />
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6 }}
        className="glass glass-strong relative w-full max-w-md rounded-[2rem] p-8 sm:p-10"
      >
        <motion.img
          src={LOGO_URL}
          alt="Flout"
          referrerPolicy="no-referrer"
          animate={{ y: [0, -8, 0], rotate: [0, 3, 0] }}
          transition={{ repeat: Infinity, duration: 5 }}
          className="mx-auto h-24 w-24 drop-shadow-[0_10px_30px_rgba(20,50,40,0.35)]"
        />
        <h1 className="mt-6 text-center font-serif text-3xl font-bold">
          Welcome to <span className="text-gradient">Flout</span>
        </h1>
        <p className="mt-2 text-center text-muted-foreground">
          Sign in securely with your Google account to sync your chats and profile.
        </p>
        <div className="mt-8 space-y-3">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={going}
            className="btn-glow flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl py-3.5 text-sm font-semibold transition hover:scale-[1.02] active:scale-[0.99] disabled:opacity-70"
          >
            {going ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleMark />}
            {going ? 'Opening Google sign-in…' : 'Continue with Google'}
          </button>
          {errorMsg && (
            <p className="rounded-2xl bg-destructive/15 px-4 py-2.5 text-center text-xs font-medium text-destructive">
              {errorMsg}
            </p>
          )}
        </div>
        <div className="mt-8 flex items-start gap-3 rounded-2xl bg-primary/10 p-4 text-sm">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-muted-foreground">
            Protected by Google Authentication via Firebase. Your email is kept private and only visible to you.
          </p>
        </div>
      </motion.div>
      <div className="mt-8">
        <Logo size={22} className="opacity-70" />
      </div>
    </div>
  );
}

function Orbs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
        transition={{ repeat: Infinity, duration: 14 }}
        className="absolute left-[10%] top-[15%] h-64 w-64 rounded-full bg-emerald-100/40 blur-3xl"
      />
      <motion.div
        animate={{ x: [0, -40, 0], y: [0, -20, 0] }}
        transition={{ repeat: Infinity, duration: 16 }}
        className="absolute bottom-[10%] right-[10%] h-72 w-72 rounded-full bg-teal-900/30 blur-3xl"
      />
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 rounded-full bg-white p-0.5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
