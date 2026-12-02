import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  Download,
  Shield,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  ShoppingBag,
  Sparkles,
  Crown
} from 'lucide-react';
import { AdminUserListItem, AdminAuthProfile } from '../../types';
import { fetchAdminUsers, exportAdminDataset } from '../../lib/adminService';

interface UserAnalyticsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const UserAnalyticsView: React.FC<UserAnalyticsViewProps> = ({ authProfile }) => {
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedCity, setSelectedCity] = useState('all');

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadUsers();
  }, [authProfile?.email, searchQuery, selectedRole, selectedCity]);

  const loadUsers = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchAdminUsers(authProfile.email, {
        search: searchQuery,
        role: selectedRole,
        city: selectedCity
      });
      setUsers(data);
    } catch (err) {
      console.error('Error fetching users:', err);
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
              User Base & Demographics Analytics
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 rounded-full font-semibold">
              {users.length} Users
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            {isFounder
              ? 'Complete user directory with financial spend/earnings records'
              : 'Operational user metrics with privacy protection & masked contact details'}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => exportAdminDataset(authProfile?.email || '', 'users', 'csv')}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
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
            placeholder="Search by name, email, studio..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div>
          <select
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Roles (Customer & Creator)</option>
            <option value="customer">Customers Only</option>
            <option value="creator">Creators & MSMEs Only</option>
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
            <option value="Jaipur">Jaipur</option>
            <option value="Varanasi">Varanasi</option>
            <option value="Chennai">Chennai</option>
            <option value="Kolkata">Kolkata</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-stone-500">Loading user analytics...</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500">No users found matching filter criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-stone-50/80 dark:bg-stone-850 border-b border-stone-200 dark:border-stone-700 text-stone-400 uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">User Details</th>
                  <th className="py-3 px-4">Role & Specialization</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-center">Requests</th>
                  <th className="py-3 px-4 text-center">Orders</th>
                  {isFounder && <th className="py-3 px-4 text-right">Lifetime Volume</th>}
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-700/60">
                {users.map(user => (
                  <tr key={user.id} className="hover:bg-stone-50/50 dark:hover:bg-stone-750/50 transition">
                    
                    {/* User Details */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-700 flex items-center justify-center font-bold text-stone-700 dark:text-stone-300 shrink-0 text-xs">
                          {user.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold text-stone-900 dark:text-stone-100 flex items-center space-x-1.5">
                            <span>{user.name}</span>
                            {user.isVerified && (
                              <span title="Verified Account">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center space-x-2 mt-0.5">
                            <span className="flex items-center"><Mail className="w-3 h-3 mr-1 opacity-60" />{user.email}</span>
                            <span>•</span>
                            <span className="flex items-center"><Phone className="w-3 h-3 mr-1 opacity-60" />{user.phone}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role & Specialization */}
                    <td className="py-3.5 px-4">
                      {user.role === 'creator' ? (
                        <div>
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            user.creatorType === 'small_business'
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                              : 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                          }`}>
                            {user.creatorType === 'small_business' ? 'Small Business / MSME' : 'Individual Artist'}
                          </span>
                          {user.businessName && (
                            <div className="text-[11px] text-stone-600 dark:text-stone-400 font-medium mt-0.5">
                              {user.businessName}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300">
                          Customer
                        </span>
                      )}
                    </td>

                    {/* Location */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center text-stone-700 dark:text-stone-300">
                        <MapPin className="w-3.5 h-3.5 text-stone-400 mr-1 shrink-0" />
                        <span>{user.city}, {user.state}</span>
                      </div>
                    </td>

                    {/* Requests */}
                    <td className="py-3.5 px-4 text-center font-mono font-medium text-stone-800 dark:text-stone-200">
                      {user.requestsCount}
                    </td>

                    {/* Orders */}
                    <td className="py-3.5 px-4 text-center font-mono font-medium text-stone-800 dark:text-stone-200">
                      {user.ordersCount}
                    </td>

                    {/* Lifetime Volume (Founder Only) */}
                    {isFounder && (
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                        {user.role === 'creator'
                          ? `₹${(user.totalEarningsRupees || 0).toLocaleString('en-IN')}`
                          : `₹${(user.totalSpendRupees || 0).toLocaleString('en-IN')}`}
                      </td>
                    )}

                    {/* Status */}
                    <td className="py-3.5 px-4 text-right">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        user.status === 'active'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-stone-100 dark:bg-stone-700 text-stone-600'
                      }`}>
                        {user.status.toUpperCase()}
                      </span>
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};
