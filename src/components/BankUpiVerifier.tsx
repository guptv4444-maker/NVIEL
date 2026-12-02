import React, { useState, useEffect } from 'react';
import {
  verifyBankAccountDetails,
  verifyUpiIdDetails,
  lookupIfscCode,
  BankVerificationResult,
  UpiVerificationResult,
  BankIfscDetails
} from '../utils/bankVerifier';
import {
  Building2,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Sparkles,
  AlertCircle,
  RefreshCw,
  Landmark,
  CreditCard,
  QrCode,
  Info,
  Eye,
  EyeOff
} from 'lucide-react';

interface BankUpiVerifierProps {
  initialAccountHolder?: string;
  initialBankName?: string;
  initialAccountNumber?: string;
  initialIfscCode?: string;
  initialUpiId?: string;
  onSavedBankInfo?: (info: {
    accountHolder: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId: string;
    isVerified: boolean;
  }) => void;
  userTypeLabel?: string;
}

export const BankUpiVerifier: React.FC<BankUpiVerifierProps> = ({
  initialAccountHolder = '',
  initialBankName = '',
  initialAccountNumber = '',
  initialIfscCode = '',
  initialUpiId = '',
  onSavedBankInfo,
  userTypeLabel = 'Artisan Creator / Customer'
}) => {
  const [accountHolder, setAccountHolder] = useState(initialAccountHolder);
  const [bankName, setBankName] = useState(initialBankName);
  const [accountNumber, setAccountNumber] = useState(initialAccountNumber);
  const [ifscCode, setIfscCode] = useState(initialIfscCode);
  const [upiId, setUpiId] = useState(initialUpiId);
  const [showAccountNumber, setShowAccountNumber] = useState(false);

  // Sync internal states when incoming initial props update
  useEffect(() => {
    if (initialAccountHolder) setAccountHolder(initialAccountHolder);
    if (initialBankName) setBankName(initialBankName);
    if (initialAccountNumber) setAccountNumber(initialAccountNumber);
    if (initialIfscCode) setIfscCode(initialIfscCode);
    if (initialUpiId) setUpiId(initialUpiId);
  }, [initialAccountHolder, initialBankName, initialAccountNumber, initialIfscCode, initialUpiId]);

  // Auto Lookup Bank Details from IFSC
  const [autoBankInfo, setAutoBankInfo] = useState<BankIfscDetails | null>(null);

  // Verification Results
  const [isVerifying, setIsVerifying] = useState(false);
  const [bankResult, setBankResult] = useState<BankVerificationResult | null>(null);
  const [upiResult, setUpiResult] = useState<UpiVerificationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // Real-time IFSC lookup when typing
  useEffect(() => {
    const cleanIfsc = ifscCode.trim().toUpperCase();
    if (cleanIfsc.length !== 11) {
      setAutoBankInfo(null);
      return;
    }
    let cancelled = false;
    lookupIfscCode(cleanIfsc).then((details) => {
      if (cancelled) return;
      if (details) {
        setAutoBankInfo(details);
        setBankName(details.bankName);
      } else {
        setAutoBankInfo(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [ifscCode]);

  const handleRunVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBankResult(null);
    setUpiResult(null);

    if (!accountHolder.trim()) {
      setErrorMsg('Please enter the Account Holder Name matching your bank record.');
      return;
    }

    if (!accountNumber.trim() || accountNumber.length < 8) {
      setErrorMsg('Please enter a valid Bank Account Number (8 to 18 digits).');
      return;
    }

    if (!ifscCode.trim() || ifscCode.length !== 11) {
      setErrorMsg('Please enter a valid 11-character IFSC code (e.g. HDFC0001234 or SBIN0000300).');
      return;
    }

    setIsVerifying(true);

    try {
      // 1. Verify Bank Account via IMPS Penny Drop
      const bRes = await verifyBankAccountDetails(accountNumber, ifscCode, accountHolder);
      setBankResult(bRes);

      // 2. Verify UPI ID if entered
      if (upiId.trim()) {
        const uRes = await verifyUpiIdDetails(upiId, accountHolder);
        setUpiResult(uRes);
      }

      setSavedSuccess(true);
      if (onSavedBankInfo) {
        onSavedBankInfo({
          accountHolder: accountHolder.trim(),
          bankName: bRes.bankDetails.bankName,
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          upiId: upiId.trim(),
          isVerified: true
        });
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification failed. Please check bank details.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm text-xs text-slate-800">
      {/* Top Banner */}
      <div className="bg-teal-950 text-white p-4 rounded-2xl flex items-center space-x-3 border border-amber-500/30">
        <div className="p-2.5 bg-amber-500 text-teal-950 rounded-xl font-black shrink-0">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="space-y-0.5">
          <h3 className="font-black text-sm text-white flex items-center gap-1.5">
            <span>{userTypeLabel.includes('Customer') ? 'Bank Account & UPI ID for Escrow Refunds' : 'Artisan Bank Account & UPI Settlement'}</span>
            <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 text-[10px] rounded-full font-extrabold uppercase">
              RBI & NPCI Compliant
            </span>
          </h3>
          <p className="text-[11px] text-amber-200/90 font-medium">
            {userTypeLabel.includes('Customer')
              ? 'Add your UPI ID or Bank Account to receive instantaneous refunds directly in the event of order cancellation or dispute resolution.'
              : 'Secure automated IMPS/NEFT payout routing for artisan milestones and completed custom orders.'}
          </p>
        </div>
      </div>

      {/* Verification Success Toast */}
      {savedSuccess && bankResult && (
        <div className="p-4 bg-emerald-50 border-2 border-emerald-300 text-emerald-950 rounded-2xl space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <span className="font-black text-xs text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Bank Account & UPI ID Successfully Verified!</span>
            </span>
            <span className="px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded-lg text-[10px] font-black uppercase">
              Verified Escrow Ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-emerald-200/80 text-[11px]">
            <div>
              <span className="text-emerald-700 font-bold block">Verified Account Holder:</span>
              <span className="font-extrabold text-teal-950">{bankResult.verifiedHolderName}</span>
            </div>
            <div>
              <span className="text-emerald-700 font-bold block">Bank & Branch:</span>
              <span className="font-extrabold text-teal-950">{bankResult.bankDetails.bankName} ({bankResult.bankDetails.branch})</span>
            </div>
            <div>
              <span className="text-emerald-700 font-bold block">IMPS UTR Ref:</span>
              <span className="font-mono font-bold text-slate-800">{bankResult.utrNumber}</span>
            </div>
            {upiResult && (
              <div>
                <span className="text-emerald-700 font-bold block">Verified UPI VPA:</span>
                <span className="font-extrabold text-teal-950">{upiResult.vpa} ({upiResult.pspProvider})</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Form Inputs */}
      <form onSubmit={handleRunVerification} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-800 mb-1">Account Holder Full Name *</label>
            <input
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="As per Bank Records / Passbook"
              className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-1">IFSC Code *</label>
            <input
              type="text"
              required
              maxLength={11}
              value={ifscCode}
              onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
              placeholder="e.g. HDFC0001234 or SBIN0000300"
              className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-bold uppercase tracking-wider"
            />
          </div>
        </div>

        {/* Real-time Auto-Detected IFSC Bank Details */}
        {autoBankInfo && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between text-[11px] animate-in fade-in">
            <div className="flex items-center space-x-2">
              <Landmark className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-black text-teal-950 block">{autoBankInfo.bankName}</span>
                <span className="text-slate-600">{autoBankInfo.branch}, {autoBankInfo.city} ({autoBankInfo.state})</span>
              </div>
            </div>
            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-extrabold rounded-lg border border-emerald-300">
              IFSC Validated
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-bold text-slate-800">Bank Account Number *</label>
              <button
                type="button"
                onClick={() => setShowAccountNumber(!showAccountNumber)}
                className="text-[10px] text-teal-800 font-bold flex items-center gap-1 hover:underline cursor-pointer"
              >
                {showAccountNumber ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{showAccountNumber ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showAccountNumber ? 'text' : 'password'}
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Enter Account Number (8 to 18 digits)"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-bold tracking-wider font-mono text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-1">UPI ID (VPA) for Instant Escrow Payouts</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. username@upi or phone@paytm"
              className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium text-slate-900"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isVerifying}
          className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center space-x-2 active:scale-98 disabled:opacity-50"
        >
          {isVerifying ? (
            <>
              <RefreshCw className="w-4 h-4 text-teal-950 animate-spin" />
              <span>Verifying IFSC Registry & Account Details...</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4 text-teal-950" />
              <span>Verify & Save Bank / UPI Details</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
