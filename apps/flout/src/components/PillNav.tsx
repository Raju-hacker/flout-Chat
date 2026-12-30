import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import { Home, MessageCircle, Settings } from 'lucide-react';
import { cn } from '@project/components/lib/utils';

const ITEMS = [
  { to: '/home' as const, label: 'Home', icon: Home },
  { to: '/chat' as const, label: 'Chats', icon: MessageCircle },
  { to: '/settings' as const, label: 'Profile', icon: Settings },
];

/** Floating dark pill navigation, like a native app's tab bar. */
export function PillNav() {
  const { path, inChat } = useRouterState({
    select: s => ({ path: s.location.pathname, inChat: !!(s.location.search as { c?: string }).c }),
  });
  return (
    <nav
      className={cn(
        'pill-nav fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full p-1.5 lg:hidden',
        inChat && 'max-md:hidden',
      )}
    >
      {ITEMS.map(({ to, label, icon: Icon }) => {
        const active = path.startsWith(to);
        return (
          <Link
            key={to}
            to={to}
            search={to === '/chat' ? {} : undefined}
            className={cn(
              'relative flex h-12 items-center justify-center whitespace-nowrap rounded-full transition-colors',
              active ? 'px-5' : 'w-12 bg-white/90 text-[#20374f] hover:bg-white',
            )}
          >
            {active && <motion.span layoutId="pill-active" className="absolute inset-0 rounded-full border border-white/25 bg-white/10" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
            <Icon className={cn('relative h-5 w-5', active && 'text-white')} />
            {active && <span className="relative ml-2 text-sm font-semibold text-white">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
