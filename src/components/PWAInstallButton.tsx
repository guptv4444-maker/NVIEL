import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X } from 'lucide-react';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'button' | 'banner';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ className = '', variant = 'button' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // If already running as an installed PWA or dismissed, hide
  if (isInstalled || dismissed) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    if (variant === 'banner') {
      return (
        <div className={`flex items-center justify-between gap-4 p-3 bg-teal-950 text-white shadow-md rounded-xl ${className}`}>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-800/50 rounded-lg">
              <Download className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Get the NVIEL App</p>
              <p className="text-xs text-teal-200">Faster experience, offline access</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={install}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-teal-950 text-xs font-black rounded-lg transition-colors whitespace-nowrap shadow-sm"
            >
              Install Now
            </button>
            <button 
              onClick={() => setDismissed(true)}
              className="p-1.5 text-teal-300 hover:text-white hover:bg-teal-800 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <button
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 px-4 py-2 text-sm font-black text-teal-950 shadow-md transition-all hover:scale-[1.02] active:scale-[0.98] ${className}`}
      >
        <Download className="w-4 h-4" />
        Install NVIEL App
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    if (variant === 'banner') {
      return (
        <>
          <div className={`flex items-center justify-between gap-4 p-3 bg-teal-950 text-white shadow-md rounded-xl ${className}`}>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-teal-800/50 rounded-lg">
                <Download className="w-5 h-5 text-teal-300" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Get the NVIEL App</p>
                <p className="text-xs text-teal-200">Add to home screen</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowIOSGuide(true)}
                className="px-3 py-1.5 bg-teal-800 hover:bg-teal-700 text-white text-xs font-bold rounded-lg border border-teal-700 transition-colors whitespace-nowrap"
              >
                Install (iOS)
              </button>
              <button 
                onClick={() => setDismissed(true)}
                className="p-1.5 text-teal-300 hover:text-white hover:bg-teal-800 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
        </>
      );
    }

    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-all ${className}`}
        >
          <Download className="w-4 h-4" />
          Install App (iOS)
        </button>
        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  return null;
};

const IOSInstallModal = ({ onClose }: { onClose: () => void }) => {
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-teal-950/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0A1227] p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex justify-between items-start mb-4">
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Install NVIEL on iOS</h3>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="space-y-4">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mb-3 text-center">Follow these steps in Safari:</p>
            <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200 font-semibold">
              <li className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 flex items-center justify-center text-xs">1</div>
                Tap the <strong className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded mx-1">Share</strong> button in the bottom bar
              </li>
              <li className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 flex items-center justify-center text-xs">2</div>
                Scroll down and tap <strong className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded mx-1">Add to Home Screen</strong>
              </li>
            </ol>
          </div>
        </div>
        
        <button
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-slate-100 dark:bg-slate-800 py-3 text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
};
