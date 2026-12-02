import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  Sparkles,
  ShoppingBag,
  Palette,
  Building2,
  DollarSign,
  UserCheck,
  ShieldCheck,
  LifeBuoy,
  LogOut,
  ChevronRight,
  Crown,
  Briefcase,
  Layers,
  Menu,
  X
} from 'lucide-react';
import { AdminAuthProfile, AdminOverviewData, AdminRole } from '../../types';
import {
  verifyAdminSession,
  fetchAdminOverview,
  exportAdminDataset
} from '../../lib/adminService';
import { AdminHeaderNav } from './AdminHeaderNav';
import { FounderOverviewView } from './FounderOverviewView';
import { EmployeeOverviewView } from './EmployeeOverviewView';
import { UserAnalyticsView } from './UserAnalyticsView';
import { RequestAnalyticsView } from './RequestAnalyticsView';
import { OrderAnalyticsView } from './OrderAnalyticsView';
import { CreatorAnalyticsView } from './CreatorAnalyticsView';
import { FounderFinancialView } from './FounderFinancialView';
import { EmployeeManagementView } from './EmployeeManagementView';
import { AuditLogsView } from './AuditLogsView';
import { SupportOperationsView } from './SupportOperationsView';
import { GoogleAiStudioLiveEditView } from './GoogleAiStudioLiveEditView';
import { SmallBusinessAnalyticsView } from './SmallBusinessAnalyticsView';
import { PlatformLiveEditView } from './PlatformLiveEditView';
import { AdminRoleSwitcherModal } from './AdminRoleSwitcherModal';

interface InternalAdminDashboardProps {
  onExitPortal: () => void;
  initialUserEmail?: string;
}

export const InternalAdminDashboard: React.FC<InternalAdminDashboardProps> = ({
  onExitPortal,
  initialUserEmail = ''
}) => {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [dateRange, setDateRange] = useState<string>('30d');
  const [authProfile, setAuthProfile] = useState<AdminAuthProfile | null>(null);
  const [overviewData, setOverviewData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    initSession(initialUserEmail);
  }, [initialUserEmail]);

  useEffect(() => {
    if (authProfile?.email) {
      loadOverviewData();
    }
  }, [authProfile?.email, dateRange]);

  const initSession = async (email: string) => {
    setLoading(true);
    try {
      const profile = await verifyAdminSession(email);
      setAuthProfile(profile);
      const data = await fetchAdminOverview(email, dateRange);
      setOverviewData(data);
    } catch (err) {
      console.error('Failed to initialize admin session:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadOverviewData = async () => {
    if (!authProfile?.email) return;
    try {
      const data = await fetchAdminOverview(authProfile.email, dateRange);
      setOverviewData(data);
    } catch (err) {
      console.error('Failed to refresh overview:', err);
    }
  };

  const handleSelectAccount = async (email: string) => {
    await initSession(email);
    const isFounderEmail = email.trim().toLowerCase() === 'guptvikash17@gmail.com';
    if (!isFounderEmail && ['financials', 'employees', 'audit_logs'].includes(activeTab)) {
      setActiveTab('overview');
    }
  };

  const handleTriggerExport = (type: 'users' | 'requests' | 'orders' | 'creators' | 'financials') => {
    if (!authProfile?.email) return;
    exportAdminDataset(authProfile.email, type, 'csv');
  };

  const navItems = [
    {
      id: 'overview',
      label: 'Executive Overview',
      icon: LayoutDashboard,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'users',
      label: 'User Analytics',
      icon: Users,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'requests',
      label: 'Custom Requests',
      icon: Sparkles,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'orders',
      label: 'Order Logistics',
      icon: ShoppingBag,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'creators',
      label: 'Artisans & Creators',
      icon: Palette,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'businesses',
      label: 'Small Business & Studios',
      icon: Building2,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'support',
      label: 'Customer Support',
      icon: LifeBuoy,
      roles: ['FOUNDER', 'EMPLOYEE']
    },
    {
      id: 'platform_edit',
      label: 'Live Platform Edit',
      icon: Layers,
      roles: ['FOUNDER'],
      badge: 'Founder Only'
    },
    {
      id: 'live_edit',
      label: 'Google AI Studio (Live Edit)',
      icon: Sparkles,
      roles: ['FOUNDER', 'EMPLOYEE'],
      permission: 'ACCESS_AI_STUDIO',
      badge: 'Dev Access'
    },
    // STRICT FOUNDER ONLY TABS
    {
      id: 'financials',
      label: '5% Fee & Receive Account',
      icon: DollarSign,
      roles: ['FOUNDER'],
      badge: 'Founder Only'
    },
    {
      id: 'employees',
      label: 'Add Employees & Performance',
      icon: UserCheck,
      roles: ['FOUNDER'],
      badge: 'Founder Only'
    },
    {
      id: 'audit_logs',
      label: 'Security Audit Trail',
      icon: ShieldCheck,
      roles: ['FOUNDER'],
      badge: 'Founder Only'
    }
  ];

  const visibleNavItems = navItems.filter(item => {
    if (!item.roles.includes(authProfile?.role || 'EMPLOYEE')) return false;
    if ((item as any).permission && !authProfile?.permissions.includes((item as any).permission) && !isFounder) return false;
    return true;
  });

  return (
    <div className="min-h-dvh bg-stone-100 dark:bg-stone-900 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors">
      
      {/* Top Header Navigation */}
      <AdminHeaderNav
        authProfile={authProfile}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dateRange={dateRange}
        onChangeDateRange={setDateRange}
        onOpenRoleSwitcher={() => setShowRoleSwitcher(true)}
        onExitPortal={onExitPortal}
        onTriggerExport={handleTriggerExport}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6 flex flex-col md:flex-row gap-4 md:gap-6">
        
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden md:flex flex-col w-64 shrink-0 space-y-4">
          
          {/* Active Profile Card */}
          <div className="bg-white dark:bg-stone-800 p-4 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-2">
            <div className="flex items-center space-x-2.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                isFounder
                  ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                  : 'bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300'
              }`}>
                {isFounder ? <Crown className="w-5 h-5" /> : <Briefcase className="w-5 h-5" />}
              </div>
              <div className="line-clamp-2">
                <div className="font-semibold text-xs text-stone-900 dark:text-stone-100 line-clamp-2">
                  {authProfile?.name || 'Administrator'}
                </div>
                <div className="text-[10px] text-stone-500 font-mono line-clamp-2">
                  {authProfile?.email}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-stone-100 dark:border-stone-700 flex items-center justify-between text-[11px]">
              <span className="text-stone-400">Clearance:</span>
              <span className={`font-mono font-bold ${
                isFounder ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'
              }`}>
                {authProfile?.role}
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="bg-white dark:bg-stone-800 p-2.5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-1">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Operations & Analytics
            </div>

            {visibleNavItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isFounderTab = item.roles.length === 1 && item.roles[0] === 'FOUNDER';

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl font-medium transition ${
                    isActive
                      ? isFounderTab
                        ? 'bg-amber-500 text-white font-semibold shadow-xs'
                        : 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold shadow-xs'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-750'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>

                  {item.badge && (
                    <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Switch Role Trigger */}
          <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700 text-center">
            <button
              onClick={() => setShowRoleSwitcher(true)}
              className="w-full text-xs font-semibold text-stone-700 dark:text-stone-300 hover:text-stone-900 py-1 cursor-pointer"
            >
              Switch Admin Account
            </button>
          </div>

        </aside>

        {/* Mobile Horizontal Navigation (Visible only on mobile) */}
        <div className="md:hidden flex overflow-x-auto gap-2 pb-2 -mx-4 px-4 scrollbar-hide shrink-0">
          {visibleNavItems.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeTab === item.id
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
              }`}
            >
              <item.icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Main Workspace View Pane */}
        <main className="flex-1 min-w-0">
          {activeTab === 'overview' && (
            isFounder ? (
              <FounderOverviewView overviewData={overviewData} authProfile={authProfile} onNavigateTab={setActiveTab} />
            ) : (
              <EmployeeOverviewView overviewData={overviewData} authProfile={authProfile} onNavigateTab={setActiveTab} />
            )
          )}

          {activeTab === 'users' && (
            <UserAnalyticsView authProfile={authProfile} />
          )}

          {activeTab === 'requests' && (
            <RequestAnalyticsView authProfile={authProfile} />
          )}

          {activeTab === 'orders' && (
            <OrderAnalyticsView authProfile={authProfile} />
          )}

          {activeTab === 'creators' && (
            <CreatorAnalyticsView authProfile={authProfile} />
          )}

          {activeTab === 'businesses' && (
            <SmallBusinessAnalyticsView authProfile={authProfile} />
          )}

          {activeTab === 'support' && (
            <SupportOperationsView authProfile={authProfile} />
          )}

          {activeTab === 'platform_edit' && (
            <PlatformLiveEditView authProfile={authProfile} />
          )}

          {activeTab === 'live_edit' && (
            <GoogleAiStudioLiveEditView authProfile={authProfile} />
          )}

          {/* FOUNDER CLEARANCE GATED TABS */}
          {activeTab === 'financials' && (
            <FounderFinancialView authProfile={authProfile} />
          )}

          {activeTab === 'employees' && (
            <EmployeeManagementView authProfile={authProfile} />
          )}

          {activeTab === 'audit_logs' && (
            <AuditLogsView authProfile={authProfile} />
          )}
        </main>

      </div>

      {/* Role Switcher Modal */}
      <AdminRoleSwitcherModal
        currentProfile={authProfile}
        isOpen={showRoleSwitcher}
        onClose={() => setShowRoleSwitcher(false)}
        onSelectAccount={handleSelectAccount}
      />

    </div>
  );
};
