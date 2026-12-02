import React, { useState } from 'react';
import { UserAccount, OnboardingFeeDetails, OnboardingFeeRecovery } from '../types';
import { 
  ShieldCheck, 
  DollarSign, 
  CalendarClock, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Filter, 
  Search, 
  ExternalLink, 
  FileText, 
  ArrowUpRight, 
  Lock,
  ChevronRight,
  Info,
  X
} from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { formatDisplayDate, formatDisplayDateTime } from '../utils/dateFormat';
import { getFirestore, doc, updateDoc } from 'firebase/firestore';
import { RealtimeOnboardingPaymentModal } from './RealtimeOnboardingPaymentModal';
import { OnboardingPaymentHistory } from './OnboardingPaymentHistory';

interface CreatorPaymentsDashboardProps {
  currentUser: UserAccount;
  onUpdateUser: (updatedUser: UserAccount) => void;
}

export const CreatorPaymentsDashboard: React.FC<CreatorPaymentsDashboardProps> = ({ currentUser, onUpdateUser }) => {
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTransaction, setSelectedTransaction] = useState<any | null>(null);
  const [showRealtimePaymentModal, setShowRealtimePaymentModal] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');

  const isBusiness = currentUser?.creatorType === 'small_business' || Boolean(currentUser?.businessName);
  const defaultTotalFee = isBusiness ? 1500 : 1000;

  const fee: OnboardingFeeDetails = currentUser.onboardingFee || {
    amount: defaultTotalFee,
    recoveredAmount: 0,
    remainingAmount: defaultTotalFee,
    status: 'PAY_FROM_EARNINGS',
    paymentPlan: 'EARN_AND_PAY',
    recoveryHistory: []
  };

  const currentTotalFee = fee.amount || defaultTotalFee;
  const isFullyPaid = (fee.recoveredAmount >= currentTotalFee || (fee.remainingAmount !== undefined && fee.remainingAmount <= 0 && fee.recoveredAmount > 0)) && (fee.status === 'PAID' || fee.status === 'COMPLETED') && !!(fee.transactionId || fee.utr);
  const progressPercent = Math.min(100, Math.max(0, (fee.recoveredAmount / currentTotalFee) * 100));

  // Construct unified transactions list from recoveryHistory and initial payment
  const transactions: any[] = [];
  
  if (fee.recoveredAmount > 0 && (fee.transactionId || fee.utr)) {
    transactions.push({
      id: fee.transactionId || `TXN_${fee.utr}`,
      date: fee.paymentDateTimestamp || fee.planStartDate || Date.now(),
      type: 'Onboarding Fee Initial Settlement',
      amount: fee.recoveredAmount,
      method: fee.utr ? 'UPI (Verified)' : 'Online Payment',
      status: 'SUCCESS',
      orderId: fee.utr || 'N/A',
      remainingAfter: fee.remainingAmount,
      paidBefore: 0,
      paidAfter: fee.recoveredAmount
    });
  }

  if (fee.recoveryHistory && fee.recoveryHistory.length > 0) {
    let runningPaid = fee.amount - fee.remainingAmount - fee.recoveryHistory.reduce((sum, h) => sum + h.amount, 0);
    if (runningPaid < 0) runningPaid = 0;

    fee.recoveryHistory.forEach((rec, idx) => {
      const paidBefore = runningPaid;
      runningPaid += rec.amount;
      const remAfter = Math.max(0, fee.amount - runningPaid);

      transactions.push({
        id: `TXN_DED_${rec.orderId}_${idx}`,
        date: rec.dateTimestamp || Date.now() - (idx * 86400000),
        type: 'Earn & Pay Deduction',
        amount: rec.amount,
        method: 'Payout Auto-Deduction',
        status: 'SUCCESS',
        orderId: rec.orderId,
        remainingAfter: remAfter,
        paidBefore,
        paidAfter: runningPaid
      });
    });
  }

  // Fallback transaction if none exist yet
  if (transactions.length === 0 && fee.status === 'PAY_FROM_EARNINGS') {
    transactions.push({
      id: 'TXN_PLAN_INIT',
      date: fee.planStartDate || Date.now(),
      type: 'Earn & Pay Plan Initialized',
      amount: 0,
      method: 'N/A',
      status: 'SUCCESS',
      orderId: 'N/A',
      remainingAfter: fee.remainingAmount,
      paidBefore: 0,
      paidAfter: fee.recoveredAmount
    });
  }

  // Filter transactions
  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch = tx.id.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          tx.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          String(tx.orderId).toLowerCase().includes(searchQuery.toLowerCase());
    
    if (!matchesSearch) return false;

    if (filterType === 'onboarding' && !tx.type.includes('Onboarding')) return false;
    if (filterType === 'deduction' && !tx.type.includes('Deduction')) return false;
    if (filterType === 'upi' && !tx.method.toLowerCase().includes('upi')) return false;

    if (filterStatus === 'success' && tx.status !== 'SUCCESS') return false;
    if (filterStatus === 'pending' && tx.status !== 'PENDING') return false;
    if (filterStatus === 'failed' && tx.status !== 'FAILED') return false;

    return true;
  });

  // Insecure payment handler removed: All payments must go through RealtimeOnboardingPaymentModal with server validation

  return (
    <div className="space-y-4 sm:space-y-6 max-w-6xl mx-auto pb-12 animate-in fade-in">
      
      {/* Banner / Header */}
      <div className="bg-gradient-to-r from-teal-950 via-teal-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-xl border border-teal-800/40">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none transform translate-x-1/4 -translate-y-1/4">
          <ShieldCheck className="w-64 h-64 text-amber-400" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center space-x-2 mb-2">
              <span className="px-3 py-1 bg-amber-500/20 text-amber-300 rounded-full text-xs font-black tracking-widest uppercase border border-amber-500/30">
                {currentUser.creatorType === 'small_business' ? '🏬 Small Business Studio' : '🎨 Individual Creator Portal'}
              </span>
              <span className="px-3 py-1 bg-teal-800/60 text-teal-200 rounded-full text-xs font-bold">
                Secure NVIEL Ledger
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black font-serif text-white">
              Payments & Onboarding Dashboard
            </h1>
            <p className="text-teal-100/80 text-sm mt-1 max-w-xl">
              Track your NVIEL onboarding fee, payment plan progress, payout deductions, and verified transaction history in real-time.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-white/20 flex flex-col items-start min-w-[220px]">
            <span className="text-xs font-bold text-teal-200 uppercase tracking-wider">
              Onboarding Status
            </span>
            <div className="flex items-center space-x-2 mt-1">
              <span className={`w-3 h-3 rounded-full ${isFullyPaid ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <span className="text-lg font-black font-mono">
                {isFullyPaid ? 'PAID (100%)' : fee.status}
              </span>
            </div>
            <span className="text-[11px] text-teal-100/70 mt-1">
              {isFullyPaid ? 'Lifetime verified access' : `Plan: ${fee.paymentPlan === 'EARN_AND_PAY' ? 'Earn & Pay' : 'Pay Now'}`}
            </span>
          </div>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 text-emerald-900 dark:text-emerald-200 rounded-2xl flex items-center space-x-3 shadow-md animate-in slide-in-from-top-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div className="text-sm font-bold">{successMessage}</div>
        </div>
      )}

      {/* Main Stats & Onboarding Card */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 sm:p-8 border border-stone-200 dark:border-stone-800 shadow-lg space-y-4 sm:space-y-6">
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-stone-100 dark:border-stone-800">
          <div>
            <div className="text-xs font-black text-stone-400 uppercase tracking-wider mb-1">
              NVIEL Onboarding Fee
            </div>
            <div className="text-xl sm:text-2xl font-black font-mono text-stone-900 dark:text-stone-100 tabular-nums">
              {formatPrice(currentTotalFee)} <span className="text-xs font-normal text-stone-500">Total Fee</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="bg-stone-50 dark:bg-stone-800/60 p-4 rounded-2xl border border-stone-200/60 dark:border-stone-700">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Amount Paid</span>
              <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatPrice(fee.recoveredAmount)}
              </div>
            </div>
            <div className="bg-stone-50 dark:bg-stone-800/60 p-4 rounded-2xl border border-stone-200/60 dark:border-stone-700">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Amount Remaining</span>
              <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {formatPrice(fee.remainingAmount)}
              </div>
            </div>
            <div className="bg-stone-50 dark:bg-stone-800/60 p-4 rounded-2xl border border-stone-200/60 dark:border-stone-700 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Payment Plan</span>
              <div className="text-sm font-black text-teal-900 dark:text-teal-200 mt-1 uppercase">
                {fee.paymentPlan === 'EARN_AND_PAY' ? (
                  <span>
                    6 Months <br/>
                    <span className="text-xs text-stone-500">NVIEL Earnings ({fee.repaymentPlanStatus})</span>
                  </span>
                ) : 'Pay Now'}
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar & Status Details */}
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs font-bold text-stone-700 dark:text-stone-300 tabular-nums">
            <span>Progress: {formatPrice(fee.recoveredAmount)} / {formatPrice(currentTotalFee)} Paid</span>
            <span className="font-mono">{progressPercent.toFixed(0)}% Completed</span>
          </div>
          <div className="h-4 w-full bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden p-0.5 border border-stone-200 dark:border-stone-700">
            <div 
              className={`h-full rounded-full transition-all duration-700 ${isFullyPaid ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-500 to-emerald-500'}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Conditional Fully Paid vs Partially Paid UI */}
        {isFullyPaid ? (
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border-2 border-emerald-500/80 p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900 text-emerald-600 dark:text-emerald-300 rounded-2xl flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold font-serif text-emerald-950 dark:text-emerald-200">
                  ✓ ONBOARDING FEE FULLY PAID
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5 font-medium">
                  You have successfully completed your NVIEL onboarding fee. ✓ No further onboarding-fee deductions required.
                </p>
              </div>
            </div>
            <span className="px-4 py-2 bg-emerald-600 text-white font-black text-xs rounded-xl shadow">
              Status: PAID
            </span>
          </div>
        ) : (
          <div className="bg-amber-50/70 dark:bg-amber-950/30 border-2 border-amber-400 p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-0.5 bg-amber-200 text-amber-900 rounded text-[10px] font-black uppercase">
                  PARTIALLY PAID ({progressPercent.toFixed(0)}%)
                </span>
                <span className="text-xs font-bold text-stone-600 dark:text-stone-300 tabular-nums">
                  Remaining: {formatPrice(fee.remainingAmount)}
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {fee.paymentPlan === 'EARN_AND_PAY' 
                  ? `Your selected deduction of ${formatPrice(fee.payoutDeductionAmount || 100)} is automatically deducted from eligible future order payouts.`
                  : 'Pay the remaining balance now to unlock lifetime verified seller status.'}
              </p>
              {fee.deadlineTimestamp && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-bold pt-1">
                  ⏱️ Earn & Pay Deadline: {formatDisplayDate(new Date(fee.deadlineTimestamp).toISOString())}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowRealtimePaymentModal(true)}
              className="w-full md:w-auto px-6 py-3.5 bg-teal-900 hover:bg-teal-950 text-white font-black text-xs rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 cursor-pointer whitespace-normal break-words"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span className="tabular-nums">PAY {formatPrice(fee.remainingAmount)} REAL-TIME NOW</span>
            </button>
          </div>
        )}

        {/* Real-time Payment History & Proofs Ledger */}
        <OnboardingPaymentHistory 
          feeDetails={fee}
          creatorType={currentUser?.creatorType || (isBusiness ? 'small_business' : 'individual_artist')}
          userName={currentUser?.name}
          userEmail={currentUser?.email}
        />
      </div>

      {/* Payment History Section */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl p-6 sm:p-8 border border-stone-200 dark:border-stone-800 shadow-lg space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-serif font-black text-stone-900 dark:text-stone-100">
              Payment History
            </h2>
            <p className="text-xs text-stone-500 font-medium">
              All verified onboarding payments and payout deduction records ({filteredTransactions.length})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 transform -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search transaction..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-medium text-stone-900 dark:text-white w-full sm:w-48"
              />
            </div>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="py-2 px-3 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 cursor-pointer"
            >
              <option value="all">All Types</option>
              <option value="onboarding">Onboarding Fee</option>
              <option value="deduction">Earn & Pay Deduction</option>
              <option value="upi">UPI / Online</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="py-2 px-3 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="success">Successful</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="text-center py-8 bg-stone-50 dark:bg-stone-800/40 rounded-2xl border border-dashed border-stone-200 dark:border-stone-800">
            <FileText className="w-12 h-12 text-stone-400 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-stone-700 dark:text-stone-300">No transactions found</h3>
            <p className="text-xs text-stone-500 mt-1">Try adjusting your filters or search terms.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-[11px] font-black uppercase tracking-wider text-stone-400">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Payment Type</th>
                    <th className="py-3 px-4">Txn / Ref ID</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Remaining Balance</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {filteredTransactions.map((tx, idx) => (
                    <tr 
                      key={idx} 
                      onClick={() => setSelectedTransaction(tx)}
                      className="hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-medium text-stone-700 dark:text-stone-300 whitespace-normal break-words">
                        {formatDisplayDate(new Date(tx.date).toISOString())}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-stone-900 dark:text-stone-100">
                        {tx.type}
                        {tx.orderId !== 'N/A' && <span className="block text-[10px] text-stone-500 font-normal">Order #{tx.orderId}</span>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-stone-500 text-[11px]">
                        {tx.id}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-stone-600 dark:text-stone-400">
                        {tx.method}
                      </td>
                      <td className="py-3.5 px-4 font-black font-mono text-stone-900 dark:text-stone-100 tabular-nums">
                        {formatPrice(tx.amount)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full text-[10px] font-black uppercase">
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-black font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                        {formatPrice(tx.remainingAfter)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSelectedTransaction(tx); }}
                          className="px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          Details →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:hidden">
              {filteredTransactions.map((tx, idx) => (
                <div 
                  key={idx}
                  onClick={() => setSelectedTransaction(tx)}
                  className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-3 cursor-pointer hover:border-teal-500 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-stone-500">
                      {formatDisplayDate(new Date(tx.date).toISOString())}
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full text-[10px] font-black uppercase">
                      {tx.status}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                      {tx.type}
                    </h4>
                    {tx.orderId !== 'N/A' && <p className="text-xs text-stone-500">Order #{tx.orderId}</p>}
                    <p className="text-[11px] font-mono text-stone-400 mt-0.5">{tx.id}</p>
                  </div>

                  <div className="pt-2 border-t border-stone-200/60 dark:border-stone-700 flex items-center justify-between text-xs tabular-nums">
                    <div>
                      <span className="text-stone-500">Amount: </span>
                      <strong className="font-mono text-stone-900 dark:text-stone-100">{formatPrice(tx.amount)}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500">Remaining: </span>
                      <strong className="font-mono text-amber-600">{formatPrice(tx.remainingAfter)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setSelectedTransaction(null)} aria-label="Close modal backdrop" />
          <div className="relative bg-white dark:bg-stone-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-stone-200 dark:border-stone-800 flex flex-col max-h-[92dvh] z-10 my-auto">
            
            <div className="bg-gradient-to-r from-teal-900 to-teal-950 p-5 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center border border-white/20">
                  <FileText className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif">Transaction Receipt</h3>
                  <p className="text-xs text-teal-100/70 font-mono">{selectedTransaction.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransaction(null)}
                className="p-2 hover:bg-white/10 rounded-full text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1 custom-scrollbar">
              <div className="grid grid-cols-2 gap-4 bg-stone-50 dark:bg-stone-800/50 p-4 rounded-2xl border border-stone-200 dark:border-stone-700">
                <div>
                  <span className="text-stone-500 block">Payment Type</span>
                  <strong className="text-stone-900 dark:text-stone-100 text-sm">{selectedTransaction.type}</strong>
                </div>
                <div className="text-right">
                  <span className="text-stone-500 block">Amount</span>
                  <strong className="text-stone-900 dark:text-stone-100 text-sm font-mono text-emerald-600 tabular-nums">{formatPrice(selectedTransaction.amount)}</strong>
                </div>
              </div>

              <div className="space-y-2.5 divide-y divide-stone-100 dark:divide-stone-800">
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Date & Time</span>
                  <span className="font-bold text-stone-800 dark:text-stone-200 tabular-nums">
                    {formatDisplayDateTime(new Date(selectedTransaction.date).toISOString())}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Payment Method</span>
                  <span className="font-bold text-stone-800 dark:text-stone-200">{selectedTransaction.method}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Order Reference</span>
                  <span className="font-bold text-stone-800 dark:text-stone-200">#{selectedTransaction.orderId}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Transaction Status</span>
                  <span className="font-bold text-emerald-600 uppercase">{selectedTransaction.status}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Onboarding Paid Before</span>
                  <span className="font-bold font-mono text-stone-800 dark:text-stone-200 tabular-nums">{formatPrice(selectedTransaction.paidBefore)}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Onboarding Paid After</span>
                  <span className="font-bold font-mono text-stone-800 dark:text-stone-200 tabular-nums">{formatPrice(selectedTransaction.paidAfter)}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-stone-500">Remaining Balance</span>
                  <span className="font-bold font-mono text-amber-600 tabular-nums">{formatPrice(selectedTransaction.remainingAfter)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-stone-50 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTransaction(null)}
                className="px-6 py-2.5 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close Receipt
              </button>
            </div>

          </div>
        </div>
      )}

      {showRealtimePaymentModal && currentUser && (
        <RealtimeOnboardingPaymentModal
          isOpen={showRealtimePaymentModal}
          onClose={() => setShowRealtimePaymentModal(false)}
          currentUser={currentUser}
          onPaymentSuccess={(updatedFee) => {
            const updatedUser = { ...currentUser, onboardingFee: updatedFee };
            onUpdateUser(updatedUser);
            setShowRealtimePaymentModal(false);
            setSuccessMessage('Real-time payment verified and confirmed into financial ledger!');
            setTimeout(() => setSuccessMessage(''), 4000);
          }}
        />
      )}

    </div>
  );
};
