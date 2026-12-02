import React, { useState } from 'react';
import { useBackButton } from '../utils/useBackButton';
import {
  CURRENT_APP_VERSION,
  LATEST_REMOTE_VERSION,
  getInstalledVersion,
  isAutoInstallEnabled,
  setAutoInstallEnabled,
  installAppUpdate,
  checkRemoteAppVersion
} from '../utils/updateManager';
import { playNotificationChime, sendPhoneSystemNotification } from '../utils/phoneNotifier';
import {
  DownloadCloud,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Zap
} from 'lucide-react';

interface UpdateManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotificationAdded?: (notif: { title: string; message: string; type: 'system' | 'bid' | 'order' }) => void;
}

export const UpdateManagerModal: React.FC<UpdateManagerModalProps> = ({
  isOpen,
  onClose,
  onNotificationAdded
}) => {
  useBackButton(isOpen, onClose, 'updateManagerModal');

  const [currentVersion] = useState<string>(() => getInstalledVersion());
  const [autoInstall, setAutoInstall] = useState<boolean>(() => isAutoInstallEnabled());
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [hasUpdate, setHasUpdate] = useState<boolean>(() => currentVersion !== LATEST_REMOTE_VERSION.version);
  const [checkStatusText, setCheckStatusText] = useState<string>('');

  const [isInstalling, setIsInstalling] = useState<boolean>(false);
  const [installProgress, setInstallProgress] = useState<number>(0);
  const [installMessage, setInstallMessage] = useState<string>('');

  const handleCheckForUpdates = async () => {
    setIsChecking(true);
    setCheckStatusText('Checking live server build and Service Worker status...');

    const status = await checkRemoteAppVersion();
    setIsChecking(false);
    setHasUpdate(status.hasUpdate);

    if (status.hasUpdate) {
      setCheckStatusText(`New build v${status.remoteVersion} available.`);
      playNotificationChime();
      sendPhoneSystemNotification(
        `Nviel Update v${status.remoteVersion} Ready`,
        `A new version is ready to apply.`
      );
      if (onNotificationAdded) {
        onNotificationAdded({
          title: `Nviel Update v${status.remoteVersion} Available`,
          message: `Service Worker / build update detected and ready to apply.`,
          type: 'system'
        });
      }
    } else if (status.serverStatus === 'offline') {
      setCheckStatusText('Unable to reach server version endpoint right now.');
    } else {
      setCheckStatusText(`Nviel is up to date (v${currentVersion}).`);
    }
  };

  const handleTriggerInstall = async () => {
    setIsInstalling(true);
    setInstallProgress(15);
    setInstallMessage('Clearing browser & Service Worker caches...');

    const success = await installAppUpdate(LATEST_REMOTE_VERSION, (percent, msg) => {
      setInstallProgress(percent);
      setInstallMessage(msg);
    });

    if (!success) {
      setIsInstalling(false);
      setCheckStatusText('Could not refresh application caches. Please reload the page.');
    }
  };

  const handleToggleAutoInstall = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.checked;
    setAutoInstall(val);
    setAutoInstallEnabled(val);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-teal-950/40 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 text-slate-800">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-amber-950 to-slate-950 text-white p-5 flex items-center justify-between border-b border-amber-500/30">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-500 rounded-2xl text-teal-950 font-black shadow-sm">
              <DownloadCloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-1.5">
                <span>App Version & Cache Manager</span>
                <span className="px-2 py-0.5 bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] rounded-full uppercase tracking-wider font-extrabold">
                  v{currentVersion}
                </span>
              </h2>
              <p className="text-xs text-amber-300/90 font-medium">Service Worker & application build status</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[75dvh] overflow-y-auto">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  Running App Version
                </span>
                <span className="text-xl font-black text-teal-950 flex items-center gap-2">
                  <span>v{currentVersion}</span>
                  <span className="text-xs px-2 py-0.5 bg-slate-200 text-slate-700 font-bold rounded-lg border border-slate-300">
                    {CURRENT_APP_VERSION.buildNumber}
                  </span>
                </span>
              </div>

              {hasUpdate ? (
                <span className="px-3 py-1 bg-amber-500 text-teal-950 font-black rounded-xl text-xs shadow-xs flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Update Available</span>
                </span>
              ) : (
                <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-extrabold rounded-xl text-xs border border-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Up To Date</span>
                </span>
              )}
            </div>

            {checkStatusText && (
              <p className="text-xs font-bold text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs">
                {checkStatusText}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={handleCheckForUpdates}
                disabled={isChecking || isInstalling}
                className="flex-1 py-2.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isChecking ? 'Checking...' : 'Check For Updates'}</span>
              </button>

              <button
                onClick={handleTriggerInstall}
                disabled={isInstalling}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
              >
                <DownloadCloud className="w-4 h-4 text-teal-950" />
                <span>{hasUpdate ? 'Apply Update Now' : 'Refresh App Cache'}</span>
              </button>
            </div>
          </div>

          {isInstalling && (
            <div className="p-4 bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 text-white rounded-2xl border border-amber-500/40 space-y-2.5 shadow-lg">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="text-amber-300 flex items-center gap-1.5">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                  Refreshing Nviel Application...
                </span>
                <span className="text-amber-400">{installProgress}%</span>
              </div>

              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-amber-500/30">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 rounded-full transition-all duration-300"
                  style={{ width: `${installProgress}%` }}
                />
              </div>

              <p className="text-[11px] text-slate-300 font-medium italic">{installMessage}</p>
            </div>
          )}

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-amber-100 text-amber-800 rounded-xl font-black">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs text-teal-950">Auto-Refresh On Update</h4>
                <p className="text-[11px] text-slate-500">
                  Automatically apply new Service Worker builds when available.
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={autoInstall}
                onChange={handleToggleAutoInstall}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-xs text-teal-950 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Release Notes (v{CURRENT_APP_VERSION.version})</span>
            </h4>

            <div className="bg-amber-50/60 border border-amber-200/80 p-3.5 rounded-2xl space-y-2">
              <ul className="space-y-1.5 text-xs text-slate-800 font-medium">
                {CURRENT_APP_VERSION.changelog.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-600 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
