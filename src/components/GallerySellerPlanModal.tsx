import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  QrCode,
  Building2,
  Copy,
  Check,
  Clock,
  Zap,
  ArrowRight,
  RefreshCw,
  PlusCircle,
  Tag,
  Palette,
  Award,
  Store,
  Calendar,
  Lock,
  Download,
  ExternalLink
} from 'lucide-react';
import QRCode from 'qrcode';
import { GallerySellerSubscription } from '../types';
import {
  GALLERY_PASS_FEE,
  GALLERY_PASS_DAYS,
  GALLERY_FREE_TRIAL_DAYS,
  GALLERY_FREE_TRIAL_MAX_PRODUCTS,
  GALLERY_SINGLE_LISTING_FEE,
  getGallerySubscription,
  saveGallerySubscription,
  activateFreeTrial,
  purchase100DayPass,
  purchaseSingleListing,
  checkPostingEligibility
} from '../utils/gallerySubscription';
import { useLanguage } from '../utils/LanguageContext';
import { getActiveSessionToken } from '../lib/sessionManager';
import { appToast } from '../utils/appDialogs';
import { loadRazorpayScript, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';

interface GallerySellerPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCreator?: any;
  currentUser?: any;
  onPlanActivated?: (sub: GallerySellerSubscription) => void;
  onProceedToPost?: () => void;
  noticeMessage?: string;
  initialSelectedPlan?: 'pass_100_days' | 'free_trial' | 'single_listing';
}

export const GallerySellerPlanModal: React.FC<GallerySellerPlanModalProps> = ({
  isOpen,
  onClose,
  currentCreator,
  currentUser,
  onPlanActivated,
  onProceedToPost,
  noticeMessage,
  initialSelectedPlan = 'pass_100_days'
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const creatorId = currentCreator?.id || currentUser?.id || '';
  const creatorName = currentCreator?.name || currentUser?.businessName || currentUser?.name || '';
  const creatorType = currentCreator?.creatorType || (currentUser?.businessName ? 'small_business_studio' : 'individual_artist');
  const businessName = currentCreator?.businessName || currentUser?.businessName;

  const [subscription, setSubscription] = useState<GallerySellerSubscription>(() =>
    getGallerySubscription(creatorId, creatorName, creatorType)
  );

  const [activeTab, setActiveTab] = useState<'plans' | 'checkout' | 'success' | 'history'>('plans');
  const [selectedPlanForPayment, setSelectedPlanForPayment] = useState<'pass_100_days' | 'single_listing'>(
    initialSelectedPlan === 'single_listing' ? 'single_listing' : 'pass_100_days'
  );

  // Payment Form States
  const [paymentMethod, setPaymentMethod] = useState<'upi_qr' | 'upi_apps' | 'card' | 'netbanking'>('upi_qr');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [selectedBank, setSelectedBank] = useState<string>('HDFC Bank');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string>('');
  const [successTxn, setSuccessTxn] = useState<any | null>(null);
  const [razorpayConfigured, setRazorpayConfigured] = useState<boolean>(false);
  const [razorpayKeyId, setRazorpayKeyId] = useState<string | null>(null);
  const [upiConfig, setUpiConfig] = useState<{ active: boolean; upiId: string; payeeName: string }>({
    active: false,
    upiId: '',
    payeeName: 'NVIEL Creator Platform'
  });

  // Sync subscription & payment gateway configuration on mount and changes
  useEffect(() => {
    const sub = getGallerySubscription(creatorId, creatorName, creatorType);
    setSubscription(sub);
    if (!isOpen) return;
    const token = getActiveSessionToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }
    fetch('/api/payments/public-methods', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setRazorpayConfigured(Boolean(d.razorpay?.isConfigured));
          setRazorpayKeyId(d.razorpay?.keyId || null);
          if (d.upi) {
            setUpiConfig({
              active: Boolean(d.upi.active),
              upiId: (d.upi.upiId || '').trim(),
              payeeName: d.upi.payeeName || 'NVIEL Creator Platform'
            });
          }
        }
      })
      .catch(() => {});
  }, [creatorId, creatorName, creatorType, isOpen]);

  // Generate real UPI QR Code from server payment configuration
  useEffect(() => {
    if (activeTab === 'checkout' && paymentMethod === 'upi_qr') {
      const upiId = (upiConfig.upiId || '').trim();
      if (!upiId) {
        setUpiQrDataUrl('');
        return;
      }
      const amount = selectedPlanForPayment === 'pass_100_days' ? GALLERY_PASS_FEE : GALLERY_SINGLE_LISTING_FEE;
      const note = selectedPlanForPayment === 'pass_100_days' ? 'Nviel_Gallery_100D_Pass' : 'Nviel_Gallery_Single_Listing';
      const payeeName = upiConfig.payeeName || 'NVIEL Creator Platform';
      const upiUrl = buildUpiIntentUri({
        upiId,
        payeeName,
        amount,
        note: `${note}_${(creatorId || 'SELLER').substring(0, 8)}`
      });

      QRCode.toDataURL(upiUrl, { width: 220, margin: 1, color: { dark: '#042f2e', light: '#ffffff' } })
        .then((url) => setUpiQrDataUrl(url))
        .catch((err) => console.warn('QR Code generation error:', err));
    }
  }, [activeTab, paymentMethod, selectedPlanForPayment, creatorId, upiConfig]);

  if (!isOpen) return null;

  const eligibility = checkPostingEligibility(subscription);
  const isPassActive = subscription.plan === 'pass_100_days' && subscription.status === 'active';
  const isTrialActive = subscription.plan === 'free_trial' && subscription.status === 'active';

  // Format dates
  const formatEpoch = (ms?: number) => {
    if (!ms) return '-';
    return new Date(ms).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  // 1. Activate Free Trial
  const handleActivateFreeTrial = () => {
    if (subscription.hasUsedFreeTrial) {
      appToast.warning(
        isHi
          ? 'निःशुल्क परीक्षण (Free Trial) पहले ही उपयोग किया जा चुका है। नई कलाकृति के लिए कृपया ₹1,000 का 100 दिनों का पास लें।'
          : 'Free trial has already been utilized. Please activate the ₹1,000 (100-Day) Pass to post ready-made artwork.'
      );
      return;
    }

    const updated = activateFreeTrial(creatorId, creatorName, creatorType, businessName);
    setSubscription(updated);
    if (onPlanActivated) onPlanActivated(updated);

    appToast.success(
      isHi
        ? '🎉 10 दिनों का निःशुल्क परीक्षण सक्रिय हो गया है! आप 1 उत्पाद 10 दिनों के लिए निःशुल्क गैलरी में पोस्ट कर सकते हैं।'
        : '🎉 10-Day Free Trial Activated! You can now post 1 ready-made product into the Art Gallery for 10 free days.'
    );

    if (onProceedToPost) {
      onProceedToPost();
      onClose();
    } else {
      setActiveTab('plans');
    }
  };

  // 2. Open Checkout for 100-Day Pass or Single Listing
  const handleStartCheckout = (plan: 'pass_100_days' | 'single_listing') => {
    setSelectedPlanForPayment(plan);
    setPaymentError('');
    setUtrNumber('');
    setActiveTab('checkout');
  };

  // 3. Confirm Real Payment via Server Verification
  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');

    const token = getActiveSessionToken();
    if (!token || !creatorId) {
      setPaymentError(isHi ? 'कृपया भुगतान से पहले साइन इन करें।' : 'Please sign in with your creator account before completing payment.');
      return;
    }

    const feeAmount = selectedPlanForPayment === 'pass_100_days' ? GALLERY_PASS_FEE : GALLERY_SINGLE_LISTING_FEE;
    const mappedCreatorType = creatorType === 'small_business_studio' ? 'small_business' : 'individual_artist';
    const mappedPlanType = selectedPlanForPayment === 'pass_100_days' ? 'gallery_pass' : 'gallery_single_listing';
    const authHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-nviel-session-token': token
    };

    if (paymentMethod !== 'upi_qr') {
      if (!razorpayConfigured) {
        setPaymentError(
          isHi
            ? 'ऑनलाइन कार्ड/नेटबैंकिंग गेटवे सक्रिय नहीं है। कृपया UPI QR और वैध UTR नंबर से भुगतान करें।'
            : 'Online Card and NetBanking checkout require live Razorpay merchant credentials. Please pay via UPI QR + verified UTR.'
        );
        return;
      }

      setIsProcessing(true);
      try {
        const orderRes = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            amount: feeAmount,
            currency: 'INR',
            requestId: `gallery_${selectedPlanForPayment}_${creatorId}`,
            bidId: selectedPlanForPayment === 'pass_100_days' ? 'gallery_pass_100_days' : 'gallery_single_listing',
            orderTitle: selectedPlanForPayment === 'pass_100_days' ? 'Art Gallery 100-Day Pass' : 'Art Gallery Single Listing',
            customerId: creatorId,
            customerName: creatorName || 'Creator',
            creatorId,
            creatorName: creatorName || 'Creator',
            creatorType: mappedCreatorType,
            receipt: `rcpt_gal_${creatorId.slice(0, 8)}`
          })
        });

        const orderData = await orderRes.json().catch(() => ({}));
        if (!orderRes.ok || !orderData?.orderId || !orderData?.isLiveGateway || !(orderData?.keyId || razorpayKeyId)) {
          throw new Error(orderData?.error || 'Live Razorpay order could not be initialized on the server.');
        }

        const sdkReady = await loadRazorpayScript();
        if (!sdkReady || typeof (window as any).Razorpay !== 'function') {
          throw new Error('Failed to load Razorpay Checkout SDK. Please use UPI QR + UTR instead.');
        }

        const rzp = new (window as any).Razorpay({
          key: orderData.keyId || razorpayKeyId,
          amount: orderData.amountPaise || feeAmount * 100,
          currency: orderData.currency || 'INR',
          name: 'NVIEL Art Gallery',
          description: selectedPlanForPayment === 'pass_100_days' ? '100-Day Gallery Seller Pass' : 'Single Artwork Listing Fee',
          order_id: orderData.orderId,
          prefill: {
            name: creatorName || currentUser?.name || '',
            email: currentUser?.email || '',
            contact: currentUser?.phone || ''
          },
          theme: { color: '#134e4a' },
          handler: async (rzpResponse: any) => {
            try {
              const verifyRes = await fetch('/api/payments/verify-payment', {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({
                  razorpay_order_id: rzpResponse.razorpay_order_id,
                  razorpay_payment_id: rzpResponse.razorpay_payment_id,
                  razorpay_signature: rzpResponse.razorpay_signature,
                  isGalleryPass: true,
                  planType: mappedPlanType,
                  userId: creatorId,
                  amount: feeAmount,
                  creatorType: mappedCreatorType
                })
              });
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (!verifyRes.ok || !verifyData?.verified) {
                throw new Error(verifyData?.error || 'Gateway signature verification failed.');
              }

              const methodLabel = paymentMethod === 'card' ? 'Card (Razorpay)' : `NetBanking (${selectedBank})`;
              const updatedSub =
                selectedPlanForPayment === 'pass_100_days'
                  ? purchase100DayPass(creatorId, creatorName, creatorType, {
                      paymentMethod: methodLabel,
                      utrNumber: rzpResponse.razorpay_payment_id || verifyData.transactionId,
                      transactionId: verifyData.transactionId || rzpResponse.razorpay_payment_id,
                      businessName
                    })
                  : purchaseSingleListing(creatorId, creatorName, creatorType, {
                      paymentMethod: methodLabel,
                      utrNumber: rzpResponse.razorpay_payment_id || verifyData.transactionId,
                      transactionId: verifyData.transactionId || rzpResponse.razorpay_payment_id,
                      businessName
                    }).sub;

              setSubscription(updatedSub);
              setSuccessTxn(updatedSub.paymentHistory[0]);
              setIsProcessing(false);
              setActiveTab('success');
              onPlanActivated?.(updatedSub);
            } catch (verErr: any) {
              setIsProcessing(false);
              setPaymentError(verErr?.message || 'Payment signature verification failed.');
            }
          },
          modal: {
            ondismiss: () => {
              setIsProcessing(false);
            }
          }
        });
        rzp.on('payment.failed', (resp: any) => {
          setIsProcessing(false);
          setPaymentError(resp?.error?.description || 'Gateway payment failed.');
        });
        rzp.open();
      } catch (err: any) {
        setIsProcessing(false);
        setPaymentError(err?.message || 'Could not launch online checkout.');
      }
      return;
    }

    const utrCheck = validateUtrFormat(utrNumber);
    if (!utrCheck.valid) {
      setPaymentError(
        utrCheck.error ||
        (isHi
          ? '⚠️ कृपया अपनी UPI ऐप रसीद से 12-अंकों का UTR / रेफरेंस नंबर दर्ज करें।'
          : '⚠️ Please enter the 10–24 character UPI Reference / UTR Number from your payment receipt.')
      );
      return;
    }
    const cleanUtr = utrCheck.clean;

    setIsProcessing(true);

    try {
      const res = await fetch('/api/payments/verify-upi', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          userId: creatorId,
          amount: feeAmount,
          utr: cleanUtr,
          paymentMethod: 'UPI',
          purpose: mappedPlanType,
          creatorType: mappedCreatorType,
          notes: selectedPlanForPayment === 'pass_100_days' ? 'Art Gallery 100-Day Pass' : 'Art Gallery Single Listing'
        })
      });

      const data = await res.json();
      if (!res.ok || !data?.verified) {
        throw new Error(data?.error || 'Server rejected UPI transaction verification.');
      }

      const updatedSub =
        selectedPlanForPayment === 'pass_100_days'
          ? purchase100DayPass(creatorId, creatorName, creatorType, {
              paymentMethod: 'UPI',
              utrNumber: cleanUtr,
              transactionId: data.transactionId,
              businessName
            })
          : purchaseSingleListing(creatorId, creatorName, creatorType, {
              paymentMethod: 'UPI',
              utrNumber: cleanUtr,
              transactionId: data.transactionId,
              businessName
            }).sub;

      setSubscription(updatedSub);
      setSuccessTxn(updatedSub.paymentHistory[0]);
      setIsProcessing(false);
      setActiveTab('success');

      if (onPlanActivated) {
        onPlanActivated(updatedSub);
      }
    } catch (err: any) {
      setIsProcessing(false);
      setPaymentError(err?.message || 'Payment verification failed. Please verify your UTR number and retry.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-teal-200/80 dark:border-slate-800 max-w-2xl w-full shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-300 shadow-inner">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight">
                  {isHi ? 'कला दीर्घा विक्रेता पास एवं निःशुल्क ट्रायल' : 'Art Gallery Seller Pass & Free Trial'}
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-teal-950 text-[10px] font-black">
                  ₹1,000 / 100 Days per Product
                </span>
              </div>
              <p className="text-[11px] text-teal-200/90 font-medium">
                {isHi
                  ? 'स्वतंत्र कारीगरों एवं छोटे व्यवसायों के लिए तैयार उत्पादों की गैलरी में 100 दिनों की लिस्टिंग'
                  : 'For Individual Creators & Small Businesses: List ready-made creations for direct sale'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice Message if any (e.g., trial limit reached) */}
        {noticeMessage && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 p-3 sm:px-6 flex items-center gap-2.5 text-amber-900 dark:text-amber-200 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {/* Current Active Plan Status Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-bold text-[11px]">
              {isHi ? 'विक्रेता प्रोफाइल:' : 'Seller Account:'}
            </span>
            <span className="font-extrabold text-teal-950 dark:text-slate-200 flex items-center gap-1.5">
              <span>{creatorName}</span>
              <span className="px-1.5 py-0.2 rounded-md bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 text-[10px] font-black">
                {creatorType === 'small_business_studio' ? (isHi ? 'छोटा व्यवसाय' : 'Small Business') : (isHi ? 'व्यक्तिगत कारीगर' : 'Individual Creator')}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isPassActive ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-black text-[10.5px] border border-emerald-300 dark:border-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>100-Day Pass Active: {eligibility.remainingDays} Days Left (1 Product Listing)</span>
              </span>
            ) : isTrialActive ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 font-black text-[10.5px] border border-amber-300 dark:border-amber-700">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  Trial: {eligibility.remainingDays} Days Left ({subscription.trialProductsPosted}/{GALLERY_FREE_TRIAL_MAX_PRODUCTS} Free Products Used)
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10.5px]">
                {subscription.hasUsedFreeTrial
                  ? isHi ? 'निःशुल्क ट्रायल समाप्त' : 'Free Trial Utilized'
                  : isHi ? 'कोई सक्रिय पास नहीं' : 'No Active Pass'}
              </span>
            )}

            {subscription.paymentHistory && subscription.paymentHistory.length > 0 && (
              <button
                onClick={() => setActiveTab(activeTab === 'history' ? 'plans' : 'history')}
                className="text-[11px] font-bold text-teal-600 hover:underline cursor-pointer ml-1"
              >
                {activeTab === 'history' ? '← View Plans' : 'Receipts'}
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* ==================================================================== */}
          {/* VIEW 1: PLANS SELECTION */}
          {/* ==================================================================== */}
          {activeTab === 'plans' && (
            <div className="space-y-4">
              <div className="text-center max-w-lg mx-auto space-y-1">
                <h4 className="text-base sm:text-lg font-black text-teal-950 dark:text-white">
                  {isHi ? 'गैलरी में पहले से बने उत्पाद बेचने के विकल्प' : 'Choose Your Art Gallery Listing Plan'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isHi
                    ? 'अपने तैयार हस्तनिर्मित उत्पादों को गैलरी में प्रदर्शित करें। ग्राहक सीधे खरीद सकते हैं और आपका भुगतान 100% एस्क्रो में सुरक्षित रहता है।'
                    : 'List ready-made artwork for direct nationwide checkout. Payment is secured in 100% Escrow and released after customer delivery.'}
                </p>
              </div>

              {/* Grid of 3 Plans */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* 1. 100-DAY PASS (HIGHLIGHTED) */}
                <div className="rounded-2xl border-2 border-amber-400 dark:border-amber-500 bg-gradient-to-b from-amber-50/40 via-white to-amber-50/20 dark:from-amber-950/20 dark:via-[#0E1A38] dark:to-slate-900 p-4 sm:p-5 relative shadow-md flex flex-col justify-between">
                  <div className="absolute -top-3 right-4 px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-teal-950 font-black text-[10px] uppercase tracking-wider shadow-sm flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>{isHi ? 'सबसे लोकप्रिय • 100 दिन' : 'Best Value • 100 Days'}</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-teal-950 dark:text-white">₹1,000</span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">/ 100 {isHi ? 'दिन' : 'Days'}</span>
                      </div>
                      <h5 className="text-sm font-black text-teal-900 dark:text-amber-300 mt-1">
                        {isHi ? '100 दिनों का उत्पाद गैलरी पास (₹1,000)' : '100-Day Gallery Product Pass (₹1,000)'}
                      </h5>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {isHi
                          ? '1 तैयार कलाकृति/उत्पाद 100 दिनों के लिए गैलरी में लिस्ट करें।'
                          : 'Post 1 ready-made product to the Art Gallery for 100 full days.'}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-amber-200/80 dark:border-slate-800 pt-3 text-xs">
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-bold">{isHi ? '1 उत्पाद 100 दिनों के लिए पोस्टिंग' : '1 product listing for 100 full days'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{isHi ? 'प्रत्यक्ष ग्राहक खरीद व 100% एस्क्रो सुरक्षा' : 'Direct buy button & 100% Escrow Protection'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{isHi ? 'प्रमाणित कारीगर बैज एवं प्राथमिकता रैंकिंग' : 'Verified Maker badge & Priority Art Gallery ranking'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{isHi ? 'मात्र ₹10 प्रति दिन का न्यूनतम निवेश' : 'Only ~₹10/day effective investment'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-amber-200/60 dark:border-slate-800">
                    <button
                      onClick={() => handleStartCheckout('pass_100_days')}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs shadow-md transition-all active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 fill-teal-950" />
                      <span>{isHi ? '₹1,000 का 100-दिन पास सक्रिय करें' : 'Get 100-Day Product Pass (₹1,000)'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {isPassActive && (
                      <span className="text-[10px] text-center block text-emerald-600 dark:text-emerald-400 font-black mt-1.5">
                        ✓ {isHi ? 'वर्तमान में सक्रिय' : 'Currently Active'} ({eligibility.remainingDays} {isHi ? 'दिन शेष' : 'days left'})
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. 10-DAY FREE TRIAL (1 PRODUCT FOR 10 DAYS) */}
                <div className={`rounded-2xl border ${
                  subscription.hasUsedFreeTrial
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-80'
                    : 'border-teal-300 dark:border-teal-700 bg-teal-50/30 dark:bg-teal-950/20'
                } p-4 sm:p-5 relative shadow-xs flex flex-col justify-between`}>
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-teal-950 dark:text-white">₹0</span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">/ 10 {isHi ? 'दिन ट्रायल' : 'Days Trial'}</span>
                      </div>
                      <h5 className="text-sm font-black text-teal-900 dark:text-teal-300 mt-1">
                        {isHi ? '10 दिनों का निःशुल्क ट्रायल (1 उत्पाद)' : '10-Day Free Trial (1 Product)'}
                      </h5>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {isHi
                          ? '10 दिनों के लिए 1 पहले से बनी कलाकृति/उत्पाद निःशुल्क गैलरी में पोस्ट करें और बाज़ार का अनुभव लें।'
                          : 'Try the Art Gallery for 10 free days with 1 ready-made product listing at ₹0.'}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="font-bold">{isHi ? '1 उत्पाद 10 दिनों के लिए निःशुल्क पोस्ट करें' : 'Post 1 product for 10 free days'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>{isHi ? '10 दिनों की निःशुल्क वैधता' : '10 days free validity period'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>{isHi ? 'पूर्ण 100% एस्क्रो सुरक्षा व ऑर्डर डिलीवरी' : '100% Escrow Protection on sales'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{isHi ? 'ट्रायल में 1 उत्पाद की अनुमति है' : 'Trial includes 1 product listing'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-slate-200 dark:border-slate-800">
                    {subscription.hasUsedFreeTrial ? (
                      <button
                        disabled
                        className="w-full py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 font-bold text-xs cursor-not-allowed flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isHi ? 'ट्रायल उपयोग हो चुका है' : 'Trial Already Utilized (1/1)'}</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleActivateFreeTrial}
                        className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-black text-xs shadow-xs transition-all active:scale-98 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>{isHi ? '10-दिन निःशुल्क ट्रायल शुरू करें (₹0)' : 'Start 10-Day Free Trial (₹0)'}</span>
                      </button>
                    )}
                    {isTrialActive && (
                      <span className="text-[10px] text-center block text-amber-600 dark:text-amber-400 font-black mt-1.5">
                        {isHi ? 'ट्रायल सक्रिय है' : 'Trial Active'}: {subscription.trialProductsPosted}/1 {isHi ? 'उत्पाद पोस्टेड' : 'Product Posted'} ({eligibility.remainingDays} {isHi ? 'दिन शेष' : 'days left'})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. OPTIONAL SINGLE LISTING ALTERNATIVE */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                      {isHi ? 'एकल उत्पाद पोस्टिंग शुल्क:' : 'Single Product Listing Option:'}
                    </span>
                    <span className="text-xs font-black text-teal-700 dark:text-cyan-400">₹1,000 / {isHi ? 'उत्पाद' : 'Listing'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi
                      ? 'यदि आप 100-दिन का पास नहीं चाहते, तो प्रति उत्पाद ₹1,000 देकर भी 1 उत्पाद पोस्ट कर सकते हैं।'
                      : 'Prefer paying per item? Pay ₹1,000 for this single ready-made product listing.'}
                  </p>
                </div>

                <button
                  onClick={() => handleStartCheckout('single_listing')}
                  className="px-3.5 py-1.5 rounded-lg border border-teal-600 text-teal-700 dark:text-cyan-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  {isHi ? '₹1,000 एकल पोस्टिंग भरें' : 'Pay ₹1,000 Single'}
                </button>
              </div>

              {/* If user is eligible to post right now, show direct post button */}
              {eligibility.canPost && onProceedToPost && (
                <div className="pt-2 text-center">
                  <button
                    onClick={() => {
                      onProceedToPost();
                      onClose();
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition-all cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{isHi ? 'सीधे कलाकृति पोस्ट फॉर्म पर जाएं →' : 'Proceed to Post Artwork Now →'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ==================================================================== */}
          {/* VIEW 2: REAL CHECKOUT & PAYMENT FOR ₹1,000 */}
          {/* ==================================================================== */}
          {activeTab === 'checkout' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Back Button & Title */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setActiveTab('plans')}
                  className="text-xs font-bold text-slate-500 hover:text-teal-700 cursor-pointer flex items-center gap-1"
                >
                  ← {isHi ? 'वापस योजनाएं देखें' : 'Back to Plans'}
                </button>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-black text-slate-400 block">
                    {isHi ? 'कुल देय राशि' : 'Total Payable Fee'}
                  </span>
                  <span className="text-xl font-black text-teal-900 dark:text-cyan-300">
                    ₹{selectedPlanForPayment === 'pass_100_days' ? GALLERY_PASS_FEE : GALLERY_SINGLE_LISTING_FEE}
                  </span>
                </div>
              </div>

              {/* Order Summary Box */}
              <div className="p-3.5 rounded-2xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 flex items-center justify-between text-xs">
                <div>
                  <span className="font-black text-teal-950 dark:text-teal-200">
                    {selectedPlanForPayment === 'pass_100_days'
                      ? (isHi ? '100-दिवसीय असीमित आर्ट गैलरी पास' : '100-Day Unlimited Art Gallery Pass')
                      : (isHi ? 'एकल उत्पाद पोस्टिंग शुल्क' : 'Single Product Gallery Listing Fee')}
                  </span>
                  <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80">
                    {selectedPlanForPayment === 'pass_100_days'
                      ? (isHi ? '100 दिनों के लिए असीमित लिस्टिंग' : 'Unlimited ready-made product postings for 100 days')
                      : (isHi ? '1 विशिष्ट उत्पाद की लिस्टिंग' : 'Listing for 1 ready-made artwork')}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 text-xs font-black">
                  100% Escrow Backed
                </span>
              </div>

              {/* Payment Methods Tabs */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi_qr')}
                  className={`py-2 px-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'upi_qr'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>UPI QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`py-2 px-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'card'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{isHi ? 'कार्ड' : 'Card'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('netbanking')}
                  className={`py-2 px-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'netbanking'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>{isHi ? 'नेटबैंकिंग' : 'NetBanking'}</span>
                </button>
              </div>

              {/* Form and Controls */}
              <form onSubmit={handleConfirmPayment} className="space-y-4">
                {/* Method 1: UPI QR & Apps */}
                {paymentMethod === 'upi_qr' && (
                  <div className="p-4 sm:p-5 rounded-2xl border border-teal-200 dark:border-slate-800 bg-teal-50/40 dark:bg-slate-900/60 space-y-4">
                    {upiConfig.upiId ? (
                      <>
                        {/* Master Instant UPI Link */}
                        {(() => {
                          const amount = selectedPlanForPayment === 'pass_100_days' ? GALLERY_PASS_FEE : GALLERY_SINGLE_LISTING_FEE;
                          const note = selectedPlanForPayment === 'pass_100_days' ? 'Nviel_Gallery_100D_Pass' : 'Nviel_Gallery_Listing';
                          const upiId = upiConfig.upiId;
                          const payeeName = upiConfig.payeeName || 'NVIEL Creator Platform';
                          const upiIntentUrl = buildUpiIntentUri({
                            upiId,
                            payeeName,
                            amount,
                            note: `${note}_${creatorId.substring(0, 8)}`
                          });
                          return (
                            <div className="space-y-2.5">
                              <a
                                href={upiIntentUrl}
                                className="w-full py-3 px-4 bg-gradient-to-r from-teal-900 via-teal-800 to-teal-950 hover:from-teal-800 hover:to-teal-900 text-white rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md shadow-teal-950/20 active:scale-[0.98] transition-all border border-teal-700/50 cursor-pointer"
                              >
                                <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                                <span>{isHi ? `किसी भी UPI ऐप से ₹${amount} तुरंत भुगतान करें` : `Pay ₹${amount} Instantly with Any UPI App`}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-teal-300 ml-auto" />
                              </a>

                              {/* Quick App Launchers */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <a
                                  href={upiIntentUrl}
                                  className="flex items-center justify-center gap-2 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-600 rounded-xl font-bold text-xs text-slate-800 dark:text-slate-200 shadow-xs transition-all hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                                  <span>Google Pay</span>
                                </a>
                                <a
                                  href={upiIntentUrl}
                                  className="flex items-center justify-center gap-2 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-purple-600 rounded-xl font-bold text-xs text-slate-800 dark:text-slate-200 shadow-xs transition-all hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0" />
                                  <span>PhonePe</span>
                                </a>
                                <a
                                  href={upiIntentUrl}
                                  className="flex items-center justify-center gap-2 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-cyan-600 rounded-xl font-bold text-xs text-slate-800 dark:text-slate-200 shadow-xs transition-all hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-600 shrink-0" />
                                  <span>Paytm</span>
                                </a>
                                <a
                                  href={upiIntentUrl}
                                  className="flex items-center justify-center gap-2 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-600 rounded-xl font-bold text-xs text-slate-800 dark:text-slate-200 shadow-xs transition-all hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer active:scale-95"
                                >
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" />
                                  <span>BHIM / Cred</span>
                                </a>
                              </div>
                            </div>
                          );
                        })()}

                        {/* QR Code and Payee Details */}
                        <div className="flex flex-col sm:flex-row items-center gap-4 pt-1 bg-white dark:bg-slate-800/80 p-3.5 rounded-2xl border border-teal-100 dark:border-slate-700">
                          <div className="w-36 h-36 bg-white p-1.5 rounded-xl shadow-xs border border-slate-200 flex items-center justify-center shrink-0">
                            {upiQrDataUrl ? (
                              <img src={upiQrDataUrl} alt="UPI QR" className="w-full h-full object-contain" />
                            ) : (
                              <RefreshCw className="w-6 h-6 animate-spin text-teal-600" />
                            )}
                          </div>
                          <div className="space-y-2 text-xs flex-1 w-full">
                            <div>
                              <div className="flex items-center justify-between">
                                <span className="text-[10.5px] font-bold text-slate-500 uppercase block">
                                  {isHi ? 'आधिकारिक UPI प्राप्तकर्ता:' : 'Official UPI Payee:'}
                                </span>
                                <span className="text-[10px] text-teal-700 dark:text-cyan-300 font-bold">
                                  {upiConfig.payeeName}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <code className="px-2.5 py-1 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-xs text-teal-900 dark:text-cyan-300 flex-1">
                                  {upiConfig.upiId}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(upiConfig.upiId);
                                    setCopiedUpi(true);
                                    setTimeout(() => setCopiedUpi(false), 2000);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 hover:bg-teal-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  {copiedUpi ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 font-semibold">
                        {isHi
                          ? 'आधिकारिक UPI VPA अभी सर्वर पर कॉन्फ़िगर नहीं है। कृपया एडमिन से संपर्क करें।'
                          : 'Official UPI settlement VPA is not configured on the server yet.'}
                      </div>
                    )}

                    {/* Mandatory 12-Digit UTR Input */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-black uppercase text-teal-950 dark:text-slate-200">
                          {isHi ? 'UPI रेफरेंस नंबर (12-अंक UTR) *' : '12-Digit UPI Reference / UTR Number *'}
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">
                          {utrNumber.trim().length}/12 digits
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {isHi
                          ? 'भुगतान के बाद अपने UPI ऐप से 12 अंकों का UTR नंबर दर्ज करें (अनिवार्य):'
                          : 'Enter 12-digit UTR from your payment receipt (strictly mandatory to activate):'}
                      </p>
                      <input
                        type="text"
                        required
                        value={utrNumber}
                        onChange={(e) => setUtrNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                        placeholder="e.g. 423589129031"
                        className={`w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border rounded-xl text-xs font-mono font-bold tracking-wider text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                          validateUtrFormat(utrNumber).valid
                            ? 'border-emerald-500 focus:ring-emerald-500/40 bg-emerald-50/20'
                            : 'border-amber-300 dark:border-slate-600 focus:ring-amber-500/40'
                        }`}
                      />
                      <div className="flex items-center justify-end pt-1">
                        {validateUtrFormat(utrNumber).valid ? (
                          <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Valid UTR Format
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-600 font-bold">
                            * 10–24 char UTR Required
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Method 2: Card */}
                {paymentMethod === 'card' && (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                    {!razorpayConfigured ? (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <span className="font-black block">Card Gateway Unavailable</span>
                        <p className="text-[11px]">
                          Live Razorpay card processing is not configured on this server. Switch to <strong>UPI QR</strong> and submit your payment UTR to activate instantly.
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700/50 rounded-xl space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 font-black text-teal-950 dark:text-white">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{isHi ? 'Razorpay सुरक्षित कार्ड चेकआउट' : 'Razorpay Secure Card Checkout'}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {isHi
                            ? 'आगे बढ़ने पर आधिकारिक Razorpay 3D-Secure कार्ड पॉपअप खुलेगा।'
                            : 'Click the pay button below to launch the encrypted Razorpay 3D-Secure window (Visa, Mastercard, RuPay).'}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Method 3: NetBanking */}
                {paymentMethod === 'netbanking' && (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                    {!razorpayConfigured ? (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <span className="font-black block">NetBanking Gateway Unavailable</span>
                        <p className="text-[11px]">
                          Live Razorpay NetBanking is not configured on this server. Switch to <strong>UPI QR</strong> and submit your payment UTR to activate instantly.
                        </p>
                      </div>
                    ) : (
                      <>
                        <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                          {isHi ? 'अपना बैंक चुनें' : 'Select Bank'}
                        </label>
                        <select
                          value={selectedBank}
                          onChange={(e) => setSelectedBank(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none"
                        >
                          <option value="HDFC Bank">HDFC Bank</option>
                          <option value="State Bank of India">State Bank of India (SBI)</option>
                          <option value="ICICI Bank">ICICI Bank</option>
                          <option value="Axis Bank">Axis Bank</option>
                          <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                          <option value="Punjab National Bank">Punjab National Bank</option>
                        </select>
                      </>
                    )}
                  </div>
                )}

                {paymentError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{paymentError}</span>
                  </div>
                )}

                {/* Submit Payment Button */}
                <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>256-bit Encrypted Escrow Gateway</span>
                  </div>
                  <button
                    type="submit"
                    disabled={isProcessing || (paymentMethod === 'upi_qr' && !validateUtrFormat(utrNumber).valid) || (paymentMethod !== 'upi_qr' && !razorpayConfigured)}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:from-slate-300 disabled:to-slate-400 text-teal-950 disabled:text-slate-600 font-black text-xs shadow-md transition-all active:scale-98 flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{isHi ? 'भुगतान सत्यापित हो रहा है...' : 'Verifying Payment...'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                        <span>
                          {paymentMethod === 'upi_qr'
                            ? (!validateUtrFormat(utrNumber).valid
                                ? (isHi ? 'कृपया 12-अंक UTR दर्ज करें' : 'Enter Valid UTR to Complete')
                                : (isHi
                                    ? `₹1,000 भुगतान करें एवं पास शुरू करें`
                                    : `Verify UTR & Activate Pass (₹1,000)`))
                            : (isHi ? 'Razorpay से ₹1,000 भुगतान करें' : 'Pay ₹1,000 via Razorpay')}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ==================================================================== */}
          {/* VIEW 3: SUCCESS CONFIRMATION & RECEIPT */}
          {/* ==================================================================== */}
          {activeTab === 'success' && successTxn && (
            <div className="text-center py-4 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-500 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-300 shadow-md">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>

              <div>
                <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-black border border-emerald-300">
                  {isHi ? 'भुगतान सफल • पास तुरंत सक्रिय' : 'Payment Verified • Pass Active'}
                </span>
                <h4 className="text-lg font-black text-teal-950 dark:text-white mt-2">
                  {successTxn.planType === 'pass_100_days'
                    ? (isHi ? '100-दिवसीय असीमित पास सफलतापूर्वक सक्रिय!' : '100-Day Unlimited Gallery Pass Activated!')
                    : (isHi ? 'एकल उत्पाद शुल्क प्राप्त!' : 'Single Listing Fee Paid!')}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-md mx-auto">
                  {successTxn.planType === 'pass_100_days'
                    ? (isHi
                        ? 'अब आप अगले 100 दिनों तक आर्ट गैलरी में असीमित उत्पाद पोस्ट कर सकते हैं।'
                        : 'You can now post unlimited ready-made products to the Art Gallery for the next 100 days.')
                    : (isHi
                        ? 'आपकी कलाकृति अब गैलरी में लाइव लिस्टिंग के लिए तैयार है।'
                        : 'Your ready-made artwork is authorized for live Art Gallery publishing.')}
                </p>
              </div>

              {/* Receipt Details Box */}
              <div className="max-w-md mx-auto p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left text-xs space-y-2">
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="text-slate-500">{isHi ? 'लेनदेन आईडी:' : 'Transaction ID:'}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{successTxn.txnId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isHi ? 'राशि:' : 'Amount Paid:'}</span>
                  <span className="font-black text-teal-950 dark:text-cyan-300">₹{successTxn.amount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isHi ? 'वैधता:' : 'Validity Granted:'}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {successTxn.planType === 'pass_100_days' ? '100 Days (Unlimited Postings)' : '1 Product Listing'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isHi ? 'समाप्ति तिथि:' : 'Valid Until:'}</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{formatEpoch(subscription.passExpiresAt)}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    if (onProceedToPost) {
                      onProceedToPost();
                    }
                    onClose();
                  }}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 text-teal-950 font-black text-xs shadow-md transition-all active:scale-98 flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 stroke-[2.5]" />
                  <span>{isHi ? 'अब कलाकृति पोस्ट करें →' : 'Post Artwork Now →'}</span>
                </button>
              </div>
            </div>
          )}

          {/* ==================================================================== */}
          {/* VIEW 4: PAYMENT HISTORY & RECEIPTS */}
          {/* ==================================================================== */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h5 className="text-sm font-black text-teal-950 dark:text-white">
                  {isHi ? 'भुगतान रसीदें एवं इतिहास' : 'Payment History & Receipts'}
                </h5>
                <button
                  onClick={() => setActiveTab('plans')}
                  className="text-xs font-bold text-teal-600 hover:underline cursor-pointer"
                >
                  ← {isHi ? 'योजनाएं देखें' : 'View Plans'}
                </button>
              </div>

              {subscription.paymentHistory && subscription.paymentHistory.length > 0 ? (
                <div className="space-y-2">
                  {subscription.paymentHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-900 dark:text-slate-100">
                            {item.planType === 'pass_100_days' ? '100-Day Unlimited Pass' : 'Single Listing Fee'}
                          </span>
                          <span className="px-2 py-0.2 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                            {item.status}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 block">{item.txnId}</span>
                        <span className="text-[10px] text-slate-400">{item.paidAt} • {item.paymentMethod}</span>
                      </div>
                      <span className="text-sm font-black text-teal-900 dark:text-cyan-300">₹{item.amount}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center py-6">
                  {isHi ? 'कोई पिछला भुगतान नहीं मिला।' : 'No payment records found.'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
