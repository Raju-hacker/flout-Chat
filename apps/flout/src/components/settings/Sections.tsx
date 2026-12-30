import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Cake,
  Camera,
  CheckCheck,
  Crown,
  Download,
  Eye,
  FileText,
  Laptop,
  Link2,
  Lock,
  Mail,
  Mic,
  Phone,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { logout } from 'zitejs/auth';
import { useUpload } from 'zitejs/upload';
import { cn } from '@project/components/lib/utils';
import { ThemeToggle } from '../Brand';
import { ConfirmDialog } from '../ChatDialogs';
import { PWAInstallButton } from '../PWAInstall';
import { exportAllData, markSecurityRead, resetDemoData } from '../../lib/flout.functions';
import { clearOfflineBlobs, flushOfflineOutbox, getOutboxIds, useOnlineStatus } from '../../lib/offline';
import { meQuery, securityQuery } from '../../lib/queries';
import { DEFAULT_PREFS, PREMIUM_WALLPAPERS, setPrefs, usePrefs, WALLPAPERS } from '../../lib/prefs';
import { playAppSound, type SoundPack } from '../../lib/sounds';
import { Group, Row, Segmented, ToggleRow, useSaveProfile } from './shared';
import { Header } from './ProfileSection';

export function AppearanceSection() {
  const prefs = usePrefs();
  const { upload, isUploading } = useUpload();
  const custom = async (f?: File) => {
    if (!f) return;
    try {
      setPrefs({ customWallpaper: (await upload(f)).url, wallpaper: 'custom' });
      toast.success('Wallpaper updated');
    } catch {
      toast.error('Upload failed');
    }
  };
  const Tile = ({ id, bg, premium }: { id: string; bg: string; premium?: boolean }) => (
    <button
      type="button"
      onClick={() => setPrefs({ wallpaper: id })}
      className={cn(
        'relative h-24 rounded-2xl border-2 bg-background/40 text-xs font-semibold capitalize transition',
        prefs.wallpaper === id ? 'scale-105 border-primary shadow-md' : 'border-transparent hover:scale-[1.02]',
      )}
      style={{ background: bg }}
    >
      {premium && <Crown className="absolute right-1.5 top-1.5 h-4 w-4 text-amber-400 drop-shadow" />}
      <span className="absolute bottom-1.5 left-2 rounded-full bg-background/75 px-2 py-0.5">{id}</span>
    </button>
  );
  return (
    <div className="space-y-2">
      <Header title="Appearance" action={<ThemeToggle />} />
      <Group title="Message text size">
        <Segmented
          value={prefs.fontSize}
          onChange={v => setPrefs({ fontSize: v })}
          options={[
            { value: 'sm', label: 'Small' },
            { value: 'md', label: 'Medium' },
            { value: 'lg', label: 'Large' },
          ]}
        />
      </Group>
      <Group title="Bubble style">
        <Segmented
          value={prefs.bubbleStyle}
          onChange={v => setPrefs({ bubbleStyle: v })}
          options={[
            { value: 'gradient', label: 'Gradient' },
            { value: 'glass', label: 'Glass' },
            { value: 'solid', label: 'Solid' },
          ]}
        />
      </Group>
      <Group title="Bubble corners">
        <Segmented
          value={prefs.bubbleRadius}
          onChange={v => setPrefs({ bubbleRadius: v })}
          options={[
            { value: 'rounded', label: 'Rounded' },
            { value: 'soft', label: 'Soft' },
            { value: 'compact', label: 'Compact' },
          ]}
        />
      </Group>
      <Group title="Chat list density">
        <ToggleRow
          label="Compact chat list"
          text="Show more chats on screen with tighter spacing"
          checked={prefs.compactList}
          onChange={v => setPrefs({ compactList: v })}
        />
      </Group>
      <Group title="Chat wallpaper">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Object.entries(WALLPAPERS).map(([k, v]) => (
            <Tile key={k} id={k} bg={v} />
          ))}
        </div>
      </Group>
      <Group title="Premium wallpapers" note="Exclusive gradients and patterns — or upload your own photo.">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Object.entries(PREMIUM_WALLPAPERS).map(([k, v]) => (
            <Tile key={k} id={k} bg={v} premium />
          ))}
          <label
            className={cn(
              'relative grid h-24 cursor-pointer place-items-center rounded-2xl border-2 border-dashed text-xs font-semibold',
              prefs.wallpaper === 'custom' ? 'border-primary' : 'border-primary/40',
            )}
            style={
              prefs.customWallpaper
                ? { backgroundImage: `url(${prefs.customWallpaper})`, backgroundSize: 'cover' }
                : undefined
            }
          >
            <span className="flex items-center gap-1 rounded-full bg-background/75 px-2 py-0.5">
              <Upload className="h-3 w-3" />
              {isUploading ? 'Saving…' : 'Your photo'}
            </span>
            <input type="file" accept="image/*" className="hidden" onChange={e => custom(e.target.files?.[0])} />
          </label>
        </div>
      </Group>
    </div>
  );
}

const PRIVACY: { key: string; label: string; icon: React.ReactNode; def: 'Everybody' | 'Nobody' }[] = [
  { key: 'photos', label: 'Profile Photos', icon: <Camera />, def: 'Everybody' },
  { key: 'bio', label: 'Bio', icon: <FileText />, def: 'Everybody' },
  { key: 'birthday', label: 'Birthday', icon: <Cake />, def: 'Nobody' },
  { key: 'socials', label: 'Social Links', icon: <Link2 />, def: 'Everybody' },
];

export function PrivacySection() {
  const { data: me } = useSuspenseQuery(meQuery);
  const prefs = usePrefs();
  const save = useSaveProfile('Privacy updated');
  const [pinInput, setPinInput] = useState(prefs.passcode);

  const cycle = (key: string, def: string) => {
    const now = me.privacy[key] ?? def;
    save.mutate(p => ({
      ...p,
      details: { ...p.details, privacy: { ...p.details.privacy, [key]: now === 'Everybody' ? 'Nobody' : 'Everybody' } },
    }));
  };

  const savePin = () => {
    if (!/^\d{4}$/.test(pinInput)) {
      toast.error('Enter a 4-digit numeric passcode');
      return;
    }
    setPrefs({ passcode: pinInput, passcodeEnabled: true });
    sessionStorage.setItem('flout-unlocked', '1');
    toast.success('Passcode lock enabled');
  };

  return (
    <div className="space-y-2">
      <Header title="Privacy and Security" />
      <Group title="Privacy" note="Tap an item to switch between Everybody and Nobody.">
        <Row
          icon={<Eye />}
          label="Last Seen & Online"
          value={me.showLastSeen ? 'Everybody' : 'Nobody'}
          onClick={() => save.mutate(p => ({ ...p, showLastSeen: !p.showLastSeen }))}
        />
        {PRIVACY.map(i => (
          <Row
            key={i.key}
            icon={i.icon}
            label={i.label}
            value={me.privacy[i.key] ?? i.def}
            onClick={() => cycle(i.key, i.def)}
          />
        ))}
      </Group>
      <Group title="Who can call me">
        <Segmented
          value={prefs.callsPrivacy}
          onChange={v => {
            setPrefs({ callsPrivacy: v });
            toast.success('Call privacy updated');
          }}
          options={[
            { value: 'Everybody', label: 'Everybody' },
            { value: 'Contacts', label: 'Contacts' },
            { value: 'Nobody', label: 'Nobody' },
          ]}
        />
      </Group>
      <Group title="Passcode Lock" note="Protect Flout with a 4-digit PIN stored on this device.">
        <ToggleRow
          icon={<Lock />}
          label="Enable passcode lock"
          text={prefs.passcodeEnabled ? 'Lock active on reload' : 'Off'}
          checked={prefs.passcodeEnabled}
          onChange={v => {
            if (v && prefs.passcode.length !== 4) {
              toast('Set a 4-digit passcode below first');
              return;
            }
            setPrefs({ passcodeEnabled: v });
            if (v) sessionStorage.setItem('flout-unlocked', '1');
          }}
        />
        <div className="glass flex items-center gap-2 rounded-2xl px-4 py-2.5">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pinInput}
            onChange={e => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="4-digit PIN"
            className="min-w-0 flex-1 bg-transparent text-sm tracking-[0.4em] outline-none placeholder:tracking-normal placeholder:text-muted-foreground"
          />
          <button type="button" onClick={savePin} className="btn-glow min-h-[38px] rounded-full px-4 text-xs font-semibold">
            Save PIN
          </button>
        </div>
      </Group>
      <Group title="Messages">
        <ToggleRow
          icon={<CheckCheck />}
          label="Read Receipts"
          text="If off, you won't send or see read ticks"
          checked={me.readReceipts}
          onChange={v => save.mutate(p => ({ ...p, readReceipts: v }))}
        />
      </Group>
      <Group title="Security">
        <ToggleRow
          icon={<Mail />}
          label="Email security alerts"
          text="Sign-ins, new devices and account changes"
          checked={me.emailAlerts}
          onChange={v => save.mutate(p => ({ ...p, emailAlerts: v }))}
        />
      </Group>
      <ActivityLog />
    </div>
  );
}

function ActivityLog() {
  const { data } = useSuspenseQuery(securityQuery);
  const qc = useQueryClient();
  const mark = useMutation({
    mutationFn: () => markSecurityRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['securityEvents'] }),
  });
  useEffect(() => {
    if (data.some(e => !e.read)) mark.mutate();
    // Opening the log counts as reading it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Group title="Recent activity">
      {data.length === 0 && <p className="px-1 text-sm text-muted-foreground">No activity yet.</p>}
      {data.slice(0, 12).map(e => (
        <div key={e.id} className="glass rounded-2xl px-4 py-3">
          <p className="font-semibold">{e.title}</p>
          <p className="text-xs text-muted-foreground">
            {e.device && `${e.device} · `}
            {e.createdAt && format(new Date(e.createdAt), 'PPp')}
          </p>
        </div>
      ))}
    </Group>
  );
}

const SOUND_PACKS: { value: SoundPack; label: string }[] = [
  { value: 'telegram', label: 'Telegram' },
  { value: 'frosted', label: 'Frosted' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'crystal', label: 'Crystal' },
];

export function NotificationsSection() {
  const prefs = usePrefs();
  const ask = async (v: boolean) => {
    if (v && 'Notification' in window && Notification.permission !== 'granted') {
      if ((await Notification.requestPermission()) !== 'granted') {
        return toast.error('Notifications are blocked in your browser settings');
      }
    }
    setPrefs({ notifications: v });
  };
  return (
    <div className="space-y-2">
      <Header title="Notifications and Sounds" />
      <Group title="Notifications">
        <ToggleRow
          label="Desktop notifications"
          text="New messages while Flout is in the background"
          checked={prefs.notifications}
          onChange={ask}
        />
        <ToggleRow
          label="Haptic vibration"
          text="Gentle buzz for incoming messages and calls on mobile"
          checked={prefs.vibrate}
          onChange={v => setPrefs({ vibrate: v })}
        />
      </Group>
      <Group title="Sound pack" note="Choose the synthesized sound signature across Flout.">
        <Segmented
          value={prefs.soundPack}
          onChange={v => {
            setPrefs({ soundPack: v });
            playAppSound('receive', true);
          }}
          options={SOUND_PACKS}
        />
        <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3">
          <Volume2 className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={prefs.soundVolume}
            onChange={e => setPrefs({ soundVolume: parseFloat(e.target.value) })}
            className="flex-1 accent-primary"
            aria-label="Sound volume"
          />
          <span className="w-10 text-right text-xs font-semibold tabular-nums">
            {Math.round(prefs.soundVolume * 100)}%
          </span>
        </div>
      </Group>
      <Group title="Individual sound effects">
        <ToggleRow
          label="Master sounds"
          text="Enable or mute all sound effects"
          checked={prefs.sounds}
          onChange={v => {
            setPrefs({ sounds: v });
            if (v) playAppSound('receive', true);
          }}
        />
        <ToggleRow
          label="Sending message"
          checked={prefs.soundSend}
          onChange={v => {
            setPrefs({ soundSend: v });
            if (v) playAppSound('send', true);
          }}
        />
        <ToggleRow
          label="Receiving message"
          checked={prefs.soundReceive}
          onChange={v => {
            setPrefs({ soundReceive: v });
            if (v) playAppSound('receive', true);
          }}
        />
        <ToggleRow
          label="Reactions & pins"
          checked={prefs.soundReactions}
          onChange={v => {
            setPrefs({ soundReactions: v });
            if (v) playAppSound('reaction', true);
          }}
        />
        <ToggleRow
          label="Call ringtones & tones"
          checked={prefs.soundCalls}
          onChange={v => {
            setPrefs({ soundCalls: v });
            if (v) playAppSound('call-connect', true);
          }}
        />
      </Group>
      <Group title="Preview sounds">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([
            ['send', 'Send'],
            ['receive', 'Receive'],
            ['reaction', 'Reaction'],
            ['pin', 'Pin'],
          ] as const).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => playAppSound(kind, true)}
              className="glass min-h-[44px] rounded-2xl px-3 text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
            >
              Play {label}
            </button>
          ))}
        </div>
      </Group>
    </div>
  );
}

export function CallsSection() {
  const prefs = usePrefs();
  return (
    <div className="space-y-2">
      <Header title="Calls & Media" />
      <Group title="Audio & Video defaults">
        <ToggleRow
          icon={<Mic />}
          label="Start calls muted"
          text="Join voice and video calls with your microphone muted"
          checked={prefs.callStartMuted}
          onChange={v => setPrefs({ callStartMuted: v })}
        />
        <ToggleRow
          icon={<Phone />}
          label="Noise suppression"
          text="Filter background noise during voice and video calls"
          checked={prefs.callNoiseSuppression}
          onChange={v => setPrefs({ callNoiseSuppression: v })}
        />
        <ToggleRow
          icon={<Video />}
          label="HD video calling"
          text="Request crisp 720p video when camera hardware supports it"
          checked={prefs.callHdVideo}
          onChange={v => setPrefs({ callHdVideo: v })}
        />
      </Group>
      <Group title="Who can call me">
        <Segmented
          value={prefs.callsPrivacy}
          onChange={v => setPrefs({ callsPrivacy: v })}
          options={[
            { value: 'Everybody', label: 'Everybody' },
            { value: 'Contacts', label: 'Contacts' },
            { value: 'Nobody', label: 'Nobody' },
          ]}
        />
      </Group>
      <Group title="Test call tones">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([
            ['ring-in', 'Incoming'],
            ['ring-out', 'Dialing'],
            ['call-connect', 'Connect'],
            ['call-end', 'Hang up'],
          ] as const).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => playAppSound(kind, true)}
              className="glass min-h-[44px] rounded-2xl px-3 text-xs font-semibold transition hover:bg-primary/15 active:scale-95"
            >
              {label}
            </button>
          ))}
        </div>
      </Group>
    </div>
  );
}

export function DataSection() {
  const prefs = usePrefs();
  const qc = useQueryClient();
  const isOnline = useOnlineStatus();
  const [used, setUsed] = useState(0);
  const [queued, setQueued] = useState(() => getOutboxIds().length);

  useEffect(() => {
    navigator.storage?.estimate?.().then(e => setUsed(e.usage ?? 0));
    const sync = () => setQueued(getOutboxIds().length);
    window.addEventListener('flout-outbox-change', sync);
    return () => window.removeEventListener('flout-outbox-change', sync);
  }, []);

  const syncNow = () => {
    const count = flushOfflineOutbox();
    setQueued(0);
    qc.invalidateQueries({ queryKey: ['messages'] });
    qc.invalidateQueries({ queryKey: ['conversations'] });
    toast.success(count > 0 ? `Synced ${count} offline message${count === 1 ? '' : 's'}` : 'All messages are synced');
  };

  const clearMedia = async () => {
    await clearOfflineBlobs();
    qc.clear();
    qc.invalidateQueries();
    toast.success('Offline media cache cleared');
    navigator.storage?.estimate?.().then(e => setUsed(e.usage ?? 0));
  };

  return (
    <div className="space-y-2">
      <Header title="Data and Storage" />
      <Group title="Connection & offline queue">
        <Row
          icon={isOnline ? <Wifi className="text-emerald-500" /> : <WifiOff className="text-amber-500" />}
          label="Network status"
          value={isOnline ? 'Online' : 'Offline mode'}
        />
        <Row
          icon={<RefreshCw />}
          label="Queued offline messages"
          value={`${queued} pending`}
          onClick={syncNow}
        />
        <ToggleRow
          label="Show offline banner"
          text="Display status pill when sending messages offline"
          checked={prefs.showOfflineBanner}
          onChange={v => setPrefs({ showOfflineBanner: v })}
        />
      </Group>
      <Group title="Auto-download & drafts">
        <ToggleRow
          label="Save message drafts"
          text="Keep unsent text when switching between chats"
          checked={prefs.saveDrafts}
          onChange={v => setPrefs({ saveDrafts: v })}
        />
        <ToggleRow
          label="Auto-download media"
          text="Cache received photos and voice notes for offline replay"
          checked={prefs.autoDownloadMedia}
          onChange={v => setPrefs({ autoDownloadMedia: v })}
        />
        <ToggleRow
          label="Auto-play videos"
          text="Start videos muted as they appear"
          checked={prefs.autoplayVideos}
          onChange={v => setPrefs({ autoplayVideos: v })}
        />
      </Group>
      <Group title="Storage usage" note="Clearing the cache removes locally cached files; messages remain.">
        <Row label="Cache on this device" value={`${(used / 1024 / 1024).toFixed(1)} MB`} />
        <Row icon={<Trash2 />} label="Clear media & query cache" onClick={clearMedia} />
      </Group>
      <Group title="Chats">
        <Row
          label="Enter to send"
          value={prefs.enterToSend ? 'On' : 'Off'}
          onClick={() => setPrefs({ enterToSend: !prefs.enterToSend })}
        />
      </Group>
    </div>
  );
}

export function PowerSection() {
  const prefs = usePrefs();
  return (
    <div className="space-y-2">
      <Header title="Power Saving" />
      <Group title="Glass blur intensity" note="Lowering blur saves GPU and battery on older phones.">
        <Segmented
          value={prefs.glassBlur}
          onChange={v => setPrefs({ glassBlur: v })}
          options={[
            { value: 'full', label: 'Full' },
            { value: 'light', label: 'Light' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </Group>
      <Group note="Reduce animations to save battery on older devices.">
        <ToggleRow
          label="Reduce animations"
          text="Turns off motion effects across the app"
          checked={prefs.reduceMotion}
          onChange={v => setPrefs({ reduceMotion: v })}
        />
        <ToggleRow
          label="Auto-play videos"
          checked={prefs.autoplayVideos}
          onChange={v => setPrefs({ autoplayVideos: v })}
        />
      </Group>
    </div>
  );
}

const FOLDERS = ['Unread', 'Personal', 'Groups', 'Pinned'];
export function FoldersSection() {
  const prefs = usePrefs();
  const toggle = (f: string, on: boolean) =>
    setPrefs({
      folders: on ? FOLDERS.filter(x => x === f || prefs.folders.includes(x)) : prefs.folders.filter(x => x !== f),
    });
  return (
    <div className="space-y-2">
      <Header title="Chat Folders" />
      <Group note="Folders appear as tabs above your chat list.">
        <Row label="All Chats" value="Always shown" />
        {FOLDERS.map(f => (
          <ToggleRow
            key={f}
            label={f}
            text={
              f === 'Unread'
                ? 'Chats with new messages'
                : f === 'Personal'
                  ? 'One-to-one chats'
                  : f === 'Groups'
                    ? 'Group chats'
                    : 'Chats you pinned to the top'
            }
            checked={prefs.folders.includes(f)}
            onChange={v => toggle(f, v)}
          />
        ))}
      </Group>
    </div>
  );
}

export function DevicesSection() {
  const { data } = useSuspenseQuery(securityQuery);
  const devices = [...new Map(data.filter(e => e.device).map(e => [e.device, e])).values()];
  return (
    <div className="space-y-2">
      <Header title="Devices" />
      <Group title="Install Flout App" note="Install Flout for instant launch, standalone window, and full offline messaging.">
        <PWAInstallButton variant="row" />
      </Group>
      <Group title="Sessions" note="Devices you've signed in from recently.">
        {devices.length === 0 && <p className="px-1 text-sm text-muted-foreground">No devices recorded yet.</p>}
        {devices.map((d, i) => (
          <div key={d.id} className="glass flex items-center gap-4 rounded-2xl px-4 py-3">
            <Laptop className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <p className="font-semibold">
                {d.device}
                {i === 0 && <span className="ml-2 text-xs text-primary">latest</span>}
              </p>
              <p className="text-xs text-muted-foreground">{d.createdAt && format(new Date(d.createdAt), 'PPp')}</p>
            </div>
          </div>
        ))}
        <Row label="Sign out of this device" onClick={() => logout()} className="text-destructive" />
      </Group>
    </div>
  );
}

export function LanguageSection() {
  const prefs = usePrefs();
  return (
    <div className="space-y-2">
      <Header title="Language" />
      <Group title="Interface language">
        <Row label="English" value="✓" />
      </Group>
      <Group title="Time format">
        <Segmented
          value={prefs.timeFormat}
          onChange={v => setPrefs({ timeFormat: v })}
          options={[
            { value: '12h', label: '12-hour' },
            { value: '24h', label: '24-hour' },
          ]}
        />
      </Group>
      <Group title="Dates">
        <ToggleRow
          label="Relative dates"
          text="Show Today and Yesterday instead of full dates"
          checked={prefs.relativeDates}
          onChange={v => setPrefs({ relativeDates: v })}
        />
      </Group>
    </div>
  );
}

export function AdvancedSection() {
  const qc = useQueryClient();
  const [confirmReset, setConfirmReset] = useState(false);

  const downloadExport = () => {
    const json = exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flout-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Backup exported');
  };

  const doResetDemo = () => {
    resetDemoData();
    qc.clear();
    qc.invalidateQueries();
    setConfirmReset(false);
    toast.success('Demo conversations restored');
  };

  return (
    <div className="space-y-2">
      <Header title="Advanced" />
      <Group title="Data export" note="Download a JSON backup of your chats, contacts, and messages.">
        <Row icon={<Download />} label="Export chat history (JSON)" onClick={downloadExport} />
      </Group>
      <Group note="Resets appearance, sounds, folders and other settings on this device.">
        <Row
          icon={<RotateCcw />}
          label="Reset all preferences"
          onClick={() => {
            setPrefs(DEFAULT_PREFS);
            toast.success('Settings reset');
          }}
        />
        <Row
          icon={<Trash2 />}
          label="Reset demo data"
          onClick={() => setConfirmReset(true)}
          className="text-destructive"
        />
      </Group>
      <Group>
        <Row label="Sign out" onClick={() => logout()} className="text-destructive" />
      </Group>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset demo data?"
        description="This restores the default sample chats and clears any local changes you made."
        confirmLabel="Reset data"
        destructive
        onConfirm={doResetDemo}
      />
    </div>
  );
}
