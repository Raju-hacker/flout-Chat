export type Visibility = 'Everybody' | 'Nobody';

export type ProfileDetails = {
  lastName?: string;
  nameColor?: string;
  birthday?: string;
  socials?: Record<string, string>;
  privacy?: Record<string, Visibility>;
};

export type StoredProfile = {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
  lastSeen: string;
  emailAlerts: boolean;
  showLastSeen: boolean;
  readReceipts: boolean;
  details: ProfileDetails;
};

export type StoredConversation = {
  id: string;
  title: string;
  kind: 'Direct' | 'Group';
  members: string[];
  lastMessagePreview: string;
  lastMessageAt: string | null;
  readState: Record<string, string>;
  pinned?: boolean;
  muted?: boolean;
  archived?: boolean;
  pinnedMessageId?: string | null;
  createdAt: string;
};

export type CallData = {
  offer?: string;
  answer?: string;
  status: 'ringing' | 'active' | 'ended' | 'declined' | 'missed';
  durationSec?: number;
};

export type StoredMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  kind: 'Text' | 'Sticker' | 'GIF' | 'File' | 'Call' | 'Voice';
  fileUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  replyTo: string | null;
  forwardedFrom?: string | null;
  durationSec?: number | null;
  reactions: Record<string, string[]>;
  edited: boolean;
  callData: CallData | null;
  offlineQueued?: boolean;
  sentAt: string;
};

export type StoredSecurityEvent = {
  id: string;
  userId: string;
  title: string;
  kind: 'Sign-in' | 'New device' | 'Profile change' | 'Settings change';
  details: string;
  deviceId: string;
  device: string;
  read: boolean;
  createdAt: string;
};

export type StoreData = {
  profiles: StoredProfile[];
  conversations: StoredConversation[];
  messages: StoredMessage[];
  securityEvents: StoredSecurityEvent[];
  pinnedContacts: string[];
};

const STORE_KEY = 'flout-store-v2';
const LEGACY_STORE_KEY = 'flout-store-v1';
let memoryCache: StoreData | null = null;

function minutesAgo(n: number) {
  return new Date(Date.now() - n * 60_000).toISOString();
}

function hoursAgo(n: number) {
  return new Date(Date.now() - n * 3_600_000).toISOString();
}

function daysAgo(n: number, hourOffset = 0) {
  return new Date(Date.now() - n * 86_400_000 + hourOffset * 3_600_000).toISOString();
}

export function seedStore(): StoreData {
  const profiles: StoredProfile[] = [
    {
      id: 'prof-me',
      userId: 'user-me',
      displayName: 'Alex',
      username: 'alex_rivera',
      bio: 'Building frosted glass interfaces and shipping fast.',
      avatarUrl: null,
      lastSeen: new Date().toISOString(),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: {
        lastName: 'Rivera',
        nameColor: '#12a594',
        birthday: '1996-04-12',
        socials: { github: 'alexrivera', x: 'alexrivera' },
        privacy: { photos: 'Everybody', bio: 'Everybody', birthday: 'Nobody', socials: 'Everybody' },
      },
    },
    {
      id: 'prof-ava',
      userId: 'user-ava',
      displayName: 'Ava Chen',
      username: 'avachen',
      bio: 'Product designer obsessed with lighting, glass, and motion.',
      avatarUrl: null,
      lastSeen: new Date().toISOString(),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: {
        lastName: 'Chen',
        nameColor: '#0090ff',
        socials: { x: 'avachen_design', website: 'avachen.design' },
        privacy: { photos: 'Everybody', bio: 'Everybody', birthday: 'Nobody', socials: 'Everybody' },
      },
    },
    {
      id: 'prof-leo',
      userId: 'user-leo',
      displayName: 'Leo Park',
      username: 'leopark',
      bio: 'Systems & WebRTC engineer. Coffee enthusiast.',
      avatarUrl: null,
      lastSeen: minutesAgo(14),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: {
        lastName: 'Park',
        nameColor: '#30a46c',
        socials: { github: 'leopark' },
        privacy: { photos: 'Everybody', bio: 'Everybody', birthday: 'Nobody', socials: 'Everybody' },
      },
    },
    {
      id: 'prof-mia',
      userId: 'user-mia',
      displayName: 'Mia Ross',
      username: 'miaross',
      bio: 'Creative director & sound designer.',
      avatarUrl: null,
      lastSeen: new Date().toISOString(),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: {
        lastName: 'Ross',
        nameColor: '#8e4ec6',
        socials: { instagram: 'miaross.studio' },
        privacy: { photos: 'Everybody', bio: 'Everybody', birthday: 'Nobody', socials: 'Everybody' },
      },
    },
    {
      id: 'prof-noah',
      userId: 'user-noah',
      displayName: 'Noah Kim',
      username: 'noahkim',
      bio: 'Mobile & interaction prototyping.',
      avatarUrl: null,
      lastSeen: hoursAgo(18),
      emailAlerts: true,
      showLastSeen: true,
      readReceipts: true,
      details: {
        lastName: 'Kim',
        nameColor: '#f76b15',
        socials: { github: 'noahkim' },
        privacy: { photos: 'Everybody', bio: 'Everybody', birthday: 'Nobody', socials: 'Everybody' },
      },
    },
  ];

  const messages: StoredMessage[] = [
    {
      id: 'msg-1',
      conversationId: 'conv-ava',
      senderId: 'user-ava',
      body: 'Hey Alex! Just uploaded the updated glass wallpaper concepts.',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: { '❤️': ['user-me'] },
      edited: false,
      callData: null,
      sentAt: daysAgo(2, -1),
    },
    {
      id: 'msg-2',
      conversationId: 'conv-ava',
      senderId: 'user-me',
      body: 'They look super crisp — especially Aurora and Cosmos!',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: 'msg-1',
      reactions: { '🔥': ['user-ava'] },
      edited: false,
      callData: null,
      sentAt: daysAgo(2),
    },
    {
      id: 'msg-call-1',
      conversationId: 'conv-ava',
      senderId: 'user-ava',
      body: 'video',
      kind: 'Call',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: { status: 'ended', durationSec: 254 },
      sentAt: hoursAgo(2),
    },
    {
      id: 'msg-3',
      conversationId: 'conv-ava',
      senderId: 'user-ava',
      body: 'Want to test the new video call and screen share later today?',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: null,
      sentAt: minutesAgo(9),
    },
    {
      id: 'msg-4',
      conversationId: 'conv-team',
      senderId: 'user-leo',
      body: 'Sticker packs, offline messaging, and swipe gestures are live!',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: { '👍': ['user-me', 'user-ava'], '🎉': ['user-mia'] },
      edited: false,
      callData: null,
      sentAt: daysAgo(4),
    },
    {
      id: 'msg-5',
      conversationId: 'conv-team',
      senderId: 'user-me',
      body: '🚀',
      kind: 'Sticker',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: { '❤️': ['user-leo', 'user-ava'] },
      edited: false,
      callData: null,
      sentAt: daysAgo(3),
    },
    {
      id: 'msg-6',
      conversationId: 'conv-team',
      senderId: 'user-mia',
      body: 'The new Telegram-style send and receive sounds feel so snappy.',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: null,
      sentAt: daysAgo(1, -2),
    },
    {
      id: 'msg-7',
      conversationId: 'conv-team',
      senderId: 'user-me',
      body: 'Everything feels instant on both mobile and desktop. Nice work team!',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: { '🔥': ['user-mia', 'user-leo'] },
      edited: false,
      callData: null,
      sentAt: minutesAgo(35),
    },
    {
      id: 'msg-8',
      conversationId: 'conv-leo',
      senderId: 'user-me',
      body: 'Are offline attachments persisted across reloads now?',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: null,
      sentAt: daysAgo(5),
    },
    {
      id: 'msg-9',
      conversationId: 'conv-leo',
      senderId: 'user-leo',
      body: 'Yep! Stored locally in IndexedDB with zero send delay.',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: 'msg-8',
      reactions: { '👍': ['user-me'] },
      edited: false,
      callData: null,
      sentAt: daysAgo(1),
    },
    {
      id: 'msg-10',
      conversationId: 'conv-saved',
      senderId: 'user-me',
      body: 'Launch checklist:\n• Check light & dark glass themes\n• Install Flout as a PWA\n• Test voice notes & video calls\n• Pin favorite contacts & chats',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: null,
      sentAt: daysAgo(0, -3),
    },
    {
      id: 'msg-11',
      conversationId: 'conv-mia',
      senderId: 'user-mia',
      body: 'Let me know when you want to review the notification sound packs.',
      kind: 'Text',
      fileUrl: null,
      fileName: null,
      fileSize: null,
      fileType: null,
      replyTo: null,
      reactions: {},
      edited: false,
      callData: null,
      sentAt: hoursAgo(5),
    },
  ];

  const conversations: StoredConversation[] = [
    {
      id: 'conv-ava',
      title: 'Direct',
      kind: 'Direct',
      members: ['user-me', 'user-ava'],
      lastMessagePreview: 'Want to test the new video call and screen share later today?',
      lastMessageAt: minutesAgo(9),
      readState: { 'user-ava': minutesAgo(9), 'user-me': daysAgo(2) },
      pinned: true,
      muted: false,
      archived: false,
      pinnedMessageId: 'msg-3',
      createdAt: daysAgo(6),
    },
    {
      id: 'conv-team',
      title: 'Flout Launch Team',
      kind: 'Group',
      members: ['user-me', 'user-ava', 'user-leo', 'user-mia'],
      lastMessagePreview: 'Everything feels instant on both mobile and desktop. Nice work team!',
      lastMessageAt: minutesAgo(35),
      readState: { 'user-me': minutesAgo(35), 'user-ava': minutesAgo(20), 'user-leo': minutesAgo(15) },
      pinned: true,
      muted: false,
      archived: false,
      pinnedMessageId: 'msg-4',
      createdAt: daysAgo(10),
    },
    {
      id: 'conv-saved',
      title: 'Direct',
      kind: 'Direct',
      members: ['user-me'],
      lastMessagePreview: 'Launch checklist: Check light & dark glass themes',
      lastMessageAt: daysAgo(0, -3),
      readState: { 'user-me': new Date().toISOString() },
      pinned: false,
      muted: false,
      archived: false,
      pinnedMessageId: null,
      createdAt: daysAgo(14),
    },
    {
      id: 'conv-mia',
      title: 'Direct',
      kind: 'Direct',
      members: ['user-me', 'user-mia'],
      lastMessagePreview: 'Let me know when you want to review the notification sound packs.',
      lastMessageAt: hoursAgo(5),
      readState: { 'user-mia': hoursAgo(5), 'user-me': daysAgo(1) },
      pinned: false,
      muted: false,
      archived: false,
      pinnedMessageId: null,
      createdAt: daysAgo(8),
    },
    {
      id: 'conv-leo',
      title: 'Direct',
      kind: 'Direct',
      members: ['user-me', 'user-leo'],
      lastMessagePreview: 'Yep! Stored locally in IndexedDB with zero send delay.',
      lastMessageAt: daysAgo(1),
      readState: { 'user-me': daysAgo(1), 'user-leo': daysAgo(1) },
      pinned: false,
      muted: false,
      archived: false,
      pinnedMessageId: null,
      createdAt: daysAgo(12),
    },
  ];

  const securityEvents: StoredSecurityEvent[] = [
    {
      id: 'sec-1',
      userId: 'user-me',
      kind: 'Sign-in',
      title: 'Sign-in confirmed',
      details: 'we confirmed a new sign-in to your Flout account.',
      device: 'Browser on Web',
      deviceId: 'seed-device',
      read: true,
      createdAt: daysAgo(1),
    },
  ];

  return {
    profiles,
    conversations,
    messages,
    securityEvents,
    pinnedContacts: ['user-ava', 'user-mia', 'user-leo'],
  };
}

export function loadStore(): StoreData {
  if (memoryCache) return memoryCache;
  if (typeof window === 'undefined') {
    memoryCache = seedStore();
    return memoryCache;
  }
  try {
    const raw = localStorage.getItem(STORE_KEY) ?? localStorage.getItem(LEGACY_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      memoryCache = {
        profiles: parsed.profiles ?? seedStore().profiles,
        conversations: parsed.conversations ?? [],
        messages: parsed.messages ?? [],
        securityEvents: parsed.securityEvents ?? [],
        pinnedContacts: parsed.pinnedContacts ?? ['user-ava', 'user-mia'],
      };
      return memoryCache;
    }
  } catch {
    /* ignore corrupt storage */
  }
  memoryCache = seedStore();
  saveStore(memoryCache);
  return memoryCache;
}

export function saveStore(data: StoreData) {
  memoryCache = data;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch {
    /* ignore quota errors */
  }
}

export function mutateStore<T>(fn: (store: StoreData) => T): T {
  const store = loadStore();
  const result = fn(store);
  saveStore(store);
  return result;
}

export function resetStore(): StoreData {
  const fresh = seedStore();
  saveStore(fresh);
  return fresh;
}

/** Ensures a signed-in Google user has a profile and access to starter chats under their real UID. */
export function ensureMemberForGoogleUser(
  userId: string,
  displayName: string,
  email: string,
  avatarUrl: string | null,
) {
  if (!userId || userId === 'user-me') return;
  mutateStore(store => {
    const parts = displayName.trim().split(/\s+/);
    const firstName = parts[0] || displayName || 'Flout User';
    const lastName = parts.slice(1).join(' ');
    const existing = store.profiles.find(p => p.userId === userId);
    if (!existing) {
      const base = (email.split('@')[0] || firstName).toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user';
      store.profiles.push({
        id: `prof-${userId}`,
        userId,
        displayName: firstName,
        username: `${base}_${userId.slice(0, 4).toLowerCase()}`,
        bio: '',
        avatarUrl,
        lastSeen: new Date().toISOString(),
        emailAlerts: true,
        showLastSeen: true,
        readReceipts: true,
        details: { lastName, nameColor: '#12a594', birthday: '', socials: {}, privacy: {} },
      });
    } else if (!existing.avatarUrl && avatarUrl) {
      existing.avatarUrl = avatarUrl;
    }

    // Link starter conversations from seed user-me to this real Google UID once.
    const hasOwn = store.conversations.some(c => c.members.includes(userId));
    if (!hasOwn) {
      for (const c of store.conversations) {
        if (c.members.includes('user-me')) {
          c.members = c.members.map(m => (m === 'user-me' ? userId : m));
          if (c.readState['user-me']) {
            c.readState[userId] = c.readState['user-me'];
            delete c.readState['user-me'];
          }
        }
      }
      for (const m of store.messages) {
        if (m.senderId === 'user-me') m.senderId = userId;
      }
      for (const e of store.securityEvents) {
        if (e.userId === 'user-me') e.userId = userId;
      }
    }
  });
}
