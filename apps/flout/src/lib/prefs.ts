import { useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import type { SoundPack } from './sounds';
import { playAppSound } from './sounds';

export type Prefs = {
  sounds: boolean;
  soundPack: SoundPack;
  soundVolume: number;
  soundSend: boolean;
  soundReceive: boolean;
  soundReactions: boolean;
  soundCalls: boolean;
  vibrate: boolean;
  enterToSend: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  wallpaper: string;
  customWallpaper: string | null;
  notifications: boolean;
  bubbleStyle: 'gradient' | 'glass' | 'solid';
  bubbleRadius: 'rounded' | 'soft' | 'compact';
  compactList: boolean;
  glassBlur: 'full' | 'light' | 'off';
  reduceMotion: boolean;
  autoplayVideos: boolean;
  autoDownloadMedia: boolean;
  saveDrafts: boolean;
  folders: string[];
  timeFormat: '12h' | '24h';
  relativeDates: boolean;
  callsPrivacy: 'Everybody' | 'Contacts' | 'Nobody';
  callStartMuted: boolean;
  callNoiseSuppression: boolean;
  callHdVideo: boolean;
  passcodeEnabled: boolean;
  passcode: string;
  showOfflineBanner: boolean;
};

const DEFAULTS: Prefs = {
  sounds: true,
  soundPack: 'telegram',
  soundVolume: 0.8,
  soundSend: true,
  soundReceive: true,
  soundReactions: true,
  soundCalls: true,
  vibrate: true,
  enterToSend: true,
  fontSize: 'md',
  wallpaper: 'aurora',
  customWallpaper: null,
  notifications: false,
  bubbleStyle: 'gradient',
  bubbleRadius: 'rounded',
  compactList: false,
  glassBlur: 'full',
  reduceMotion: false,
  autoplayVideos: false,
  autoDownloadMedia: true,
  saveDrafts: true,
  folders: ['Unread', 'Personal', 'Groups', 'Pinned'],
  timeFormat: '12h',
  relativeDates: true,
  callsPrivacy: 'Everybody',
  callStartMuted: false,
  callNoiseSuppression: true,
  callHdVideo: true,
  passcodeEnabled: false,
  passcode: '',
  showOfflineBanner: true,
};

const KEY = 'flout-prefs';
let cache: Prefs | null = null;
const listeners = new Set<() => void>();

function applyDomPrefs(p: Prefs) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.blur = p.glassBlur;
}

function read(): Prefs {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    cache = DEFAULTS;
  }
  applyDomPrefs(cache!);
  return cache!;
}

export const DEFAULT_PREFS = DEFAULTS;

export function getPrefs(): Prefs {
  return typeof window === 'undefined' ? DEFAULTS : read();
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = { ...read(), ...patch };
  applyDomPrefs(cache);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* ignore storage errors */
  }
  listeners.forEach(l => l());
}

export function usePrefs() {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getPrefs,
    () => DEFAULTS,
  );
}

export const FONT_CLASS: Record<Prefs['fontSize'], string> = { sm: 'text-[13px]', md: 'text-[15px]', lg: 'text-[17px]' };

export const BUBBLE_RADIUS_CLASS: Record<Prefs['bubbleRadius'], string> = {
  rounded: 'rounded-3xl',
  soft: 'rounded-2xl',
  compact: 'rounded-xl',
};

export const WALLPAPERS: Record<string, string> = {
  aurora:
    'radial-gradient(40rem 25rem at 0% 0%, hsl(168 85% 50% / 0.14), transparent 60%), radial-gradient(40rem 25rem at 100% 100%, hsl(215 95% 55% / 0.16), transparent 60%)',
  midnight: 'linear-gradient(160deg, hsl(230 60% 12% / 0.58), hsl(260 60% 20% / 0.36))',
  ocean: 'linear-gradient(160deg, hsl(190 90% 45% / 0.18), hsl(215 90% 50% / 0.24))',
  none: 'none',
};

export const PREMIUM_WALLPAPERS: Record<string, string> = {
  sunset:
    'radial-gradient(circle at 20% 20%, hsl(30 95% 60% / 0.42), transparent 50%), radial-gradient(circle at 80% 70%, hsl(330 85% 60% / 0.36), transparent 55%), linear-gradient(160deg, hsl(15 90% 70% / 0.26), hsl(280 60% 40% / 0.26))',
  forest:
    'radial-gradient(circle at 10% 90%, hsl(140 60% 30% / 0.48), transparent 50%), radial-gradient(circle at 90% 10%, hsl(90 60% 55% / 0.32), transparent 50%), linear-gradient(180deg, hsl(150 40% 18% / 0.35), hsl(120 30% 30% / 0.3))',
  lavender:
    'radial-gradient(circle at 30% 30%, hsl(270 80% 80% / 0.42), transparent 55%), radial-gradient(circle at 70% 80%, hsl(200 90% 75% / 0.38), transparent 55%)',
  neon: 'radial-gradient(circle at 0% 0%, hsl(190 100% 50% / 0.35), transparent 45%), radial-gradient(circle at 100% 100%, hsl(310 100% 55% / 0.32), transparent 45%), linear-gradient(135deg, hsl(240 40% 8% / 0.7), hsl(260 50% 14% / 0.7))',
  peach: 'linear-gradient(135deg, hsl(20 100% 85% / 0.48), hsl(350 90% 85% / 0.42), hsl(45 100% 85% / 0.42))',
  cosmos:
    'radial-gradient(1px 1px at 20% 30%, white, transparent), radial-gradient(1px 1px at 70% 60%, white, transparent), radial-gradient(1.5px 1.5px at 40% 80%, white, transparent), radial-gradient(1px 1px at 85% 20%, white, transparent), radial-gradient(circle at 50% 50%, hsl(250 60% 30% / 0.55), hsl(230 70% 8% / 0.85))',
  dots: 'radial-gradient(hsl(150 40% 40% / 0.25) 1.5px, transparent 1.5px) 0 0 / 22px 22px, linear-gradient(160deg, hsl(150 40% 85% / 0.3), hsl(170 40% 75% / 0.3))',
  waves:
    'repeating-radial-gradient(circle at 0 100%, hsl(190 80% 60% / 0.16) 0 12px, transparent 12px 28px), linear-gradient(180deg, hsl(200 80% 70% / 0.25), hsl(220 70% 50% / 0.25))',
  rose: 'conic-gradient(from 200deg at 60% 40%, hsl(340 80% 75% / 0.35), hsl(20 90% 80% / 0.32), hsl(300 60% 75% / 0.32), hsl(340 80% 75% / 0.35))',
  grid: 'linear-gradient(hsl(150 30% 50% / 0.15) 1px, transparent 1px) 0 0 / 26px 26px, linear-gradient(90deg, hsl(150 30% 50% / 0.15) 1px, transparent 1px) 0 0 / 26px 26px',
};

export function wallpaperStyle(p: Prefs): CSSProperties {
  if (p.wallpaper === 'custom' && p.customWallpaper) {
    return { backgroundImage: `url(${p.customWallpaper})`, backgroundSize: 'cover', backgroundPosition: 'center' };
  }
  return { background: PREMIUM_WALLPAPERS[p.wallpaper] ?? WALLPAPERS[p.wallpaper] ?? WALLPAPERS.aurora };
}

export function playSound(kind: 'send' | 'receive') {
  playAppSound(kind);
}

export function notify(title: string, body: string) {
  if (typeof window === 'undefined' || !getPrefs().notifications || !('Notification' in window)) return;
  if (Notification.permission === 'granted' && document.visibilityState !== 'visible') {
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  }
}

const DRAFT_KEY = 'flout-drafts';

export function getDraft(conversationId: string): string {
  if (typeof window === 'undefined' || !getPrefs().saveDrafts) return '';
  try {
    const map = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>;
    return map[conversationId] ?? '';
  } catch {
    return '';
  }
}

export function setDraft(conversationId: string, text: string) {
  if (typeof window === 'undefined') return;
  try {
    const map = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>;
    if (text.trim()) map[conversationId] = text;
    else delete map[conversationId];
    localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}
