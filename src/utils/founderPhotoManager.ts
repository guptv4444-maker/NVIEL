import { useState, useEffect } from 'react';
import primaryFounderImg from '../assets/images/founder_vikash_portrait_1787640990373.jpg';
import backupFounderImg1 from '../assets/images/founder_vikash_portrait_1786631269141.jpg';
import backupFounderImg2 from '../assets/images/founder_portrait_1786675575744.jpg';
import { db } from '../lib/firebase';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';

export const DEFAULT_FOUNDER_IMAGE = primaryFounderImg;
export const BACKUP_FOUNDER_IMAGE = backupFounderImg1;
export const PUBLIC_FOUNDER_IMAGE_URL = '/founder_vikash_portrait.jpg';
export const DEFAULT_USER_AVATAR = primaryFounderImg; // Default fallback to founder Vikash portrait or custom photo

const STORAGE_KEY = 'nviel_custom_founder_photo';
const USER_AVATAR_KEY = 'nviel_user_avatar';

/**
 * Gets the current active user avatar with fallback
 */
export function getStoredUserAvatar(): string {
  try {
    if (typeof window !== 'undefined') {
      const custom = localStorage.getItem(USER_AVATAR_KEY);
      if (custom && custom.length > 20) return custom;
      const founderCustom = localStorage.getItem(STORAGE_KEY);
      if (founderCustom && founderCustom.length > 20) return founderCustom;
    }
  } catch {}
  return DEFAULT_FOUNDER_IMAGE;
}

/**
 * Saves a new user avatar locally and dispatches events
 */
export function saveUserAvatar(avatarUrl: string): void {
  if (!avatarUrl) return;
  try {
    localStorage.setItem(USER_AVATAR_KEY, avatarUrl);
    window.dispatchEvent(new Event('nviel_avatar_updated'));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {
    console.warn('LocalStorage error saving avatar:', e);
  }
}

/**
 * Gets the current active founder photo with multi-tier fallback
 */
export function getStoredFounderPhoto(): string {
  try {
    const custom = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (custom && custom.length > 20) {
      return custom;
    }
  } catch {
    // Ignore localStorage errors
  }
  return DEFAULT_FOUNDER_IMAGE;
}

/**
 * Saves a new founder photo both locally and to Cloud Firestore for cross-device synchronization
 */
export async function saveFounderPhoto(photoDataUrlOrUrl: string): Promise<void> {
  if (!photoDataUrlOrUrl) return;

  // 1. Save to local storage for instant offline access
  try {
    localStorage.setItem(STORAGE_KEY, photoDataUrlOrUrl);
    window.dispatchEvent(new Event('nviel_founder_photo_updated'));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {
    console.warn('LocalStorage error saving founder photo:', e);
  }

  // 2. Persist via Server Admin SDK endpoint (global_config is public-read, server-write only)
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('nviel_session_token') : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }
    await fetch('/api/global-config/founder-photo', {
      method: 'POST',
      headers,
      body: JSON.stringify({ photoUrl: photoDataUrlOrUrl })
    });
  } catch (err) {
    console.warn('Server sync warning saving founder photo across devices:', err);
  }
}

/**
 * React hook to access and subscribe to founder photo updates across devices in real time
 */
export function useFounderPhoto(): {
  photo: string;
  updatePhoto: (newPhoto: string) => Promise<void>;
  resetPhoto: () => Promise<void>;
} {
  const [photo, setPhoto] = useState<string>(getStoredFounderPhoto);

  useEffect(() => {
    // Listen to local events (same tab and cross-tab)
    const handleLocalUpdate = () => {
      setPhoto(getStoredFounderPhoto());
    };

    window.addEventListener('storage', handleLocalUpdate);
    window.addEventListener('nviel_founder_photo_updated', handleLocalUpdate);

    // Subscribe to Firestore for real-time cross-device updates
    let unsubscribeFirestore: (() => void) | null = null;
    try {
      if (db) {
        const founderDocRef = doc(db, 'global_config', 'founder_profile');
        
        // Initial fetch
        getDoc(founderDocRef).then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data?.photoUrl) {
              setPhoto(data.photoUrl);
              try {
                localStorage.setItem(STORAGE_KEY, data.photoUrl);
              } catch {}
            }
          }
        }).catch((e) => {
          console.debug('Firestore getDoc founder photo (offline fallback active):', e);
        });

        // Real-time listener
        unsubscribeFirestore = onSnapshot(
          founderDocRef,
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              if (data?.photoUrl) {
                setPhoto(data.photoUrl);
                try {
                  localStorage.setItem(STORAGE_KEY, data.photoUrl);
                } catch {}
              }
            }
          },
          (err) => {
            console.debug('Firestore onSnapshot founder photo (using offline fallback):', err);
          }
        );
      }
    } catch (e) {
      console.debug('Firestore init error for founder photo:', e);
    }

    return () => {
      window.removeEventListener('storage', handleLocalUpdate);
      window.removeEventListener('nviel_founder_photo_updated', handleLocalUpdate);
      if (unsubscribeFirestore) {
        unsubscribeFirestore();
      }
    };
  }, []);

  const updatePhoto = async (newPhoto: string) => {
    setPhoto(newPhoto);
    await saveFounderPhoto(newPhoto);
  };

  const resetPhoto = async () => {
    setPhoto(DEFAULT_FOUNDER_IMAGE);
    await saveFounderPhoto(DEFAULT_FOUNDER_IMAGE);
  };

  return { photo, updatePhoto, resetPhoto };
}
