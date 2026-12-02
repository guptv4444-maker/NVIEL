import React, { useState, useEffect } from 'react';
import { UserRole, CreatorType } from '../types';
import { useBackButton } from '../utils/useBackButton';
import { LogOut, ShieldCheck, Check, X, Building, User, Shield, Loader2 } from 'lucide-react';

interface ExitConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmExit: (allDevices?: boolean) => Promise<void> | void;
  userRole: UserRole;
  creatorType?: CreatorType;
  userName?: string;
  businessName?: string;
}

export const ExitConfirmationModal: React.FC<ExitConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirmExit,
  userRole,
  creatorType,
  userName = 'Member',
  businessName
}) => {
  const [allDevices, setAllDevices] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useBackButton(isOpen, () => {
    if (!isSigningOut) onClose();
  }, 'exitConfirmationModal');

  useEffect(() => {
    if (isOpen) {
      setAllDevices(false);
      setIsSigningOut(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isAdmin = userRole === 'admin';
  const isSmallBusiness = userRole === 'creator' && creatorType === 'small_business';
  const isIndividualCreator = userRole === 'creator' && creatorType !== 'small_business';

  const accountTitle = isAdmin
    ? `Admin / Executive Session (${userName})`
    : isSmallBusiness
    ? `Small Business Studio (${businessName || userName})`
    : isIndividualCreator
    ? `Individual Creator (${userName})`
    : `Customer Account (${userName})`;

  const handleConfirm = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await onConfirmExit(allDevices);
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-teal-950/60 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-200 gpu-layer">
      <div className="bg-white dark:bg-[#0D1730] rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-cyan-500/30 overflow-hidden text-teal-950 dark:text-slate-100 animate-in zoom-in-95 duration-200">
        {/* Top Header Banner */}
        <div className="bg-teal-900 dark:bg-[#091224] text-white p-6 relative flex flex-col items-center text-center space-y-3 border-b border-teal-800/60 dark:border-slate-800">
          <button
            type="button"
            disabled={isSigningOut}
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-full transition-all cursor-pointer disabled:opacity-50"
            title="Stay Signed In"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-14 h-14 bg-amber-500/15 border-2 border-amber-400/40 rounded-2xl flex items-center justify-center text-amber-400 shadow-inner">
            <LogOut className="w-7 h-7 text-amber-400" />
          </div>

          <div className="space-y-1">
            <span className="px-2.5 py-0.5 bg-amber-400/20 text-amber-300 font-extrabold text-[10px] rounded-full uppercase tracking-wider inline-flex items-center gap-1">
              <Shield className="w-3 h-3 text-amber-400" />
              <span>Account Security</span>
            </span>
            <h2 className="text-xl font-black text-white">Sign out of NVIEL?</h2>
            <p className="text-xs text-slate-300 font-medium">
              Your orders, chats, and saved studio details remain encrypted and intact.
            </p>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2 text-left">
            <div className="flex items-center space-x-2.5">
              {isSmallBusiness ? (
                <div className="p-1.5 bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 rounded-lg">
                  <Building className="w-4 h-4" />
                </div>
              ) : (
                <div className="p-1.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded-lg">
                  <User className="w-4 h-4" />
                </div>
              )}

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 block leading-none">
                  Active Account
                </span>
                <span className="text-xs font-black text-teal-950 dark:text-white leading-tight block mt-0.5">
                  {accountTitle}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 font-normal pt-2 border-t border-slate-200/80 dark:border-slate-800">
              {isAdmin && 'Signing out clears your executive operations token and closes administrative access on this device.'}
              {isSmallBusiness && 'Signing out locks your Small Business Studio until you authenticate again.'}
              {isIndividualCreator && 'Signing out locks your Individual Creator Studio. Proposals and payouts remain safely preserved.'}
              {!isAdmin && userRole === 'customer' && 'Signing out clears your browser session token. Active custom orders and escrow remain protected.'}
            </p>
          </div>

          {/* Multi-device sign out option */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allDevices}
              disabled={isSigningOut}
              onChange={(e) => setAllDevices(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-rose-600 cursor-pointer"
            />
            <div className="text-left">
              <span className="block text-xs font-extrabold text-slate-800 dark:text-slate-200">
                Sign out from all active devices
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Immediately revokes every open NVIEL web &amp; mobile session linked to your account.
              </span>
            </div>
          </label>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={isSigningOut}
              onClick={onClose}
              className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all flex items-center justify-center space-x-1.5 cursor-pointer border border-emerald-500 disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>Stay Signed In</span>
            </button>

            <button
              type="button"
              disabled={isSigningOut}
              onClick={handleConfirm}
              className="px-4 py-3 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs sm:text-sm rounded-2xl transition-all flex items-center justify-center space-x-1.5 cursor-pointer shadow-md active:scale-[0.98] disabled:opacity-60"
            >
              {isSigningOut ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing Out...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>{allDevices ? 'Sign Out All' : 'Sign Out'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="bg-slate-50 dark:bg-[#091124] border-t border-slate-200 dark:border-slate-800 px-6 py-3 text-center">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>HttpOnly Session Revocation &amp; 256-Bit Escrow Protection</span>
          </p>
        </div>
      </div>
    </div>
  );
};
