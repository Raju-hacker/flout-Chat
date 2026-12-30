import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Forward, Search, Users, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { Avatar } from './Brand';
import { forwardMessages } from '../lib/flout.functions';
import { conversationsQuery } from '../lib/queries';
import { playAppSound } from '../lib/sounds';

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass glass-strong max-w-sm rounded-3xl border-0 p-6">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">{title}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-4 flex-row justify-end gap-2 sm:gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className="glass min-h-[44px] rounded-full px-5 text-sm font-semibold transition hover:bg-primary/10 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              'min-h-[44px] rounded-full px-5 text-sm font-semibold transition active:scale-95 disabled:opacity-50',
              destructive
                ? 'bg-destructive text-destructive-foreground shadow-lg shadow-destructive/25 hover:brightness-110'
                : 'btn-glow',
            )}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ForwardDialog({
  open,
  onOpenChange,
  messageIds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messageIds: string[];
  onDone?: () => void;
}) {
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const [q, setQ] = useState('');
  const qc = useQueryClient();

  const forward = useMutation({
    mutationFn: (targetConversationId: string) =>
      forwardMessages({ data: { messageIds, targetConversationId } }),
    onSuccess: async (res, targetConversationId) => {
      playAppSound('send');
      toast.success(res.count > 1 ? `Forwarded ${res.count} messages` : 'Message forwarded');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['messages', targetConversationId] }),
        qc.invalidateQueries({ queryKey: ['conversations'] }),
      ]);
      setQ('');
      onOpenChange(false);
      onDone?.();
    },
    onError: e => toast.error(e.message || 'Could not forward'),
  });

  const term = q.trim().toLowerCase();
  const list = conversations.filter(c => !term || c.title.toLowerCase().includes(term));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass glass-strong max-w-md rounded-3xl border-0 p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl">
            <Forward className="h-5 w-5 text-primary" />
            Forward {messageIds.length > 1 ? `${messageIds.length} messages` : 'message'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Choose a chat or Saved Messages to forward to.
          </DialogDescription>
        </DialogHeader>
        <div className="glass mt-2 flex items-center gap-2 rounded-2xl px-3 py-2.5">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Filter chats…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-2 max-h-72 space-y-1 overflow-y-auto pr-1">
          {list.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">No matching chats.</p>
          )}
          {list.map(c => (
            <button
              key={c.id}
              type="button"
              disabled={forward.isPending}
              onClick={() => forward.mutate(c.id)}
              className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-primary/10 active:scale-[0.99] disabled:opacity-50"
            >
              {c.memberCount === 1 ? (
                <span className="btn-glow grid h-10 w-10 shrink-0 place-items-center rounded-full">
                  <Bookmark className="h-4 w-4" />
                </span>
              ) : c.kind === 'Group' ? (
                <Avatar name={c.title} seed={c.id} group size={40} />
              ) : (
                <Avatar
                  name={c.title}
                  seed={c.peer?.userId ?? c.id}
                  src={c.peer?.avatarUrl}
                  online={c.peer?.online ?? false}
                  size={40}
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{c.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.kind === 'Group' && <Users className="mr-1 inline h-3 w-3" />}
                  {c.memberCount === 1 ? 'Your private cloud' : c.preview || (c.kind === 'Group' ? `${c.memberCount} members` : 'Direct chat')}
                </p>
              </div>
              <Forward className="h-4 w-4 shrink-0 text-primary opacity-75" />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
