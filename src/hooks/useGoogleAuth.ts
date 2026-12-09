import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

export interface GoogleAccountState {
  uid: string;
  displayName: string;
  email: string;
  photoUrl: string | null;
}

export function useGoogleAuth() {
  const [account, setAccount] = useState<GoogleAccountState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!user) {
        setAccount(null);
        return;
      }

      setAccount({
        uid: user.uid,
        displayName: user.displayName || 'Google Listener',
        email: user.email || '',
        photoUrl: user.photoURL,
      });

      // Verify Firebase ID token in memory against read-only backend endpoint
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/account/me', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
      } catch {
        // Non-blocking verification check
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Google sign-in popup was closed before finishing.'
          : 'Could not complete Google sign-in. Please allow popups and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    setError(null);
    await signOut(auth).catch(() => {});
    setAccount(null);
  }, []);

  return {
    account,
    loading,
    error,
    signInWithGoogle,
    signOutGoogle,
  };
}
