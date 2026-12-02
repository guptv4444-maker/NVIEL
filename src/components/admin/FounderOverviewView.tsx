import React, { useState } from 'react';
import {
  TrendingUp,
  Users,
  ShoppingBag,
  Sparkles,
  DollarSign,
  ShieldCheck,
  Building2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Landmark,
  Layers,
  MapPin,
  Palette,
  Eye,
  ChevronRight
} from 'lucide-react';
import { AdminOverviewData, AdminAuthProfile } from '../../types';
import { AdminMetricDrilldownModal, DrilldownType } from './AdminMetricDrilldownModal';
import { useCurrency } from '../../utils/CurrencyContext';

interface FounderOverviewViewProps {
  overviewData: AdminOverviewData | null;
  authProfile?: AdminAuthProfile | null;
  onNavigateTab: (tab: string, filterParam?: string) => void;
}

export const FounderOverviewView: React.FC<FounderOverviewViewProps> = ({
  overviewData,
  authProfile,
  onNavigateTab
}) => {
  const { formatPrice } = useCurrency();
  const [drilldownType, setDrilldownType] = useState<DrilldownType | null>(null);
  const [drilldownFilter, setDrilldownFilter] = useState<string | undefined>(undefined);

  if (!overviewData) {
    return (
      <div className="p-8 text-center text-stone-500">
        <div className="animate-spin w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full mx-auto mb-3" />
        Loading Founder Analytics Dashboard...
      </div>
    );
  }

  const {
    userMetrics,
    requestMetrics,
    orderMetrics,
    marketplaceMetrics,
    financialOverview,
    cityWiseActivity,
    categoryWiseActivity
  } = overviewData;

  const handleOpenDrilldown = (type: DrilldownType, filter?: string) => {
    setDrilldownType(type);
    setDrilldownFilter(filter);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner: Founder Clearance & Phase 1 Settlement Status */}
      <div className="bg-gradient-to-r from-amber-900 to-amber-950 text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-amber-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 mb-1">
              <span className="bg-amber-500/20 text-amber-300 text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border border-amber-400/30">
                FOUNDER EXECUTIVE CONSOLE
              </span>
              <span className="text-amber-200/60 text-xs">•</span>
              <span className="text-amber-200/80 text-xs">Interactive Real-Time Platform Governance</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
              Welcome, {authProfile?.name || 'Vikash Gupta'}
            </h1>
            <p className="text-sm text-amber-200/80 mt-1 max-w-2xl">
              Tap any metric card below to immediately inspect live itemized lists, creator disbursements, customer requests, and financial logs.
            </p>
          </div>

          {financialOverview && (
            <button
              onClick={() => handleOpenDrilldown('platform_fee')}
              className="bg-white/10 hover:bg-white/15 transition backdrop-blur border border-white/10 rounded-xl p-4 flex items-center space-x-4 shrink-0 text-left cursor-pointer group"
            >
              <div className="p-2.5 bg-amber-500/20 rounded-lg text-amber-300 group-hover:scale-105 transition">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] text-amber-200/70 font-medium flex items-center justify-between">
                  <span>Designated Settlement Route</span>
                  <ArrowUpRight className="w-3 h-3 text-amber-300 ml-1 opacity-70 group-hover:opacity-100" />
                </div>
                <div className="text-xs font-semibold text-white line-clamp-2 max-w-[200px]">
                  {financialOverview.designatedSettlementHolder}
                </div>
                <div className="text-[10px] text-amber-300 font-mono mt-0.5">
                  Mode: Phase 1 (Founder KYC) • {financialOverview.settlementAccountMasked}
                </div>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Primary Financial Metric Cards (Founder Only - All Tappable) */}
      {financialOverview && (
        <div>
          <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
            <span className="uppercase tracking-wider">Financial Overview (Tap card to inspect ledger breakdown)</span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">5% NVIEL Platform Commission</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* GMV Card */}
            <button
              onClick={() => handleOpenDrilldown('gmv')}
              className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-emerald-400 dark:hover:border-emerald-500 transition-all cursor-pointer group active:scale-[0.99] relative overflow-hidden"
            >
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Gross Merchandise Value (GMV)</span>
                <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg group-hover:scale-110 transition">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                {formatPrice(financialOverview.gmvRupees)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <div className="flex items-center text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                  <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                  <span>{orderMetrics.completedOrders} settled • {orderMetrics.totalOrders} total orders</span>
                </div>
                <span className="text-[10px] text-stone-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 flex items-center transition">
                  Inspect list <ChevronRight className="w-3 h-3 ml-0.5" />
                </span>
              </div>
            </button>

            {/* Platform Fee Card */}
            <button
              onClick={() => handleOpenDrilldown('platform_fee')}
              className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-amber-400 dark:hover:border-amber-500 transition-all cursor-pointer group active:scale-[0.99] relative overflow-hidden"
            >
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">NVIEL Platform Fee (5%)</span>
                <div className="p-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-lg group-hover:scale-110 transition">
                  <Sparkles className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                {formatPrice(financialOverview.nvielPlatformFeeRupees)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                <div>
                  Net Profit: <span className="font-mono tabular-nums font-semibold text-stone-800 dark:text-stone-200">{formatPrice(financialOverview.netPlatformProfitRupees)}</span>
                </div>
                <span className="text-[10px] text-stone-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 flex items-center transition">
                  Inspect list <ChevronRight className="w-3 h-3 ml-0.5" />
                </span>
              </div>
            </button>

            {/* Creator Payouts Card */}
            <button
              onClick={() => handleOpenDrilldown('creator_payouts')}
              className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 transition-all cursor-pointer group active:scale-[0.99] relative overflow-hidden"
            >
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Creator Payouts (95%)</span>
                <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-lg group-hover:scale-110 transition">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                {formatPrice(financialOverview.creatorPayoutsRupees)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                <div>
                  Escrow Protected: <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">{formatPrice(financialOverview.pendingEscrowRupees)}</span>
                </div>
                <span className="text-[10px] text-stone-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 flex items-center transition">
                  Inspect list <ChevronRight className="w-3 h-3 ml-0.5" />
                </span>
              </div>
            </button>

            {/* Average Order Value Card */}
            <button
              onClick={() => handleOpenDrilldown('aov')}
              className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-purple-400 dark:hover:border-purple-500 transition-all cursor-pointer group active:scale-[0.99] relative overflow-hidden"
            >
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Average Order Value (AOV)</span>
                <div className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 rounded-lg group-hover:scale-110 transition">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                {formatPrice(financialOverview.averageOrderValueRupees)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                <div>
                  Conversion Rate: <span className="font-semibold text-stone-800 dark:text-stone-200">{marketplaceMetrics.requestToOrderConversionRate}%</span>
                </div>
                <span className="text-[10px] text-stone-400 group-hover:text-purple-600 dark:group-hover:text-purple-400 flex items-center transition">
                  Inspect list <ChevronRight className="w-3 h-3 ml-0.5" />
                </span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Core Marketplace & Operational Metrics Grid (ALL 6 CARDS ARE TAPPABLE) */}
      <div>
        <div className="flex items-center justify-between text-xs text-stone-500 font-semibold mb-2">
          <span className="uppercase tracking-wider">Marketplace Directory & Pipeline (Tap any card to view list)</span>
          <span className="text-stone-400">Live Synced</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {/* Card 1: Total Registered Users */}
          <button
            onClick={() => handleOpenDrilldown('total_users')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Total Registered Users</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-amber-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {userMetrics.totalUsers}
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center justify-between">
              <span>+{userMetrics.newUsers} new signups</span>
              <span className="text-[9px] text-stone-400 group-hover:text-amber-600">View list →</span>
            </div>
          </button>

          {/* Card 2: Customer Accounts */}
          <button
            onClick={() => handleOpenDrilldown('customers')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Customer Accounts</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-blue-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {userMetrics.totalCustomers}
            </div>
            <div className="text-[10px] text-stone-500 mt-1 flex items-center justify-between">
              <span>Repeat: {marketplaceMetrics.repeatCustomerRatePercent}%</span>
              <span className="text-[9px] text-stone-400 group-hover:text-blue-600">View list →</span>
            </div>
          </button>

          {/* Card 3: Individual Artists */}
          <button
            onClick={() => handleOpenDrilldown('artists')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-teal-400 dark:hover:border-teal-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Individual Artists</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-teal-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {userMetrics.totalCreators}
            </div>
            <div className="text-[10px] text-teal-600 dark:text-teal-400 mt-1 flex items-center justify-between">
              <span>Verified Studio Badges</span>
              <span className="text-[9px] text-stone-400 group-hover:text-teal-600">View list →</span>
            </div>
          </button>

          {/* Card 4: Small Businesses & MSMEs */}
          <button
            onClick={() => handleOpenDrilldown('businesses')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Small Businesses & MSMEs</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-indigo-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {userMetrics.totalSmallBusinesses}
            </div>
            <div className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-1 flex items-center justify-between">
              <span>Workshop capacity</span>
              <span className="text-[9px] text-stone-400 group-hover:text-indigo-600">View list →</span>
            </div>
          </button>

          {/* Card 5: Total Custom Requests */}
          <button
            onClick={() => handleOpenDrilldown('requests')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Total Custom Requests</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-amber-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {requestMetrics.totalRequests}
            </div>
            <div className="text-[10px] text-stone-500 mt-1 flex items-center justify-between">
              <span>Active: {requestMetrics.activeRequests}</span>
              <span className="text-[9px] text-stone-400 group-hover:text-amber-600">View list →</span>
            </div>
          </button>

          {/* Card 6: Orders Completed */}
          <button
            onClick={() => handleOpenDrilldown('orders')}
            className="w-full text-left bg-white dark:bg-stone-800 p-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:border-emerald-400 dark:hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-medium">
              <span>Orders Completed</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-emerald-600 transition" />
            </div>
            <div className="text-xl font-bold text-stone-900 dark:text-stone-100 font-mono mt-1">
              {orderMetrics.completedOrders} / {orderMetrics.totalOrders}
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center justify-between">
              <span>{orderMetrics.fulfillmentSuccessRate}% success</span>
              <span className="text-[9px] text-stone-400 group-hover:text-emerald-600">View list →</span>
            </div>
          </button>
        </div>
      </div>

      {/* Category & City Distribution Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Performance (Each row is tappable to filter) */}
        <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                Category Demand & Conversion
              </h2>
              <p className="text-xs text-stone-500">Tap any category to view all corresponding custom requests and orders</p>
            </div>
            <button
              onClick={() => onNavigateTab('requests')}
              className="text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 flex items-center cursor-pointer"
            >
              Full Requests Tab <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {categoryWiseActivity.map((cat, idx) => (
              <button
                key={idx}
                onClick={() => handleOpenDrilldown('category', cat.category)}
                className="w-full text-left p-2.5 rounded-xl hover:bg-stone-50 dark:hover:bg-stone-750 transition cursor-pointer group space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-stone-800 dark:text-stone-200 group-hover:text-amber-600 transition flex items-center space-x-1.5">
                    <span>{cat.category}</span>
                    <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition text-amber-600" />
                  </span>
                  <span className="text-stone-500 dark:text-stone-400 font-mono text-[11px]">
                    {cat.requests} reqs • {cat.orders} orders ({cat.sharePercent}%)
                  </span>
                </div>
                <div className="w-full bg-stone-100 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, cat.sharePercent * 2.8)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* City-Wise Marketplace Activity (Each row is tappable to filter) */}
        <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                City-Wise Creator & Order Velocity
              </h2>
              <p className="text-xs text-stone-500">Tap any city hub to inspect all local artisans and active delivery routes</p>
            </div>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 flex items-center cursor-pointer"
            >
              Full Orders Tab <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-700 text-stone-400 uppercase text-[10px] tracking-wider">
                  <th className="pb-2">City Hub</th>
                  <th className="pb-2 text-right">Requests</th>
                  <th className="pb-2 text-right">Orders</th>
                  <th className="pb-2 text-right">Active Creators</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-700/60">
                {cityWiseActivity.map((city, idx) => (
                  <tr
                    key={idx}
                    onClick={() => handleOpenDrilldown('city', city.city)}
                    className="hover:bg-amber-50/50 dark:hover:bg-amber-950/20 cursor-pointer transition group"
                  >
                    <td className="py-2.5 font-medium text-stone-800 dark:text-stone-200 flex items-center space-x-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 group-hover:scale-110 transition" />
                      <span className="group-hover:text-amber-600 transition">{city.city}</span>
                    </td>
                    <td className="py-2.5 text-right font-mono text-stone-600 dark:text-stone-300">{city.requests}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-stone-900 dark:text-stone-100">{city.orders}</td>
                    <td className="py-2.5 text-right font-mono text-teal-600 dark:text-teal-400">{city.activeCreators}</td>
                    <td className="py-2.5 text-right text-stone-400 group-hover:text-amber-600 transition text-[11px]">
                      Inspect →
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigateTab('financials')}
          className="text-left bg-amber-50/60 hover:bg-amber-100/60 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <ArrowUpRight className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Founder Financial Ledger
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Inspect all transactions, 5% fee disbursements & bank reconciliation.
          </p>
        </button>

        <button
          onClick={() => onNavigateTab('employees')}
          className="text-left bg-stone-50 hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-750 p-4 rounded-xl border border-stone-200 dark:border-stone-700 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <Users className="w-5 h-5 text-stone-700 dark:text-stone-300" />
            <ArrowUpRight className="w-4 h-4 text-stone-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Employee & RBAC Console
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Provision staff accounts, configure granular permissions, or revoke access.
          </p>
        </button>

        <button
          onClick={() => onNavigateTab('audit_logs')}
          className="text-left bg-stone-50 hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-750 p-4 rounded-xl border border-stone-200 dark:border-stone-700 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <ShieldCheck className="w-5 h-5 text-stone-700 dark:text-stone-300" />
            <ArrowUpRight className="w-4 h-4 text-stone-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Immutable Audit Trail
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Inspect security events, login activities, and unauthorized access attempts.
          </p>
        </button>
      </div>

      {/* Metric Drilldown Modal Drawer */}
      <AdminMetricDrilldownModal
        isOpen={!!drilldownType}
        onClose={() => {
          setDrilldownType(null);
          setDrilldownFilter(undefined);
        }}
        type={drilldownType}
        targetFilter={drilldownFilter}
        authProfile={authProfile || { userId: 'usr_founder_01', email: 'guptvikash17@gmail.com', name: 'Vikash Gupta', role: 'FOUNDER', permissions: [], isAuthenticated: true }}
        overviewData={overviewData}
        onNavigateTab={onNavigateTab}
      />
    </div>
  );
};
