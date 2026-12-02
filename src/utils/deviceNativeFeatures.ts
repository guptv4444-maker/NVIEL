/**
 * Device Native Features & Cross-Platform Utilities for iOS, Android & Web
 * Ensures 100% resilient hardware, sensor, and media support across all mobile & desktop browsers.
 */

export type DevicePlatform = 'ios' | 'android' | 'desktop';

export const getDevicePlatform = (): DevicePlatform => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || navigator.vendor || (window as any).opera || '';
  if (/iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream) {
    return 'ios';
  }
  if (/android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
};

export const isStandalonePWA = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://')
  );
};

/**
 * Universal Haptic Feedback for Android & iOS
 */
export const triggerHaptic = (
  type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light'
) => {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      switch (type) {
        case 'light':
          navigator.vibrate(8);
          break;
        case 'medium':
          navigator.vibrate(18);
          break;
        case 'heavy':
          navigator.vibrate(35);
          break;
        case 'success':
          navigator.vibrate([10, 30, 15]);
          break;
        case 'warning':
          navigator.vibrate([25, 40, 25]);
          break;
        case 'error':
          navigator.vibrate([40, 50, 40, 50, 40]);
          break;
      }
    }
  } catch {
    // Ignore devices/browsers that don't support vibration
  }
};

/**
 * Universal Native Web Share API (Android & iOS Share Sheet)
 */
export interface SharePayload {
  title: string;
  text?: string;
  url?: string;
}

export const nativeShare = async (payload: SharePayload): Promise<{ success: boolean; method: 'native' | 'clipboard' }> => {
  triggerHaptic('light');

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text || payload.title,
        url: payload.url || (typeof window !== 'undefined' ? window.location.href : ''),
      });
      return { success: true, method: 'native' };
    } catch (err: any) {
      // If user cancelled the share dialog (AbortError), don't fallback to clipboard
      if (err.name === 'AbortError') {
        return { success: false, method: 'native' };
      }
    }
  }

  // Fallback to clipboard
  const textToCopy = `${payload.title}\n${payload.text || ''}\n${payload.url || (typeof window !== 'undefined' ? window.location.href : '')}`.trim();
  const copied = await copyTextToClipboard(textToCopy);
  return { success: copied, method: 'clipboard' };
};

/**
 * Safe Clipboard Copy with iOS Safari Fallback
 */
export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic('success');
      return true;
    } catch {
      // Fall through to textarea execCommand fallback
    }
  }

  // iOS Safari / Legacy Android Fallback
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.top = '0';
    textArea.style.left = '0';
    textArea.style.width = '2em';
    textArea.style.height = '2em';
    textArea.style.padding = '0';
    textArea.style.border = 'none';
    textArea.style.outline = 'none';
    textArea.style.boxShadow = 'none';
    textArea.style.background = 'transparent';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, 99999); // For iOS
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    if (successful) {
      triggerHaptic('success');
      return true;
    }
  } catch {
    // Failed to copy
  }

  return false;
};

/**
 * Cross-Platform Audio Recorder MIME type detection
 * (iOS Safari uses audio/mp4 or audio/aac; Android Chrome uses audio/webm)
 */
export const getSupportedAudioMimeType = (): string => {
  if (typeof window === 'undefined' || typeof (window as any).MediaRecorder === 'undefined') {
    return '';
  }

  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg',
    'audio/wav'
  ];

  for (const type of types) {
    if ((window as any).MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }

  return '';
};

/**
 * High-Precision GPS Geolocation with Fallback
 */
export interface GeoLocationResult {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export const getCurrentDeviceLocation = (timeoutMs: number = 8000): Promise<GeoLocationResult> => {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this device'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 10000,
      }
    );
  });
};

/**
 * Screen Wake Lock API (keeps screen awake on Android/iOS during voice recording or checkout)
 */
export const acquireWakeLock = async (): Promise<() => void> => {
  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      const sentinel = await (navigator as any).wakeLock.request('screen');
      return () => {
        sentinel.release().catch(() => {});
      };
    } catch {
      return () => {};
    }
  }
  return () => {};
};

/**
 * Check if Speech Recognition is supported on this browser (Chrome Android & iOS Safari)
 */
export const getSpeechRecognitionClass = (): any => {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
};
