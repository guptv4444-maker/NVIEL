import React, { useState, useEffect } from 'react';
import { appToast } from '../utils/appDialogs';
import {
  X,
  ShieldCheck,
  Building2,
  Lock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  CreditCard,
  RefreshCw,
  Eye,
  FileText,
  Search,
  Filter,
  Check,
  Copy,
  Zap,
  Building,
  UserCheck,
  DollarSign,
  ChevronRight,
  Briefcase,
  AlertCircle,
  Edit3
} from 'lucide-react';
import { NvielLogo } from './NvielLogo';
import { PaymentLedgerEntry, FinancialMetrics, SettlementConfig, SettlementMode } from '../types';
import { copyToClipboard } from '../utils/clipboard';
import { useBackButton } from '../utils/useBackButton';
import { useLanguage } from '../utils/LanguageContext';
import { getActiveSessionToken } from '../lib/sessionManager';

interface AdminFinancialLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdminFinancialLedgerModal: React.FC<AdminFinancialLedgerModalProps> = ({
  isOpen,
  onClose
}) => {
  const { language } = useLanguage();
  useBackButton(isOpen, onClose, 'adminFinancialLedgerModal');

  const [activeSubTab, setActiveSubTab] = useState<'metrics' | 'ledger' | 'settlement_config' | 'webhook_audit'>('metrics');
  const [ledgerEntries, setLedgerEntries] = useState<PaymentLedgerEntry[]>([]);
  const [metrics, setMetrics] = useState<FinancialMetrics | null>(null);
  const [settlementConfig, setSettlementConfig] = useState<SettlementConfig | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedEntryForAudit, setSelectedEntryForAudit] = useState<PaymentLedgerEntry | null>(null);

  // Settlement Switch State
  const [switchingMode, setSwitchingMode] = useState(false);
  const [switchFeedback, setSwitchFeedback] = useState<string | null>(null);

  // Founder Bank Details Edit State
  const [isEditingFounderBank, setIsEditingFounderBank] = useState(false);
  const [bankHolderInput, setBankHolderInput] = useState('');
  const [bankNameInput, setBankNameInput] = useState('');
  const [bankAccountInput, setBankAccountInput] = useState('');
  const [bankIfscInput, setBankIfscInput] = useState('');
  const [bankUpiInput, setBankUpiInput] = useState('');
  const [savingFounderBank, setSavingFounderBank] = useState(false);

  // Real Gateway & Webhook Diagnostics State
  const [gatewayStatus, setGatewayStatus] = useState<{
    razorpay?: { isConfigured: boolean; mode: string; keyIdPrefix: string | null; webhookSecretConfigured: boolean };
    upi?: { active: boolean; payeeName: string; upiId: string | null };
    bankTransfer?: { active: boolean; bankName: string | null; maskedAccountNumber: string | null; ifsc: string | null };
    ifscDirectory?: { active: boolean; provider: string };
    settlementMode?: string;
    recentWebhooks?: { eventId: string; eventType: string; receivedAt: string; status: string }[];
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const getAuthHeaders = (includeContentType = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeContentType) headers['Content-Type'] = 'application/json';
    const token = getActiveSessionToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }
    return headers;
  };

  const fetchFinancialData = async () => {
    setIsLoading(true);
    try {
      const headers = getAuthHeaders();
      const [ledgerRes, gatewayRes] = await Promise.all([
        fetch('/api/payments/ledger', { headers }),
        fetch('/api/payments/gateway-status', { headers }),
      ]);
      const data = await ledgerRes.json();
      if (data.success) {
        setLedgerEntries(data.ledger || []);
        setMetrics(data.metrics || null);
        setSettlementConfig(data.settlementConfig || null);
      }
      if (gatewayRes.ok) {
        const gData = await gatewayRes.json();
        if (gData.success) {
          setGatewayStatus(gData);
        }
      }
    } catch (err) {
      console.error('Failed to fetch ledger:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFinancialData();
    }
  }, [isOpen]);

  const handleCopy = async (text: string, id: string) => {
    const success = await copyToClipboard(text);
    if (success) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleSwitchSettlementMode = async (targetMode: SettlementMode) => {
    setSwitchingMode(true);
    setSwitchFeedback(null);
    try {
      const res = await fetch('/api/payments/settlement-config', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          mode: targetMode,
          adminUser: 'Vikash Gupta (Founder)'
        })
      });
      const data = await res.json();
      if (data.success) {
        setSettlementConfig(data.config);
        setSwitchFeedback(`✅ Successfully switched settlement channel to ${targetMode === 'founder_phase1' ? 'Phase 1: Founder Designated Account' : 'Phase 2: NVIEL Corporate Business Account'}`);
        fetchFinancialData();
      } else {
        setSwitchFeedback(`❌ Error: ${data.error}`);
      }
    } catch (err: any) {
      setSwitchFeedback(`❌ Network error switching settlement mode`);
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleUpdateFounderBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFounderBank(true);
    try {
      const res = await fetch('/api/payments/settlement-config/update-founder-account', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          holderName: bankHolderInput,
          bankName: bankNameInput,
          accountNumber: bankAccountInput,
          ifscCode: bankIfscInput,
          upiId: bankUpiInput,
          accountType: 'Individual / Sole-Proprietorship Settlement Account',
          adminUser: 'Vikash Gupta'
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update founder bank');
      }
      setIsEditingFounderBank(false);
      await fetchFinancialData();
      setSwitchFeedback('✅ Founder Bank & UPI details updated! Creator payment screens now show these updated credentials in real-time.');
      setTimeout(() => setSwitchFeedback(null), 6000);
    } catch (err: any) {
      appToast.error(err.message || 'Failed to update bank details');
    } finally {
      setSavingFounderBank(false);
    }
  };

  const handleExecutePayout = async (orderId: string) => {
    try {
      const res = await fetch('/api/payments/payouts/execute', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          orderId,
          actor: 'Admin Manual Settlement Trigger'
        })
      });
      const data = await res.json();
      if (data.success) {
        fetchFinancialData();
        if (selectedEntryForAudit && selectedEntryForAudit.orderId === orderId) {
          setSelectedEntryForAudit(data.entry);
        }
      } else {
        appToast.error(data.error || 'Payout execution failed.');
      }
    } catch (err) {
      appToast.error('Error triggering payout.');
    }
  };

  if (!isOpen) return null;

  const filteredEntries = ledgerEntries.filter((entry) => {
    const matchesSearch =
      entry.orderTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.creatorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.transactionId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.orderId.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'SETTLED') return entry.payoutStatus === 'SETTLED';
    if (statusFilter === 'ESCROW_HELD') return entry.payoutStatus === 'HELD_IN_ESCROW';
    if (statusFilter === 'DISPUTE') return entry.disputeStatus === 'RAISED';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-teal-950/80 dark:bg-black/85 backdrop-blur-md overflow-y-auto animate-fadeIn">
      <div className="bg-white dark:bg-[#0B132B] text-slate-900 dark:text-slate-100 rounded-3xl max-w-6xl w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-cyan-500/30 max-h-[94dvh] flex flex-col my-auto animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-950 via-[#0E1A38] to-slate-900 text-white px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between shrink-0 border-b border-teal-800/40">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-teal-600/30 border border-teal-500/40 text-teal-300">
              <ShieldCheck className="w-6 h-6 text-teal-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  Admin & Founder Financial Control Center
                </span>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  5% Platform Fee Split Active
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
                NVIEL Production Payment Ledger & Settlement Portal
              </h2>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={fetchFinancialData}
              disabled={isLoading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh financial data"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-100 dark:bg-[#080E1E] px-6 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0 overflow-x-auto">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveSubTab('metrics')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeSubTab === 'metrics'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Financial Overview & Metrics</span>
            </button>

            <button
              onClick={() => setActiveSubTab('ledger')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeSubTab === 'ledger'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Immutable Ledger ({ledgerEntries.length})</span>
            </button>

            <button
              onClick={() => setActiveSubTab('settlement_config')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeSubTab === 'settlement_config'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Founder → Company Transition Config</span>
            </button>

            <button
              onClick={() => setActiveSubTab('webhook_audit')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeSubTab === 'webhook_audit'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Webhook Signature & Idempotency Auditor</span>
            </button>
          </div>

          {/* Current Active Settlement Target Indicator */}
          {settlementConfig && (
            <div className="hidden lg:flex items-center space-x-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Current 5% Settlement Route:</span>
              <span className={`font-black px-2.5 py-0.5 rounded-full border text-[11px] ${
                settlementConfig.mode === 'founder_phase1'
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
              }`}>
                {settlementConfig.mode === 'founder_phase1' ? 'Phase 1: Founder Designated Account' : 'Phase 2: NVIEL Corporate Current Account'}
              </span>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-6">
          {/* TAB 1: FINANCIAL OVERVIEW & METRICS */}
          {activeSubTab === 'metrics' && (
            <div className="space-y-4 sm:space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Total Gross Merchandise Value (GMV)
                  </span>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl sm:text-2xl font-black text-teal-950 dark:text-teal-300">
                      ₹{metrics?.totalGmvRupees.toLocaleString('en-IN') || 0}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Across all confirmed customer orders</p>
                </div>

                <div className="bg-amber-50/70 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-200 dark:border-amber-900/40">
                  <div className="flex justify-between items-start">
                    <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wider block">
                      5% NVIEL Platform Revenue
                    </span>
                    <span className="text-[10px] bg-amber-200 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 font-extrabold px-1.5 py-0.2 rounded">
                      5.0% Fee
                    </span>
                  </div>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl sm:text-2xl font-black text-amber-900 dark:text-amber-400">
                      ₹{metrics?.totalPlatformFeeRupees.toLocaleString('en-IN') || 0}
                    </span>
                  </div>
                  <p className="text-[10px] text-amber-800 dark:text-amber-400 mt-1">
                    Settled to: {settlementConfig?.mode === 'founder_phase1' ? 'Founder Designated Account' : 'Corporate Account'}
                  </p>
                </div>

                <div className="bg-emerald-50/70 dark:bg-emerald-950/20 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/40">
                  <div className="flex justify-between items-start">
                    <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider block">
                      95% Creator Payouts
                    </span>
                    <span className="text-[10px] bg-emerald-200 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-200 font-extrabold px-1.5 py-0.2 rounded">
                      95.0% Share
                    </span>
                  </div>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl sm:text-2xl font-black text-emerald-950 dark:text-emerald-400">
                      ₹{metrics?.totalCreatorPayoutRupees.toLocaleString('en-IN') || 0}
                    </span>
                  </div>
                  <p className="text-[10px] text-emerald-800 dark:text-emerald-400 mt-1">
                    Direct to artisan/studio bank accounts upon delivery
                  </p>
                </div>

                <div className="bg-indigo-50/70 dark:bg-indigo-950/20 p-4 rounded-2xl border border-indigo-200 dark:border-indigo-900/40">
                  <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider block">
                    Escrow Locked / In-Flight
                  </span>
                  <div className="flex items-baseline space-x-1 mt-1">
                    <span className="text-xl sm:text-2xl font-black text-indigo-950 dark:text-indigo-400">
                      ₹{metrics?.pendingEscrowRupees.toLocaleString('en-IN') || 0}
                    </span>
                  </div>
                  <p className="text-[10px] text-indigo-800 dark:text-indigo-400 mt-1">
                    Active orders undergoing production/shipping
                  </p>
                </div>
              </div>

              {/* Business Structure & Real Payout Architecture Flow Diagram */}
              <div className="bg-gradient-to-br from-teal-900 to-[#0A1227] text-white p-5 rounded-3xl border border-teal-700/50 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <ShieldCheck className="w-5 h-5 text-amber-400" />
                    <h3 className="font-extrabold text-sm sm:text-base text-white">
                      NVIEL Real Split-Payment & Settlement Engine
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-800 text-teal-200 border border-teal-600">
                    India Gateway Route Compliant
                  </span>
                </div>

                <p className="text-xs text-teal-100 leading-relaxed">
                  Every transaction is calculated in minor integer units (paise) on the server. Customer payments are verified via gateway signatures, held securely in escrow during crafting, and disbursed strictly when delivery is confirmed.
                </p>

                {/* 3-Step Flow Diagram */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 space-y-1">
                    <span className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wider block">
                      Step 1: Customer Order & Escrow Lock
                    </span>
                    <p className="text-xs font-bold text-white">Customer pays 100% Gross Order Value</p>
                    <p className="text-[11px] text-slate-300">
                      Payment gateway confirms capture via webhook. Order state transitions to <code className="text-amber-300 text-[10px]">PAYMENT_CONFIRMED</code>.
                    </p>
                  </div>

                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 space-y-1">
                    <span className="text-[10px] font-extrabold text-emerald-300 uppercase tracking-wider block">
                      Step 2: Creation, Delivery & Confirmation
                    </span>
                    <p className="text-xs font-bold text-white">Creator completes & ships custom item</p>
                    <p className="text-[11px] text-slate-300">
                      Customer verifies physical delivery and confirms completion. State becomes <code className="text-emerald-300 text-[10px]">COMPLETED</code>.
                    </p>
                  </div>

                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 space-y-1">
                    <span className="text-[10px] font-extrabold text-cyan-300 uppercase tracking-wider block">
                      Step 3: Server-Side 95% / 5% Payout Split
                    </span>
                    <p className="text-xs font-bold text-white">95% to Creator | 5% to NVIEL</p>
                    <p className="text-[11px] text-slate-300">
                      95% is disbursed to creator bank account. 5% platform fee settles to the currently designated NVIEL settlement account.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IMMUTABLE FINANCIAL LEDGER TABLE */}
          {activeSubTab === 'ledger' && (
            <div className="space-y-4">
              {/* Search & Filter Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by Order ID, Transaction ID, Creator, Customer..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 rounded-xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex items-center space-x-2 w-full sm:w-auto">
                  <span className="text-xs text-slate-500 font-bold">Filter Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 rounded-xl border border-slate-300 dark:border-slate-700 font-bold"
                  >
                    <option value="ALL">All Transactions</option>
                    <option value="SETTLED">Settled & Completed</option>
                    <option value="ESCROW_HELD">Held in Escrow</option>
                    <option value="DISPUTE">Disputed</option>
                  </select>
                </div>
              </div>

              {/* Ledger Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-[#0D1730] text-slate-700 dark:text-slate-300 uppercase text-[10px] font-black tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">Txn & Order ID</th>
                      <th className="p-3">Order Details</th>
                      <th className="p-3">Customer & Creator</th>
                      <th className="p-3">Gross Amount</th>
                      <th className="p-3">95% Creator Share</th>
                      <th className="p-3">5% NVIEL Fee</th>
                      <th className="p-3">Order State</th>
                      <th className="p-3">Payout & Settlement</th>
                      <th className="p-3 text-right">Audit & Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#0A1227]">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400 font-bold">
                          No transactions found matching your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((entry) => (
                        <tr key={entry.transactionId} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                          <td className="p-3 font-mono text-[11px]">
                            <div className="font-extrabold text-teal-950 dark:text-teal-300 flex items-center space-x-1">
                              <span>{entry.transactionId.slice(0, 16)}...</span>
                              <button
                                onClick={() => handleCopy(entry.transactionId, entry.transactionId)}
                                className="p-0.5 text-slate-400 hover:text-slate-700"
                                title="Copy Transaction ID"
                              >
                                {copiedId === entry.transactionId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                            <span className="text-[10px] text-slate-400">{entry.orderId}</span>
                          </td>

                          <td className="p-3 max-w-xs">
                            <p className="font-bold text-slate-900 dark:text-slate-100 line-clamp-1">{entry.orderTitle}</p>
                            <span className="text-[10px] text-slate-400">{new Date(entry.createdAt).toLocaleDateString()}</span>
                          </td>

                          <td className="p-3">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">{entry.customerName}</p>
                            <p className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">
                              ↳ {entry.creatorName}
                            </p>
                          </td>

                          <td className="p-3 font-extrabold text-slate-900 dark:text-white">
                            ₹{entry.grossAmountRupees.toLocaleString('en-IN')}
                          </td>

                          <td className="p-3 font-extrabold text-emerald-700 dark:text-emerald-400">
                            ₹{entry.creatorPayoutRupees.toLocaleString('en-IN')}
                          </td>

                          <td className="p-3 font-extrabold text-amber-800 dark:text-amber-400">
                            ₹{entry.platformFeeRupees.toLocaleString('en-IN')}
                          </td>

                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              entry.orderState === 'COMPLETED'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : entry.orderState === 'DISPUTE'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            }`}>
                              {entry.orderState}
                            </span>
                          </td>

                          <td className="p-3">
                            <div className="space-y-0.5">
                              <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-extrabold ${
                                entry.payoutStatus === 'SETTLED'
                                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : entry.payoutStatus === 'BLOCKED_BY_DISPUTE'
                                  ? 'bg-rose-100 text-rose-900'
                                  : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300'
                              }`}>
                                {entry.payoutStatus}
                              </span>
                              <p className="text-[9px] text-slate-400">
                                Route: {entry.settlementTarget === 'founder_phase1' ? 'Founder Account' : 'Company Current'}
                              </p>
                            </div>
                          </td>

                          <td className="p-3 text-right">
                            <button
                              onClick={() => setSelectedEntryForAudit(entry)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[11px] cursor-pointer inline-flex items-center space-x-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Audit</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: FOUNDER → COMPANY SETTLEMENT TRANSITION ABSTRACTION */}
          {activeSubTab === 'settlement_config' && settlementConfig && (
            <div className="space-y-4 sm:space-y-6">
              {/* Transition Architecture Explanation */}
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/60 p-4 rounded-2xl flex items-start space-x-3 text-xs">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-extrabold text-amber-950 dark:text-amber-300 text-sm">
                    Founder Designated Settlement → Future Corporate Account Architecture
                  </h4>
                  <p className="text-amber-900 dark:text-amber-200/90 leading-relaxed">
                    NVIEL is designed with a formal settlement abstraction layer. During Phase 1 (pre-company / pre-funding), legitimate 5% platform fees settle to the founder's designated KYC-verified bank account. When NVIEL incorporates into a registered company and opens its corporate current account, switching to Phase 2 takes 1 click with ZERO changes to customer checkout or creator payout logic.
                  </p>
                </div>
              </div>

              {switchFeedback && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-700 text-xs font-bold text-teal-900 dark:text-teal-200">
                  {switchFeedback}
                </div>
              )}

              {/* 2-Phase Comparison Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* PHASE 1: FOUNDER DESIGNATED ACCOUNT (CURRENT) */}
                <div className={`p-5 rounded-3xl border-2 transition-all relative ${
                  settlementConfig.mode === 'founder_phase1'
                    ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 opacity-70'
                }`}>
                  {settlementConfig.mode === 'founder_phase1' && (
                    <span className="absolute top-4 right-4 text-[10px] font-black bg-amber-500 text-white px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Currently Active
                    </span>
                  )}

                  <div className="flex items-center space-x-2.5 mb-3">
                    <div className="p-2 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold text-amber-800 dark:text-amber-400 uppercase tracking-wider block">
                        Phase 1 (Pre-Company / Pre-Funding)
                      </span>
                      <h4 className="text-base font-black text-slate-900 dark:text-white">Founder Settlement Account</h4>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Beneficiary Name:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{settlementConfig.founderAccount.holderName}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Account Type:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{settlementConfig.founderAccount.accountType}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Masked Account Number:</span>
                      <span className="font-mono font-bold text-teal-800 dark:text-teal-300">{settlementConfig.founderAccount.maskedAccountNumber}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Bank & IFSC:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{settlementConfig.founderAccount.bankName} ({settlementConfig.founderAccount.ifscPrefix})</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>PAN KYC Verification:</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{settlementConfig.founderAccount.panStatus}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>UPI ID / VPA:</span>
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{settlementConfig.founderAccount.upiId || 'Not Configured'}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Gateway Linked Route:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">{settlementConfig.founderAccount.gatewayLinkedAccountId}</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <button
                      onClick={() => {
                        setBankHolderInput(settlementConfig.founderAccount.holderName || '');
                        setBankNameInput(settlementConfig.founderAccount.bankName || '');
                        setBankAccountInput(settlementConfig.founderAccount.accountNumber || '');
                        setBankIfscInput(settlementConfig.founderAccount.ifscCode || settlementConfig.founderAccount.ifscPrefix || '');
                        setBankUpiInput(settlementConfig.founderAccount.upiId || '');
                        setIsEditingFounderBank(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer flex items-center space-x-1.5 shadow-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Bank & UPI Details</span>
                    </button>
                    {settlementConfig.mode !== 'founder_phase1' && (
                      <button
                        onClick={() => handleSwitchSettlementMode('founder_phase1')}
                        disabled={switchingMode}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
                      >
                        Revert to Founder Route
                      </button>
                    )}
                  </div>
                </div>

                {/* PHASE 2: NVIEL CORPORATE BUSINESS CURRENT ACCOUNT (POST-INCORPORATION) */}
                <div className={`p-5 rounded-3xl border-2 transition-all relative ${
                  settlementConfig.mode === 'company_phase2'
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30'
                }`}>
                  {settlementConfig.mode === 'company_phase2' && (
                    <span className="absolute top-4 right-4 text-[10px] font-black bg-emerald-600 text-white px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      Currently Active
                    </span>
                  )}

                  <div className="flex items-center space-x-2.5 mb-3">
                    <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider block">
                        Phase 2 (Post-Incorporation & Scaling)
                      </span>
                      <h4 className="text-base font-black text-slate-900 dark:text-white">NVIEL Corporate Business Account</h4>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs divide-y divide-slate-200 dark:divide-slate-800">
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Legal Corporate Entity:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{settlementConfig.companyAccount.holderName}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Account Type:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{settlementConfig.companyAccount.accountType}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Masked Account Number:</span>
                      <span className="font-mono font-bold text-teal-800 dark:text-teal-300">{settlementConfig.companyAccount.maskedAccountNumber}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Corporate GSTIN & CIN:</span>
                      <span className="font-mono text-slate-900 dark:text-white">{settlementConfig.companyAccount.gstin}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Corporate Merchant ID:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">{settlementConfig.companyAccount.gatewayLinkedAccountId}</span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                      <span>Readiness Status:</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{settlementConfig.companyAccount.kycStatus}</span>
                    </div>
                  </div>

                  {settlementConfig.mode !== 'company_phase2' ? (
                    <button
                      onClick={() => handleSwitchSettlementMode('company_phase2')}
                      disabled={switchingMode}
                      className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-black text-xs transition-all shadow-md cursor-pointer flex items-center justify-center space-x-2"
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Activate NVIEL Corporate Account Settlement</span>
                    </button>
                  ) : (
                    <div className="mt-4 p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-center text-xs font-black">
                      ✅ Live Platform Settlement Routed to NVIEL Corporate Current Account
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LIVE GATEWAY READINESS & REAL WEBHOOK AUDITOR */}
          {activeSubTab === 'webhook_audit' && (
            <div className="space-y-4 sm:space-y-6">
              <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center space-x-2">
                    <Zap className="w-5 h-5 text-amber-500" />
                    <h4 className="font-black text-sm">Live Payment Gateway Readiness & Webhook Auditor</h4>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                    HMAC-SHA256 & Idempotency Protected
                  </span>
                </div>

                {/* Live Endpoint & Signature Spec */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase font-bold">Live Webhook Ingest URL:</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(`${window.location.origin}/api/payments/webhook`, 'webhook_url')}
                        className="text-[10px] font-bold text-teal-700 dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === 'webhook_url' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === 'webhook_url' ? 'Copied!' : 'Copy URL'}</span>
                      </button>
                    </div>
                    <p className="font-mono text-teal-800 dark:text-teal-300 font-bold break-all">
                      {`${window.location.origin}/api/payments/webhook`}
                    </p>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold">Signature Validation:</span>
                    <p className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                      x-razorpay-signature (timingSafeEqual SHA-256)
                    </p>
                  </div>
                </div>

                {/* Live Server Diagnostics Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Razorpay Cards / NetBanking</span>
                    {gatewayStatus?.razorpay?.isConfigured ? (
                      <span className="inline-flex items-center gap-1 font-black text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {gatewayStatus.razorpay.mode === 'live' ? 'Live Production Keys Active' : 'Test Keys Active'} ({gatewayStatus.razorpay.keyIdPrefix})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Unconfigured (Set RAZORPAY_KEY_ID &amp; RAZORPAY_KEY_SECRET)
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Webhook HMAC Secret</span>
                    {gatewayStatus?.razorpay?.webhookSecretConfigured ? (
                      <span className="inline-flex items-center gap-1 font-black text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        RAZORPAY_WEBHOOK_SECRET Configured
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Missing RAZORPAY_WEBHOOK_SECRET (Webhooks return 503)
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Settlement UPI VPA</span>
                    {gatewayStatus?.upi?.active && gatewayStatus.upi.upiId ? (
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-400 break-all">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Active: {gatewayStatus.upi.upiId}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Not Configured (Set in Settlement Tab)
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">IMPS / NEFT Bank Transfer</span>
                    {gatewayStatus?.bankTransfer?.active ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Active: {gatewayStatus.bankTransfer.bankName} ({gatewayStatus.bankTransfer.maskedAccountNumber})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Not Configured
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">RBI IFSC Branch Directory</span>
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Active ({gatewayStatus?.ifscDirectory?.provider || 'razorpay-ifsc-api'})
                    </span>
                  </div>
                </div>
              </div>

              {/* Real Webhook Delivery Log */}
              <div className="space-y-2">
                <h5 className="font-extrabold text-xs text-slate-500 uppercase tracking-wider">
                  Recorded Gateway Webhook Deliveries
                </h5>
                <div className="bg-slate-950 text-emerald-400 p-4 rounded-2xl font-mono text-[11px] space-y-2 max-h-60 overflow-y-auto border border-slate-800">
                  {!gatewayStatus?.recentWebhooks || gatewayStatus.recentWebhooks.length === 0 ? (
                    <p className="text-slate-400 font-normal">
                      No webhook deliveries recorded yet. Signed events from Razorpay pointing to {`${window.location.origin}/api/payments/webhook`} will appear here automatically.
                    </p>
                  ) : (
                    gatewayStatus.recentWebhooks.map((evt) => (
                      <div key={evt.eventId} className="flex items-start space-x-2 border-b border-slate-800 pb-1.5">
                        <span className="text-slate-500">[{new Date(evt.receivedAt).toLocaleTimeString()}]</span>
                        <span className="text-amber-300 font-bold">{evt.eventType}</span>
                        <span className="text-emerald-300 font-bold">{evt.status}</span>
                        <span className="text-slate-300">Event ID: {evt.eventId}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* AUDIT LOG MODAL / DRAWER (WHEN ROW IS CLICKED) */}
        {selectedEntryForAudit && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-cyan-500/30 max-h-[85dvh] flex flex-col space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-teal-600" />
                  <h3 className="font-black text-base">Immutable Transaction Audit Record</h3>
                </div>
                <button
                  onClick={() => setSelectedEntryForAudit(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Transaction Metadata Breakdown */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction ID:</span>
                  <span className="font-mono font-bold">{selectedEntryForAudit.transactionId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Order Title:</span>
                  <span className="font-bold">{selectedEntryForAudit.orderTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Gross Amount:</span>
                  <span className="font-extrabold text-teal-950 dark:text-teal-300">₹{selectedEntryForAudit.grossAmountRupees} ({selectedEntryForAudit.grossAmountPaise} paise)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Creator Share (95%):</span>
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400">₹{selectedEntryForAudit.creatorPayoutRupees} ({selectedEntryForAudit.creatorPayoutPaise} paise)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">NVIEL Platform Fee (5%):</span>
                  <span className="font-extrabold text-amber-800 dark:text-amber-400">₹{selectedEntryForAudit.platformFeeRupees} ({selectedEntryForAudit.platformFeePaise} paise)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Settled Account Route:</span>
                  <span className="font-bold">{selectedEntryForAudit.settlementAccount.holderName} ({selectedEntryForAudit.settlementAccount.maskedAccountNumber})</span>
                </div>
              </div>

              {/* Timeline of Immutable Audit Events */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  Audit History Events ({selectedEntryForAudit.auditHistory.length})
                </h4>
                <div className="space-y-2">
                  {selectedEntryForAudit.auditHistory.map((item, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-black text-teal-900 dark:text-teal-300">{item.action}</span>
                        <span className="text-slate-400">{new Date(item.timestamp).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{item.details}</p>
                      <span className="text-[10px] text-slate-400 block">Actor: {item.actor}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {selectedEntryForAudit.payoutStatus !== 'SETTLED' && selectedEntryForAudit.orderState === 'COMPLETED' && (
                  <button
                    onClick={() => handleExecutePayout(selectedEntryForAudit.orderId)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer"
                  >
                    Execute 95%/5% Split Payout Now
                  </button>
                )}
                <button
                  onClick={() => setSelectedEntryForAudit(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Close Audit View
                </button>
              </div>
            </div>
          </div>
        )}
        {/* EDIT FOUNDER BANK & CREATOR PAYMENT DETAILS MODAL */}
        {isEditingFounderBank && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-amber-500/30 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center space-x-2">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                    <Edit3 className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">Founder Account Control</span>
                    <h3 className="font-black text-base">Edit Creator Payment Bank & UPI</h3>
                  </div>
                </div>
                <button
                  onClick={() => setIsEditingFounderBank(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-bold flex items-center space-x-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Real-Time Creator Payment Destination</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Updates saved here will instantly reflect on the creator onboarding fee payment screen, the dynamic UPI QR code, and bank transfer (NEFT/IMPS) instructions.
                </p>
              </div>

              <form onSubmit={handleUpdateFounderBank} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">
                    Beneficiary / Payee Name
                  </label>
                  <input
                    type="text"
                    value={bankHolderInput}
                    onChange={(e) => setBankHolderInput(e.target.value)}
                    placeholder="e.g. Vikash Gupta"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-xs"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={bankNameInput}
                      onChange={(e) => setBankNameInput(e.target.value)}
                      placeholder="e.g. HDFC Bank"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={bankIfscInput}
                      onChange={(e) => setBankIfscInput(e.target.value.toUpperCase())}
                      placeholder="e.g. INDB0000804"
                      maxLength={11}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono uppercase font-bold text-xs"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={bankAccountInput}
                    onChange={(e) => setBankAccountInput(e.target.value.replace(/\s+/g, ''))}
                    placeholder="e.g. 157903766499"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-bold mb-1">
                    UPI ID / VPA
                  </label>
                  <input
                    type="text"
                    value={bankUpiInput}
                    onChange={(e) => setBankUpiInput(e.target.value.trim().toLowerCase())}
                    placeholder="e.g. merchant@bank"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-xs"
                    required
                  />
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsEditingFounderBank(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingFounderBank}
                    className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs cursor-pointer flex items-center space-x-1.5 shadow-md"
                  >
                    {savingFounderBank ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>Save & Apply to App</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
