import React, { useState, useEffect } from 'react';
import { NvielLogo } from '../NvielLogo';
import {
  ShieldCheck,
  Crown,
  Briefcase,
  Users,
  LogOut,
  Calendar,
  Layers,
  ArrowRightLeft,
  Lock,
  Download,
  AlertCircle,
  ArrowLeft,
  Clock
} from 'lucide-react';
import { AdminAuthProfile } from '../../types';

interface AdminHeaderNavProps {
  authProfile: AdminAuthProfile | null;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  dateRange: string;
  onChangeDateRange: (range: string) => void;
  onOpenRoleSwitcher: () => void;
  onExitPortal: () => void;
  onTriggerExport: (type: 'users' | 'requests' | 'orders' | 'creators' | 'financials') => void;
}

export const AdminHeaderNav: React.FC<AdminHeaderNavProps> = ({
  authProfile,
  activeTab,
  onSelectTab,
  dateRange,
  onChangeDateRange,
  onOpenRoleSwitcher,
  onExitPortal,
  onTriggerExport
}) => {
  const isFounder = authProfile?.role === 'FOUNDER';
  const [sessionSeconds, setSessionSeconds] = useState(0);

  useEffect(() => {
    if (authProfile && !isFounder) {
      const interval = setInterval(() => {
        setSessionSeconds(prev => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [authProfile, isFounder]);

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-stone-900/95 backdrop-blur border-b border-stone-200 dark:border-stone-800 transition-colors shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-18 py-1">
          
          {/* Logo & Portal Identity & Back Button */}
          <div className="flex items-center space-x-3">
            {/* Direct Header Back Button */}
            <button
              onClick={onExitPortal}
              id="admin-header-back-btn"
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:text-stone-950 dark:text-stone-300 dark:hover:text-white bg-stone-100 hover:bg-stone-200/80 dark:bg-stone-800 dark:hover:bg-stone-700/80 rounded-xl border border-stone-200/80 dark:border-stone-700 transition cursor-pointer active:scale-95 shadow-2xs"
              title="Return to Marketplace / Home"
            >
              <ArrowLeft className="w-4 h-4 text-stone-600 dark:text-stone-300" />
              <span className="font-medium">Back</span>
            </button>

            <div className="h-6 w-px bg-stone-200 dark:bg-stone-800 hidden sm:block" />

            <div className="flex items-center space-x-2">
              <NvielLogo size="sm" />
              <div>
                <div className="flex items-center space-x-2">
                  <span className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                    isFounder
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                      : 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/60'
                  }`}>
                    {isFounder ? 'FOUNDER CONSOLE' : 'OPERATIONS PORTAL'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 hidden sm:block">
                  {isFounder
                    ? 'Complete Platform Governance, Financials & RBAC Clearance'
                    : 'Operational Analytics & Fulfillment Control (Zero Financial Access)'}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Date Range & Export & Role Switcher Actions */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            
            {/* Time Filter */}
            <div className="hidden md:flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-lg border border-stone-200 dark:border-stone-700">
              <Calendar className="w-3.5 h-3.5 text-stone-400 ml-1.5 mr-1" />
              {(['7d', '30d', '90d'] as const).map(range => (
                <button
                  key={range}
                  onClick={() => onChangeDateRange(range)}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition-all ${
                    dateRange === range
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs font-semibold'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : '90 Days'}
                </button>
              ))}
            </div>

            {/* Quick Export Dropdown / Trigger */}
            <div className="relative group">
              <button
                id="admin-export-btn"
                className="flex items-center space-x-1 px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-lg border border-stone-200 dark:border-stone-700 transition"
              >
                <Download className="w-3.5 h-3.5 text-stone-500" />
                <span className="hidden sm:inline">Export</span>
              </button>

              <div className="absolute right-0 mt-1 w-48 bg-white dark:bg-stone-800 rounded-xl shadow-lg border border-stone-200 dark:border-stone-700 py-1 hidden group-hover:block z-50">
                <div className="px-3 py-1.5 border-b border-stone-100 dark:border-stone-700 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Operational Datasets
                </div>
                <button
                  onClick={() => onTriggerExport('orders')}
                  className="w-full text-left px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700/60 transition flex items-center justify-between"
                >
                  <span>Orders Log</span>
                  <span className="text-[10px] text-stone-400">CSV</span>
                </button>
                <button
                  onClick={() => onTriggerExport('users')}
                  className="w-full text-left px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700/60 transition flex items-center justify-between"
                >
                  <span>User Base</span>
                  <span className="text-[10px] text-stone-400">CSV</span>
                </button>
                <button
                  onClick={() => onTriggerExport('requests')}
                  className="w-full text-left px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700/60 transition flex items-center justify-between"
                >
                  <span>Requests Pipeline</span>
                  <span className="text-[10px] text-stone-400">CSV</span>
                </button>
                <button
                  onClick={() => onTriggerExport('creators')}
                  className="w-full text-left px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700/60 transition flex items-center justify-between"
                >
                  <span>Creators Roster</span>
                  <span className="text-[10px] text-stone-400">CSV</span>
                </button>

                {isFounder && (
                  <>
                    <div className="px-3 py-1.5 border-t border-stone-100 dark:border-stone-700 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mt-1">
                      Founder Financials
                    </div>
                    <button
                      onClick={() => onTriggerExport('financials')}
                      className="w-full text-left px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition flex items-center justify-between"
                    >
                      <span>Ledger & Platform Fees</span>
                      <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-1.5 rounded">
                        CSV
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Authenticated User Badge & Role Switcher */}
            <button
              onClick={onOpenRoleSwitcher}
              className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition shadow-xs ${
                isFounder
                  ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/30 dark:hover:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-900 dark:text-teal-200'
              }`}
              title="Profile / Switch Account"
            >
              {isFounder ? (
                <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <Briefcase className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              )}
              <div className="text-left hidden lg:block">
                <div className="font-semibold leading-tight">{authProfile?.name || 'Admin'}</div>
                <div className="text-[10px] opacity-75">{authProfile?.role}</div>
              </div>
              <ArrowRightLeft className="w-3 h-3 ml-1 opacity-60" />
            </button>

            {/* Employee Session Time Counter */}
            {!isFounder && (
              <div className="hidden lg:flex items-center space-x-1.5 px-3 py-1.5 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-600 dark:text-stone-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTime(sessionSeconds)}</span>
              </div>
            )}

            {/* Exit / Logout Internal Portal Button */}
            <button
              onClick={onExitPortal}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-950/40 rounded-lg transition border border-red-200 dark:border-red-900"
              title="Logout & Exit Portal"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout & Exit</span>
            </button>

          </div>
        </div>
      </div>
    </header>
  );
};
