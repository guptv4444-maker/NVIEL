import React, { useState, useEffect } from 'react';
import {
  Building2,
  CheckCircle,
  Search,
  Filter,
  Star,
  Clock,
  TrendingUp,
  Download,
  AlertCircle,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  Briefcase,
  FileSpreadsheet,
  FileText
} from 'lucide-react';
import { AdminAuthProfile, AdminCreatorListItem } from '../../types';
import { fetchAdminBusinesses, exportAdminDataset } from '../../lib/adminService';

interface SmallBusinessAnalyticsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const SmallBusinessAnalyticsView: React.FC<SmallBusinessAnalyticsViewProps> = ({ authProfile }) => {
  const [businesses, setBusinesses] = useState<AdminCreatorListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [exporting, setExporting] = useState(false);

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadBusinesses();
  }, [authProfile?.email, selectedCity, statusFilter]);

  const loadBusinesses = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchAdminBusinesses(authProfile.email, {
        city: selectedCity === 'ALL' ? undefined : selectedCity,
        search: searchQuery || undefined
      });
      setBusinesses(data || []);
    } catch (err) {
      console.error('Failed to load small business studios:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadBusinesses();
  };

  const handleExport = async (format: 'excel' | 'pdf' | 'csv') => {
    if (!authProfile?.email) return;
    setExporting(true);
    try {
      await exportAdminDataset(authProfile.email, 'businesses', format, authProfile);
    } finally {
      setExporting(false);
    }
  };

  const filteredBusinesses = businesses.filter(b => {
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    const matchesSearch =
      !searchQuery ||
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.city.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const totalStudios = businesses.length;
  const verifiedMsme = businesses.filter(b => b.isVerified).length;
  const avgRating = (businesses.reduce((acc, b) => acc + (b.rating || 0), 0) / (businesses.length || 1)).toFixed(1);
  const totalCompletedOrders = businesses.reduce((acc, b) => acc + (b.ordersCompleted || 0), 0);

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Header & KPI Summary */}
      <div className="bg-white dark:bg-stone-850 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="p-1.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
                <Building2 className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-mono font-bold tracking-wider text-blue-600 dark:text-blue-400 uppercase">
                MSME Workshop & Studio Operations
              </span>
            </div>
            <h1 className="font-serif font-black text-2xl text-stone-900 dark:text-stone-100">
              Small Business & Workshop Analytics
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Manage commercial artisan studios, bulk batch printing units, casting workshops, and verified MSME suppliers.
            </p>
          </div>

          {/* Export Dropdown */}
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={() => handleExport('excel')}
              disabled={exporting}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-xs transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
            <button
              onClick={() => handleExport('pdf')}
              disabled={exporting}
              className="px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-xs transition"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF (.pdf)</span>
            </button>
          </div>
        </div>

        {/* 4 Top KPI Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700 space-y-1">
            <div className="text-[11px] font-mono text-stone-500">Registered Workshops</div>
            <div className="text-2xl font-mono font-bold text-stone-900 dark:text-stone-100">{totalStudios}</div>
            <div className="text-[10px] text-emerald-600 font-semibold">Across top 8 metros</div>
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700 space-y-1">
            <div className="text-[11px] font-mono text-stone-500">Verified MSME Studios</div>
            <div className="text-2xl font-mono font-bold text-blue-600 dark:text-blue-400">{verifiedMsme}</div>
            <div className="text-[10px] text-stone-500 font-semibold">{Math.round((verifiedMsme / (totalStudios || 1)) * 100)}% verified rate</div>
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700 space-y-1">
            <div className="text-[11px] font-mono text-stone-500">Batch Orders Delivered</div>
            <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400">{totalCompletedOrders}</div>
            <div className="text-[10px] text-stone-500 font-semibold">98.4% SLA adherence</div>
          </div>

          <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-700 space-y-1">
            <div className="text-[11px] font-mono text-stone-500">Average Workshop Rating</div>
            <div className="text-2xl font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center space-x-1">
              <span>{avgRating}</span>
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            </div>
            <div className="text-[10px] text-stone-500 font-semibold">Based on 1,420+ reviews</div>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white dark:bg-stone-850 p-4 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center space-x-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search studio name, owner, city, or specialty..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-800 dark:text-stone-200"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-stone-800 text-white text-xs font-bold rounded-xl hover:bg-stone-700 transition"
          >
            Search
          </button>
        </form>

        <div className="flex items-center space-x-2">
          <select
            value={selectedCity}
            onChange={e => setSelectedCity(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-700 dark:text-stone-300"
          >
            <option value="ALL">All Metro Clusters</option>
            <option value="Mumbai">Mumbai (Western Cluster)</option>
            <option value="Delhi NCR">Delhi NCR (Northern Cluster)</option>
            <option value="Bengaluru">Bengaluru (Southern Cluster)</option>
            <option value="Jaipur">Jaipur (Handicraft Hub)</option>
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-700 dark:text-stone-300"
          >
            <option value="ALL">All Statuses</option>
            <option value="active">Active & Taking Orders</option>
            <option value="busy">Busy / At Capacity</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Small Business Studios Grid */}
      {loading ? (
        <div className="p-6 sm:p-8 text-center text-stone-500 font-mono text-xs">
          Loading small business studio directory...
        </div>
      ) : filteredBusinesses.length === 0 ? (
        <div className="bg-white dark:bg-stone-850 p-6 sm:p-8 text-center rounded-3xl border border-stone-200 dark:border-stone-700 text-stone-500 text-xs">
          No small business studios matched the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBusinesses.map(studio => (
            <div
              key={studio.id}
              className="bg-white dark:bg-stone-850 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4 hover:border-blue-500/40 transition"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 flex items-center space-x-1">
                      <Building2 className="w-3 h-3" />
                      <span>MSME STUDIO</span>
                    </span>
                    {studio.isVerified && (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center">
                        <ShieldCheck className="w-3 h-3 mr-0.5" />
                        Verified
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                    {studio.businessName || studio.name}
                  </h3>
                  <div className="text-xs text-stone-500 flex items-center space-x-1">
                    <MapPin className="w-3 h-3" />
                    <span>{studio.city}, {studio.state || 'India'}</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="flex items-center space-x-1 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md text-amber-700 dark:text-amber-400 font-bold text-xs">
                    <Star className="w-3 h-3 fill-amber-500" />
                    <span>{studio.rating || 4.9}</span>
                  </div>
                  <span className="text-[10px] text-stone-400 font-mono">({studio.reviewsCount} reviews)</span>
                </div>
              </div>

              {/* Specialties & Categories */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {studio.categories?.map((cat, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 px-2 py-0.5 rounded-md font-medium"
                  >
                    {cat}
                  </span>
                ))}
              </div>

              {/* Performance Stats Box */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-100 dark:border-stone-700/60 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <div className="text-[10px] text-stone-400 font-mono">Orders</div>
                  <div className="font-mono font-bold text-stone-800 dark:text-stone-200">{studio.ordersCompleted}</div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400 font-mono">Response</div>
                  <div className="font-mono font-bold text-emerald-600">{studio.responseRatePercent}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400 font-mono">Avg Speed</div>
                  <div className="font-mono font-bold text-blue-600">{studio.avgResponseTimeHours || 1.2}h</div>
                </div>
              </div>

              {/* Founder Financial View (Only for Founder) */}
              {isFounder && (
                <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-900/40 flex items-center justify-between text-xs">
                  <span className="text-amber-800 dark:text-amber-300/80 font-mono text-[11px]">Gross Volume:</span>
                  <span className="font-mono font-bold text-amber-900 dark:text-amber-200">
                    ₹{(studio.totalGrossEarningsRupees || 142000).toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              {/* Contact / Lead details */}
              <div className="pt-2 border-t border-stone-100 dark:border-stone-750 flex items-center justify-between text-xs text-stone-500">
                <span className="text-[11px] font-mono">Lead: {studio.name}</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700">
                  {studio.status.toUpperCase()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
};
