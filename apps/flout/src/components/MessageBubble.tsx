import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import {
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  CloudOff,
  Copy,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode,
  FileText,
  FileVideo,
  Forward,
  Maximize2,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Pin,
  PinOff,
  Play,
  Reply,
  Square,
  Trash2,
  Video,
} from 'lucide-react';
import { format } from 'date-fns';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@project/components/ui/dropdown-menu';
import { Sticker } from './Sticker';
import { VoicePlayer } from './VoicePlayer';
import { ProgressRing } from './ProgressRing';
import { cn } from '@project/components/lib/utils';
import { deleteMessage, pinMessage, reactToMessage } from '../lib/flout.functions';
import { downloadMediaFile, useResolvedMediaUrl } from '../lib/offline';
import { formatBytes, formatDuration, linkPreviewQuery, type ChatMessage, type MessagesData } from '../lib/queries';
import { BUBBLE_RADIUS_CLASS, FONT_CLASS, usePrefs } from '../lib/prefs';
import { playAppSound } from '../lib/sounds';
import { openCall } from '../lib/calls';

const QUICK = ['❤️', '👍', '😂', '🔥', '😮', '😢', '🙏'];
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;

export function isVoiceMessage(m: Pick<ChatMessage, 'kind' | 'fileType' | 'fileName'>) {
  return m.kind === 'Voice' || ((m.fileType ?? '').startsWith('audio/') && (m.fileName ?? '').startsWith('voice-'));
}

function stopBubbleTrigger(e: React.SyntheticEvent) {
  e.stopPropagation();
}

function brandedUrl(url: string) {
  const m = url.match(/^https:\/\/(eu-)?uploads\.zite\.com\/(.+)$/);
  if (!m || typeof window === 'undefined' || window.location.hostname === 'localhost') return url;
  return `${window.location.origin}/api/file/${m[1] ? 'eu' : 'us'}/${m[2]}`;
}

function iconFor(type: string, name: string) {
  if (type.startsWith('video/')) return FileVideo;
  if (type.startsWith('audio/')) return FileAudio;
  if (/zip|rar|7z|tar|gzip/.test(type) || /\.(zip|rar|7z|tar|gz)$/i.test(name)) return FileArchive;
  if (/json|javascript|typescript|xml|html|css/.test(type) || /\.(js|ts|py|java|c|cpp|go|rs|rb|php|sh)$/i.test(name)) return FileCode;
  if (type.startsWith('text/') || /pdf|word|document|sheet|presentation/.test(type)) return FileText;
  return FileIcon;
}

function youtubeId(url: string) {
  return url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/)?.[1] ?? null;
}

function HighlightedText({ text, query }: { text: string; query?: string }) {
  const q = query?.trim();
  if (!q) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  return (
    <>
      {text.split(re).map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} className="rounded bg-amber-300/80 px-0.5 text-[#17283a]">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function Linkified({ text, query }: { text: string; query?: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2 opacity-95 hover:opacity-100">
            {part}
          </a>
        ) : (
          <span key={i}>
            <HighlightedText text={part} query={query} />
          </span>
        ),
      )}
    </>
  );
}

function LinkPreview({ url, mine }: { url: string; mine: boolean }) {
  const yt = youtubeId(url);
  const { data } = useQuery({ ...linkPreviewQuery(url), enabled: !yt });
  if (yt) {
    return <iframe src={`https://www.youtube.com/embed/${yt}`} title="YouTube" allowFullScreen className="aspect-video w-full rounded-2xl" loading="lazy" />;
  }
  if (/\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(url)) {
    return <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-72 w-full rounded-2xl object-cover" />;
  }
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
    return <video src={url} controls className="max-h-72 w-full rounded-2xl" />;
  }
  if (!data?.title) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={cn('block overflow-hidden rounded-2xl p-0.5', mine ? 'bg-black/15' : 'bg-primary/10')}
    >
      {data.image && <img src={data.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-44 w-full rounded-xl object-cover" />}
      <div className="p-2.5">
        <p className="text-xs font-semibold opacity-80">{data.site}</p>
        <p className="line-clamp-2 text-sm font-semibold">{data.title}</p>
        {data.description && <p className="line-clamp-2 text-xs opacity-75">{data.description}</p>}
      </div>
    </a>
  );
}

function Attachment({
  m,
  mine,
  onOpenMedia,
}: {
  m: ChatMessage;
  mine: boolean;
  onOpenMedia?: (messageId: string) => void;
}) {
  const rawUrl = m.localUrl ?? m.fileUrl;
  const type = m.fileType ?? '';
  const name = m.fileName ?? 'file';
  const resolved = useResolvedMediaUrl(rawUrl, type || undefined);
  const url = resolved ? (resolved.startsWith('blob:') || resolved.startsWith('data:') ? resolved : brandedUrl(resolved)) : null;
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const isDownloading = downloadPct !== null;
  const isUploading = !!m.pending && typeof m.uploadProgress === 'number';
  const uploadPct = m.uploadProgress ?? 0;

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rawUrl || isDownloading) return;
    setDownloadPct(0);
    try {
      const ok = await downloadMediaFile(rawUrl, name, type || undefined, pct => setDownloadPct(pct));
      if (ok) toast.success(`Downloaded ${name}`);
      else toast.error('Could not download file');
    } finally {
      setTimeout(() => setDownloadPct(null), 450);
    }
  };

  if (isVoiceMessage(m)) {
    if (!url) {
      return (
        <div
          onPointerDown={stopBubbleTrigger}
          onClick={stopBubbleTrigger}
          className="flex items-center gap-2 py-1 text-xs opacity-75"
        >
          <Clock className="h-3.5 w-3.5 animate-spin" /> Loading voice note…
        </div>
      );
    }
    return (
      <div className="space-y-1">
        <VoicePlayer url={url} durationSec={m.durationSec} mine={mine} />
        {isUploading && (
          <div className="flex items-center gap-2 px-1 text-[10px] font-semibold tabular-nums opacity-85">
            <ProgressRing percent={uploadPct} size={18} strokeWidth={2.5} showLabel={false} />
            <span>Sending {Math.round(uploadPct)}%</span>
          </div>
        )}
      </div>
    );
  }

  if (!url) {
    return (
      <div className={cn('flex items-center gap-3 rounded-2xl p-2 pr-4', mine ? 'bg-black/10' : 'bg-primary/10')}>
        <Clock className="h-4 w-4 animate-spin" />
        <span className="text-xs">Loading attachment…</span>
      </div>
    );
  }

  if (type.startsWith('image/')) {
    return (
      <div
        onPointerDown={stopBubbleTrigger}
        onClick={stopBubbleTrigger}
        className="group relative overflow-hidden rounded-2xl"
      >
        <button
          type="button"
          onPointerDown={stopBubbleTrigger}
          onClick={e => {
            e.stopPropagation();
            onOpenMedia?.(m.id);
          }}
          aria-label={`View ${name} fullscreen`}
          className="block w-full overflow-hidden rounded-2xl text-left"
        >
          <img
            src={url}
            alt={name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className={cn(
              'max-h-80 w-full rounded-2xl object-cover transition duration-200 group-hover:scale-[1.01]',
              m.pending && 'opacity-70 blur-[1px]',
            )}
          />
        </button>
        {isUploading && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 text-white backdrop-blur-[1px]">
            <div className="flex flex-col items-center gap-1 rounded-2xl bg-black/55 px-3.5 py-2.5 backdrop-blur-md">
              <ProgressRing percent={uploadPct} size={46} strokeWidth={3.5} />
              <span className="text-[10px] font-semibold">Sending…</span>
            </div>
          </div>
        )}
        <div
          className={cn(
            'pointer-events-none absolute right-2 top-2 flex gap-1.5 transition',
            isDownloading ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100',
          )}
        >
          <button
            type="button"
            onPointerDown={stopBubbleTrigger}
            onClick={e => {
              e.stopPropagation();
              onOpenMedia?.(m.id);
            }}
            aria-label="Open fullscreen"
            className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 active:scale-90"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onPointerDown={stopBubbleTrigger}
            onClick={handleDownload}
            disabled={isDownloading}
            aria-label={`Download ${name}`}
            className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 active:scale-90"
          >
            {isDownloading ? (
              <ProgressRing percent={downloadPct} size={26} strokeWidth={2.5} />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    );
  }

  if (type.startsWith('video/')) {
    return (
      <div
        onPointerDown={stopBubbleTrigger}
        onClick={stopBubbleTrigger}
        className="group relative overflow-hidden rounded-2xl bg-black"
      >
        <button
          type="button"
          onPointerDown={stopBubbleTrigger}
          onClick={e => {
            e.stopPropagation();
            onOpenMedia?.(m.id);
          }}
          aria-label={`Play ${name}`}
          className="relative block w-full overflow-hidden rounded-2xl"
        >
          <video
            src={url}
            muted
            playsInline
            preload="metadata"
            className="max-h-80 w-full rounded-2xl object-cover"
          />
          <span className="absolute inset-0 grid place-items-center bg-black/25 transition group-hover:bg-black/35">
            {isUploading ? (
              <span className="flex flex-col items-center gap-1 rounded-2xl bg-black/60 px-3.5 py-2.5 text-white backdrop-blur-md">
                <ProgressRing percent={uploadPct} size={46} strokeWidth={3.5} />
                <span className="text-[10px] font-semibold">Sending…</span>
              </span>
            ) : (
              <span className="grid h-14 w-14 place-items-center rounded-full bg-white/25 text-white shadow-xl backdrop-blur-md transition group-hover:scale-105">
                <Play className="ml-0.5 h-6 w-6 fill-white" />
              </span>
            )}
          </span>
        </button>
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
          <span className="truncate rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md">
            {isDownloading
              ? `Downloading ${Math.round(downloadPct)}%`
              : `${name}${m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ''}`}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onPointerDown={stopBubbleTrigger}
              onClick={e => {
                e.stopPropagation();
                onOpenMedia?.(m.id);
              }}
              aria-label="Open video fullscreen"
              className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 active:scale-90"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={stopBubbleTrigger}
              onClick={handleDownload}
              disabled={isDownloading}
              aria-label={`Download ${name}`}
              className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 active:scale-90"
            >
              {isDownloading ? (
                <ProgressRing percent={downloadPct} size={26} strokeWidth={2.5} />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const Icon = iconFor(type, name);
  return (
    <div onPointerDown={stopBubbleTrigger} onClick={stopBubbleTrigger} className="space-y-2">
      {type.startsWith('audio/') && (
        <audio
          src={url}
          controls
          className="w-64 max-w-full"
          onPointerDown={stopBubbleTrigger}
          onClick={stopBubbleTrigger}
        />
      )}
      {type === 'application/pdf' && !m.pending && (
        <button
          type="button"
          onPointerDown={stopBubbleTrigger}
          onClick={e => {
            e.stopPropagation();
            onOpenMedia?.(m.id);
          }}
          className="relative block w-full overflow-hidden rounded-2xl bg-white"
        >
          <iframe src={url} title={name} className="pointer-events-none h-52 w-full rounded-2xl bg-white" />
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
            <Maximize2 className="h-3 w-3" /> Preview
          </span>
        </button>
      )}
      <div className={cn('flex items-center gap-2 rounded-2xl p-2 transition', mine ? 'bg-black/10' : 'bg-primary/10')}>
        <button
          type="button"
          onPointerDown={stopBubbleTrigger}
          onClick={e => {
            e.stopPropagation();
            if (!m.pending) onOpenMedia?.(m.id);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 pr-1 text-left transition hover:opacity-90"
        >
          <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', mine ? 'bg-black/15' : 'btn-glow')}>
            {isUploading ? (
              <ProgressRing percent={uploadPct} size={32} strokeWidth={3} />
            ) : (
              <Icon className="h-5 w-5" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="flex items-center gap-1 text-xs tabular-nums opacity-75">
              {isUploading ? (
                <>Sending {Math.round(uploadPct)}% · {formatBytes(m.fileSize)}</>
              ) : isDownloading ? (
                <>Downloading {Math.round(downloadPct)}% · {formatBytes(m.fileSize)}</>
              ) : m.pending ? (
                <>
                  <Clock className="h-3 w-3 animate-spin" /> Saving {formatBytes(m.fileSize)}
                </>
              ) : m.offlineQueued ? (
                <>
                  <CloudOff className="h-3 w-3" /> Queued offline · {formatBytes(m.fileSize)}
                </>
              ) : (
                <>{formatBytes(m.fileSize) || 'Tap to preview'}</>
              )}
            </span>
            {(isUploading || isDownloading) && (
              <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-current/20">
                <span
                  className="block h-full rounded-full bg-current transition-[width] duration-150 ease-out"
                  style={{ width: `${Math.round(isUploading ? uploadPct : downloadPct ?? 0)}%` }}
                />
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onPointerDown={stopBubbleTrigger}
          onClick={handleDownload}
          disabled={isDownloading}
          aria-label={`Download ${name}`}
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-full transition active:scale-90',
            mine ? 'bg-white/20 text-current hover:bg-white/30' : 'bg-primary/15 text-primary hover:bg-primary/25',
          )}
        >
          {isDownloading ? (
            <ProgressRing percent={downloadPct} size={28} strokeWidth={2.5} />
          ) : (
            <Download className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

function CallLogBubble({
  m,
  mine,
  conversationId,
  peerTitle,
  peerAvatarUrl,
  peerSeed,
}: {
  m: ChatMessage;
  mine: boolean;
  conversationId: string;
  peerTitle: string;
  peerAvatarUrl: string | null;
  peerSeed: string;
}) {
  const mode = m.body === 'video' ? 'video' : 'audio';
  const status = m.callData?.status ?? 'ended';
  const dur = m.callData?.durationSec ?? 0;
  const missed = status === 'missed' || status === 'declined';
  const Icon = missed ? PhoneMissed : mine ? PhoneOutgoing : PhoneIncoming;
  const label =
    status === 'declined'
      ? 'Declined call'
      : status === 'missed'
        ? 'Missed call'
        : status === 'active'
          ? 'Ongoing call'
          : `${mine ? 'Outgoing' : 'Incoming'} ${mode === 'video' ? 'video' : 'voice'} call`;

  return (
    <div className="flex min-w-[205px] items-center gap-3 py-0.5">
      <span
        className={cn(
          'grid h-10 w-10 shrink-0 place-items-center rounded-full',
          missed
            ? 'bg-rose-500/20 text-rose-500'
            : mine
              ? 'bg-white/20 text-current'
              : 'bg-primary/15 text-primary',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{label}</p>
        <p className="text-[11px] tabular-nums opacity-75">
          {dur > 0 ? formatDuration(dur) : mode === 'video' ? 'Video' : 'Voice'}
        </p>
      </div>
      <button
        type="button"
        onPointerDown={stopBubbleTrigger}
        onClick={e => {
          e.stopPropagation();
          openCall({
            role: 'caller',
            mode,
            conversationId,
            title: peerTitle,
            avatarUrl: peerAvatarUrl,
            seed: peerSeed,
          });
        }}
        aria-label="Call back"
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-full transition active:scale-90',
          mine ? 'bg-white/20 text-current hover:bg-white/30' : 'btn-glow',
        )}
      >
        {mode === 'video' ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
      </button>
    </div>
  );
}

export type ReplyMediaInfo = {
  body: string;
  name: string;
  fileUrl?: string | null;
  fileType?: string | null;
  fileName?: string | null;
  kind?: string;
};

export function ReplyThumb({
  fileUrl,
  fileType,
  fileName,
  kind,
  className,
}: {
  fileUrl?: string | null;
  fileType?: string | null;
  fileName?: string | null;
  kind?: string;
  className?: string;
}) {
  const type = fileType ?? '';
  const isImage =
    kind === 'GIF' ||
    type.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(fileName ?? '');
  const isVideo =
    type.startsWith('video/') || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(fileName ?? '');
  const resolved = useResolvedMediaUrl(
    isImage || isVideo ? fileUrl : null,
    type || (kind === 'GIF' ? 'image/gif' : undefined),
  );

  if ((!isImage && !isVideo) || !resolved) return null;

  return (
    <span
      className={cn(
        'relative block h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-black/20 ring-1 ring-white/15',
        className,
      )}
    >
      {isVideo ? (
        <>
          <video
            src={resolved}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
          <span className="absolute inset-0 grid place-items-center bg-black/30">
            <Play className="h-3 w-3 fill-white text-white" />
          </span>
        </>
      ) : (
        <img
          src={resolved}
          alt={fileName || 'Reply preview'}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      )}
    </span>
  );
}

export type BubbleProps = {
  m: ChatMessage;
  mine: boolean;
  meId: string;
  sender?: { displayName: string };
  replied?: ReplyMediaInfo | null;
  read: boolean;
  grouped?: boolean;
  isPinned?: boolean;
  highlighted?: boolean;
  highlightQuery?: string;
  selecting?: boolean;
  selected?: boolean;
  peerTitle?: string;
  peerAvatarUrl?: string | null;
  peerSeed?: string;
  conversationId: string;
  onReply: () => void;
  onEdit: () => void;
  onForward: () => void;
  onStartSelect: () => void;
  onToggleSelect: () => void;
  onJumpToReply?: () => void;
  onOpenMedia?: (messageId: string) => void;
};

export function MessageBubble({
  m,
  mine,
  meId,
  sender,
  replied,
  read,
  grouped = false,
  isPinned = false,
  highlighted = false,
  highlightQuery,
  selecting = false,
  selected = false,
  peerTitle = 'Chat',
  peerAvatarUrl = null,
  peerSeed = m.conversationId ?? meId,
  conversationId,
  onReply,
  onEdit,
  onForward,
  onStartSelect,
  onToggleSelect,
  onJumpToReply,
  onOpenMedia,
}: BubbleProps & { m: ChatMessage & { conversationId?: string } }) {
  const prefs = usePrefs();
  const qc = useQueryClient();
  const key = ['messages', conversationId];

  const del = useMutation({
    mutationFn: () => deleteMessage({ data: { id: m.id } }),
    onSuccess: () => {
      playAppSound('delete');
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: e => toast.error(e.message),
  });

  const pin = useMutation({
    mutationFn: () => pinMessage({ data: { conversationId, messageId: isPinned ? null : m.id } }),
    onSuccess: () => {
      playAppSound('pin');
      toast.success(isPinned ? 'Message unpinned' : 'Message pinned');
      qc.invalidateQueries({ queryKey: ['conversations', 'detail', conversationId] });
      qc.invalidateQueries({ queryKey: ['conversations', 'list'] });
    },
    onError: e => toast.error(e.message),
  });

  const react = useMutation({
    mutationFn: (emoji: string) => reactToMessage({ data: { id: m.id, emoji } }),
    onMutate: emoji => {
      playAppSound('reaction');
      qc.setQueryData<MessagesData>(key, old =>
        old && {
          ...old,
          messages: old.messages.map(x => {
            if (x.id !== m.id) return x;
            const r = { ...x.reactions };
            const who = new Set(r[emoji] ?? []);
            if (who.has(meId)) who.delete(meId);
            else who.add(meId);
            if (who.size) r[emoji] = [...who];
            else delete r[emoji];
            return { ...x, reactions: r };
          }),
        },
      );
    },
    onError: e => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const x = useMotionValue(0);
  const replyOpacity = useTransform(x, [-70, -18, 0], [1, 0.35, 0]);
  const replyScale = useTransform(x, [-70, -18, 0], [1.08, 0.85, 0.7]);

  if (del.isPending) return null;

  const firstUrl = m.kind === 'Text' && !m.fileUrl ? m.body.match(URL_RE)?.[0] : undefined;
  const sticker = m.kind === 'Sticker';
  const gif = m.kind === 'GIF';
  const bare = sticker || gif;
  const reactions = Object.entries(m.reactions ?? {});
  const radius = BUBBLE_RADIUS_CLASS[prefs.bubbleRadius];

  const bubbleMine =
    prefs.bubbleStyle === 'gradient'
      ? 'btn-glow'
      : prefs.bubbleStyle === 'solid'
        ? 'bg-[#20374f] text-white dark:bg-[#2e6d78]'
        : 'glass glass-strong ring-1 ring-primary/40';

  const gifSrc = useResolvedMediaUrl(gif ? (m.localUrl ?? m.fileUrl) : null, 'image/gif');
  const [gifDownloadPct, setGifDownloadPct] = useState<number | null>(null);
  const canDownload = !!m.fileUrl && !isVoiceMessage(m);
  const canOpenFullscreen = canDownload && !m.pending;
  const gifUploading = gif && !!m.pending && typeof m.uploadProgress === 'number';

  const downloadAttachment = async () => {
    const target = m.localUrl ?? m.fileUrl;
    if (!target || isVoiceMessage(m) || gifDownloadPct !== null) return;
    const filename = m.fileName || (gif ? 'animation.gif' : 'file');
    setGifDownloadPct(0);
    try {
      const ok = await downloadMediaFile(
        target,
        filename,
        m.fileType ?? (gif ? 'image/gif' : undefined),
        pct => setGifDownloadPct(pct),
      );
      if (ok) toast.success(`Downloaded ${filename}`);
      else toast.error('Could not download file');
    } finally {
      setTimeout(() => setGifDownloadPct(null), 450);
    }
  };

  return (
    <motion.div
      id={`msg-${m.id}`}
      layout="position"
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      onClick={selecting ? onToggleSelect : undefined}
      className={cn(
        'relative flex items-center gap-2 rounded-2xl transition-colors',
        mine ? 'justify-end' : 'justify-start',
        grouped ? 'mt-0.5' : 'mt-2',
        selecting && 'cursor-pointer px-1.5 py-0.5 hover:bg-primary/5',
        selected && 'bg-primary/15 px-1.5 py-0.5',
        highlighted && 'ring-2 ring-primary/60 bg-primary/10 px-1 py-0.5',
      )}
    >
      {selecting && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onToggleSelect();
          }}
          className={cn(
            'grid h-6 w-6 shrink-0 place-items-center rounded-full transition',
            mine && 'order-first mr-auto',
            selected ? 'bg-primary text-primary-foreground' : 'border border-muted-foreground/40 bg-background/40',
          )}
          aria-label={selected ? 'Deselect message' : 'Select message'}
        >
          {selected && <Check className="h-3.5 w-3.5" />}
        </button>
      )}

      {!selecting && (
        <motion.span
          style={{ opacity: replyOpacity, scale: replyScale }}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-primary/20 p-2 backdrop-blur"
        >
          <Reply className="h-4 w-4 text-primary" />
        </motion.span>
      )}

      <motion.div
        drag={m.pending || selecting ? false : 'x'}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.45, right: 0 }}
        dragSnapToOrigin
        style={{ x }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -60) onReply();
        }}
        onDoubleClick={() => !m.pending && !selecting && react.mutate('❤️')}
        className="max-w-[85%] touch-pan-y sm:max-w-[70%]"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={m.pending || selecting}>
            <div
              className={cn(
                'cursor-pointer select-text space-y-1 shadow-sm outline-none transition-transform active:scale-[0.99]',
                bare ? 'p-0' : cn(radius, 'px-3.5 py-2'),
                !bare && (mine ? cn(bubbleMine, 'rounded-br-md') : 'glass glass-strong rounded-bl-md'),
                m.pending && 'opacity-80',
              )}
            >
              {sender && <p className="text-xs font-semibold text-primary">{sender.displayName}</p>}
              {m.forwardedFrom && (
                <p className={cn('flex items-center gap-1 text-[11px] font-semibold italic', mine && !bare ? 'opacity-85' : 'text-primary')}>
                  <Forward className="h-3 w-3" /> Forwarded from {m.forwardedFrom}
                </p>
              )}
              {replied && (
                <button
                  type="button"
                  onPointerDown={stopBubbleTrigger}
                  onClick={e => {
                    if (!onJumpToReply) return;
                    e.stopPropagation();
                    onJumpToReply();
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition hover:brightness-95',
                    mine && !bare ? 'border-white/60 bg-black/15' : 'border-primary bg-primary/10',
                  )}
                >
                  <ReplyThumb
                    fileUrl={replied.fileUrl}
                    fileType={replied.fileType}
                    fileName={replied.fileName}
                    kind={replied.kind}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{replied.name}</span>
                    <span className="line-clamp-1 block opacity-80">{replied.body}</span>
                  </span>
                </button>
              )}
              {sticker ? (
                <motion.p
                  initial={{ scale: 0.3, rotate: -15 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                  className="drop-shadow-xl"
                >
                  <Sticker emoji={m.body} className="h-32 w-32" />
                </motion.p>
              ) : m.kind === 'Call' ? (
                <CallLogBubble
                  m={m}
                  mine={mine}
                  conversationId={conversationId}
                  peerTitle={peerTitle}
                  peerAvatarUrl={peerAvatarUrl}
                  peerSeed={peerSeed}
                />
              ) : gif ? (
                <div
                  onPointerDown={stopBubbleTrigger}
                  onClick={stopBubbleTrigger}
                  className="group relative inline-block overflow-hidden rounded-3xl shadow-lg"
                >
                  <button
                    type="button"
                    onPointerDown={stopBubbleTrigger}
                    onClick={e => {
                      e.stopPropagation();
                      onOpenMedia?.(m.id);
                    }}
                    aria-label="Open GIF fullscreen"
                    className="block overflow-hidden rounded-3xl bg-primary/10"
                  >
                    <img
                      src={gifSrc ?? ''}
                      alt={m.fileName || 'GIF'}
                      referrerPolicy="no-referrer"
                      className={cn(
                        'max-h-64 min-h-[120px] min-w-[120px] rounded-3xl object-contain',
                        gifUploading && 'opacity-70 blur-[1px]',
                      )}
                    />
                  </button>
                  {gifUploading && (
                    <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 text-white">
                      <ProgressRing percent={m.uploadProgress ?? 0} size={44} strokeWidth={3.5} />
                    </div>
                  )}
                  <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur">
                    GIF
                  </span>
                  <button
                    type="button"
                    onPointerDown={stopBubbleTrigger}
                    onClick={e => {
                      e.stopPropagation();
                      downloadAttachment();
                    }}
                    disabled={gifDownloadPct !== null}
                    aria-label="Download GIF"
                    className={cn(
                      'absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 active:scale-90',
                      gifDownloadPct !== null ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100',
                    )}
                  >
                    {gifDownloadPct !== null ? (
                      <ProgressRing percent={gifDownloadPct} size={26} strokeWidth={2.5} />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ) : (
                <>
                  {m.fileUrl && <Attachment m={m} mine={mine} onOpenMedia={onOpenMedia} />}
                  {firstUrl && <LinkPreview url={firstUrl} mine={mine} />}
                  {m.body && (
                    <p className={cn('whitespace-pre-wrap break-words leading-relaxed', FONT_CLASS[prefs.fontSize])}>
                      <Linkified text={m.body} query={highlightQuery} />
                    </p>
                  )}
                </>
              )}
              <p className={cn('flex items-center justify-end gap-1 text-[10px] tabular-nums', mine && !bare ? 'opacity-80' : 'text-muted-foreground')}>
                {isPinned && <Pin className="h-2.5 w-2.5" />}
                {m.offlineQueued && (
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    <CloudOff className="h-2.5 w-2.5" /> offline
                  </span>
                )}
                {m.edited && 'edited · '}
                {format(new Date(m.sentAt), prefs.timeFormat === '24h' ? 'HH:mm' : 'p')}
                {mine &&
                  (m.pending || m.offlineQueued ? (
                    <Clock className="h-3 w-3" />
                  ) : read ? (
                    <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  ))}
              </p>
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={mine ? 'end' : 'start'} className="glass glass-strong min-w-[180px] rounded-2xl border-0">
            <div className="flex gap-0.5 p-1">
              {QUICK.map(e => (
                <button
                  key={e}
                  type="button"
                  onClick={() => react.mutate(e)}
                  className="rounded-full p-1.5 text-lg transition hover:scale-125 active:scale-95"
                >
                  {e}
                </button>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onReply}>
              <Reply className="mr-2 h-4 w-4" /> Reply
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onForward}>
              <Forward className="mr-2 h-4 w-4" /> Forward
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => pin.mutate()}>
              {isPinned ? <PinOff className="mr-2 h-4 w-4" /> : <Pin className="mr-2 h-4 w-4" />}
              {isPinned ? 'Unpin' : 'Pin message'}
            </DropdownMenuItem>
            {m.body && !bare && m.kind !== 'Call' && (
              <DropdownMenuItem onClick={() => navigator.clipboard.writeText(m.body).then(() => toast.success('Copied'))}>
                <Copy className="mr-2 h-4 w-4" /> Copy text
              </DropdownMenuItem>
            )}
            {canOpenFullscreen && (
              <DropdownMenuItem onClick={() => onOpenMedia?.(m.id)}>
                <Maximize2 className="mr-2 h-4 w-4" /> View fullscreen
              </DropdownMenuItem>
            )}
            {canDownload && (
              <DropdownMenuItem onClick={downloadAttachment}>
                <Download className="mr-2 h-4 w-4" /> Download
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onStartSelect}>
              {selected ? <CheckSquare className="mr-2 h-4 w-4" /> : <Square className="mr-2 h-4 w-4" />} Select
            </DropdownMenuItem>
            {mine && m.kind === 'Text' && m.body && (
              <DropdownMenuItem onClick={onEdit}>
                <Pencil className="mr-2 h-4 w-4" /> Edit
              </DropdownMenuItem>
            )}
            {mine && (
              <DropdownMenuItem onClick={() => del.mutate()} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {reactions.length > 0 && (
          <div className={cn('-mt-1 flex flex-wrap gap-1', mine ? 'justify-end' : 'justify-start')}>
            {reactions.map(([e, who]) => (
              <motion.button
                key={e}
                type="button"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                onClick={ev => {
                  ev.stopPropagation();
                  react.mutate(e);
                }}
                className={cn(
                  'glass glass-strong rounded-full px-2 py-0.5 text-xs transition active:scale-90',
                  who.includes(meId) && 'ring-1 ring-primary',
                )}
              >
                {e} {who.length > 1 && <span className="tabular-nums">{who.length}</span>}
              </motion.button>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
