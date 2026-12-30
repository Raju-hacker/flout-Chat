import { useSyncExternalStore } from 'react';

export type ActiveCall = {
  role: 'caller' | 'callee';
  mode: 'audio' | 'video';
  conversationId: string;
  title: string;
  avatarUrl: string | null;
  seed: string;
  messageId?: string;
  minimized?: boolean;
};

let current: ActiveCall | null = null;
const listeners = new Set<() => void>();
export const handledCalls = new Set<string>();

function emit() {
  listeners.forEach(l => l());
}

export function openCall(c: ActiveCall | null) {
  current = c ? { ...c, minimized: c.minimized ?? false } : null;
  if (c?.messageId) handledCalls.add(c.messageId);
  emit();
}

export function setCallMinimized(minimized: boolean) {
  if (!current) return;
  current = { ...current, minimized };
  emit();
}

export function setCallMode(mode: 'audio' | 'video') {
  if (!current) return;
  current = { ...current, mode };
  emit();
}

export function useActiveCall() {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}

export type CallSignalMessage =
  | { type: 'ring'; callId: string; conversationId: string; mode: 'audio' | 'video'; fromName: string; fromId: string }
  | { type: 'answer'; callId: string; answer?: string }
  | { type: 'end'; callId: string; status: 'ended' | 'declined' }
  | { type: 'reaction'; callId: string; emoji: string };

let signalChannel: BroadcastChannel | null = null;

export function getCallChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!signalChannel) {
    signalChannel = new BroadcastChannel('flout-call-signaling');
  }
  return signalChannel;
}

export function postCallSignal(msg: CallSignalMessage) {
  try {
    getCallChannel()?.postMessage(msg);
  } catch {
    /* ignore */
  }
}

export const ICE: RTCConfiguration = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  ],
};

export function gathered(pc: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const t = setTimeout(resolve, 2500);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(t);
        resolve();
      }
    });
  });
}
