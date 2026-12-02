import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Search,
  Filter,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Tag,
  ArrowRight,
  MessageSquare
} from 'lucide-react';
import { AdminRequestListItem, AdminAuthProfile } from '../../types';
import { fetchAdminRequests, exportAdminDataset } from '../../lib/adminService';

interface RequestAnalyticsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const RequestAnalyticsView: React.FC<RequestAnalyticsViewProps> = ({ authProfile }) => {
  const [requests, setRequests] = useState<AdminRequestListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCity, setSelectedCity] = useState('all');

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadRequests();
  }, [authProfile?.email, searchQuery, selectedCategory, selectedStatus, selectedCity]);

  const loadRequests = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchAdminRequests(authProfile.email, {
        search: searchQuery,
        category: selectedCategory,
        status: selectedStatus,
        city: selectedCity
      });
      setRequests(data);
    } catch (err) {
      console.error('Error fetching requests analytics:', err);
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
              Custom Request Demand Pipeline
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 rounded-full font-semibold">
              {requests.length} Requests
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Monitor incoming customer customization requests, turnaround times, and creator bids distribution
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => exportAdminDataset(authProfile?.email || '', 'requests', 'csv')}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Pipeline CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search request title, customer..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div>
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="Leather Bags & Goods">Leather Bags & Goods</option>
            <option value="Personalized Clothing">Personalized Clothing</option>
            <option value="Resin Art">Resin Art</option>
            <option value="Woven & Handloomed Bags">Woven & Handloomed Bags</option>
            <option value="Personalized Phone Cases">Personalized Phone Cases</option>
            <option value="Handmade Crafts">Handmade Crafts</option>
          </select>
        </div>

        <div>
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Pipeline Stages</option>
            <option value="new">New & Awaiting Bids</option>
            <option value="active">Active (Bids Received)</option>
            <option value="completed">Completed & Converted</option>
            <option value="unmatched">Unmatched / Low Demand</option>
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
            <option value="Delhi NCR">Delhi NCR</option>
            <option value="Bengaluru">Bengaluru</option>
            <option value="Chennai">Chennai</option>
            <option value="Kolkata">Kolkata</option>
            <option value="Jaipur">Jaipur</option>
          </select>
        </div>
      </div>

      {/* Requests List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white dark:bg-stone-800 p-8 rounded-2xl border border-stone-200 dark:border-stone-700 text-center text-xs text-stone-500">
            Loading request pipeline...
          </div>
        ) : requests.length === 0 ? (
          <div className="bg-white dark:bg-stone-800 p-8 rounded-2xl border border-stone-200 dark:border-stone-700 text-center text-xs text-stone-500">
            No custom requests match the current filters.
          </div>
        ) : (
          requests.map(req => (
            <div
              key={req.id}
              className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-stone-800 border transition shadow-xs ${
                req.requiresSupportIntervention
                  ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50/20 dark:bg-amber-950/10'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                
                {/* Main Request Meta */}
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300">
                      {req.id.toUpperCase()}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                      {req.category}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      req.status === 'completed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : req.status === 'active'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    }`}>
                      {req.status.toUpperCase()}
                    </span>
                  </div>

                  <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-sm sm:text-base">
                    {req.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                    <span className="flex items-center">
                      <MapPin className="w-3.5 h-3.5 mr-1 text-stone-400" />
                      {req.customerCity}
                    </span>
                    <span>Customer: <strong className="text-stone-800 dark:text-stone-200">{req.customerName}</strong> ({req.customerPhone})</span>
                    <span className="flex items-center">
                      <Clock className="w-3.5 h-3.5 mr-1 text-stone-400" />
                      1st Response: {req.timeToFirstResponseMinutes || 25}m
                    </span>
                    <span className="flex items-center">
                      <MessageSquare className="w-3.5 h-3.5 mr-1 text-stone-400" />
                      {req.bidsCount} Creator Bids
                    </span>
                  </div>

                  {req.assignedCreatorName && (
                    <div className="text-xs bg-teal-50/60 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 px-3 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800/50 inline-block mt-1">
                      Assigned Creator: <strong className="font-semibold">{req.assignedCreatorName}</strong> ({req.assignedCreatorType === 'small_business' ? 'MSME Studio' : 'Independent Artist'})
                    </div>
                  )}

                  {req.requiresSupportIntervention && (
                    <div className="flex items-start space-x-2 text-xs bg-amber-100/60 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 p-2.5 rounded-xl border border-amber-300 dark:border-amber-800 mt-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <strong>Operations Alert:</strong> {req.supportReason || 'Requires regional creator re-routing.'}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Side: Budget (Founder Only) & Timestamp */}
                <div className="text-right shrink-0 lg:ml-4">
                  {isFounder && req.suggestedBudgetRupees && (
                    <div>
                      <div className="text-[10px] text-stone-400 uppercase font-semibold">Suggested Budget</div>
                      <div className="text-base font-bold font-mono text-amber-600 dark:text-amber-400">
                        ₹{req.suggestedBudgetRupees.toLocaleString('en-IN')}
                      </div>
                    </div>
                  )}
                  <div className="text-[11px] text-stone-400 mt-1">
                    Created: {new Date(req.createdAt).toLocaleDateString()}
                  </div>
                </div>

              </div>
            </div>
          ))
        )}
      </div>

    </div>
  );
};
