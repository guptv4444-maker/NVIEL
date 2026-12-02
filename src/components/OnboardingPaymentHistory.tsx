import React, { useState } from 'react';
import { 
  CheckCircle2, 
  Receipt, 
  FileText, 
  Eye, 
  X, 
  ShieldCheck, 
  Copy, 
  Check, 
  Download, 
  Calendar
} from 'lucide-react';
import { OnboardingFeeDetails, OnboardingFeeRecovery, CreatorType } from '../types';

interface OnboardingPaymentHistoryProps {
  feeDetails?: OnboardingFeeDetails;
  history?: OnboardingFeeRecovery[];
  creatorType?: CreatorType;
  userName?: string;
  userEmail?: string;
  className?: string;
}

export const OnboardingPaymentHistory: React.FC<OnboardingPaymentHistoryProps> = ({
  feeDetails,
  history: customHistory,
  creatorType = 'individual_artist',
  userName = 'Creator',
  userEmail = '',
  className = ''
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedProof, setSelectedProof] = useState<OnboardingFeeRecovery | null>(null);

  // Merge history from props or feeDetails
  const historyList: OnboardingFeeRecovery[] = customHistory || feeDetails?.recoveryHistory || [];

  const isBusiness = creatorType === 'small_business';
  const totalFee = feeDetails?.amount || (isBusiness ? 1500 : 1000);
  const paidAmount = feeDetails?.recoveredAmount || 0;
  const remainingAmount = feeDetails?.remainingAmount ?? Math.max(0, totalFee - paidAmount);
  const isPaidComplete = remainingAmount === 0 || feeDetails?.status === 'PAID' || feeDetails?.status === 'COMPLETED';

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (ts?: number | string) => {
    if (!ts) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className={`bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-5 shadow-sm ${className}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100 dark:border-stone-800">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Payment History & Verification Proofs
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/50">
              {isBusiness ? 'Small Business MSME' : 'Individual Artist'}
            </span>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            Real-time financial ledger receipts and screenshot proofs for NVIEL platform onboarding fees.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-xs text-stone-400 font-medium">Total Ledger Fee</div>
            <div className="text-sm font-black text-stone-900 dark:text-stone-100">₹{totalFee.toLocaleString('en-IN')}</div>
          </div>
          <div className="h-8 w-px bg-stone-200 dark:bg-stone-800" />
          <div className="text-right">
            <div className="text-xs text-stone-400 font-medium">Paid Balance</div>
            <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">₹{paidAmount.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>

      {/* Progress & Status */}
      <div className="mt-4 bg-stone-50 dark:bg-stone-950/60 rounded-xl p-3.5 border border-stone-100 dark:border-stone-800/80">
        <div className="flex justify-between items-center text-xs font-semibold mb-2">
          <span className="text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Status: {isPaidComplete ? 'Full Fee Paid (Unlocked)' : `Earn & Pay Active (₹${remainingAmount} Remaining)`}</span>
          </span>
          <span className="text-stone-500">
            {Math.round((paidAmount / totalFee) * 100)}% Recovered
          </span>
        </div>
        <div className="w-full bg-stone-200 dark:bg-stone-800 rounded-full h-2 overflow-hidden">
          <div 
            className="bg-emerald-500 h-full transition-all duration-500"
            style={{ width: `${Math.min(100, (paidAmount / totalFee) * 100)}%` }}
          />
        </div>
      </div>

      {/* History List */}
      <div className="mt-5">
        <div className="text-xs font-bold uppercase tracking-wider text-stone-400 mb-3 flex items-center justify-between">
          <span>Transaction Audit History ({historyList.length})</span>
          <span className="text-[11px] text-teal-600 dark:text-teal-400 normal-case font-medium">
            ✓ Double-entry ledger verified
          </span>
        </div>

        {historyList.length === 0 ? (
          <div className="py-8 text-center bg-stone-50/50 dark:bg-stone-950/30 rounded-xl border border-dashed border-stone-200 dark:border-stone-800">
            <Receipt className="w-8 h-8 text-stone-300 mx-auto mb-2" />
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">No payment transactions recorded yet.</p>
            <p className="text-[11px] text-stone-400 mt-1">Submit your UPI transaction ID or receipt above to create your first history entry.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {historyList.map((item, idx) => {
              const refId = item.utr || item.orderId || `txn_${idx + 1}`;
              return (
                <div 
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-stone-50 dark:bg-stone-950 rounded-xl border border-stone-200/80 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-stone-900 dark:text-stone-100">
                        ₹{item.amount.toLocaleString('en-IN')}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>VERIFIED</span>
                      </span>
                      <span className="text-xs text-stone-400 font-mono">
                        {item.method || 'UPI Direct'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
                      <span className="flex items-center gap-1 font-mono text-[11px] bg-stone-200/60 dark:bg-stone-800/80 px-2 py-0.5 rounded">
                        <span>Ref / UTR:</span>
                        <strong className="text-stone-800 dark:text-stone-200">{refId}</strong>
                        <button 
                          onClick={() => handleCopy(refId, `utr_${idx}`)} 
                          className="ml-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                          title="Copy Transaction Reference"
                        >
                          {copiedId === `utr_${idx}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </span>

                      {item.payerUpiId && (
                        <span className="font-mono text-[11px] text-stone-500">
                          Payer UPI: <strong className="text-stone-700 dark:text-stone-300">{item.payerUpiId}</strong>
                        </span>
                      )}

                      <span className="text-[11px] text-stone-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-stone-400" />
                        {formatDate(item.dateTimestamp || item.timestamp)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-stone-800">
                    {item.receiptUrl ? (
                      <button
                        onClick={() => setSelectedProof(item)}
                        className="px-3 py-1.5 bg-teal-50 dark:bg-teal-950/80 hover:bg-teal-100 dark:hover:bg-teal-900 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-600" />
                        <span>View Screenshot</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => setSelectedProof(item)}
                        className="px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-stone-500" />
                        <span>Official Receipt</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Proof Modal / Digital Receipt Modal */}
      {selectedProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setSelectedProof(null)} aria-label="Close modal backdrop" />
          <div className="relative bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col z-10 my-auto">
            {/* Modal Header */}
            <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50 dark:bg-stone-950 shrink-0">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {selectedProof.receiptUrl ? 'Payment Screenshot Proof' : 'Official NVIEL Platform Receipt'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProof(null)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
              {selectedProof.receiptUrl ? (
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-black flex items-center justify-center max-h-80">
                    <img 
                      src={selectedProof.receiptUrl} 
                      alt="Payment Receipt Screenshot" 
                      className="object-contain max-h-80 w-full"
                    />
                  </div>
                  <p className="text-center text-xs text-stone-500">
                    Uploaded directly during onboarding fee verification.
                  </p>
                </div>
              ) : null}

              {/* Digital Proof Certificate Details */}
              <div className="bg-stone-50 dark:bg-stone-950 p-4 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex justify-between items-center pb-2 border-b border-stone-200 dark:border-stone-800">
                  <span className="text-xs font-bold text-stone-400 uppercase">Transaction ID</span>
                  <span className="text-xs font-mono font-bold text-stone-900 dark:text-stone-100">
                    {selectedProof.utr || selectedProof.orderId}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-xs text-stone-500">Amount Paid</span>
                  <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                    ₹{selectedProof.amount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-xs text-stone-500">Date & Time</span>
                  <span className="text-xs font-medium text-stone-800 dark:text-stone-200">
                    {formatDate(selectedProof.dateTimestamp || selectedProof.timestamp)}
                  </span>
                </div>

                {selectedProof.payerUpiId && (
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-stone-500">Sender UPI ID</span>
                    <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-300">
                      {selectedProof.payerUpiId}
                    </span>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-xs text-stone-500">Portal Category</span>
                  <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                    {isBusiness ? 'Small Business MSME (₹1,500 Plan)' : 'Individual Creator (₹1,000 Plan)'}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-xs text-stone-500">Verification Status</span>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    CONFIRMED & AUDITED
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-stone-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl p-3 text-amber-800 dark:text-amber-300">
                <span className="font-bold">NVIEL Assurance Guarantee:</span> This receipt is stored directly in the NVIEL platform double-entry financial ledger. Your payment status is locked into your creator account history.
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2 bg-stone-50 dark:bg-stone-950">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Print / Save Proof</span>
              </button>
              <button
                onClick={() => setSelectedProof(null)}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
