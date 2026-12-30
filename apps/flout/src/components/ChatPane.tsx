import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  Bookmark,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  Forward,
  Loader2,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  PhoneOff,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  Star,
  Trash2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@project/components/ui/dropdown-menu';
import { cn } from '@project/components/lib/utils';
import { Avatar, LOGO_URL } from './Brand';
import { ProfileSheet } from './ProfileSheet';
import { MessageBubble, ReplyThumb, isVoiceMessage } from './MessageBubble';
import { MediaPicker } from './MediaPicker';
import { MediaViewer, type MediaViewerItem } from './MediaViewer';
import { ConfirmDialog, ForwardDialog } from './ChatDialogs';
import {
  bulkDeleteMessages,
  clearConversationMessages,
  deleteConversation,
  editMessage,
  getConversation,
  pinMessage,
  sendMessage,
  toggleArchiveConversation,
  toggleMuteConversation,
  togglePinContact,
  togglePinConversation,
  updateCall,
} from '../lib/flout.functions';
import {
  conversationQuery,
  dateDividerLabel,
  formatBytes,
  formatDuration,
  meQuery,
  messagesQuery,
  presenceLabel,
  type ChatMessage,
} from '../lib/queries';
import { getDraft, notify, setDraft, usePrefs, wallpaperStyle } from '../lib/prefs';
import { useTick } from '../lib/hooks';
import { handledCalls, openCall } from '../lib/calls';
import { playAppSound } from '../lib/sounds';

type Convo = Awaited<ReturnType<typeof getConversation>>;
type Draft = {
  body: string;
  kind: 'Text' | 'Sticker' | 'GIF' | 'File' | 'Call' | 'Voice';
  file?: File;
  gifUrl?: string;
  replyTo?: string;
  durationSec?: number;
};

export function EmptyPane() {
  return (
    <div className="glass hidden h-full w-full flex-col items-center justify-center gap-4 rounded-[2.25rem] p-8 text-center md:flex">
      <motion.img
        src={LOGO_URL}
        alt="Flout"
        referrerPolicy="no-referrer"
        animate={{ y: [0, -10, 0] }}
        transition={{ repeat: Infinity, duration: 4 }}
        className="h-28 w-28 drop-shadow-[0_10px_40px_rgba(20,50,40,0.35)]"
      />
      <h2 className="font-serif text-2xl font-bold">Pick a chat to start flouting</h2>
      <p className="max-w-sm text-muted-foreground">
        Search people on the left, pin your favorites, record voice notes, or drop files into Saved Messages even offline.
      </p>
    </div>
  );
}

export function ChatPane({ id }: { id: string }) {
  const convo = useQuery(conversationQuery(id));
  const msgQuery = useQuery(messagesQuery(id));
  const { data: me } = useSuspenseQuery(meQuery);
  const prefs = usePrefs();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState<File | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [pending, setPending] = useState<ChatMessage[]>([]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIdx, setSearchIdx] = useState(0);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [forwardIds, setForwardIds] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteChat, setConfirmDeleteChat] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [viewerId, setViewerId] = useState<string | null>(null);

  const touch = useRef<{ x: number; y: number } | null>(null);
  const messages = useMemo<ChatMessage[]>(
    () => [...(msgQuery.data?.messages ?? []), ...pending],
    [msgQuery.data?.messages, pending],
  );

  const viewerItems = useMemo<MediaViewerItem[]>(() => {
    const members = new Map((convo.data?.members ?? []).map(mb => [mb.userId, mb.displayName]));
    return messages
      .filter(m => !!(m.localUrl ?? m.fileUrl) && !isVoiceMessage(m) && !m.pending)
      .map(m => ({
        id: m.id,
        url: (m.localUrl ?? m.fileUrl)!,
        name: m.fileName || (m.kind === 'GIF' ? 'animation.gif' : 'Attachment'),
        type: m.fileType || (m.kind === 'GIF' ? 'image/gif' : ''),
        size: m.fileSize ?? null,
        kind: m.kind,
        senderName: m.senderId === me.userId ? 'You' : members.get(m.senderId) ?? 'Member',
        sentAt: m.sentAt,
      }));
  }, [messages, convo.data?.members, me.userId]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter(m => (m.body || m.fileName || '').toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const jumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) {
      toast('Message is outside current view');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    setTimeout(() => setHighlightedId(curr => (curr === messageId ? null : curr)), 1800);
  }, []);

  useEffect(() => {
    if (searchMatches.length > 0) {
      const clamped = Math.min(searchIdx, searchMatches.length - 1);
      if (clamped !== searchIdx) setSearchIdx(clamped);
      jumpToMessage(searchMatches[clamped].id);
    }
  }, [searchIdx, searchMatches, jumpToMessage]);

  const toggleSelect = (msgId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const exitSelect = () => {
    setSelecting(false);
    setSelectedIds(new Set());
  };

  const clearChatMut = useMutation({
    mutationFn: () => clearConversationMessages({ data: { id } }),
    onSuccess: () => {
      playAppSound('delete');
      toast.success('Chat history cleared');
      qc.invalidateQueries({ queryKey: ['messages', id] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setConfirmClear(false);
    },
    onError: e => toast.error(e.message),
  });

  const deleteChatMut = useMutation({
    mutationFn: () => deleteConversation({ data: { id } }),
    onSuccess: () => {
      playAppSound('delete');
      toast.success('Chat deleted');
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setConfirmDeleteChat(false);
      navigate({ to: '/chat', search: {} });
    },
    onError: e => toast.error(e.message),
  });

  const bulkDelMut = useMutation({
    mutationFn: () => bulkDeleteMessages({ data: { ids: [...selectedIds] } }),
    onSuccess: () => {
      playAppSound('delete');
      toast.success('Selected messages deleted');
      qc.invalidateQueries({ queryKey: ['messages', id] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setConfirmBulkDelete(false);
      exitSelect();
    },
    onError: e => toast.error(e.message),
  });

  const unpinMut = useMutation({
    mutationFn: () => pinMessage({ data: { conversationId: id, messageId: null } }),
    onSuccess: () => {
      playAppSound('pin');
      qc.invalidateQueries({ queryKey: ['conversations', 'detail', id] });
      qc.invalidateQueries({ queryKey: ['conversations', 'list'] });
    },
  });

  const pinnedMessage = convo.data?.pinnedMessageId
    ? messages.find(m => m.id === convo.data?.pinnedMessageId)
    : undefined;

  if (convo.isError) {
    return (
      <div className="glass grid h-full w-full place-items-center rounded-[2.25rem] text-muted-foreground">
        Chat not found.
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="glass relative flex h-full w-full flex-col overflow-hidden sm:rounded-[2.25rem]"
      style={wallpaperStyle(prefs)}
      onTouchStart={e => {
        const t = e.touches[0];
        touch.current = t.clientX < 40 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={e => {
        const t = e.changedTouches[0];
        if (touch.current && t.clientX - touch.current.x > 85 && Math.abs(t.clientY - touch.current.y) < 60) {
          navigate({ to: '/chat', search: {} });
        }
        touch.current = null;
      }}
      onDragOver={e => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={e => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={e => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files[0];
        if (f) setDropped(f);
      }}
    >
      <PaneHeader
        data={convo.data}
        meId={me.userId}
        onOpenSearch={() => setSearchOpen(v => !v)}
        onStartSelect={() => setSelecting(true)}
        onClearChat={() => setConfirmClear(true)}
        onDeleteChat={() => setConfirmDeleteChat(true)}
      />

      <AnimatePresence initial={false}>
        {searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-white/10 bg-background/30 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setSearchIdx(0);
                }}
                placeholder="Search in this chat…"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              {searchQuery.trim() && (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {searchMatches.length === 0 ? '0' : `${searchIdx + 1}/${searchMatches.length}`}
                </span>
              )}
              {searchMatches.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous match"
                    onClick={() => setSearchIdx(i => (i - 1 + searchMatches.length) % searchMatches.length)}
                    className="grid h-8 w-8 place-items-center rounded-full hover:bg-primary/10"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next match"
                    onClick={() => setSearchIdx(i => (i + 1) % searchMatches.length)}
                    className="grid h-8 w-8 place-items-center rounded-full hover:bg-primary/10"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="grid h-8 w-8 place-items-center rounded-full hover:bg-primary/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {pinnedMessage && !searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-white/10 bg-background/25 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5 px-3 py-2 sm:px-4">
              <Pin className="h-4 w-4 shrink-0 text-primary" />
              <button
                type="button"
                onClick={() => jumpToMessage(pinnedMessage.id)}
                className="min-w-0 flex-1 text-left"
              >
                <p className="text-[11px] font-semibold text-primary">Pinned message</p>
                <p className="truncate text-xs text-muted-foreground">
                  {pinnedMessage.body || pinnedMessage.fileName || pinnedMessage.kind}
                </p>
              </button>
              <button
                type="button"
                aria-label="Unpin message"
                onClick={() => unpinMut.mutate()}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-primary/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <IncomingCall id={id} meId={me.userId} convo={convo.data} />

      <MessageList
        id={id}
        meId={me.userId}
        convo={convo.data}
        messages={messages}
        peerReadAt={msgQuery.data?.peerReadAt ?? null}
        isLoading={msgQuery.isLoading}
        highlightedId={highlightedId}
        highlightQuery={searchOpen ? searchQuery : undefined}
        selecting={selecting}
        selectedIds={selectedIds}
        onReply={m => {
          setEditing(null);
          setReplyTo(m);
        }}
        onEdit={m => {
          setReplyTo(null);
          setEditing(m);
        }}
        onForward={m => setForwardIds([m.id])}
        onStartSelect={m => {
          setSelecting(true);
          setSelectedIds(new Set([m.id]));
        }}
        onToggleSelect={toggleSelect}
        onJump={jumpToMessage}
        onOpenMedia={msgId => setViewerId(msgId)}
      />

      <AnimatePresence mode="wait">
        {selecting ? (
          <motion.div
            key="select-bar"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-background/35 px-4 py-3 backdrop-blur-xl pb-safe"
          >
            <span className="text-sm font-semibold tabular-nums">{selectedIds.size} selected</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  const text = messages
                    .filter(m => selectedIds.has(m.id) && m.body)
                    .map(m => m.body)
                    .join('\n');
                  if (!text) return toast('No text to copy');
                  navigator.clipboard.writeText(text).then(() => toast.success('Copied selected messages'));
                  exitSelect();
                }}
                className="glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition hover:bg-primary/10 disabled:opacity-40"
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setForwardIds([...selectedIds])}
                className="glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition hover:bg-primary/10 disabled:opacity-40"
              >
                <Forward className="h-3.5 w-3.5" /> Forward
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setConfirmBulkDelete(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-destructive/15 px-3.5 text-xs font-semibold text-destructive transition hover:bg-destructive/25 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="button"
                onClick={exitSelect}
                className="glass grid h-10 w-10 place-items-center rounded-full hover:bg-primary/10"
                aria-label="Cancel selection"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        ) : (
          <Composer
            key="composer"
            id={id}
            meId={me.userId}
            dropped={dropped}
            clearDropped={() => setDropped(null)}
            replyTo={replyTo}
            clearReply={() => setReplyTo(null)}
            editing={editing}
            clearEditing={() => setEditing(null)}
            setPending={setPending}
            members={convo.data?.members ?? []}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm"
          >
            <div className="text-center">
              <UploadCloud className="mx-auto h-10 w-10 text-primary" />
              <p className="mt-2 font-semibold">Drop any file to share</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ForwardDialog
        open={forwardIds.length > 0}
        onOpenChange={open => !open && setForwardIds([])}
        messageIds={forwardIds}
        onDone={() => {
          setForwardIds([]);
          exitSelect();
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear chat history?"
        description="Delete every message in this chat?"
        confirmLabel="Clear history"
        destructive
        busy={clearChatMut.isPending}
        onConfirm={() => clearChatMut.mutate()}
      />

      <ConfirmDialog
        open={confirmDeleteChat}
        onOpenChange={setConfirmDeleteChat}
        title="Delete chat?"
        description="Remove this chat and all messages permanently?"
        confirmLabel="Delete chat"
        destructive
        busy={deleteChatMut.isPending}
        onConfirm={() => deleteChatMut.mutate()}
      />

      <ConfirmDialog
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        title={`Delete ${selectedIds.size} selected?`}
        description="Only your own messages will be deleted."
        confirmLabel="Delete"
        destructive
        busy={bulkDelMut.isPending}
        onConfirm={() => bulkDelMut.mutate()}
      />

      <MediaViewer
        items={viewerItems}
        activeId={viewerId}
        onSelectId={setViewerId}
        onClose={() => setViewerId(null)}
      />
    </motion.div>
  );
}

function PaneHeader({
  data,
  meId,
  onOpenSearch,
  onStartSelect,
  onClearChat,
  onDeleteChat,
}: {
  data?: Convo;
  meId: string;
  onOpenSearch: () => void;
  onStartSelect: () => void;
  onClearChat: () => void;
  onDeleteChat: () => void;
}) {
  useTick();
  const qc = useQueryClient();
  const saved = data && data.kind === 'Direct' && !data.peer;
  const onlineCount = data?.members.filter(m => m.online && m.userId !== meId).length ?? 0;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['conversations'] });
    qc.invalidateQueries({ queryKey: ['profiles', 'pinned'] });
  };

  const pinChat = useMutation({
    mutationFn: () => togglePinConversation({ data: { id: data!.id } }),
    onSuccess: res => {
      playAppSound('pin');
      toast.success(res.pinned ? 'Chat pinned' : 'Chat unpinned');
      invalidate();
    },
  });

  const muteChat = useMutation({
    mutationFn: () => toggleMuteConversation({ data: { id: data!.id } }),
    onSuccess: res => {
      toast.success(res.muted ? 'Chat muted' : 'Chat unmuted');
      invalidate();
    },
  });

  const archiveChat = useMutation({
    mutationFn: () => toggleArchiveConversation({ data: { id: data!.id } }),
    onSuccess: res => {
      toast.success(res.archived ? 'Chat archived' : 'Unarchived');
      invalidate();
    },
  });

  const pinContact = useMutation({
    mutationFn: () => togglePinContact({ data: { userId: data!.peer!.userId } }),
    onSuccess: res => {
      playAppSound('pin');
      toast.success(res.pinned ? 'Contact pinned' : 'Contact unpinned');
      invalidate();
    },
  });

  return (
    <div className="flex items-center gap-2 border-b border-white/10 bg-background/20 p-2.5 pt-safe backdrop-blur-xl sm:gap-3 sm:p-4">
      <Link
        to="/chat"
        search={{}}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:bg-primary/10 md:hidden"
        aria-label="Back"
      >
        <ArrowLeft className="h-5 w-5" />
      </Link>
      {!data ? (
        <div className="h-11 w-40 animate-pulse rounded-xl bg-muted" />
      ) : saved ? (
        <span className="btn-glow grid h-11 w-11 shrink-0 place-items-center rounded-full">
          <Bookmark className="h-5 w-5" />
        </span>
      ) : data.kind === 'Group' ? (
        <Avatar name={data.title} seed={data.id} group />
      ) : (
        <Avatar name={data.title} seed={data.peer!.userId} src={data.peer!.avatarUrl} online={data.peer!.online} />
      )}
      {data && (
        <MaybeProfile data={data}>
          <button type="button" className="min-w-0 flex-1 text-left">
            <p
              className="flex items-center gap-1.5 truncate font-serif font-semibold"
              style={data.peer?.nameColor ? { color: data.peer.nameColor } : undefined}
            >
              <span className="truncate">{data.title}</span>
              {data.muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              {data.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-primary" />}
            </p>
            <AnimatePresence mode="wait">
              <motion.p
                key={data.peer ? presenceLabel(data.peer) : onlineCount}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={cn('truncate text-xs', data.peer?.online ? 'text-emerald-500' : 'text-muted-foreground')}
              >
                {saved
                  ? 'Only you can see this'
                  : data.peer
                    ? presenceLabel(data.peer)
                    : `${data.members.length} members · ${onlineCount} online`}
              </motion.p>
            </AnimatePresence>
          </button>
        </MaybeProfile>
      )}
      {data && (
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          {!saved && (
            <>
              <button
                type="button"
                aria-label="Voice call"
                onClick={() =>
                  openCall({
                    role: 'caller',
                    mode: 'audio',
                    conversationId: data.id,
                    title: data.title,
                    avatarUrl: data.peer?.avatarUrl ?? null,
                    seed: data.peer?.userId ?? data.id,
                  })
                }
                className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-primary/10 active:scale-90"
              >
                <Phone className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Video call"
                onClick={() =>
                  openCall({
                    role: 'caller',
                    mode: 'video',
                    conversationId: data.id,
                    title: data.title,
                    avatarUrl: data.peer?.avatarUrl ?? null,
                    seed: data.peer?.userId ?? data.id,
                  })
                }
                className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-primary/10 active:scale-90"
              >
                <Video className="h-5 w-5" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Search messages"
            onClick={onOpenSearch}
            className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-primary/10 active:scale-90"
          >
            <Search className="h-5 w-5" />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Chat options"
                className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-primary/10"
              >
                <MoreVertical className="h-5 w-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass glass-strong min-w-[200px] rounded-2xl border-0">
              <DropdownMenuItem onClick={() => pinChat.mutate()}>
                {data.pinned ? <PinOff className="mr-2 h-4 w-4" /> : <Pin className="mr-2 h-4 w-4" />}
                {data.pinned ? 'Unpin chat' : 'Pin chat'}
              </DropdownMenuItem>
              {data.peer && (
                <DropdownMenuItem onClick={() => pinContact.mutate()}>
                  <Star className={cn('mr-2 h-4 w-4', data.contactPinned && 'fill-amber-400 text-amber-400')} />
                  {data.contactPinned ? 'Unpin contact' : 'Pin contact'}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => muteChat.mutate()}>
                {data.muted ? <Bell className="mr-2 h-4 w-4" /> : <BellOff className="mr-2 h-4 w-4" />}
                {data.muted ? 'Unmute notifications' : 'Mute notifications'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => archiveChat.mutate()}>
                {data.archived ? <ArchiveRestore className="mr-2 h-4 w-4" /> : <Archive className="mr-2 h-4 w-4" />}
                {data.archived ? 'Unarchive chat' : 'Archive chat'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onStartSelect}>
                <CheckSquare className="mr-2 h-4 w-4" /> Select messages
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onClearChat}>
                <Eraser className="mr-2 h-4 w-4" /> Clear chat history
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDeleteChat} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" /> Delete chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}

function MaybeProfile({ data, children }: { data: Convo; children: React.ReactElement }) {
  return data.peer ? (
    <ProfileSheet
      p={data.peer}
      conversationId={data.id}
      contactPinned={data.contactPinned}
      muted={data.muted}
      pinnedMessageId={data.pinnedMessageId}
    >
      {children}
    </ProfileSheet>
  ) : (
    children
  );
}

function IncomingCall({ id, meId, convo }: { id: string; meId: string; convo?: Convo }) {
  const { data } = useQuery(messagesQuery(id));
  useTick();
  const ring = data?.messages
    .filter(
      m =>
        m.kind === 'Call' &&
        m.senderId !== meId &&
        !handledCalls.has(m.id) &&
        (!m.callData || m.callData.status === 'ringing') &&
        Date.now() - new Date(m.sentAt).getTime() < 45_000,
    )
    .at(-1);

  useEffect(() => {
    if (!ring) return;
    playAppSound('ring-in');
    const t = setInterval(() => playAppSound('ring-in'), 2200);
    return () => clearInterval(t);
  }, [ring]);

  if (!ring || !convo) return null;
  const caller = convo.members.find(m => m.userId === ring.senderId);
  const mode = ring.body === 'video' ? 'video' : 'audio';
  const accept = () =>
    openCall({
      role: 'callee',
      mode,
      conversationId: id,
      messageId: ring.id,
      title: caller?.displayName ?? convo.title,
      avatarUrl: caller?.avatarUrl ?? null,
      seed: ring.senderId,
    });
  const decline = () => {
    handledCalls.add(ring.id);
    playAppSound('call-end');
    updateCall({ data: { id: ring.id, status: 'declined' } }).catch(() => {});
  };

  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="glass glass-strong absolute inset-x-3 top-20 z-20 flex items-center gap-3 rounded-3xl p-3 shadow-xl"
    >
      <Avatar name={caller?.displayName ?? convo.title} seed={ring.senderId} src={caller?.avatarUrl ?? null} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{caller?.displayName ?? convo.title}</p>
        <p className="text-xs text-muted-foreground">Incoming {mode === 'video' ? 'video' : 'voice'} call…</p>
      </div>
      <button
        type="button"
        onClick={decline}
        aria-label="Decline"
        className="grid h-11 w-11 place-items-center rounded-full bg-red-500 text-white active:scale-90"
      >
        <PhoneOff className="h-5 w-5" />
      </button>
      <motion.button
        type="button"
        animate={{ rotate: [0, -12, 12, 0] }}
        transition={{ repeat: Infinity, duration: 0.8 }}
        onClick={accept}
        aria-label="Accept"
        className="grid h-11 w-11 place-items-center rounded-full bg-emerald-500 text-white active:scale-90"
      >
        {mode === 'video' ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
      </motion.button>
    </motion.div>
  );
}

function MessageList({
  id,
  meId,
  convo,
  messages,
  peerReadAt,
  isLoading,
  highlightedId,
  highlightQuery,
  selecting,
  selectedIds,
  onReply,
  onEdit,
  onForward,
  onStartSelect,
  onToggleSelect,
  onJump,
  onOpenMedia,
}: {
  id: string;
  meId: string;
  convo?: Convo;
  messages: ChatMessage[];
  peerReadAt: string | null;
  isLoading: boolean;
  highlightedId: string | null;
  highlightQuery?: string;
  selecting: boolean;
  selectedIds: Set<string>;
  onReply: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onForward: (m: ChatMessage) => void;
  onStartSelect: (m: ChatMessage) => void;
  onToggleSelect: (msgId: string) => void;
  onJump: (msgId: string) => void;
  onOpenMedia: (msgId: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const names = new Map((convo?.members ?? []).map(m => [m.userId, m]));
  const byId = new Map(messages.map(m => [m.id, m]));

  useEffect(() => {
    const ids = new Set(messages.filter(m => !m.pending).map(m => m.id));
    if (seen.current) {
      const fresh = messages.filter(m => !m.pending && !seen.current!.has(m.id) && m.senderId !== meId);
      if (fresh.length) {
        if (!convo?.muted) playAppSound('receive');
        const last = fresh[fresh.length - 1];
        if (!convo?.muted) {
          notify(names.get(last.senderId)?.displayName ?? 'Flout', last.body || 'Sent an attachment');
        }
      }
    }
    seen.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  useEffect(() => {
    if (atBottom) scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={e => {
          const el = e.currentTarget;
          setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120);
        }}
        className="h-full overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6"
      >
        {isLoading && (
          <div className="grid h-full place-items-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}
        {!isLoading && messages.length === 0 && (
          <p className="mt-16 text-center text-sm text-muted-foreground">
            No messages yet — say hi, record a voice note, send a sticker or share a file ✨
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const day = new Date(m.sentAt).toDateString();
          const prevDay = prev ? new Date(prev.sentAt).toDateString() : null;
          const showDivider = day !== prevDay;
          const grouped =
            !showDivider &&
            !!prev &&
            prev.senderId === m.senderId &&
            new Date(m.sentAt).getTime() - new Date(prev.sentAt).getTime() < 5 * 60_000;
          const r = m.replyTo ? byId.get(m.replyTo) : null;

          return (
            <div key={m.id}>
              {showDivider && (
                <div className="my-3 flex justify-center">
                  <span className="glass rounded-full px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                    {dateDividerLabel(m.sentAt)}
                  </span>
                </div>
              )}
              <MessageBubble
                m={m}
                mine={m.senderId === meId}
                meId={meId}
                grouped={grouped}
                isPinned={convo?.pinnedMessageId === m.id}
                highlighted={highlightedId === m.id}
                highlightQuery={highlightQuery}
                selecting={selecting}
                selected={selectedIds.has(m.id)}
                peerTitle={convo?.title ?? 'Chat'}
                peerAvatarUrl={convo?.peer?.avatarUrl ?? null}
                peerSeed={convo?.peer?.userId ?? convo?.id ?? id}
                sender={
                  convo?.kind === 'Group' && prev?.senderId !== m.senderId && m.senderId !== meId
                    ? names.get(m.senderId)
                    : undefined
                }
                replied={
                  r
                    ? {
                        body: r.body || r.fileName || r.kind,
                        name: r.senderId === meId ? 'You' : names.get(r.senderId)?.displayName ?? 'Message',
                        fileUrl: r.localUrl ?? r.fileUrl,
                        fileType: r.fileType,
                        fileName: r.fileName,
                        kind: r.kind,
                      }
                    : null
                }
                read={!!peerReadAt && peerReadAt >= m.sentAt}
                conversationId={id}
                onReply={() => onReply(m)}
                onEdit={() => onEdit(m)}
                onForward={() => onForward(m)}
                onStartSelect={() => onStartSelect(m)}
                onToggleSelect={() => onToggleSelect(m.id)}
                onJumpToReply={r ? () => onJump(r.id) : undefined}
                onOpenMedia={onOpenMedia}
              />
            </div>
          );
        })}
      </div>
      <AnimatePresence>
        {!atBottom && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })}
            className="glass glass-strong absolute bottom-3 right-4 grid h-10 w-10 place-items-center rounded-full shadow-lg"
            aria-label="Scroll to latest"
          >
            <ArrowDown className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function Composer({
  id,
  meId,
  dropped,
  clearDropped,
  replyTo,
  clearReply,
  editing,
  clearEditing,
  setPending,
  members,
}: {
  id: string;
  meId: string;
  dropped: File | null;
  clearDropped: () => void;
  replyTo: ChatMessage | null;
  clearReply: () => void;
  editing: ChatMessage | null;
  clearEditing: () => void;
  setPending: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  members: { userId: string; displayName: string }[];
}) {
  const prefs = usePrefs();
  const [text, setText] = useState(() => getDraft(id));
  const [file, setFile] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);
  const cancelRecRef = useRef(false);
  const { upload } = useUpload();
  const qc = useQueryClient();

  useEffect(() => {
    setDraft(id, text);
  }, [id, text]);

  useEffect(() => {
    if (dropped) {
      setFile(dropped);
      clearDropped();
    }
  }, [dropped, clearDropped]);

  useEffect(() => {
    if (editing) {
      setText(editing.body);
      textRef.current?.focus();
    }
  }, [editing]);

  useEffect(() => {
    if (replyTo) textRef.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const send = useMutation({
    mutationFn: async ({ draft, tempId }: { draft: Draft; tempId: string }) => {
      let attached;
      if (draft.file) {
        const { url } = await upload(draft.file, pct => {
          setPending(p => p.map(m => (m.id === tempId ? { ...m, uploadProgress: pct } : m)));
        });
        setPending(p => p.map(m => (m.id === tempId ? { ...m, uploadProgress: 100 } : m)));
        attached = {
          url,
          name: draft.file.name,
          size: draft.file.size,
          type: draft.file.type || 'application/octet-stream',
        };
      } else if (draft.gifUrl) {
        attached = { url: draft.gifUrl, name: 'animation.gif', size: 0, type: 'image/gif' };
      }
      return sendMessage({
        data: {
          conversationId: id,
          body: draft.body,
          kind: draft.kind,
          replyTo: draft.replyTo,
          durationSec: draft.durationSec,
          file: attached,
        },
      });
    },
    onSuccess: async (res, { tempId }) => {
      if (res.offlineQueued) {
        toast('Saved offline — will sync automatically');
      }
      qc.invalidateQueries({ queryKey: ['conversations'] });
      await qc.invalidateQueries({ queryKey: ['messages', id] });
      setPending(p => p.filter(m => m.id !== tempId));
    },
    onError: (e, { tempId }) => {
      setPending(p => p.filter(m => m.id !== tempId));
      toast.error(e.message || 'Could not send');
    },
  });

  const edit = useMutation({
    mutationFn: (body: string) => editMessage({ data: { id: editing!.id, body } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', id] }),
    onError: e => toast.error(e.message),
  });

  const dispatch = (draft: Draft) => {
    const tempId = `temp-${crypto.randomUUID()}`;
    const localUrl = draft.file ? URL.createObjectURL(draft.file) : undefined;
    setPending(p => [
      ...p,
      {
        id: tempId,
        body: draft.body,
        senderId: meId,
        kind: draft.kind,
        replyTo: draft.replyTo ?? null,
        forwardedFrom: null,
        durationSec: draft.durationSec ?? null,
        callData: null,
        reactions: {},
        edited: false,
        offlineQueued: typeof navigator !== 'undefined' && !navigator.onLine,
        sentAt: new Date().toISOString(),
        fileUrl: draft.gifUrl ?? (draft.file ? localUrl! : null),
        fileName: draft.file?.name ?? null,
        fileSize: draft.file?.size ?? null,
        fileType: draft.file?.type ?? (draft.gifUrl ? 'image/gif' : null),
        pending: true,
        localUrl,
        uploadProgress: draft.file ? 0 : undefined,
      },
    ]);
    playAppSound('send');
    send.mutate({ draft, tempId });
    clearReply();
  };

  const submit = () => {
    if (editing) {
      if (text.trim() && text.trim() !== editing.body) edit.mutate(text.trim());
      setText('');
      clearEditing();
      return;
    }
    if (!text.trim() && !file) return;
    const isGifFile = !!file && (file.type === 'image/gif' || /\.gif$/i.test(file.name));
    dispatch({
      body: text,
      kind: isGifFile ? 'GIF' : file ? 'File' : 'Text',
      file: file ?? undefined,
      replyTo: replyTo?.id,
    });
    setText('');
    setDraft(id, '');
    setFile(null);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Voice recording is not supported in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelRecRef.current = false;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find(t => MediaRecorder.isTypeSupported(t))
          : undefined;
      const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);

      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setRecordSec(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setRecordSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 250);

      recorder.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        stream.getTracks().forEach(t => t.stop());
        streamRef.current = null;
        const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        setRecording(false);
        setRecordSec(0);
        if (cancelRecRef.current) return;
        if (chunksRef.current.length === 0) {
          toast.error('No audio was captured — please try recording again');
          return;
        }
        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const voiceFile = new File([blob], `voice-${Date.now()}.${ext}`, { type: mime });
        dispatch({ body: '', kind: 'Voice', file: voiceFile, durationSec: elapsed, replyTo: replyTo?.id });
      };
      recorder.start(250);
    } catch {
      toast.error('Microphone permission denied or unavailable');
    }
  };

  const stopRecording = (cancel: boolean) => {
    cancelRecRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
      setRecording(false);
      setRecordSec(0);
    }
  };

  const replyName = replyTo
    ? replyTo.senderId === meId
      ? 'You'
      : members.find(m => m.userId === replyTo.senderId)?.displayName ?? 'Message'
    : '';

  return (
    <div className="border-t border-white/10 bg-background/20 p-2.5 pb-safe backdrop-blur-xl sm:p-3">
      <AnimatePresence>
        {(replyTo || editing) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-2 flex items-center gap-3 rounded-2xl bg-primary/10 px-3 py-2">
              {editing ? <Pencil className="h-4 w-4 shrink-0 text-primary" /> : <Reply className="h-4 w-4 shrink-0 text-primary" />}
              {!editing && replyTo && (
                <ReplyThumb
                  fileUrl={replyTo.localUrl ?? replyTo.fileUrl}
                  fileType={replyTo.fileType}
                  fileName={replyTo.fileName}
                  kind={replyTo.kind}
                />
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-primary">{editing ? 'Editing message' : `Replying to ${replyName}`}</p>
                <p className="truncate text-muted-foreground">
                  {(editing ?? replyTo)!.body || (editing ?? replyTo)!.fileName || (editing ?? replyTo)!.kind}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearReply();
                  if (editing) {
                    clearEditing();
                    setText('');
                  }
                }}
                aria-label="Cancel"
                className="p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
        {file && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass mb-2 flex items-center gap-3 rounded-2xl p-2 pl-3"
          >
            {file.type.startsWith('image/') ? (
              <img src={URL.createObjectURL(file)} alt="" className="h-10 w-10 rounded-lg object-cover" />
            ) : (
              <Paperclip className="h-4 w-4 text-primary" />
            )}
            <span className="min-w-0 flex-1 truncate text-sm">
              {file.name} <span className="text-muted-foreground">· {formatBytes(file.size)}</span>
            </span>
            <button type="button" onClick={() => setFile(null)} aria-label="Remove file" className="p-1">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {recording ? (
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => stopRecording(true)}
            aria-label="Cancel recording"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-destructive/15 text-destructive transition active:scale-90"
          >
            <Trash2 className="h-5 w-5" />
          </button>
          <div className="glass flex min-h-[44px] flex-1 items-center gap-2.5 rounded-full px-4">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            <span className="text-sm font-semibold tabular-nums">{formatDuration(recordSec)}</span>
            <span className="truncate text-xs text-muted-foreground">Recording voice message…</span>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => stopRecording(false)}
            aria-label="Send voice message"
            className="btn-glow grid h-11 w-11 shrink-0 place-items-center rounded-full"
          >
            <Send className="h-5 w-5" />
          </motion.button>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={e => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
          <MediaPicker
            onEmoji={e => setText(t => t + e)}
            onSticker={s => dispatch({ body: s, kind: 'Sticker', replyTo: replyTo?.id })}
            onGif={g => dispatch({ body: '', kind: 'GIF', gifUrl: g.url, replyTo: replyTo?.id })}
            onGifFile={gifFile => dispatch({ body: '', kind: 'GIF', file: gifFile, replyTo: replyTo?.id })}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full transition hover:scale-105 active:scale-95"
            aria-label="Attach any file"
          >
            <Paperclip className="h-5 w-5" />
          </button>
          <textarea
            ref={textRef}
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && (prefs.enterToSend || e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                submit();
              }
              if (e.key === 'Escape') {
                clearReply();
                clearEditing();
              }
            }}
            rows={1}
            placeholder="Write a message…"
            className="glass max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-3xl px-4 py-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          {text.trim() || file || editing ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.85, rotate: -12 }}
              onClick={submit}
              className="btn-glow grid h-11 w-11 shrink-0 place-items-center rounded-full transition"
              aria-label="Send"
            >
              {editing ? <Pencil className="h-5 w-5" /> : <Send className="h-5 w-5" />}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={startRecording}
              className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full transition hover:bg-primary/15"
              aria-label="Record voice message"
            >
              <Mic className="h-5 w-5" />
            </motion.button>
          )}
        </div>
      )}
    </div>
  );
}
