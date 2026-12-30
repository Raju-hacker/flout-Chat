import { DEMO_USER, getStoredUser, updateProfile as updateAuthProfile, type AuthUser } from './zite-compat/auth';
import { ZiteError } from './zite-compat/start';
import {
  ensureMemberForGoogleUser,
  loadStore,
  mutateStore,
  resetStore,
  type CallData,
  type ProfileDetails,
  type StoredConversation,
  type StoredProfile,
  type Visibility,
} from './zite-compat/store';
import { enqueueOfflineMessage } from './offline';

export const ONLINE_WINDOW_MS = 60_000;

export type ProfileView = {
  userId: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  lastSeen: string | null;
  online: boolean;
  hidden: boolean;
  lastName: string;
  nameColor: string;
  birthday: string | null;
  socials: Record<string, string>;
};

export type { ProfileDetails, Visibility };

function currentUser(): AuthUser {
  return getStoredUser() ?? DEMO_USER;
}

function isOnline(lastSeen?: string | null) {
  return !!lastSeen && Date.now() - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
}

function shows(d: ProfileDetails, key: string, def: Visibility = 'Everybody') {
  return (d.privacy?.[key] ?? def) === 'Everybody';
}

function toProfileView(p: StoredProfile, self = false): ProfileView {
  const hidden = !self && p.showLastSeen === false;
  const d = p.details ?? {};
  return {
    userId: p.userId,
    displayName: p.displayName || 'Flout user',
    username: p.username ?? '',
    bio: self || shows(d, 'bio') ? p.bio ?? '' : '',
    avatarUrl: self || shows(d, 'photos') ? p.avatarUrl || null : null,
    lastName: d.lastName ?? '',
    nameColor: d.nameColor ?? '',
    birthday: self || shows(d, 'birthday', 'Nobody') ? d.birthday ?? null : null,
    socials: self || shows(d, 'socials') ? d.socials ?? {} : {},
    lastSeen: hidden ? null : p.lastSeen ?? null,
    online: !hidden && isOnline(p.lastSeen),
    hidden,
  };
}

function ensureProfile(user: AuthUser): StoredProfile {
  return mutateStore(store => {
    const existing = store.profiles.find(p => p.userId === user.id);
    if (existing) return existing;
    const base = (user.email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9_]/g, '');
    const created: StoredProfile = {
      id: `prof-${user.id}`,
      userId: user.id,
      displayName: user.firstName || user.name || base,
      username: `${base}${Math.floor(Math.random() * 900 + 100)}`,
      bio: '',
      avatarUrl: user.image ?? null,
      lastSeen: new Date().toISOString(),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: { lastName: user.lastName ?? '', nameColor: '', birthday: '', socials: {}, privacy: {} },
    };
    store.profiles.push(created);
    return created;
  });
}

function requireConversation(id: string, userId: string): StoredConversation {
  const convo = loadStore().conversations.find(c => c.id === id);
  if (!convo || !convo.members.includes(userId)) {
    throw new ZiteError('NOT_FOUND', 'Chat not found');
  }
  return convo;
}

function previewFor(kind: string, body: string, fileName?: string | null) {
  if (kind === 'Sticker') return `${body} Sticker`;
  if (kind === 'Voice') return '🎤 Voice message';
  if (kind === 'Call') return body.startsWith('video') ? '📹 Video call' : '📞 Voice call';
  if (kind === 'GIF') return '🎞️ GIF';
  return body.trim() || `📎 ${fileName ?? 'File'}`;
}

export async function getMe() {
  const user = currentUser();
  const p = ensureProfile(user);
  return {
    ...toProfileView(p, true),
    privacy: p.details?.privacy ?? {},
    email: user.email,
    emailAlerts: p.emailAlerts !== false,
    showLastSeen: p.showLastSeen !== false,
    readReceipts: p.readReceipts !== false,
  };
}

export async function heartbeat({ data }: { data: { online: boolean } }) {
  const user = currentUser();
  ensureProfile(user);
  const at = data.online ? Date.now() : Date.now() - 61_000;
  mutateStore(store => {
    const p = store.profiles.find(x => x.userId === user.id);
    if (p) p.lastSeen = new Date(at).toISOString();
  });
  return { ok: true };
}

export async function registerSession({ data }: { data: { deviceId: string; device: string } }) {
  const user = currentUser();
  ensureProfile(user);
  return mutateStore(store => {
    const last = store.securityEvents
      .filter(e => e.userId === user.id && e.deviceId === data.deviceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

    if (!last) {
      store.securityEvents.unshift({
        id: `sec-${crypto.randomUUID()}`,
        userId: user.id,
        kind: 'New device',
        title: 'New sign-in from a new device',
        details: 'your Flout account was just signed in on a device we have not seen before.',
        device: data.device,
        deviceId: data.deviceId,
        read: false,
        createdAt: new Date().toISOString(),
      });
      return { event: 'new-device' as const };
    }

    if (Date.now() - new Date(last.createdAt).getTime() > 12 * 3600_000) {
      store.securityEvents.unshift({
        id: `sec-${crypto.randomUUID()}`,
        userId: user.id,
        kind: 'Sign-in',
        title: 'Sign-in confirmed',
        details: 'we confirmed a new sign-in to your Flout account.',
        device: data.device,
        deviceId: data.deviceId,
        read: false,
        createdAt: new Date().toISOString(),
      });
      return { event: 'sign-in' as const };
    }

    return { event: 'none' as const };
  });
}

export async function searchPeople({ data }: { data: { q: string } }) {
  const user = currentUser();
  const term = data.q.trim().toLowerCase();
  const store = loadStore();
  return store.profiles
    .filter(p => p.userId !== user.id && (user.id === 'user-me' || p.userId !== 'user-me'))
    .filter(p => !term || p.displayName.toLowerCase().includes(term) || p.username.toLowerCase().includes(term))
    .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''))
    .slice(0, 30)
    .map(p => toProfileView(p));
}

export async function listPinnedContacts() {
  const user = currentUser();
  const store = loadStore();
  const pinnedIds = store.pinnedContacts ?? [];
  return pinnedIds
    .map(uid => store.profiles.find(p => p.userId === uid))
    .filter((p): p is StoredProfile => !!p && p.userId !== user.id)
    .map(p => toProfileView(p));
}

export async function togglePinContact({ data }: { data: { userId: string } }) {
  return mutateStore(store => {
    store.pinnedContacts ??= [];
    const idx = store.pinnedContacts.indexOf(data.userId);
    if (idx >= 0) {
      store.pinnedContacts.splice(idx, 1);
      return { pinned: false };
    }
    store.pinnedContacts.unshift(data.userId);
    return { pinned: true };
  });
}

export async function listConversations() {
  const user = currentUser();
  const store = loadStore();
  const byUser = new Map(store.profiles.map(p => [p.userId, toProfileView(p)]));

  return store.conversations
    .filter(c => c.members.includes(user.id))
    .sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return (b.lastMessageAt || b.createdAt).localeCompare(a.lastMessageAt || a.createdAt);
    })
    .slice(0, 200)
    .map(c => {
      const others = c.members
        .filter(m => m !== user.id)
        .map(m => byUser.get(m))
        .filter(Boolean) as ProfileView[];
      const direct = c.kind !== 'Group';
      const peer = direct ? others[0] : undefined;
      const lastRead = c.readState[user.id] ?? '1970-01-01T00:00:00.000Z';
      const unread = store.messages.filter(
        m => m.conversationId === c.id && m.senderId !== user.id && m.sentAt > lastRead,
      ).length;
      return {
        id: c.id,
        kind: direct ? ('Direct' as const) : ('Group' as const),
        title: direct ? (others.length ? peer?.displayName ?? 'Flout user' : 'Saved Messages') : c.title || 'Group',
        peer: peer ?? null,
        memberCount: c.members.length,
        onlineCount: others.filter(o => o.online).length,
        preview: c.lastMessagePreview ?? '',
        lastMessageAt: c.lastMessageAt ?? null,
        unread,
        pinned: !!c.pinned,
        muted: !!c.muted,
        archived: !!c.archived,
        pinnedMessageId: c.pinnedMessageId ?? null,
        contactPinned: peer ? (store.pinnedContacts ?? []).includes(peer.userId) : false,
      };
    });
}

export async function startDirect({ data }: { data: { userId: string } }) {
  const me = currentUser().id;
  const members = data.userId === me ? [me] : [me, data.userId];
  return mutateStore(store => {
    const existing = store.conversations.find(
      c => c.kind === 'Direct' && c.members.length === members.length && members.every(m => c.members.includes(m)),
    );
    if (existing) {
      if (existing.archived) existing.archived = false;
      return { id: existing.id };
    }
    if (data.userId !== me && !store.profiles.some(p => p.userId === data.userId)) {
      throw new ZiteError('NOT_FOUND', 'User not found');
    }
    const created: StoredConversation = {
      id: `conv-${crypto.randomUUID()}`,
      title: 'Direct',
      kind: 'Direct',
      members,
      lastMessagePreview: '',
      lastMessageAt: new Date().toISOString(),
      readState: { [me]: new Date().toISOString() },
      pinned: false,
      muted: false,
      archived: false,
      pinnedMessageId: null,
      createdAt: new Date().toISOString(),
    };
    store.conversations.unshift(created);
    return { id: created.id };
  });
}

export async function createGroup({ data }: { data: { title: string; userIds: string[] } }) {
  const me = currentUser().id;
  const title = data.title.trim();
  if (!title) throw new ZiteError('BAD_REQUEST', 'Group title is required');
  return mutateStore(store => {
    const created: StoredConversation = {
      id: `conv-${crypto.randomUUID()}`,
      title,
      kind: 'Group',
      members: [...new Set([me, ...data.userIds])],
      lastMessagePreview: 'Group created',
      lastMessageAt: new Date().toISOString(),
      readState: { [me]: new Date().toISOString() },
      pinned: false,
      muted: false,
      archived: false,
      pinnedMessageId: null,
      createdAt: new Date().toISOString(),
    };
    store.conversations.unshift(created);
    return { id: created.id };
  });
}

export async function togglePinConversation({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  return mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.id)!;
    c.pinned = !c.pinned;
    return { pinned: c.pinned };
  });
}

export async function toggleMuteConversation({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  return mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.id)!;
    c.muted = !c.muted;
    return { muted: c.muted };
  });
}

export async function toggleArchiveConversation({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  return mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.id)!;
    c.archived = !c.archived;
    if (c.archived) c.pinned = false;
    return { archived: c.archived };
  });
}

export async function markConversationUnread({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.id)!;
    c.readState[user.id] = '1970-01-01T00:00:00.000Z';
  });
}

export async function markConversationRead({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.id)!;
    c.readState[user.id] = new Date().toISOString();
  });
}

export async function clearConversationMessages({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  mutateStore(store => {
    store.messages = store.messages.filter(m => m.conversationId !== data.id);
    const c = store.conversations.find(x => x.id === data.id);
    if (c) {
      c.lastMessagePreview = '';
      c.pinnedMessageId = null;
    }
  });
}

export async function deleteConversation({ data }: { data: { id: string } }) {
  const user = currentUser();
  requireConversation(data.id, user.id);
  mutateStore(store => {
    store.messages = store.messages.filter(m => m.conversationId !== data.id);
    store.conversations = store.conversations.filter(c => c.id !== data.id);
  });
}

export async function pinMessage({ data }: { data: { conversationId: string; messageId: string | null } }) {
  const user = currentUser();
  requireConversation(data.conversationId, user.id);
  mutateStore(store => {
    const c = store.conversations.find(x => x.id === data.conversationId)!;
    c.pinnedMessageId = data.messageId;
  });
}

export async function getConversation({ data }: { data: { id: string } }) {
  const user = currentUser();
  const c = requireConversation(data.id, user.id);
  const store = loadStore();
  const members = c.members
    .map(uid => store.profiles.find(p => p.userId === uid))
    .filter(Boolean)
    .map(p => toProfileView(p!, p!.userId === user.id));
  const others = members.filter(m => m.userId !== user.id);
  const direct = c.kind !== 'Group';
  const peer = direct ? others[0] ?? null : null;
  return {
    id: c.id,
    kind: direct ? ('Direct' as const) : ('Group' as const),
    title: direct ? peer?.displayName ?? 'Saved Messages' : c.title || 'Group',
    peer,
    members,
    pinned: !!c.pinned,
    muted: !!c.muted,
    archived: !!c.archived,
    pinnedMessageId: c.pinnedMessageId ?? null,
    contactPinned: peer ? (store.pinnedContacts ?? []).includes(peer.userId) : false,
  };
}

export async function listMessages({ data }: { data: { conversationId: string } }) {
  const user = currentUser();
  requireConversation(data.conversationId, user.id);
  return mutateStore(store => {
    const convo = store.conversations.find(c => c.id === data.conversationId)!;
    const msgs = store.messages
      .filter(m => m.conversationId === data.conversationId)
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
      .slice(-500)
      .map(m => ({
        id: m.id,
        body: m.body,
        senderId: m.senderId,
        fileUrl: m.fileUrl,
        fileName: m.fileName,
        fileSize: m.fileSize,
        fileType: m.fileType,
        kind: m.kind as string,
        replyTo: m.replyTo,
        forwardedFrom: m.forwardedFrom ?? null,
        durationSec: m.durationSec ?? null,
        callData: m.callData ?? null,
        reactions: m.reactions,
        edited: m.edited,
        offlineQueued: !!m.offlineQueued,
        sentAt: m.sentAt,
      }));

    const latest = msgs[msgs.length - 1]?.sentAt;
    const me = store.profiles.find(p => p.userId === user.id);
    const shareReceipts = me?.readReceipts !== false;
    if (latest && (!convo.readState[user.id] || convo.readState[user.id] < latest)) {
      convo.readState[user.id] = new Date().toISOString();
      if (!shareReceipts) convo.readState[`_${user.id}`] = '1';
      else delete convo.readState[`_${user.id}`];
    }
    const othersRead = Object.entries(convo.readState)
      .filter(([k]) => k !== user.id && !k.startsWith('_') && !convo.readState[`_${k}`])
      .map(([, v]) => v)
      .sort();
    return { messages: msgs, peerReadAt: othersRead[othersRead.length - 1] ?? null };
  });
}

export async function sendMessage({
  data,
}: {
  data: {
    conversationId: string;
    body: string;
    kind?: 'Text' | 'Sticker' | 'GIF' | 'File' | 'Call' | 'Voice';
    replyTo?: string;
    forwardedFrom?: string;
    durationSec?: number;
    file?: { url: string; name: string; size: number; type: string };
  };
}) {
  const user = currentUser();
  const kind = data.kind ?? 'Text';
  if (!data.body.trim() && !data.file) throw new ZiteError('BAD_REQUEST', 'Message is empty');
  requireConversation(data.conversationId, user.id);

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const now = new Date().toISOString();
  const preview = previewFor(kind, data.body, data.file?.name);

  return mutateStore(store => {
    const id = `msg-${crypto.randomUUID()}`;
    store.messages.push({
      id,
      conversationId: data.conversationId,
      senderId: user.id,
      body: data.body.trim(),
      kind,
      fileUrl: data.file?.url ?? null,
      fileName: data.file?.name ?? null,
      fileSize: data.file?.size ?? null,
      fileType: data.file?.type ?? null,
      replyTo: data.replyTo ?? null,
      forwardedFrom: data.forwardedFrom ?? null,
      durationSec: data.durationSec ?? null,
      reactions: {},
      edited: false,
      callData: null,
      offlineQueued: isOffline,
      sentAt: now,
    });
    if (isOffline) enqueueOfflineMessage(id);
    const convo = store.conversations.find(c => c.id === data.conversationId);
    if (convo) {
      convo.lastMessagePreview = preview.slice(0, 120);
      convo.lastMessageAt = now;
      convo.readState[user.id] = now;
    }
    return { id, offlineQueued: isOffline };
  });
}

export async function forwardMessages({
  data,
}: {
  data: { messageIds: string[]; targetConversationId: string };
}) {
  const user = currentUser();
  requireConversation(data.targetConversationId, user.id);
  const store = loadStore();
  const byUser = new Map(store.profiles.map(p => [p.userId, p.displayName]));
  const items = data.messageIds
    .map(id => store.messages.find(m => m.id === id))
    .filter((m): m is NonNullable<typeof m> => !!m);

  for (const m of items) {
    await sendMessage({
      data: {
        conversationId: data.targetConversationId,
        body: m.body,
        kind: m.kind,
        forwardedFrom: m.forwardedFrom || byUser.get(m.senderId) || 'Flout user',
        durationSec: m.durationSec ?? undefined,
        file: m.fileUrl
          ? { url: m.fileUrl, name: m.fileName ?? 'file', size: m.fileSize ?? 0, type: m.fileType ?? 'application/octet-stream' }
          : undefined,
      },
    });
  }
  return { count: items.length };
}

export async function deleteMessage({ data }: { data: { id: string } }) {
  const user = currentUser();
  mutateStore(store => {
    const m = store.messages.find(x => x.id === data.id && x.senderId === user.id);
    if (!m) throw new ZiteError('NOT_FOUND', 'Message not found');
    const convId = m.conversationId;
    store.messages = store.messages.filter(x => x.id !== data.id);
    const c = store.conversations.find(x => x.id === convId);
    if (c && c.pinnedMessageId === data.id) c.pinnedMessageId = null;
    if (c) {
      const last = store.messages
        .filter(x => x.conversationId === convId)
        .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
        .at(-1);
      c.lastMessagePreview = last ? previewFor(last.kind, last.body, last.fileName) : '';
    }
  });
}

export async function bulkDeleteMessages({ data }: { data: { ids: string[] } }) {
  const user = currentUser();
  const idSet = new Set(data.ids);
  mutateStore(store => {
    store.messages = store.messages.filter(m => !(idSet.has(m.id) && m.senderId === user.id));
    for (const c of store.conversations) {
      if (c.pinnedMessageId && idSet.has(c.pinnedMessageId)) c.pinnedMessageId = null;
    }
  });
}

export async function editMessage({ data }: { data: { id: string; body: string } }) {
  const user = currentUser();
  const body = data.body.trim();
  if (!body) throw new ZiteError('BAD_REQUEST', 'Message cannot be empty');
  mutateStore(store => {
    const m = store.messages.find(x => x.id === data.id && x.senderId === user.id);
    if (!m) throw new ZiteError('NOT_FOUND', 'Message not found');
    m.body = body;
    m.edited = true;
  });
}

export async function reactToMessage({ data }: { data: { id: string; emoji: string } }) {
  const user = currentUser();
  mutateStore(store => {
    const m = store.messages.find(x => x.id === data.id);
    if (!m) throw new ZiteError('NOT_FOUND', 'Message not found');
    const who = new Set(m.reactions[data.emoji] ?? []);
    if (who.has(user.id)) who.delete(user.id);
    else who.add(user.id);
    if (who.size) m.reactions[data.emoji] = [...who];
    else delete m.reactions[data.emoji];
  });
}

export async function getLinkPreview({ data: _data }: { data: { url: string } }) {
  return null as {
    url: string;
    site: string;
    title: string | null;
    description: string | null;
    image: string | null;
  } | null;
}

type GifEntry = {
  id: string;
  url: string;
  preview: string;
  title: string;
  tags: string;
  category: string;
};

const NOTO_GIF = (code: string) => `https://fonts.gstatic.com/s/e/notoemoji/latest/${code}/512.gif`;

const BUILTIN_GIFS: GifEntry[] = [
  { id: 'noto-joy', url: NOTO_GIF('1f602'), preview: NOTO_GIF('1f602'), title: 'Tears of Joy', tags: 'laugh lol funny happy haha cry', category: 'Reactions' },
  { id: 'noto-rofl', url: NOTO_GIF('1f923'), preview: NOTO_GIF('1f923'), title: 'ROFL', tags: 'laugh rolling floor funny lol lmao', category: 'Funny' },
  { id: 'noto-heart-eyes', url: NOTO_GIF('1f60d'), preview: NOTO_GIF('1f60d'), title: 'Heart Eyes', tags: 'love crush adore wow cute', category: 'Love' },
  { id: 'noto-hearts-face', url: NOTO_GIF('1f970'), preview: NOTO_GIF('1f970'), title: 'In Love', tags: 'love hearts warm happy cute', category: 'Love' },
  { id: 'noto-kiss', url: NOTO_GIF('1f618'), preview: NOTO_GIF('1f618'), title: 'Blowing a Kiss', tags: 'kiss love heart flirt bye', category: 'Love' },
  { id: 'noto-cool', url: NOTO_GIF('1f60e'), preview: NOTO_GIF('1f60e'), title: 'Cool Sunglasses', tags: 'cool chill awesome sunglasses boss', category: 'Reactions' },
  { id: 'noto-star-struck', url: NOTO_GIF('1f929'), preview: NOTO_GIF('1f929'), title: 'Star Struck', tags: 'wow amazing star excited hype', category: 'Reactions' },
  { id: 'noto-party-face', url: NOTO_GIF('1f973'), preview: NOTO_GIF('1f973'), title: 'Party Face', tags: 'party celebrate birthday yay congrats', category: 'Party' },
  { id: 'noto-smirk', url: NOTO_GIF('1f60f'), preview: NOTO_GIF('1f60f'), title: 'Smirk', tags: 'smirk sly funny cheeky grin', category: 'Funny' },
  { id: 'noto-blush', url: NOTO_GIF('1f60a'), preview: NOTO_GIF('1f60a'), title: 'Warm Smile', tags: 'smile happy cute nice thanks', category: 'Reactions' },
  { id: 'noto-wink', url: NOTO_GIF('1f609'), preview: NOTO_GIF('1f609'), title: 'Wink', tags: 'wink joke flirt gotcha ok', category: 'Reactions' },
  { id: 'noto-tongue-wink', url: NOTO_GIF('1f61c'), preview: NOTO_GIF('1f61c'), title: 'Silly Wink', tags: 'silly crazy tongue funny playful', category: 'Funny' },
  { id: 'noto-zany', url: NOTO_GIF('1f92a'), preview: NOTO_GIF('1f92a'), title: 'Zany Face', tags: 'crazy goofy wild funny silly', category: 'Funny' },
  { id: 'noto-eyebrow', url: NOTO_GIF('1f928'), preview: NOTO_GIF('1f928'), title: 'Raised Eyebrow', tags: 'sus doubt really huh skeptical', category: 'Reactions' },
  { id: 'noto-thinking', url: NOTO_GIF('1f914'), preview: NOTO_GIF('1f914'), title: 'Thinking', tags: 'think hmm wonder idea question', category: 'Reactions' },
  { id: 'noto-shush', url: NOTO_GIF('1f92b'), preview: NOTO_GIF('1f92b'), title: 'Shushing', tags: 'quiet secret shh hush', category: 'Funny' },
  { id: 'noto-giggle', url: NOTO_GIF('1f92d'), preview: NOTO_GIF('1f92d'), title: 'Oops Giggle', tags: 'oops laugh giggle surprise funny', category: 'Funny' },
  { id: 'noto-eyeroll', url: NOTO_GIF('1f644'), preview: NOTO_GIF('1f644'), title: 'Eye Roll', tags: 'whatever annoyed eye roll seriously', category: 'Reactions' },
  { id: 'noto-wow', url: NOTO_GIF('1f62e'), preview: NOTO_GIF('1f62e'), title: 'Surprised', tags: 'wow omg surprise gasp shock', category: 'Reactions' },
  { id: 'noto-mindblown', url: NOTO_GIF('1f92f'), preview: NOTO_GIF('1f92f'), title: 'Mind Blown', tags: 'mind blown explode wow omg crazy', category: 'Reactions' },
  { id: 'noto-scream', url: NOTO_GIF('1f631'), preview: NOTO_GIF('1f631'), title: 'OMG Scream', tags: 'omg scared shock panic scream', category: 'Funny' },
  { id: 'noto-loud-cry', url: NOTO_GIF('1f62d'), preview: NOTO_GIF('1f62d'), title: 'Crying', tags: 'cry sad tears sob omg', category: 'Reactions' },
  { id: 'noto-sad', url: NOTO_GIF('1f622'), preview: NOTO_GIF('1f622'), title: 'Single Tear', tags: 'sad cry sorry tear hurt', category: 'Reactions' },
  { id: 'noto-angry', url: NOTO_GIF('1f621'), preview: NOTO_GIF('1f621'), title: 'Angry', tags: 'mad angry rage furious grr', category: 'Reactions' },
  { id: 'noto-sleep', url: NOTO_GIF('1f634'), preview: NOTO_GIF('1f634'), title: 'Sleeping', tags: 'sleep tired goodnight zzz nap bored', category: 'Reactions' },
  { id: 'noto-hot', url: NOTO_GIF('1f975'), preview: NOTO_GIF('1f975'), title: 'Hot Sweat', tags: 'hot sweat heat summer phew', category: 'Funny' },
  { id: 'noto-cold', url: NOTO_GIF('1f976'), preview: NOTO_GIF('1f976'), title: 'Freezing', tags: 'cold freeze brr ice winter', category: 'Funny' },
  { id: 'noto-hug', url: NOTO_GIF('1f917'), preview: NOTO_GIF('1f917'), title: 'Warm Hug', tags: 'hug love comfort thanks cute', category: 'Love' },
  { id: 'noto-handshake', url: NOTO_GIF('1f91d'), preview: NOTO_GIF('1f91d'), title: 'Handshake', tags: 'deal agree handshake team thanks', category: 'Reactions' },
  { id: 'noto-clap', url: NOTO_GIF('1f44f'), preview: NOTO_GIF('1f44f'), title: 'Clapping', tags: 'clap applause bravo congrats yay', category: 'Party' },
  { id: 'noto-thumbsup', url: NOTO_GIF('1f44d'), preview: NOTO_GIF('1f44d'), title: 'Thumbs Up', tags: 'ok yes good great nice agree', category: 'Reactions' },
  { id: 'noto-thumbsdown', url: NOTO_GIF('1f44e'), preview: NOTO_GIF('1f44e'), title: 'Thumbs Down', tags: 'no bad nope disagree boo', category: 'Reactions' },
  { id: 'noto-wave', url: NOTO_GIF('1f44b'), preview: NOTO_GIF('1f44b'), title: 'Waving Hello', tags: 'hi hello hey wave bye welcome', category: 'Reactions' },
  { id: 'noto-pray', url: NOTO_GIF('1f64f'), preview: NOTO_GIF('1f64f'), title: 'Please & Thanks', tags: 'please thanks grateful pray namaste', category: 'Love' },
  { id: 'noto-fire', url: NOTO_GIF('1f525'), preview: NOTO_GIF('1f525'), title: 'Fire', tags: 'fire hot lit awesome flame hype', category: 'Party' },
  { id: 'noto-heart', url: NOTO_GIF('2764_fe0f'), preview: NOTO_GIF('2764_fe0f'), title: 'Red Heart', tags: 'heart love like red beating', category: 'Love' },
  { id: 'noto-two-hearts', url: NOTO_GIF('1f495'), preview: NOTO_GIF('1f495'), title: 'Two Hearts', tags: 'love hearts cute pink couple', category: 'Love' },
  { id: 'noto-party-popper', url: NOTO_GIF('1f389'), preview: NOTO_GIF('1f389'), title: 'Party Popper', tags: 'party confetti celebrate congrats yay', category: 'Party' },
  { id: 'noto-rocket', url: NOTO_GIF('1f680'), preview: NOTO_GIF('1f680'), title: 'Rocket Launch', tags: 'rocket launch ship go moon fast', category: 'Party' },
  { id: 'noto-sparkles', url: NOTO_GIF('2728'), preview: NOTO_GIF('2728'), title: 'Sparkles', tags: 'sparkles magic shine glow cute', category: 'Party' },
  { id: 'noto-cat', url: NOTO_GIF('1f431'), preview: NOTO_GIF('1f431'), title: 'Cat Face', tags: 'cat kitty cute animal pet meow', category: 'Animals' },
  { id: 'noto-cat-laugh', url: NOTO_GIF('1f639'), preview: NOTO_GIF('1f639'), title: 'Laughing Cat', tags: 'cat laugh funny lol animal meow', category: 'Animals' },
  { id: 'noto-cat-love', url: NOTO_GIF('1f63b'), preview: NOTO_GIF('1f63b'), title: 'Heart Eyes Cat', tags: 'cat love cute heart animal', category: 'Animals' },
  { id: 'noto-cat-kiss', url: NOTO_GIF('1f63d'), preview: NOTO_GIF('1f63d'), title: 'Kissing Cat', tags: 'cat kiss love cute animal', category: 'Animals' },
  { id: 'noto-unicorn', url: NOTO_GIF('1f984'), preview: NOTO_GIF('1f984'), title: 'Unicorn', tags: 'unicorn magic rainbow animal fantasy', category: 'Animals' },
  { id: 'noto-frog', url: NOTO_GIF('1f438'), preview: NOTO_GIF('1f438'), title: 'Frog', tags: 'frog meme animal cute green', category: 'Animals' },
  { id: 'noto-paw', url: NOTO_GIF('1f43e'), preview: NOTO_GIF('1f43e'), title: 'Paw Prints', tags: 'dog cat paw pet animal cute', category: 'Animals' },
  { id: 'noto-ghost', url: NOTO_GIF('1f47b'), preview: NOTO_GIF('1f47b'), title: 'Ghost', tags: 'ghost boo spooky halloween funny', category: 'Funny' },
  { id: 'noto-skull', url: NOTO_GIF('1f480'), preview: NOTO_GIF('1f480'), title: 'Dead Laughing', tags: 'skull dead lmao funny rip', category: 'Funny' },
  { id: 'noto-robot', url: NOTO_GIF('1f916'), preview: NOTO_GIF('1f916'), title: 'Robot', tags: 'robot bot tech ai funny', category: 'Funny' },
  { id: 'noto-boom', url: NOTO_GIF('1f4a5'), preview: NOTO_GIF('1f4a5'), title: 'Boom', tags: 'boom explosion wow hit bang', category: 'Party' },
  { id: 'noto-100', url: NOTO_GIF('1f4af'), preview: NOTO_GIF('1f4af'), title: '100 Percent', tags: '100 perfect true real facts agree', category: 'Party' },
  { id: 'noto-star', url: NOTO_GIF('1f31f'), preview: NOTO_GIF('1f31f'), title: 'Glowing Star', tags: 'star shine great awesome win', category: 'Party' },
  { id: 'noto-eyes', url: NOTO_GIF('1f440'), preview: NOTO_GIF('1f440'), title: 'Eyes Watching', tags: 'eyes look watching tea drama ooh', category: 'Reactions' },
  { id: 'noto-flex', url: NOTO_GIF('1f4aa'), preview: NOTO_GIF('1f4aa'), title: 'Strong Flex', tags: 'strong muscle gym win flex yes', category: 'Party' },
  { id: 'noto-trophy', url: NOTO_GIF('1f3c6'), preview: NOTO_GIF('1f3c6'), title: 'Trophy', tags: 'win champion trophy congrats first', category: 'Party' },
  { id: 'noto-crown', url: NOTO_GIF('1f451'), preview: NOTO_GIF('1f451'), title: 'Crown', tags: 'king queen crown boss legend', category: 'Party' },
  { id: 'noto-coffee', url: NOTO_GIF('2615'), preview: NOTO_GIF('2615'), title: 'Coffee Time', tags: 'coffee morning tea drink tired', category: 'Funny' },
  { id: 'noto-pizza', url: NOTO_GIF('1f355'), preview: NOTO_GIF('1f355'), title: 'Pizza', tags: 'pizza food hungry yum party', category: 'Party' },
  { id: 'noto-cake', url: NOTO_GIF('1f382'), preview: NOTO_GIF('1f382'), title: 'Birthday Cake', tags: 'birthday cake party celebrate happy', category: 'Party' },
  { id: 'noto-balloon', url: NOTO_GIF('1f388'), preview: NOTO_GIF('1f388'), title: 'Balloon', tags: 'balloon party birthday celebrate fun', category: 'Party' },
  { id: 'noto-dance', url: NOTO_GIF('1f483'), preview: NOTO_GIF('1f483'), title: 'Dancing', tags: 'dance party vibe happy celebrate', category: 'Party' },
  { id: 'noto-rainbow', url: NOTO_GIF('1f308'), preview: NOTO_GIF('1f308'), title: 'Rainbow', tags: 'rainbow happy color magic pretty', category: 'Love' },
  { id: 'noto-brain', url: NOTO_GIF('1f9e0'), preview: NOTO_GIF('1f9e0'), title: 'Big Brain', tags: 'brain smart genius idea think', category: 'Funny' },
];

export async function searchGifs({ data }: { data: { q: string } }) {
  const q = (data.q ?? '').trim();
  const apiKey = (import.meta.env?.VITE_GIPHY_API_KEY as string | undefined)?.trim();

  if (apiKey) {
    try {
      const endpoint = q
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(apiKey)}&limit=24&rating=pg-13`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            id: string;
            title?: string;
            images?: {
              original?: { url?: string };
              fixed_width?: { url?: string };
              fixed_width_small?: { url?: string };
            };
          }>;
        };
        const gifs = (json.data ?? [])
          .map(item => {
            const url = item.images?.original?.url || item.images?.fixed_width?.url || '';
            const preview = item.images?.fixed_width_small?.url || item.images?.fixed_width?.url || url;
            return { id: item.id, url, preview, title: item.title || 'GIF' };
          })
          .filter(g => !!g.url);
        if (gifs.length > 0) {
          return { enabled: true, provider: 'giphy' as const, gifs };
        }
      }
    } catch {
      /* Fall back smoothly to the built-in animated GIF pack */
    }
  }

  const term = q.toLowerCase();
  const matches = term
    ? BUILTIN_GIFS.filter(
        g =>
          g.title.toLowerCase().includes(term) ||
          g.tags.toLowerCase().includes(term) ||
          g.category.toLowerCase().includes(term),
      )
    : BUILTIN_GIFS;

  return {
    enabled: true,
    provider: 'built-in' as const,
    gifs: matches.map(({ id, url, preview, title }) => ({ id, url, preview, title })),
  };
}

export async function updateMyProfile({
  data,
}: {
  data: {
    displayName: string;
    username: string;
    bio: string;
    avatarUrl: string | null;
    emailAlerts: boolean;
    showLastSeen: boolean;
    readReceipts: boolean;
    details: {
      lastName: string;
      nameColor: string;
      birthday: string;
      socials: Record<string, string>;
      privacy: Record<string, 'Everybody' | 'Nobody'>;
    };
  };
}) {
  const user = currentUser();
  const displayName = data.displayName.trim();
  const username = data.username.trim();
  if (!displayName) throw new ZiteError('BAD_REQUEST', 'Display name is required');
  if (!/^[a-z0-9_]{3,30}$/i.test(username)) {
    throw new ZiteError('BAD_REQUEST', 'Use 3–30 letters, numbers or _');
  }
  ensureProfile(user);
  mutateStore(store => {
    const p = store.profiles.find(x => x.userId === user.id)!;
    const taken = store.profiles.find(x => x.username.toLowerCase() === username.toLowerCase() && x.id !== p.id);
    if (taken) throw new ZiteError('CONFLICT', 'That username is taken');

    const changed: string[] = [];
    if (p.displayName !== displayName) changed.push('display name');
    if (p.username !== username) changed.push('username');
    if (p.bio !== data.bio) changed.push('bio');
    if (JSON.stringify(p.details) !== JSON.stringify(data.details)) changed.push('profile details');
    if (p.avatarUrl !== data.avatarUrl) changed.push('profile photo');
    const alertsChanged = p.emailAlerts !== data.emailAlerts;
    if (p.showLastSeen !== data.showLastSeen) changed.push('last-seen privacy');
    if (p.readReceipts !== data.readReceipts) changed.push('read receipts');

    p.displayName = displayName;
    p.username = username;
    p.bio = data.bio;
    p.avatarUrl = data.avatarUrl;
    p.emailAlerts = data.emailAlerts;
    p.showLastSeen = data.showLastSeen;
    p.readReceipts = data.readReceipts;
    p.details = data.details;

    if (changed.length) {
      store.securityEvents.unshift({
        id: `sec-${crypto.randomUUID()}`,
        userId: user.id,
        kind: 'Profile change',
        title: 'Your profile was updated',
        details: `your ${changed.join(', ')} changed.`,
        device: '',
        deviceId: '',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    if (alertsChanged) {
      store.securityEvents.unshift({
        id: `sec-${crypto.randomUUID()}`,
        userId: user.id,
        kind: 'Settings change',
        title: data.emailAlerts ? 'Email security alerts turned on' : 'Email security alerts turned off',
        details: 'your security alert settings changed.',
        device: '',
        deviceId: '',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
  });
  await updateAuthProfile({ firstName: displayName, lastName: data.details.lastName, image: data.avatarUrl });
}

export async function listSecurityEvents() {
  const user = currentUser();
  return loadStore()
    .securityEvents.filter(e => e.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map(r => ({
      id: r.id,
      title: r.title,
      kind: r.kind as string,
      details: r.details,
      device: r.device,
      read: r.read,
      createdAt: r.createdAt as string | null,
    }));
}

export async function markSecurityRead() {
  const user = currentUser();
  mutateStore(store => {
    for (const e of store.securityEvents) {
      if (e.userId === user.id) e.read = true;
    }
  });
}

export async function startCall({ data }: { data: { conversationId: string; mode: 'audio' | 'video'; offer: string } }) {
  const user = currentUser();
  requireConversation(data.conversationId, user.id);
  const now = new Date().toISOString();
  return mutateStore(store => {
    const id = `msg-${crypto.randomUUID()}`;
    store.messages.push({
      id,
      conversationId: data.conversationId,
      senderId: user.id,
      body: data.mode,
      kind: 'Call',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: { offer: data.offer, status: 'ringing', durationSec: 0 },
      sentAt: now,
    });
    const convo = store.conversations.find(c => c.id === data.conversationId);
    if (convo) {
      convo.lastMessagePreview = data.mode === 'video' ? '📹 Video call' : '📞 Voice call';
      convo.lastMessageAt = now;
    }
    return { id };
  });
}

export async function getCall({ data }: { data: { id: string } }) {
  const m = loadStore().messages.find(x => x.id === data.id);
  const c: CallData = m?.callData ?? { status: 'ended' };
  return {
    mode: m?.body === 'video' ? ('video' as const) : ('audio' as const),
    callerId: m?.senderId ?? '',
    ...c,
  };
}

export async function updateCall({
  data,
}: {
  data: { id: string; status: 'active' | 'ended' | 'declined' | 'missed'; answer?: string; durationSec?: number };
}) {
  return mutateStore(store => {
    const m = store.messages.find(x => x.id === data.id);
    if (!m) return { status: 'ended' as const };
    const c = m.callData ?? { status: 'ended' as const };
    if (c.status === 'ended' || c.status === 'declined' || c.status === 'missed') return { status: c.status };
    const next: CallData = {
      ...c,
      status: data.status,
      answer: data.answer ?? c.answer,
      durationSec: data.durationSec ?? c.durationSec,
    };
    m.callData = next;
    return { status: next.status };
  });
}

export async function getDashboard() {
  const uid = currentUser().id;
  const store = loadStore();
  const now = Date.now();
  const weekAgo = now - 7 * 86_400_000;
  const twoWeeksAgo = now - 14 * 86_400_000;

  const myMsgs = store.messages.filter(m => m.senderId === uid);
  const sent = myMsgs.length;
  const sentWeek = myMsgs.filter(m => new Date(m.sentAt).getTime() > weekAgo).length;
  const sentPrev = myMsgs.filter(m => {
    const t = new Date(m.sentAt).getTime();
    return t > twoWeeksAgo && t <= weekAgo;
  }).length;
  const myChats = store.conversations.filter(c => c.members.includes(uid) && !c.archived);
  const chats = myChats.length;
  const groups = myChats.filter(c => c.kind === 'Group').length;
  const calls = store.messages.filter(m => m.kind === 'Call').length;

  const byDay = new Map<string, number>();
  const kindCounts = new Map<string, number>();
  for (const m of myMsgs) {
    const key = new Date(m.sentAt).toISOString().slice(0, 10);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
    const kind = m.kind || 'Text';
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + 1);
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - (6 - i) * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    return { day: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }), count: byDay.get(key) ?? 0 };
  });

  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const key = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    if (byDay.get(key)) streak++;
    else if (i > 0) break;
  }

  return {
    sent,
    sentWeek,
    sentPrev,
    chats,
    groups,
    calls,
    streak,
    week,
    kinds: [...kindCounts.entries()].map(([kind, count]) => ({ kind, count })),
  };
}

export function exportAllData(): string {
  return JSON.stringify(loadStore(), null, 2);
}

export function resetDemoData() {
  resetStore();
  const user = getStoredUser();
  if (user && user.id !== 'user-me') {
    ensureMemberForGoogleUser(user.id, user.name, user.email, user.image ?? null);
  }
}
