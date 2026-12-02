import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Sun, Moon, Zap, Check, X } from 'lucide-react';
import { useTheme } from '../utils/ThemeContext';
import { useFpsOptimizer } from '../utils/fpsOptimizer';
import { useLanguage } from '../utils/LanguageContext';
import { triggerHaptic } from '../utils/deviceNativeFeatures';

export const ThemeToggle: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isDark, toggleTheme } = useTheme();
  const { refreshRate } = useFpsOptimizer();
  const { language } = useLanguage();
  const isHi = language === 'hi';
  
  const [showConfirm, setShowConfirm] = useState(false);

  const handleToggleClick = () => {
    triggerHaptic('light');
    setShowConfirm(true);
  };

  const handleConfirm = () => {
    triggerHaptic('medium');
    toggleTheme();
    setShowConfirm(false);
  };

  const handleCancel = () => {
    setShowConfirm(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleToggleClick}
        className={`p-1.5 sm:px-3 sm:py-1.5 rounded-xl font-extrabold text-xs flex items-center space-x-2 border transition-all duration-200 cursor-pointer shadow-2xs active:scale-95 tap-bounce ${
          isDark
            ? 'bg-slate-900/90 text-cyan-300 border-cyan-500/40 hover:bg-slate-800 ring-1 ring-cyan-500/30'
            : 'bg-[#FAF8F5] text-slate-800 border-teal-300 hover:bg-teal-50/80 ring-1 ring-teal-200/50'
        }`}
        title={
          isHi
            ? `वर्तमान मोड: ${isDark ? 'डार्क मोड (नाइट)' : 'नॉर्मल मोड'} — बदलने के लिए टैप करें`
            : `Current: ${isDark ? 'Dark Mode (Night)' : 'Normal Mode'} — Tap to toggle`
        }
        aria-label="Toggle Night Mode"
      >
        {/* Dynamic Theme Icon with animated rotation */}
        <div className="relative flex items-center justify-center shrink-0">
          {isDark ? (
            <Moon className="w-4 h-4 text-cyan-300 fill-cyan-400/30" />
          ) : (
            <Sun className="w-4 h-4 text-amber-600 fill-amber-400/40" />
          )}
        </div>

        {/* Text Label on Desktop / Tablet */}
        {!compact && (
          <span className="hidden sm:flex items-center gap-1.5 font-bold text-xs tracking-tight">
            <span>
              {isDark
                ? (isHi ? 'डार्क मोड' : 'Dark Mode')
                : (isHi ? 'नॉर्मल मोड' : 'Normal Mode')}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono font-black ${
                isDark
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'bg-teal-100 text-teal-900 border border-teal-200'
              }`}
            >
              {refreshRate}Hz
            </span>
          </span>
        )}
      </button>

      {/* Confirmation Modal */}
      {showConfirm && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-xs sm:max-w-sm border border-teal-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center space-y-4">
              <div className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center ${isDark ? 'bg-amber-100 text-amber-600 shadow-[0_0_20px_rgba(251,191,36,0.3)]' : 'bg-slate-900 text-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.3)]'}`}>
                {isDark ? <Sun className="w-7 h-7 fill-amber-400/40" /> : <Moon className="w-7 h-7 fill-cyan-400/30" />}
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  {isHi ? (isDark ? 'लाइट मोड में बदलें?' : 'डार्क मोड में बदलें?') : (isDark ? 'Switch to Light Mode?' : 'Switch to Dark Mode?')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                  {isHi 
                    ? (isDark ? 'क्या आप नार्मल (लाइट) मोड में स्विच करना चाहते हैं?' : 'क्या आप नाईट (डार्क) मोड में स्विच करना चाहते हैं?') 
                    : (isDark ? 'Do you want to switch back to the brighter Light Mode?' : 'Do you want to switch to the darker Night Mode?')}
                </p>
              </div>
            </div>
            
            <div className="p-4 bg-slate-50 dark:bg-slate-950/50 flex flex-col sm:flex-row items-center gap-2 sm:gap-3 border-t border-slate-100 dark:border-slate-800">
              <button 
                onClick={handleCancel} 
                className="w-full sm:flex-1 px-4 py-3 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded-xl font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {isHi ? 'रद्द करें' : 'Cancel'}
              </button>
              <button 
                onClick={handleConfirm} 
                className={`w-full sm:flex-1 px-4 py-3 text-white rounded-xl font-black transition-all shadow-lg ${isDark ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/20' : 'bg-slate-800 hover:bg-slate-900 dark:bg-cyan-600 dark:hover:bg-cyan-700 shadow-slate-900/20'}`}
              >
                {isHi ? 'हाँ, बदलें' : 'Yes, Switch'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};


