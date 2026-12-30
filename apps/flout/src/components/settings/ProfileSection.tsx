import { useSuspenseQuery } from '@tanstack/react-query';
import { format, parse } from 'date-fns';
import { AtSign, Cake, Camera, Palette, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { DatePicker } from '@project/components/ui/date-picker';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { cn } from '@project/components/lib/utils';
import { Avatar } from '../Brand';
import { meQuery } from '../../lib/queries';
import { SOCIALS } from '../../lib/socials';
import { Group, payloadFrom, Row, useSaveProfile } from './shared';

const COLORS = ['', '#e5484d', '#f76b15', '#e2a336', '#30a46c', '#12a594', '#0090ff', '#3e63dd', '#8e4ec6', '#d6409f'];

export function ProfileSection() {
  const { data: me } = useSuspenseQuery(meQuery);
  const [form, setForm] = useState(() => payloadFrom(me));
  const save = useSaveProfile('Profile saved');
  const { upload, isUploading } = useUpload();
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const setD = (patch: Partial<typeof form.details>) => setForm(f => ({ ...f, details: { ...f.details, ...patch } }));
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      set({ avatarUrl: (await upload(file)).url });
    } catch {
      toast.error('Upload failed');
    }
  };
  return (
    <div className="space-y-2">
      <Header title="Account" action={<button onClick={() => save.mutate(() => form)} disabled={save.isPending || isUploading || !form.displayName.trim()} className="btn-glow rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-60">{save.isPending ? 'Saving…' : 'Save'}</button>} />
      <div className="glass flex items-center gap-4 rounded-2xl p-4">
        <Avatar name={form.displayName} seed={me.userId} src={form.avatarUrl} size={96} />
        <div className="min-w-0 flex-1 space-y-2">
          <Input value={form.displayName} onChange={e => set({ displayName: e.target.value })} placeholder="First name" style={form.details.nameColor ? { color: form.details.nameColor } : undefined} className="rounded-xl font-semibold" />
          <Input value={form.details.lastName} onChange={e => setD({ lastName: e.target.value })} placeholder="Last name" className="rounded-xl" />
        </div>
      </div>
      <label className="glass flex cursor-pointer items-center gap-4 rounded-2xl px-4 py-3 transition hover:bg-primary/10">
        <Camera className="h-5 w-5 text-muted-foreground" /> <span className="flex-1">{isUploading ? 'Uploading…' : 'Set New Photo'}</span>
        <input type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
      </label>
      {form.avatarUrl && <Row icon={<Trash2 />} label="Remove Photo" onClick={() => set({ avatarUrl: null })} className="text-destructive" />}
      <p className="px-1 text-xs text-muted-foreground">Enter your name and add a profile photo.</p>

      <Group title="Your bio" note="You can add a few lines about yourself. Choose who can see your bio in Privacy and Security.">
        <Textarea value={form.bio} maxLength={280} onChange={e => set({ bio: e.target.value })} placeholder="Bio" className="glass rounded-2xl border-0" />
      </Group>

      <Group title="Your info" note="Choose who can see your birthday in Privacy and Security.">
        <div className="glass flex items-center gap-4 rounded-2xl px-4 py-2">
          <AtSign className="h-5 w-5 text-muted-foreground" /><span className="flex-1">Username</span>
          <input value={form.username} onChange={e => set({ username: e.target.value })} className="w-40 bg-transparent text-right text-sm text-muted-foreground outline-none" />
        </div>
        <div className="glass space-y-3 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-4"><Palette className="h-5 w-5 text-muted-foreground" /><span className="flex-1">Your Name Color</span><span className="h-6 w-6 rounded-full ring-2 ring-white/40" style={{ background: form.details.nameColor || 'hsl(var(--primary))' }} /></div>
          <div className="flex flex-wrap gap-2 pl-9">
            {COLORS.map(c => (
              <button key={c || 'default'} onClick={() => setD({ nameColor: c })} aria-label={c || 'Default'} className={cn('h-8 w-8 rounded-full transition hover:scale-110', form.details.nameColor === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')} style={{ background: c || 'hsl(var(--primary))' }} />
            ))}
          </div>
        </div>
        <div className="glass flex items-center gap-4 rounded-2xl px-4 py-2">
          <Cake className="h-5 w-5 text-muted-foreground" /><span className="flex-1">Birthday</span>
          <div className="w-48">
            <DatePicker value={form.details.birthday ? parse(form.details.birthday, 'yyyy-MM-dd', new Date()) : undefined} onChange={d => setD({ birthday: d ? format(d, 'yyyy-MM-dd') : '' })} />
          </div>
        </div>
      </Group>

      <Group title="Social links" note="Usernames or full links. They show on your profile when someone opens it.">
        {SOCIALS.map(s => (
          <div key={s.key} className="glass flex items-center gap-4 rounded-2xl px-4 py-2">
            <span className="w-28 shrink-0 text-sm">{s.label}</span>
            <input value={form.details.socials[s.key] ?? ''} onChange={e => setD({ socials: { ...form.details.socials, [s.key]: e.target.value } })} placeholder={s.key === 'website' ? 'yoursite.com' : '@username'} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </div>
        ))}
      </Group>
      <p className="px-1 pt-2 text-xs text-muted-foreground">Signed in as {me.email}</p>
    </div>
  );
}

export function Header({ title, action, onBack }: { title: string; action?: React.ReactNode; onBack?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 pb-2">
      <div className="flex items-center gap-2">
        {onBack && <button onClick={onBack} className="rounded-full p-1 hover:bg-primary/10" aria-label="Back">‹</button>}
        <h2 className="font-serif text-2xl font-bold">{title}</h2>
      </div>
      {action}
    </div>
  );
}
