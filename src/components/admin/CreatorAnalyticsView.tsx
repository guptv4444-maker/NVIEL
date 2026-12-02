import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  Download,
  CheckCircle2,
  Star,
  Clock,
  MapPin,
  Building2,
  Sparkles,
  DollarSign
} from 'lucide-react';
import { AdminCreatorListItem, AdminAuthProfile } from '../../types';
import { fetchAdminCreators, exportAdminDataset } from '../../lib/adminService';

interface CreatorAnalyticsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const CreatorAnalyticsView: React.FC<CreatorAnalyticsViewProps> = ({ authProfile }) => {
  const [creators, setCreators] = useState<AdminCreatorListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedCity, setSelectedCity] = useState('all');

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadCreators();
  }, [authProfile?.email, searchQuery, selectedType, selectedCity]);

  const loadCreators = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchAdminCreators(authProfile.email, {
        search: searchQuery,
        type: selectedType,
        city: selectedCity
      });
      setCreators(data);
    } catch (err) {
      console.error('Error fetching creators data:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100">
              Artisan & Small Business Analytics Roster
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 rounded-full font-semibold">
              {creators.length} Creators
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Monitor artist response velocity, verification credentials, workshop capacity and fulfillment ratings
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => exportAdminDataset(authProfile?.email || '', 'creators', 'csv')}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Roster CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search creator name, studio, craft..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div>
          <select
            value={selectedType}
            onChange={e => setSelectedType(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Creator Types</option>
            <option value="individual_artist">Individual Independent Artists</option>
            <option value="small_business">Small Businesses & MSME Studios</option>
          </select>
        </div>

        <div>
          <select
            value={selectedCity}
            onChange={e => setSelectedCity(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Cities</option>
            <option value="Mumbai">Mumbai</option>
            <option value="Bengaluru">Bengaluru</option>
            <option value="Jaipur">Jaipur</option>
            <option value="Varanasi">Varanasi</option>
            <option value="Delhi NCR">Delhi NCR</option>
          </select>
        </div>
      </div>

      {/* Creators Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 p-8 text-center text-xs text-stone-500 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700">
            Loading creator analytics...
          </div>
        ) : creators.length === 0 ? (
          <div className="col-span-2 p-8 text-center text-xs text-stone-500 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700">
            No creators found matching the current search criteria.
          </div>
        ) : (
          creators.map(creator => (
            <div
              key={creator.id}
              className="p-5 rounded-2xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold flex items-center justify-center text-sm shrink-0">
                    {creator.name.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center space-x-1.5">
                      <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
                        {creator.name}
                      </h3>
                      {creator.isVerified && (
                        <span title="Verified NVIEL Artisan">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-stone-600 dark:text-stone-300 mt-0.5">
                      {creator.businessName}
                    </div>
                    <div className="text-[11px] text-stone-400 flex items-center space-x-2 mt-0.5">
                      <span className="flex items-center"><MapPin className="w-3 h-3 mr-0.5" />{creator.city}, {creator.state}</span>
                      <span>•</span>
                      <span>{creator.phone}</span>
                    </div>
                  </div>
                </div>

                <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                  creator.creatorType === 'small_business'
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                    : 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                }`}>
                  {creator.creatorType === 'small_business' ? 'MSME Studio' : 'Artist'}
                </span>
              </div>

              {/* Badges / Metrics Row */}
              <div className="grid grid-cols-3 gap-2 bg-stone-50 dark:bg-stone-750/50 p-2.5 rounded-xl text-center">
                <div>
                  <div className="text-[10px] text-stone-400 uppercase font-semibold">Rating</div>
                  <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center justify-center mt-0.5">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500 mr-0.5" />
                    <span>{creator.rating} ({creator.reviewsCount})</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400 uppercase font-semibold">Response Rate</div>
                  <div className="text-xs font-bold text-stone-800 dark:text-stone-200 mt-0.5">
                    {creator.responseRatePercent}% ({creator.avgResponseTimeHours}h)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400 uppercase font-semibold">Orders Completed</div>
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {creator.ordersCompleted} orders
                  </div>
                </div>
              </div>

              {/* Categories */}
              <div className="flex flex-wrap gap-1">
                {creator.categories.map((cat, idx) => (
                  <span key={idx} className="text-[10px] bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 px-2 py-0.5 rounded-md">
                    {cat}
                  </span>
                ))}
              </div>

              {/* Founder Financial Details (Founder Only) */}
              {isFounder && creator.totalGrossEarningsRupees !== undefined && (
                <div className="pt-2 border-t border-stone-100 dark:border-stone-700 flex items-center justify-between text-xs font-mono">
                  <span className="text-stone-500">Gross Earnings:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    ₹{creator.totalGrossEarningsRupees.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
            </div>
          ))
        )}
      </div>

    </div>
  );
};
