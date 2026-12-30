import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@project/components/ui/switch';
import { cn } from '@project/components/lib/utils';
import { updateMyProfile } from '../../lib/flout.functions';
import { meQuery } from '../../lib/queries';

export type Me = Awaited<ReturnType<typeof import('../../lib/flout.functions').getMe>>;
export type ProfilePayload = Parameters<typeof updateMyProfile>[0]['data'];

export function payloadFrom(me: Me): ProfilePayload {
  return {
    displayName: me.displayName,
    username: me.username,
    bio: me.bio,
    avatarUrl: me.avatarUrl,
    emailAlerts: me.emailAlerts,
    showLastSeen: me.showLastSeen,
    readReceipts: me.readReceipts,
    details: { lastName: me.lastName, nameColor: me.nameColor, birthday: me.birthday ?? '', socials: me.socials, privacy: me.privacy },
  };
}

export function useSaveProfile(message = 'Saved') {
  const { data: me } = useSuspenseQuery(meQuery);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: (p: ProfilePayload) => ProfilePayload) => updateMyProfile({ data: patch(payloadFrom(me)) }),
    onSuccess: async () => {
      toast.success(message);
      await qc.invalidateQueries({ queryKey: ['profiles'] });
      await qc.invalidateQueries({ queryKey: ['securityEvents'] });
    },
    onError: e => toast.error(e.message),
  });
}

export function Group({ title, note, children }: { title?: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      {title && <h3 className="px-1 pt-3 font-serif text-sm font-bold">{title}</h3>}
      <div className="space-y-1.5">{children}</div>
      {note && <p className="px-1 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

export function Row({ icon, label, value, onClick, children, className }: { icon?: React.ReactNode; label: string; value?: React.ReactNode; onClick?: () => void; children?: React.ReactNode; className?: string }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cn('glass flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition', onClick && 'hover:bg-primary/10', className)}>
      {icon && <span className="text-muted-foreground [&>svg]:h-5 [&>svg]:w-5">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {value != null && <span className="truncate text-sm text-muted-foreground">{value}</span>}
      {children}
      {onClick && !children && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
    </Tag>
  );
}

export function ToggleRow({ icon, label, text, checked, onChange }: { icon?: React.ReactNode; label: string; text?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="glass flex items-center gap-4 rounded-2xl px-4 py-3">
      {icon && <span className="text-muted-foreground [&>svg]:h-5 [&>svg]:w-5">{icon}</span>}
      <div className="min-w-0 flex-1"><p>{label}</p>{text && <p className="text-xs text-muted-foreground">{text}</p>}</div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="glass flex gap-1 rounded-2xl p-1">
      {options.map(o => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cn('flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition', value === o.value ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
