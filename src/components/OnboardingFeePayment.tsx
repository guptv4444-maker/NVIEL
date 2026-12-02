import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { UserAccount, OnboardingFeeDetails, OnboardingFeeRecovery } from '../types';
import { OnboardingPaymentHistory } from './OnboardingPaymentHistory';
import { 
  CheckCircle2, 
  DollarSign, 
  CalendarClock, 
  ShieldCheck, 
  ArrowLeft, 
  CreditCard, 
  AlertTriangle, 
  QrCode, 
  Smartphone, 
  Building2, 
  Copy, 
  Check, 
  ExternalLink,
  Lock,
  RefreshCw,
  Zap,
  Sparkles,
  ArrowRight,
  Loader2,
  Upload,
  Camera
} from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';
import { doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { getActiveSessionToken } from '../lib/sessionManager';
import { appToast } from '../utils/appDialogs';
import { loadRazorpayScript, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';

interface OnboardingFeePaymentProps {
  currentUser: UserAccount;
  onComplete: (updatedFeeDetails: OnboardingFeeDetails) => void;
  onBack?: () => void;
}

export const OnboardingFeePayment: React.FC<OnboardingFeePaymentProps> = ({ currentUser, onComplete, onBack }) => {
  const { language } = useLanguage();
  const [processing, setProcessing] = useState(false);
  const [selectedOption, setSelectedOption] = useState<'today' | 'partial' | 'earnings' | null>(null);
  const [wantsVoluntaryAdvance, setWantsVoluntaryAdvance] = useState(false);
  
  // Safe active user resolution
  const activeUser: UserAccount = currentUser || {
    id: '',
    name: '',
    creatorType: 'individual_artist',
    role: 'creator',
    email: '',
    city: ''
  };
  const activeUserId = activeUser.id || '';
  const activeCreatorType = activeUser.creatorType || 'individual_artist';
  
  // Real payment mode tab: 'upi' | 'card' | 'bank'
  const [paymentTab, setPaymentTab] = useState<'upi' | 'card' | 'bank'>('upi');
  
  // Real-time payment states
  const [paymentState, setPaymentState] = useState<'CREATED' | 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | null>(null);
  const [apiErrorMessage, setApiErrorMessage] = useState<string>('');
  const [autoCloseCountdown, setAutoCloseCountdown] = useState<number | null>(null);
  const [savedVerifiedDetails, setSavedVerifiedDetails] = useState<OnboardingFeeDetails | null>(null);
  
  const [obligation, setObligation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [partialAmount, setPartialAmount] = useState<string>('500');
  const [earningsInstallment, setEarningsInstallment] = useState<number>(167);
  const [customEarningsInput, setCustomEarningsInput] = useState<string>('167');
  
  // UPI & Banking states
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [payerUpiId, setPayerUpiId] = useState<string>('');
  const [receiptScreenshot, setReceiptScreenshot] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedIfsc, setCopiedIfsc] = useState(false);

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

  // Platform public payment configuration (hydrated strictly from /api/payments/public-methods)
  const [paymentConfig, setPaymentConfig] = useState<{
    upi: { active: boolean; upiId: string; payeeName: string; supportedApps: string[] };
    bankTransfer: { active: boolean; bankName: string; accountHolder: string; accountNumber: string; ifsc: string; accountType: string };
    razorpay: { isConfigured: boolean; keyId: string | null };
  }>({
    upi: {
      active: false,
      upiId: '',
      payeeName: 'NVIEL Creator Platform',
      supportedApps: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Cred']
    },
    bankTransfer: {
      active: false,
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

  // Real-time Firestore Listener: detect live payment confirmation
  useEffect(() => {
    if (!activeUserId || !db || !auth) return;

    let snapshotUnsub: (() => void) | null = null;
    const authUnsub = onAuthStateChanged(auth, (fbUser) => {
      if (snapshotUnsub) {
        snapshotUnsub();
        snapshotUnsub = null;
      }
      if (!fbUser || fbUser.uid !== activeUserId) return;

      try {
        snapshotUnsub = onSnapshot(doc(db, 'users', activeUserId), (docSnap) => {
          if (!docSnap.exists()) return;
          const data = docSnap.data();
          const liveFee = data?.onboardingFee as OnboardingFeeDetails | undefined;

          if (liveFee && (liveFee.status === 'PAID' || (liveFee.recoveredAmount && liveFee.recoveredAmount > 0))) {
            if (paymentState !== 'SUCCESS') {
              setSavedVerifiedDetails(liveFee);
              setPaymentState('SUCCESS');
              onComplete(liveFee);
            }
          }
        }, (err) => {
          console.warn('Real-time payment snapshot error notice:', err);
        });
      } catch (e) {
        console.warn('Firestore snapshot setup notice:', e);
      }
    });

    return () => {
      authUnsub();
      if (snapshotUnsub) snapshotUnsub();
    };
  }, [activeUserId, paymentState, onComplete]);

  // Automatic countdown & transition back when payment is confirmed in real-time
  useEffect(() => {
    if (paymentState !== 'SUCCESS' || !savedVerifiedDetails) {
      setAutoCloseCountdown(null);
      return;
    }

    setAutoCloseCountdown(2);

    const interval = setInterval(() => {
      setAutoCloseCountdown((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
    }, 1000);

    const redirectTimer = setTimeout(() => {
      onComplete(savedVerifiedDetails);
    }, 1200);

    return () => {
      clearInterval(interval);
      clearTimeout(redirectTimer);
    };
  }, [paymentState, savedVerifiedDetails, onComplete]);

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

  useEffect(() => {
    const authHeaders = getAuthHeaders();
    // Fetch onboarding obligation
    fetch(`/api/payments/onboarding/${activeUserId}?creatorType=${activeCreatorType}`, {
      headers: authHeaders
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setObligation(data.obligation);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });

    // Fetch live public payment methods
    fetch('/api/payments/public-methods', {
      headers: authHeaders
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setPaymentConfig(data);
        }
      })
      .catch(err => {
        console.warn('Could not load public payment methods, using standard defaults:', err);
      });
  }, [activeUserId, activeCreatorType]);

  const isBusiness = activeCreatorType === 'small_business' || Boolean((activeUser as any)?.businessName);
  const defaultTotalFee = isBusiness ? 1500 : 1000;
  const remainingObligation = obligation?.remainingAmount !== undefined ? obligation.remainingAmount : defaultTotalFee;
  const defaultMonthlyInstallment = Math.min(remainingObligation, Math.ceil((obligation?.totalAmount || defaultTotalFee) / 6) || (isBusiness ? 250 : 167));
  const twoMonthsInstallment = Math.min(remainingObligation, defaultMonthlyInstallment * 2);

  const currentAmountToPay = selectedOption === 'earnings'
    ? Math.min(remainingObligation, earningsInstallment || defaultMonthlyInstallment)
    : selectedOption === 'partial' 
      ? Math.min(remainingObligation, Number(partialAmount) || 500) 
      : remainingObligation;

  // Generate dynamic real UPI QR code whenever the amount or UPI ID changes
  useEffect(() => {
    const upiId = (paymentConfig.upi.upiId || '').trim();
    if (!upiId) {
      setQrCodeDataUrl('');
      return;
    }
    const payeeName = paymentConfig.upi.payeeName || 'NVIEL Creator Platform';
    const upiIntentUrl = buildUpiIntentUri({
      upiId,
      payeeName,
      amount: currentAmountToPay,
      note: 'NVIEL Creator Contribution',
    });

    QRCode.toDataURL(upiIntentUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: '#134e4a',
        light: '#ffffff'
      }
    })
      .then(url => setQrCodeDataUrl(url))
      .catch(err => console.error('Error generating UPI QR:', err));
  }, [currentAmountToPay, paymentConfig.upi]);

  const handleCopy = (text: string, type: 'upi' | 'account' | 'ifsc') => {
    navigator.clipboard.writeText(text);
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    } else if (type === 'account') {
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2500);
    } else if (type === 'ifsc') {
      setCopiedIfsc(true);
      setTimeout(() => setCopiedIfsc(false), 2500);
    }
  };

  // Real UPI & Bank Transfer UTR verification
  const handleVerifyUtrPayment = async () => {
    const cleanRef = utrNumber.trim();
    const utrCheck = validateUtrFormat(cleanRef);
    if (!utrCheck.valid) {
      setApiErrorMessage(utrCheck.error || 'Please enter the valid 10–24 character UPI Reference Number / UTR from your payment receipt.');
      return;
    }

    setProcessing(true);
    setApiErrorMessage('');
    setPaymentState('PROCESSING');

    try {
      const creatorCat = activeCreatorType || (isBusiness ? 'small_business' : 'individual_artist');
      const res = await fetch('/api/payments/verify-upi', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          userId: activeUserId,
          amount: currentAmountToPay,
          utr: cleanRef,
          payerUpiId: payerUpiId.trim() || undefined,
          receiptUrl: receiptScreenshot || undefined,
          paymentMethod: paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI',
          creatorType: creatorCat
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to verify transaction reference.');
      }

      setPaymentState('SUCCESS');
      setObligation(data.obligation);
      setProcessing(false);

      const totalFee = data.obligation.originalAmount || (isBusiness ? 1500 : 1000);
      const paidFee = data.obligation.paidAmount || currentAmountToPay;
      const remainingFee = data.obligation.remainingAmount ?? Math.max(0, totalFee - paidFee);

      const isComplete = remainingFee === 0;
      const is6MonthPlan = selectedOption === 'earnings' || !isComplete;

      const serverPayments = data.obligation?.payments || [];
      const updatedHistory: OnboardingFeeRecovery[] = serverPayments.length > 0 
        ? serverPayments.map((p: any) => ({
            amount: p.amount,
            dateTimestamp: p.timestamp ? new Date(p.timestamp).getTime() : Date.now(),
            orderId: p.utr || p.transactionId || cleanRef,
            utr: p.utr || cleanRef,
            payerUpiId: p.payerUpiId || payerUpiId.trim() || undefined,
            receiptUrl: p.receiptUrl || receiptScreenshot || undefined,
            method: p.method || (paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI'),
            status: 'CONFIRMED',
            creatorType: creatorCat
          }))
        : [
            ...(activeUser?.onboardingFee?.recoveryHistory || []),
            {
              amount: currentAmountToPay,
              dateTimestamp: Date.now(),
              orderId: cleanRef,
              utr: cleanRef,
              payerUpiId: payerUpiId.trim() || undefined,
              receiptUrl: receiptScreenshot || undefined,
              method: paymentTab === 'bank' ? 'BANK_TRANSFER' : 'UPI',
              status: 'CONFIRMED',
              creatorType: creatorCat
            }
          ];

      const verifiedFeeDetails: OnboardingFeeDetails = {
        status: isComplete ? 'PAID' : 'PARTIALLY_PAID',
        amount: totalFee,
        recoveredAmount: paidFee,
        remainingAmount: remainingFee,
        paymentPlan: is6MonthPlan ? 'EARN_AND_PAY' : 'PAY_NOW',
        repaymentPlanStatus: is6MonthPlan ? (isComplete ? 'COMPLETED' : 'ACTIVE') : undefined,
        repaymentMethod: 'NVIEL_EARNINGS',
        repaymentTermMonths: 6,
        transactionId: data.transactionId || `upi_${cleanRef}`,
        utr: data.utr || cleanRef,
        payerUpiId: payerUpiId.trim() || undefined,
        receiptUrl: receiptScreenshot || undefined,
        hasCompletedFirstTimeOnboarding: true,
        paymentDateTimestamp: Date.now(),
        recoveryHistory: updatedHistory
      };

      if (is6MonthPlan) {
        fetch('/api/payments/onboarding/earn-and-pay', {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({ userId: activeUserId })
        }).catch(() => {});
      }

      try {
        if (db && activeUserId && auth?.currentUser?.uid === activeUserId) {
          updateDoc(doc(db, 'users', activeUserId), { 
            onboardingFee: verifiedFeeDetails,
            hasCompletedFirstTimeOnboarding: true,
            'onboardingFee.status': verifiedFeeDetails.status,
            'onboardingFee.recoveredAmount': verifiedFeeDetails.recoveredAmount,
            'onboardingFee.remainingAmount': verifiedFeeDetails.remainingAmount,
            'onboardingFee.transactionId': verifiedFeeDetails.transactionId,
            'onboardingFee.utr': verifiedFeeDetails.utr
          }).catch(() => {});
        }
      } catch (fsErr) { }

      const updatedUser = { ...activeUser, hasCompletedFirstTimeOnboarding: true, onboardingFee: verifiedFeeDetails };
      try {
        localStorage.setItem('nviel_onboarded_any', 'true');
        localStorage.setItem(`nviel_onboarded_${activeUserId}`, 'true');
        localStorage.setItem(`nviel_onboarding_${activeUserId}`, JSON.stringify(verifiedFeeDetails));
        localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
      } catch {}

      setSavedVerifiedDetails(verifiedFeeDetails);
      setPaymentState('SUCCESS');
      setProcessing(false);
      onComplete(verifiedFeeDetails);

    } catch (err: any) {
      setPaymentState('FAILED');
      setApiErrorMessage(err?.message || 'Verification failed. Please check the UTR number and retry.');
      setProcessing(false);
    }
  };

  // Razorpay Gateway Flow
  const handleRazorpayGatewayInitiate = async () => {
    setProcessing(true);
    setApiErrorMessage('');
    setPaymentState('PROCESSING');

    try {
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          amount: currentAmountToPay,
          currency: 'INR',
          requestId: `onboard_${activeUserId}`,
          bidId: 'onboarding_fee',
          orderTitle: 'NVIEL Creator Onboarding Fee',
          customerId: activeUserId,
          customerName: activeUser.name || 'Artisan Creator',
          creatorId: activeUserId,
          creatorName: (activeUser as any)?.businessName || activeUser.name || 'Artisan Creator',
          creatorType: activeCreatorType,
          receipt: `rcpt_onb_${activeUserId.slice(0, 6)}`
        })
      });

      if (!orderRes.ok) {
        throw new Error('Could not initialize transaction order on the backend ledger.');
      }

      const orderData = await orderRes.json();

      if (!orderData.success || !orderData.isLiveGateway || !orderData.keyId) {
        setApiErrorMessage('Razorpay Gateway is currently awaiting merchant credential verification. Please use Instant UPI or Bank Transfer to complete real payment immediately.');
        setPaymentState('FAILED');
        setProcessing(false);
        return;
      }

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error('Failed to load secure payment gateway library. Please check your network connection.');
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: 'INR',
        name: 'NVIEL Creator Platform',
        description: 'Creator Onboarding Contribution',
        order_id: orderData.orderId,
        prefill: {
          name: activeUser.name,
          email: activeUser.email,
          contact: activeUser.phone || ''
        },
        theme: { color: '#134e4a' },
        handler: async function (response: any) {
          setPaymentState('PROCESSING');
          setProcessing(true);
          try {
            const verifyRes = await fetch('/api/payments/verify-payment', {
              method: 'POST',
              headers: getAuthHeaders(true),
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                transaction_id: orderData.transactionId,
                isOnboarding: true,
                userId: activeUserId,
                amount: currentAmountToPay
              })
            });

            if (!verifyRes.ok) {
              throw new Error('Secure gateway signature verification failed.');
            }

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              setObligation(verifyData.obligation);
              
              const verifiedFeeDetails: OnboardingFeeDetails = {
                status: verifyData.obligation.status === 'COMPLETED' ? 'PAID' : 'PENDING',
                amount: verifyData.obligation.originalAmount || (isBusiness ? 1500 : 1000),
                recoveredAmount: verifyData.obligation.paidAmount || 0,
                remainingAmount: verifyData.obligation.remainingAmount || 0,
                paymentPlan: verifyData.obligation.paymentPlan || 'PAY_NOW',
                transactionId: orderData.transactionId,
                hasCompletedFirstTimeOnboarding: true,
                paymentDateTimestamp: Date.now()
              };
              
              try {
                if (db && activeUserId && auth?.currentUser?.uid === activeUserId) {
                  updateDoc(doc(db, 'users', activeUserId), { 
                    onboardingFee: verifiedFeeDetails,
                    hasCompletedFirstTimeOnboarding: true 
                  }).catch(() => {});
                }
              } catch (fsErr) { }

              const updatedUser = { ...activeUser, hasCompletedFirstTimeOnboarding: true, onboardingFee: verifiedFeeDetails };
              try {
                localStorage.setItem('nviel_onboarded_any', 'true');
                localStorage.setItem(`nviel_onboarded_${activeUserId}`, 'true');
                localStorage.setItem(`nviel_onboarding_${activeUserId}`, JSON.stringify(verifiedFeeDetails));
                localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
              } catch {}

              setSavedVerifiedDetails(verifiedFeeDetails);
              setPaymentState('SUCCESS');
              setProcessing(false);
              onComplete(verifiedFeeDetails);
            } else {
              setPaymentState('FAILED');
              setProcessing(false);
            }
          } catch (verifyErr: any) {
            setPaymentState('FAILED');
            setApiErrorMessage(verifyErr?.message || 'Authorization failed.');
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: function () {
            setPaymentState('CANCELLED');
            setProcessing(false);
          }
        }
      };

      const rzpObj = new (window as any).Razorpay(options);
      rzpObj.on('payment.failed', (resp: any) => {
        setPaymentState('FAILED');
        setApiErrorMessage(resp?.error?.description || 'Payment failed or declined.');
        setProcessing(false);
      });
      rzpObj.open();

    } catch (err: any) {
      setPaymentState('FAILED');
      setApiErrorMessage(err?.message || 'Failed to initialize payment gateway.');
      setProcessing(false);
    }
  };

  const handleEarnAndPayConfirm = async () => {
    setProcessing(true);
    setPaymentState(null);
    setApiErrorMessage('');
    try {
      const creatorCategory = activeCreatorType || (isBusiness ? 'small_business' : 'individual_artist');
      const res = await fetch('/api/payments/onboarding/earn-and-pay', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ 
          userId: activeUserId,
          creatorType: creatorCategory
        })
      });
      const data = await res.json();
      if (data.success) {
        setObligation(data.obligation);
        
        const totalFeeAmount = data.obligation?.originalAmount || (isBusiness ? 1500 : 1000);
        const currentPaid = data.obligation?.paidAmount || 0;
        const currentRemaining = data.obligation?.remainingAmount ?? (totalFeeAmount - currentPaid);

        const liabilityFeeDetails: OnboardingFeeDetails = {
          status: currentRemaining === 0 ? 'PAID' : 'PENDING',
          amount: totalFeeAmount,
          recoveredAmount: currentPaid,
          remainingAmount: currentRemaining,
          paymentPlan: 'EARN_AND_PAY',
          repaymentPlanStatus: 'ACTIVE',
          repaymentMethod: 'NVIEL_EARNINGS',
          repaymentTermMonths: 6,
          hasCompletedFirstTimeOnboarding: true,
          planActivatedAt: new Date().toISOString(),
          paymentDateTimestamp: Date.now()
        };

        // Real local storage update for fast instant state persistence
        try {
          localStorage.setItem('nviel_onboarded_any', 'true');
          localStorage.setItem(`nviel_onboarded_${activeUserId}`, 'true');
          localStorage.setItem(`nviel_onboarding_${activeUserId}`, JSON.stringify(liabilityFeeDetails));
          const updatedUser = {
            ...activeUser,
            hasCompletedFirstTimeOnboarding: true,
            onboardingFee: liabilityFeeDetails
          };
          localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
        } catch (storageErr) {
          console.warn('LocalStorage save notice:', storageErr);
        }
        
        try {
          if (db && activeUserId && auth?.currentUser?.uid === activeUserId) {
            updateDoc(doc(db, 'users', activeUserId), { 
              onboardingFee: liabilityFeeDetails,
              hasCompletedFirstTimeOnboarding: true
            }).catch(() => {});
          }
        } catch (fsErr) { }

        setSavedVerifiedDetails(liabilityFeeDetails);
        setPaymentState('SUCCESS');
        
        // Immediate redirect to portal!
        onComplete(liabilityFeeDetails);
      } else {
        setApiErrorMessage(data.error || 'Failed to activate Earn & Pay scheme');
        setPaymentState('FAILED');
      }
    } catch (err: any) {
      setApiErrorMessage(err.message || 'Failed to activate Earn & Pay scheme');
      setPaymentState('FAILED');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-6 sm:p-8 text-teal-900 font-medium">Loading financial ledger...</div>;
  }

  const hasConfiguredUpi = Boolean((paymentConfig.upi.upiId || '').trim());
  const upiIntentDeepLink = hasConfiguredUpi
    ? buildUpiIntentUri({
        upiId: paymentConfig.upi.upiId,
        payeeName: paymentConfig.upi.payeeName || 'NVIEL Creator Platform',
        amount: currentAmountToPay,
        note: 'NVIEL Creator Contribution',
      })
    : '#';

  return (
    <div className="flex flex-col items-center justify-center min-h-[70dvh] p-4 sm:p-6 w-full max-w-3xl mx-auto">
      <div className="bg-white dark:bg-stone-950 rounded-3xl shadow-2xl overflow-hidden border border-stone-200 dark:border-stone-800 w-full animate-in slide-in-from-bottom-4 duration-500">
        
        <div className="bg-gradient-to-r from-teal-950 via-teal-900 to-stone-900 p-6 sm:p-8 text-center relative overflow-hidden">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="absolute top-4 left-4 p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white cursor-pointer z-20 flex items-center gap-1.5 text-xs font-bold px-3 py-1.5"
              title="Back to Creator Workspace"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Hub</span>
            </button>
          )}

          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none transform translate-x-1/4 -translate-y-1/4">
            <ShieldCheck className="w-48 h-48 text-amber-300" />
          </div>
          <div className="relative z-10">
            <h1 className="text-xl sm:text-2xl font-black text-white mb-2 font-serif">
              {isBusiness ? 'Small Business Studio Fee' : 'Creator Fee'}
            </h1>
            <p className="text-teal-200 text-xs sm:text-sm font-medium">
              Official Marketplace Registration & Secure Escrow Onboarding
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-8 flex flex-col items-center">
            <div className="text-2xl sm:text-3xl font-black text-teal-950 dark:text-teal-100 font-mono tracking-tight mb-2">
              ₹{(obligation?.originalAmount || (isBusiness ? 1500 : 1000)).toLocaleString('en-IN')}
            </div>
            
            <div className="flex flex-wrap justify-center gap-4 mt-2 text-sm font-semibold text-stone-700 dark:text-stone-300">
              <span className="bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 px-3 py-1 rounded-full border border-teal-200 dark:border-teal-800">
                Paid: ₹{obligation?.paidAmount || 0}
              </span>
              <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-3 py-1 rounded-full border border-amber-200 dark:border-amber-800">
                Remaining: ₹{obligation?.remainingAmount || (isBusiness ? 1500 : 1000)}
              </span>
              <span className="bg-stone-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 px-3 py-1 rounded-full border border-stone-200 dark:border-stone-800 uppercase tracking-wider text-xs">
                Status: {obligation?.status || 'PENDING'}
              </span>
            </div>
          </div>

          {paymentState === 'FAILED' && (
            <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 rounded-2xl border border-rose-200 dark:border-rose-800 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold">Payment Error</div>
                <div className="text-xs mt-1 text-rose-700 dark:text-rose-300">{apiErrorMessage}</div>
              </div>
            </div>
          )}
          
          {paymentState === 'SUCCESS' && (
            <div className="mb-6 p-6 sm:p-8 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 rounded-3xl border-2 border-emerald-500/50 text-center space-y-4 animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-xs font-black rounded-full uppercase tracking-wider mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  {savedVerifiedDetails?.paymentPlan === 'EARN_AND_PAY' ? 'Earn & Pay Scheme Activated' : 'Payment Confirmed'}
                </div>
                <div className="text-2xl font-black font-serif">
                  {savedVerifiedDetails?.paymentPlan === 'EARN_AND_PAY' 
                    ? 'Earn & Pay Scheme Activated!' 
                    : 'Payment Verified & Settled!'}
                </div>
                <div className="text-xs text-emerald-700 dark:text-emerald-300 mt-1 max-w-md mx-auto leading-relaxed">
                  {savedVerifiedDetails?.paymentPlan === 'EARN_AND_PAY' ? (
                    <span>
                      Your Earn & Pay Scheme is officially active with <strong>₹0 upfront payment required today</strong>! 
                      The onboarding fee of <strong className="font-mono">₹{(savedVerifiedDetails?.remainingAmount ?? (isBusiness ? 1500 : 1000)).toLocaleString('en-IN')}</strong> will be recovered from your future incoming customer orders (if not paid within 3 months).
                    </span>
                  ) : savedVerifiedDetails?.status === 'PAID' ? (
                    <span> Your creator account has been activated with <strong>100% PAID</strong> status in the platform ledger.</span>
                  ) : (
                    <span> Your installment payment has been recorded. 3-month installment schedule is active with remaining balance of <strong className="font-mono">₹{savedVerifiedDetails?.remainingAmount || 0}</strong>.</span>
                  )}
                </div>
              </div>

              {savedVerifiedDetails?.utr && (
                <div className="bg-white dark:bg-stone-900 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-left space-y-1 font-mono text-xs max-w-md mx-auto">
                  <div className="flex justify-between text-stone-500 dark:text-stone-400 text-[11px]">
                    <span>Transaction UTR:</span>
                    <span className="font-bold text-stone-900 dark:text-stone-100">{savedVerifiedDetails.utr}</span>
                  </div>
                  <div className="flex justify-between text-stone-500 dark:text-stone-400 text-[11px]">
                    <span>Ledger Status:</span>
                    <span className="text-emerald-600 font-bold">VERIFIED_SUCCESS</span>
                  </div>
                </div>
              )}

              {/* Countdown Progress */}
              <div className="pt-2 max-w-md mx-auto space-y-3">
                <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 font-semibold px-1">
                  <span>Redirecting to {isBusiness ? 'Small Business Studio' : 'Creator Portal'}...</span>
                  <span className="font-mono font-bold bg-emerald-200 dark:bg-emerald-900 px-2 py-0.5 rounded-full text-[11px]">
                    {autoCloseCountdown !== null ? `${autoCloseCountdown}s` : '1s'}
                  </span>
                </div>

                <div className="w-full bg-emerald-200/60 dark:bg-emerald-900/60 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="bg-emerald-600 h-full transition-all duration-1000 ease-linear rounded-full"
                    style={{ width: `${((autoCloseCountdown ?? 2) / 2) * 100}%` }}
                  />
                </div>

                <button
                  onClick={() => savedVerifiedDetails && onComplete(savedVerifiedDetails)}
                  className="w-full py-3.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-2xl font-black text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  <span>Enter {isBusiness ? 'Small Business Studio' : 'Creator Portal'} Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!selectedOption ? (
            <>
              <h3 className="text-sm font-black text-stone-900 dark:text-stone-100 uppercase tracking-wider mb-4 text-center">
                Select Your Onboarding Option:
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <button 
                  onClick={() => setSelectedOption('today')} 
                  className="p-5 rounded-2xl border-2 border-stone-200 dark:border-stone-800 hover:border-teal-600 text-left group transition-all duration-200 hover:shadow-md bg-stone-50/50 dark:bg-stone-900/40 cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <DollarSign className="w-8 h-8 text-teal-700 mb-3 group-hover:scale-110 transition-transform" />
                    <h4 className="font-bold text-stone-900 dark:text-stone-100 mb-1">Pay Full Fee Now</h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                      Pay ₹{(obligation?.remainingAmount || (isBusiness ? 1500 : 1000)).toLocaleString('en-IN')} immediately via UPI, Netbanking, or Cards.
                    </p>
                  </div>
                  <div className="mt-4 text-xs font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1">
                    Pay full fee &rarr;
                  </div>
                </button>

                <button 
                  onClick={() => setSelectedOption('partial')} 
                  className="p-5 rounded-2xl border-2 border-stone-200 dark:border-stone-800 hover:border-teal-600 text-left group transition-all duration-200 hover:shadow-md bg-stone-50/50 dark:bg-stone-900/40 cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <CreditCard className="w-8 h-8 text-teal-700 mb-3 group-hover:scale-110 transition-transform" />
                    <h4 className="font-bold text-stone-900 dark:text-stone-100 mb-1">Pay Installment (3 Months)</h4>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                      Make an installment payment today and clear the rest within 3 months.
                    </p>
                  </div>
                  <div className="mt-4 text-xs font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1">
                    Pay custom installment &rarr;
                  </div>
                </button>

                {/* Earn & Pay Option: Directly Activates and Redirects to Portal with ₹0 Today */}
                <button 
                  onClick={() => handleEarnAndPayConfirm()} 
                  disabled={processing}
                  className="p-5 rounded-2xl border-2 border-teal-600 bg-gradient-to-br from-teal-50/90 to-emerald-50/70 dark:from-teal-950/60 dark:to-emerald-950/40 hover:border-teal-700 text-left group transition-all duration-200 hover:shadow-xl relative overflow-hidden cursor-pointer flex flex-col justify-between ring-2 ring-teal-500/20"
                >
                  <div className="absolute top-3 right-3 bg-teal-800 dark:bg-teal-600 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                    ₹0 Today • Recommended
                  </div>
                  <div>
                    <CalendarClock className="w-8 h-8 text-teal-700 dark:text-teal-300 mb-3 group-hover:scale-110 transition-transform" />
                    <h4 className="font-bold text-teal-950 dark:text-teal-100 mb-1 text-base">
                      Earn & Pay (6 Month Scheme)
                    </h4>
                    <p className="text-xs text-teal-900/85 dark:text-teal-300 leading-relaxed">
                      <strong>₹0 to pay right now.</strong> Start taking customer orders immediately. If not paid within 3 months, the onboarding fee of ₹{(obligation?.remainingAmount || (isBusiness ? 1500 : 1000)).toLocaleString('en-IN')} is automatically deducted from your earnings over a 6-month scheme.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-teal-200/80 dark:border-teal-800/80 flex items-center justify-between">
                    <span className="text-xs font-black text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                      {processing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Activating Portal...
                        </>
                      ) : (
                        <>
                          Activate & Enter Portal <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                        </>
                      )}
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-teal-100 dark:bg-teal-900/70 text-teal-950 dark:text-teal-200 px-2 py-0.5 rounded-md">
                      ₹0 Today
                    </span>
                  </div>
                </button>
              </div>
            </>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-stone-200 dark:border-stone-800">
                <button 
                  onClick={() => { setSelectedOption(null); setPaymentState(null); }} 
                  className="flex items-center text-sm font-bold text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" /> Back to Options
                </button>
                <div className="text-sm font-mono font-bold text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 px-3 py-1 rounded-xl">
                  {selectedOption === 'earnings' ? 'Earn & Pay Scheme: ₹0 Due Today' : `Amount: ₹${currentAmountToPay}`}
                </div>
              </div>

              {/* REAL PAYMENT METHODS DISPLAY FOR ALL OPTIONS */}
              <div className="space-y-4 sm:space-y-6">
                {selectedOption === 'earnings' && (
                  <div className="bg-teal-50/90 dark:bg-teal-950/40 p-5 sm:p-6 rounded-2xl border-2 border-teal-500/40 space-y-5">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-teal-100 dark:bg-teal-900/60 rounded-xl text-teal-800 dark:text-teal-300 shrink-0 mt-0.5">
                        <CalendarClock className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-black text-teal-950 dark:text-teal-100 text-base">
                          Earn & Pay Scheme for {isBusiness ? 'Small Businesses' : 'Individual Creators'}
                        </h4>
                        <p className="text-xs text-teal-900/90 dark:text-teal-300 leading-relaxed mt-1">
                          <strong>₹0 required right now!</strong> Tap below to activate your Earn & Pay Scheme and enter the {isBusiness ? 'Small Business Studio' : 'Creator Portal'} immediately. The onboarding fee of ₹{(obligation?.remainingAmount || (isBusiness ? 1500 : 1000)).toLocaleString('en-IN')} will be recovered automatically from your future customer orders on NVIEL (if not paid manually within 3 months).
                        </p>
                      </div>
                    </div>

                    {/* Primary Instant Activation Button - DIRECT PORTAL ENTRY */}
                    <button
                      type="button"
                      onClick={() => handleEarnAndPayConfirm()}
                      disabled={processing}
                      className="w-full py-4 px-5 bg-gradient-to-r from-teal-800 to-teal-900 hover:from-teal-700 hover:to-teal-800 text-white font-black rounded-2xl shadow-lg transition-all flex items-center justify-center gap-3 cursor-pointer text-sm sm:text-base border border-teal-600/30 active:scale-98"
                    >
                      {processing ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Activating Plan & Entering Portal...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          <span>Activate Earn & Pay Scheme with ₹0 Today & Enter Portal Now</span>
                          <ArrowRight className="w-5 h-5" />
                        </>
                      )}
                    </button>

                    {/* Optional voluntary advance toggle */}
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setWantsVoluntaryAdvance(!wantsVoluntaryAdvance)}
                        className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {wantsVoluntaryAdvance 
                          ? '✕ Hide voluntary advance payment (proceed with ₹0)' 
                          : 'Want to pay an optional advance deposit today? (Optional, not required)'}
                      </button>
                    </div>

                    {wantsVoluntaryAdvance && (
                      <div className="p-4 bg-white dark:bg-stone-900 rounded-xl border border-teal-200 dark:border-teal-800/60 space-y-3">
                        <label className="block text-[11px] font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider">
                          Choose Optional Advance Deposit:
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => { setEarningsInstallment(defaultMonthlyInstallment); setCustomEarningsInput(String(defaultMonthlyInstallment)); }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              earningsInstallment === defaultMonthlyInstallment
                                ? 'border-teal-600 bg-teal-50/50 dark:bg-stone-800 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                                : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            <div className="text-[10px] text-stone-500 uppercase">1st Month</div>
                            <div className="text-sm font-mono font-black">₹{defaultMonthlyInstallment}</div>
                          </button>

                          {remainingObligation >= twoMonthsInstallment && (
                            <button
                              type="button"
                              onClick={() => { setEarningsInstallment(twoMonthsInstallment); setCustomEarningsInput(String(twoMonthsInstallment)); }}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                earningsInstallment === twoMonthsInstallment
                                  ? 'border-teal-600 bg-teal-50/50 dark:bg-stone-800 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                                  : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              <div className="text-[10px] text-stone-500 uppercase">2 Months Advance</div>
                              <div className="text-sm font-mono font-black">₹{twoMonthsInstallment}</div>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => { setEarningsInstallment(remainingObligation); setCustomEarningsInput(String(remainingObligation)); }}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              earningsInstallment === remainingObligation
                                ? 'border-teal-600 bg-teal-50/50 dark:bg-stone-800 text-teal-950 dark:text-teal-200 font-bold shadow-xs'
                                : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            <div className="text-[10px] text-stone-500 uppercase">Clear Balance</div>
                            <div className="text-sm font-mono font-black">₹{remainingObligation}</div>
                          </button>

                          <div className="p-2 border border-stone-200 dark:border-stone-800 rounded-xl bg-stone-50 dark:bg-stone-950">
                            <label className="text-[10px] text-stone-500 uppercase block font-bold">Custom (₹)</label>
                            <input
                              type="number"
                              min="10"
                              max={remainingObligation}
                              value={customEarningsInput}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomEarningsInput(val);
                                const num = Number(val);
                                if (!isNaN(num) && num > 0) {
                                  setEarningsInstallment(Math.min(remainingObligation, num));
                                }
                              }}
                              className="w-full bg-transparent font-mono font-black text-xs outline-none text-teal-950 dark:text-teal-200"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selectedOption === 'partial' && (
                  <div className="bg-stone-50 dark:bg-stone-900 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 max-w-sm mx-auto mb-6">
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider mb-2">
                      Customize Partial Amount (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-500 font-bold">₹</span>
                      <input 
                        type="number" 
                        value={partialAmount}
                        onChange={(e) => setPartialAmount(e.target.value)}
                        className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-xl pl-8 pr-4 py-2.5 font-mono font-bold text-teal-950 dark:text-teal-100 outline-none focus:border-teal-600"
                        placeholder="e.g. 500"
                        min="1"
                        max={obligation?.remainingAmount || 1000}
                      />
                    </div>
                  </div>
                )}

                {/* Show Payment Methods ONLY for direct payment or if user opted into voluntary advance */}
                {(selectedOption !== 'earnings' || wantsVoluntaryAdvance) && (
                  <div>
                    {/* Payment Method Selector Tabs */}
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-3 text-center">
                        Choose Your Real-Time Payment Method:
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:gap-3 p-1.5 bg-stone-100 dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 mb-6">
                        <button
                          onClick={() => setPaymentTab('upi')}
                          className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-3 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            paymentTab === 'upi'
                              ? 'bg-white dark:bg-stone-800 text-teal-900 dark:text-teal-200 shadow-sm border border-stone-200/60 dark:border-stone-700'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                          }`}
                        >
                          <QrCode className="w-4 h-4 text-teal-600" />
                          <span>Instant UPI</span>
                          <span className="hidden sm:inline text-[10px] bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 px-1.5 py-0.5 rounded font-mono">Instant</span>
                        </button>

                        <button
                          onClick={() => setPaymentTab('card')}
                          className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-3 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            paymentTab === 'card'
                              ? 'bg-white dark:bg-stone-800 text-teal-900 dark:text-teal-200 shadow-sm border border-stone-200/60 dark:border-stone-700'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                          }`}
                        >
                          <CreditCard className="w-4 h-4 text-teal-600" />
                          <span>Cards & Netbanking</span>
                        </button>

                        <button
                          onClick={() => setPaymentTab('bank')}
                          className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-3 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            paymentTab === 'bank'
                              ? 'bg-white dark:bg-stone-800 text-teal-900 dark:text-teal-200 shadow-sm border border-stone-200/60 dark:border-stone-700'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                          }`}
                        >
                          <Building2 className="w-4 h-4 text-teal-600" />
                          <span>Bank Transfer</span>
                        </button>
                      </div>
                    </div>

                  {/* TAB 1: INSTANT UPI (PROMINENT 1-CLICK ACTION, QUICK APP LAUNCHERS, QR CODE) */}
                  {paymentTab === 'upi' && (
                    <div className="bg-stone-50 dark:bg-stone-900/60 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 animate-in fade-in-50 duration-300 space-y-5">
                      {hasConfiguredUpi ? (
                        <>
                          {/* 1. MASTER PROMINENT INSTANT UPI BUTTON */}
                          <div className="space-y-2.5">
                            <a
                              href={upiIntentDeepLink}
                              className="w-full py-4 px-5 bg-gradient-to-r from-teal-900 via-teal-800 to-teal-950 hover:from-teal-800 hover:to-teal-900 text-white rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-3 shadow-md shadow-teal-950/20 active:scale-[0.98] transition-all border border-teal-700/50 cursor-pointer"
                            >
                              <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
                              <span>Pay ₹{currentAmountToPay} Instantly with Any UPI App</span>
                              <ExternalLink className="w-4 h-4 text-teal-300 ml-auto" />
                            </a>

                            {/* 2. DIRECT APP LAUNCHERS (Standard NPCI upi://pay intent) */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {[
                                { label: 'Google Pay', dot: 'bg-blue-500', hover: 'hover:border-teal-600' },
                                { label: 'PhonePe', dot: 'bg-purple-600', hover: 'hover:border-purple-600' },
                                { label: 'Paytm', dot: 'bg-cyan-600', hover: 'hover:border-cyan-600' },
                                { label: 'BHIM / Cred', dot: 'bg-emerald-600', hover: 'hover:border-emerald-600' },
                              ].map((app) => (
                                <a
                                  key={app.label}
                                  href={upiIntentDeepLink}
                                  className={`flex items-center justify-center gap-2 p-2.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 ${app.hover} rounded-xl font-bold text-xs text-stone-800 dark:text-stone-200 shadow-xs transition-all hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer active:scale-95`}
                                >
                                  <span className={`w-2.5 h-2.5 rounded-full ${app.dot} shrink-0`} />
                                  <span>{app.label}</span>
                                </a>
                              ))}
                            </div>
                          </div>

                          {/* 3. QR CODE & PAYEE DETAILS */}
                          <div className="flex flex-col md:flex-row items-center gap-6 pt-2">
                            {/* QR Code Container */}
                            <div className="flex flex-col items-center shrink-0">
                              <div className="p-3 bg-white rounded-2xl shadow-md border-2 border-teal-600/30">
                                {qrCodeDataUrl ? (
                                  <img src={qrCodeDataUrl} alt={`UPI QR Code for ₹${currentAmountToPay}`} className="w-44 h-44 sm:w-48 sm:h-48 rounded-xl object-contain" />
                                ) : (
                                  <div className="w-44 h-44 flex items-center justify-center text-xs text-stone-400 font-mono">Generating QR...</div>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold text-stone-500 mt-2 flex items-center gap-1">
                                <Lock className="w-3 h-3 text-teal-600" /> Scan with any UPI App
                              </span>
                            </div>

                            {/* UPI Details & Actions */}
                            <div className="flex-1 w-full space-y-3">
                              <div>
                                <span className="text-xs uppercase font-black tracking-wider text-teal-800 dark:text-teal-300 block mb-1">
                                  Official UPI Payee
                                </span>
                                <div className="text-base font-bold text-stone-900 dark:text-stone-100">
                                  {paymentConfig.upi.payeeName || 'NVIEL Creator Platform'}
                                </div>
                              </div>

                              <div className="bg-white dark:bg-stone-950 p-3 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                                <div>
                                  <div className="text-[10px] uppercase font-bold text-stone-400">UPI ID / VPA</div>
                                  <div className="font-mono font-bold text-teal-950 dark:text-teal-200 text-sm">
                                    {paymentConfig.upi.upiId}
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleCopy(paymentConfig.upi.upiId, 'upi')}
                                  className="px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-teal-50 text-teal-900 dark:text-teal-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-stone-200 dark:border-stone-700 cursor-pointer"
                                >
                                  {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                  {copiedUpi ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                              <div className="text-[11px] text-stone-500 leading-tight">
                                Supported: Google Pay, PhonePe, Paytm, BHIM, Cred, Amazon Pay, Any Bank UPI.
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs text-amber-900 dark:text-amber-200 font-semibold">
                          Official UPI settlement VPA is not configured on the server yet. Please use Bank Transfer or Online Gateway, or contact the Founder admin to configure the receiving VPA.
                        </div>
                      )}

                      {/* Step 2: UTR Reference Submission */}
                      <div className="mt-6 pt-6 border-t border-stone-200 dark:border-stone-800">
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-xs font-black uppercase tracking-wider text-stone-800 dark:text-stone-200">
                            Step 2: Enter 12-Digit Transaction Reference (UTR) *
                          </div>
                          <span className="text-[10px] font-mono text-stone-400">
                            {utrNumber.trim().length}/12 digits
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mb-3">
                          After making the ₹{currentAmountToPay} payment in your UPI app, enter the 12-digit UPI Reference / UTR Number from your receipt to verify and activate your account.
                        </p>

                        <div className="space-y-3">
                          <div>
                            <input
                              type="text"
                              required
                              value={utrNumber}
                              maxLength={24}
                              onChange={(e) => setUtrNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                              placeholder="e.g. 423819284920 (12-digit UTR)"
                              className={`w-full bg-white dark:bg-stone-950 border rounded-xl px-4 py-3 font-mono font-bold tracking-wider text-stone-900 dark:text-stone-100 outline-none text-sm transition-all ${
                                validateUtrFormat(utrNumber).valid
                                  ? 'border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 bg-emerald-50/20'
                                  : 'border-stone-300 dark:border-stone-700 focus:border-teal-600'
                              }`}
                            />
                            <div className="flex items-center justify-end pt-1.5 px-1">
                              {validateUtrFormat(utrNumber).valid ? (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valid UTR
                                </span>
                              ) : (
                                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                                  * 10–24 character UTR is required
                                </span>
                              )}
                            </div>
                          </div>

                          <input
                            type="text"
                            value={payerUpiId}
                            onChange={(e) => setPayerUpiId(e.target.value)}
                            placeholder="Your UPI ID (Optional: e.g. yourname@upi)"
                            className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-xl px-4 py-2.5 font-mono text-stone-700 dark:text-stone-300 outline-none focus:border-teal-600 text-xs"
                          />

                          {/* Screenshot Upload Input */}
                          <div className="bg-stone-50 dark:bg-stone-900 border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-3">
                            <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                              <span className="flex items-center gap-1.5">
                                <Camera className="w-4 h-4 text-teal-600" />
                                <span>Attach Payment Screenshot / Receipt (Optional)</span>
                              </span>
                              {receiptScreenshot && (
                                <button
                                  onClick={() => setReceiptScreenshot('')}
                                  className="text-red-500 hover:text-red-600 text-[11px] font-bold"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                            {receiptScreenshot ? (
                              <div className="relative group rounded-lg overflow-hidden border border-stone-200 dark:border-stone-800 max-h-36 flex items-center justify-center bg-black">
                                <img src={receiptScreenshot} alt="Payment Receipt" className="object-contain max-h-36 w-full" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <span className="text-white text-xs font-bold bg-stone-900/80 px-2.5 py-1 rounded-md">Screenshot Attached</span>
                                </div>
                              </div>
                            ) : (
                              <label className="flex items-center justify-center gap-2 py-2 px-3 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg cursor-pointer hover:border-teal-500 transition-colors text-xs font-medium text-stone-600 dark:text-stone-400">
                                <Upload className="w-3.5 h-3.5 text-teal-600" />
                                <span>Choose Image (PNG/JPG up to 5MB)</span>
                                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                              </label>
                            )}
                          </div>

                          <button
                            onClick={handleVerifyUtrPayment}
                            disabled={processing || !validateUtrFormat(utrNumber).valid}
                            className="w-full py-3.5 bg-teal-700 hover:bg-teal-800 disabled:bg-stone-300 dark:disabled:bg-stone-800 text-white disabled:text-stone-500 font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors shadow cursor-pointer disabled:cursor-not-allowed"
                          >
                            {processing ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-amber-300" />
                            )}
                            <span>
                              {processing
                                ? 'Verifying with Platform Ledger...'
                                : !validateUtrFormat(utrNumber).valid
                                ? 'Enter 12-Digit UTR to Complete Payment'
                                : 'Verify UTR & Activate Onboarding'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Payment History Log */}
                      <OnboardingPaymentHistory 
                        feeDetails={activeUser?.onboardingFee}
                        creatorType={activeCreatorType || (isBusiness ? 'small_business' : 'individual_artist')}
                        userName={activeUser?.name}
                        userEmail={activeUser?.email}
                        className="mt-6"
                      />
                    </div>
                  )}

                  {/* TAB 2: CARDS & NETBANKING (ONLINE GATEWAY) */}
                  {paymentTab === 'card' && (
                    <div className="bg-stone-50 dark:bg-stone-900/60 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 text-center space-y-4 animate-in fade-in-50 duration-300">
                      <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 flex items-center justify-center mx-auto">
                        <CreditCard className="w-6 h-6" />
                      </div>
                      
                      <h4 className="font-bold text-stone-900 dark:text-stone-100 text-lg">
                        Credit & Debit Cards / Netbanking
                      </h4>
                      
                      <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                        Pay ₹{currentAmountToPay} securely using Visa, MasterCard, RuPay, or 50+ Netbanking options via certified online payment gateway.
                      </p>

                      {paymentConfig.razorpay.isConfigured ? (
                        <div className="pt-2">
                          <button
                            onClick={handleRazorpayGatewayInitiate}
                            disabled={processing}
                            className="px-8 py-3.5 bg-teal-900 hover:bg-teal-950 text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 mx-auto shadow-md"
                          >
                            {processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                            <span>Pay ₹{currentAmountToPay} via Online Gateway</span>
                          </button>
                        </div>
                      ) : (
                        <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl text-left max-w-lg mx-auto">
                          <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                Razorpay Merchant Verification Pending
                              </div>
                              <div className="text-xs text-amber-800 dark:text-amber-300 mt-1 leading-relaxed">
                                Your Razorpay merchant credentials and website link verification are currently being verified by Razorpay. To complete your real payment immediately without waiting, please switch to the <strong>Instant UPI</strong> tab above.
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: DIRECT BANK TRANSFER (IMPS / NEFT) */}
                  {paymentTab === 'bank' && (
                    <div className="bg-stone-50 dark:bg-stone-900/60 p-6 rounded-3xl border border-stone-200 dark:border-stone-800 space-y-4 animate-in fade-in-50 duration-300">
                      <div className="flex items-center gap-3 pb-3 border-b border-stone-200 dark:border-stone-800">
                        <Building2 className="w-6 h-6 text-teal-700" />
                        <div>
                          <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                            Direct Bank Transfer (IMPS / NEFT / RTGS)
                          </h4>
                          <span className="text-[11px] text-stone-500">Official Settlement Bank Account</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-white dark:bg-stone-950 p-3 rounded-2xl border border-stone-200 dark:border-stone-800">
                          <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">Bank Name</span>
                          <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm">
                            {paymentConfig.bankTransfer.bankName || 'Not configured'}
                          </span>
                        </div>

                        <div className="bg-white dark:bg-stone-950 p-3 rounded-2xl border border-stone-200 dark:border-stone-800">
                          <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">Beneficiary Name</span>
                          <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm line-clamp-2 block">
                            {paymentConfig.bankTransfer.accountHolder || 'Not configured'}
                          </span>
                        </div>

                        <div className="bg-white dark:bg-stone-950 p-3 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">Account Number</span>
                            <span className="font-mono font-bold text-teal-950 dark:text-teal-200 text-sm">
                              {paymentConfig.bankTransfer.accountNumber || 'Not configured'}
                            </span>
                          </div>
                          {paymentConfig.bankTransfer.accountNumber && (
                            <button
                              onClick={() => handleCopy(paymentConfig.bankTransfer.accountNumber, 'account')}
                              className="p-2 text-stone-500 hover:text-teal-700 rounded-lg hover:bg-stone-50"
                            >
                              {copiedAccount ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            </button>
                          )}
                        </div>

                        <div className="bg-white dark:bg-stone-950 p-3 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">IFSC Code</span>
                            <span className="font-mono font-bold text-teal-950 dark:text-teal-200 text-sm">
                              {paymentConfig.bankTransfer.ifsc || 'Not configured'}
                            </span>
                          </div>
                          {paymentConfig.bankTransfer.ifsc && (
                            <button
                              onClick={() => handleCopy(paymentConfig.bankTransfer.ifsc, 'ifsc')}
                              className="p-2 text-stone-500 hover:text-teal-700 rounded-lg hover:bg-stone-50"
                            >
                              {copiedIfsc ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bank IMPS UTR Entry */}
                      <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-black uppercase tracking-wider text-stone-800 dark:text-stone-200">
                            Enter Bank Transfer Reference (UTR / IMPS Ref) *
                          </div>
                          <span className="text-[10px] font-mono text-stone-400">
                            {utrNumber.trim().length}/12 digits
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <input
                            type="text"
                            required
                            value={utrNumber}
                            maxLength={24}
                            onChange={(e) => setUtrNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                            placeholder="e.g. 423819284920 (Bank UTR)"
                            className="flex-1 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-xl px-4 py-3 font-mono font-bold text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600 text-sm"
                          />
                          <button
                            onClick={handleVerifyUtrPayment}
                            disabled={processing || !validateUtrFormat(utrNumber).valid}
                            className="px-6 py-3 bg-teal-700 hover:bg-teal-800 disabled:bg-stone-300 dark:disabled:bg-stone-800 text-white disabled:text-stone-500 font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors shrink-0 shadow cursor-pointer disabled:cursor-not-allowed"
                          >
                            {processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            <span>{processing ? 'Verifying...' : !validateUtrFormat(utrNumber).valid ? 'Enter UTR' : 'Submit Transfer'}</span>
                          </button>
                        </div>
                        <div className="flex items-center justify-end pt-1">
                          {!validateUtrFormat(utrNumber).valid && (
                            <span className="text-[11px] text-amber-600 font-medium">
                              * 10–24 character Bank UTR required
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  </div>
);
};
