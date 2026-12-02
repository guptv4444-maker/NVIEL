import React from 'react';
import {
  AuthRole,
  ClientUserSession,
  logoutSession
} from '../lib/sessionManager';
import {
  ShoppingBag,
  Wrench,
  Building2,
  ShieldCheck,
  Crown,
  LogIn,
  LogOut,
  X,
  ArrowRight,
  Sparkles,
  Lock
} from 'lucide-react';
import { NvielLogo } from './NvielLogo';
import { ThemeToggle } from './ThemeToggle';

interface SwitchPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession: ClientUserSession | null;
  onOpenLoginModal: (role: AuthRole) => void;
  onNavigateToTab: (tab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin') => void;
  onLogout?: (allDevices?: boolean) => Promise<void> | void;
}

export const SwitchPortalModal: React.FC<SwitchPortalModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  onOpenLoginModal,
  onNavigateToTab,
  onLogout
}) => {
  if (!isOpen) return null;

  const portals: Array<{
    role: AuthRole;
    title: string;
    description: string;
    tab: 'customer' | 'creator' | 'admin';
    icon: any;
    color: string;
    bgColor: string;
    borderColor: string;
    tag: string;
  }> = [
    {
      role: 'CUSTOMER',
      title: 'Customer Marketplace',
      description: 'Post custom design requests, review bids, manage orders & secure escrow.',
      tab: 'customer',
      icon: ShoppingBag,
      color: 'text-teal-600 dark:text-cyan-400',
      bgColor: 'bg-teal-500/10 dark:bg-cyan-500/10',
      borderColor: 'border-teal-200 dark:border-cyan-500/30',
      tag: 'B2C Shoppers'
    },
    {
      role: 'INDIVIDUAL_CREATOR',
      title: 'Individual Creator / Artisan',
      description: 'Accept custom commissions, quote bids, manage studio capacity & receive payouts.',
      tab: 'creator',
      icon: Wrench,
      color: 'text-orange-600 dark:text-orange-400',
      bgColor: 'bg-orange-500/10 dark:bg-orange-500/10',
      borderColor: 'border-orange-200 dark:border-orange-500/30',
      tag: 'Solo Artisans'
    },
    {
      role: 'SMALL_BUSINESS',
      title: 'Small Business / Workshop Studio',
      description: 'Manage production batches, commercial bids, verified studio catalog & business payouts.',
      tab: 'creator',
      icon: Building2,
      color: 'text-purple-600 dark:text-purple-400',
      bgColor: 'bg-purple-500/10 dark:bg-purple-500/10',
      borderColor: 'border-purple-200 dark:border-purple-500/30',
      tag: 'MSME Studios'
    },
    {
      role: 'EMPLOYEE',
      title: 'Employee / Staff Operations',
      description: 'Marketplace moderation, dispute arbitration, customer support & operations.',
      tab: 'admin',
      icon: ShieldCheck,
      color: 'text-blue-600 dark:text-blue-400',
      bgColor: 'bg-blue-500/10 dark:bg-blue-500/10',
      borderColor: 'border-blue-200 dark:border-blue-500/30',
      tag: 'NVIEL Team'
    },
    {
      role: 'FOUNDER',
      title: 'Founder & Executive Clearance',
      description: 'System metrics, platform revenue shares, escrow vault settlement & system controls.',
      tab: 'admin',
      icon: Crown,
      color: 'text-amber-600 dark:text-amber-400',
      bgColor: 'bg-amber-500/10 dark:bg-amber-500/10',
      borderColor: 'border-amber-200 dark:border-amber-500/30',
      tag: 'C-Level'
    }
  ];

  const handleSelectPortal = async (portal: (typeof portals)[0]) => {
    // If already in this role, simply close and go to tab
    if (currentSession && currentSession.role === portal.role) {
      onNavigateToTab(portal.tab);
      onClose();
      return;
    }

    // Strict Role Isolation: To switch to a different role, require log out & login
    if (currentSession) {
      if (onLogout) {
        await onLogout(false);
      } else {
        await logoutSession();
      }
    }

    onClose();
    onOpenLoginModal(portal.role);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#0A1227] rounded-3xl max-w-2xl w-full border border-teal-200 dark:border-cyan-500/30 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-teal-100 dark:border-cyan-500/20 bg-[#FAF8F5] dark:bg-[#0E1A38] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <NvielLogo size="sm" />
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  NVIEL Portal Directory
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-cyan-950 border border-teal-300 dark:border-cyan-700 text-[10px] font-black text-teal-800 dark:text-cyan-300 uppercase tracking-wider flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>Strict RBAC</span>
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Each account role connects to its verified portal.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <ThemeToggle compact />
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Portals List */}
        <div className="p-6 space-y-3 overflow-y-auto">
          {portals.map((portal) => {
            const Icon = portal.icon;
            const isActive = currentSession?.role === portal.role;

            return (
              <div
                key={portal.role}
                className={`p-4 rounded-2xl border transition-all ${
                  isActive
                    ? 'bg-teal-50/60 dark:bg-cyan-950/30 border-teal-400 dark:border-cyan-500 shadow-md ring-2 ring-teal-500/20'
                    : 'bg-white dark:bg-[#0E1A38] border-slate-200 dark:border-slate-800 hover:border-teal-300 dark:hover:border-cyan-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center space-x-3.5">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${portal.bgColor} ${portal.borderColor} ${portal.color}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                          {portal.title}
                        </h3>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                          {portal.tag}
                        </span>
                        {isActive && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-teal-500 text-white shadow-xs">
                            Active Session
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {portal.description}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleSelectPortal(portal)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 transition-all flex items-center space-x-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-teal-600 dark:bg-cyan-600 hover:bg-teal-700 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-cyan-950/40 text-slate-700 dark:text-slate-200 hover:text-teal-900 dark:hover:text-cyan-300'
                    }`}
                  >
                    {isActive ? (
                      <>
                        <span>Enter Portal</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign In</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-teal-100 dark:border-cyan-500/20 bg-[#FAF8F5] dark:bg-[#0E1A38] flex items-center justify-between text-xs">
          <div className="flex items-center space-x-1.5 text-slate-500 dark:text-slate-400">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>NVIEL Multi-Portal Security Engine</span>
          </div>

          {currentSession && (
            <button
              onClick={async () => {
                if (onLogout) {
                  await onLogout(true);
                } else {
                  await logoutSession({ allDevices: true });
                }
                onClose();
              }}
              className="font-bold text-red-600 dark:text-red-400 hover:text-red-700 flex items-center space-x-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out All Sessions</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
