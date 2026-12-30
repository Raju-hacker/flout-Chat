import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@project/components/lib/utils';

export const LOGO_URL =
  'https://images.fillout.com/orgid-967552/flowpublicid-default/widgetid-default/tKQF7UnXrphUcTCWSfzgHw/pasted-image-1798572946119-4rb33o9e.png';

export function Logo({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <img src={LOGO_URL} alt="Flout" width={size} height={size} referrerPolicy="no-referrer" className="drop-shadow-[0_4px_16px_rgba(20,50,40,0.35)]" />
      <span className="font-serif text-xl font-bold tracking-tight">Flout</span>
    </span>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('flout-theme', next ? 'dark' : 'light');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#1a2e44' : '#c7d5df');
  };
  return (
    <button
      onClick={toggle}
      aria-label="Toggle theme"
      className={cn('glass grid h-10 w-10 place-items-center rounded-full transition hover:scale-105', className)}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

const GRADIENTS = [
  'from-[#5f7d72] to-[#2c4a40]',
  'from-[#8aa79b] to-[#3f5f54]',
  'from-[#a3b8ae] to-[#56756a]',
  'from-[#6e8f84] to-[#23392f]',
  'from-[#b8c7bf] to-[#6a857a]',
  'from-[#4d6b60] to-[#1c2e27]',
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function Avatar({
  name,
  seed,
  src,
  online,
  size = 44,
  group,
}: {
  name: string;
  seed: string;
  src?: string | null;
  online?: boolean;
  size?: number;
  group?: boolean;
}) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?';
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span
        className={cn(
          'grid h-full w-full place-items-center overflow-hidden bg-gradient-to-br font-serif font-semibold text-white ring-2 ring-white/60 shadow-md',
          group ? 'rounded-2xl' : 'rounded-full',
          GRADIENTS[hash(seed) % GRADIENTS.length],
        )}
        style={{ fontSize: size * 0.36 }}
      >
        {src ? <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : initials}
      </span>
      {online !== undefined && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-2 border-background',
            online ? 'bg-emerald-400 shadow-[0_0_10px_2px_rgba(52,211,153,0.7)]' : 'bg-muted-foreground/50',
          )}
          style={{ width: size * 0.28, height: size * 0.28 }}
        >
          {online && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />}
        </span>
      )}
    </span>
  );
}
