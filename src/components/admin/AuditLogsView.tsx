import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Download,
  Clock,
  Terminal,
  User,
  RefreshCw
} from 'lucide-react';
import { AdminAuditLogEntry, AdminAuthProfile } from '../../types';
import { fetchAuditLogs } from '../../lib/adminService';
import { formatDisplayDateTime } from '../../utils/dateFormat';

interface AuditLogsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({ authProfile }) => {
  const [logs, setLogs] = useState<AdminAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [onlySecurityAlerts, setOnlySecurityAlerts] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadLogs();
  }, [authProfile?.email, selectedCategory, onlySecurityAlerts, searchQuery]);

  const loadLogs = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchAuditLogs(authProfile.email, {
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        isSecurityAlert: onlySecurityAlerts || undefined,
        searchQuery: searchQuery || undefined
      });
      setLogs(data);
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!isFounder) {
    return (
      <div className="p-8 bg-red-50 dark:bg-red-950/30 rounded-2xl border border-red-200 dark:border-red-900 text-center space-y-3">
        <Lock className="w-8 h-8 text-red-600 dark:text-red-400 mx-auto" />
        <h3 className="font-serif font-bold text-red-900 dark:text-red-200 text-base">
          Founder Security Clearance Required
        </h3>
        <p className="text-xs text-red-700 dark:text-red-300 max-w-md mx-auto">
          Security audit trails and compliance inspection are restricted exclusively to the Founder.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100">
              Immutable Security & Access Audit Trail
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-full font-semibold">
              REAL-TIME COMPLIANCE LOGS
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Cryptographically structured logs tracking every admin session, financial data access, and unauthorized attempt
          </p>
        </div>

        <button
          onClick={() => loadLogs()}
          className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-lg transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Trail</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search action, email, endpoint..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          />
        </div>

        <div>
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Audit Categories</option>
            <option value="FINANCIAL_ACCESS">Financial Queries & Settlements</option>
            <option value="SECURITY_VIOLATION">Security Alerts & Denials</option>
            <option value="EMPLOYEE_MANAGEMENT">Staff & RBAC Administration</option>
            <option value="OPERATIONAL_QUERY">Operational Views & Queries</option>
            <option value="AUTHENTICATION">Login & Session Verification</option>
          </select>
        </div>

        <div className="flex items-center">
          <label className="flex items-center space-x-2 text-xs font-semibold text-stone-700 dark:text-stone-300 cursor-pointer select-none bg-white dark:bg-stone-800 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 w-full">
            <input
              type="checkbox"
              checked={onlySecurityAlerts}
              onChange={e => setOnlySecurityAlerts(e.target.checked)}
              className="rounded text-red-600 focus:ring-red-500"
            />
            <span className="flex items-center text-red-600 dark:text-red-400">
              <AlertTriangle className="w-3.5 h-3.5 mr-1" />
              Show Security Violations Only
            </span>
          </label>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-stone-500">Loading audit trail...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500">No audit records match the current filter criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-stone-50/80 dark:bg-stone-850 border-b border-stone-200 dark:border-stone-700 text-stone-400 uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action & Endpoint</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status & Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-700/60 font-mono">
                {logs.map(log => (
                  <tr
                    key={log.id}
                    className={`transition ${
                      log.isSecurityAlert || log.status === 'FORBIDDEN_DENIED'
                        ? 'bg-red-50/50 dark:bg-red-950/20 text-red-900 dark:text-red-200'
                        : 'hover:bg-stone-50/50 dark:hover:bg-stone-750/50 text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {/* Timestamp */}
                    <td className="py-3 px-4 text-stone-500 dark:text-stone-400 text-[11px] whitespace-nowrap tabular-nums">
                      {formatDisplayDateTime(log.timestamp)}
                    </td>

                    {/* Actor */}
                    <td className="py-3 px-4">
                      <div className="font-semibold">{log.userName}</div>
                      <div className="text-[10px] text-stone-400">{log.userEmail} ({log.userRole})</div>
                    </td>

                    {/* Action & Endpoint */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-stone-900 dark:text-stone-100">{log.action}</div>
                      <div className="text-[10px] text-stone-400 font-mono">{log.endpoint}</div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        log.category === 'FINANCIAL_ACCESS'
                          ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200'
                          : log.category === 'SECURITY_VIOLATION'
                          ? 'bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200'
                          : log.category === 'EMPLOYEE_MANAGEMENT'
                          ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200'
                          : 'bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300'
                      }`}>
                        {log.category.replace(/_/g, ' ')}
                      </span>
                    </td>

                    {/* Status & Details */}
                    <td className="py-3 px-4">
                      <div className="flex items-center space-x-1.5">
                        {log.status === 'SUCCESS' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        )}
                        <span className="font-bold text-[11px]">{log.status}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 max-w-sm break-words">
                        {log.details}
                      </div>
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
