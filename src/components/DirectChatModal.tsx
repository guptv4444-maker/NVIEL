import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { CustomRequest, CreatorBid, UserRole } from '../types';
import { sanitizeInput, validateUPIId } from '../utils/security';
import { sendEmailNotification } from '../utils/emailNotifier';
import { useBackButton } from '../utils/useBackButton';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { CurrencySelectorInline } from './CurrencySelectorInline';
import { copyToClipboard } from '../utils/clipboard';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { loadRazorpayScript, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';
import {
  X,
  Send,
  Camera,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Lock,
  Building,
  UserCheck,
  QrCode,
  CreditCard,
  Building2,
  ArrowLeft,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  Sparkles,
  Loader2
} from 'lucide-react';

import {
  subscribeToChat,
  saveChatMessage,
  buildChatParticipants,
  lockPriceInChat,
  sendChatTyping,
  ChatMessage,
  LockedDeal,
  ChatPresenceState
} from '../lib/chatMessages';
import { ensureMarketplaceStream, settleOrderBalanceSync } from '../lib/firestoreRequests';
import { auth } from '../lib/firebase';
import { getActiveSession, getActiveSessionToken } from '../lib/sessionManager';
import { compressImageFile } from '../utils/imageCompressor';

interface DirectChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: CustomRequest;
  bid: CreatorBid;
  currentUserRole: UserRole;
  currentUserName: string;
  currentUserAvatar?: string;
  onInitiatePayment?: (request: CustomRequest, bid: CreatorBid) => void;
  onPaymentCompleted?: (
    requestId: string,
    bidId: string,
    amount: number,
    paymentPlan: 'full' | 'partial_50_50',
    depositAmount: number,
    remainingAmount: number,
    transactionId: string
  ) => void;
  onBalanceSettled?: (requestId: string, txnId: string) => void;
  onRequestUpdated?: (updatedRequest: CustomRequest) => void;
}

export const DirectChatModal: React.FC<DirectChatModalProps> = ({
  isOpen,
  onClose,
  request,
  bid,
  currentUserRole,
  currentUserName,
  currentUserAvatar,
  onInitiatePayment,
  onPaymentCompleted,
  onBalanceSettled,
  onRequestUpdated
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const { formatPrice, isConverted } = useCurrency();
  useBackButton(isOpen, onClose, 'directChatModal');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lockedDeal, setLockedDeal] = useState<LockedDeal | null>(null);
  const [presence, setPresence] = useState<ChatPresenceState>({
    onlineUserIds: [],
    counterpartyOnline: false,
    totalOnline: 0
  });
  const [counterpartyTyping, setCounterpartyTyping] = useState<{
    userName: string;
    active: boolean;
  } | null>(null);

  const [inputMessage, setInputMessage] = useState('');
  const [attachedImage, setAttachedImage] = useState<string>('');
  const [attachedImageName, setAttachedImageName] = useState<string>('');
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Price Lock Modal State (for Independent Artist / Small Business)
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerPrice, setOfferPrice] = useState<number>(bid.priceQuote || request.budgetMax || 1500);
  const [offerDays, setOfferDays] = useState<number>(bid.completionDays || request.deadlineDays || 5);
  const [offerNotes, setOfferNotes] = useState<string>('');
  const [isLockingPrice, setIsLockingPrice] = useState(false);
  const [lockError, setLockError] = useState('');
  const [detectedPriceIntent, setDetectedPriceIntent] = useState<{ amount: number; days: number } | null>(null);

  // Direct In-Chat Checkout State (for Customer)
  const [checkoutMode, setCheckoutMode] = useState<'none' | 'escrow' | 'balance'>('none');
  const [paymentPlan, setPaymentPlan] = useState<'partial_50_50' | 'full'>('partial_50_50');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [checkoutSuccessTxn, setCheckoutSuccessTxn] = useState<string | null>(null);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [gatewayStatus, setGatewayStatus] = useState<{
    razorpayConfigured: boolean;
    upiId: string;
    payeeName: string;
  }>({
    razorpayConfigured: false,
    upiId: '',
    payeeName: 'NVIEL Creator Platform'
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteTypingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);

  // Subscribe to real-time SSE + Firestore + REST chat state
  useEffect(() => {
    if (!isOpen) return;

    ensureMarketplaceStream();
    setCheckoutMode('none');
    setCheckoutSuccessTxn(null);
    setPaymentError('');
    setLockError('');

    const myUid = auth?.currentUser?.uid || getActiveSession()?.userId;

    const unsubscribe = subscribeToChat(
      request.id,
      (liveMessages) => {
        setMessages(liveMessages || []);
      },
      {
        onLockedDeal: (deal) => {
          setLockedDeal(deal);
        },
        onPresence: (p) => {
          setPresence(p);
        },
        onRequestUpdated: (updatedReq) => {
          if (updatedReq?.id === request.id && onRequestUpdated) {
            onRequestUpdated(updatedReq);
          }
        },
        onTyping: (evt) => {
          if (myUid && evt.userId === myUid) return;
          if (!evt.isTyping) {
            setCounterpartyTyping(null);
            return;
          }
          setCounterpartyTyping({ userName: evt.userName, active: true });
          if (remoteTypingClearRef.current) clearTimeout(remoteTypingClearRef.current);
          remoteTypingClearRef.current = setTimeout(() => {
            setCounterpartyTyping(null);
          }, 3500);
        }
      }
    );

    return () => {
      unsubscribe();
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (remoteTypingClearRef.current) clearTimeout(remoteTypingClearRef.current);
      sendChatTyping(request.id, false, currentUserName);
    };
  }, [isOpen, request.id, bid.id]);

  // Derived authoritative pricing & lock state
  const latestOfferMsg = [...messages].reverse().find((m) => m.offerProposal);
  const latestOffer = latestOfferMsg?.offerProposal;
  const isFinalPriceDecided = Boolean(
    lockedDeal || latestOffer || request.status !== 'open'
  );
  const finalPrice =
    lockedDeal?.finalAmount ||
    latestOffer?.finalAmount ||
    bid.priceQuote ||
    request.budgetMax ||
    0;
  const finalDays =
    lockedDeal?.completionDays ||
    latestOffer?.completionDays ||
    bid.completionDays ||
    request.deadlineDays ||
    5;
  const isPaidOrAccepted = Boolean(
    lockedDeal?.status === 'paid' ||
      latestOffer?.accepted ||
      request.status === 'payment_held' ||
      request.status === 'in_production' ||
      request.status === 'shipped' ||
      request.status === 'completed'
  );
  const hasUnpaidBalance = Boolean(
    isPaidOrAccepted &&
      request.paymentPlan === 'partial_50_50' &&
      !request.remainingPaid &&
      (request.remainingAmount || 0) > 0
  );

  const depositAmount = lockedDeal?.depositAmount || Math.round(finalPrice * 0.5);
  const remainingAmount = lockedDeal?.remainingAmount || finalPrice - depositAmount;
  const balanceDueAmount = request.remainingAmount || remainingAmount;
  const payableNowAmount =
    checkoutMode === 'balance'
      ? balanceDueAmount
      : paymentPlan === 'partial_50_50'
      ? depositAmount
      : finalPrice;

  // Fetch gateway methods when in-chat checkout sheet opens
  useEffect(() => {
    if (!isOpen || checkoutMode === 'none') return;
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
  }, [isOpen, checkoutMode]);

  const upiIntentUri =
    gatewayStatus.upiId && payableNowAmount > 0
      ? buildUpiIntentUri({
          upiId: gatewayStatus.upiId,
          payeeName: gatewayStatus.payeeName || 'NVIEL Creator Platform',
          amount: payableNowAmount,
          note: `Nviel_Order_${request.id.slice(0, 8)}`
        })
      : '';

  useEffect(() => {
    if (!isOpen || checkoutMode === 'none' || !upiIntentUri || payableNowAmount <= 0) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiIntentUri, { width: 200, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen, checkoutMode, upiIntentUri, payableNowAmount]);

  // Detect price intent in creator input so they can one-tap lock final price
  useEffect(() => {
    if (!inputMessage || currentUserRole !== 'creator' || isFinalPriceDecided) {
      setDetectedPriceIntent(null);
      return;
    }
    const priceMatch =
      inputMessage.match(/(?:₹|rs\.?|inr|price|amount|quote|total|for)\s*(\d{3,6})/i) ||
      inputMessage.match(/(\d{3,6})\s*(?:rs|inr|rupees)/i);
    const daysMatch = inputMessage.match(/(\d{1,2})\s*(?:days|day)/i);

    if (priceMatch) {
      const amount = parseInt(priceMatch[1], 10);
      const days = daysMatch ? parseInt(daysMatch[1], 10) : bid.completionDays || 5;
      if (amount >= 100 && amount <= 1000000) {
        setDetectedPriceIntent({ amount, days });
        return;
      }
    }
    setDetectedPriceIntent(null);
  }, [inputMessage, currentUserRole, isFinalPriceDecided, bid.completionDays]);

  useEffect(() => {
    if (checkoutMode === 'none') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, counterpartyTyping?.active, checkoutMode]);

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  const handleInputChanged = (val: string) => {
    setInputMessage(val);
    const now = Date.now();
    if (val.trim().length > 0 && now - lastTypingSentAtRef.current > 1800) {
      lastTypingSentAtRef.current = now;
      sendChatTyping(request.id, true, currentUserName);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      sendChatTyping(request.id, false, currentUserName);
    }, 2200);
  };

  const handleSendMessage = (textToSend?: string, offerPayload?: ChatMessage['offerProposal']) => {
    const rawText = (textToSend || inputMessage).trim();
    const messageText = sanitizeInput(rawText);
    if (!messageText && !attachedImage && !offerPayload) return;

    const activeUid = auth?.currentUser?.uid || getActiveSession()?.userId;
    const resolvedCustomerId = request.customerId || (currentUserRole === 'customer' ? activeUid : undefined);
    const resolvedCreatorId =
      bid.creatorId || request.currentAssignedCreatorId || (currentUserRole === 'creator' ? activeUid : undefined);
    const participants = buildChatParticipants(resolvedCustomerId, resolvedCreatorId);

    const newMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      requestId: request.id,
      bidId: bid.id,
      customerId: resolvedCustomerId,
      creatorId: resolvedCreatorId,
      participants,
      senderRole: currentUserRole === 'admin' ? 'system' : currentUserRole,
      senderName: currentUserName,
      senderAvatar: currentUserAvatar || (currentUserRole === 'customer' ? '' : bid.creatorAvatar || ''),
      text: messageText,
      imageUrl: attachedImage || undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMillis: Date.now(),
      offerProposal: offerPayload
    };

    setMessages((prev) => (prev.some((m) => m.id === newMessage.id) ? prev : [...prev, newMessage]));
    saveChatMessage(newMessage);
    sendChatTyping(request.id, false, currentUserName);
    setInputMessage('');
    setAttachedImage('');
    setAttachedImageName('');
    setDetectedPriceIntent(null);

    if (currentUserRole === 'creator' && request.customerEmail) {
      sendEmailNotification({
        recipientEmail: request.customerEmail,
        recipientName: request.customerName || 'Valued Customer',
        recipientRole: 'customer',
        type: offerPayload ? 'chat_price_offer' : 'new_request_alert',
        subject: `New Message from ${bid.businessName || bid.creatorName} for "${request.title}"`,
        title: `Direct Chat Update from ${bid.businessName || bid.creatorName}`,
        bodyText: messageText,
        keyDetails: [
          { label: 'Studio / Artist', value: bid.businessName || bid.creatorName },
          { label: 'Order Item', value: request.title },
          { label: 'Delivery Estimate', value: `${offerPayload?.completionDays || finalDays} Days` }
        ],
        actionLabel: 'Open Direct Chat',
        actionUrl: '#',
        requestId: request.id
      }).catch(() => {});
    } else if (currentUserRole === 'customer' && ((bid as any).creatorEmail || (bid as any).email)) {
      sendEmailNotification({
        recipientEmail: (bid as any).creatorEmail || (bid as any).email,
        recipientName: bid.businessName || bid.creatorName,
        recipientRole: bid.creatorType === 'small_business' ? 'small_business' : 'creator',
        type: 'new_request_alert',
        subject: `Customer Message from ${request.customerName} on "${request.title}"`,
        title: `New Customer Message from ${request.customerName}`,
        bodyText: messageText,
        keyDetails: [
          { label: 'Customer', value: request.customerName },
          { label: 'Order Item', value: request.title }
        ],
        actionLabel: 'Open Studio Chat',
        actionUrl: '#',
        requestId: request.id
      }).catch(() => {});
    }
  };

  const handleLockPriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockError('');
    if (!offerPrice || offerPrice < 100 || offerPrice > 1000000) {
      setLockError(isHi ? 'मूल्य ₹100 से ₹10,00,000 के बीच होना चाहिए।' : 'Price must be between ₹100 and ₹10,00,000.');
      return;
    }
    if (!offerDays || offerDays < 1 || offerDays > 90) {
      setLockError(isHi ? 'डिलीवरी समय 1 से 90 दिन के बीच होना चाहिए।' : 'Completion timeline must be between 1 and 90 days.');
      return;
    }

    setIsLockingPrice(true);
    const result = await lockPriceInChat({
      requestId: request.id,
      bidId: bid.id,
      customerId: request.customerId,
      creatorDisplayName: currentUserName || bid.businessName || bid.creatorName,
      finalAmount: Math.round(offerPrice),
      completionDays: Math.round(offerDays),
      notes: offerNotes ? sanitizeInput(offerNotes) : 'Final agreed custom price locked in chat.'
    });
    setIsLockingPrice(false);

    if (!result.success) {
      setLockError(result.error || 'Could not lock final price.');
      if (result.lockedDeal) {
        setLockedDeal(result.lockedDeal);
      }
      return;
    }

    if (result.lockedDeal) {
      setLockedDeal(result.lockedDeal);
    }
    if (result.request && onRequestUpdated) {
      onRequestUpdated(result.request);
    }
    setShowOfferModal(false);
    setOfferNotes('');

    if (request.customerEmail) {
      sendEmailNotification({
        recipientEmail: request.customerEmail,
        recipientName: request.customerName || 'Valued Customer',
        recipientRole: 'customer',
        type: 'chat_price_offer',
        subject: `Final Price Locked (₹${Math.round(offerPrice).toLocaleString('en-IN')}) for "${request.title}"`,
        title: `Final Price Ready for Escrow Payment`,
        bodyText: `${bid.businessName || bid.creatorName} locked the final agreed price at ₹${Math.round(offerPrice).toLocaleString('en-IN')} (${Math.round(offerDays)} days). Open chat to pay directly inside NVIEL.`,
        keyDetails: [
          { label: 'Studio / Artist', value: bid.businessName || bid.creatorName },
          { label: 'Agreed Price', value: `₹${Math.round(offerPrice).toLocaleString('en-IN')}` },
          { label: 'Delivery Timeline', value: `${Math.round(offerDays)} Days` }
        ],
        actionLabel: 'Pay in Chat',
        actionUrl: '#',
        requestId: request.id
      }).catch(() => {});
    }
  };

  const handleOpenInChatCheckout = (targetMode: 'escrow' | 'balance' = 'escrow') => {
    setPaymentError('');
    setCheckoutSuccessTxn(null);
    setUtrNumber('');
    setCheckoutMode(targetMode);
  };

  const finalizeInChatPayment = async (confirmedTxn: string, methodLabel: 'upi' | 'card' | 'netbanking', utr?: string) => {
    const isBalance = checkoutMode === 'balance';
    const resolvedBidId =
      lockedDeal?.bidId ||
      (request.bids?.find((b) => b.id === bid.id)?.id) ||
      request.selectedBidId ||
      bid.id;

    if (isBalance) {
      await settleOrderBalanceSync(request.id, {
        transactionId: confirmedTxn,
        utr,
        paymentMethod: methodLabel
      });
      onBalanceSettled?.(request.id, confirmedTxn);
    } else {
      onPaymentCompleted?.(
        request.id,
        resolvedBidId,
        payableNowAmount,
        paymentPlan,
        paymentPlan === 'partial_50_50' ? depositAmount : payableNowAmount,
        paymentPlan === 'partial_50_50' ? remainingAmount : 0,
        confirmedTxn
      );
    }

    const activeUid = auth?.currentUser?.uid || getActiveSession()?.userId;
    const resolvedCustomerId = request.customerId || activeUid;
    const resolvedCreatorId = bid.creatorId || request.currentAssignedCreatorId || lockedDeal?.creatorId;
    const participants = buildChatParticipants(resolvedCustomerId, resolvedCreatorId);

    if (lockedDeal) {
      setLockedDeal({
        ...lockedDeal,
        status: 'paid',
        paidTransactionId: confirmedTxn,
        paidAt: new Date().toISOString()
      });
    }

    const confirmationMsg: ChatMessage = {
      id: `msg-pay-${Date.now()}`,
      requestId: request.id,
      bidId: resolvedBidId,
      customerId: resolvedCustomerId,
      creatorId: resolvedCreatorId,
      participants,
      senderRole: 'customer',
      senderName: currentUserName,
      senderAvatar: currentUserAvatar,
      text: isBalance
        ? `Remaining balance (₹${payableNowAmount.toLocaleString('en-IN')}) verified in NVIEL Escrow. Reference: ${confirmedTxn}.`
        : `Escrow payment of ₹${payableNowAmount.toLocaleString('en-IN')} (${paymentPlan === 'partial_50_50' ? '50% Cashless Advance' : '100% Full Escrow'}) verified. Reference: ${confirmedTxn}. Chat is unlocked for crafting updates.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMillis: Date.now(),
      offerProposal: {
        finalAmount: finalPrice,
        completionDays: finalDays,
        notes: lockedDeal?.notes || latestOffer?.notes,
        accepted: true,
        acceptedAt: new Date().toISOString()
      }
    };
    saveChatMessage(confirmationMsg);

    setCheckoutSuccessTxn(confirmedTxn);
    setIsProcessingPayment(false);
  };

  const handlePayDirectlyInChat = async () => {
    setPaymentError('');
    const sessionToken = getActiveSessionToken();
    const activeSession = getActiveSession();
    const activeCustomerId = request.customerId || auth.currentUser?.uid || activeSession?.userId || '';

    if (!sessionToken || !activeCustomerId) {
      setPaymentError(isHi ? 'भुगतान करने के लिए कृपया अपने खाते में लॉगिन करें।' : 'Please sign in with your verified account before completing escrow payment.');
      return;
    }

    const cleanUpi = sanitizeInput(upiId.trim());
    const utrValidation = validateUtrFormat(utrNumber);
    const cleanUtr = utrValidation.clean;

    if (paymentMethod === 'upi') {
      if (cleanUpi && !validateUPIId(cleanUpi)) {
        setPaymentError('Please enter a valid UPI ID (e.g. name@okaxis, phone@ybl).');
        return;
      }
      if (!utrValidation.valid) {
        setPaymentError(utrValidation.error || 'Please enter a valid 12-digit UPI UTR reference number.');
        return;
      }
    } else if (!gatewayStatus.razorpayConfigured) {
      setPaymentError('Card and NetBanking checkout require live Razorpay merchant credentials. Complete payment via Verified UPI + UTR.');
      return;
    }

    setIsProcessingPayment(true);
    try {
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
        'x-nviel-session-token': sessionToken
      };

      const isBalance = checkoutMode === 'balance';
      const resolvedBidId = lockedDeal?.bidId || bid.id || request.selectedBidId || 'chat_agreed_bid';
      const resolvedCreatorId = bid.creatorId || request.currentAssignedCreatorId || lockedDeal?.creatorId || '';
      const resolvedCreatorName = bid.businessName || bid.creatorName || request.currentAssignedCreatorName || 'Verified Studio';
      const resolvedCreatorType = bid.creatorType || request.currentAssignedCreatorType || 'individual_artist';

      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: payableNowAmount,
          currency: 'INR',
          requestId: request.id,
          bidId: resolvedBidId,
          orderTitle: isBalance ? `Final Balance: ${request.title}` : request.title,
          customerId: activeCustomerId,
          customerName: request.customerName || auth.currentUser?.displayName || activeSession?.name || '',
          customerEmail: auth.currentUser?.email || activeSession?.email || '',
          creatorId: resolvedCreatorId,
          creatorName: resolvedCreatorName,
          creatorType: resolvedCreatorType,
          receipt: `rcpt_${request.id.slice(0, 8)}_chat`,
          notes: {
            requestId: request.id,
            bidId: resolvedBidId,
            creatorName: resolvedCreatorName,
            isBalanceMode: isBalance ? 'true' : 'false',
            paymentPlan: isBalance ? 'balance_settlement' : paymentPlan,
            depositAmount: String(depositAmount),
            remainingAmount: String(remainingAmount),
            paidNow: String(payableNowAmount),
            totalOrderValue: String(finalPrice)
          }
        })
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData?.orderId) {
        throw new Error(orderData?.error || 'Could not initialize escrow order on server.');
      }

      if (paymentMethod === 'upi') {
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
        await finalizeInChatPayment(confirmedTxn, 'upi', cleanUtr);
        return;
      }

      if (!orderData.keyId) {
        throw new Error('Live Razorpay Checkout key is unavailable. Use Verified UPI + UTR.');
      }

      const sdkReady = await loadRazorpayScript();
      if (!sdkReady || typeof (window as any).Razorpay !== 'function') {
        throw new Error('Unable to load Razorpay Checkout SDK.');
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
            const confirmedTxn = verifyData.transactionId || rzpResponse.razorpay_payment_id;
            await finalizeInChatPayment(confirmedTxn, paymentMethod);
          } catch (err: any) {
            setIsProcessingPayment(false);
            setPaymentError(err?.message || 'Payment verification failed.');
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessingPayment(false);
            setPaymentError('Payment window closed before completion.');
          }
        }
      });
      rzp.on('payment.failed', (resp: any) => {
        setIsProcessingPayment(false);
        setPaymentError(resp?.error?.description || 'Payment failed at gateway.');
      });
      rzp.open();
    } catch (err: any) {
      setIsProcessingPayment(false);
      setPaymentError(err?.message || 'Payment verification failed.');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.8 });
      setAttachedImage(compressed.dataUrl);
      setAttachedImageName(file.name);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setAttachedImage(reader.result);
          setAttachedImageName(file.name);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCopyVpa = async (vpa: string) => {
    const ok = await copyToClipboard(vpa);
    if (ok) {
      setCopiedVpa(true);
      setTimeout(() => setCopiedVpa(false), 3000);
    }
  };

  const quickQuestions = [
    isHi ? 'क्या आप सामग्री की तस्वीरें भेज सकते हैं?' : 'Can you share material photos?',
    isHi ? 'क्या कस्टम टेक्स्ट उकेरा जा सकता है?' : 'Can we add custom engraving or personalization?',
    isHi ? 'आपकी अंतिम कीमत और डिलीवरी समय क्या है?' : 'What is your final agreed price and timeline?'
  ];

  const counterpartyName =
    currentUserRole === 'customer'
      ? bid.businessName || bid.creatorName
      : request.customerName || 'Customer';
  const counterpartyAvatar =
    currentUserRole === 'customer' ? bid.creatorAvatar : undefined;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/75 dark:bg-black/85 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-150 overflow-hidden max-w-full">
      <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col h-[92dvh] sm:h-[88dvh] max-h-[92dvh] sm:max-h-[88dvh] overflow-hidden min-w-0 max-w-full shrink-0">
        {/* Mobile Pull Handle */}
        <div
          {...swipeHandlers}
          className="sm:hidden bg-slate-900 dark:bg-[#091224] pt-2.5 pb-1.5 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-slate-800"
        >
          <div className="w-10 h-1 bg-slate-500/70 rounded-full" />
        </div>

        {/* CLEAN HEADER */}
        <div
          {...swipeHandlers}
          className="px-4 py-3 sm:px-5 sm:py-3.5 bg-slate-900 dark:bg-[#091224] text-white flex items-center justify-between shrink-0 border-b border-slate-800 gap-3 min-w-0"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {counterpartyAvatar ? (
              <img
                src={counterpartyAvatar}
                alt={counterpartyName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-teal-800 text-amber-300 font-bold text-sm flex items-center justify-center border border-slate-700 shrink-0">
                {counterpartyName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-bold text-sm sm:text-base text-white truncate">
                  {counterpartyName}
                </h3>
                {currentUserRole === 'customer' && (
                  <span className="text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 shrink-0">
                    {bid.creatorType === 'small_business' ? (
                      <>
                        <Building className="w-3 h-3 text-sky-400" />
                        <span>{isHi ? 'स्टूडियो' : 'Small Business'}</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3 h-3 text-emerald-400" />
                        <span>{isHi ? 'कलाकार' : 'Solo Artist'}</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5 truncate">
                <span className={presence.counterpartyOnline ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                  {presence.counterpartyOnline
                    ? isHi ? 'अभी ऑनलाइन' : 'Online now'
                    : isHi ? 'तुरंत पुश व ईमेल सक्रिय' : 'Instant Push & Email active'}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-400 truncate">
                  {bid.creatorCity || request.customerCity || 'Global Commission'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isFinalPriceDecided ? (
              <div className="px-3 py-1.5 bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs rounded-xl flex items-center gap-1.5 tabular-nums shrink-0">
                <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{formatPrice(finalPrice)}</span>
                <span className="text-slate-400">·</span>
                <span className={isPaidOrAccepted ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>
                  {isPaidOrAccepted ? (isHi ? 'एस्क्रो में सुरक्षित' : 'In Escrow') : (isHi ? 'लॉक्ड' : 'Locked')}
                </span>
              </div>
            ) : currentUserRole === 'creator' ? (
              <button
                type="button"
                onClick={() => {
                  setOfferPrice(finalPrice || 1500);
                  setOfferDays(finalDays || 5);
                  setLockError('');
                  setShowOfferModal(true);
                }}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{isHi ? 'अंतिम मूल्य लॉक करें' : 'Lock Final Price'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* SUBHEADER: ORDER BRIEF + ESCROW TRUST NOTICE + QUICK PAY TRIGGER */}
        <div className="bg-slate-50 dark:bg-[#111E3A] px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 min-w-0">
              <span className="font-semibold truncate">{request.title}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-slate-500 dark:text-slate-400 shrink-0">{request.category}</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {isHi
                  ? 'केवल NVIEL इन-चैट एस्क्रो के माध्यम से भुगतान करें — सीधे नकद या बाहरी ट्रांसफर से बचें।'
                  : 'Pay strictly inside this NVIEL chat for 100% escrow protection — never send direct cash or external transfers.'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CurrencySelectorInline />
            {currentUserRole === 'customer' && !isPaidOrAccepted && checkoutMode === 'none' && finalPrice > 0 && (
              <button
                type="button"
                onClick={() => handleOpenInChatCheckout('escrow')}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 tabular-nums"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isFinalPriceDecided
                    ? `${isHi ? 'अभी भुगतान करें' : 'Pay in Chat'} · ${formatPrice(finalPrice)}`
                    : `${isHi ? 'एस्क्रो भुगतान' : 'Checkout'} · ${formatPrice(finalPrice)}`}
                </span>
              </button>
            )}
            {currentUserRole === 'customer' && hasUnpaidBalance && checkoutMode === 'none' && (
              <button
                type="button"
                onClick={() => handleOpenInChatCheckout('balance')}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 tabular-nums"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{isHi ? 'शेष 50% भुगतान करें' : `Pay 50% Balance · ${formatPrice(balanceDueAmount)}`}</span>
              </button>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VIEW 1: EMBEDDED DIRECT IN-CHAT CHECKOUT SHEET                            */}
        {/* ========================================================================= */}
        {checkoutMode !== 'none' ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-50 dark:bg-[#081022] space-y-4 overscroll-contain">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setCheckoutMode('none');
                  setPaymentError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-cyan-300 cursor-pointer py-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{isHi ? 'चैट पर वापस जाएं' : 'Back to Chat'}</span>
              </button>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4" />
                <span>{isHi ? 'सीधा इन-चैट एस्क्रो चेकआउट' : 'Direct In-Chat Escrow Checkout'}</span>
              </span>
            </div>

            {checkoutSuccessTxn ? (
              <div className="bg-white dark:bg-[#111E3A] border border-emerald-200 dark:border-emerald-800 rounded-2xl p-6 text-center space-y-4 shadow-sm">
                <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                    {isHi ? 'भुगतान सत्यापित व एस्क्रो में सुरक्षित!' : 'Payment Verified & Secured in Escrow'}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatPrice(payableNowAmount, { showOriginalInr: true })} · {isHi ? 'संदर्भ:' : 'Transaction ID:'}{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{checkoutSuccessTxn}</span>
                  </p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                  {isHi
                    ? 'आपकी चैट अब निर्माण और डिलीवरी अपडेट के लिए अनलॉक है। डिलीवरी की पुष्टि होने तक आपका पैसा सुरक्षित रहेगा।'
                    : 'Your direct chat is now unlocked for progress photos, production milestones, and delivery updates. Funds stay safely protected until you confirm receipt.'}
                </p>
                <button
                  type="button"
                  onClick={() => setCheckoutMode('none')}
                  className="px-5 py-2.5 bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  {isHi ? 'चैट थ्रेड देखें' : 'Return to Live Chat'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Summary Card */}
                <div className="bg-white dark:bg-[#111E3A] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {checkoutMode === 'balance'
                          ? isHi ? 'अंतिम 50% शेष भुगतान' : 'Final 50% Balance Settlement'
                          : isHi ? 'सहमत ऑर्डर राशि' : 'Agreed Commission Total'}
                      </p>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate mt-0.5">
                        {request.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {bid.businessName || bid.creatorName} · {finalDays} {isHi ? 'दिन डिलीवरी' : 'Days delivery'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatPrice(payableNowAmount)}
                      </p>
                      {isConverted && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          INR Settlement: ₹{payableNowAmount.toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Split Payment Plan Selector */}
                  {checkoutMode === 'escrow' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setPaymentPlan('partial_50_50')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          paymentPlan === 'partial_50_50'
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-500/10'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            50% Cashless Advance
                          </span>
                          <span className="text-xs font-bold text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                            {formatPrice(depositAmount)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                          Pay 50% online now + {formatPrice(remainingAmount)} online at delivery. No physical cash.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentPlan('full')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          paymentPlan === 'full'
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            100% Full Escrow
                          </span>
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                            {formatPrice(finalPrice)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                          Full amount held safely in escrow until delivery confirmation.
                        </p>
                      </button>
                    </div>
                  )}
                </div>

                {/* Payment Method Selector */}
                <div className="bg-white dark:bg-[#111E3A] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        paymentMethod === 'upi'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/30 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <QrCode className="w-4 h-4" />
                      <span>UPI / QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        paymentMethod === 'card'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/30 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('netbanking')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        paymentMethod === 'netbanking'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/30 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                      <span>NetBanking</span>
                    </button>
                  </div>

                  {paymentError && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs font-semibold text-red-700 dark:text-red-300">
                      {paymentError}
                    </div>
                  )}

                  {paymentMethod === 'upi' ? (
                    <div className="space-y-3">
                      {gatewayStatus.upiId ? (
                        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center p-3 bg-slate-50 dark:bg-[#0D1730] rounded-xl border border-slate-200 dark:border-slate-700">
                          {qrDataUrl && (
                            <div className="bg-white p-2 rounded-xl border border-slate-200 mx-auto">
                              <img src={qrDataUrl} alt="NVIEL Escrow UPI QR Code" className="w-32 h-32 object-contain" />
                            </div>
                          )}
                          <div className="space-y-2 text-xs min-w-0">
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                                Verified Escrow VPA · {gatewayStatus.payeeName}
                              </span>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-mono font-bold text-slate-900 dark:text-white break-all">
                                  {gatewayStatus.upiId}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyVpa(gatewayStatus.upiId)}
                                  className="px-2 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedVpa ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedVpa ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                            </div>

                            {upiIntentUri && (
                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <a
                                  href={upiIntentUri}
                                  className="px-3 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-between"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                                    GPay / PhonePe
                                  </span>
                                  <ExternalLink className="w-3 h-3 opacity-70" />
                                </a>
                                <a
                                  href={upiIntentUri}
                                  className="px-3 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-between"
                                >
                                  <span>Paytm / BHIM</span>
                                  <ExternalLink className="w-3 h-3 opacity-70" />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                          Escrow UPI VPA is not configured on this server yet. Contact platform support or configure VPA in Admin Settings.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                            Your UPI ID (Optional)
                          </label>
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="name@okaxis"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0D1730] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                            12-Digit UPI UTR Reference *
                          </label>
                          <input
                            type="text"
                            value={utrNumber}
                            onChange={(e) => setUtrNumber(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 18))}
                            placeholder="e.g. 429188301245"
                            className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0D1730] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1730] border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                      {gatewayStatus.razorpayConfigured ? (
                        <p>
                          Click confirm below to open the live Razorpay Checkout sheet for {paymentMethod === 'card' ? 'Credit / Debit Card' : 'NetBanking'} settlement in INR (₹{payableNowAmount.toLocaleString('en-IN')}).
                        </p>
                      ) : (
                        <p>
                          Live Card and NetBanking payments require server Razorpay merchant keys (`RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`). Please switch to Verified UPI + UTR above.
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isProcessingPayment || (paymentMethod !== 'upi' && !gatewayStatus.razorpayConfigured)}
                    onClick={handlePayDirectlyInChat}
                    className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer tabular-nums"
                  >
                    {isProcessingPayment ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isHi ? 'सत्यापन जारी है...' : 'Verifying Escrow Payment...'}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>
                          {isHi
                            ? `सत्यापित भुगतान करें · ${formatPrice(payableNowAmount)}`
                            : `Verify & Pay ${formatPrice(payableNowAmount)} in Chat`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ========================================================================= */
          /* VIEW 2: REAL-TIME MESSAGES THREAD                                         */
          /* ========================================================================= */
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-3.5 bg-slate-50/70 dark:bg-[#081022] min-w-0 max-w-full overscroll-contain">
              {/* Clean Inquiry Brief at Top When Conversation Is New */}
              {messages.length === 0 && (
                <div className="bg-white dark:bg-[#111E3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 text-center space-y-2 max-w-md mx-auto my-4">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {isHi ? 'सीधा कमीशन थ्रेड' : 'Direct Studio Commission Thread'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentUserRole === 'customer'
                      ? isHi
                        ? `${counterpartyName} से सामग्री, डिज़ाइन और डिलीवरी पर चर्चा करें। अंतिम मूल्य लॉक होने पर आप सीधे इस चैट से भुगतान कर सकते हैं।`
                        : `Discuss sizing, materials, and customization directly with ${counterpartyName}. Once the final price is locked, you can pay right inside this chat.`
                      : isHi
                      ? `${request.customerName} के साथ विवरण तय करें और तैयार होने पर 'Lock Final Price' चुनें ताकि ग्राहक सीधे चैट से भुगतान कर सके।`
                      : `Confirm design specifications with ${request.customerName}. When agreed, click "Lock Final Price" so the customer can pay directly inside this chat.`}
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                const isMe = msg.senderRole === currentUserRole;
                const offer = msg.offerProposal;
                const isAuthoritativeOffer = offer && msg.id === latestOfferMsg?.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 max-w-full min-w-0 ${isMe ? 'flex-row-reverse' : ''}`}
                  >
                    {msg.senderAvatar || (isMe ? currentUserAvatar : bid.creatorAvatar) ? (
                      <img
                        src={msg.senderAvatar || (isMe ? currentUserAvatar : bid.creatorAvatar)}
                        alt={msg.senderName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-teal-800 text-amber-300 font-bold text-xs flex items-center justify-center border border-slate-300 dark:border-slate-700 shrink-0 mt-0.5">
                        {(msg.senderName || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className={`max-w-[84%] sm:max-w-[78%] min-w-0 space-y-1.5 ${isMe ? 'items-end text-right' : 'items-start text-left'}`}>
                      <div className={`flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 px-1 ${isMe ? 'justify-end' : ''}`}>
                        <span className="font-semibold truncate">{msg.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 tabular-nums">{msg.timestamp}</span>
                      </div>

                      {msg.text || msg.imageUrl ? (
                        <div
                          className={`p-3 sm:p-3.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed min-w-0 max-w-full break-words ${
                            isMe
                              ? 'bg-teal-900 dark:bg-teal-700 text-white rounded-tr-xs'
                              : 'bg-white dark:bg-[#132040] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-xs'
                          }`}
                        >
                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                          {msg.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxImageUrl(msg.imageUrl || null)}
                              className="mt-2 block rounded-xl overflow-hidden border border-slate-500/20 max-w-full cursor-zoom-in"
                            >
                              <img
                                src={msg.imageUrl}
                                alt="Shared attachment"
                                referrerPolicy="no-referrer"
                                className="w-full max-h-52 object-cover rounded-lg"
                              />
                            </button>
                          )}
                        </div>
                      ) : null}

                      {/* Authoritative Final Locked Price Offer Card */}
                      {isAuthoritativeOffer && offer && (
                        <div className="p-4 bg-white dark:bg-[#111E3A] border border-amber-400/80 dark:border-amber-500/50 rounded-2xl shadow-sm space-y-3 text-slate-900 dark:text-slate-100 w-full min-w-0 text-left my-1.5">
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold text-xs">
                              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>{isHi ? 'अंतिम मूल्य लॉक्ड' : 'Final Agreed Price Locked'}</span>
                            </div>
                            <span
                              className={`text-xs font-bold flex items-center gap-1 ${
                                isPaidOrAccepted
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {isPaidOrAccepted ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{isHi ? 'एस्क्रो में सुरक्षित' : 'Paid & In Escrow'}</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>{isHi ? 'भुगतान के लिए तैयार' : 'Ready to Pay'}</span>
                                </>
                              )}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between flex-wrap gap-2">
                            <div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {isHi ? 'सहमत राशि' : 'Agreed Final Amount'}
                              </p>
                              <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                                {formatPrice(offer.finalAmount, { showOriginalInr: true })}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {isHi ? 'डिलीवरी' : 'Timeline'}
                              </p>
                              <p className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                {offer.completionDays} {isHi ? 'दिन' : 'Days'}
                              </p>
                            </div>
                          </div>

                          {offer.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0D1730] p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 break-words">
                              {offer.notes}
                            </p>
                          )}

                          {currentUserRole === 'customer' && !isPaidOrAccepted && (
                            <div className="flex flex-col sm:flex-row gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleOpenInChatCheckout('escrow')}
                                className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer tabular-nums"
                              >
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isHi
                                    ? `सीधे चैट में भुगतान करें (${formatPrice(offer.finalAmount)})`
                                    : `Pay Directly in Chat · ${formatPrice(offer.finalAmount)}`}
                                </span>
                              </button>
                              {onInitiatePayment && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onInitiatePayment(request, {
                                      ...bid,
                                      priceQuote: offer.finalAmount,
                                      completionDays: offer.completionDays
                                    });
                                  }}
                                  className="px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                                >
                                  {isHi ? 'पूर्ण चेकआउट' : 'Full Page'}
                                </button>
                              )}
                            </div>
                          )}

                          {isPaidOrAccepted && (
                            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 shrink-0" />
                              <span>
                                {isHi
                                  ? `${formatPrice(offer.finalAmount)} एस्क्रो में सुरक्षित है।`
                                  : `${formatPrice(offer.finalAmount)} is secured in NVIEL Escrow.`}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* LIVE COUNTERPARTY TYPING INDICATOR */}
            {counterpartyTyping?.active && (
              <div className="px-4 py-1.5 bg-slate-50 dark:bg-[#081022] border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">
                {counterpartyTyping.userName} {isHi ? 'टाइप कर रहे हैं...' : 'is typing...'}
              </div>
            )}

            {/* DETECTED PRICE INTENT PROMPT FOR CREATOR */}
            {!isFinalPriceDecided && detectedPriceIntent && currentUserRole === 'creator' && (
              <div className="px-4 py-2 bg-amber-50 dark:bg-amber-500/10 border-t border-amber-200 dark:border-amber-500/30 flex items-center justify-between text-xs shrink-0 gap-2">
                <span className="text-amber-900 dark:text-amber-200 font-semibold truncate tabular-nums">
                  {isHi
                    ? `क्या ₹${detectedPriceIntent.amount.toLocaleString('en-IN')} (${detectedPriceIntent.days} दिन) पर अंतिम मूल्य लॉक करें?`
                    : `Lock ₹${detectedPriceIntent.amount.toLocaleString('en-IN')} (${detectedPriceIntent.days} days) as the final agreed price?`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOfferPrice(detectedPriceIntent.amount);
                    setOfferDays(detectedPriceIntent.days);
                    setLockError('');
                    setShowOfferModal(true);
                  }}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg cursor-pointer shrink-0"
                >
                  {isHi ? 'मूल्य लॉक करें' : 'Lock Price'}
                </button>
              </div>
            )}

            {/* QUICK QUESTIONS BEFORE PRICE LOCK */}
            {!isFinalPriceDecided && currentUserRole === 'customer' && (
              <div className="px-3.5 sm:px-4 py-2 bg-white dark:bg-[#0D1730] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto scrollbar-none shrink-0">
                {quickQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(q)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* ATTACHMENT PREVIEW */}
            {attachedImage && (
              <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-t border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                    {attachedImageName || 'Image attached'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAttachedImage('');
                    setAttachedImageName('');
                  }}
                  className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline cursor-pointer shrink-0"
                >
                  {isHi ? 'हटाएं' : 'Remove'}
                </button>
              </div>
            )}

            {/* BOTTOM BAR: EITHER AWAITING LOCKED PAYMENT OR ACTIVE CHAT COMPOSER */}
            {isFinalPriceDecided && !isPaidOrAccepted ? (
              currentUserRole === 'customer' ? (
                <div className="p-4 bg-slate-900 dark:bg-[#091224] border-t border-slate-800 text-white space-y-3 shrink-0">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <p className="text-xs font-semibold text-amber-300">
                        {isHi ? 'अंतिम बिल लॉक — भुगतान हेतु तैयार' : 'Final Agreed Price Locked · Ready to Pay'}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                        100% Escrow ({formatPrice(finalPrice)}) · 50% Cashless COD ({formatPrice(depositAmount)} now + {formatPrice(remainingAmount)} online at delivery)
                      </p>
                    </div>
                    <p className="text-lg font-bold text-white tabular-nums">
                      {formatPrice(finalPrice, { showOriginalInr: true })}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenInChatCheckout('escrow')}
                    className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer tabular-nums"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {isHi
                        ? `सीधे चैट से भुगतान करें (${formatPrice(finalPrice)})`
                        : `Pay Directly Inside Chat · ${formatPrice(finalPrice)}`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-slate-900 dark:bg-[#091224] border-t border-slate-800 text-white flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-amber-300 tabular-nums">
                        {isHi
                          ? `अंतिम मूल्य ₹${finalPrice.toLocaleString('en-IN')} लॉक किया गया`
                          : `Final Price ₹${finalPrice.toLocaleString('en-IN')} Locked`}
                      </p>
                      <p className="text-slate-300 mt-0.5">
                        {isHi
                          ? 'ग्राहक द्वारा एस्क्रो भुगतान करते ही चैट निर्माण अपडेट के लिए अनलॉक हो जाएगी।'
                          : 'Waiting for customer to pay via in-chat escrow. Chat unlocks immediately for crafting updates once funded.'}
                      </p>
                    </div>
                  </div>
                </div>
              )
            ) : (
              <div className="flex flex-col shrink-0">
                {isPaidOrAccepted && (
                  <div className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border-t border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-medium flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate tabular-nums">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isHi
                          ? `एस्क्रो सुरक्षित (${formatPrice(finalPrice)}) · निर्माण अपडेट चैट सक्रिय`
                          : `Escrow secured (${formatPrice(finalPrice)}) · Chat open for crafting & delivery updates`}
                      </span>
                    </span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white dark:bg-[#0D1730] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0 min-w-0"
                >
                  <label
                    className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer transition-colors shrink-0"
                    title="Take photo"
                  >
                    <Camera className="w-4 h-4" />
                    <input type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="hidden" />
                  </label>

                  <label
                    className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer transition-colors shrink-0"
                    title="Attach image"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>

                  {!isFinalPriceDecided && currentUserRole === 'creator' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOfferPrice(finalPrice || 1500);
                        setOfferDays(finalDays || 5);
                        setLockError('');
                        setShowOfferModal(true);
                      }}
                      className="px-3 py-2.5 bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 text-amber-900 dark:text-amber-200 font-bold text-xs rounded-xl transition-colors shrink-0 flex items-center gap-1.5 border border-amber-300 dark:border-amber-500/40 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isHi ? 'मूल्य लॉक' : 'Lock Price'}</span>
                    </button>
                  )}

                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => handleInputChanged(e.target.value)}
                    placeholder={
                      currentUserRole === 'creator'
                        ? isHi ? 'संदेश टाइप करें...' : 'Message customer...'
                        : isHi ? 'कस्टमाइज़ेशन विवरण पूछें...' : 'Ask about materials, sizing, or timeline...'
                    }
                    className="flex-1 min-w-0 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 dark:bg-[#111E3A] text-slate-900 dark:text-white"
                  />

                  <button
                    type="submit"
                    disabled={!inputMessage.trim() && !attachedImage}
                    className={`px-4 py-2.5 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      !inputMessage.trim() && !attachedImage
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                        : 'bg-teal-700 hover:bg-teal-800 text-white'
                    }`}
                  >
                    <span className="hidden xs:inline">{isHi ? 'भेजें' : 'Send'}</span>
                    <Send className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>

      {/* LOCK FINAL PRICE MODAL (CREATOR / SMALL BUSINESS) */}
      {showOfferModal && !isFinalPriceDecided && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 w-full max-w-md rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h4 className="font-serif font-bold text-lg text-slate-900 dark:text-white">
                  {isHi ? 'अंतिम सहमत मूल्य लॉक करें' : 'Lock Final Agreed Price'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isHi
                    ? `${request.customerName} को सीधे चैट में भुगतान विकल्प मिलेगा`
                    : `${request.customerName} will be able to pay directly inside chat`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfferModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {lockError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs font-semibold text-red-700 dark:text-red-300">
                {lockError}
              </div>
            )}

            <form onSubmit={handleLockPriceSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {isHi ? 'अंतिम मूल्य (INR ₹)' : 'Final Agreed Custom Price (INR ₹)'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 font-bold text-slate-500 dark:text-slate-400 text-sm">₹</span>
                  <input
                    type="number"
                    min="100"
                    max="1000000"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(Number(e.target.value))}
                    required
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111E3A] font-bold text-slate-900 dark:text-white text-base tabular-nums outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                {offerPrice >= 100 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    Buyer Preview: {formatPrice(offerPrice, { showOriginalInr: true })} · 50% Split Advance: ₹{Math.round(offerPrice * 0.5).toLocaleString('en-IN')}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {isHi ? 'डिलीवरी का समय (दिन)' : 'Completion & Delivery Timeline (Days)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={offerDays}
                  onChange={(e) => setOfferDays(Number(e.target.value))}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111E3A] font-bold text-slate-900 dark:text-white tabular-nums outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {isHi ? 'कस्टम विवरण सारांश' : 'Agreed Specifications & Materials'}
                </label>
                <textarea
                  rows={2}
                  value={offerNotes}
                  onChange={(e) => setOfferNotes(e.target.value)}
                  placeholder="Dimensions, finish, custom engraving, and packaging details..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111E3A] text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOfferModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl cursor-pointer"
                >
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isLockingPrice}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  {isLockingPrice ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{isHi ? 'लॉक करें व बिल भेजें' : 'Lock Final Price'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX PREVIEW */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              aria-label="Close preview"
              className="absolute -top-10 right-0 p-2 bg-slate-800 text-white rounded-full hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImageUrl}
              alt="Full preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain rounded-2xl border border-slate-700"
            />
          </div>
        </div>
      )}
    </div>
  );
};
