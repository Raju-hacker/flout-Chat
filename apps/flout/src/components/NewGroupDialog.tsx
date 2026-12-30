import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useDebounce } from 'use-debounce';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@project/components/ui/dialog';
import { Input } from '@project/components/ui/input';
import { cn } from '@project/components/lib/utils';
import { Avatar } from './Brand';
import { createGroup } from '../lib/flout.functions';
import { peopleQuery } from '../lib/queries';

export function NewGroupDialog() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [q, setQ] = useState('');
  const [debounced] = useDebounce(q, 300);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const people = useQuery({ ...peopleQuery(debounced), enabled: open });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () => createGroup({ data: { title, userIds: Object.keys(picked) } }),
    onSuccess: async ({ id }) => {
      await qc.invalidateQueries({ queryKey: ['conversations'] });
      setOpen(false);
      setTitle('');
      setPicked({});
      navigate({ to: '/chat', search: { c: id } });
    },
    onError: e => toast.error(e.message),
  });
  const toggle = (id: string, name: string) =>
    setPicked(p => {
      const n = { ...p };
      if (n[id]) delete n[id];
      else n[id] = name;
      return n;
    });
  const count = Object.keys(picked).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="glass grid h-10 w-10 place-items-center rounded-full" aria-label="New group"><UsersRound className="h-4 w-4" /></button>
      </DialogTrigger>
      <DialogContent className="glass glass-strong max-w-md rounded-3xl border-0">
        <DialogHeader><DialogTitle className="font-serif">New group</DialogTitle></DialogHeader>
        <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Group name" className="rounded-xl" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people to add" className="rounded-xl" />
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {people.data?.map(p => (
            <button key={p.userId} onClick={() => toggle(p.userId, p.displayName)} className={cn('flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-primary/10', picked[p.userId] && 'bg-primary/15')}>
              <Avatar name={p.displayName} seed={p.userId} src={p.avatarUrl} online={p.online} size={36} />
              <span className="min-w-0 flex-1 truncate">{p.displayName}</span>
              {picked[p.userId] && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
          {people.data?.length === 0 && <p className="p-2 text-sm text-muted-foreground">No people found.</p>}
        </div>
        <button
          disabled={!title.trim() || !count || create.isPending}
          onClick={() => create.mutate()}
          className="btn-glow rounded-xl py-3 font-semibold disabled:opacity-50"
        >
          {create.isPending ? 'Creating…' : `Create group${count ? ` with ${count}` : ''}`}
        </button>
      </DialogContent>
    </Dialog>
  );
}
