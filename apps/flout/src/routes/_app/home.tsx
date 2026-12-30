import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Bell, Flame, MessageCircle, Phone, Search, Send, Sparkles, Users } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@project/components/ui/skeleton';
import { cn } from '@project/components/lib/utils';
import { Avatar } from '../../components/Brand';
import { conversationsQuery, dashboardQuery, meQuery, securityQuery, shortTime } from '../../lib/queries';

export const Route = createFileRoute('/_app/home')({
  head: () => ({ meta: [{ title: 'Dashboard — Flout' }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query(meQuery),
      context.queryClient.query(dashboardQuery),
      context.queryClient.query(conversationsQuery),
      context.queryClient.query(securityQuery),
    ]),
  pendingComponent: DashboardSkeleton,
  component: Dashboard,
});

const COLORS = ['#3f86c4', '#2e6d78', '#65bfc0', '#8a7fc0', '#9fb3c2', '#20374f'];
const card = 'glass lift rounded-[2rem]';
const fade = (i: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.05, duration: 0.4 } });

function Dashboard() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pb-28 pt-5 lg:pb-8">
      <TopBar />
      <Hero />
      <Stats />
      <div className="grid gap-5 md:grid-cols-2">
        <ActivityChart />
        <KindsChart />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <RecentChats />
        <Featured />
      </div>
      <Discover />
    </div>
  );
}

function TopBar() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: events } = useSuspenseQuery(securityQuery);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const unread = events.filter(e => !e.read).length;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="font-serif text-3xl font-bold text-gradient drop-shadow-[0_2px_1px_rgba(255,255,255,0.6)]">Dashboard</h1>
      <form onSubmit={e => { e.preventDefault(); navigate({ to: '/chat', search: {} }); }} className="neu-pressed order-last flex w-full items-center gap-2 rounded-full px-4 py-2.5 sm:order-none sm:ml-auto sm:w-72">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search chats, people…" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </form>
      <div className="ml-auto flex gap-3 sm:ml-0">
        <Link to="/settings" search={{ s: 'privacy' }} className="neu-raised relative grid h-11 w-11 place-items-center rounded-full transition active:scale-95" aria-label="Notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 w-5 place-items-center rounded-full bg-[#65bfc0] text-[10px] font-bold text-white">{unread}</span>}
        </Link>
        <Link to="/settings" search={{ s: 'profile' }} className="neu-raised grid h-11 w-11 place-items-center rounded-full transition active:scale-95" aria-label="Profile">
          <Avatar name={me.displayName} seed={me.userId} src={me.avatarUrl} size={36} />
        </Link>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

function Hero() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chats } = useSuspenseQuery(conversationsQuery);
  const unread = chats.reduce((n, c) => n + c.unread, 0);
  return (
    <motion.section {...fade(0)} className="navy-panel relative overflow-hidden rounded-[2.25rem] p-6 sm:p-8">
      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_22px,rgba(255,255,255,0.025)_22px_24px)]" />
      <div className="relative grid items-center gap-4 sm:grid-cols-[220px_1fr]">
        <motion.img
          src="https://images.fillout.com/967552/47m5w5zfl8/generated-images/2H4U7EdcX8yEu26UtGXZzq/img_nXGiQq7zM2ICY73v.jpg"
          alt=""
          referrerPolicy="no-referrer"
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 5 }}
          className="mx-auto h-44 w-44 rounded-[2rem] object-cover shadow-[0_20px_40px_-12px_rgba(0,0,0,0.6)] sm:h-52 sm:w-52"
        />
        <div className="text-center sm:text-left">
          <p className="font-serif text-2xl font-semibold sm:text-3xl">{greeting()}, {me.displayName.split(' ')[0]}!</p>
          <p className="mt-1 text-white/70">{unread ? `You have ${unread} unread message${unread > 1 ? 's' : ''} waiting.` : "You're all caught up. Time to say hi!"}</p>
          <Link to="/chat" search={{}} className="btn-glow mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold">
            <MessageCircle className="h-5 w-5" /> {unread ? 'Open chats' : 'Start chatting'}
          </Link>
        </div>
      </div>
    </motion.section>
  );
}

function Stats() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const change = data.sentPrev ? Math.round(((data.sentWeek - data.sentPrev) / data.sentPrev) * 100) : null;
  const items = [
    { label: 'Messages Sent', value: data.sent.toLocaleString(), note: change == null ? `${data.sentWeek} this week` : `${change >= 0 ? '+' : ''}${change}% this week`, icon: Send, tint: 'from-[#8fd0cf]/80 to-[#65bfc0]/40' },
    { label: 'Chats', value: data.chats, note: `${data.groups} group${data.groups === 1 ? '' : 's'}`, icon: Users, tint: 'from-white/70 to-white/30' },
    { label: 'Calls Made', value: data.calls, note: 'voice & video', icon: Phone, tint: 'from-[#dcebf3]/90 to-[#b9d4e2]/50' },
    { label: 'Current Streak', value: data.streak, note: 'days in a row', icon: Flame, tint: 'from-[#a9a3d6]/80 to-[#8a7fc0]/45' },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((s, i) => (
        <motion.div key={s.label} {...fade(i + 1)} className={cn(card, 'bg-gradient-to-br p-5', s.tint)}>
          <span className="clay grid h-12 w-12 place-items-center rounded-2xl"><s.icon className="h-6 w-6 text-[#20374f]" /></span>
          <p className="mt-4 text-sm font-semibold">{s.label}</p>
          <p className="font-serif text-3xl font-bold tabular-nums">{s.value}</p>
          <p className="text-xs font-semibold text-[#2e6d78] dark:text-[#65bfc0]">{s.note}</p>
        </motion.div>
      ))}
    </div>
  );
}

function ActivityChart() {
  const { data } = useSuspenseQuery(dashboardQuery);
  return (
    <motion.section {...fade(5)} className={cn(card, 'p-5')}>
      <div className="flex items-center justify-between"><h2 className="font-serif font-semibold">Messaging Overview</h2><span className="neu-pressed rounded-full px-3 py-1 text-xs font-semibold">Last 7 days</span></div>
      <div className="mt-4 h-52">
        <ResponsiveContainer>
          <BarChart data={data.week}>
            <XAxis dataKey="day" axisLine={false} tickLine={false} fontSize={12} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} fontSize={12} width={28} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.25)' }} contentStyle={{ borderRadius: 16, border: 'none' }} />
            <Bar dataKey="count" name="Messages" radius={[10, 10, 10, 10]} barSize={22}>
              {data.week.map((_, i) => <Cell key={i} fill={COLORS[i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </motion.section>
  );
}

function KindsChart() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const total = data.kinds.reduce((n, k) => n + k.count, 0);
  return (
    <motion.section {...fade(6)} className={cn(card, 'p-5')}>
      <h2 className="font-serif font-semibold">What You Send</h2>
      {total === 0 ? (
        <p className="grid h-52 place-items-center text-sm text-muted-foreground">Send a few messages to see your mix.</p>
      ) : (
        <div className="mt-2 flex items-center gap-4">
          <div className="h-52 w-1/2">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data.kinds} dataKey="count" nameKey="kind" innerRadius="52%" outerRadius="90%" paddingAngle={3} cornerRadius={6} stroke="none">
                  {data.kinds.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 16, border: 'none' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex-1 space-y-2 text-sm">
            {data.kinds.map((k, i) => (
              <li key={k.kind} className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full shadow-inner" style={{ background: COLORS[i % COLORS.length] }} />
                <span className="flex-1">{k.kind}</span>
                <span className="font-semibold">{Math.round((k.count / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.section>
  );
}

function RecentChats() {
  const { data } = useSuspenseQuery(conversationsQuery);
  return (
    <motion.section {...fade(7)} className={cn(card, 'p-5')}>
      <div className="flex items-center justify-between"><h2 className="font-serif font-semibold">Recent Chats</h2><Link to="/chat" search={{}} className="neu-raised rounded-full px-3 py-1 text-xs font-semibold active:scale-95">See All</Link></div>
      <div className="mt-3 divide-y divide-white/40">
        {data.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No chats yet.</p>}
        {data.slice(0, 4).map(c => (
          <Link key={c.id} to="/chat" search={{ c: c.id }} className="group flex items-center gap-3 py-3">
            <Avatar name={c.title} seed={c.peer?.userId ?? c.id} src={c.peer?.avatarUrl} group={c.kind === 'Group'} online={c.peer?.online ?? false} size={46} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{c.title}</p>
              <p className="truncate text-xs text-muted-foreground">{c.preview || 'Say hello 👋'}</p>
            </div>
            <span className="text-[11px] text-muted-foreground">{shortTime(c.lastMessageAt)}</span>
            <span className="btn-glow grid h-9 w-9 place-items-center rounded-full transition group-hover:scale-110"><MessageCircle className="h-4 w-4" /></span>
          </Link>
        ))}
      </div>
    </motion.section>
  );
}

function Featured() {
  return (
    <motion.section {...fade(8)} className={cn(card, 'p-5')}>
      <div className="flex items-center justify-between"><h2 className="font-serif font-semibold">Premium Wallpapers</h2><Link to="/settings" search={{ s: 'appearance' }} className="neu-raised rounded-full px-3 py-1 text-xs font-semibold active:scale-95">See All</Link></div>
      <Link to="/settings" search={{ s: 'appearance' }} className="group relative mt-3 block overflow-hidden rounded-[1.5rem]">
        <img src="https://images.fillout.com/967552/47m5w5zfl8/generated-images/7vrUMxT6Ck1Gh1xFdeDA8h/img_mfuPE4sorkehK5eD.jpg" alt="" referrerPolicy="no-referrer" className="h-52 w-full object-cover transition duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#20374f]/85 via-[#20374f]/20 to-transparent" />
        <div className="absolute bottom-4 left-4 text-white"><p className="font-serif text-xl font-semibold">Style your chats</p><p className="text-sm text-white/80">10 premium looks + your own photo</p></div>
        <span className="btn-glow absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full"><Sparkles className="h-5 w-5" /></span>
      </Link>
    </motion.section>
  );
}

function Discover() {
  return (
    <motion.section {...fade(9)} className={cn(card, 'flex flex-wrap items-center gap-4 p-5')}>
      <motion.span animate={{ rotate: [0, 8, -8, 0] }} transition={{ repeat: Infinity, duration: 4 }} className="clay grid h-14 w-14 place-items-center rounded-2xl text-3xl">⭐</motion.span>
      <div className="min-w-0 flex-1"><p className="font-serif font-semibold">Discover new people</p><p className="text-sm text-muted-foreground">Search anyone on Flout and start a chat or group.</p></div>
      <Link to="/chat" search={{}} className="btn-glow rounded-full px-5 py-2.5 font-semibold">Explore Now</Link>
    </motion.section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pt-5">
      <Skeleton className="h-11 w-60 rounded-full" />
      <Skeleton className="h-60 rounded-[2.25rem]" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-40 rounded-[2rem]" />)}</div>
      <div className="grid gap-5 md:grid-cols-2"><Skeleton className="h-72 rounded-[2rem]" /><Skeleton className="h-72 rounded-[2rem]" /></div>
    </div>
  );
}
