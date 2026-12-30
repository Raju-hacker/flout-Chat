import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  FileText,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@project/components/lib/utils';
import { downloadMediaFile, useResolvedMediaUrl } from '../lib/offline';
import { formatBytes, formatDuration } from '../lib/queries';
import { ProgressRing } from './ProgressRing';

export type MediaViewerItem = {
  id: string;
  url: string;
  name: string;
  type: string;
  size: number | null;
  kind: string;
  senderName?: string;
  sentAt?: string;
};

const SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const;

function Thumb({ item, active, onClick }: { item: MediaViewerItem; active: boolean; onClick: () => void }) {
  const url = useResolvedMediaUrl(item.url, item.type);
  const isImg = item.type.startsWith('image/') || item.kind === 'GIF';
  const isVid = item.type.startsWith('video/');
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 transition',
        active ? 'scale-105 border-primary shadow-lg' : 'border-transparent opacity-60 hover:opacity-100',
      )}
    >
      {url && isImg ? (
        <img src={url} alt={item.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
      ) : url && isVid ? (
        <>
          <video src={url} muted className="h-full w-full object-cover" />
          <span className="absolute inset-0 grid place-items-center bg-black/30">
            <Play className="h-3.5 w-3.5 fill-white text-white" />
          </span>
        </>
      ) : (
        <span className="grid h-full w-full place-items-center bg-white/10 text-white">
          <FileIcon className="h-4 w-4" />
        </span>
      )}
    </button>
  );
}

function CustomVideoPlayer({
  url,
  name,
  onDownload,
  downloadPct,
}: {
  url: string;
  name: string;
  onDownload: () => void;
  downloadPct: number | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [isFs, setIsFs] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reveal = () => {
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (playing) {
      hideTimer.current = setTimeout(() => setShowControls(false), 2600);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => toast.error('Could not play video'));
    else v.pause();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = !muted;
    v.muted = next;
    setMuted(next);
  };

  const handleVolume = (val: number) => {
    const v = videoRef.current;
    setVolume(val);
    if (!v) return;
    v.volume = val;
    const isM = val === 0;
    v.muted = isM;
    setMuted(isM);
  };

  const handleSeek = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = val;
    setCurrent(val);
  };

  const cycleSpeed = () => {
    const next = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(next);
    if (videoRef.current) videoRef.current.playbackRate = SPEEDS[next];
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await wrapRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore fullscreen refusal */
    }
  };

  const togglePip = async () => {
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<void> }) | null;
    if (!v?.requestPictureInPicture) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      ref={wrapRef}
      onMouseMove={reveal}
      onTouchStart={reveal}
      className="relative flex max-h-[78dvh] w-full max-w-5xl items-center justify-center overflow-hidden rounded-3xl bg-black shadow-2xl"
    >
      <video
        ref={videoRef}
        src={url}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => {
          setPlaying(true);
          reveal();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onEnded={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onLoadedMetadata={e => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={e => setCurrent(e.currentTarget.currentTime)}
        className="max-h-[78dvh] w-full cursor-pointer object-contain"
      />

      {!playing && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`Play ${name}`}
          className="absolute grid h-16 w-16 place-items-center rounded-full bg-white/20 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:bg-white/30 active:scale-95"
        >
          <Play className="ml-1 h-7 w-7 fill-white" />
        </button>
      )}

      <div
        className={cn(
          'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3 pt-10 transition-opacity duration-200',
          showControls ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(current, duration || 1)}
          onChange={e => handleSeek(parseFloat(e.target.value))}
          aria-label="Seek video"
          className="mb-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/30 accent-teal-400"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"
            >
              {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="ml-0.5 h-4 w-4 fill-white" />}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"
            >
              {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={e => handleVolume(parseFloat(e.target.value))}
              aria-label="Volume"
              className="hidden h-1 w-20 cursor-pointer accent-teal-400 sm:block"
            />
            <span className="text-xs font-medium tabular-nums text-white/90">
              {formatDuration(current)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={cycleSpeed}
              aria-label="Playback speed"
              className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
            >
              {SPEEDS[speedIdx]}x
            </button>
            <button
              type="button"
              onClick={onDownload}
              disabled={downloadPct !== null}
              aria-label="Download video"
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"
            >
              {downloadPct !== null ? (
                <ProgressRing percent={downloadPct} size={28} strokeWidth={2.5} />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={togglePip}
              aria-label="Picture in Picture"
              className="hidden h-9 w-9 place-items-center rounded-full hover:bg-white/15 sm:grid"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFs ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"
            >
              {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MediaViewer({
  items,
  activeId,
  onSelectId,
  onClose,
}: {
  items: MediaViewerItem[];
  activeId: string | null;
  onSelectId: (id: string) => void;
  onClose: () => void;
}) {
  const activeIdx = activeId ? items.findIndex(x => x.id === activeId) : -1;
  const item = activeIdx >= 0 ? items[activeIdx] : null;
  const url = useResolvedMediaUrl(item?.url ?? null, item?.type);
  const [zoom, setZoom] = useState(1);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);

  useEffect(() => {
    setZoom(1);
    setDownloadPct(null);
  }, [activeId]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && activeIdx > 0) onSelectId(items[activeIdx - 1].id);
      else if (e.key === 'ArrowRight' && activeIdx < items.length - 1) onSelectId(items[activeIdx + 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, activeIdx, items, onSelectId, onClose]);

  const handleDownload = async () => {
    if (!item || downloadPct !== null) return;
    setDownloadPct(0);
    try {
      const ok = await downloadMediaFile(item.url, item.name, item.type, pct => setDownloadPct(pct));
      if (ok) toast.success(`Downloaded ${item.name}`);
      else toast.error('Could not download file');
    } finally {
      setTimeout(() => setDownloadPct(null), 450);
    }
  };

  const isImage = !!item && (item.type.startsWith('image/') || item.kind === 'GIF');
  const isVideo = !!item && item.type.startsWith('video/');
  const isPdf = !!item && item.type === 'application/pdf';
  const isAudio = !!item && item.type.startsWith('audio/') && item.kind !== 'Voice';

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex flex-col bg-black/92 backdrop-blur-xl"
        >
          {/* Top toolbar */}
          <div
            onClick={e => e.stopPropagation()}
            className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 pt-safe text-white"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{item.name}</p>
              <p className="truncate text-xs text-white/65">
                {item.senderName ? `${item.senderName} · ` : ''}
                {item.size ? `${formatBytes(item.size)} · ` : ''}
                {items.length > 1 ? `${activeIdx + 1} of ${items.length}` : item.type || 'Media'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {isImage && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoom(z => Math.max(1, +(z - 0.5).toFixed(1)))}
                    aria-label="Zoom out"
                    className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(z => Math.min(3, +(z + 0.5).toFixed(1)))}
                    aria-label="Zoom in"
                    className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  {zoom > 1 && (
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      aria-label="Reset zoom"
                      className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  )}
                </>
              )}
              {item.kind !== 'Voice' && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloadPct !== null}
                  aria-label="Download"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-teal-500/90 px-3.5 text-xs font-semibold tabular-nums text-white transition hover:bg-teal-400 active:scale-95 disabled:opacity-90"
                >
                  {downloadPct !== null ? (
                    <>
                      <ProgressRing percent={downloadPct} size={22} strokeWidth={2.5} showLabel={false} />
                      <span>{Math.round(downloadPct)}%</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span className="hidden sm:inline">Download</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Center stage */}
          <div
            onClick={e => e.stopPropagation()}
            className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-2 sm:px-14"
          >
            {activeIdx > 0 && (
              <button
                type="button"
                onClick={() => onSelectId(items[activeIdx - 1].id)}
                aria-label="Previous media"
                className="absolute left-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-90"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            {!url ? (
              <p className="text-sm text-white/70">Loading preview…</p>
            ) : isImage ? (
              <div className="flex max-h-full max-w-full items-center justify-center overflow-auto">
                <motion.img
                  key={item.id}
                  src={url}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  initial={{ scale: 0.94, opacity: 0 }}
                  animate={{ scale: zoom, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  onDoubleClick={() => setZoom(z => (z > 1 ? 1 : 2))}
                  className="max-h-[76dvh] max-w-full cursor-zoom-in rounded-2xl object-contain shadow-2xl"
                  style={{ transformOrigin: 'center center' }}
                />
              </div>
            ) : isVideo ? (
              <CustomVideoPlayer url={url} name={item.name} onDownload={handleDownload} downloadPct={downloadPct} />
            ) : isPdf ? (
              <iframe
                src={url}
                title={item.name}
                className="h-[76dvh] w-full max-w-4xl rounded-2xl bg-white shadow-2xl"
              />
            ) : isAudio ? (
              <div className="glass glass-strong w-full max-w-md rounded-3xl p-6 text-center text-white">
                <p className="font-serif text-lg font-semibold">{item.name}</p>
                <p className="mt-1 text-xs text-white/65">{formatBytes(item.size)}</p>
                <audio src={url} controls autoPlay className="mt-5 w-full" />
              </div>
            ) : (
              <div className="glass glass-strong w-full max-w-sm rounded-3xl p-8 text-center text-white">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/15">
                  <FileText className="h-8 w-8" />
                </span>
                <p className="mt-4 break-words font-serif text-lg font-semibold">{item.name}</p>
                <p className="mt-1 text-xs text-white/65">
                  {item.type || 'File'} {item.size ? `· ${formatBytes(item.size)}` : ''}
                </p>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloadPct !== null}
                  className="btn-glow mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-sm font-semibold tabular-nums"
                >
                  {downloadPct !== null ? (
                    <>
                      <ProgressRing percent={downloadPct} size={22} strokeWidth={2.5} showLabel={false} />
                      <span>Downloading {Math.round(downloadPct)}%</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" /> Download file
                    </>
                  )}
                </button>
              </div>
            )}

            {activeIdx < items.length - 1 && (
              <button
                type="button"
                onClick={() => onSelectId(items[activeIdx + 1].id)}
                aria-label="Next media"
                className="absolute right-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25 active:scale-90"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Bottom thumbnail strip */}
          {items.length > 1 && (
            <div
              onClick={e => e.stopPropagation()}
              className="no-scrollbar flex shrink-0 justify-center gap-2 overflow-x-auto px-4 pb-4 pb-safe pt-2"
            >
              {items.map(x => (
                <Thumb
                  key={x.id}
                  item={x}
                  active={x.id === item.id}
                  onClick={() => onSelectId(x.id)}
                />
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
