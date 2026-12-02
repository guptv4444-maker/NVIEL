import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';

export const OfflineStatusModal: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const [isOffline, setIsOffline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined') {
      return !navigator.onLine;
    }
    return false;
  });

  const [isChecking, setIsChecking] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setIsDismissed(false);
      setJustReconnected(true);
      const timer = setTimeout(() => {
        setJustReconnected(false);
      }, 3000);
      return () => clearTimeout(timer);
    };

    const handleOffline = () => {
      setIsOffline(true);
      setIsDismissed(false);
      setJustReconnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleRetry = async () => {
    setIsChecking(true);
    try {
      // Test real connection with fetch ping fallback
      if (navigator.onLine) {
        try {
          const res = await fetch('/nviel_official_logo.png?_t=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
          if (res.ok || res.status < 500) {
            setIsOffline(false);
            setJustReconnected(true);
            setTimeout(() => setJustReconnected(false), 3000);
          }
        } catch {
          // If offline ping fails
          if (!navigator.onLine) {
            setIsOffline(true);
          } else {
            setIsOffline(false);
          }
        }
      } else {
        setIsOffline(true);
      }
    } finally {
      setTimeout(() => setIsChecking(false), 500);
    }
  };

  // If online and not just reconnected, do not show anything anywhere in the app
  if (!isOffline && !justReconnected) {
    return null;
  }

  // Temporary toast when reconnected
  if (!isOffline && justReconnected) {
    return (
      <div className="fixed top-4 inset-x-4 max-w-sm mx-auto z-50 animate-in fade-in slide-in-from-top-4 duration-200">
        <div className="bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl border border-emerald-400/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span className="text-xs font-black">
              {isHi ? 'इंटरनेट कनेक्शन वापस आ गया!' : 'Back online! Internet connected.'}
            </span>
          </div>
          <button
            onClick={() => setJustReconnected(false)}
            className="p-1 text-emerald-100 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (isDismissed) {
    return (
      <div className="fixed bottom-20 sm:bottom-4 right-4 z-50 animate-in fade-in duration-200">
        <button
          onClick={() => setIsDismissed(false)}
          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-lg text-xs font-black flex items-center gap-2 border border-rose-400 cursor-pointer"
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>{isHi ? 'आप ऑफ़लाइन हैं' : "You're offline"}</span>
        </button>
      </div>
    );
  }

  // Primary High-Visibility "You're offline" Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#0D1730] border-2 border-rose-400 dark:border-rose-500/60 rounded-3xl shadow-2xl w-full max-w-md p-6 text-center space-y-4 overflow-hidden relative">
        {/* Decorative offline status ring */}
        <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-100 dark:bg-rose-950/80 border-2 border-rose-300 dark:border-rose-600 text-rose-600 dark:text-rose-400 flex items-center justify-center shadow-lg">
          <WifiOff className="w-8 h-8 stroke-[2.5]" />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 rounded-full text-[11px] font-black text-rose-800 dark:text-rose-300 uppercase tracking-wider">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{isHi ? 'कनेक्शन समस्या' : 'No Internet Connection'}</span>
          </div>
          
          <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {isHi ? 'आप ऑफ़लाइन हैं' : "You're offline"}
          </h3>

          <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 max-w-xs mx-auto leading-relaxed">
            {isHi
              ? 'कृपया अपना इंटरनेट या वाई-फ़ाई कनेक्शन जांचें और पुनः प्रयास करें।'
              : 'Please check your internet or Wi-Fi connection and try again.'}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={handleRetry}
            disabled={isChecking}
            className="flex-1 py-3 px-4 bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? (isHi ? 'जांच रहे हैं...' : 'Checking...') : (isHi ? 'पुनः प्रयास करें' : 'Retry Connection')}</span>
          </button>

          <button
            onClick={() => setIsDismissed(true)}
            className="py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-extrabold text-xs rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer transition-all"
          >
            {isHi ? 'बंद करें (ऑफ़लाइन देखें)' : 'Continue Offline'}
          </button>
        </div>

        <p className="text-[10px] text-slate-400 dark:text-slate-400 font-medium">
          {isHi
            ? 'जैसे ही इंटरनेट चालू होगा, न्वील स्वतः कनेक्ट हो जाएगा।'
            : 'Nviel will automatically reconnect as soon as your internet is back.'}
        </p>
      </div>
    </div>
  );
};
