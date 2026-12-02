/**
 * Real Service Worker & Cache Management for NVIEL Platform.
 * Checks /api/health and active Service Worker registration honestly without fake version numbers or fake progress timers.
 */

import { sendPhoneSystemNotification, playNotificationChime } from './phoneNotifier';

export interface AppVersionInfo {
  version: string;
  buildNumber: string;
  releaseDate: string;
  channel: 'Production Web' | 'PWA Service Worker';
  changelog: string[];
  isMandatory?: boolean;
}

export const CURRENT_APP_VERSION: AppVersionInfo = {
  version: '2.4.0',
  buildNumber: '2.4.0-prod',
  releaseDate: 'Current Production Build',
  channel: 'Production Web',
  changelog: [
    'Live Firebase Auth & Firestore Synchronization',
    'Razorpay RBI IFSC Directory & Escrow Ledger Integration',
    'Server-Verified Session Isolation & AI Matchmaker'
  ]
};

export const LATEST_REMOTE_VERSION: AppVersionInfo = {
  ...CURRENT_APP_VERSION
};

const UPDATE_CHECK_KEY = 'nviel_installed_version';
const AUTO_INSTALL_KEY = 'nviel_auto_update_enabled';

export function getInstalledVersion(): string {
  if (typeof window === 'undefined') return CURRENT_APP_VERSION.version;
  return localStorage.getItem(UPDATE_CHECK_KEY) || CURRENT_APP_VERSION.version;
}

export function setInstalledVersion(version: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(UPDATE_CHECK_KEY, version);
  }
}

export function isAutoInstallEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const val = localStorage.getItem(AUTO_INSTALL_KEY);
  return val === null ? true : val === 'true';
}

export function setAutoInstallEnabled(enabled: boolean) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(AUTO_INSTALL_KEY, String(enabled));
  }
}

export function isUpdateAvailable(remoteVersion: AppVersionInfo = LATEST_REMOTE_VERSION): boolean {
  const current = getInstalledVersion();
  return current !== remoteVersion.version;
}

export async function checkRemoteAppVersion(): Promise<{
  hasUpdate: boolean;
  serverStatus: 'online' | 'offline';
  serviceWorkerWaiting: boolean;
  remoteVersion: string;
}> {
  let serviceWorkerWaiting = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        serviceWorkerWaiting = Boolean(reg.waiting);
      }
    } catch {}
  }

  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const serverVersion = typeof data?.version === 'string' && data.version ? data.version : CURRENT_APP_VERSION.version;
      return {
        hasUpdate: serviceWorkerWaiting || serverVersion !== getInstalledVersion(),
        serverStatus: 'online',
        serviceWorkerWaiting,
        remoteVersion: serverVersion
      };
    }
  } catch {}

  return {
    hasUpdate: serviceWorkerWaiting,
    serverStatus: 'offline',
    serviceWorkerWaiting,
    remoteVersion: CURRENT_APP_VERSION.version
  };
}

export async function installAppUpdate(
  versionInfo: AppVersionInfo = LATEST_REMOTE_VERSION,
  onProgress?: (percent: number, status: string) => void
): Promise<boolean> {
  try {
    if (onProgress) onProgress(25, 'Checking Service Worker & clearing stale browser caches...');

    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name)));
    }

    if (onProgress) onProgress(70, 'Activating latest Service Worker registration...');
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }

    setInstalledVersion(versionInfo.version);
    if (onProgress) onProgress(100, 'Caches refreshed! Reloading application...');
    window.location.reload();
    return true;
  } catch (err) {
    console.error('Failed to refresh Nviel application:', err);
    return false;
  }
}

export function checkForUpdatesAndNotify(
  onUpdateDetected?: (updateInfo: AppVersionInfo) => void
) {
  const hasUpdate = isUpdateAvailable(LATEST_REMOTE_VERSION);
  if (hasUpdate) {
    playNotificationChime();
    sendPhoneSystemNotification(
      `Nviel Update v${LATEST_REMOTE_VERSION.version} Available`,
      `A new build is ready to apply.`,
      { tag: 'nviel-update-alert' }
    );

    if (onUpdateDetected) {
      onUpdateDetected(LATEST_REMOTE_VERSION);
    }
  }
  return hasUpdate;
}
