import { queryOptions } from '@tanstack/react-query';
import { formatDistanceToNowStrict, isToday, isYesterday, format } from 'date-fns';
import {
  getConversation,
  getMe,
  getLinkPreview,
  searchGifs,
  listConversations,
  listMessages,
  listPinnedContacts,
  listSecurityEvents,
  searchPeople,
  getDashboard,
} from './flout.functions';

export const meQuery = queryOptions({ queryKey: ['profiles', 'me'], queryFn: () => getMe() });
export const conversationsQuery = queryOptions({
  queryKey: ['conversations', 'list'],
  queryFn: () => listConversations(),
  refetchInterval: 4_000,
});
export const pinnedContactsQuery = queryOptions({
  queryKey: ['profiles', 'pinned'],
  queryFn: () => listPinnedContacts(),
});
export const conversationQuery = (id: string) =>
  queryOptions({
    queryKey: ['conversations', 'detail', id],
    queryFn: () => getConversation({ data: { id } }),
    refetchInterval: 6_000,
  });
export const messagesQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ['messages', conversationId],
    queryFn: () => listMessages({ data: { conversationId } }),
    refetchInterval: 2_000,
    refetchIntervalInBackground: false,
  });
export const peopleQuery = (q: string) =>
  queryOptions({ queryKey: ['profiles', 'search', q], queryFn: () => searchPeople({ data: { q } }) });
export const dashboardQuery = queryOptions({ queryKey: ['messages', 'dashboard'], queryFn: () => getDashboard() });
export const securityQuery = queryOptions({ queryKey: ['securityEvents'], queryFn: () => listSecurityEvents() });

export function presenceLabel(p: { online: boolean; lastSeen: string | null; hidden?: boolean }) {
  if (p.online) return 'online';
  if (p.hidden) return 'last seen recently';
  if (!p.lastSeen) return 'last seen a long time ago';
  if (Date.now() - new Date(p.lastSeen).getTime() < 60_000) return 'last seen just now';
  const d = new Date(p.lastSeen);
  if (Date.now() - d.getTime() < 60 * 60_000) return `last seen ${formatDistanceToNowStrict(d)} ago`;
  if (isToday(d)) return `last seen today at ${format(d, 'p')}`;
  if (isYesterday(d)) return `last seen yesterday at ${format(d, 'p')}`;
  return `last seen ${format(d, 'MMM d')} at ${format(d, 'p')}`;
}

export function shortTime(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isToday(d)) return format(d, 'p');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMM d');
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(n: number | null) {
  if (n == null) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 && i ? 1 : 0)} ${u[i]}`;
}

export function dateDividerLabel(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMMM d, yyyy');
}

export const linkPreviewQuery = (url: string) =>
  queryOptions({
    queryKey: ['linkPreview', url],
    queryFn: () => getLinkPreview({ data: { url } }),
    staleTime: Infinity,
    retry: false,
  });
export const gifsQuery = (q: string) =>
  queryOptions({ queryKey: ['gifs', q], queryFn: () => searchGifs({ data: { q } }), staleTime: 5 * 60_000 });

export type ChatMessage = Awaited<ReturnType<typeof listMessages>>['messages'][number] & {
  pending?: boolean;
  localUrl?: string;
  uploadProgress?: number;
};
export type MessagesData = { messages: ChatMessage[]; peerReadAt: string | null };
export type ConversationSummary = Awaited<ReturnType<typeof listConversations>>[number];
