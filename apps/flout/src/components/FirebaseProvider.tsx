import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, syncUserProfileToFirestore } from '../lib/firebase';
import { setStoredUser, type AuthUser } from '../lib/zite-compat/auth';
import { ensureMemberForGoogleUser } from '../lib/zite-compat/store';
import { LOGO_URL } from './Brand';

type FirebaseContextValue = {
  user: User | null;
  authReady: boolean;
};

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
});

export function useFirebaseAuth() {
  return useContext(FirebaseContext);
}

function mapFirebaseUser(user: User): AuthUser {
  const fullName = (user.displayName || user.email?.split('@')[0] || 'Flout User').trim();
  const parts = fullName.split(/\s+/);
  return {
    id: user.uid,
    email: user.email || '',
    name: fullName,
    firstName: parts[0] || fullName,
    lastName: parts.slice(1).join(' ') || '',
    image: user.photoURL || null,
  };
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      setAuthReady(true);
    }, 4000);

    const unsubscribe = onAuthStateChanged(
      auth,
      async fbUser => {
        clearTimeout(fallbackTimer);
        if (fbUser) {
          const mapped = mapFirebaseUser(fbUser);
          setStoredUser(mapped);
          ensureMemberForGoogleUser(mapped.id, mapped.name, mapped.email, mapped.image ?? null);
          setUser(fbUser);
          syncUserProfileToFirestore(fbUser).catch(err => {
            console.warn('Firestore profile sync skipped:', err);
          });
        } else {
          setStoredUser(null);
          setUser(null);
        }
        setAuthReady(true);
      },
      err => {
        clearTimeout(fallbackTimer);
        console.warn('Firebase Auth state listener warning:', err);
        setAuthReady(true);
      },
    );
    return () => {
      clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  if (!authReady) {
    return (
      <div className="flout-bg flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <img
          src={LOGO_URL}
          alt="Flout"
          referrerPolicy="no-referrer"
          className="h-20 w-20 animate-pulse drop-shadow-[0_10px_30px_rgba(20,50,40,0.35)]"
        />
        <p className="text-sm font-medium text-muted-foreground">Connecting to your account…</p>
      </div>
    );
  }

  return (
    <FirebaseContext.Provider value={{ user, authReady }}>
      {children}
    </FirebaseContext.Provider>
  );
}
