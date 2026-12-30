import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Link2, Search, Smile, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useDebounce } from 'use-debounce';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@project/components/ui/popover';
import { cn } from '@project/components/lib/utils';
import { gifsQuery } from '../lib/queries';
import { Sticker } from './Sticker';

const EMOJI: Record<string, string> = {
  Smileys: '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😴 🤤 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖',
  Gestures: '👍 👎 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 ✍️ 💪 🦾 👏 🙌 👐 🤲 🫶 🫡 🫠 👀 🧠 🫀',
  Hearts: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ❌ ⚡ 🎉 🎊 🎁 🏆 🥇',
  Nature: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦄 🐝 🦋 🐢 🐬 🐳 🌸 🌹 🌻 🌈 ☀️ 🌙 ⛅ ❄️ 🌊',
  Food: '🍏 🍎 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥑 🍕 🍔 🍟 🌭 🌮 🍣 🍜 🍩 🍪 🎂 🍫 🍿 ☕ 🧋 🍹 🍺',
  Objects: '💻 📱 ⌚ 📷 🎧 🎮 🚀 ✈️ 🚗 🏠 💡 📚 ✏️ 📎 📌 🔒 🔑 💰 💎 🎵 🎬 ⚽ 🏀 🎯',
};

const STICKER_PACKS: Record<string, string> = {
  Faces: '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😴 🤤 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖',
  Love: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💞 💓 💗 💖 💘 💝 😻 💋 🌹 🫶',
  Hands: '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👋 🤝 🙏 💪 👏 🙌 👐 🫡 👀',
  Party: '🎉 🎊 🎂 🎁 🎈 🏆 🥇 ✨ 🔥 💯 💥 ⚡ 🌟 💫 🚀 🌈 ☀️ 🌙 ❄️ 🌊',
  Animals: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦄 🐝 🦋 🐢 🐍 🐙 🦀 🐬 🐳 🦖',
  Food: '🍕 🍔 🍟 🌮 🍿 🍩 🍪 🍰 🍫 ☕ 🍺 🍻 🥂 🍾',
};

const GIF_CATEGORIES = ['Trending', 'Reactions', 'Love', 'Party', 'Funny', 'Animals'] as const;

type Tab = 'emoji' | 'stickers' | 'gifs';

export function MediaPicker({
  onEmoji,
  onSticker,
  onGif,
  onGifFile,
}: {
  onEmoji: (e: string) => void;
  onSticker: (s: string) => void;
  onGif: (g: { url: string; title: string }) => void;
  onGifFile?: (file: File) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('emoji');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="glass grid h-11 w-11 shrink-0 place-items-center rounded-full transition hover:scale-105" aria-label="Emoji, stickers and GIFs">
          <Smile className="h-5 w-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="glass glass-strong w-[min(92vw,360px)] rounded-3xl border-0 p-3">
        <div className="mb-3 grid grid-cols-3 gap-1 rounded-2xl bg-primary/10 p-1">
          {(['emoji', 'stickers', 'gifs'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} className={cn('relative rounded-xl py-1.5 text-sm font-semibold capitalize')}>
              {tab === t && <motion.span layoutId="picker-tab" className="absolute inset-0 rounded-xl bg-background/80 shadow" />}
              <span className="relative">{t === 'gifs' ? 'GIFs' : t}</span>
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {tab === 'emoji' && <EmojiGrid onPick={onEmoji} />}
            {tab === 'stickers' && <StickerGrid onPick={s => { onSticker(s); setOpen(false); }} />}
            {tab === 'gifs' && (
              <GifGrid
                onPick={g => { onGif(g); setOpen(false); }}
                onUploadFile={onGifFile ? file => { onGifFile(file); setOpen(false); } : undefined}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </PopoverContent>
    </Popover>
  );
}

function EmojiGrid({ onPick }: { onPick: (e: string) => void }) {
  return (
    <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
      {Object.entries(EMOJI).map(([group, list]) => (
        <div key={group}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group}</p>
          <div className="grid grid-cols-8 gap-0.5">
            {list.split(' ').map(e => (
              <button key={e} onClick={() => onPick(e)} className="rounded-lg p-1 text-2xl transition hover:scale-125 hover:bg-primary/10">{e}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function GifGrid({
  onPick,
  onUploadFile,
}: {
  onPick: (g: { url: string; title: string }) => void;
  onUploadFile?: (file: File) => void;
}) {
  const [q, setQ] = useState('');
  const [activeCat, setActiveCat] = useState<string>('Trending');
  const [urlMode, setUrlMode] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const gifInputRef = useRef<HTMLInputElement>(null);

  const searchTerm = q.trim() || (activeCat === 'Trending' ? '' : activeCat);
  const [debounced] = useDebounce(searchTerm, 250);
  const { data, isLoading, isError } = useQuery(gifsQuery(debounced));

  const sendCustomUrl = () => {
    const trimmed = customUrl.trim();
    if (!/^https?:\/\/\S+/i.test(trimmed)) {
      toast.error('Enter a valid https:// GIF link');
      return;
    }
    onPick({ url: trimmed, title: 'GIF' });
    setCustomUrl('');
    setUrlMode(false);
  };

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-primary/10 px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search GIFs…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        {onUploadFile && (
          <>
            <input
              ref={gifInputRef}
              type="file"
              accept="image/gif,.gif"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => gifInputRef.current?.click()}
              title="Upload GIF"
              aria-label="Upload GIF"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 transition hover:bg-primary/20"
            >
              <Upload className="h-4 w-4" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setUrlMode(v => !v)}
          title="Paste GIF URL"
          aria-label="Paste GIF URL"
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-xl transition',
            urlMode ? 'bg-primary text-primary-foreground' : 'bg-primary/10 hover:bg-primary/20',
          )}
        >
          <Link2 className="h-4 w-4" />
        </button>
      </div>

      {urlMode && (
        <div className="mb-2 flex items-center gap-1.5 rounded-xl bg-primary/10 p-1.5 pl-3">
          <input
            autoFocus
            value={customUrl}
            onChange={e => setCustomUrl(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                sendCustomUrl();
              }
            }}
            placeholder="Paste GIF link (https://…)"
            className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={sendCustomUrl}
            className="btn-glow rounded-lg px-2.5 py-1 text-xs font-semibold"
          >
            Send
          </button>
        </div>
      )}

      {!q.trim() && (
        <div className="no-scrollbar mb-2 flex gap-1 overflow-x-auto pb-0.5">
          {GIF_CATEGORIES.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={cn(
                'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition',
                activeCat === cat ? 'bg-primary text-primary-foreground' : 'bg-primary/10 hover:bg-primary/15',
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div className="grid max-h-60 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
        {isLoading && Array.from({ length: 9 }).map((_, i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-muted" />)}
        {isError && <p className="col-span-3 p-3 text-center text-xs text-muted-foreground">Could not load GIFs. Try uploading a GIF or pasting a link.</p>}
        {!isLoading && data && data.gifs.length === 0 && (
          <p className="col-span-3 p-4 text-center text-xs text-muted-foreground">
            No GIFs matched &ldquo;{q}&rdquo;. Try another word, upload a GIF, or paste a link.
          </p>
        )}
        {data?.gifs.map(g => (
          <button
            key={g.id}
            type="button"
            onClick={() => onPick({ url: g.url, title: g.title })}
            title={g.title}
            className="group relative aspect-square overflow-hidden rounded-xl bg-primary/5 p-1 transition hover:scale-105 hover:bg-primary/15 active:scale-95"
          >
            <img
              src={g.preview}
              alt={g.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-lg object-contain"
            />
          </button>
        ))}
      </div>
      <p className="mt-2 text-right text-[10px] text-muted-foreground">
        {data?.provider === 'giphy' ? 'Powered by GIPHY' : 'Animated GIFs · Upload or paste any GIF'}
      </p>
    </div>
  );
}

function StickerGrid({ onPick }: { onPick: (s: string) => void }) {
  const [pack, setPack] = useState(Object.keys(STICKER_PACKS)[0]);
  return (
    <div>
      <div className="mb-2 flex gap-1 overflow-x-auto pb-1">
        {Object.entries(STICKER_PACKS).map(([name, list]) => (
          <button key={name} onClick={() => setPack(name)} className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', pack === name ? 'bg-primary text-primary-foreground' : 'bg-primary/10')}>
            {list.split(' ')[0]} {name}
          </button>
        ))}
      </div>
      <div className="grid max-h-64 grid-cols-4 gap-1 overflow-y-auto">
        {STICKER_PACKS[pack].split(' ').map(s => (
          <button key={s} onClick={() => onPick(s)} className="rounded-2xl p-1.5 transition hover:scale-110 hover:bg-primary/10">
            <Sticker emoji={s} className="h-16 w-16" />
          </button>
        ))}
      </div>
    </div>
  );
}
