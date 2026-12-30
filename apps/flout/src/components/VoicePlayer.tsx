import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@project/components/lib/utils';
import { formatDuration } from '../lib/queries';

const WAVE_BARS = [28, 52, 74, 42, 88, 60, 96, 46, 70, 34, 82, 58, 92, 50, 64, 38, 76, 44, 62, 30, 68, 48, 84, 36];
const SPEEDS = [1, 1.5, 2] as const;

let activeAudioEl: HTMLAudioElement | null = null;

/**
 * Telegram-style inline voice note player.
 * Intentionally omits any download button or option.
 * Stops pointerdown propagation so Radix DropdownMenuTrigger never swallows taps.
 */
export function VoicePlayer({
  url,
  durationSec,
  mine = false,
  className,
}: {
  url: string;
  durationSec?: number | null;
  mine?: boolean;
  className?: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [total, setTotal] = useState(durationSec && durationSec > 0 ? durationSec : 0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setTotal(durationSec && durationSec > 0 ? durationSec : 0);
  }, [durationSec]);

  useEffect(() => {
    setFailed(false);
    setPlaying(false);
    setProgress(0);
    setElapsed(0);
    const el = audioRef.current;
    if (el) {
      el.load();
    }
    return () => {
      if (el && activeAudioEl === el) {
        activeAudioEl = null;
      }
    };
  }, [url]);

  const effectiveDuration = (el: HTMLAudioElement | null) => {
    if (el && Number.isFinite(el.duration) && el.duration > 0) return el.duration;
    return total > 0 ? total : 0;
  };

  const stopBubbleTrigger = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;

    if (!el.paused) {
      el.pause();
      return;
    }

    if (activeAudioEl && activeAudioEl !== el) {
      activeAudioEl.pause();
    }
    activeAudioEl = el;
    el.playbackRate = SPEEDS[speedIdx];

    try {
      setFailed(false);
      await el.play();
    } catch {
      try {
        el.load();
        await el.play();
      } catch {
        setFailed(true);
        toast.error('Could not play this voice note');
      }
    }
  };

  const scrub = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setProgress(ratio);
    const dur = effectiveDuration(el);
    if (dur > 0) {
      try {
        el.currentTime = ratio * dur;
        setElapsed(ratio * dur);
      } catch {
        /* ignore unseekable stream */
      }
    }
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  return (
    <div
      onPointerDown={stopBubbleTrigger}
      onClick={stopBubbleTrigger}
      onContextMenu={e => e.preventDefault()}
      className={cn('flex min-w-[220px] max-w-[280px] select-none items-center gap-3 py-0.5', className)}
    >
      <audio
        ref={audioRef}
        src={url}
        preload="auto"
        playsInline
        controlsList="nodownload noplaybackrate"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setElapsed(0);
          if (activeAudioEl === audioRef.current) activeAudioEl = null;
        }}
        onError={() => {
          setPlaying(false);
          setFailed(true);
        }}
        onLoadedMetadata={e => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setTotal(dur);
        }}
        onDurationChange={e => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) setTotal(dur);
        }}
        onTimeUpdate={e => {
          const el = e.currentTarget;
          setElapsed(el.currentTime);
          const dur = effectiveDuration(el);
          setProgress(dur > 0 ? Math.min(1, el.currentTime / dur) : 0);
        }}
      />
      <button
        type="button"
        onPointerDown={stopBubbleTrigger}
        onClick={toggle}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={cn(
          'grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90',
          mine ? 'bg-white/25 text-current hover:bg-white/35' : 'btn-glow',
        )}
      >
        {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div
          role="slider"
          aria-label="Seek voice note"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(elapsed)}
          onPointerDown={stopBubbleTrigger}
          onClick={scrub}
          className="flex h-7 cursor-pointer items-center gap-[2.5px]"
        >
          {WAVE_BARS.map((h, i) => {
            const active = i / WAVE_BARS.length <= progress;
            return (
              <span
                key={i}
                className={cn(
                  'w-[3px] flex-1 rounded-full transition-colors',
                  active
                    ? mine
                      ? 'bg-current'
                      : 'bg-primary'
                    : mine
                      ? 'bg-current/35'
                      : 'bg-primary/25',
                )}
                style={{ height: `${Math.max(22, h)}%` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums opacity-85">
          <span>
            {failed ? 'Unavailable' : playing || elapsed > 0 ? formatDuration(elapsed) : formatDuration(total)}
          </span>
          <div className="flex items-center gap-1.5">
            <span>Voice</span>
            <button
              type="button"
              onPointerDown={stopBubbleTrigger}
              onClick={cycleSpeed}
              aria-label="Change playback speed"
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none transition',
                mine ? 'bg-white/20 hover:bg-white/30' : 'bg-primary/15 hover:bg-primary/25',
              )}
            >
              {SPEEDS[speedIdx]}x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
