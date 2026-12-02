import React, { useState, useEffect } from 'react';
import { Smartphone, Laptop, CheckCircle2, X, Sparkles, Zap, Moon, Monitor } from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';
import { useFpsOptimizer } from '../utils/fpsOptimizer';
import { useTheme } from '../utils/ThemeContext';
import { useScreenFit } from '../utils/useScreenFit';

export const DeviceCompatibilityBanner: React.FC = () => {
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const { refreshRate, is120Hz, isHighRefresh } = useFpsOptimizer();
  const { isDark, mode } = useTheme();
  const { width, category, orientation, isMobile } = useScreenFit();

  const [deviceType, setDeviceType] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nviel_device_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      if (/iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream) {
        setDeviceType('ios');
      } else if (/android/i.test(userAgent)) {
        setDeviceType('android');
      } else {
        setDeviceType('desktop');
      }
    }
  }, []);

  if (isDismissed) return null;

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem('nviel_device_banner_dismissed', 'true');
    } catch {
      // Ignore
    }
  };

  const getScreenCategoryLabel = () => {
    if (category === 'compact_mobile') return 'Compact Phone';
    if (category === 'mobile') return 'Phone';
    if (category === 'tablet') return 'Tablet';
    if (category === 'laptop') return 'Laptop';
    if (category === 'desktop') return 'Desktop';
    return 'UltraWide';
  };

  return (
    <div className="bg-gradient-to-r from-slate-900 via-[#0B1530] to-slate-900 text-white border-b border-cyan-500/20 px-2.5 sm:px-3 py-1.5 text-xs transition-colors w-full overflow-hidden">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <span className="p-1 bg-cyan-500/20 text-cyan-400 rounded-lg shrink-0">
            {deviceType === 'ios' ? (
              <Smartphone className="w-3.5 h-3.5" />
            ) : deviceType === 'android' ? (
              <Smartphone className="w-3.5 h-3.5" />
            ) : (
              <Monitor className="w-3.5 h-3.5" />
            )}
          </span>
          <p className="text-[10px] sm:text-[11px] leading-tight text-slate-200 line-clamp-2">
            <span className="font-black text-cyan-300 mr-1">
              {deviceType === 'ios'
                ? 'iOS Dynamic Display'
                : deviceType === 'android'
                ? 'Android Dynamic Screen'
                : 'Adaptive Display Engine'}
              :
            </span>
            {isHi
              ? `स्क्रीन आकार (${getScreenCategoryLabel()} • ${width}px) के अनुसार स्वतः अनुकूलित`
              : `Auto-fitted for ${getScreenCategoryLabel()} (${width}px • ${orientation})`}
          </p>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 text-[9px] sm:text-[10px]">
          {/* Dynamic Screen Fit Indicator */}
          <span className="inline-flex items-center gap-1 text-emerald-300 font-bold bg-emerald-950/80 px-1.5 sm:px-2 py-0.5 rounded-md border border-emerald-500/30">
            <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-400" />
            <span>Fit {width}px</span>
          </span>

          {/* Dynamic 120FPS / Refresh rate badge */}
          <span className="inline-flex items-center gap-0.5 sm:gap-1 text-cyan-300 font-black bg-cyan-950/80 px-1.5 sm:px-2 py-0.5 rounded-md border border-cyan-500/30 font-mono">
            <Zap className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-cyan-400 fill-cyan-400" />
            <span>{is120Hz ? '120Hz' : `${refreshRate}fps`}</span>
          </span>

          {/* Dark Mode badge */}
          {isDark && (
            <span className="hidden md:inline-flex items-center gap-1 text-cyan-300 font-bold bg-cyan-950/80 px-1.5 sm:px-2 py-0.5 rounded-md border border-cyan-500/30">
              <Moon className="w-3 h-3 text-cyan-400" />
              <span>Dark</span>
            </span>
          )}

          <button
            onClick={handleDismiss}
            className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

