import { signInWithGoogle, signOutFirebase } from '../firebase';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  firstName?: string | null;
  lastName?: string | null;
  image?: string | null;
}

const AUTH_KEY = 'flout-auth-user';

export const DEMO_USER: AuthUser = {
  id: 'user-me',
  email: 'alex@flout.app',
  name: 'Alex Rivera',
  firstName: 'Alex',
  lastName: 'Rivera',
  image: null,
};

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (user) localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* ignore storage errors */
  }
}

export async function loginWithGoogle(): Promise<AuthUser> {
  const fbUser = await signInWithGoogle();
  const fullName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Flout User').trim();
  const parts = fullName.split(/\s+/);
  const mapped: AuthUser = {
    id: fbUser.uid,
    email: fbUser.email || '',
    name: fullName,
    firstName: parts[0] || fullName,
    lastName: parts.slice(1).join(' ') || '',
    image: fbUser.photoURL || null,
  };
  setStoredUser(mapped);
  return mapped;
}

export function loginWithRedirect(options?: { redirectUrl?: string }) {
  if (typeof window !== 'undefined') {
    const dest = options?.redirectUrl ? `/signin` : '/signin';
    window.location.assign(dest);
  }
}

export async function logout(options?: { redirectUrl?: string }) {
  try {
    await signOutFirebase();
  } catch (err) {
    console.warn('Firebase sign-out warning:', err);
  }
  setStoredUser(null);
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem('flout-unlocked');
    window.location.assign(options?.redirectUrl || '/');
  }
}

export async function updateProfile(changes: { firstName?: string; lastName?: string; image?: string | null }) {
  const current = getStoredUser();
  if (!current) return null;
  const firstName = changes.firstName !== undefined ? changes.firstName : current.firstName;
  const lastName = changes.lastName !== undefined ? changes.lastName : current.lastName;
  const next: AuthUser = {
    ...current,
    firstName,
    lastName,
    name: [firstName, lastName].filter(Boolean).join(' ') || current.email,
    image: changes.image !== undefined ? changes.image : current.image,
  };
  setStoredUser(next);
  return next;
}

export function getCurrentUser(): AuthUser | null {
  return getStoredUser();
}
