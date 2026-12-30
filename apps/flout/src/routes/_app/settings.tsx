import { createFileRoute, Link } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Battery, Bell, Database, Folder, Globe, Monitor, Paintbrush, Phone, Settings2, Shield, User } from 'lucide-react';
import { z } from 'zod';
import { cn } from '@project/components/lib/utils';
import { Avatar } from '../../components/Brand';
import { meQuery, presenceLabel, securityQuery } from '../../lib/queries';
import { ProfileSection } from '../../components/settings/ProfileSection';
import {
  AdvancedSection, AppearanceSection, CallsSection, DataSection, DevicesSection, FoldersSection, LanguageSection, NotificationsSection, PowerSection, PrivacySection,
} from '../../components/settings/Sections';

const SECTIONS = [
  { id: 'profile', label: 'My Profile', icon: User, color: 'bg-emerald-500', C: ProfileSection },
  { id: 'appearance', label: 'Appearance', icon: Paintbrush, color: 'bg-orange-500', C: AppearanceSection },
  { id: 'privacy', label: 'Privacy and Security', icon: Shield, color: 'bg-sky-500', C: PrivacySection },
  { id: 'notifications', label: 'Notifications and Sounds', icon: Bell, color: 'bg-rose-500', C: NotificationsSection },
  { id: 'calls', label: 'Calls and Media', icon: Phone, color: 'bg-cyan-600', C: CallsSection },
  { id: 'data', label: 'Data and Storage', icon: Database, color: 'bg-blue-500', C: DataSection },
  { id: 'power', label: 'Power Saving', icon: Battery, color: 'bg-lime-600', C: PowerSection },
  { id: 'folders', label: 'Chat Folders', icon: Folder, color: 'bg-amber-500', C: FoldersSection },
  { id: 'devices', label: 'Devices', icon: Monitor, color: 'bg-teal-500', C: DevicesSection },
  { id: 'language', label: 'Language', icon: Globe, color: 'bg-indigo-500', C: LanguageSection },
  { id: 'advanced', label: 'Advanced', icon: Settings2, color: 'bg-slate-500', C: AdvancedSection },
] as const;

export const Route = createFileRoute('/_app/settings')({
  head: () => ({ meta: [{ title: 'Settings — Flout' }] }),
  validateSearch: z.object({ s: z.string().optional() }),
  loader: ({ context }) => Promise.all([context.queryClient.query(meQuery), context.queryClient.query(securityQuery)]),
  component: Settings,
});

function Settings() {
  const { s } = Route.useSearch();
  const active = SECTIONS.find(x => x.id === s);
  const Section = (active ?? SECTIONS[0]).C;
  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom,0px))] max-w-6xl gap-4 overflow-x-hidden px-3 pt-4 sm:px-4 lg:h-[100dvh] lg:pb-4">
      <aside className={cn('glass w-full shrink-0 overflow-y-auto rounded-[2rem] p-3 md:block md:w-80', active && 'hidden')}>
        <Menu active={active?.id ?? 'profile'} />
      </aside>
      <main className={cn('glass min-w-0 flex-1 overflow-y-auto rounded-[2rem] p-4 sm:p-6 md:block', !active && 'hidden')}>
        <Link to="/settings" search={{}} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground md:hidden"><ArrowLeft className="h-4 w-4" /> Settings</Link>
        <AnimatePresence mode="wait">
          <motion.div key={active?.id ?? 'profile'} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }} className="mx-auto max-w-2xl">
            <Section />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function Menu({ active }: { active: string }) {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: events } = useSuspenseQuery(securityQuery);
  const unread = events.filter(e => !e.read).length;
  return (
    <div className="space-y-1">
      <div className="mb-2 flex items-center gap-3 p-2">
        <Link to="/chat" search={{}} className="rounded-full p-1.5 hover:bg-primary/10" aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></Link>
        <Avatar name={me.displayName} seed={me.userId} src={me.avatarUrl} size={52} online />
        <div className="min-w-0">
          <p className="truncate font-serif font-bold" style={me.nameColor ? { color: me.nameColor } : undefined}>{[me.displayName, me.lastName].filter(Boolean).join(' ')}</p>
          <p className="truncate text-xs text-muted-foreground">{presenceLabel({ ...me, online: true })} · @{me.username}</p>
        </div>
      </div>
      {SECTIONS.map(x => (
        <Link key={x.id} to="/settings" search={{ s: x.id }} className={cn('relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-primary/10', active === x.id && 'md:bg-primary/15')}>
          {active === x.id && <span className="absolute left-0 top-2 hidden h-6 w-1 rounded-full bg-primary md:block" />}
          <span className={cn('grid h-8 w-8 place-items-center rounded-xl text-white', x.color)}><x.icon className="h-4 w-4" /></span>
          <span className="flex-1">{x.label}</span>
          {x.id === 'privacy' && unread > 0 && <span className="rounded-full bg-destructive px-2 text-xs text-destructive-foreground">{unread}</span>}
        </Link>
      ))}
    </div>
  );
}
