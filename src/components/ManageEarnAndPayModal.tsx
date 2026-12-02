import React, { useState } from 'react';
import { UserAccount, OnboardingFeeDetails } from '../types';
import { X, CalendarClock, ShieldCheck, DollarSign, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { RealtimeOnboardingPaymentModal } from './RealtimeOnboardingPaymentModal';

interface ManageEarnAndPayModalProps {
  currentUser: UserAccount;
  onClose: () => void;
  onUpdate: (updatedUser: UserAccount) => void;
}

export const ManageEarnAndPayModal: React.FC<ManageEarnAndPayModalProps> = ({ currentUser, onClose, onUpdate }) => {
  const isBusiness = currentUser?.creatorType === 'small_business' || Boolean(currentUser?.businessName);
  const defaultAmount = isBusiness ? 1500 : 1000;
  const fee = currentUser.onboardingFee || {
    amount: defaultAmount,
    recoveredAmount: 0,
    remainingAmount: defaultAmount,
    status: 'PAY_FROM_EARNINGS',
    payoutDeductionAmount: 100,
    recoveryHistory: []
  };

  const [deductionAmount, setDeductionAmount] = useState<number>(fee.payoutDeductionAmount || 100);
  const [updating, setUpdating] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [showRealtimePayment, setShowRealtimePayment] = useState<boolean>(false);

  const isOverdue = fee.deadlineTimestamp && Date.now() > fee.deadlineTimestamp;
  const daysRemaining = fee.deadlineTimestamp ? Math.max(0, Math.ceil((fee.deadlineTimestamp - Date.now()) / (1000 * 60 * 60 * 24))) : 180;
  const progressPercent = Math.min(100, Math.max(0, (fee.recoveredAmount / fee.amount) * 100));

  const handleUpdateDeduction = async () => {
    setUpdating(true);
    try {
      const updatedFee: OnboardingFeeDetails = {
        ...fee,
        payoutDeductionAmount: deductionAmount
      };

      if (db && currentUser?.id && auth?.currentUser?.uid === currentUser.id) {
        await updateDoc(doc(db, 'users', currentUser.id), {
          onboardingFee: updatedFee
        });
      }

      localStorage.setItem(`nviel_onboarding_${currentUser.id}`, JSON.stringify(updatedFee));
      onUpdate({ ...currentUser, onboardingFee: updatedFee });
      setSuccessMsg('Deduction amount updated successfully!');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error('Failed to update deduction amount:', err);
    } finally {
      setUpdating(false);
    }
  };

  // Real-time payment is handled through RealtimeOnboardingPaymentModal with server ledger validation

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-stone-900 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden border border-stone-200 dark:border-stone-800 flex flex-col max-h-[90dvh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-900 to-teal-950 p-6 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-amber-500/20 rounded-xl flex items-center justify-center border border-amber-500/30">
              <CalendarClock className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="text-xl font-serif font-black">Manage Earn & Pay</h2>
              <p className="text-xs text-teal-100/70 font-medium">Onboarding Fee Plan & Recovery History</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/80 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-4 sm:space-y-6">

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 text-emerald-800 dark:text-emerald-200 text-xs font-bold rounded-xl flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Status & Overview Card */}
          <div className={`p-5 rounded-2xl border-2 space-y-4 ${isOverdue ? 'border-rose-500 bg-rose-50/20' : 'border-amber-300 bg-amber-50/20'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 bg-amber-200/50 px-2.5 py-1 rounded-full">
                  Status: {fee.status}
                </span>
                <h3 className="text-lg font-bold font-serif text-teal-950 dark:text-teal-100 mt-2">
                  {isOverdue ? '⚠️ Earn & Pay Deadline Exceeded' : 'Active Earn & Pay Scheme'}
                </h3>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase text-stone-500">Remaining Balance</span>
                <div className="text-2xl font-black font-mono text-amber-700 dark:text-amber-400">
                  ₹{fee.remainingAmount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div>
              <div className="flex justify-between text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                <span>₹{fee.recoveredAmount.toLocaleString('en-IN')} Paid from Payouts</span>
                <span>Total: ₹{fee.amount.toLocaleString('en-IN')} ({progressPercent.toFixed(0)}%)</span>
              </div>
              <div className="h-3 w-full bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-stone-200/60 dark:border-stone-800 text-xs font-medium text-stone-600 dark:text-stone-400">
              <div>
                <span>Deadline: </span>
                <strong className="text-stone-900 dark:text-stone-100">
                  {fee.deadlineTimestamp ? new Date(fee.deadlineTimestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '6 Months'}
                </strong>
              </div>
              <div className="text-right">
                <span>Time Left: </span>
                <strong className="text-amber-700">{daysRemaining} Days</strong>
              </div>
            </div>
          </div>

          {/* Configure Payout Deduction Amount */}
          {fee.remainingAmount > 0 && (
            <div className="bg-stone-50 dark:bg-stone-800/50 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
              <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                Change Per-Payout Deduction Amount
              </h4>
              <p className="text-xs text-stone-500">
                Choose how much is automatically deducted from each future completed order payout.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {[50, 100, 200, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDeductionAmount(amt)}
                    className={`py-2 px-4 rounded-xl border-2 font-black text-xs transition-all cursor-pointer ${
                      deductionAmount === amt
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-amber-400'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>

              <div className="pt-3 flex items-center justify-between border-t border-stone-200 dark:border-stone-800">
                <span className="text-xs font-medium text-stone-600 dark:text-stone-400">
                  Current setting: <strong>₹{deductionAmount} per payout</strong>
                </span>
                <button
                  type="button"
                  onClick={handleUpdateDeduction}
                  disabled={updating}
                  className="px-4 py-2 bg-teal-900 hover:bg-teal-950 text-amber-300 font-black text-xs rounded-xl shadow cursor-pointer disabled:opacity-50"
                >
                  {updating ? 'Saving...' : 'Update Deduction'}
                </button>
              </div>
            </div>
          )}

          {/* Instant Payoff Option */}
          {fee.remainingAmount > 0 && (
            <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-200">
                  Want to clear remaining balance instantly?
                </h4>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                  Pay the remaining ₹{fee.remainingAmount} right now and instantly switch your studio to 100% PAID status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRealtimePayment(true)}
                className="w-full sm:w-auto px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs rounded-xl shadow cursor-pointer whitespace-normal break-words flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Pay ₹{fee.remainingAmount} Real-Time Now</span>
              </button>
            </div>
          )}

          {/* Payment / Recovery History */}
          <div className="space-y-3">
            <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
              Payout Deduction History ({fee.recoveryHistory?.length || 0})
            </h4>

            {(!fee.recoveryHistory || fee.recoveryHistory.length === 0) ? (
              <div className="text-center py-8 bg-stone-50 dark:bg-stone-800/40 rounded-2xl border border-dashed border-stone-200 dark:border-stone-800">
                <p className="text-xs font-medium text-stone-500">
                  No payout deductions recorded yet. Deductions will appear here automatically when your completed order payouts are processed.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {fee.recoveryHistory.map((rec, idx) => (
                  <div key={idx} className="bg-stone-50 dark:bg-stone-800/60 p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-stone-900 dark:text-stone-100">
                        Order #{rec.orderId}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        {new Date(rec.dateTimestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-black font-mono text-amber-700 dark:text-amber-400 text-sm">
                        -₹{rec.amount}
                      </div>
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                        Deducted from Payout
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-stone-50 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>

      {showRealtimePayment && (
        <RealtimeOnboardingPaymentModal
          isOpen={showRealtimePayment}
          onClose={() => setShowRealtimePayment(false)}
          currentUser={currentUser}
          onPaymentSuccess={(updatedFee) => {
            const updatedUser = { ...currentUser, onboardingFee: updatedFee };
            onUpdate(updatedUser);
            setShowRealtimePayment(false);
            setSuccessMsg('Real-time payment verified and confirmed into platform ledger!');
            setTimeout(() => {
              onClose();
            }, 2000);
          }}
        />
      )}
    </div>
  );
};
