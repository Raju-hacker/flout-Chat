import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  Bell,
  BellOff,
  Cake,
  Download,
  Eraser,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Mic,
  Phone,
  Pin,
  Play,
  Star,
  Trash2,
  Video,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@project/components/ui/sheet';
import { cn } from '@project/components/lib/utils';
import { Avatar } from './Brand';
import { ConfirmDialog } from './ChatDialogs';
import { MediaViewer, type MediaViewerItem } from './MediaViewer';
import { VoicePlayer } from './VoicePlayer';
import { ProgressRing } from './ProgressRing';
import { isVoiceMessage } from './MessageBubble';
import {
  clearConversationMessages,
  deleteConversation,
  toggleMuteConversation,
  togglePinContact,
  type getConversation,
} from '../lib/flout.functions';
import { downloadMediaFile, useResolvedMediaUrl } from '../lib/offline';
import { formatBytes, messagesQuery, presenceLabel, type ChatMessage } from '../lib/queries';
import { openCall } from '../lib/calls';
import { SOCIALS, socialUrl } from '../lib/socials';
import { playAppSound } from '../lib/sounds';

type ProfileView = Awaited<ReturnType<typeof getConversation>>['members'][number];
type Tab = 'info' | 'media' | 'files' | 'links' | 'pinned';
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;

function MediaThumb({ m, onOpen }: { m: ChatMessage; onOpen: () => void }) {
  const url = useResolvedMediaUrl(m.fileUrl, m.fileType ?? (m.kind === 'GIF' ? 'image/gif' : undefined));
  if (!url) return <div className="aspect-square animate-pulse rounded-xl bg-primary/10" />;
  const isVideo = (m.fileType ?? '').startsWith('video/');
  const isGif = m.kind === 'GIF' || m.fileType === 'image/gif';
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View ${m.fileName ?? 'media'}`}
      className="group relative aspect-square overflow-hidden rounded-xl bg-black/20"
    >
      {isVideo ? (
        <>
          <video src={url} muted className="h-full w-full object-cover" />
          <span className="absolute inset-0 grid place-items-center bg-black/25">
            <Play className="h-5 w-5 fill-white text-white drop-shadow" />
          </span>
        </>
      ) : (
        <>
          <img
            src={url}
            alt={m.fileName ?? ''}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
          {isGif && (
            <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold text-white">
              GIF
            </span>
          )}
        </>
      )}
    </button>
  );
}

function SharedFileRow({ m, onOpen }: { m: ChatMessage; onOpen: () => void }) {
  const url = useResolvedMediaUrl(m.fileUrl, m.fileType ?? undefined);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const voice = isVoiceMessage(m);

  if (voice) {
    return (
      <div className="rounded-2xl bg-primary/10 p-3">
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Mic className="h-3.5 w-3.5 text-primary" /> Voice message
        </p>
        {url ? (
          <VoicePlayer url={url} durationSec={m.durationSec} className="max-w-full min-w-0" />
        ) : (
          <p className="text-xs text-muted-foreground">Loading voice note…</p>
        )}
      </div>
    );
  }

  const isDownloading = downloadPct !== null;

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setDownloadPct(0);
    try {
      const ok = await downloadMediaFile(
        m.fileUrl,
        m.fileName ?? 'file',
        m.fileType ?? undefined,
        pct => setDownloadPct(pct),
      );
      if (ok) toast.success(`Downloaded ${m.fileName ?? 'file'}`);
      else toast.error('Could not download file');
    } finally {
      setTimeout(() => setDownloadPct(null), 450);
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-2xl bg-primary/10 p-2.5 transition hover:bg-primary/15">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="btn-glow grid h-10 w-10 shrink-0 place-items-center rounded-xl">
          <FileText className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{m.fileName ?? 'File'}</p>
          <p className="text-xs tabular-nums text-muted-foreground">
            {isDownloading ? `Downloading ${Math.round(downloadPct)}%` : formatBytes(m.fileSize)}
          </p>
          {isDownloading && (
            <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-primary/15">
              <span
                className="block h-full rounded-full bg-primary transition-[width] duration-150 ease-out"
                style={{ width: `${Math.round(downloadPct)}%` }}
              />
            </span>
          )}
        </div>
      </button>
      <button
        type="button"
        onClick={handleDownload}
        disabled={isDownloading}
        aria-label={`Download ${m.fileName ?? 'file'}`}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary transition hover:bg-primary/25 active:scale-90"
      >
        {isDownloading ? (
          <ProgressRing percent={downloadPct} size={28} strokeWidth={2.5} />
        ) : (
          <Download className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

export function ProfileSheet({
  p,
  conversationId,
  contactPinned = false,
  muted = false,
  pinnedMessageId = null,
  children,
}: {
  p: ProfileView;
  conversationId: string;
  contactPinned?: boolean;
  muted?: boolean;
  pinnedMessageId?: string | null;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('info');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: msgData } = useQuery({ ...messagesQuery(conversationId), enabled: open });
  const msgs = msgData?.messages ?? [];

  const full = [p.displayName, p.lastName].filter(Boolean).join(' ');
  const links = SOCIALS.filter(s => p.socials[s.key]);

  const mediaItems = msgs.filter(
    m => m.fileUrl && ((m.fileType ?? '').startsWith('image/') || (m.fileType ?? '').startsWith('video/') || m.kind === 'GIF'),
  );
  const fileItems = msgs.filter(
    m => m.fileUrl && !mediaItems.some(x => x.id === m.id),
  );
  const viewerItems = useMemo<MediaViewerItem[]>(() => {
    return msgs
      .filter(m => !!m.fileUrl && !isVoiceMessage(m))
      .map(m => ({
        id: m.id,
        url: m.fileUrl!,
        name: m.fileName || (m.kind === 'GIF' ? 'animation.gif' : 'Attachment'),
        type: m.fileType || (m.kind === 'GIF' ? 'image/gif' : ''),
        size: m.fileSize ?? null,
        kind: m.kind,
        senderName: m.senderId === p.userId ? full : 'You',
        sentAt: m.sentAt,
      }));
  }, [msgs, p.userId, full]);
  const linkItems = msgs.flatMap(m =>
    (m.body.match(URL_RE) ?? []).map(url => ({ id: `${m.id}-${url}`, url, body: m.body })),
  );
  const pinnedItem = pinnedMessageId ? msgs.find(m => m.id === pinnedMessageId) : undefined;

  const call = (mode: 'audio' | 'video') => {
    setOpen(false);
    openCall({ role: 'caller', mode, conversationId, title: full, avatarUrl: p.avatarUrl, seed: p.userId });
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['conversations'] });
    qc.invalidateQueries({ queryKey: ['profiles', 'pinned'] });
  };

  const pinMut = useMutation({
    mutationFn: () => togglePinContact({ data: { userId: p.userId } }),
    onSuccess: res => {
      playAppSound('pin');
      toast.success(res.pinned ? 'Contact pinned' : 'Contact unpinned');
      invalidate();
    },
  });

  const muteMut = useMutation({
    mutationFn: () => toggleMuteConversation({ data: { id: conversationId } }),
    onSuccess: res => {
      toast.success(res.muted ? 'Chat muted' : 'Chat unmuted');
      invalidate();
    },
  });

  const clearMut = useMutation({
    mutationFn: () => clearConversationMessages({ data: { id: conversationId } }),
    onSuccess: () => {
      playAppSound('delete');
      toast.success('Chat history cleared');
      qc.invalidateQueries({ queryKey: ['messages', conversationId] });
      invalidate();
      setConfirmClear(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () => deleteConversation({ data: { id: conversationId } }),
    onSuccess: () => {
      playAppSound('delete');
      toast.success('Chat deleted');
      invalidate();
      setConfirmDelete(false);
      setOpen(false);
      navigate({ to: '/chat', search: {} });
    },
  });

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'info', label: 'Info' },
    { id: 'media', label: 'Media', count: mediaItems.length },
    { id: 'files', label: 'Files', count: fileItems.length },
    { id: 'links', label: 'Links', count: linkItems.length },
    { id: 'pinned', label: 'Pinned', count: pinnedItem ? 1 : 0 },
  ];

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{children}</SheetTrigger>
        <SheetContent className="glass glass-strong flex w-full flex-col overflow-y-auto border-0 sm:max-w-sm">
          <SheetHeader>
            <SheetTitle className="font-serif">Profile</SheetTitle>
          </SheetHeader>

          <div className="mt-4 flex flex-col items-center gap-2 text-center">
            <Avatar name={full} seed={p.userId} src={p.avatarUrl} size={104} online={p.online} />
            <p className="font-serif text-2xl font-bold" style={p.nameColor ? { color: p.nameColor } : undefined}>
              {full}
            </p>
            <p className={cn('text-sm', p.online ? 'text-emerald-500' : 'text-muted-foreground')}>
              {presenceLabel(p)}
            </p>
            <div className="mt-3 grid w-full grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => call('audio')}
                className="glass flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
              >
                <Phone className="h-4 w-4 text-primary" /> Call
              </button>
              <button
                type="button"
                onClick={() => call('video')}
                className="glass flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
              >
                <Video className="h-4 w-4 text-primary" /> Video
              </button>
              <button
                type="button"
                onClick={() => pinMut.mutate()}
                className="glass flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
              >
                <Star className={cn('h-4 w-4', contactPinned ? 'fill-amber-400 text-amber-400' : 'text-primary')} />
                {contactPinned ? 'Unpin' : 'Pin'}
              </button>
              <button
                type="button"
                onClick={() => muteMut.mutate()}
                className="glass flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
              >
                {muted ? <Bell className="h-4 w-4 text-primary" /> : <BellOff className="h-4 w-4 text-primary" />}
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Profile sections"
            className="mt-5 grid shrink-0 grid-cols-5 gap-1 rounded-2xl bg-muted/80 p-1.5 ring-1 ring-black/5 dark:bg-white/10 dark:ring-white/10"
          >
            {tabs.map(t => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-semibold leading-tight transition',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-foreground/75 hover:bg-background/60 hover:text-foreground dark:hover:bg-white/10',
                  )}
                >
                  <span className="truncate">{t.label}</span>
                  {typeof t.count === 'number' && t.count > 0 ? (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums',
                        active ? 'bg-white/25 text-primary-foreground' : 'bg-primary/15 text-primary',
                      )}
                    >
                      {t.count}
                    </span>
                  ) : (
                    <span className="h-[14px]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {tab === 'info' && (
              <>
                {p.bio && <Row label="Bio">{p.bio}</Row>}
                {p.username && <Row label="Username">@{p.username}</Row>}
                {p.birthday && (
                  <Row label="Birthday">
                    <Cake className="mr-1 inline h-4 w-4" />
                    {p.birthday}
                  </Row>
                )}
                {links.map(s => (
                  <a
                    key={s.key}
                    href={socialUrl(s.key, p.socials[s.key])}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-2xl bg-primary/10 p-3 transition hover:bg-primary/20"
                  >
                    <span>
                      <span className="block text-xs text-muted-foreground">{s.label}</span>
                      {p.socials[s.key]}
                    </span>
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </a>
                ))}
                <div className="space-y-1.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl bg-primary/10 px-4 text-sm font-semibold transition hover:bg-primary/15"
                  >
                    <Eraser className="h-4 w-4" /> Clear chat history
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl bg-destructive/10 px-4 text-sm font-semibold text-destructive transition hover:bg-destructive/20"
                  >
                    <Trash2 className="h-4 w-4" /> Delete chat
                  </button>
                </div>
              </>
            )}

            {tab === 'media' &&
              (mediaItems.length === 0 ? (
                <EmptyTab icon={<ImageIcon className="h-6 w-6" />} text="No shared photos or videos yet." />
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {mediaItems.map(m => (
                    <MediaThumb key={m.id} m={m} onOpen={() => setViewerId(m.id)} />
                  ))}
                </div>
              ))}

            {tab === 'files' &&
              (fileItems.length === 0 ? (
                <EmptyTab icon={<FileText className="h-6 w-6" />} text="No shared files or voice notes yet." />
              ) : (
                fileItems.map(m => <SharedFileRow key={m.id} m={m} onOpen={() => setViewerId(m.id)} />)
              ))}

            {tab === 'links' &&
              (linkItems.length === 0 ? (
                <EmptyTab icon={<Link2 className="h-6 w-6" />} text="No links shared in this chat yet." />
              ) : (
                linkItems.map(l => (
                  <a
                    key={l.id}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-2xl bg-primary/10 p-3 transition hover:bg-primary/15"
                  >
                    <p className="break-all text-xs font-semibold text-primary">{l.url}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{l.body}</p>
                  </a>
                ))
              ))}

            {tab === 'pinned' &&
              (!pinnedItem ? (
                <EmptyTab icon={<Pin className="h-6 w-6" />} text="No pinned message in this chat." />
              ) : (
                <div className="rounded-2xl bg-primary/10 p-4">
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <Pin className="h-3.5 w-3.5" /> Pinned message
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {pinnedItem.body || pinnedItem.fileName || pinnedItem.kind}
                  </p>
                </div>
              ))}
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear chat history?"
        description="Delete all messages in this chat?"
        confirmLabel="Clear history"
        destructive
        busy={clearMut.isPending}
        onConfirm={() => clearMut.mutate()}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete chat?"
        description="Remove this chat and all its messages?"
        confirmLabel="Delete chat"
        destructive
        busy={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <MediaViewer
        items={viewerItems}
        activeId={viewerId}
        onSelectId={setViewerId}
        onClose={() => setViewerId(null)}
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-primary/10 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{children}</p>
    </div>
  );
}

function EmptyTab({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
      {icon}
      <p className="text-sm">{text}</p>
    </div>
  );
}
