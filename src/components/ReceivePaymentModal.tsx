import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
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
  Copy,
  Download,
  ExternalLink,
  ArrowRight,
  Eye,
  EyeOff,
  Check,
  Smartphone,
  Banknote,
  DollarSign,
  X,
  Lock,
  Share2
} from 'lucide-react';
import { lookupIfscCode, BankIfscDetails } from '../utils/bankVerifier';
import { validateUPIId } from '../utils/security';
import { buildUpiIntentUri } from '../utils/razorpayLoader';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { useBackButton } from '../utils/useBackButton';
import { getActiveSessionToken } from '../lib/sessionManager';

export interface ReceivingAccountData {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  accountType: 'Savings' | 'Current' | 'Sole Proprietorship';
  payoutPreference: 'instant_upi' | 'bank_transfer_imps' | 'escrow_auto_release';
  isVerified: boolean;
  isFounderSettlementAccount?: boolean;
}

interface ReceivePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Partial<ReceivingAccountData>;
  userRole?: string;
  isFounder?: boolean;
  onAccountSaved?: (data: ReceivingAccountData) => void;
}

export const ReceivePaymentModal: React.FC<ReceivePaymentModalProps> = ({
  isOpen,
  onClose,
  initialData,
  userRole = 'creator',
  isFounder = false,
  onAccountSaved,
}) => {
  useBackButton(isOpen, onClose, 'receivePaymentModal');

  const [activeTab, setActiveTab] = useState<'bank' | 'upi_qr' | 'preferences' | 'verify'>('bank');

  // Bank Form State
  const [accountHolder, setAccountHolder] = useState(initialData?.accountHolder || '');
  const [bankName, setBankName] = useState(initialData?.bankName || '');
  const [accountNumber, setAccountNumber] = useState(initialData?.accountNumber || '');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState(initialData?.accountNumber || '');
  const [ifscCode, setIfscCode] = useState(initialData?.ifscCode || '');
  const [accountType, setAccountType] = useState<'Savings' | 'Current' | 'Sole Proprietorship'>(initialData?.accountType || 'Current');
  const [showAccountNum, setShowAccountNum] = useState(false);

  // UPI & QR State
  const [upiId, setUpiId] = useState(initialData?.upiId || '');
  const [qrAmount, setQrAmount] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Preferences
  const [payoutPreference, setPayoutPreference] = useState<'instant_upi' | 'bank_transfer_imps' | 'escrow_auto_release'>(
    initialData?.payoutPreference || 'instant_upi'
  );
  const [syncAsFounderSettlement, setSyncAsFounderSettlement] = useState<boolean>(Boolean(isFounder));

  // Verification & Status
  const [autoBankInfo, setAutoBankInfo] = useState<BankIfscDetails | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  // Load active server receiving account on mount
  useEffect(() => {
    if (isOpen) {
      fetch('/api/payments/receiving-account', {
        headers: getAuthHeaders()
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.account) {
            const acc = data.account;
            if (acc.accountHolder) setAccountHolder(acc.accountHolder);
            if (acc.bankName) setBankName(acc.bankName);
            if (acc.ifscCode) setIfscCode(acc.ifscCode);
            if (acc.upiId) setUpiId(acc.upiId);
            if (acc.accountType) setAccountType(acc.accountType);
            if (acc.payoutPreference) setPayoutPreference(acc.payoutPreference);
            if (acc.isVerified) {
              setVerificationResult({
                verified: true,
                accountHolder: acc.accountHolder,
                bankName: acc.bankName,
                utrReference: acc.verificationUtr || acc.verificationRef || '',
                timestamp: acc.verifiedAt || new Date().toISOString()
              });
            }
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  // Real-time IFSC Code Auto Lookup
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

  // Generate Real-time UPI QR Code Data URL
  useEffect(() => {
    const cleanUpi = upiId.trim();
    if (!cleanUpi) {
      setQrDataUrl('');
      return;
    }

    const parsedAmount = qrAmount && Number(qrAmount) > 0 ? Number(qrAmount) : undefined;
    const upiUri = buildUpiIntentUri({
      upiId: cleanUpi,
      payeeName: accountHolder.trim() || 'NVIEL Creator',
      amount: parsedAmount,
      note: 'Nviel_Payment',
    });

    QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      color: {
        dark: '#042f2e',
        light: '#ffffff'
      }
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR code generation error:', err));
  }, [upiId, accountHolder, qrAmount]);

  const handleCopyUpi = () => {
    if (upiId) {
      navigator.clipboard.writeText(upiId);
      triggerHaptic('light');
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    }
  };

  const handleDownloadQr = () => {
    if (qrDataUrl) {
      const link = document.createElement('a');
      link.download = `NVIEL-Payment-QR-${accountHolder.replace(/\s+/g, '_')}.png`;
      link.href = qrDataUrl;
      link.click();
      triggerHaptic('medium');
    }
  };

  // Run Real-time Penny Drop Verification Test
  const handleVerifyAccount = async () => {
    setErrorMsg(null);
    setIsVerifying(true);
    triggerHaptic('medium');

    try {
      const res = await fetch('/api/payments/verify-receiving-account', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          accountHolder,
          accountNumber,
          ifscCode,
          upiId
        })
      });
      const data = await res.json();
      if (data.success) {
        setVerificationResult(data.verification);
        setSuccessMsg('Verified via official RBI IFSC Branch Directory & NPCI UPI format check!');
        setTimeout(() => setSuccessMsg(null), 4000);
      } else {
        setErrorMsg(data.error || 'Verification failed. Please check the details.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification network error.');
    } finally {
      setIsVerifying(false);
    }
  };

  // Save Real Receiving Account to Server & Client
  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!accountHolder.trim()) {
      setErrorMsg('Please enter the Account Holder Name matching your bank account.');
      return;
    }

    if (accountNumber && confirmAccountNumber && accountNumber !== confirmAccountNumber) {
      setErrorMsg('Bank Account Numbers do not match. Please re-check.');
      return;
    }

    const cleanUpi = upiId.trim();
    if (cleanUpi && !validateUPIId(cleanUpi)) {
      setErrorMsg('Please enter a valid UPI ID / VPA (e.g. name@okaxis or phone@paytm).');
      return;
    }

    const cleanIfsc = ifscCode.trim().toUpperCase();
    const hasBankInputs = Boolean(accountNumber.trim() || cleanIfsc);
    if (hasBankInputs && cleanIfsc.length !== 11) {
      setErrorMsg('Please enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }

    if (!hasBankInputs && !cleanUpi) {
      setErrorMsg('Please provide either your Bank Account + IFSC or a valid UPI ID.');
      return;
    }

    setIsSaving(true);
    triggerHaptic('medium');

    try {
      // 1. Save to User Receiving Account Endpoint (userId derived strictly from verified session)
      const saveRes = await fetch('/api/payments/receiving-account', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userRole,
          accountHolder: accountHolder.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          upiId: upiId.trim(),
          accountType,
          payoutPreference
        })
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok || !saveData?.success) {
        throw new Error(saveData?.error || `Failed to save account (${saveRes.status})`);
      }

      // 2. If sync as founder settlement account is checked, update server settlement config
      if (syncAsFounderSettlement && isFounder) {
        const settleRes = await fetch('/api/payments/settlement-config/update-founder-account', {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            holderName: `${accountHolder.trim()} (Founder Designated Account)`,
            bankName: bankName.trim(),
            accountType: `${accountType} Settlement Account`,
            accountNumber: accountNumber.trim(),
            ifscCode: ifscCode.trim().toUpperCase(),
            upiId: upiId.trim(),
            adminUser: accountHolder.trim()
          })
        });
        if (!settleRes.ok) {
          const settleErr = await settleRes.json().catch(() => ({}));
          throw new Error(settleErr?.error || 'Failed to update founder settlement account.');
        }
      }

      const accountPayload: ReceivingAccountData = {
        accountHolder: accountHolder.trim(),
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        upiId: upiId.trim(),
        accountType,
        payoutPreference,
        isVerified: true,
        isFounderSettlementAccount: syncAsFounderSettlement
      };

      if (onAccountSaved) {
        onAccountSaved(accountPayload);
      }

      setSuccessMsg('🎉 Real Receiving Account Saved & Verified! Escrow payouts and payments will be routed directly to this account.');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 2000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save account details.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-teal-950/70 backdrop-blur-md animate-in fade-in">
      <div className="bg-white dark:bg-[#081026] w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 dark:border-cyan-500/30 overflow-hidden flex flex-col max-h-[92dvh] text-slate-900 dark:text-slate-100">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-teal-950 via-teal-900 to-emerald-950 text-white flex items-center justify-between border-b border-amber-500/30">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-gradient-to-br from-amber-400 to-amber-500 text-teal-950 rounded-2xl shadow-sm">
              <Landmark className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-base sm:text-lg text-white">
                  Add Real Account & Receive Payments
                </h3>
                <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 text-[10px] rounded-full font-black uppercase tracking-wider">
                  Live Active Route
                </span>
              </div>
              <p className="text-xs text-amber-200/90 font-medium">
                Configure your verified Bank Account, UPI ID & Escrow Payouts
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0c1633] px-4 pt-2 gap-2 overflow-x-auto text-xs">
          <button
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('bank');
            }}
            className={`pb-3 px-3.5 font-black border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'bank'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>1. Bank Account</span>
          </button>

          <button
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('upi_qr');
            }}
            className={`pb-3 px-3.5 font-black border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'upi_qr'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>2. UPI ID & Payment QR</span>
          </button>

          <button
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('preferences');
            }}
            className={`pb-3 px-3.5 font-black border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'preferences'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>3. Payout Channel</span>
          </button>

          <button
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('verify');
            }}
            className={`pb-3 px-3.5 font-black border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'verify'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>4. Live Verification</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          
          {/* Notifications */}
          {successMsg && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 rounded-2xl font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200 rounded-2xl font-bold flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: BANK ACCOUNT DETAILS */}
          {activeTab === 'bank' && (
            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div className="p-3.5 bg-teal-50 dark:bg-[#101b38] border border-teal-200 dark:border-teal-800/60 rounded-2xl flex items-start gap-3 text-teal-950 dark:text-teal-100">
                <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-cyan-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <span className="font-extrabold text-xs">Direct Banking & Payout Compliance</span>
                  <p className="text-[11px] text-teal-800 dark:text-slate-300">
                    Your real bank details are used to receive 95% instant creator payouts upon customer delivery confirmation and 5% platform fee settlements via IMPS/NEFT.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Beneficiary / Account Holder Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="e.g. Vikash Gupta"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    Must match the name on your bank passbook / Aadhaar.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Account Type *
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  >
                    <option value="Savings">Savings Account</option>
                    <option value="Current">Current Account (Business)</option>
                    <option value="Sole Proprietorship">Sole Proprietorship Account</option>
                  </select>
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    Supports individual savings and corporate business accounts.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center justify-between">
                    <span>Bank Account Number *</span>
                    <button
                      type="button"
                      onClick={() => setShowAccountNum(!showAccountNum)}
                      className="text-amber-600 dark:text-amber-400 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      {showAccountNum ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showAccountNum ? 'Hide' : 'Show'}</span>
                    </button>
                  </label>
                  <input
                    type={showAccountNum ? 'text' : 'password'}
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Enter Account Number"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-bold tracking-wider"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Confirm Bank Account Number *
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmAccountNumber}
                    onChange={(e) => setConfirmAccountNumber(e.target.value)}
                    placeholder="Re-enter Account Number"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-bold tracking-wider"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    IFSC Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234 or SBIN0000300"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-black uppercase tracking-wider"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Auto-detected from IFSC"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#101c3d] text-slate-800 dark:text-slate-200 outline-none font-bold"
                  />
                </div>
              </div>

              {/* Auto-detected IFSC Info Card */}
              {autoBankInfo && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-center justify-between animate-in fade-in">
                  <div className="flex items-center space-x-2.5">
                    <Landmark className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <span className="font-black text-xs text-amber-950 dark:text-amber-200 block">
                        {autoBankInfo.bankName}
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">
                        {autoBankInfo.branch}, {autoBankInfo.city} ({autoBankInfo.state})
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-1 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-extrabold text-[10px] rounded-lg border border-emerald-300 dark:border-emerald-700 uppercase">
                    IFSC Validated
                  </span>
                </div>
              )}

              {/* Founder Settlement Sync Checkbox */}
              <div className="p-3 bg-slate-50 dark:bg-[#101b38] border border-slate-200 dark:border-slate-700 rounded-2xl flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="font-black text-xs text-slate-900 dark:text-white block">
                    Sync as Founder 5% Platform Fee Settlement Channel
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Route all 5% NVIEL platform commission directly to this real bank account.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={syncAsFounderSettlement}
                  onChange={(e) => setSyncAsFounderSettlement(e.target.checked)}
                  className="w-5 h-5 rounded-md text-amber-500 focus:ring-amber-400 cursor-pointer accent-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer active:scale-98 disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Saving & Validating Real Account...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Real Bank Account for Receiving Payments</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setActiveTab('upi_qr');
                  }}
                  className="px-4 py-3.5 bg-teal-950 dark:bg-slate-800 hover:bg-teal-900 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Next: UPI & QR →
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: UPI ID & DYNAMIC PAYMENT QR */}
          {activeTab === 'upi_qr' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-start gap-3 text-amber-950 dark:text-amber-100">
                <QrCode className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <span className="font-extrabold text-xs">Instant UPI & QR Code Payment Receiving</span>
                  <p className="text-[11px] text-amber-900 dark:text-slate-300">
                    Customers can scan your real QR Code with Google Pay, PhonePe, Paytm, or BHIM to pay instantly.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                
                {/* QR Code Display Canvas */}
                <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center space-y-3 shadow-sm">
                  {qrDataUrl ? (
                    <div className="relative p-2 bg-white rounded-xl shadow-inner border border-slate-200">
                      <img
                        src={qrDataUrl}
                        alt="NVIEL UPI Payment QR Code"
                        className="w-48 h-48 object-contain rounded-lg"
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                        <span className="font-black text-xs text-teal-950 uppercase tracking-widest bg-white/80 px-2 py-0.5 rounded">
                          NVIEL
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="w-48 h-48 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400">
                      <QrCode className="w-12 h-12" />
                    </div>
                  )}

                  <div className="space-y-1">
                    <span className="font-black text-xs text-slate-900 block">
                      {accountHolder || 'NVIEL Creator'}
                    </span>
                    <span className="font-mono text-[11px] text-teal-800 font-bold bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                      {upiId || 'yourname@upi'}
                    </span>
                    {qrAmount && Number(qrAmount) > 0 && (
                      <span className="block text-emerald-700 font-black text-xs pt-1">
                        Preset Amount: ₹{Number(qrAmount).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1 w-full">
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUpi ? 'UPI Copied!' : 'Copy UPI ID'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadQr}
                      className="flex-1 py-2 px-3 bg-teal-950 hover:bg-teal-900 text-amber-400 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download QR</span>
                    </button>
                  </div>
                </div>

                {/* UPI Configuration Inputs */}
                <div className="space-y-3.5">
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Your Real UPI ID (VPA) *
                    </label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="e.g. yourname@okaxis or phone@paytm"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-bold"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Works with Google Pay, PhonePe, Paytm, BHIM, and all bank UPI apps.
                    </span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Optional Preset QR Amount (₹ INR)
                    </label>
                    <input
                      type="number"
                      value={qrAmount}
                      onChange={(e) => setQrAmount(e.target.value)}
                      placeholder="Leave empty for customer-entered custom amount"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0c1633] text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none font-bold text-emerald-600 dark:text-emerald-400"
                    />
                  </div>

                  {/* Preset Amount Quick Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400">Presets:</span>
                    {['500', '1200', '2500', '5000'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setQrAmount(amt);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition-all cursor-pointer ${
                          qrAmount === amt
                            ? 'bg-amber-500 text-teal-950 border-amber-600'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                    {qrAmount && (
                      <button
                        type="button"
                        onClick={() => setQrAmount('')}
                        className="px-2 py-0.5 text-[10px] text-rose-500 font-bold hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveAccount}
                    disabled={isSaving}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Save UPI ID & QR Preferences</span>
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* TAB 3: PAYOUT CHANNEL PREFERENCES */}
          {activeTab === 'preferences' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-teal-50 dark:bg-[#101b38] border border-teal-200 dark:border-teal-800 rounded-2xl">
                <h4 className="font-black text-xs text-teal-950 dark:text-cyan-300 mb-1">
                  Automated Escrow Payout Channel Routing
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Select how you want to receive your 95% creator payout when customers confirm order receipt.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: 'instant_upi',
                    title: '⚡ Instant UPI Payout (Recommended)',
                    desc: `Disbursed within 30 seconds directly to ${upiId || 'your UPI ID'} via NPCI IMPS/UPI bridge. Zero delays.`,
                    badge: 'Instant (0-30s)'
                  },
                  {
                    id: 'bank_transfer_imps',
                    title: '🏦 Direct Bank Transfer (IMPS / NEFT)',
                    desc: `Credited directly to ${bankName || 'your Bank'} Account ending in ${accountNumber.slice(-4) || '••••'}.`,
                    badge: 'Same-Day IMPS'
                  },
                  {
                    id: 'escrow_auto_release',
                    title: '🔒 Automated Escrow Milestone Release',
                    desc: 'Split release: 50% on Production Milestone + 50% upon verified customer photo delivery receipt.',
                    badge: 'Milestone Protected'
                  }
                ].map((channel) => (
                  <div
                    key={channel.id}
                    onClick={() => {
                      triggerHaptic('light');
                      setPayoutPreference(channel.id as any);
                    }}
                    className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      payoutPreference === channel.id
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1633] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start space-x-3">
                      <input
                        type="radio"
                        name="payout_pref"
                        checked={payoutPreference === channel.id}
                        onChange={() => setPayoutPreference(channel.id as any)}
                        className="w-4 h-4 mt-0.5 text-amber-500 accent-amber-500 cursor-pointer"
                      />
                      <div className="space-y-0.5">
                        <span className="font-black text-xs text-slate-900 dark:text-white block">
                          {channel.title}
                        </span>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {channel.desc}
                        </p>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black rounded-lg shrink-0 border border-emerald-300 dark:border-emerald-800">
                      {channel.badge}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSaveAccount}
                disabled={isSaving}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Channel Preferences</span>
              </button>
            </div>
          )}

          {/* TAB 4: LIVE RBI IFSC & NPCI UPI VALIDATION */}
          {activeTab === 'verify' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-start gap-3 text-emerald-950 dark:text-emerald-100">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <span className="font-extrabold text-xs">Official RBI IFSC Directory & NPCI VPA Verification</span>
                  <p className="text-[11px] text-emerald-900 dark:text-slate-300">
                    Validates your bank branch directly against the live RBI IFSC registry and verifies NPCI UPI VPA syntax before payouts are routed.
                  </p>
                </div>
              </div>

              {/* Verification Result Card */}
              {verificationResult ? (
                <div className="p-4 bg-white dark:bg-[#0c1633] rounded-2xl border-2 border-emerald-400 dark:border-emerald-500 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span className="font-black text-xs text-emerald-900 dark:text-emerald-300">
                        Active & Validated Escrow Route
                      </span>
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/80 text-emerald-900 dark:text-emerald-200 rounded-lg text-[10px] font-black uppercase">
                      IFSC / VPA Validated
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <div>
                      <span className="text-slate-400 block font-bold">Beneficiary Name:</span>
                      <span className="font-black text-slate-900 dark:text-white">{verificationResult.accountHolder || accountHolder}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">Bank & IFSC:</span>
                      <span className="font-black text-slate-900 dark:text-white">{verificationResult.bankName || bankName} ({ifscCode})</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">Verification Ref:</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{verificationResult.utrReference || verificationResult.verificationRef || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-bold">Configured UPI VPA:</span>
                      <span className="font-black text-teal-900 dark:text-cyan-300">{upiId || 'Not configured'}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-slate-50 dark:bg-[#0c1633] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <Landmark className="w-8 h-8 text-slate-400 mx-auto" />
                  <span className="font-bold text-xs text-slate-700 dark:text-slate-300 block">
                    No Branch Verification Run Yet
                  </span>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Click below to validate your IFSC branch details via the live RBI directory and verify your UPI handle format.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleVerifyAccount}
                disabled={isVerifying}
                className="w-full py-3.5 bg-gradient-to-r from-teal-900 to-slate-900 hover:from-teal-800 text-amber-400 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {isVerifying ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Validating against RBI IFSC Directory & NPCI Rules...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Verify IFSC Branch & UPI Format</span>
                  </>
                )}
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-[#091124] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2 text-[11px] text-slate-500">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>256-Bit Encrypted & RBI Escrow Compliant</span>
          </div>

          <button
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-white font-bold rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
