import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Lock, Phone, PhoneOff, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { heartbeat, registerSession, updateCall } from '../lib/flout.functions';
import { PillNav } from '../components/PillNav';
import { SideNav } from '../components/SideNav';
import { CallOverlay } from '../components/CallScreen';
import { OfflineBanner } from '../components/PWAInstall';
import { Avatar } from '../components/Brand';
import { usePrefs } from '../lib/prefs';
import { getCallChannel, handledCalls, openCall, useActiveCall, type CallSignalMessage } from '../lib/calls';
import { meQuery } from '../lib/queries';
import { playAppSound } from '../lib/sounds';

export const Route = createFileRoute('/_app')({
  ssr: 'data-only',
  beforeLoad: ({ context }) => {
    if (!context.user) throw redirect({ to: '/signin' });
    return { user: context.user };
  },
  component: AppLayout,
});

function deviceName() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  return `${browser} on ${os}`;
}

function usePresence() {
  const qc = useQueryClient();
  useEffect(() => {
    let deviceId = localStorage.getItem('flout-device');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      localStorage.setItem('flout-device', deviceId);
    }
    if (!sessionStorage.getItem('flout-session')) {
      sessionStorage.setItem('flout-session', '1');
      registerSession({ data: { deviceId, device: deviceName() } })
        .then(r => {
          if (r.event === 'new-device') {
            toast('New device registered', { description: 'We sent a security alert to your email.' });
          }
          if (r.event !== 'none') qc.invalidateQueries({ queryKey: ['securityEvents'] });
        })
        .catch(() => {});
    }
    const ping = (online: boolean) => heartbeat({ data: { online } }).catch(() => {});
    ping(true);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') ping(true);
    }, 20_000);
    let away: ReturnType<typeof setTimeout> | undefined;
    const onVis = () => {
      clearTimeout(away);
      if (document.visibilityState === 'visible') ping(true);
      else away = setTimeout(() => ping(false), 30_000);
    };
    const onFocus = () => ping(true);
    const onLeave = () => ping(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    window.addEventListener('pagehide', onLeave);
    return () => {
      clearInterval(timer);
      clearTimeout(away);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [qc]);
}

type RingEvent = Extract<CallSignalMessage, { type: 'ring' }>;

function GlobalIncomingCall() {
  const { data: me } = useQuery(meQuery);
  const activeCall = useActiveCall();
  const [incoming, setIncoming] = useState<RingEvent | null>(null);

  useEffect(() => {
    const ch = getCallChannel();
    if (!ch) return;
    const onMessage = (e: MessageEvent<CallSignalMessage>) => {
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ring') {
        if (me && msg.fromId === me.userId) return;
        if (handledCalls.has(msg.callId) || activeCall) return;
        setIncoming(msg);
      } else if (msg.type === 'end') {
        setIncoming(curr => (curr && curr.callId === msg.callId ? null : curr));
      }
    };
    ch.addEventListener('message', onMessage);
    return () => ch.removeEventListener('message', onMessage);
  }, [me, activeCall]);

  useEffect(() => {
    if (!incoming) return;
    playAppSound('ring-in');
    const t = setInterval(() => playAppSound('ring-in'), 2200);
    const timeout = setTimeout(() => setIncoming(null), 40_000);
    return () => {
      clearInterval(t);
      clearTimeout(timeout);
    };
  }, [incoming]);

  const accept = (mode: 'audio' | 'video') => {
    if (!incoming) return;
    handledCalls.add(incoming.callId);
    openCall({
      role: 'callee',
      mode,
      conversationId: incoming.conversationId,
      messageId: incoming.callId,
      title: incoming.fromName,
      avatarUrl: null,
      seed: incoming.fromId,
    });
    setIncoming(null);
  };

  const decline = () => {
    if (!incoming) return;
    handledCalls.add(incoming.callId);
    playAppSound('call-end');
    updateCall({ data: { id: incoming.callId, status: 'declined' } }).catch(() => {});
    setIncoming(null);
  };

  return (
    <AnimatePresence>
      {incoming && !activeCall && (
        <motion.div
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          className="glass glass-strong fixed inset-x-3 top-4 z-[65] mx-auto flex max-w-md items-center gap-3 rounded-3xl p-3 shadow-2xl"
        >
          <Avatar name={incoming.fromName} seed={incoming.fromId} size={46} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif font-semibold">{incoming.fromName}</p>
            <p className="text-xs text-muted-foreground">
              Incoming {incoming.mode === 'video' ? 'video' : 'voice'} call…
            </p>
          </div>
          <button
            type="button"
            onClick={decline}
            aria-label="Decline call"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-500 text-white shadow-lg active:scale-90"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
          <motion.button
            type="button"
            animate={{ rotate: [0, -10, 10, 0] }}
            transition={{ repeat: Infinity, duration: 0.9 }}
            onClick={() => accept(incoming.mode)}
            aria-label="Accept call"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500 text-white shadow-lg active:scale-90"
          >
            {incoming.mode === 'video' ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PasscodeGate({ passcode, onUnlock }: { passcode: string; onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const press = (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    setError(false);
    if (next.length === 4) {
      if (next === passcode) {
        onUnlock();
      } else {
        setError(true);
        playAppSound('delete');
        setTimeout(() => setPin(''), 350);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/95 p-6 backdrop-blur-2xl">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="glass glass-strong w-full max-w-xs rounded-[2.25rem] p-7 text-center shadow-2xl"
      >
        <span className="btn-glow mx-auto grid h-14 w-14 place-items-center rounded-2xl">
          <Lock className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-serif text-2xl font-bold">Enter passcode</h2>
        <p className="mt-1 text-xs text-muted-foreground">Flout is locked on this device</p>

        <motion.div
          animate={error ? { x: [-8, 8, -6, 6, 0] } : { x: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-6 flex justify-center gap-3"
        >
          {[0, 1, 2, 3].map(i => (
            <span
              key={i}
              className={cnDot(i < pin.length, error)}
            />
          ))}
        </motion.div>

        <div className="mt-7 grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
            <button
              key={d}
              type="button"
              onClick={() => press(d)}
              className="glass grid h-14 place-items-center rounded-2xl font-serif text-xl font-bold transition hover:bg-primary/15 active:scale-90"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => press('0')}
            className="glass grid h-14 place-items-center rounded-2xl font-serif text-xl font-bold transition hover:bg-primary/15 active:scale-90"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin(p => p.slice(0, -1))}
            className="glass grid h-14 place-items-center rounded-2xl text-sm font-semibold text-muted-foreground transition hover:bg-primary/15 active:scale-90"
          >
            Del
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function cnDot(filled: boolean, error: boolean) {
  if (error) return 'h-3.5 w-3.5 rounded-full bg-rose-500 transition';
  if (filled) return 'h-3.5 w-3.5 rounded-full bg-primary scale-110 transition';
  return 'h-3.5 w-3.5 rounded-full border border-muted-foreground/40 transition';
}

function AppLayout() {
  usePresence();
  const prefs = usePrefs();
  const [unlocked, setUnlocked] = useState(
    () => typeof window !== 'undefined' && sessionStorage.getItem('flout-unlocked') === '1',
  );
  const locked = prefs.passcodeEnabled && prefs.passcode.length === 4 && !unlocked;

  return (
    <MotionConfig reducedMotion={prefs.reduceMotion ? 'always' : 'user'}>
      <OfflineBanner />
      <div className="lg:flex">
        <SideNav />
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
      <PillNav />
      <CallOverlay />
      <GlobalIncomingCall />
      {locked && (
        <PasscodeGate
          passcode={prefs.passcode}
          onUnlock={() => {
            sessionStorage.setItem('flout-unlocked', '1');
            setUnlocked(true);
          }}
        />
      )}
    </MotionConfig>
  );
}
