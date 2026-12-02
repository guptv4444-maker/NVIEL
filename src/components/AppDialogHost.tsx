import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  AppConfirmOptions,
  AppToastPayload,
  subscribeAppConfirms,
  subscribeAppToasts,
} from '../utils/appDialogs';

interface PendingConfirm {
  options: AppConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

export const AppDialogHost: React.FC = () => {
  const [toasts, setToasts] = useState<AppToastPayload[]>([]);
  const [confirmQueue, setConfirmQueue] = useState<PendingConfirm[]>([]);

  useEffect(() => {
    const unsubToasts = subscribeAppToasts((toast) => {
      setToasts((prev) => [...prev.slice(-4), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
      }, toast.durationMs);
    });

    const unsubConfirms = subscribeAppConfirms((options, resolve) => {
      setConfirmQueue((prev) => [...prev, { options, resolve }]);
    });

    return () => {
      unsubToasts();
      unsubConfirms();
    };
  }, []);

  const activeConfirm = confirmQueue[0] || null;

  const handleResolveConfirm = (result: boolean) => {
    if (!activeConfirm) return;
    activeConfirm.resolve(result);
    setConfirmQueue((prev) => prev.slice(1));
  };

  useEffect(() => {
    if (!activeConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleResolveConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeConfirm]);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <>
      {/* Non-blocking Toast Viewport */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-[9998] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        >
          {toasts.map((toast) => {
            const toneStyles =
              toast.type === 'success'
                ? 'border-emerald-500/35 bg-white/95 dark:bg-[#0D1A2B]/95 text-slate-900 dark:text-slate-100'
                : toast.type === 'error'
                ? 'border-rose-500/40 bg-white/95 dark:bg-[#1E1017]/95 text-slate-900 dark:text-slate-100'
                : toast.type === 'warning'
                ? 'border-amber-500/40 bg-white/95 dark:bg-[#1C170D]/95 text-slate-900 dark:text-slate-100'
                : 'border-cyan-500/35 bg-white/95 dark:bg-[#0B1528]/95 text-slate-900 dark:text-slate-100';

            const IconComponent =
              toast.type === 'success'
                ? CheckCircle2
                : toast.type === 'error'
                ? XCircle
                : toast.type === 'warning'
                ? AlertTriangle
                : Info;

            const iconColor =
              toast.type === 'success'
                ? 'text-emerald-600 dark:text-emerald-400'
                : toast.type === 'error'
                ? 'text-rose-600 dark:text-rose-400'
                : toast.type === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-cyan-600 dark:text-cyan-400';

            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xl backdrop-blur-md transition-all ${toneStyles}`}
              >
                <IconComponent className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
                <div className="flex-1 min-w-0">
                  {toast.title && (
                    <p className="text-xs font-bold uppercase tracking-wider mb-0.5 text-slate-700 dark:text-slate-300">
                      {toast.title}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-line break-words">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* International-Grade Confirmation Modal */}
      {activeConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          onClick={() => handleResolveConfirm(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0D1730] p-6 shadow-2xl text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              {(() => {
                const effectiveTone = activeConfirm.options.tone || activeConfirm.options.variant || 'default';
                return (
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      effectiveTone === 'danger'
                        ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                );
              })()}
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  {activeConfirm.options.title || 'Confirm Action'}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                  {activeConfirm.options.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleResolveConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {activeConfirm.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => handleResolveConfirm(true)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white shadow-md transition-colors ${
                  (activeConfirm.options.tone || activeConfirm.options.variant) === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-slate-900 dark:bg-amber-500 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400'
                }`}
              >
                {activeConfirm.options.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
