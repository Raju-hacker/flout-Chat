import { useState } from 'react';
import { cn } from '@project/components/lib/utils';

const code = (e: string) => [...e].map(c => c.codePointAt(0)!.toString(16)).filter(c => c !== 'fe0f').join('_');

// Google's animated Noto emoji; falls back to the plain emoji when one has no animation.
export function Sticker({ emoji, className }: { emoji: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={cn('grid place-items-center leading-none', className)} style={{ fontSize: '4.5rem' }}>{emoji}</span>;
  return (
    <img
      src={`https://fonts.gstatic.com/s/e/notoemoji/latest/${code(emoji)}/512.webp`}
      alt={emoji}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('object-contain', className)}
    />
  );
}
