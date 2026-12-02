import React, { useState, useEffect } from 'react';
import { 
  X, 
  QrCode, 
  CreditCard, 
  Building2, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Copy, 
  Check, 
  ExternalLink, 
  RefreshCw, 
  CalendarClock,
  Lock,
  Zap,
  Smartphone,
  Sparkles,
  ArrowRight,
  Loader2,
  Upload,
  Camera
} from 'lucide-react';
import QRCode from 'qrcode';
import { doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { UserAccount, OnboardingFeeDetails, OnboardingFeeRecovery } from '../types';
import { OnboardingPaymentHistory } from './OnboardingPaymentHistory';
import { getActiveSessionToken } from '../lib/sessionManager';
import { appToast } from '../utils/appDialogs';
import { loadRazorpayScript, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';
import { validateUPIId } from '../utils/security';

interface RealtimeOnboardingPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onPaymentSuccess: (updatedFee: OnboardingFeeDetails) => void;
  initialAmount?: number;
  initialPlan?: 'EARN_AND_PAY' | 'PAY_NOW';
}

export const RealtimeOnboardingPaymentModal: React.FC<RealtimeOnboardingPaymentModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onPaymentSuccess,
  initialAmount,
  initialPlan = 'EARN_AND_PAY'
}) => {
  const currentFee = currentUser?.onboardingFee;
  const currentRecovered = currentFee?.recoveredAmount || 0;
  const isBusiness = currentUser?.creatorType === 'small_business' || Boolean(currentUser?.businessName);
  const totalAmount = currentFee?.amount || (isBusiness ? 1500 : 1000);
  const remaining = Math.max(0, totalAmount - currentRecovered);

  // Suggested monthly installment for 3-month plan: ₹334/month for individual (₹1000/3), ₹500/month for small business (₹1500/3)
  const defaultInstallment = Math.min(remaining, Math.ceil(totalAmount / 3) || (isBusiness ? 500 : 334));
  const twoMonthsInstallment = Math.min(remaining, defaultInstallment * 2);

  const [selectedAmount, setSelectedAmount] = useState<number>(() => {
    if (initialAmount && initialAmount > 0 && initialAmount <= remaining) return initialAmount;
    return defaultInstallment;
  });
  const [customAmountInput, setCustomAmountInput] = useState<string>(String(selectedAmount));
  const [paymentTab, setPaymentTab] = useState<'upi' | 'bank' | 'card'>('upi');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [payerUpiId, setPayerUpiId] = useState<string>('');
  const [receiptScreenshot, setReceiptScreenshot] = useState<string>('');
  const [processing, setProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successVerifiedData, setSuccessVerifiedData] = useState<any | null>(null);
  const [autoCloseCountdown, setAutoCloseCountdown] = useState<number | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        appToast.error('File size exceeds 5MB limit. Please upload a smaller image.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setReceiptScreenshot(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const [paymentConfig, setPaymentConfig] = useState({
    upi: {
      upiId: '',
      payeeName: 'NVIEL Creator Platform',
      active: false
    },
    bankTransfer: {
      bankName: '',
      accountHolder: '',
      accountNumber: '',
      ifsc: '',
      accountType: 'Current / Settlement Account'
    },
    razorpay: {
      isConfigured: false,
      keyId: null
    }
  });

  // Real-time Firestore Listener: detect live payment confirmation from backend, webhooks, or secondary tabs
  useEffect(() => {
    if (!isOpen || !currentUser?.id || !db || !auth) return;

    let snapshotUnsub: (() => void) | null = null;
    const authUnsub = onAuthStateChanged(auth, (fbUser) => {
      if (snapshotUnsub) {
        snapshotUnsub();
        snapshotUnsub = null;
      }
      if (!fbUser || fbUser.uid !== currentUser.id) return;

      try {
        snapshotUnsub = onSnapshot(doc(db, 'users', currentUser.id), (docSnap) => {
          if (!docSnap.exists()) return;
          const data = docSnap.data();
          const liveFee = data?.onboardingFee as OnboardingFeeDetails | undefined;

          if (liveFee) {
            const liveRecovered = liveFee.recoveredAmount || 0;
            // If newly recovered payment detected while modal is open and not already in success state
            if ((liveRecovered > currentRecovered || liveFee.status === 'PAID') && !successVerifiedData) {
              const confirmedDelta = liveRecovered - currentRecovered;
              const newRemaining = Math.max(0, totalAmount - liveRecovered);
              
              setSuccessVerifiedData({
                amount: confirmedDelta > 0 ? confirmedDelta : selectedAmount,
                utr: liveFee.utr || liveFee.transactionId || 'REAL_TIME_VERIFIED',
                remaining: newRemaining,
                isComplete: newRemaining === 0 || liveFee.status === 'PAID',
                transactionId: liveFee.transactionId
              });

              onPaymentSuccess(liveFee);
            }
          }
        }, (error) => {
          console.warn('Real-time payment snapshot listener notice:', error);
        });
      } catch (e) {
        console.warn('Real-time listener initialization notice:', e);
      }
    });

    return () => {
      authUnsub();
      if (snapshotUnsub) snapshotUnsub();
    };
  }, [isOpen, currentUser?.id, currentRecovered, totalAmount, selectedAmount, successVerifiedData, onPaymentSuccess]);

  // Automatic countdown & transition back when payment is confirmed in real-time
  useEffect(() => {
    if (!successVerifiedData) {
      setAutoCloseCountdown(null);
      return;
    }

    setAutoCloseCountdown(3);

    const interval = setInterval(() => {
      setAutoCloseCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(interval);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [successVerifiedData, onClose]);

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

  // Fetch live settlement account details whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/payments/public-methods', {
      headers: getAuthHeaders()
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.success) {
          setPaymentConfig(data);
        }
      })
      .catch(err => console.warn('Could not load public payment methods:', err));
  }, [isOpen]);

  // Update QR Code on amount or UPI configuration change
  useEffect(() => {
    if (!isOpen) return;
    const upiId = (paymentConfig.upi?.upiId || '').trim();
    if (!upiId) {
      setQrCodeDataUrl('');
      return;
    }
    const payeeName = paymentConfig.upi?.payeeName || 'NVIEL Creator Platform';
    const upiIntentUrl = buildUpiIntentUri({
      upiId,
      payeeName,
      amount: selectedAmount,
      note: 'NVIEL Creator Installment'
    });

    QRCode.toDataURL(upiIntentUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#134e4a',
        light: '#ffffff'
      }
    })
      .then(url => setQrCodeDataUrl(url))
      .catch(err => console.error('Error generating UPI QR:', err));
  }, [isOpen, selectedAmount, paymentConfig.upi]);

  if (!isOpen) return null;

  const handleCopy = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleAmountSelection = (amt: number) => {
    const clamped = Math.max(10, Math.min(remaining, amt));
    setSelectedAmount(clamped);
    setCustomAmountInput(String(clamped));
  };

  const handleCustomAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomAmountInput(val);
    const num = Number(val);
    if (!isNaN(num) && num > 0) {
      setSelectedAmount(Math.min(remaining, num));
    }
  };

  // Real-time UTR verification against backend ledger
  const handleVerifyUtr = async () => {
    setErrorMsg('');
    const utrCheck = validateUtrFormat(utrNumber);
    if (!utrCheck.valid) {
      setErrorMsg(utrCheck.error || 'Please enter the 10–24 character UTR / Bank reference number from your payment receipt.');
      return;
    }
    const cleanPayerUpi = payerUpiId.trim();
    if (cleanPayerUpi && !validateUPIId(cleanPayerUpi)) {
      setErrorMsg('Please enter a valid optional UPI VPA format (e.g. name@okicici) or leave it blank.');
      return;
    }
    const cleanUtr = utrCheck.clean;

    setProcessing(true);

    try {
      const creatorCat = currentUser.creatorType || (isBusiness ? 'small_business' : 'individual_artist');
      const res = await fetch('/api/payments/verify-upi', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userId: currentUser.id,
          amount: selectedAmount,
          utr: cleanUtr,
          payerUpiId: payerUpiId.trim() || undefined,
          receiptUrl: receiptScreenshot || undefined,
          paymentMethod: paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI',
          notes: `Real-time onboarding payment for creator ${currentUser.name || currentUser.id}`,
          creatorType: creatorCat
        })
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Payment verification rejected. Please check your transaction reference.');
      }

      const now = Date.now();
      const serverOriginalAmount = data.obligation?.originalAmount || totalAmount;
      const serverPaidAmount = data.obligation?.paidAmount ?? (currentRecovered + selectedAmount);
      const newRecovered = Math.min(serverOriginalAmount, serverPaidAmount);
      const newRemaining = data.obligation?.remainingAmount ?? Math.max(0, serverOriginalAmount - newRecovered);
      const isComplete = newRemaining === 0;

      const serverPayments = data.obligation?.payments || [];
      const updatedHistory: OnboardingFeeRecovery[] = serverPayments.length > 0
        ? serverPayments.map((p: any) => ({
            amount: p.amount,
            dateTimestamp: p.timestamp ? new Date(p.timestamp).getTime() : now,
            orderId: p.utr || p.transactionId || cleanUtr,
            utr: p.utr || cleanUtr,
            payerUpiId: p.payerUpiId || payerUpiId.trim() || undefined,
            receiptUrl: p.receiptUrl || receiptScreenshot || undefined,
            method: p.method || (paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI'),
            status: 'CONFIRMED',
            creatorType: creatorCat
          }))
        : [
            ...(currentFee?.recoveryHistory || []),
            {
              amount: selectedAmount,
              dateTimestamp: now,
              orderId: cleanUtr,
              utr: cleanUtr,
              payerUpiId: payerUpiId.trim() || undefined,
              receiptUrl: receiptScreenshot || undefined,
              method: paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI',
              status: 'CONFIRMED',
              creatorType: creatorCat
            }
          ];

      const updatedFee: OnboardingFeeDetails = {
        amount: serverOriginalAmount,
        recoveredAmount: newRecovered,
        remainingAmount: newRemaining,
        status: isComplete ? 'PAID' : 'PARTIALLY_PAID',
        paymentPlan: 'EARN_AND_PAY',
        repaymentPlanStatus: isComplete ? 'COMPLETED' : 'ACTIVE',
        repaymentMethod: 'NVIEL_EARNINGS',
        repaymentTermMonths: 6,
        paymentDateTimestamp: now,
        transactionId: data.transactionId || `upi_${cleanUtr}`,
        utr: cleanUtr,
        payerUpiId: payerUpiId.trim() || undefined,
        receiptUrl: receiptScreenshot || undefined,
        recoveryHistory: updatedHistory
      };

      // Persist to Firestore
      try {
        if (db && currentUser?.id && auth?.currentUser?.uid === currentUser.id) {
          await updateDoc(doc(db, 'users', currentUser.id), {
            onboardingFee: updatedFee,
            'onboardingFee.status': updatedFee.status,
            'onboardingFee.recoveredAmount': newRecovered,
            'onboardingFee.remainingAmount': newRemaining,
            'onboardingFee.transactionId': updatedFee.transactionId,
            'onboardingFee.utr': cleanUtr
          });
        }
      } catch (dbErr) {
        console.warn('Firestore update sync note:', dbErr);
      }

      // Persist to local storage
      const updatedUser = { ...currentUser, onboardingFee: updatedFee };
      try {
        localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
        localStorage.setItem(`nviel_onboarding_${currentUser.id}`, JSON.stringify(updatedFee));
      } catch {}

      setSuccessVerifiedData({
        amount: selectedAmount,
        utr: cleanUtr,
        remaining: newRemaining,
        isComplete,
        transactionId: data.transactionId
      });

      onPaymentSuccess(updatedFee);

    } catch (err: any) {
      setErrorMsg(err.message || 'Payment verification failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  // Activate 6-Month Earn & Pay Plan with ₹0 upfront payment
  const handleActivateEarnAndPayZero = async () => {
    setErrorMsg('');
    setProcessing(true);
    try {
      const creatorCategory = currentUser?.creatorType || (isBusiness ? 'small_business' : 'individual_artist');
      const res = await fetch('/api/payments/onboarding/earn-and-pay', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userId: currentUser.id,
          creatorType: creatorCategory
        })
      });
      const data = await res.json();
      if (data.success) {
        const totalFeeAmount = data.obligation?.originalAmount || (isBusiness ? 1500 : 1000);
        const currentPaid = data.obligation?.paidAmount || 0;
        const currentRemaining = data.obligation?.remainingAmount ?? (totalFeeAmount - currentPaid);

        const updatedFee: OnboardingFeeDetails = {
          amount: totalFeeAmount,
          recoveredAmount: currentPaid,
          remainingAmount: currentRemaining,
          status: currentRemaining === 0 ? 'PAID' : 'PENDING',
          paymentPlan: 'EARN_AND_PAY',
          repaymentPlanStatus: 'ACTIVE',
          repaymentMethod: 'NVIEL_EARNINGS',
          repaymentTermMonths: 6,
          hasCompletedFirstTimeOnboarding: true,
          planActivatedAt: new Date().toISOString(),
          paymentDateTimestamp: Date.now()
        };

        try {
          if (db && currentUser?.id && auth?.currentUser?.uid === currentUser.id) {
            await updateDoc(doc(db, 'users', currentUser.id), {
              onboardingFee: updatedFee,
              hasCompletedFirstTimeOnboarding: true
            });
          }
        } catch (dbErr) {
          console.warn('Firestore update sync note:', dbErr);
        }

        const updatedUser = { ...currentUser, hasCompletedFirstTimeOnboarding: true, onboardingFee: updatedFee };
        try {
          localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
          localStorage.setItem(`nviel_onboarding_${currentUser.id}`, JSON.stringify(updatedFee));
          localStorage.setItem(`nviel_onboarded_${currentUser.id}`, 'true');
        } catch {}

        setSuccessVerifiedData({
          amount: 0,
          utr: 'EARN_AND_PAY_ACTIVE',
          remaining: currentRemaining,
          isComplete: false,
          transactionId: `earn_and_pay_${Date.now()}`
        });

        onPaymentSuccess(updatedFee);
      } else {
        throw new Error(data.error || 'Could not activate Earn & Pay scheme');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to activate Earn & Pay scheme');
    } finally {
      setProcessing(false);
    }
  };

  // Razorpay Gateway Checkout
  const handleRazorpayCheckout = async () => {
    setErrorMsg('');
    if (!paymentConfig.razorpay?.isConfigured) {
      setErrorMsg('Live Razorpay Card/NetBanking checkout is not configured on this server. Please complete payment via Instant UPI + UTR or Bank Transfer.');
      return;
    }
    setProcessing(true);

    try {
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          amount: selectedAmount,
          currency: 'INR',
          requestId: `onboard_${currentUser?.id || 'creator'}`,
          bidId: 'onboarding_fee_realtime',
          orderTitle: 'NVIEL Creator Onboarding Contribution',
          customerId: currentUser?.id,
          customerName: currentUser?.name || 'Creator',
          creatorId: currentUser?.id,
          creatorName: currentUser?.businessName || currentUser?.name || 'Creator',
          creatorType: currentUser?.creatorType || 'individual_artist',
          receipt: `rcpt_onb_${(currentUser?.id || 'user').slice(0, 6)}_${Date.now()}`
        })
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success || !orderData.isLiveGateway || !(orderData.keyId || paymentConfig.razorpay?.keyId)) {
        throw new Error(orderData.error || 'Live Razorpay gateway order could not be initialized.');
      }

      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || typeof (window as any).Razorpay !== 'function') {
        throw new Error('Failed to load Razorpay Checkout SDK. Please use Instant UPI + UTR.');
      }

      const options = {
        key: orderData.keyId || paymentConfig.razorpay?.keyId,
        amount: orderData.amountPaise || orderData.amount || selectedAmount * 100,
        currency: orderData.currency || 'INR',
        name: 'NVIEL Platform',
        description: 'Creator Onboarding Contribution',
        order_id: orderData.orderId,
        prefill: {
          name: currentUser?.name || '',
          email: currentUser?.email || '',
          contact: currentUser?.phone || ''
        },
        theme: {
          color: '#134e4a'
        },
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch('/api/payments/verify-payment', {
              method: 'POST',
              headers: getAuthHeaders(true),
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                isOnboarding: true,
                userId: currentUser.id,
                amount: selectedAmount
              })
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              const now = Date.now();
              const newRecovered = Math.min(totalAmount, currentRecovered + selectedAmount);
              const newRemaining = Math.max(0, totalAmount - newRecovered);
              const isComplete = newRemaining === 0;

              const updatedFee: OnboardingFeeDetails = {
                amount: totalAmount,
                recoveredAmount: newRecovered,
                remainingAmount: newRemaining,
                status: isComplete ? 'PAID' : 'PARTIALLY_PAID',
                paymentPlan: 'EARN_AND_PAY',
                repaymentPlanStatus: isComplete ? 'COMPLETED' : 'ACTIVE',
                repaymentMethod: 'NVIEL_EARNINGS',
                repaymentTermMonths: 6,
                paymentDateTimestamp: now,
                transactionId: response.razorpay_payment_id,
                recoveryHistory: [
                  ...(currentFee?.recoveryHistory || []),
                  {
                    amount: selectedAmount,
                    dateTimestamp: now,
                    orderId: response.razorpay_payment_id
                  }
                ]
              };

              try {
                if (db && currentUser?.id && auth?.currentUser?.uid === currentUser.id) {
                  await updateDoc(doc(db, 'users', currentUser.id), {
                    onboardingFee: updatedFee
                  });
                }
              } catch {}

              const updatedUser = { ...currentUser, onboardingFee: updatedFee };
              try {
                localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
                localStorage.setItem(`nviel_onboarding_${currentUser.id}`, JSON.stringify(updatedFee));
              } catch {}

              setSuccessVerifiedData({
                amount: selectedAmount,
                utr: response.razorpay_payment_id,
                remaining: newRemaining,
                isComplete,
                transactionId: response.razorpay_payment_id
              });

              onPaymentSuccess(updatedFee);
            } else {
              setErrorMsg('Card/Netbanking signature verification failed.');
            }
          } catch (verErr: any) {
            setErrorMsg(verErr.message || 'Verification failed.');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => setProcessing(false)
        }
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        setProcessing(false);
        setErrorMsg(resp?.error?.description || 'Payment authorization failed.');
      });
      rzp.open();

    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to launch payment gateway.');
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Click backdrop to close */}
      <div className="fixed inset-0" onClick={onClose} aria-label="Close modal background" />

      <div className="relative bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col z-10 my-auto">
        
        {/* Header - Fixed & Pinned at Top */}
        <div className="bg-gradient-to-r from-teal-950 via-teal-900 to-stone-900 p-4 sm:p-6 text-white relative shrink-0">
          <button 
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white cursor-pointer z-20"
            title="Close Modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 mb-1.5">
            <span className="p-1.5 bg-amber-400/20 text-amber-300 rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
              Verified Platform Contribution
            </span>
          </div>

          <h3 className="text-xl sm:text-2xl font-black font-serif text-stone-100">
            Real-Time Creator Payment
          </h3>
          <p className="text-xs text-teal-200 mt-1 max-w-md">
            Direct real-time settlement to founder settlement account. Instant verification into the official platform ledger.
          </p>

          {/* Balance Tracker */}
          <div className="mt-4 pt-3 border-t border-teal-800/60 flex items-center justify-between text-xs">
            <div>
              <span className="text-teal-300 block text-[10px] uppercase font-bold">Total Fee</span>
              <span className="font-mono font-black text-sm">₹{totalAmount}</span>
            </div>
            <div>
              <span className="text-teal-300 block text-[10px] uppercase font-bold">Verified Paid</span>
              <span className="font-mono font-black text-emerald-400 text-sm">₹{currentRecovered}</span>
            </div>
            <div>
              <span className="text-teal-300 block text-[10px] uppercase font-bold">Remaining Balance</span>
              <span className="font-mono font-black text-amber-300 text-sm">₹{remaining}</span>
            </div>
          </div>
        </div>

        {/* Modal Body - Scrollable Container */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto flex-1 custom-scrollbar">

          {/* Success State with Real-Time Automatic Return */}
          {successVerifiedData ? (
            <div className="p-6 bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500/50 rounded-3xl text-center space-y-4 animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-black rounded-full uppercase tracking-wider mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Real-Time Payment Confirmed
                </div>
                <h4 className="text-xl font-black text-emerald-950 dark:text-emerald-100 font-serif">
                  Payment Verified & Settled!
                </h4>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed max-w-sm mx-auto">
                  Real payment of <strong className="font-mono font-black text-sm text-emerald-950 dark:text-white">₹{successVerifiedData.amount}</strong> was confirmed into the financial ledger. 
                  {successVerifiedData.isComplete ? (
                    <span> Your creator onboarding fee is now <strong className="text-emerald-700 dark:text-emerald-300">100% PAID</strong>!</span>
                  ) : (
                    <span> Remaining balance of <strong className="font-mono">₹{successVerifiedData.remaining}</strong> is recorded under your installment plan.</span>
                  )}
                </p>
              </div>

              {/* Transaction Receipt Box */}
              <div className="bg-white dark:bg-stone-900 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-left space-y-1.5 font-mono text-xs shadow-xs">
                <div className="flex justify-between text-stone-500 dark:text-stone-400 text-[11px]">
                  <span>UTR Reference:</span>
                  <span className="font-bold text-stone-900 dark:text-stone-100">{successVerifiedData.utr}</span>
                </div>
                <div className="flex justify-between text-stone-500 dark:text-stone-400 text-[11px]">
                  <span>Timestamp:</span>
                  <span className="text-stone-700 dark:text-stone-300">{new Date().toLocaleTimeString()}</span>
                </div>
                <div className="flex justify-between text-stone-500 dark:text-stone-400 text-[11px]">
                  <span>Ledger Status:</span>
                  <span className="text-emerald-600 font-bold">VERIFIED_SUCCESS</span>
                </div>
              </div>

              {/* Countdown Progress */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-semibold px-1">
                  <span>Automatically returning to workspace...</span>
                  <span className="font-mono font-bold bg-emerald-200 dark:bg-emerald-900 px-2 py-0.5 rounded-full text-[11px]">
                    {autoCloseCountdown !== null ? `${autoCloseCountdown}s` : '1s'}
                  </span>
                </div>

                <div className="w-full bg-emerald-200/60 dark:bg-emerald-900/60 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="bg-emerald-600 h-full transition-all duration-1000 ease-linear rounded-full"
                    style={{ width: `${((autoCloseCountdown ?? 3) / 3) * 100}%` }}
                  />
                </div>

                <button
                  onClick={onClose}
                  className="w-full py-3.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-2xl font-black text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  <span>Return to Creator Workspace Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Option to Pay from Future Earnings (₹0 Today) */}
              {(!currentFee || currentFee.paymentPlan !== 'EARN_AND_PAY' || currentFee.remainingAmount > 0) && (
                <div className="p-4 bg-teal-50/90 dark:bg-teal-950/40 rounded-2xl border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CalendarClock className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-teal-950 dark:text-teal-100">
                        Prefer to pay ₹0 today from your customer earnings?
                      </div>
                      <div className="text-[11px] text-teal-800/80 dark:text-teal-300">
                        Activate the Earn & Pay (6-Month Scheme). If not paid within 3 months, fee will be deducted from your future order payouts.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleActivateEarnAndPayZero}
                    disabled={processing}
                    className="w-full sm:w-auto px-4 py-2 bg-teal-800 hover:bg-teal-900 text-white rounded-xl text-xs font-black shrink-0 cursor-pointer shadow-xs active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    {processing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Activating...
                      </>
                    ) : (
                      <>
                        <span>Earn & Pay (₹0 Today)</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Amount Selection Section */}
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider mb-2">
                  Select Real-Time Payment Amount:
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => handleAmountSelection(defaultInstallment)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedAmount === defaultInstallment
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                        : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <div className="text-[10px] text-stone-500 uppercase">1st Installment (of 3)</div>
                    <div className="text-base font-mono font-black">₹{defaultInstallment}</div>
                  </button>

                  {remaining >= twoMonthsInstallment && (
                    <button
                      type="button"
                      onClick={() => handleAmountSelection(twoMonthsInstallment)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedAmount === twoMonthsInstallment
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                          : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <div className="text-[10px] text-stone-500 uppercase">2 Installments Advance</div>
                      <div className="text-base font-mono font-black">₹{twoMonthsInstallment}</div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleAmountSelection(remaining)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedAmount === remaining
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                        : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <div className="text-[10px] text-stone-500 uppercase">Full Remaining</div>
                    <div className="text-base font-mono font-black">₹{remaining}</div>
                  </button>

                  <div className="p-2 border border-stone-200 dark:border-stone-800 rounded-xl bg-stone-50/50 dark:bg-stone-900/50">
                    <label className="text-[10px] text-stone-500 uppercase block font-bold">Custom (₹)</label>
                    <input
                      type="number"
                      min="10"
                      max={remaining}
                      value={customAmountInput}
                      onChange={handleCustomAmountChange}
                      className="w-full bg-transparent font-mono font-black text-sm outline-none text-teal-950 dark:text-teal-200"
                    />
                  </div>
                </div>

                <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>
                    Paying ₹{selectedAmount} now leaves <strong>₹{Math.max(0, remaining - selectedAmount)}</strong> remaining on your installment plan.
                  </span>
                </div>
              </div>

              {/* Payment Methods Tabs */}
              <div>
                <div className="flex border-b border-stone-200 dark:border-stone-800 mb-4">
                  <button
                    type="button"
                    onClick={() => setPaymentTab('upi')}
                    className={`flex items-center gap-2 py-2.5 px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
                      paymentTab === 'upi'
                        ? 'border-teal-600 text-teal-900 dark:text-teal-200'
                        : 'border-transparent text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Instant UPI (QR / Apps)</span>
                    <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-300 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase">Instant</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentTab('bank')}
                    className={`flex items-center gap-2 py-2.5 px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
                      paymentTab === 'bank'
                        ? 'border-teal-600 text-teal-900 dark:text-teal-200'
                        : 'border-transparent text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>IndusInd Bank (NEFT/IMPS)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentTab('card')}
                    className={`flex items-center gap-2 py-2.5 px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
                      paymentTab === 'card'
                        ? 'border-teal-600 text-teal-900 dark:text-teal-200'
                        : 'border-transparent text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Cards & Netbanking</span>
                  </button>
                </div>

                {/* UPI Tab */}
                {paymentTab === 'upi' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {paymentConfig.upi?.upiId ? (
                      <>
                        {/* PRIMARY PROMINENT 1-CLICK INSTANT UPI BUTTON */}
                        {(() => {
                          const upiIntentUri = buildUpiIntentUri({
                            upiId: paymentConfig.upi.upiId,
                            payeeName: paymentConfig.upi?.payeeName || 'NVIEL Creator Platform',
                            amount: selectedAmount,
                            note: 'NVIEL Contribution'
                          });
                          return (
                            <div className="space-y-2.5">
                              <a
                                href={upiIntentUri}
                                className="w-full py-3.5 px-4 bg-gradient-to-r from-teal-900 via-teal-800 to-teal-950 hover:from-teal-800 hover:to-teal-900 text-white rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-md shadow-teal-950/20 active:scale-[0.98] transition-all border border-teal-700/50 cursor-pointer"
                              >
                                <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
                                <span>Pay ₹{selectedAmount} Instantly with Any UPI App</span>
                                <ExternalLink className="w-4 h-4 text-teal-300 ml-auto" />
                              </a>

                              {/* FAST DIRECT APP LAUNCHERS */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <a
                                  href={upiIntentUri}
                                  className="flex items-center justify-center gap-2 p-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-teal-600 rounded-xl font-bold text-xs text-stone-800 dark:text-stone-200 shadow-xs transition-all hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                                  <span>Google Pay</span>
                                </a>

                                <a
                                  href={upiIntentUri}
                                  className="flex items-center justify-center gap-2 p-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-purple-600 rounded-xl font-bold text-xs text-stone-800 dark:text-stone-200 shadow-xs transition-all hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0" />
                                  <span>PhonePe</span>
                                </a>

                                <a
                                  href={upiIntentUri}
                                  className="flex items-center justify-center gap-2 p-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-cyan-600 rounded-xl font-bold text-xs text-stone-800 dark:text-stone-200 shadow-xs transition-all hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-600 shrink-0" />
                                  <span>Paytm</span>
                                </a>

                                <a
                                  href={upiIntentUri}
                                  className="flex items-center justify-center gap-2 p-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-emerald-600 rounded-xl font-bold text-xs text-stone-800 dark:text-stone-200 shadow-xs transition-all hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" />
                                  <span>BHIM / Cred</span>
                                </a>
                              </div>
                            </div>
                          );
                        })()}

                        {/* QR Code & Payee Info Card */}
                        <div className="flex flex-col sm:flex-row items-center gap-4 bg-stone-50 dark:bg-stone-900/60 p-4 rounded-2xl border border-stone-200 dark:border-stone-800">
                          {qrCodeDataUrl ? (
                            <div className="p-2 bg-white rounded-xl shadow-xs border border-stone-200 shrink-0">
                              <img 
                                src={qrCodeDataUrl} 
                                alt={`Scan UPI QR for ₹${selectedAmount}`} 
                                className="w-36 h-36 object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-36 h-36 bg-stone-200 animate-pulse rounded-xl" />
                          )}

                          <div className="space-y-2 text-left flex-1">
                            <div className="flex items-center justify-between">
                              <div className="text-xs text-stone-500 font-bold uppercase tracking-wider">
                                Official Platform UPI ID:
                              </div>
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 font-black px-1.5 py-0.5 rounded">
                                Verified ₹{selectedAmount}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 bg-white dark:bg-stone-900 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 font-mono font-bold text-xs text-teal-950 dark:text-teal-200">
                              <span>{paymentConfig.upi.upiId}</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(paymentConfig.upi.upiId, 'upi')}
                                className="text-stone-500 hover:text-teal-700 p-1 cursor-pointer"
                                title="Copy UPI ID"
                              >
                                {copiedField === 'upi' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                              </button>
                            </div>
                            <div className="text-[11px] text-stone-600 dark:text-stone-400">
                              Payee: <strong>{paymentConfig.upi?.payeeName || 'NVIEL Creator Platform'}</strong>
                            </div>
                            <div className="text-[10px] text-stone-500">
                              Scan using Google Pay, PhonePe, Paytm, or any UPI app to pay ₹{selectedAmount}.
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs text-amber-900 dark:text-amber-200 font-semibold">
                        Official UPI settlement VPA is not configured on the server yet. Please use Bank Transfer or Card Checkout.
                      </div>
                    )}
                  </div>
                )}

                {/* Bank Transfer Tab */}
                {paymentTab === 'bank' && (
                  <div className="space-y-3 bg-stone-50 dark:bg-stone-900/60 p-4 rounded-2xl border border-stone-200 dark:border-stone-800">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-white dark:bg-stone-900 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700">
                        <span className="text-[10px] text-stone-500 uppercase block font-bold">Bank Name</span>
                        <span className="font-bold text-stone-900 dark:text-stone-100">{paymentConfig.bankTransfer.bankName || 'Not configured'}</span>
                      </div>
                      <div className="bg-white dark:bg-stone-900 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700">
                        <span className="text-[10px] text-stone-500 uppercase block font-bold">Account Holder</span>
                        <span className="font-bold text-stone-900 dark:text-stone-100">{paymentConfig.bankTransfer.accountHolder || 'Not configured'}</span>
                      </div>
                      <div className="bg-white dark:bg-stone-900 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase block font-bold">Account Number</span>
                          <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{paymentConfig.bankTransfer.accountNumber || 'Not configured'}</span>
                        </div>
                        {paymentConfig.bankTransfer.accountNumber && (
                          <button
                            type="button"
                            onClick={() => handleCopy(paymentConfig.bankTransfer.accountNumber, 'acc')}
                            className="p-1 text-stone-500 hover:text-teal-700"
                          >
                            {copiedField === 'acc' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                      <div className="bg-white dark:bg-stone-900 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-stone-500 uppercase block font-bold">IFSC Code</span>
                          <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{paymentConfig.bankTransfer.ifsc || 'Not configured'}</span>
                        </div>
                        {paymentConfig.bankTransfer.ifsc && (
                          <button
                            type="button"
                            onClick={() => handleCopy(paymentConfig.bankTransfer.ifsc, 'ifsc')}
                            className="p-1 text-stone-500 hover:text-teal-700"
                          >
                            {copiedField === 'ifsc' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Card Tab */}
                {paymentTab === 'card' && (
                  <div className="p-4 bg-stone-50 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-800 text-center space-y-3">
                    {paymentConfig.razorpay?.isConfigured ? (
                      <>
                        <p className="text-xs text-stone-600 dark:text-stone-400">
                          Pay securely with Debit/Credit Card or Netbanking via verified Razorpay gateway.
                        </p>
                        <button
                          type="button"
                          onClick={handleRazorpayCheckout}
                          disabled={processing}
                          className="w-full py-3 bg-teal-900 hover:bg-teal-950 text-white font-bold text-xs rounded-xl shadow-md transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {processing ? 'Connecting Gateway...' : `Launch Razorpay Checkout (₹${selectedAmount})`}
                        </button>
                      </>
                    ) : (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 text-left space-y-1">
                        <span className="font-black block">Card & NetBanking Gateway Unavailable</span>
                        <p className="text-[11px]">
                          Live Razorpay merchant credentials are not configured on this server yet. Please use <strong>Instant UPI</strong> or <strong>Bank Transfer</strong> and submit your UTR reference to verify in real-time.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* UTR Verification Form (for UPI & Bank Transfer) */}
              {paymentTab !== 'card' && (
                <div className="p-4 bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-teal-950 dark:text-teal-200 uppercase tracking-wider">
                      Step 2: Enter Transaction Reference (UTR)
                    </span>
                    <span className="text-[10px] bg-teal-100 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200 px-2 py-0.5 rounded font-mono font-bold">
                      Mandatory
                    </span>
                  </div>

                  <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                    After sending ₹{selectedAmount} via your UPI app or bank, copy the 12-digit UTR / UPI Ref ID from your payment confirmation screen and paste it below.
                  </p>

                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="e.g. 423589012345 or UPI reference number"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      className="w-full bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-teal-950 dark:text-teal-100 outline-none focus:border-teal-600"
                    />

                    <input
                      type="text"
                      placeholder="Your UPI ID (Optional: e.g. yourname@upi)"
                      value={payerUpiId}
                      onChange={(e) => setPayerUpiId(e.target.value)}
                      className="w-full bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl px-3.5 py-2 text-xs font-mono text-stone-700 dark:text-stone-300 outline-none focus:border-teal-600"
                    />

                    {/* Screenshot Upload Input */}
                    <div className="bg-white dark:bg-stone-900 border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-stone-700 dark:text-stone-300 mb-1">
                        <span className="flex items-center gap-1">
                          <Camera className="w-3.5 h-3.5 text-teal-600" />
                          <span>Attach Payment Screenshot / Receipt (Optional)</span>
                        </span>
                        {receiptScreenshot && (
                          <button
                            type="button"
                            onClick={() => setReceiptScreenshot('')}
                            className="text-red-500 hover:text-red-600 text-[10px] font-bold"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {receiptScreenshot ? (
                        <div className="relative group rounded-lg overflow-hidden border border-stone-200 dark:border-stone-800 max-h-28 flex items-center justify-center bg-black">
                          <img src={receiptScreenshot} alt="Payment Receipt" className="object-contain max-h-28 w-full" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <span className="text-white text-[10px] font-bold bg-stone-900/80 px-2 py-0.5 rounded">Screenshot Attached</span>
                          </div>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-1.5 py-1.5 px-3 bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg cursor-pointer hover:border-teal-500 transition-colors text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          <Upload className="w-3.5 h-3.5 text-teal-600" />
                          <span>Choose Image (PNG/JPG up to 5MB)</span>
                          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                        </label>
                      )}
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 rounded-xl text-xs flex items-start gap-2 border border-rose-200 dark:border-rose-800">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleVerifyUtr}
                    disabled={processing}
                    className="w-full py-3 bg-teal-900 hover:bg-teal-950 text-white font-bold text-xs rounded-xl shadow-lg transition-colors flex items-center justify-center gap-2"
                  >
                    {processing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying with Platform Ledger...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Verify & Credit ₹{selectedAmount} in Real-Time</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Payment History Log */}
              <OnboardingPaymentHistory 
                feeDetails={currentFee}
                creatorType={currentUser.creatorType || (isBusiness ? 'small_business' : 'individual_artist')}
                userName={currentUser.name}
                userEmail={currentUser.email}
                className="mt-4"
              />
            </>
          )}

        </div>
      </div>
    </div>
  );
};
