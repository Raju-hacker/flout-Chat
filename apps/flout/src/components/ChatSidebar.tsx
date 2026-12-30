import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Bookmark,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Eraser,
  MailOpen,
  MoreVertical,
  Pin,
  PinOff,
  Search,
  Settings,
  ShieldAlert,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useDebounce } from 'use-debounce';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@project/components/ui/dropdown-menu';
import { cn } from '@project/components/lib/utils';
import { Avatar, Logo, ThemeToggle } from './Brand';
import { NewGroupDialog } from './NewGroupDialog';
import { ConfirmDialog } from './ChatDialogs';
import { useTick } from '../lib/hooks';
import {
  clearConversationMessages,
  deleteConversation,
  markConversationRead,
  markConversationUnread,
  startDirect,
  toggleArchiveConversation,
  toggleMuteConversation,
  togglePinContact,
  togglePinConversation,
} from '../lib/flout.functions';
import { getDraft, usePrefs } from '../lib/prefs';
import {
  conversationsQuery,
  meQuery,
  peopleQuery,
  pinnedContactsQuery,
  presenceLabel,
  securityQuery,
  shortTime,
  type ConversationSummary,
} from '../lib/queries';
import { playAppSound } from '../lib/sounds';

export function ChatSidebar({ activeId }: { activeId?: string }) {
  const [q, setQ] = useState('');
  const [debounced] = useDebounce(q, 300);
  return (
    <div className="glass flex h-full w-full flex-col overflow-hidden sm:rounded-[2.25rem]">
      <SidebarHeader />
      <div className="px-4 pb-2.5">
        <div className="glass flex min-h-[44px] items-center gap-2 rounded-2xl px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search people or chats…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Clear" className="p-1">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {q.trim() ? (
          <PeopleResults q={debounced} onDone={() => setQ('')} />
        ) : (
          <ConversationList activeId={activeId} />
        )}
      </div>
    </div>
  );
}

function SidebarHeader() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: events } = useQuery(securityQuery);
  const unread = events?.filter(e => !e.read).length ?? 0;
  return (
    <div className="flex items-center justify-between gap-2 p-4 pb-3">
      <Logo size={30} />
      <div className="flex items-center gap-2">
        <NewGroupDialog />
        <ThemeToggle />
        <Link
          to="/settings"
          className="glass relative grid h-10 w-10 place-items-center rounded-full transition hover:scale-105"
          aria-label="Settings"
        >
          {me.avatarUrl ? (
            <Avatar name={me.displayName} seed={me.userId} src={me.avatarUrl} size={36} />
          ) : (
            <Settings className="h-4 w-4" />
          )}
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              <ShieldAlert className="h-3 w-3" />
            </span>
          )}
        </Link>
      </div>
    </div>
  );
}

function useOpenDirect(onDone?: () => void) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => startDirect({ data: { userId } }),
    onSuccess: async ({ id }) => {
      await qc.invalidateQueries({ queryKey: ['conversations'] });
      onDone?.();
      navigate({ to: '/chat', search: { c: id } });
    },
    onError: e => toast.error(e.message),
  });
}

function PinnedContactsStrip() {
  const { data: pinned = [] } = useQuery(pinnedContactsQuery);
  const open = useOpenDirect();
  const qc = useQueryClient();
  const unpin = useMutation({
    mutationFn: (userId: string) => togglePinContact({ data: { userId } }),
    onSuccess: () => {
      playAppSound('pin');
      qc.invalidateQueries({ queryKey: ['profiles', 'pinned'] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  if (pinned.length === 0) return null;

  return (
    <div className="mb-2 px-1">
      <p className="mb-1.5 flex items-center gap-1 px-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <Star className="h-3 w-3 text-amber-400" /> Pinned Contacts
      </p>
      <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-1 pb-1">
        {pinned.map(p => (
          <div key={p.userId} className="group relative flex w-14 shrink-0 flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => open.mutate(p.userId)}
              className="rounded-full transition hover:scale-105 active:scale-95"
              title={`Chat with ${p.displayName}`}
            >
              <Avatar name={p.displayName} seed={p.userId} src={p.avatarUrl} online={p.online} size={46} />
            </button>
            <button
              type="button"
              onClick={() => unpin.mutate(p.userId)}
              aria-label={`Unpin ${p.displayName}`}
              className="absolute -right-0.5 -top-0.5 grid h-5 w-5 place-items-center rounded-full bg-background/85 text-muted-foreground opacity-0 shadow transition group-hover:opacity-100 hover:text-destructive"
            >
              <X className="h-3 w-3" />
            </button>
            <span className="w-full truncate text-center text-[11px] font-medium">
              {p.displayName.split(' ')[0]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConversationRow({
  c,
  active,
  compact,
  index,
  onClearRequest,
  onDeleteRequest,
}: {
  c: ConversationSummary;
  active: boolean;
  compact: boolean;
  index: number;
  onClearRequest: (c: ConversationSummary) => void;
  onDeleteRequest: (c: ConversationSummary) => void;
}) {
  const qc = useQueryClient();
  const draft = getDraft(c.id);
  const x = useMotionValue(0);
  const pinHintOpacity = useTransform(x, [0, 35, 72], [0, 0.5, 1]);
  const archiveHintOpacity = useTransform(x, [-72, -35, 0], [1, 0.5, 0]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['conversations'] });
    qc.invalidateQueries({ queryKey: ['profiles', 'pinned'] });
  };

  const pinChat = useMutation({
    mutationFn: () => togglePinConversation({ data: { id: c.id } }),
    onSuccess: res => {
      playAppSound('pin');
      toast.success(res.pinned ? 'Chat pinned' : 'Chat unpinned');
      invalidate();
    },
  });

  const muteChat = useMutation({
    mutationFn: () => toggleMuteConversation({ data: { id: c.id } }),
    onSuccess: res => {
      toast.success(res.muted ? 'Chat muted' : 'Chat unmuted');
      invalidate();
    },
  });

  const archiveChat = useMutation({
    mutationFn: () => toggleArchiveConversation({ data: { id: c.id } }),
    onSuccess: res => {
      toast.success(res.archived ? 'Chat archived' : 'Moved back to chats');
      invalidate();
    },
  });

  const toggleRead = useMutation({
    mutationFn: () => (c.unread > 0 ? markConversationRead({ data: { id: c.id } }) : markConversationUnread({ data: { id: c.id } })),
    onSuccess: () => invalidate(),
  });

  const pinContact = useMutation({
    mutationFn: () => togglePinContact({ data: { userId: c.peer!.userId } }),
    onSuccess: res => {
      playAppSound('pin');
      toast.success(res.pinned ? 'Contact pinned' : 'Contact unpinned');
      invalidate();
    },
  });

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.025 }}
      className="relative overflow-hidden rounded-2xl"
    >
      <motion.div
        style={{ opacity: pinHintOpacity }}
        className="pointer-events-none absolute inset-y-0 left-0 flex w-24 items-center pl-4 text-primary"
      >
        {c.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
      </motion.div>
      <motion.div
        style={{ opacity: archiveHintOpacity }}
        className="pointer-events-none absolute inset-y-0 right-0 flex w-24 items-center justify-end pr-4 text-amber-500"
      >
        {c.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
      </motion.div>

      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.4, right: 0.4 }}
        dragSnapToOrigin
        style={{ x }}
        onDragEnd={(_, info) => {
          if (info.offset.x > 68) pinChat.mutate();
          else if (info.offset.x < -68) archiveChat.mutate();
        }}
        className="group relative flex touch-pan-y items-center gap-1 rounded-2xl"
      >
        <Link
          to="/chat"
          search={{ c: c.id }}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-3 rounded-2xl transition hover:bg-primary/10 active:scale-[0.99]',
            compact ? 'px-2.5 py-2' : 'p-3',
            active && 'bg-primary/15 ring-1 ring-primary/30',
          )}
        >
          {c.memberCount === 1 ? (
            <span className={cn('btn-glow grid shrink-0 place-items-center rounded-full', compact ? 'h-9 w-9' : 'h-11 w-11')}>
              <Bookmark className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
            </span>
          ) : c.kind === 'Group' ? (
            <Avatar name={c.title} seed={c.id} group size={compact ? 38 : 44} />
          ) : (
            <Avatar
              name={c.title}
              seed={c.peer?.userId ?? c.id}
              src={c.peer?.avatarUrl}
              online={c.peer?.online ?? false}
              size={compact ? 38 : 44}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className={cn('flex min-w-0 items-center gap-1 truncate font-semibold', compact && 'text-sm')}>
                <span className="truncate">{c.title}</span>
                {c.muted && <BellOff className="h-3 w-3 shrink-0 text-muted-foreground" />}
                {c.pinned && <Pin className="h-3 w-3 shrink-0 text-primary" />}
              </p>
              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                {shortTime(c.lastMessageAt)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p className={cn('min-w-0 flex-1 truncate text-muted-foreground', compact ? 'text-xs' : 'text-sm')}>
                {draft && !active ? (
                  <>
                    <span className="font-semibold text-rose-500">Draft: </span>
                    {draft}
                  </>
                ) : (
                  <>
                    {c.kind === 'Group' && <Users className="mr-1 inline h-3 w-3" />}
                    {c.preview || (c.peer ? presenceLabel(c.peer) : 'Say hello 👋')}
                  </>
                )}
              </p>
              {c.unread > 0 && !active && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className={cn(
                    'grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                    c.muted ? 'bg-muted-foreground/30 text-foreground' : 'btn-glow',
                  )}
                >
                  {c.unread > 99 ? '99+' : c.unread}
                </motion.span>
              )}
            </div>
          </div>
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Options for ${c.title}`}
              className="mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="glass glass-strong min-w-[190px] rounded-2xl border-0">
            <DropdownMenuItem onClick={() => pinChat.mutate()}>
              {c.pinned ? <PinOff className="mr-2 h-4 w-4" /> : <Pin className="mr-2 h-4 w-4" />}
              {c.pinned ? 'Unpin chat' : 'Pin chat'}
            </DropdownMenuItem>
            {c.peer && (
              <DropdownMenuItem onClick={() => pinContact.mutate()}>
                <Star className={cn('mr-2 h-4 w-4', c.contactPinned && 'fill-amber-400 text-amber-400')} />
                {c.contactPinned ? 'Unpin contact' : 'Pin contact'}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => muteChat.mutate()}>
              {c.muted ? <Bell className="mr-2 h-4 w-4" /> : <BellOff className="mr-2 h-4 w-4" />}
              {c.muted ? 'Unmute' : 'Mute'}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => toggleRead.mutate()}>
              {c.unread > 0 ? <CheckCheck className="mr-2 h-4 w-4" /> : <MailOpen className="mr-2 h-4 w-4" />}
              {c.unread > 0 ? 'Mark as read' : 'Mark as unread'}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => archiveChat.mutate()}>
              {c.archived ? <ArchiveRestore className="mr-2 h-4 w-4" /> : <Archive className="mr-2 h-4 w-4" />}
              {c.archived ? 'Unarchive' : 'Archive'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onClearRequest(c)}>
              <Eraser className="mr-2 h-4 w-4" /> Clear history
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDeleteRequest(c)} className="text-destructive focus:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete chat
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </motion.div>
    </motion.div>
  );
}

function ConversationList({ activeId }: { activeId?: string }) {
  useTick();
  const { data } = useSuspenseQuery(conversationsQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const open = useOpenDirect();
  const prefs = usePrefs();
  const [folder, setFolder] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [clearTarget, setClearTarget] = useState<ConversationSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConversationSummary | null>(null);

  const clearMut = useMutation({
    mutationFn: (id: string) => clearConversationMessages({ data: { id } }),
    onSuccess: (_r, id) => {
      playAppSound('delete');
      toast.success('Chat history cleared');
      qc.invalidateQueries({ queryKey: ['messages', id] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      setClearTarget(null);
    },
    onError: e => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteConversation({ data: { id } }),
    onSuccess: (_r, id) => {
      playAppSound('delete');
      toast.success('Chat deleted');
      qc.invalidateQueries({ queryKey: ['conversations'] });
      if (activeId === id) navigate({ to: '/chat', search: {} });
      setDeleteTarget(null);
    },
    onError: e => toast.error(e.message),
  });

  const archived = data.filter(c => c.archived);
  const main = data.filter(c => !c.archived);
  const hasSaved = data.some(c => c.kind === 'Direct' && c.memberCount === 1);

  const folderTabs = ['All', ...prefs.folders];
  const countFor = (f: string) => {
    if (f === 'Unread') return main.filter(c => c.unread > 0).length;
    if (f === 'Pinned') return main.filter(c => c.pinned).length;
    if (f === 'Groups') return main.filter(c => c.kind === 'Group').length;
    if (f === 'Personal') return main.filter(c => c.kind === 'Direct').length;
    return main.length;
  };

  const shown = main.filter(c =>
    folder === 'Unread'
      ? c.unread > 0
      : folder === 'Personal'
        ? c.kind === 'Direct'
        : folder === 'Groups'
          ? c.kind === 'Group'
          : folder === 'Pinned'
            ? c.pinned
            : true,
  );

  return (
    <div className="space-y-1">
      <PinnedContactsStrip />

      {prefs.folders.length > 0 && (
        <div className="no-scrollbar mb-1.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {folderTabs.map(f => {
            const count = countFor(f);
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFolder(f)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95',
                  folder === f
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-primary/10 hover:bg-primary/20',
                )}
              >
                {f}
                {f !== 'All' && count > 0 && (
                  <span className="ml-1 tabular-nums opacity-80">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {!hasSaved && (
        <button
          type="button"
          onClick={() => open.mutate(me.userId)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-primary/10 active:scale-[0.99]"
        >
          <span className="btn-glow grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <Bookmark className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold">Saved Messages</p>
            <p className="text-xs text-muted-foreground">Your private cloud for notes & files</p>
          </div>
        </button>
      )}

      {archived.length > 0 && (
        <div className="px-1">
          <button
            type="button"
            onClick={() => setShowArchived(v => !v)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl bg-primary/5 px-3 py-2 text-left text-sm font-semibold transition hover:bg-primary/10"
          >
            <Archive className="h-4 w-4 text-muted-foreground" />
            <span className="flex-1">Archived Chats</span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] tabular-nums">
              {archived.length}
            </span>
            {showArchived ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
          <AnimatePresence initial={false}>
            {showArchived && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden pt-1"
              >
                <div className="space-y-0.5 border-b border-white/10 pb-2">
                  {archived.map((c, i) => (
                    <ConversationRow
                      key={c.id}
                      c={c}
                      active={activeId === c.id}
                      compact={prefs.compactList}
                      index={i}
                      onClearRequest={setClearTarget}
                      onDeleteRequest={setDeleteTarget}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {data.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No chats yet. Search for someone above to start talking.
        </p>
      )}
      {data.length > 0 && shown.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No chats in “{folder}”.
        </p>
      )}

      {shown.map((c, i) => (
        <ConversationRow
          key={c.id}
          c={c}
          active={activeId === c.id}
          compact={prefs.compactList}
          index={i}
          onClearRequest={setClearTarget}
          onDeleteRequest={setDeleteTarget}
        />
      ))}

      <ConfirmDialog
        open={!!clearTarget}
        onOpenChange={open => !open && setClearTarget(null)}
        title="Clear chat history?"
        description={`This deletes all messages inside “${clearTarget?.title ?? ''}” on this device.`}
        confirmLabel="Clear history"
        destructive
        busy={clearMut.isPending}
        onConfirm={() => clearTarget && clearMut.mutate(clearTarget.id)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={open => !open && setDeleteTarget(null)}
        title="Delete chat?"
        description={`Remove “${deleteTarget?.title ?? ''}” and all of its messages? This cannot be undone.`}
        confirmLabel="Delete chat"
        destructive
        busy={deleteMut.isPending}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function PeopleResults({ q, onDone }: { q: string; onDone: () => void }) {
  const { data, isLoading } = useQuery(peopleQuery(q));
  const open = useOpenDirect(onDone);
  if (isLoading) return <p className="p-4 text-sm text-muted-foreground">Searching…</p>;
  if (!data?.length) return <p className="p-4 text-sm text-muted-foreground">No one found for “{q}”.</p>;
  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        People
      </p>
      {data.map(p => (
        <button
          key={p.userId}
          type="button"
          disabled={open.isPending}
          onClick={() => open.mutate(p.userId)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-primary/10 active:scale-[0.99]"
        >
          <Avatar name={p.displayName} seed={p.userId} src={p.avatarUrl} online={p.online} size={44} />
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {p.displayName} <span className="font-normal text-muted-foreground">@{p.username}</span>
            </p>
            <p className={cn('text-xs', p.online ? 'text-emerald-500' : 'text-muted-foreground')}>
              {presenceLabel(p)}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
}
