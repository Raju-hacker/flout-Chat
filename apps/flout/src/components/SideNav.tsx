import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Bookmark, Crown, LayoutDashboard, LogOut, MessageCircle, Palette, Phone, Settings, ShieldCheck } from 'lucide-react';
import { logout } from 'zitejs/auth';
import { cn } from '@project/components/lib/utils';
import { Avatar } from './Brand';
import { PWAInstallButton } from './PWAInstall';
import { meQuery } from '../lib/queries';

const NAV = [
  { to: '/home', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/chat', label: 'Chats', icon: MessageCircle },
  { to: '/settings', s: 'calls', label: 'Calls', icon: Phone },
  { to: '/settings', s: 'appearance', label: 'Appearance', icon: Palette },
  { to: '/settings', s: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { to: '/settings', s: 'profile', label: 'Settings', icon: Settings },
] as const;

/** Deep navy desktop sidebar; phones and tablets use the floating pill nav. */
export function SideNav() {
  const { data: me } = useQuery(meQuery);
  const loc = useRouterState({ select: s => ({ path: s.location.pathname, s: (s.location.search as { s?: string }).s }) });
  const isActive = (n: (typeof NAV)[number]) =>
    's' in n ? loc.path.startsWith('/settings') && (loc.s ?? 'profile') === n.s : loc.path.startsWith(n.to);
  return (
    <aside className="navy-panel sticky top-4 m-4 mr-0 hidden h-[calc(100dvh-2rem)] w-64 shrink-0 flex-col overflow-hidden rounded-[2.25rem] p-5 lg:flex">
      <div className="flex flex-col items-center text-center">
        <div className="rounded-full bg-gradient-to-br from-white/30 to-white/5 p-1.5 shadow-[0_12px_30px_-8px_rgba(0,0,0,0.5)]">
          <Avatar name={me?.displayName ?? 'You'} seed={me?.userId ?? 'me'} src={me?.avatarUrl} size={88} />
        </div>
        <p className="mt-3 font-serif text-xl font-semibold">Hi, {me?.displayName.split(' ')[0] ?? 'there'}!</p>
        <p className="text-xs text-white/60">@{me?.username}</p>
      </div>
      <nav className="no-scrollbar mt-5 flex-1 space-y-1 overflow-y-auto">
        {NAV.map(n => {
          const active = isActive(n);
          return (
            <Link
              key={n.label}
              to={n.to}
              search={'s' in n ? { s: n.s } : {}}
              className={cn(
                'relative flex min-h-[44px] items-center gap-3 whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-semibold transition',
                active ? 'text-[#20374f]' : 'text-white/80 hover:bg-white/10 hover:text-white',
              )}
            >
              {active && (
                <motion.span
                  layoutId="side-active"
                  transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                  className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#e4eef3] to-[#a9cbd3] shadow-[0_8px_18px_-6px_rgba(0,0,0,0.5),inset_0_2px_1px_rgba(255,255,255,0.8)]"
                />
              )}
              <n.icon className="relative h-5 w-5 shrink-0" />
              <span className="relative">{n.label}</span>
            </Link>
          );
        })}
        <Link
          to="/chat"
          search={{}}
          className="flex min-h-[44px] items-center gap-3 whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-semibold text-white/80 transition hover:bg-white/10"
        >
          <Bookmark className="h-5 w-5 shrink-0" /> Saved Messages
        </Link>
        <div className="pt-2">
          <PWAInstallButton variant="row" className="border border-white/15 bg-white/10 text-white hover:bg-white/20" />
        </div>
      </nav>
      <div className="mt-3 rounded-3xl bg-white/5 p-3.5 text-center shadow-[inset_2px_2px_6px_rgba(0,0,0,0.35),inset_-1px_-1px_3px_rgba(255,255,255,0.08)]">
        <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 3 }}>
          <Crown className="mx-auto h-8 w-8 fill-[#cfe0e8] text-[#9fb8c6] drop-shadow-[0_6px_8px_rgba(0,0,0,0.4)]" />
        </motion.div>
        <p className="mt-1.5 font-serif text-sm font-semibold">Go Premium</p>
        <p className="text-[11px] text-white/60">Exclusive wallpapers & styles</p>
        <Link to="/settings" search={{ s: 'appearance' }} className="btn-glow mt-2.5 inline-block rounded-full px-5 py-1.5 text-xs font-semibold">
          Explore
        </Link>
      </div>
      <button onClick={() => logout()} className="mt-3 flex items-center justify-center gap-2 text-xs text-white/60 hover:text-white">
        <LogOut className="h-3.5 w-3.5" /> Sign out
      </button>
    </aside>
  );
}
