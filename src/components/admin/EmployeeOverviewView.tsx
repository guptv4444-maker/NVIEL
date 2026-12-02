import React, { useState } from 'react';
import {
  Activity,
  Users,
  ShoppingBag,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  MapPin,
  LifeBuoy,
  Layers,
  Shield,
  Palette,
  ChevronRight
} from 'lucide-react';
import { AdminOverviewData, AdminAuthProfile } from '../../types';
import { AdminMetricDrilldownModal, DrilldownType } from './AdminMetricDrilldownModal';

interface EmployeeOverviewViewProps {
  overviewData: AdminOverviewData | null;
  authProfile?: AdminAuthProfile | null;
  onNavigateTab: (tab: string, filterParam?: string) => void;
}

export const EmployeeOverviewView: React.FC<EmployeeOverviewViewProps> = ({
  overviewData,
  authProfile,
  onNavigateTab
}) => {
  const [drilldownType, setDrilldownType] = useState<DrilldownType | null>(null);
  const [drilldownFilter, setDrilldownFilter] = useState<string | undefined>(undefined);

  if (!overviewData) {
    return (
      <div className="p-8 text-center text-stone-500">
        <div className="animate-spin w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full mx-auto mb-3" />
        Loading Operations Dashboard...
      </div>
    );
  }

  const { userMetrics, requestMetrics, orderMetrics, marketplaceMetrics, cityWiseActivity, categoryWiseActivity } = overviewData;

  const handleOpenDrilldown = (type: DrilldownType, filter?: string) => {
    setDrilldownType(type);
    setDrilldownFilter(filter);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner: Employee Operations Clearance */}
      <div className="bg-gradient-to-r from-teal-900 to-stone-900 text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-teal-800/80 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 mb-1">
              <span className="bg-teal-500/20 text-teal-300 text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full border border-teal-400/30">
                OPERATIONS & FULFILLMENT PORTAL
              </span>
              <span className="text-teal-200/60 text-xs">•</span>
              <span className="text-teal-200/80 text-xs">Role-Based Operational Access</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
              Marketplace Operations & Support Center
            </h1>
            <p className="text-sm text-teal-100/80 mt-1 max-w-2xl">
              Tap any metric card or category to immediately inspect live lists of active requests, orders in production, and artisan response logs.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur border border-white/10 rounded-xl p-3.5 flex items-center space-x-3 shrink-0">
            <Shield className="w-5 h-5 text-teal-300" />
            <div className="text-xs">
              <div className="font-semibold text-white">Data Minimization Active</div>
              <div className="text-[10px] text-teal-200/70">Sensitive PII & Financials Air-Gapped</div>
            </div>
          </div>
        </div>
      </div>

      {/* Operational Highlights Cards (All Tappable) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Requests Card */}
        <button
          onClick={() => handleOpenDrilldown('requests')}
          className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-amber-400 dark:hover:border-amber-500 transition-all cursor-pointer group active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Active Requests Pipeline</span>
            <div className="p-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-lg group-hover:scale-110 transition">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono">
            {requestMetrics.activeRequests}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <div>
              Total lifetime: <span className="font-semibold text-stone-800 dark:text-stone-200">{requestMetrics.totalRequests}</span>
            </div>
            <span className="text-[10px] text-stone-400 group-hover:text-amber-600 flex items-center transition">
              Inspect <ChevronRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
        </button>

        {/* Orders in Production Card */}
        <button
          onClick={() => handleOpenDrilldown('orders')}
          className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-teal-400 dark:hover:border-teal-500 transition-all cursor-pointer group active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Orders in Production & Transit</span>
            <div className="p-1.5 bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 rounded-lg group-hover:scale-110 transition">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-teal-600 dark:text-teal-400 font-mono">
            {orderMetrics.inProductionOrders}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <div>
              On-time rate: <span className="font-semibold text-emerald-600 dark:text-emerald-400">{orderMetrics.onTimeDeliveryRate}%</span>
            </div>
            <span className="text-[10px] text-stone-400 group-hover:text-teal-600 flex items-center transition">
              Inspect <ChevronRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
        </button>

        {/* Creator Response Rate Card */}
        <button
          onClick={() => handleOpenDrilldown('artists')}
          className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 transition-all cursor-pointer group active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Creator Response Rate</span>
            <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-lg group-hover:scale-110 transition">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono">
            {requestMetrics.requestResponseRate}%
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <div>
              Avg turnaround: <span className="font-semibold text-stone-800 dark:text-stone-200">{requestMetrics.avgResponseTimeMinutes} mins</span>
            </div>
            <span className="text-[10px] text-stone-400 group-hover:text-blue-600 flex items-center transition">
              Inspect <ChevronRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
        </button>

        {/* Active Artisans & Workshops Card */}
        <button
          onClick={() => handleOpenDrilldown('artists')}
          className="w-full text-left bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs hover:shadow-md hover:border-purple-400 dark:hover:border-purple-500 transition-all cursor-pointer group active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Active Artisans & Workshops</span>
            <div className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 rounded-lg group-hover:scale-110 transition">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono">
            {marketplaceMetrics.activeCreatorsCount}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <div>
              Verified: <span className="font-semibold text-teal-600 dark:text-teal-400">{marketplaceMetrics.verifiedCreatorsCount}</span>
            </div>
            <span className="text-[10px] text-stone-400 group-hover:text-purple-600 flex items-center transition">
              Inspect <ChevronRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
        </button>
      </div>

      {/* Operational Task Queues & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Request Pipeline */}
        <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                Custom Demand by Category
              </h2>
              <p className="text-xs text-stone-500">Tap any category to view all corresponding active requests</p>
            </div>
            <button
              onClick={() => onNavigateTab('requests')}
              className="text-xs font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 flex items-center cursor-pointer"
            >
              Open Requests <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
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
                  <span className="font-medium text-stone-800 dark:text-stone-200 group-hover:text-teal-600 transition flex items-center space-x-1.5">
                    <span>{cat.category}</span>
                    <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition text-teal-600" />
                  </span>
                  <span className="text-stone-500 dark:text-stone-400 font-mono text-[11px]">
                    {cat.requests} requests ({cat.orders} fulfilled)
                  </span>
                </div>
                <div className="w-full bg-stone-100 dark:bg-stone-700 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-teal-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, cat.sharePercent * 2.8)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* City Operational Hubs */}
        <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                Hub Dispatch & Fulfillment Velocity
              </h2>
              <p className="text-xs text-stone-500">Tap any city hub to inspect active local orders and artisan capacity</p>
            </div>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-xs font-semibold text-teal-600 hover:text-teal-700 dark:text-teal-400 flex items-center cursor-pointer"
            >
              Open Orders <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-700 text-stone-400 uppercase text-[10px] tracking-wider">
                  <th className="pb-2">City Hub</th>
                  <th className="pb-2 text-right">Requests</th>
                  <th className="pb-2 text-right">Orders Fulfilled</th>
                  <th className="pb-2 text-right">Active Artisans</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-700/60">
                {cityWiseActivity.map((city, idx) => (
                  <tr
                    key={idx}
                    onClick={() => handleOpenDrilldown('city', city.city)}
                    className="hover:bg-teal-50/50 dark:hover:bg-teal-950/20 cursor-pointer transition group"
                  >
                    <td className="py-2.5 font-medium text-stone-800 dark:text-stone-200 flex items-center space-x-1.5">
                      <MapPin className="w-3.5 h-3.5 text-teal-500 group-hover:scale-110 transition" />
                      <span className="group-hover:text-teal-600 transition">{city.city}</span>
                    </td>
                    <td className="py-2.5 text-right font-mono text-stone-600 dark:text-stone-300">{city.requests}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-stone-900 dark:text-stone-100">{city.orders}</td>
                    <td className="py-2.5 text-right font-mono text-teal-600 dark:text-teal-400">{city.activeCreators}</td>
                    <td className="py-2.5 text-right text-stone-400 group-hover:text-teal-600 transition text-[11px]">
                      Inspect →
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation for Employees */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigateTab('orders')}
          className="text-left bg-teal-50/60 hover:bg-teal-100/60 dark:bg-teal-950/20 dark:hover:bg-teal-950/40 p-4 rounded-xl border border-teal-200 dark:border-teal-900/50 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <ShoppingBag className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <ArrowUpRight className="w-4 h-4 text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Order Fulfillment Queue
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Track stage progress from workshop creation to courier delivery.
          </p>
        </button>

        <button
          onClick={() => onNavigateTab('support')}
          className="text-left bg-stone-50 hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-750 p-4 rounded-xl border border-stone-200 dark:border-stone-700 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <LifeBuoy className="w-5 h-5 text-stone-700 dark:text-stone-300" />
            <ArrowUpRight className="w-4 h-4 text-stone-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Customer & Creator Support
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Resolve delivery queries, sizing questions, and review dispute logs.
          </p>
        </button>

        <button
          onClick={() => onNavigateTab('creators')}
          className="text-left bg-stone-50 hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-750 p-4 rounded-xl border border-stone-200 dark:border-stone-700 transition group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <Users className="w-5 h-5 text-stone-700 dark:text-stone-300" />
            <ArrowUpRight className="w-4 h-4 text-stone-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
            Artisan & MSME Roster
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
            Inspect verification badges, response velocity, and rating reviews.
          </p>
        </button>
      </div>

      {/* Metric Drilldown Modal Drawer for Employees */}
      {authProfile && (
        <AdminMetricDrilldownModal
          isOpen={!!drilldownType}
          onClose={() => {
            setDrilldownType(null);
            setDrilldownFilter(undefined);
          }}
          type={drilldownType}
          targetFilter={drilldownFilter}
          authProfile={authProfile}
          overviewData={overviewData}
          onNavigateTab={onNavigateTab}
        />
      )}
    </div>
  );
};
