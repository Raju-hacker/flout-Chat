import { createFileRoute, Link } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import { ArrowRight, FileUp, Fingerprint, Radio, ShieldCheck, Sparkles, Users, Zap } from 'lucide-react';
import { Logo, ThemeToggle, Avatar } from '../components/Brand';
import { PWAInstallButton } from '../components/PWAInstall';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'Flout — messaging, frosted' }] }),
  component: Home,
});

const FEATURES = [
  { icon: FileUp, title: 'Share any file', text: 'Docs, photos, video, audio, archives, code, 3D models — if it exists, Flout sends it with live previews.' },
  { icon: Radio, title: 'Live presence', text: 'See who is online the moment they arrive, and exactly when they were last seen after they leave.' },
  { icon: ShieldCheck, title: 'Security alerts', text: 'Instant sign-in confirmations and new-device warnings in your inbox and in-app security center.' },
  { icon: Users, title: 'Groups & Saved', text: 'Spin up group chats in seconds, or keep notes and files in your private Saved Messages.' },
  { icon: Zap, title: 'Drag, drop, done', text: 'Drop files straight into a chat. Images and video play inline, everything else is one tap away.' },
  { icon: Sparkles, title: 'Frosted everywhere', text: 'A premium glass interface in deep midnight blue or airy light blue — switch with a tap.' },
];

function Home() {
  const { user } = Route.useRouteContext();
  const cta = user ? { to: '/chat' as const, label: 'Open Flout' } : { to: '/signin' as const, label: 'Get started free' };
  return (
    <div className="relative overflow-hidden">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="pill" />
          <ThemeToggle />
          <Link to={cta.to} className="btn-glow whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-semibold">
            {user ? 'Open app' : 'Sign in'}
          </Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 lg:grid-cols-2">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          <span className="glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Messaging, reimagined
          </span>
          <h1 className="mt-6 font-serif text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            Talk through <span className="text-gradient">frosted glass.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg text-muted-foreground">
            Flout is a lightning-fast messenger for sharing anything — any file, any size of idea — with live presence and built-in account security.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={cta.to} className="btn-glow inline-flex items-center gap-2 rounded-full px-7 py-3.5 font-semibold transition hover:scale-[1.03]">
              {cta.label} <ArrowRight className="h-4 w-4" />
            </Link>
            <a href="#features" className="glass rounded-full px-7 py-3.5 font-semibold">Explore features</a>
          </div>
          <div className="mt-10 flex items-center gap-3">
            <div className="flex -space-x-3">
              {['Ava Chen', 'Leo Park', 'Mia Ross', 'Noah Kim'].map(n => <Avatar key={n} name={n} seed={n} size={36} />)}
            </div>
            <p className="text-sm text-muted-foreground">Built for teams, friends and creators</p>
          </div>
        </motion.div>
        <HeroVisual />
      </section>

      <section id="features" className="mx-auto max-w-6xl px-5 pb-24">
        <h2 className="font-serif text-3xl font-bold sm:text-4xl">Everything a modern messenger should be.</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06 }}
              className="glass rounded-3xl p-6 transition hover:-translate-y-1"
            >
              <span className="btn-glow grid h-11 w-11 place-items-center rounded-2xl"><f.icon className="h-5 w-5" /></span>
              <h3 className="mt-5 font-serif text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <SecurityBand ctaTo={cta.to} ctaLabel={cta.label} />
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-10 text-sm text-muted-foreground">
        <Logo size={24} />
        <span>© 2026 Flout. Messaging, frosted.</span>
      </footer>
    </div>
  );
}

function HeroVisual() {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.1 }} className="relative">
      <div className="glass overflow-hidden rounded-[2rem] p-2">
        <img
          src="https://images.fillout.com/967552/47m5w5zfl8/generated-images/caxXV1iNATV1spSrQEwivG/img_-z6cIvSbBFvs5guF.jpg"
          alt="Floating glass speech bubbles"
          referrerPolicy="no-referrer"
          className="aspect-[4/3] w-full rounded-[1.6rem] object-cover"
        />
      </div>
      <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 5 }} className="glass glass-strong absolute -left-4 bottom-10 flex items-center gap-3 rounded-2xl p-3 pr-5 sm:-left-8">
        <Avatar name="Ava Chen" seed="Ava Chen" size={40} online />
        <div>
          <p className="text-sm font-semibold">Ava Chen</p>
          <p className="text-xs text-emerald-500">online</p>
        </div>
      </motion.div>
      <motion.div animate={{ y: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 6 }} className="glass glass-strong absolute -right-2 top-8 flex items-center gap-3 rounded-2xl p-3 pr-5 sm:-right-6">
        <span className="btn-glow grid h-10 w-10 place-items-center rounded-xl"><FileUp className="h-5 w-5" /></span>
        <div>
          <p className="text-sm font-semibold">launch-deck.pdf</p>
          <p className="text-xs text-muted-foreground">24.8 MB · sent</p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SecurityBand({ ctaTo, ctaLabel }: { ctaTo: '/chat' | '/signin'; ctaLabel: string }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-16">
      <div className="glass grid items-center gap-8 overflow-hidden rounded-[2rem] p-6 sm:p-10 md:grid-cols-2">
        <img
          src="https://images.fillout.com/967552/47m5w5zfl8/generated-images/jMiaXayy9NevKQrBq4ZoGH/img_BppuqPFPDduvKUjX.jpg"
          alt="Glass security shield"
          referrerPolicy="no-referrer"
          className="aspect-square w-full max-w-sm rounded-3xl object-cover"
        />
        <div>
          <Fingerprint className="h-8 w-8 text-primary" />
          <h2 className="mt-4 font-serif text-3xl font-bold">Your account, always watched over.</h2>
          <p className="mt-4 text-muted-foreground">
            Every new sign-in gets a confirmation. A new device triggers an instant alert. Profile and settings changes are logged in your security center and sent to your inbox.
          </p>
          <Link to={ctaTo} className="btn-glow mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold">
            {ctaLabel} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
