import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Filter,
  ArrowUpRight,
  TrendingUp,
  Users,
  ShoppingBag,
  Sparkles,
  DollarSign,
  Building2,
  Palette,
  ShieldCheck,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Download,
  ExternalLink,
  ChevronRight,
  Landmark,
  BadgeCheck
} from 'lucide-react';
import {
  AdminAuthProfile,
  AdminOverviewData,
  AdminUserListItem,
  AdminRequestListItem,
  AdminOrderListItem,
  AdminCreatorListItem
} from '../../types';
import {
  fetchAdminUsers,
  fetchAdminRequests,
  fetchAdminOrders,
  fetchAdminCreators,
  fetchAdminBusinesses,
  fetchFounderFinancials,
  exportAdminDataset
} from '../../lib/adminService';

export type DrilldownType =
  | 'gmv'
  | 'platform_fee'
  | 'creator_payouts'
  | 'aov'
  | 'total_users'
  | 'customers'
  | 'artists'
  | 'businesses'
  | 'requests'
  | 'orders'
  | 'category'
  | 'city';

interface AdminMetricDrilldownModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: DrilldownType | null;
  targetFilter?: string; // Optional category name or city name
  authProfile: AdminAuthProfile | null;
  overviewData: AdminOverviewData | null;
  onNavigateTab: (tab: string, filterParam?: string) => void;
}

export const AdminMetricDrilldownModal: React.FC<AdminMetricDrilldownModalProps> = ({
  isOpen,
  onClose,
  type,
  targetFilter,
  authProfile,
  overviewData,
  onNavigateTab
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  // Loaded datasets
  const [usersList, setUsersList] = useState<AdminUserListItem[]>([]);
  const [requestsList, setRequestsList] = useState<AdminRequestListItem[]>([]);
  const [ordersList, setOrdersList] = useState<AdminOrderListItem[]>([]);
  const [creatorsList, setCreatorsList] = useState<AdminCreatorListItem[]>([]);
  const [businessesList, setBusinessesList] = useState<AdminCreatorListItem[]>([]);
  const [financialData, setFinancialData] = useState<any>(null);

  const email = authProfile?.email || 'guptvikash17@gmail.com';
  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    if (!isOpen || !type) return;
    setSearchTerm('');
    setActiveFilter('all');
    loadDrilldownData(type);
  }, [isOpen, type, targetFilter]);

  const loadDrilldownData = async (drillType: DrilldownType) => {
    setLoading(true);
    try {
      if (['total_users', 'customers'].includes(drillType)) {
        const users = await fetchAdminUsers(email);
        setUsersList(users);
      } else if (['requests', 'category'].includes(drillType)) {
        const reqs = await fetchAdminRequests(email);
        setRequestsList(reqs);
      } else if (['orders', 'aov', 'category', 'city'].includes(drillType)) {
        const ords = await fetchAdminOrders(email);
        setOrdersList(ords);
      } else if (['artists', 'city'].includes(drillType)) {
        const crs = await fetchAdminCreators(email);
        setCreatorsList(crs);
      } else if (drillType === 'businesses') {
        const biz = await fetchAdminBusinesses(email);
        setBusinessesList(biz);
      } else if (['gmv', 'platform_fee', 'creator_payouts'].includes(drillType)) {
        if (isFounder) {
          const fin = await fetchFounderFinancials(email);
          setFinancialData(fin);
        }
        const ords = await fetchAdminOrders(email);
        setOrdersList(ords);
      }
    } catch (err) {
      console.error('Failed to load drilldown data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Keyboard navigation: Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !type) return null;

  // Configuration for modal header and content
  const modalConfig = {
    gmv: {
      title: 'Gross Merchandise Value (GMV) Breakdown',
      subtitle: 'Total volume of all customer custom commissions and artisan fulfillment contracts',
      icon: TrendingUp,
      accentColor: 'text-emerald-600 dark:text-emerald-400',
      badgeBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      targetTab: 'financials',
      tabLabel: 'Founder Financial Ledger'
    },
    platform_fee: {
      title: 'NVIEL Platform Fee (5%) Revenue Ledger',
      subtitle: '5% marketplace service fee routed directly to designated Founder account (Vikash Gupta - HDFC)',
      icon: Sparkles,
      accentColor: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      targetTab: 'financials',
      tabLabel: 'Manage Settlement Routing'
    },
    creator_payouts: {
      title: 'Creator Payouts (95%) & Escrow Disbursements',
      subtitle: '95% artisan revenue split safely held in automated escrow until milestone confirmation',
      icon: Users,
      accentColor: 'text-blue-600 dark:text-blue-400',
      badgeBg: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      targetTab: 'financials',
      tabLabel: 'View Creator Payouts Ledger'
    },
    aov: {
      title: 'Average Order Value (AOV) & Basket Analytics',
      subtitle: 'Distribution of bespoke commissions, budget buckets, and conversion performance',
      icon: ShoppingBag,
      accentColor: 'text-purple-600 dark:text-purple-400',
      badgeBg: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      targetTab: 'orders',
      tabLabel: 'Explore All Orders'
    },
    total_users: {
      title: 'Total Registered Users Directory',
      subtitle: 'All customer accounts, individual verified artists, and small business workshops',
      icon: Users,
      accentColor: 'text-stone-800 dark:text-stone-100',
      badgeBg: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border-stone-200 dark:border-stone-700',
      targetTab: 'users',
      tabLabel: 'Open User Analytics'
    },
    customers: {
      title: 'Customer Accounts Listing',
      subtitle: 'Verified individual clients actively browsing, commissioning requests, and placing orders',
      icon: Users,
      accentColor: 'text-stone-800 dark:text-stone-100',
      badgeBg: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border-stone-200 dark:border-stone-700',
      targetTab: 'users',
      tabLabel: 'Open Customer Profiles'
    },
    artists: {
      title: 'Individual Artisans & Creators',
      subtitle: 'Verified independent artists, master weavers, resin artists, and studio badge holders',
      icon: Palette,
      accentColor: 'text-teal-600 dark:text-teal-400',
      badgeBg: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border-teal-200 dark:border-teal-800',
      targetTab: 'creators',
      tabLabel: 'View Artisan Directory'
    },
    businesses: {
      title: 'Small Business & MSME Workshops',
      subtitle: 'Commercial printing units, casting studios, textile looms, and registered MSME facilities',
      icon: Building2,
      accentColor: 'text-indigo-600 dark:text-indigo-400',
      badgeBg: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      targetTab: 'businesses',
      tabLabel: 'View Small Business Hub'
    },
    requests: {
      title: 'Custom Request Pipeline',
      subtitle: 'Live buyer requests awaiting artisan bids, quote approvals, or production starts',
      icon: Sparkles,
      accentColor: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      targetTab: 'requests',
      tabLabel: 'Open Request Management'
    },
    orders: {
      title: 'Orders Fulfillment & Dispatch Pipeline',
      subtitle: 'In-production artisan contracts, quality checks, dispatches, and delivered milestones',
      icon: ShoppingBag,
      accentColor: 'text-emerald-600 dark:text-emerald-400',
      badgeBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      targetTab: 'orders',
      tabLabel: 'Open Order Logistics'
    },
    category: {
      title: `Category Breakdown: ${targetFilter || 'Craft Categories'}`,
      subtitle: `Deep dive into demand volume, artisan bids, and orders for ${targetFilter || 'all categories'}`,
      icon: Palette,
      accentColor: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      targetTab: 'requests',
      tabLabel: `View ${targetFilter || 'Category'} Requests`
    },
    city: {
      title: `City Hub Activity: ${targetFilter || 'Regional Centers'}`,
      subtitle: `Hyperlocal order routing and artisan clusters operating in ${targetFilter || 'selected hub'}`,
      icon: MapPin,
      accentColor: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      targetTab: 'orders',
      tabLabel: `View Orders in ${targetFilter || 'City'}`
    }
  }[type] || {
    title: 'Metric Details',
    subtitle: 'Detailed record listing',
    icon: TrendingUp,
    accentColor: 'text-amber-600',
    badgeBg: 'bg-amber-50 text-amber-700',
    targetTab: 'overview',
    tabLabel: 'View Tab'
  };

  const Icon = modalConfig.icon;

  const handleExportData = (format: 'excel' | 'pdf' | 'csv') => {
    let datasetKey: any = 'users';
    if (['requests', 'category'].includes(type)) datasetKey = 'requests';
    else if (['orders', 'aov', 'city'].includes(type)) datasetKey = 'orders';
    else if (type === 'artists') datasetKey = 'creators';
    else if (type === 'businesses') datasetKey = 'businesses';
    else if (['gmv', 'platform_fee', 'creator_payouts'].includes(type)) datasetKey = 'financials';

    exportAdminDataset(email, datasetKey, format, authProfile);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.2 }}
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-850 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shrink-0">
          <div className="flex items-start space-x-3.5">
            <div className={`p-3 rounded-2xl ${modalConfig.badgeBg} border shadow-xs shrink-0 mt-0.5`}>
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${modalConfig.badgeBg}`}>
                  LIVE METRIC INSPECTOR
                </span>
                {targetFilter && (
                  <span className="text-xs bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-semibold px-2 py-0.5 rounded-md">
                    {targetFilter}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-serif font-bold text-stone-900 dark:text-stone-100 mt-1">
                {modalConfig.title}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-1 sm:line-clamp-none">
                {modalConfig.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 self-end sm:self-center shrink-0">
            {/* Multi-format export dropdown / buttons */}
            <button
              onClick={() => handleExportData('excel')}
              title="Export as Excel"
              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center space-x-1 border border-emerald-200 dark:border-emerald-800 transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Excel</span>
            </button>
            <button
              onClick={() => handleExportData('pdf')}
              title="Export as PDF"
              className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center space-x-1 border border-stone-200 dark:border-stone-700 transition"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onNavigateTab(modalConfig.targetTab, targetFilter);
              }}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs transition cursor-pointer"
            >
              <span>{modalConfig.tabLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-200/50 dark:hover:bg-stone-800 rounded-xl transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Search & Filter Strip */}
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Search records by name, ID, city, or status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick Filter Tabs */}
          <div className="flex items-center space-x-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                activeFilter === 'all'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              All Records
            </button>

            {['total_users'].includes(type) && (
              <>
                <button
                  onClick={() => setActiveFilter('customer')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'customer'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Customers (98)
                </button>
                <button
                  onClick={() => setActiveFilter('artist')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'artist'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Artists (34)
                </button>
                <button
                  onClick={() => setActiveFilter('business')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'business'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  MSMEs (18)
                </button>
              </>
            )}

            {['orders', 'gmv', 'platform_fee', 'creator_payouts'].includes(type) && (
              <>
                <button
                  onClick={() => setActiveFilter('COMPLETED')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'COMPLETED'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Completed
                </button>
                <button
                  onClick={() => setActiveFilter('IN_PRODUCTION')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'IN_PRODUCTION'
                      ? 'bg-blue-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  In Production
                </button>
              </>
            )}

            {type === 'requests' && (
              <>
                <button
                  onClick={() => setActiveFilter('active')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'active'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Active (24)
                </button>
                <button
                  onClick={() => setActiveFilter('completed')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                    activeFilter === 'completed'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Completed
                </button>
              </>
            )}
          </div>
        </div>

        {/* Modal Scrollable Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 divide-y divide-stone-100 dark:divide-stone-800">
          {loading ? (
            <div className="py-10 text-center text-stone-500">
              <div className="animate-spin w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full mx-auto mb-3" />
              Loading real-time records...
            </div>
          ) : (
            <div>
              {/* Financial Drilldowns (GMV, Platform Fee, Creator Payouts, AOV) */}
              {['gmv', 'platform_fee', 'creator_payouts', 'aov'].includes(type) && (
                <div className="space-y-4">
                  {/* Financial KPI Summary Header inside Drilldown */}
                  {overviewData?.financialOverview && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-stone-50 dark:bg-stone-800/60 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 mb-5">
                      <div>
                        <div className="text-[10px] text-stone-500 font-medium uppercase">Gross Merchandise Value</div>
                        <div className="text-base sm:text-lg font-bold font-mono text-stone-900 dark:text-stone-100 mt-0.5">
                          ₹{overviewData.financialOverview.gmvRupees.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium uppercase">5% NVIEL Fee</div>
                        <div className="text-base sm:text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                          ₹{overviewData.financialOverview.nvielPlatformFeeRupees.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-blue-600 dark:text-blue-400 font-medium uppercase">95% Creator Split</div>
                        <div className="text-base sm:text-lg font-bold font-mono text-stone-900 dark:text-stone-100 mt-0.5">
                          ₹{overviewData.financialOverview.creatorPayoutsRupees.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-purple-600 dark:text-purple-400 font-medium uppercase">Avg Order Value</div>
                        <div className="text-base sm:text-lg font-bold font-mono text-stone-900 dark:text-stone-100 mt-0.5">
                          ₹{overviewData.financialOverview.averageOrderValueRupees.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Transactions / Orders List */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Itemized Orders & Settlement Transactions ({ordersList.length} total)
                    </h3>

                    {ordersList
                      .filter((o) => {
                        const matchSearch =
                          !searchTerm ||
                          o.orderTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          o.orderId.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          o.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          o.creatorName.toLowerCase().includes(searchTerm.toLowerCase());
                        const matchFilter = activeFilter === 'all' || o.orderStatus === activeFilter;
                        return matchSearch && matchFilter;
                      })
                      .map((ord) => {
                        const gross = ord.grossAmountRupees || 4500;
                        const fee = ord.platformFeeRupees || Math.round(gross * 0.05);
                        const payout = ord.creatorPayoutRupees || Math.round(gross * 0.95);

                        return (
                          <div
                            key={ord.id}
                            className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-amber-400 dark:hover:border-amber-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center space-x-2">
                                <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                                  {ord.orderId}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                    ord.orderStatus === 'COMPLETED'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                  }`}
                                >
                                  {ord.orderStatus.replace(/_/g, ' ')}
                                </span>
                                <span className="text-[11px] text-stone-400">• {ord.category}</span>
                              </div>
                              <div className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                                {ord.orderTitle}
                              </div>
                              <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span>
                                  Customer: <strong className="text-stone-700 dark:text-stone-300">{ord.customerName}</strong> ({ord.customerCity})
                                </span>
                                <span>
                                  Artisan: <strong className="text-stone-700 dark:text-stone-300">{ord.creatorName}</strong>
                                </span>
                              </div>
                            </div>

                            {/* Financial breakdown pills */}
                            <div className="flex items-center space-x-3 shrink-0 bg-stone-50 dark:bg-stone-750 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700">
                              <div className="text-right">
                                <div className="text-[10px] text-stone-500">Gross Total</div>
                                <div className="font-mono font-bold text-stone-900 dark:text-stone-100 text-sm">
                                  ₹{gross.toLocaleString('en-IN')}
                                </div>
                              </div>
                              <div className="h-6 w-px bg-stone-200 dark:bg-stone-600" />
                              <div className="text-right">
                                <div className="text-[10px] text-amber-600 font-medium">5% Fee</div>
                                <div className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm">
                                  ₹{fee.toLocaleString('en-IN')}
                                </div>
                              </div>
                              <div className="h-6 w-px bg-stone-200 dark:bg-stone-600" />
                              <div className="text-right">
                                <div className="text-[10px] text-blue-600 font-medium">95% Payout</div>
                                <div className="font-mono font-bold text-stone-800 dark:text-stone-200 text-sm">
                                  ₹{payout.toLocaleString('en-IN')}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Users & Customers Drilldown */}
              {['total_users', 'customers'].includes(type) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
                    <span>REGISTERED ACCOUNTS DIRECTORY ({usersList.length} Total)</span>
                    <span>Showing verified & active accounts</span>
                  </div>

                  {usersList
                    .filter((u) => {
                      const matchSearch =
                        !searchTerm ||
                        u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        u.city.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchRole =
                        type === 'customers'
                          ? u.role === 'customer'
                          : activeFilter === 'all'
                          ? true
                          : activeFilter === 'customer'
                          ? u.role === 'customer'
                          : activeFilter === 'artist'
                          ? u.creatorType === 'individual_artist'
                          : activeFilter === 'business'
                          ? u.creatorType === 'small_business'
                          : true;
                      return matchSearch && matchRole;
                    })
                    .map((user) => (
                      <div
                        key={user.id}
                        className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-amber-400 dark:hover:border-amber-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-bold flex items-center justify-center text-sm shrink-0">
                            {user.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-stone-900 dark:text-stone-100 text-sm">{user.name}</span>
                              {user.isVerified && <BadgeCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  user.role === 'customer'
                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                    : user.creatorType === 'small_business'
                                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                    : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                                }`}
                              >
                                {user.role === 'customer' ? 'Customer' : user.creatorType === 'small_business' ? 'MSME Studio' : 'Artisan'}
                              </span>
                            </div>
                            <div className="text-xs text-stone-500 flex items-center space-x-2 mt-0.5">
                              <span>{user.email}</span>
                              <span>•</span>
                              <span className="flex items-center space-x-1">
                                <MapPin className="w-3 h-3 text-stone-400" />
                                <span>{user.city}, {user.state}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-4 self-end sm:self-center text-xs">
                          <div className="text-right">
                            <div className="text-stone-500 text-[10px]">Activity</div>
                            <div className="font-semibold text-stone-800 dark:text-stone-200">
                              {user.ordersCount} orders • {user.requestsCount} requests
                            </div>
                          </div>
                          {isFounder && user.totalSpendRupees !== undefined && (
                            <div className="text-right bg-stone-50 dark:bg-stone-750 px-2.5 py-1 rounded-lg border border-stone-200 dark:border-stone-700">
                              <div className="text-stone-500 text-[10px]">Total Volume</div>
                              <div className="font-mono font-bold text-amber-700 dark:text-amber-400">
                                ₹{user.totalSpendRupees.toLocaleString('en-IN')}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Individual Artists Drilldown */}
              {type === 'artists' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
                    <span>VERIFIED INDIVIDUAL ARTISTS ({creatorsList.filter(c => c.creatorType === 'individual_artist').length} Total)</span>
                    <span>Studio badge holders</span>
                  </div>

                  {creatorsList
                    .filter((c) => c.creatorType === 'individual_artist')
                    .filter((c) => {
                      return (
                        !searchTerm ||
                        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        c.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        c.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        c.categories.some(cat => cat.toLowerCase().includes(searchTerm.toLowerCase()))
                      );
                    })
                    .map((creator) => (
                      <div
                        key={creator.id}
                        className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-teal-400 dark:hover:border-teal-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 font-bold flex items-center justify-center text-sm shrink-0">
                            {creator.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-stone-900 dark:text-stone-100 text-sm">{creator.name}</span>
                              <span className="text-xs text-stone-500 font-medium">({creator.businessName})</span>
                              {creator.isVerified && <BadgeCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                            </div>
                            <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                              <span className="flex items-center space-x-1">
                                <MapPin className="w-3 h-3 text-stone-400" />
                                <span>{creator.city}</span>
                              </span>
                              <span>•</span>
                              <span className="text-teal-700 dark:text-teal-300 font-medium">
                                {creator.categories.slice(0, 2).join(', ')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 text-xs self-end sm:self-center">
                          <div className="text-right">
                            <div className="text-stone-500 text-[10px]">Rating & SLA</div>
                            <div className="font-semibold text-stone-800 dark:text-stone-200">
                              ★ {creator.rating} ({creator.reviewsCount}) • {creator.responseRatePercent}% response
                            </div>
                          </div>
                          <div className="bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 font-mono font-bold text-xs">
                            {creator.ordersCompleted} orders done
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Small Businesses & MSME Workshops Drilldown */}
              {type === 'businesses' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
                    <span>SMALL BUSINESSES & PRODUCTION WORKSHOPS ({businessesList.length} Total)</span>
                    <span>Commercial capacity & equipment</span>
                  </div>

                  {businessesList
                    .filter((biz) => {
                      return (
                        !searchTerm ||
                        biz.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        biz.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        biz.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        biz.categories.some(cat => cat.toLowerCase().includes(searchTerm.toLowerCase()))
                      );
                    })
                    .map((biz) => (
                      <div
                        key={biz.id}
                        className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-indigo-400 dark:hover:border-indigo-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 font-bold flex items-center justify-center text-sm shrink-0">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-stone-900 dark:text-stone-100 text-sm">{biz.businessName}</span>
                              <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 font-mono font-bold px-2 py-0.5 rounded">
                                MSME CLUSTER
                              </span>
                              {biz.isVerified && <BadgeCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                            </div>
                            <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                              <span>Lead: {biz.name}</span>
                              <span>•</span>
                              <span className="flex items-center space-x-1">
                                <MapPin className="w-3 h-3 text-stone-400" />
                                <span>{biz.city}, {biz.state}</span>
                              </span>
                              <span>•</span>
                              <span className="text-indigo-600 dark:text-indigo-300 font-medium">
                                {biz.categories.join(', ')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 text-xs self-end sm:self-center">
                          <div className="text-right">
                            <div className="text-stone-500 text-[10px]">Response & Velocity</div>
                            <div className="font-semibold text-stone-800 dark:text-stone-200">
                              {biz.responseRatePercent}% response • {biz.avgResponseTimeHours}h turnaround
                            </div>
                          </div>
                          <div className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 font-mono font-bold text-xs">
                            {biz.ordersCompleted} bulk orders
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Custom Requests Pipeline Drilldown */}
              {(type === 'requests' || type === 'category') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
                    <span>CUSTOM REQUESTS PIPELINE ({requestsList.length} Total)</span>
                    <span>Demand & live quote bids</span>
                  </div>

                  {requestsList
                    .filter((r) => {
                      const matchSearch =
                        !searchTerm ||
                        r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        r.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        r.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        r.customerCity.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchCategory = !targetFilter || r.category.toLowerCase() === targetFilter.toLowerCase();
                      const matchFilter = activeFilter === 'all' || r.status === activeFilter;
                      return matchSearch && matchCategory && matchFilter;
                    })
                    .map((req) => (
                      <div
                        key={req.id}
                        className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-amber-400 dark:hover:border-amber-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              {req.category}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                req.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : req.status === 'completed'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                  : 'bg-stone-100 text-stone-700 dark:bg-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {req.status.toUpperCase()}
                            </span>
                            <span className="text-xs text-stone-400 font-mono">• {req.bidsCount} artisan bids</span>
                          </div>
                          <div className="font-semibold text-sm text-stone-900 dark:text-stone-100">{req.title}</div>
                          <div className="text-xs text-stone-500 flex items-center space-x-2">
                            <span>Customer: <strong>{req.customerName}</strong></span>
                            <span>•</span>
                            <span className="flex items-center space-x-1">
                              <MapPin className="w-3 h-3 text-stone-400" />
                              <span>{req.customerCity}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 self-end sm:self-center text-xs">
                          {isFounder && req.suggestedBudgetRupees !== undefined && (
                            <div className="text-right bg-amber-50 dark:bg-amber-950/60 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800">
                              <div className="text-[10px] text-amber-700 dark:text-amber-300">Suggested Budget</div>
                              <div className="font-mono font-bold text-amber-800 dark:text-amber-200">
                                ₹{req.suggestedBudgetRupees.toLocaleString('en-IN')}
                              </div>
                            </div>
                          )}
                          <div className="text-right">
                            <div className="text-[10px] text-stone-500">Response Speed</div>
                            <div className="font-semibold text-stone-700 dark:text-stone-300">
                              {req.timeToFirstResponseMinutes || 18}m avg
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Orders & City Hub Activity Drilldown */}
              {(type === 'orders' || type === 'city') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
                    <span>ORDERS & FULFILLMENT LOGS ({ordersList.length} Total)</span>
                    <span>Production milestones & dispatch tracking</span>
                  </div>

                  {ordersList
                    .filter((ord) => {
                      const matchSearch =
                        !searchTerm ||
                        ord.orderTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        ord.orderId.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        ord.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        ord.creatorName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        ord.creatorCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        ord.customerCity.toLowerCase().includes(searchTerm.toLowerCase());
                      const matchCity = !targetFilter || ord.creatorCity.toLowerCase().includes(targetFilter.toLowerCase()) || ord.customerCity.toLowerCase().includes(targetFilter.toLowerCase());
                      const matchFilter = activeFilter === 'all' || ord.orderStatus === activeFilter;
                      return matchSearch && matchCity && matchFilter;
                    })
                    .map((ord) => (
                      <div
                        key={ord.id}
                        className="bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700/80 hover:border-amber-400 dark:hover:border-amber-600 transition shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2">
                            <span className="font-mono text-xs font-bold text-stone-800 dark:text-stone-200 bg-stone-100 dark:bg-stone-700 px-2 py-0.5 rounded">
                              {ord.orderId}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                ord.orderStatus === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {ord.orderStatus.replace(/_/g, ' ')}
                            </span>
                            <span className="text-xs text-stone-500">• {ord.category}</span>
                          </div>
                          <div className="font-semibold text-sm text-stone-900 dark:text-stone-100">{ord.orderTitle}</div>
                          <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>Customer: <strong>{ord.customerName}</strong> ({ord.customerCity})</span>
                            <span>•</span>
                            <span>Artisan: <strong>{ord.creatorName}</strong> ({ord.creatorCity})</span>
                          </div>
                          <div className="text-[11px] text-teal-700 dark:text-teal-300 font-medium mt-1">
                            {ord.deliveryStatus}
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 self-end sm:self-center text-xs">
                          {isFounder && ord.grossAmountRupees !== undefined && (
                            <div className="text-right bg-stone-50 dark:bg-stone-750 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700">
                              <div className="text-[10px] text-stone-500">Order Value</div>
                              <div className="font-mono font-bold text-stone-900 dark:text-stone-100 text-sm">
                                ₹{ord.grossAmountRupees.toLocaleString('en-IN')}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Bottom Action Footer */}
        <div className="p-4 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-850 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-stone-500 flex items-center space-x-1.5">
            <span>Tip: Tap on any record or export data to inspect full audit details.</span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-700 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              Close Inspector
            </button>
            <button
              onClick={() => {
                onClose();
                onNavigateTab(modalConfig.targetTab, targetFilter);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-xs transition cursor-pointer"
            >
              <span>{modalConfig.tabLabel}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
