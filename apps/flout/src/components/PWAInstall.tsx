import { Download, Share, WifiOff, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@project/components/lib/utils';
import { flushOfflineOutbox, getOutboxIds, useOnlineStatus } from '../lib/offline';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export function PWAInstallButton({ className, variant = 'pill' }: { className?: string; variant?: 'pill' | 'row' }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const canDirectInstall = isInstallable;
  const label = canDirectInstall ? 'Install Flout App' : isIOS ? 'Install on iOS' : 'Install as App';

  const handleClick = async () => {
    if (canDirectInstall) {
      const ok = await install();
      if (ok) toast.success('Flout installed');
    } else {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          variant === 'pill'
            ? 'btn-glow inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]'
            : 'glass flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-medium transition hover:bg-primary/10 min-h-[48px]',
          className,
        )}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </button>

      <AnimatePresence>
        {showIOSGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              onClick={e => e.stopPropagation()}
              className="glass glass-strong w-full max-w-sm rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <img src="/icon.svg" alt="Flout" className="h-11 w-11 rounded-2xl" />
                <div>
                  <h3 className="font-serif text-lg font-bold">Install Flout</h3>
                  <p className="text-xs text-muted-foreground">Use offline with zero delay</p>
                </div>
              </div>
              {isIOS ? (
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  1. Tap the <Share className="mx-0.5 inline h-4 w-4 text-foreground" /> <strong className="text-foreground">Share</strong> button in Safari.
                  <br />
                  2. Scroll down and tap <strong className="text-foreground">Add to Home Screen</strong>.
                </p>
              ) : (
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  Open your browser menu and choose <strong className="text-foreground">Install app</strong> or{' '}
                  <strong className="text-foreground">Add to Home Screen</strong> to launch Flout standalone with full offline messaging.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-glow mt-5 w-full rounded-2xl py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Got it
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const qc = useQueryClient();
  const [queued, setQueued] = useState(() => getOutboxIds().length);

  useEffect(() => {
    const syncCount = () => setQueued(getOutboxIds().length);
    window.addEventListener('flout-outbox-change', syncCount);
    return () => window.removeEventListener('flout-outbox-change', syncCount);
  }, []);

  // Automatically flush queued offline messages as soon as connectivity returns.
  useEffect(() => {
    if (isOnline && getOutboxIds().length > 0) {
      const count = flushOfflineOutbox();
      if (count > 0) {
        toast.success(`Synced ${count} offline message${count === 1 ? '' : 's'}`);
        void qc.invalidateQueries({ queryKey: ['messages'] });
        void qc.invalidateQueries({ queryKey: ['conversations'] });
      }
    }
  }, [isOnline, qc]);

  const show = !isOnline || queued > 0;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: -44, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -44, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="fixed left-1/2 top-3 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-full bg-amber-600/95 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md whitespace-nowrap"
        >
          {!isOnline ? <WifiOff className="h-3.5 w-3.5 shrink-0" /> : <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />}
          {!isOnline
            ? queued > 0
              ? `Offline · ${queued} queued locally`
              : 'Offline mode · messages send instantly'
            : `Syncing ${queued} message${queued === 1 ? '' : 's'}…`}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
