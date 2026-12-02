/**
 * Real-World Phone & Web System Push Notification Service for Nviel Platform.
 * Supports native Android (Chrome/Firefox/Edge PWA) and iOS (Safari PWA/Browser) System Notifications
 * along with Web Audio API sound chime synthesized for real-time alerts.
 */

/**
 * Plays the unique, sweet & loud "Nviel Crystalline Spark Chime".
 * Uses a multi-tone harmonic arpeggio (F#5 -> A#5 -> C#6 -> F#6 + Octave Shimmer)
 * passed through a audio dynamics compressor for crisp phone & speaker playback.
 */
export function playNotificationChime() {
  try {
    if (typeof window === 'undefined') return;
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Audio Compressor to make sound crisp, loud, sweet, and distortion-free on mobile speakers
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, ctx.currentTime);
    compressor.knee.setValueAtTime(10, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.25, ctx.currentTime);
    compressor.connect(ctx.destination);

    // Master Volume Gain Node
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.32, ctx.currentTime);
    masterGain.connect(compressor);

    // Sequence of notes for the Nviel Signature Crystal Arpeggio (F# Major 7 Sparkle)
    const notes = [
      { freq: 739.99, start: 0.00, duration: 0.35, type: 'sine' as OscillatorType, vol: 0.22 },   // F#5 (Warm spark)
      { freq: 932.33, start: 0.07, duration: 0.40, type: 'sine' as OscillatorType, vol: 0.28 },   // A#5 (Sweet major 3rd)
      { freq: 1108.73, start: 0.14, duration: 0.45, type: 'sine' as OscillatorType, vol: 0.35 },  // C#6 (Crisp 5th)
      { freq: 1479.98, start: 0.21, duration: 0.80, type: 'triangle' as OscillatorType, vol: 0.42 },// F#6 (High Bell Crown)
      { freq: 2959.96, start: 0.22, duration: 0.60, type: 'sine' as OscillatorType, vol: 0.15 },  // F#7 (Crystalline Shimmer)
    ];

    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, ctx.currentTime + note.start);

      const startTime = ctx.currentTime + note.start;
      const stopTime = startTime + note.duration;

      // Fast attack & sweet natural exponential decay envelope
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(note.vol, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(startTime);
      osc.stop(stopTime);
    });
  } catch (err) {
    console.warn('Audio chime playback omitted:', err);
  }
}

const SOUND_PREF_KEY = 'nviel_notif_sound_enabled';

export function getNotificationSoundEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(SOUND_PREF_KEY, String(enabled));
    }
  } catch {}
}

export function getNotificationPermissionState(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function formatRelativeNotificationTime(createdAt?: string, fallback?: string): string {
  if (!createdAt) return fallback || 'Just now';
  const ts = Date.parse(createdAt);
  if (Number.isNaN(ts)) return fallback || 'Just now';

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Request System Notification permission from browser/phone.
 */
export async function requestPhoneNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch (err) {
    console.warn('Notification permission request blocked or unsupported:', err);
    return Notification.permission || 'denied';
  }
}

/**
 * Check if phone/browser notification permissions are granted.
 */
export function isPhoneNotificationGranted(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted';
}

/**
 * Dispatch native system notification to Android/iOS/Desktop tray via Service Worker (required on Android Chrome)
 * with clean fallback to the Window Notification API on desktop.
 */
export async function sendPhoneSystemNotification(
  title: string,
  message: string,
  options?: {
    requestId?: string;
    notificationId?: string;
    recipientRole?: string;
    icon?: string;
    tag?: string;
    forceSound?: boolean;
  }
): Promise<void> {
  if (options?.forceSound || getNotificationSoundEnabled()) {
    playNotificationChime();
  }

  // Haptic pulse on supported mobile devices
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([80, 40, 80]);
    } catch {}
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }

  if (Notification.permission !== 'granted') {
    return;
  }

  const notifOptions: NotificationOptions = {
    body: message,
    icon: options?.icon || '/nviel_official_logo.png',
    badge: '/nviel_official_logo.png',
    tag: options?.tag || options?.requestId || options?.notificationId || 'nviel-notification',
    requireInteraction: false,
    data: {
      requestId: options?.requestId || null,
      notificationId: options?.notificationId || null,
      recipientRole: options?.recipientRole || null,
      timestamp: Date.now()
    }
  };

  // Prefer ServiceWorkerRegistration.showNotification (mandatory on Android Chrome mobile)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(`NVIEL • ${title}`, notifOptions);
        return;
      }
    } catch (swErr) {
      console.warn('Service worker notification fallback:', swErr);
    }
  }

  // Desktop fallback when SW registration is absent
  try {
    const notification = new Notification(`NVIEL • ${title}`, notifOptions);
    notification.onclick = () => {
      window.focus();
      notification.close();
      if (options?.requestId) {
        window.dispatchEvent(
          new CustomEvent('nviel_notification_open', {
            detail: {
              requestId: options.requestId,
              notificationId: options.notificationId,
              recipientRole: options.recipientRole
            }
          })
        );
      }
    };
  } catch (err) {
    console.warn('System notification launch notice:', err);
  }
}

