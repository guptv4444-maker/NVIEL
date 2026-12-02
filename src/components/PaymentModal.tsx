import React, { useState, useEffect } from 'react';
import { CreatorBid, CustomRequest } from '../types';
import { NvielLogo } from './NvielLogo';
import { validateUPIId, sanitizeInput } from '../utils/security';
import { useBackButton } from '../utils/useBackButton';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { CurrencySelectorInline } from './CurrencySelectorInline';
import { copyToClipboard } from '../utils/clipboard';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { calculateCommissionBreakdown, getPlatformCommissionRate } from '../utils/commission';
import { loadRazorpayScript, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';
import QRCode from 'qrcode';
import { auth } from '../lib/firebase';
import { getActiveSession, getActiveSessionToken } from '../lib/sessionManager';
import { settleOrderBalanceSync } from '../lib/firestoreRequests';
import {
  X,
  ShieldCheck,
  CreditCard,
  QrCode,
  Building2,
  Lock,
  CheckCircle2,
  UserCheck,
  Building,
  AlertTriangle,
  Smartphone,
  ExternalLink,
  Check,
  Copy
} from 'lucide-react';

interface PaymentModalProps {
  isOpen: boolean;
  request: CustomRequest | null;
  bid: CreatorBid | null;
  onClose: () => void;
  onConfirmPayment: (
    requestId: string,
    bidId: string,
    amount: number,
    paymentPlan?: 'full' | 'partial_50_50',
    depositAmount?: number,
    remainingAmount?: number
  ) => void;
  mode?: 'initial' | 'balance';
  onSettleBalanceSuccess?: (requestId: string, txnId: string) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  request,
  bid,
  onClose,
  onConfirmPayment,
  mode = 'initial',
  onSettleBalanceSuccess,
}) => {
  const { language } = useLanguage();
  const { formatPrice, isConverted } = useCurrency();
  useBackButton(isOpen, onClose, 'paymentModal');


  // Customer Payment Plan: Default to Trust-Builder 50% advance + 50% on delivery
  const [paymentPlan, setPaymentPlan] = useState<'partial_50_50' | 'full'>('partial_50_50');

  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  const [paymentError, setPaymentError] = useState('');
  const [txnId, setTxnId] = useState('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [gatewayStatus, setGatewayStatus] = useState<{
    razorpayConfigured: boolean;
    upiId: string;
    payeeName: string;
  }>({
    razorpayConfigured: false,
    upiId: '',
    payeeName: 'NVIEL Creator Platform'
  });

  useEffect(() => {
    if (!isOpen) return;
    setPaymentError('');
    setPaymentSuccess(false);
    setUtrNumber('');

    const token = getActiveSessionToken();
    if (!token) return;

    fetch('/api/payments/public-methods', {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-nviel-session-token': token
      }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setGatewayStatus({
          razorpayConfigured: Boolean(data.razorpay?.isConfigured),
          upiId: data.upi?.upiId || '',
          payeeName: data.upi?.payeeName || 'NVIEL Creator Platform'
        });
      })
      .catch(() => {});
  }, [isOpen]);

  // Financial Calculations for Payment Plan
  const isBalanceMode = mode === 'balance';
  const matchedBid = bid || (request?.selectedBidId ? request.bids.find((b) => b.id === request.selectedBidId) : request?.bids?.[0]) || null;
  const totalOrderValue = matchedBid?.priceQuote || request?.budgetMax || 0;
  const depositAmount = request?.depositAmount || Math.round(totalOrderValue * 0.5); // 50% advance to start crafting
  const remainingAmount = request?.remainingAmount || (totalOrderValue - depositAmount);  // 50% balance payable at delivery
  const payableNowAmount = isBalanceMode ? remainingAmount : (paymentPlan === 'partial_50_50' ? depositAmount : totalOrderValue);
  const officialVpa = gatewayStatus.upiId;
  const officialPayeeName = gatewayStatus.payeeName || 'NVIEL Creator Platform';
  const upiIntentUri = officialVpa && request
    ? buildUpiIntentUri({
        upiId: officialVpa,
        payeeName: officialPayeeName,
        amount: payableNowAmount,
        note: `Nviel_Order_${request.id.slice(0, 8)}`
      })
    : '';

  useEffect(() => {
    if (!isOpen || !upiIntentUri || payableNowAmount <= 0 || !request) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiIntentUri, { width: 220, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, upiIntentUri, payableNowAmount, request]);

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  const handleCopyVpa = async (vpa: string) => {
    const success = await copyToClipboard(vpa);
    if (success) {
      setCopiedVpa(true);
      setTimeout(() => setCopiedVpa(false), 3000);
    }
  };

  const handlePay = async () => {
    if (!request || (!bid && !isBalanceMode)) return;
    setPaymentError('');

    const sessionToken = getActiveSessionToken();
    const activeSession = getActiveSession();
    const activeCustomerId = request.customerId || auth.currentUser?.uid || activeSession?.userId || '';
    if (!sessionToken || !activeCustomerId) {
      setPaymentError('Please sign in with your verified account before initiating an escrow payment.');
      return;
    }

    const cleanUpi = sanitizeInput(upiId.trim());
    const utrValidation = validateUtrFormat(utrNumber);
    const cleanUtr = utrValidation.clean;

    if (paymentMethod === 'upi') {
      if (cleanUpi && !validateUPIId(cleanUpi)) {
        setPaymentError('Please enter a valid UPI VPA ID (e.g. name@okaxis, user@ybl)');
        return;
      }
      if (!utrValidation.valid) {
        setPaymentError(utrValidation.error || 'Please enter a valid 12-digit UPI UTR reference number.');
        return;
      }
    } else {
      if (!gatewayStatus.razorpayConfigured) {
        setPaymentError('Online Card and NetBanking checkout require live Razorpay merchant credentials. Please pay securely via UPI + UTR.');
        return;
      }
    }

    setIsProcessing(true);

    try {
      const commissionRate = getPlatformCommissionRate();
      const breakdown = calculateCommissionBreakdown(totalOrderValue);

      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
        'x-nviel-session-token': sessionToken
      };

      const resolvedBidId = matchedBid?.id || request.selectedBidId || 'balance_settlement';
      const resolvedCreatorId = matchedBid?.creatorId || request.currentAssignedCreatorId || '';
      const resolvedCreatorName = matchedBid?.businessName || matchedBid?.creatorName || request.currentAssignedCreatorName || 'Creator';
      const resolvedCreatorType = matchedBid?.creatorType || request.currentAssignedCreatorType || 'individual_artist';

      // Step 1: Create real payment order on server with server-side central commission calculation
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: payableNowAmount,
          currency: 'INR',
          requestId: request.id,
          bidId: resolvedBidId,
          orderTitle: isBalanceMode ? `Final Balance: ${request.title}` : request.title,
          customerId: activeCustomerId,
          customerName: request.customerName || auth.currentUser?.displayName || activeSession?.name || '',
          customerEmail: auth.currentUser?.email || activeSession?.email || '',
          creatorId: resolvedCreatorId,
          creatorName: resolvedCreatorName,
          creatorType: resolvedCreatorType,
          receipt: `rcpt_${request.id.slice(0, 8)}_${isBalanceMode ? 'bal' : 'init'}`,
          notes: {
            requestId: request.id,
            bidId: resolvedBidId,
            creatorName: resolvedCreatorName,
            isBalanceMode: isBalanceMode ? 'true' : 'false',
            paymentPlan: isBalanceMode ? 'balance_settlement' : paymentPlan,
            depositAmount: String(depositAmount),
            remainingAmount: String(remainingAmount),
            paidNow: String(payableNowAmount),
            totalOrderValue: String(totalOrderValue),
            creatorCommissionPercent: String(commissionRate),
            commissionAmount: String(breakdown.commissionAmount),
            creatorShare: String(breakdown.creatorShare)
          }
        })
      });


      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData?.orderId) {
        throw new Error(orderData?.error || 'Could not initialize escrow order on server.');
      }

      if (paymentMethod === 'upi') {
        // Step 2: Confirm order escrow payment with real UTR verification
        const verifyRes = await fetch('/api/payments/confirm-order-upi', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            orderId: orderData.orderId,
            transactionId: orderData.transactionId,
            utr: cleanUtr,
            payerUpiId: cleanUpi || undefined
          })
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData?.verified) {
          throw new Error(verifyData?.error || 'UPI transaction verification failed.');
        }

        const confirmedTxn = verifyData.transactionId || orderData.transactionId || orderData.orderId;
        setTxnId(confirmedTxn);
        setIsProcessing(false);
        setPaymentSuccess(true);
        setTimeout(async () => {
          if (isBalanceMode) {
            await settleOrderBalanceSync(request.id, {
              transactionId: confirmedTxn,
              utr: cleanUtr,
              paymentMethod: 'upi'
            });
            onSettleBalanceSuccess?.(request.id, confirmedTxn);
          } else {
            onConfirmPayment(request.id, matchedBid?.id || resolvedBidId, payableNowAmount, paymentPlan, depositAmount, remainingAmount);
          }
          setPaymentSuccess(false);
          onClose();
        }, 1800);
        return;
      }

      // Live Razorpay flow for Card / NetBanking when configured
      if (!orderData.keyId) {
        throw new Error('Live Razorpay Checkout key is unavailable on the server. Please complete payment via Verified UPI + UTR.');
      }

      const sdkReady = await loadRazorpayScript();
      if (!sdkReady || typeof (window as any).Razorpay !== 'function') {
        throw new Error('Unable to load Razorpay Checkout SDK. Please check your connection or use Verified UPI + UTR.');
      }

      const rzp = new (window as any).Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'NVIEL',
        description: request.title,
        order_id: orderData.orderId,
        prefill: {
          name: request.customerName || auth.currentUser?.displayName || activeSession?.name || '',
          email: auth.currentUser?.email || activeSession?.email || ''
        },
        handler: async (rzpResponse: any) => {
          try {
            const verifyRes = await fetch('/api/payments/verify-payment', {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
                transaction_id: orderData.transactionId
              })
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData?.verified) {
              throw new Error(verifyData?.error || 'Gateway signature verification failed.');
            }
            const finalTxn = verifyData.transactionId || rzpResponse.razorpay_payment_id;
            setTxnId(finalTxn);
            setIsProcessing(false);
            setPaymentSuccess(true);
            setTimeout(async () => {
              if (isBalanceMode) {
                await settleOrderBalanceSync(request.id, {
                  transactionId: finalTxn,
                  paymentMethod: paymentMethod === 'netbanking' ? 'netbanking' : 'card'
                });
                onSettleBalanceSuccess?.(request.id, finalTxn);
              } else {
                onConfirmPayment(request.id, matchedBid?.id || resolvedBidId, payableNowAmount, paymentPlan, depositAmount, remainingAmount);
              }
              setPaymentSuccess(false);
              onClose();
            }, 1800);
          } catch (verifyErr: any) {
            setIsProcessing(false);
            setPaymentError(verifyErr?.message || 'Payment signature verification failed.');
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            setPaymentError('Payment window closed before completion.');
          }
        }
      });
      rzp.on('payment.failed', (resp: any) => {
        setIsProcessing(false);
        setPaymentError(resp?.error?.description || 'Payment failed at gateway.');
      });
      rzp.open();
    } catch (err: any) {
      setIsProcessing(false);
      setPaymentError(err?.message || 'Payment verification failed. Your order was not confirmed.');
    }
  };

  if (!isOpen || !request || (!bid && !isBalanceMode)) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-teal-950/80 dark:bg-black/85 backdrop-blur-md overflow-y-auto smooth-scroll animate-fadeIn">
      <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-cyan-500/30 max-h-[92dvh] sm:max-h-[88dvh] h-[92dvh] sm:h-auto flex flex-col my-0 sm:my-6 animate-in slide-in-from-bottom-4 duration-300">
        {/* Mobile Drag Indicator */}
        <div 
          {...swipeHandlers}
          className="sm:hidden bg-teal-900 dark:bg-[#091224] pt-3 pb-2 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-teal-800/40 dark:border-slate-800"
        >
          <div className="w-12 h-1.5 bg-amber-400/80 rounded-full" />
          <span className="text-[9px] text-amber-200/70 font-bold mt-1 uppercase tracking-wider">Swipe down to dismiss</span>
        </div>

        {/* Header */}
        <div {...swipeHandlers} className="bg-teal-900 dark:bg-[#091224] text-white px-4 py-3.5 sm:p-5 relative flex items-center justify-between shrink-0 border-b border-teal-800/60 dark:border-slate-800">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <NvielLogo size="sm" lightText={true} />
            <div>
              <span className="text-[9px] sm:text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                Nviel Secure Protected Checkout
              </span>
              <h3 className="text-sm sm:text-base font-black text-white">Pay & Fund Order</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Content Body - Scrollable Area */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain flex-1">
          {/* Item & Creator Summary */}
          <div className="bg-slate-50 dark:bg-[#111E3A] p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 space-y-3">
            <div className="flex justify-between items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span>Order Summary</span>
              <div className="flex items-center gap-2">
                <CurrencySelectorInline />
                <span className="text-amber-700 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-500/30">
                  Nviel Protected Payment
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <h4 className="font-extrabold text-teal-950 dark:text-white text-sm leading-snug">{request.title}</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{request.category}</p>
            </div>

            {/* Creator Type Badge */}
            {(() => {
              const creatorDisplayName = matchedBid?.businessName || matchedBid?.creatorName || request.currentAssignedCreatorName || 'Verified Artisan Studio';
              const creatorAvatar = matchedBid?.creatorAvatar;
              const creatorCity = matchedBid?.creatorCity;
              const creatorState = matchedBid?.creatorState;
              const isSmallBiz = (matchedBid?.creatorType || request.currentAssignedCreatorType) === 'small_business';

              return (
                <div className="flex items-center justify-between pt-3 border-t border-slate-200/80 dark:border-slate-700/80">
                  <div className="flex items-center space-x-2.5">
                    {creatorAvatar ? (
                      <img
                        src={creatorAvatar}
                        alt={creatorDisplayName}
                        className="w-9 h-9 rounded-full object-cover border border-amber-200 dark:border-amber-500/40"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 font-black text-xs flex items-center justify-center border border-amber-200 dark:border-amber-500/40">
                        {creatorDisplayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-teal-950 dark:text-white text-xs">
                          {creatorDisplayName}
                        </span>
                        {isSmallBiz ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-200">
                            <Building className="w-3 h-3" /> Small Business
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200">
                            <UserCheck className="w-3 h-3" /> Individual Artist
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {creatorCity ? `Location: ${creatorCity}, ${creatorState || ''}` : 'Verified Creator Studio'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block">Total Amount</span>
                    <span className="text-xl font-black text-teal-950 dark:text-amber-400 tabular-nums">{formatPrice(totalOrderValue)}</span>
                  </div>
                </div>
              );
            })()}

            {/* TRUST-BUILDING PAYMENT PLAN SELECTOR */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{isBalanceMode ? (language === 'hi' ? 'अंतिम शेष राशि भुगतान' : 'Final Balance Settlement') : (language === 'hi' ? 'भुगतान विकल्प चुनें (विश्वास निर्माण)' : 'Select Payment Plan (Build Trust)')}</span>
                </label>
                <span className="text-[9px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30">
                  {language === 'hi' ? '100% सुरक्षित एस्क्रो' : '100% Escrow Protected'}
                </span>
              </div>

              {isBalanceMode ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-600/50 p-3.5 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-emerald-800 dark:text-emerald-300 tracking-wider">
                      {language === 'hi' ? 'अंतिम 50% शेष राशि' : 'Final 50% Balance Due'}
                    </span>
                    <span className="text-xs font-mono font-black text-emerald-900 dark:text-emerald-200 tabular-nums">
                      {formatPrice(payableNowAmount)}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-snug">
                    {language === 'hi'
                      ? `कारीगर ने आपका ऑर्डर पूरा तैयार कर दिया है। सुरक्षित ऑनलाइन डिलीवरी और संतुष्टि पुष्टि हेतु शेष ${formatPrice(payableNowAmount)} का भुगतान करें।`
                      : `Your order is ready. Settle the remaining 50% balance (${formatPrice(payableNowAmount)}) via secure online escrow to confirm delivery completion.`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* Plan 1: Cash on Delivery (50% Advance Token + 50% Cash/UPI on Delivery) */}
                  <button
                    type="button"
                    onClick={() => setPaymentPlan('partial_50_50')}
                    className={`p-3 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer ${
                      paymentPlan === 'partial_50_50'
                        ? 'border-amber-500 bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-500/15 dark:to-orange-500/10 ring-2 ring-amber-400/40 shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-amber-500 text-teal-950">
                        ⭐ {language === 'hi' ? 'कैश ऑन डिलीवरी (50% टोकन)' : 'Cash on Delivery (50% COD)'}
                      </span>
                      <span className="text-xs font-mono font-black text-amber-900 dark:text-amber-300 tabular-nums">
                        {formatPrice(depositAmount)}
                      </span>
                    </div>
                    <h5 className="text-xs font-black text-teal-950 dark:text-white">
                      {language === 'hi' ? '50% अग्रिम टोकन + 50% डिलीवरी पर कैश' : 'Cash on Delivery (50% Advance + 50% on Delivery)'}
                    </h5>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      {language === 'hi'
                        ? `कारीगर के काम शुरू करने हेतु 50% (${formatPrice(depositAmount)}) अभी एस्क्रो में दें। शेष 50% (${formatPrice(remainingAmount)}) डिलीवरी के समय कैश/UPI से दें।`
                        : `Pay 50% (${formatPrice(depositAmount)}) advance token now to lock raw materials. Pay remaining 50% (${formatPrice(remainingAmount)}) in Cash/UPI at delivery.`}
                    </p>
                  </button>

                  {/* Plan 2: 100% Full Online Escrow Payment */}
                  <button
                    type="button"
                    onClick={() => setPaymentPlan('full')}
                    className={`p-3 rounded-xl border text-left transition-all relative overflow-hidden cursor-pointer ${
                      paymentPlan === 'full'
                        ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-50/60 dark:from-emerald-500/15 dark:to-teal-500/10 ring-2 ring-emerald-400/40 shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-600 text-white">
                        {language === 'hi' ? '100% पूर्ण भुगतान' : '100% Full Payment'}
                      </span>
                      <span className="text-xs font-mono font-black text-emerald-900 dark:text-emerald-300 tabular-nums">
                        {formatPrice(totalOrderValue)}
                      </span>
                    </div>
                    <h5 className="text-xs font-black text-teal-950 dark:text-white">
                      {language === 'hi' ? '100% पूर्ण ऑनलाइन भुगतान (एस्क्रो सुरक्षित)' : '100% Full Payment (Nviel Escrow Protected)'}
                    </h5>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      {language === 'hi'
                        ? `पूरा ${formatPrice(totalOrderValue)} एस्क्रो में सुरक्षित जमा। डिलीवरी मिलने और आपकी संतुष्टि पर ही कारीगर को रिलीज़।`
                        : `Full ${formatPrice(totalOrderValue)} locked safely in Nviel Escrow. Automatically released to creator upon successful delivery.`}
                    </p>
                  </button>
                </div>
              )}
            </div>

            {/* Transparent Customer Platform Fee & Escrow Breakdown */}
            <div className="bg-white dark:bg-stone-800 p-3 rounded-xl border border-slate-200/80 dark:border-stone-700 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>{language === 'hi' ? 'कुल कस्टम ऑर्डर मूल्य:' : 'Total Custom Order Value:'}</span>
                <span className="font-extrabold text-teal-950 dark:text-teal-200 tabular-nums">{formatPrice(totalOrderValue)}</span>
              </div>
              {isBalanceMode ? (
                <>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>{language === 'hi' ? '50% अग्रिम (पहले सुरक्षित किया जा चुका):' : '50% Advance Token (Already Secured):'}</span>
                    <span className="font-extrabold text-slate-500 font-mono tabular-nums">{formatPrice(depositAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {language === 'hi' ? '50% शेष राशि (अभी देय):' : '50% Final Balance (Payable Now):'}
                    </span>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{formatPrice(payableNowAmount)}</span>
                  </div>
                </>
              ) : paymentPlan === 'partial_50_50' ? (
                <>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {language === 'hi' ? '50% टोकन अग्रिम (अभी देय):' : '50% Advance Deposit (Payable Now):'}
                      </span>
                      <span className="text-[9px] bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 font-black px-1.5 py-0.2 rounded">
                        Nviel Escrow
                      </span>
                    </span>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{formatPrice(depositAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1">
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        {language === 'hi' ? '50% शेष राशि (डिलीवरी के समय देय):' : '50% Balance (Payable at Delivery):'}
                      </span>
                      <span className="text-[9px] bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 font-black px-1.5 py-0.2 rounded">
                        Online via Nviel at Delivery
                      </span>
                    </span>
                    <span className="font-extrabold text-amber-800 dark:text-amber-400 font-mono tabular-nums">{formatPrice(remainingAmount)}</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <span>{language === 'hi' ? '100% पूर्ण एस्क्रो जमा:' : '100% Full Escrow Deposit:'}</span>
                    <span className="text-[9px] bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300 font-black px-1.5 py-0.2 rounded">
                      Nviel Escrow
                    </span>
                  </span>
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">{formatPrice(totalOrderValue)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-teal-950 dark:text-teal-100 font-black pt-1.5 border-t border-slate-100 dark:border-stone-700 text-[11px]">
                <span>{language === 'hi' ? 'अभी भुगतान करने हेतु राशि:' : 'Amount Payable Right Now:'}</span>
                <span className="text-amber-800 dark:text-amber-400 text-base font-mono tabular-nums">{formatPrice(payableNowAmount)}</span>
              </div>
              {isConverted && (
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
                  <span>{language === 'hi' ? 'INR गेटवे सेटलमेंट:' : 'Authorized Gateway Settlement (INR):'}</span>
                  <span className="font-mono font-semibold">₹{payableNowAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>
          </div>

          {/* How Nviel Payment Works Banner */}
          <div className="bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 border border-emerald-200/90 dark:border-emerald-500/30 p-3.5 rounded-2xl flex items-start space-x-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-extrabold text-emerald-950 dark:text-emerald-200 block">
                {isBalanceMode
                  ? (language === 'hi' ? 'न्वील एस्क्रो: अंतिम डिलीवरी पर सुरक्षित रिलीज' : 'Nviel Escrow: 100% Release upon Delivery Handover')
                  : language === 'hi'
                  ? (paymentPlan === 'partial_50_50' ? 'विश्वास निर्माण: 50% अभी + 50% ऑनलाइन डिलीवरी पर' : `न्वील एस्क्रो पेमेंट सुरक्षा एवं ${getPlatformCommissionRate()}% कमीशन प्रक्रिया`)
                  : (paymentPlan === 'partial_50_50' ? 'Trust-Building Plan: 50% Now + 50% at Delivery' : `How Nviel Escrow Protection & ${getPlatformCommissionRate()}% Commission Work`)}
              </span>
              <p className="text-emerald-800 dark:text-emerald-300 text-[11px] leading-relaxed">
                {isBalanceMode
                  ? (language === 'hi'
                      ? `आपके द्वारा 50% शेष राशि (${formatPrice(payableNowAmount)}) जमा करते ही ऑर्डर पूर्ण घोषित हो जाएगा और कारीगर का 95% शेयर उनके बैंक खाते में ट्रांसफर हो जाएगा।`
                      : `By settling the final ${formatPrice(payableNowAmount)}, the order is marked completed and the artisan's 95% payout is safely transferred.`)
                  : paymentPlan === 'partial_50_50'
                  ? (language === 'hi'
                      ? `आप अभी केवल 50% (${formatPrice(depositAmount)}) का भुगतान करते हैं। यह राशि न्वील ऐप के सुरक्षित एस्क्रो में रहती है ताकि कारीगर सामग्री खरीदकर काम शुरू कर सके। शेष 50% (${formatPrice(remainingAmount)}) का भुगतान आप सामान हाथ में मिलने पर डिलीवरी के समय करते हैं।`
                      : `You pay only 50% (${formatPrice(depositAmount)}) upfront, held safely in Nviel Escrow so the creator can purchase raw materials and commence production. You pay the remaining 50% (${formatPrice(remainingAmount)}) directly at the time of delivery when you inspect your item.`)
                  : (language === 'hi'
                      ? `आप ${formatPrice(totalOrderValue)} का अग्रिम भुगतान करते हैं। यह राशि न्वील ऐप के सुरक्षित एस्क्रो में रहती है। डिलीवरी की पुष्टि होने पर ${formatPrice(calculateCommissionBreakdown(totalOrderValue).creatorShare)} (95%) सीधे कारीगर के बैंक खाते में भेज दी जाती है।`
                      : `You deposit the full ${formatPrice(totalOrderValue)} upfront into Nviel Escrow. Funds are safely held until you confirm delivery, after which the creator payout is instantly released.`)}
              </p>
            </div>
          </div>


          {/* Non-Refundable Upfront Payment Policy Banner */}
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-300/80 dark:border-amber-500/30 p-3.5 rounded-2xl flex items-start space-x-3 text-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-black text-amber-950 dark:text-amber-200 block text-xs">
                {language === 'hi' ? '⚠️ अग्रिम भुगतान एवं नॉन-रिफंडेबल कस्टम नीति' : '⚠️ Advance Payment & Custom Handcraft Policy'}
              </span>
              <p className="text-amber-900 dark:text-amber-300 text-[11px] leading-relaxed">
                {language === 'hi'
                  ? 'कस्टम ऑर्डर शुरू करने के लिए अग्रिम टोकन राशि आवश्यक है। कारीगर तुरंत आपके विनिर्देशों के अनुसार सामग्री की खरीद और हस्तशिल्प शुरू करते हैं।'
                  : 'The advance payment is required to initiate your custom order. Verified artisans and studios immediately begin sourcing personalized materials and crafting your piece upon payment confirmation.'}
              </p>
            </div>
          </div>

          {/* Select Payment Method */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              Select Payment Method
            </label>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('upi')}
                className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center justify-center space-y-1.5 cursor-pointer ${
                  paymentMethod === 'upi'
                    ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/20 font-bold'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <QrCode className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span className="text-xs">UPI / QR</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center justify-center space-y-1.5 cursor-pointer ${
                  paymentMethod === 'card'
                    ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/20 font-bold'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs">Card</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('netbanking')}
                className={`p-3 rounded-xl border text-center transition-all flex flex-col items-center justify-center space-y-1.5 cursor-pointer ${
                  paymentMethod === 'netbanking'
                    ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/20 font-bold'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Building2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs">NetBanking</span>
              </button>
            </div>

            {paymentError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-bold animate-in fade-in">
                ⚠️ {paymentError}
              </div>
            )}

            {/* Sub-inputs */}
            {paymentMethod === 'upi' && (
              <div className="bg-slate-50 dark:bg-[#111E3A] p-4 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {language === 'hi' ? 'मोबाइल UPI इंटेंट (1-टैप ऐप ओपन)' : 'Native Mobile UPI Deep-Linking'}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/30">
                    Zero Fees • Auto-Redirect
                  </span>
                </div>

                {officialVpa ? (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      {language === 'hi' ? 'फ़ोन में सीधे UPI ऐप खोलें:' : 'Tap to open installed app on your phone:'}
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={upiIntentUri}
                        className="p-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-extrabold flex items-center justify-between shadow-xs active:scale-98 transition-all"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">🟢</span>
                          <div className="text-left">
                            <span className="block leading-none">Google Pay</span>
                            <span className="text-[9px] text-emerald-200 font-normal">₹{payableNowAmount}</span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-200" />
                      </a>

                      <a
                        href={upiIntentUri}
                        className="p-2.5 bg-gradient-to-r from-purple-700 to-indigo-800 hover:from-purple-800 hover:to-indigo-900 text-white rounded-xl text-xs font-extrabold flex items-center justify-between shadow-xs active:scale-98 transition-all"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">🟣</span>
                          <div className="text-left">
                            <span className="block leading-none">PhonePe</span>
                            <span className="text-[9px] text-purple-200 font-normal">₹{payableNowAmount}</span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-purple-200" />
                      </a>

                      <a
                        href={upiIntentUri}
                        className="p-2.5 bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white rounded-xl text-xs font-extrabold flex items-center justify-between shadow-xs active:scale-98 transition-all"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">🔵</span>
                          <div className="text-left">
                            <span className="block leading-none">Paytm</span>
                            <span className="text-[9px] text-sky-200 font-normal">₹{payableNowAmount}</span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-sky-200" />
                      </a>

                      <a
                        href={upiIntentUri}
                        className="p-2.5 bg-gradient-to-r from-amber-600 to-orange-700 hover:from-amber-700 hover:to-orange-800 text-white rounded-xl text-xs font-extrabold flex items-center justify-between shadow-xs active:scale-98 transition-all"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">🟠</span>
                          <div className="text-left">
                            <span className="block leading-none">BHIM / Any UPI</span>
                            <span className="text-[9px] text-amber-200 font-normal">₹{payableNowAmount}</span>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-amber-200" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-[11px] text-amber-900 dark:text-amber-200 font-semibold">
                    Escrow UPI VPA is not configured on this server yet. Contact platform admin or configure Founder VPA in Financial Settings.
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                  <div>
                    <label className="text-[11px] text-slate-700 dark:text-slate-300 font-bold block mb-1">
                      {language === 'hi' ? 'आपकी UPI ID / VPA (वैकल्पिक):' : 'Your UPI ID / VPA (Optional):'}
                    </label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0D1730] rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none font-extrabold text-slate-800 dark:text-slate-100"
                      placeholder="name@okaxis or phone@ybl"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-800 dark:text-slate-200 font-black block mb-1">
                      {language === 'hi' ? 'UPI रेफरेंस / 12-अंक UTR नंबर *' : 'UPI Reference / 12-Digit UTR Number *'}
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 18))}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0D1730] rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none font-extrabold text-slate-900 dark:text-white"
                      placeholder="Enter 12-digit UTR from payment receipt"
                    />
                  </div>
                </div>

                {officialVpa && (
                  <div className="p-3 bg-white dark:bg-[#0D1730] rounded-xl border border-slate-200 dark:border-slate-700 text-center space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-black">
                        {language === 'hi' ? 'एस्क्रो UPI VPA आईडी' : `Escrow VPA • ${officialPayeeName}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyVpa(officialVpa)}
                        className="px-2 py-0.5 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40 text-[10px] font-extrabold rounded-lg flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                      >
                        {copiedVpa ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-700 dark:text-emerald-300">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-amber-700 dark:text-amber-300" />
                            <span>Copy VPA</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="w-32 h-32 mx-auto bg-white p-1.5 rounded-xl flex items-center justify-center border border-slate-200 shadow-inner">
                      {qrDataUrl ? (
                        <img src={qrDataUrl} alt="Scannable NVIEL UPI QR Code" className="w-28 h-28 rounded-lg object-contain" />
                      ) : (
                        <QrCode className="w-20 h-20 text-teal-900" />
                      )}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-lg flex items-center justify-between">
                      <span>{officialVpa}</span>
                      <span className="text-amber-700 dark:text-amber-400 font-black">₹{payableNowAmount}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'card' && (
              <div className="bg-slate-50 dark:bg-[#111E3A] p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                {!gatewayStatus.razorpayConfigured ? (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <span className="font-black block">Card Gateway Currently Unavailable</span>
                    <p className="text-[11px]">
                      Live Razorpay merchant keys are not active on this server. Please use <strong>UPI / QR</strong> with your transaction UTR for instant escrow confirmation.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 bg-white dark:bg-[#0D1730] border border-emerald-200 dark:border-emerald-700/50 rounded-xl space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-black text-teal-950 dark:text-white">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Razorpay Encrypted Card Checkout</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Card numbers and CVV are entered strictly inside the official PCI-DSS certified Razorpay 3D-Secure window — never stored on our servers.
                    </p>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'netbanking' && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                {!gatewayStatus.razorpayConfigured ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                    <span className="font-black block">NetBanking Gateway Currently Unavailable</span>
                    <p className="text-[11px]">
                      Live Razorpay merchant keys are not active on this server. Please use <strong>UPI / QR</strong> with your transaction UTR for instant escrow confirmation.
                    </p>
                  </div>
                ) : (
                  <>
                    <span className="text-xs font-black text-slate-800 block">
                      Select NetBanking Bank
                    </span>
                    <select
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-extrabold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="HDFC Bank">HDFC Bank NetBanking</option>
                      <option value="ICICI Bank">ICICI Bank Internet Banking</option>
                      <option value="State Bank of India">State Bank of India (SBI)</option>
                      <option value="Axis Bank">Axis Bank Internet Banking</option>
                      <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                      <option value="Punjab National Bank">Punjab National Bank</option>
                    </select>
                    <p className="text-[10px] text-slate-500">
                      You will be securely redirected to {selectedBank}&apos;s gateway to authorize your escrow payment of ₹{payableNowAmount.toLocaleString('en-IN')}.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Action Button */}
          {paymentSuccess ? (
            <div className="bg-emerald-600 text-white p-4 rounded-2xl text-center space-y-1.5 animate-fadeIn">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-200" />
              <span className="font-black text-base block">
                {isBalanceMode
                  ? `₹${payableNowAmount.toLocaleString('en-IN')} Final Balance Paid! Escrow Cleared.`
                  : paymentPlan === 'partial_50_50'
                  ? `₹${payableNowAmount.toLocaleString('en-IN')} (50% Advance) Secured in Nviel Escrow!`
                  : `₹${payableNowAmount.toLocaleString('en-IN')} Payment Secured in Nviel Escrow!`}
              </span>
              <p className="text-xs text-emerald-100 font-bold">
                Transaction Ref: {txnId}
              </p>
              <p className="text-[11px] text-emerald-100">
                {isBalanceMode
                  ? 'Remaining balance confirmed. The artisan has been paid and order marked completed.'
                  : paymentPlan === 'partial_50_50'
                  ? `Artisan studio notified to begin crafting. Remaining ₹${remainingAmount.toLocaleString('en-IN')} (50%) payable upon physical delivery.`
                  : 'Order status updated to "In Production". Funds held until you confirm final delivery.'}
              </p>
            </div>
          ) : (
            <button
              onClick={handlePay}
              disabled={isProcessing || ((paymentMethod === 'card' || paymentMethod === 'netbanking') && !gatewayStatus.razorpayConfigured)}
              className="w-full py-4 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 hover:to-orange-700 text-white font-black text-sm rounded-2xl shadow-lg shadow-orange-600/30 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              <span>
                {isProcessing
                  ? 'Verifying Nviel Payment...'
                  : isBalanceMode
                  ? `Verify & Pay Final Balance (₹${payableNowAmount.toLocaleString('en-IN')})`
                  : paymentPlan === 'partial_50_50'
                  ? `Verify & Pay 50% Advance (₹${payableNowAmount.toLocaleString('en-IN')})`
                  : `Verify & Pay ₹${payableNowAmount.toLocaleString('en-IN')} (100% Escrow)`}
              </span>
            </button>
          )}

          <p className="text-[10px] text-center text-slate-400">
            256-Bit Bank-Grade SSL Encryption • Guaranteed Money Back Policy
          </p>
        </div>
      </div>
    </div>
  );
};
