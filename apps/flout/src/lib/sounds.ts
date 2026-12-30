import { getPrefs } from './prefs';

export type SoundKind =
  | 'send'
  | 'receive'
  | 'reaction'
  | 'pin'
  | 'delete'
  | 'ring-in'
  | 'ring-out'
  | 'call-connect'
  | 'call-end';

export type SoundPack = 'telegram' | 'frosted' | 'minimal' | 'crystal';

let ctx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  ac: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  freqEnd?: number,
) {
  const now = ac.currentTime + startOffset;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.012, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Plays crisp Telegram-inspired synthesized UI & call sounds obeying user volume and sound toggles. */
export function playAppSound(kind: SoundKind, force = false) {
  if (typeof window === 'undefined') return;
  const prefs = getPrefs();
  if (!force) {
    if (!prefs.sounds) return;
    if (kind === 'send' && !prefs.soundSend) return;
    if (kind === 'receive' && !prefs.soundReceive) return;
    if (kind === 'reaction' && !prefs.soundReactions) return;
    if ((kind === 'ring-in' || kind === 'ring-out') && !prefs.soundCalls) return;
  }

  const ac = ensureCtx();
  if (!ac) return;

  const vol = Math.max(0.05, Math.min(1, prefs.soundVolume ?? 0.75)) * 0.22;
  const pack: SoundPack = prefs.soundPack ?? 'telegram';

  if (prefs.vibrate && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    if (kind === 'receive') navigator.vibrate?.(25);
    else if (kind === 'pin' || kind === 'reaction') navigator.vibrate?.(12);
    else if (kind === 'ring-in') navigator.vibrate?.([140, 80, 140]);
  }

  try {
    switch (kind) {
      case 'send':
        if (pack === 'telegram') {
          // Classic Telegram crisp ascending pop-swoosh
          tone(ac, 420, 0, 0.065, vol * 0.65, 'sine', 960);
          tone(ac, 780, 0.035, 0.09, vol * 0.45, 'triangle', 1240);
        } else if (pack === 'frosted') {
          tone(ac, 520, 0, 0.09, vol * 0.55, 'sine', 880);
          tone(ac, 1040, 0.04, 0.12, vol * 0.28, 'sine', 1320);
        } else if (pack === 'minimal') {
          tone(ac, 620, 0, 0.05, vol * 0.45, 'sine', 920);
        } else {
          tone(ac, 880, 0, 0.07, vol * 0.4, 'sine', 1480);
          tone(ac, 1320, 0.03, 0.1, vol * 0.25, 'sine', 1760);
        }
        break;

      case 'receive':
        if (pack === 'telegram') {
          // Distinct Telegram warm two-note marimba chime
          tone(ac, 587.33, 0, 0.11, vol * 0.85, 'sine'); // D5
          tone(ac, 1174.66, 0, 0.08, vol * 0.2, 'sine'); // D6 harmonic
          tone(ac, 880, 0.085, 0.22, vol * 0.9, 'sine'); // A5
          tone(ac, 1760, 0.085, 0.14, vol * 0.16, 'sine'); // A6 harmonic
        } else if (pack === 'frosted') {
          tone(ac, 659.25, 0, 0.14, vol * 0.7, 'sine');
          tone(ac, 987.77, 0.07, 0.24, vol * 0.65, 'sine');
          tone(ac, 1318.5, 0.13, 0.22, vol * 0.35, 'triangle');
        } else if (pack === 'minimal') {
          tone(ac, 740, 0, 0.09, vol * 0.6, 'sine');
          tone(ac, 988, 0.065, 0.12, vol * 0.5, 'sine');
        } else {
          tone(ac, 1046.5, 0, 0.14, vol * 0.6, 'sine');
          tone(ac, 1318.5, 0.06, 0.16, vol * 0.55, 'sine');
          tone(ac, 1567.98, 0.12, 0.24, vol * 0.5, 'sine');
        }
        break;

      case 'reaction':
        tone(ac, 700, 0, 0.06, vol * 0.45, 'sine', 1220);
        break;

      case 'pin':
        tone(ac, 520, 0, 0.055, vol * 0.4, 'triangle', 760);
        tone(ac, 760, 0.05, 0.08, vol * 0.35, 'sine');
        break;

      case 'delete':
        tone(ac, 460, 0, 0.09, vol * 0.45, 'sine', 190);
        break;

      case 'ring-in':
        tone(ac, 523.25, 0, 0.18, vol * 0.8, 'sine');
        tone(ac, 659.25, 0.16, 0.18, vol * 0.85, 'sine');
        tone(ac, 783.99, 0.32, 0.28, vol * 0.9, 'sine');
        tone(ac, 1046.5, 0.48, 0.42, vol * 0.65, 'sine');
        break;

      case 'ring-out':
        tone(ac, 440, 0, 0.35, vol * 0.4, 'sine');
        tone(ac, 480, 0, 0.35, vol * 0.35, 'sine');
        break;

      case 'call-connect':
        tone(ac, 523.25, 0, 0.09, vol * 0.65, 'sine');
        tone(ac, 659.25, 0.07, 0.11, vol * 0.7, 'sine');
        tone(ac, 783.99, 0.14, 0.22, vol * 0.75, 'sine');
        break;

      case 'call-end':
        tone(ac, 480, 0, 0.12, vol * 0.6, 'sine', 360);
        tone(ac, 360, 0.12, 0.18, vol * 0.55, 'sine', 240);
        break;
    }
  } catch {
    /* ignore blocked audio until user gesture */
  }
}
