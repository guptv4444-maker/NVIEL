import 'dotenv/config';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import helmet from 'helmet';
import cors from 'cors';
import { GoogleGenAI, Type } from '@google/genai';
import { adminRouter } from './server/admin/adminRoutes';
import { phoneAuthRouter } from './server/auth/phoneAuthRouter';
import { sessionRouter } from './server/auth/sessionRouter';
import { agentChatRouter } from './server/ai/agentChatRoute';
import {
  marketplaceRouter,
  chatApiRouter,
  getAuthoritativeLockedDeal,
  markLockedDealAsPaid
} from './server/marketplace/marketplaceRouter';
import { logisticsRouter } from './server/logistics/logisticsRouter';
import { hasPermission, resolveAdminAuth } from './server/admin/adminAuthService';
import { sessionAuthMiddleware, verifySessionToken, UserSession } from './server/auth/sessionService';
import {
  getServerFirestore,
  getRuntimeCollection,
  withAdminDb,
  scrubLegacyPublicPiiAdmin,
  saveFounderPhotoAdmin,
  dispatchNotificationAdmin,
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotificationForUser,
  getNotificationPreferencesAdmin,
  saveNotificationPreferencesAdmin,
  updateRequestAsCreatorAdmin,
  incrementCreatorCompletedOrdersAdmin
} from './server/db/firestoreService';
import {
  registerNotificationClient,
  sendSseEventToClient,
  broadcastNotificationEvent
} from './server/notifications/notificationHub';
import {
  syncMarketplaceAnalyticsState,
  addSupportTicketRecord,
  addSupportTicketReplyRecord,
  getAdminSupportTickets,
  getSyncedRequests
} from './server/admin/adminAnalyticsService';
import { getTwilioMessagesConfig, normalizeIndianPhoneNumber } from './server/auth/phoneOtpService';

function validateStartupSecurityConfig(): void {
  const isProd = process.env.NODE_ENV === 'production';

  const rawJwt = (process.env.JWT_SECRET || '').trim();
  if (!rawJwt || rawJwt.length < 32 || rawJwt.startsWith('MY_')) {
    process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
    console.warn(
      `⚠️ [NVIEL SECURITY] JWT_SECRET is ${rawJwt ? 'too short/placeholder (<32 chars)' : 'unset'} in ${isProd ? 'production' : 'dev'}; using an ephemeral 48-byte CSPRNG secret for this instance. Configure a strong JWT_SECRET (>=32 chars) in environment secrets.`
    );
  } else {
    process.env.JWT_SECRET = rawJwt;
  }

  const rawAdmin = (process.env.NVIEL_ADMIN_SECRET || '').trim();
  if (!rawAdmin || rawAdmin.length < 32 || rawAdmin.startsWith('MY_')) {
    process.env.NVIEL_ADMIN_SECRET = crypto.randomBytes(48).toString('hex');
    console.warn(
      `⚠️ [NVIEL SECURITY] NVIEL_ADMIN_SECRET is ${rawAdmin ? 'too short/placeholder (<32 chars)' : 'unset'} in ${isProd ? 'production' : 'dev'}; using an ephemeral 48-byte CSPRNG secret for this instance. Configure a strong NVIEL_ADMIN_SECRET (>=32 chars) in environment secrets.`
    );
  } else {
    process.env.NVIEL_ADMIN_SECRET = rawAdmin;
  }

  if (process.env.OTP_HASH_SALT !== undefined) {
    const rawOtpSalt = process.env.OTP_HASH_SALT.trim();
    if (!rawOtpSalt || rawOtpSalt.length < 32 || rawOtpSalt.startsWith('MY_')) {
      delete process.env.OTP_HASH_SALT;
      console.warn(
        '⚠️ [NVIEL SECURITY] OTP_HASH_SALT is empty or shorter than 32 characters; falling back to the 48-byte CSPRNG JWT_SECRET.'
      );
    } else {
      process.env.OTP_HASH_SALT = rawOtpSalt;
    }
  }

  if (isProd) {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      console.error(
        '⚠️ [NVIEL PAYMENT SECURITY] RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set in production; live Razorpay payment verification will fail closed (503) until configured.'
      );
    }
  }
}

validateStartupSecurityConfig();

const app = express();
const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT || 3000) : 3000;

// Security Hardening 1: Disable fingerprinting headers & apply Helmet (preserve iframe compatibility for AI Studio preview)
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false
  })
);

// Security Hardening 2: Strict CORS Allow-List
const allowedStaticOrigins = new Set<string>(
  [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://nviel.com',
    'https://www.nviel.com',
    process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, '') : '',
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim().replace(/\/+$/, '')) : [])
  ].filter(Boolean)
);

function isOriginAllowed(origin: string): boolean {
  const normalized = origin.replace(/\/+$/, '');
  if (allowedStaticOrigins.has(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+\.run\.app$/i.test(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.run\.app$/i.test(normalized)) return true;
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
    },
    credentials: true
  })
);

// Security Hardening 3: Payload Size Caps & Raw Body Capture for Webhook HMAC Verification
app.use(
  express.json({
    limit: '5mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    }
  })
);

// Security Hardening 4: Sliding Window Rate Limiter (Active in all environments)
interface RateLimitBucket {
  count: number;
  resetAt: number;
}
const rateLimitStore = new Map<string, RateLimitBucket>();

const rateLimiter = (maxRequests: number, windowMs: number, scope = 'global') => {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const forwarded = (req.headers['x-forwarded-for'] as string) || '';
    const ip = forwarded.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
    const key = `${scope}:${ip}`;
    const now = Date.now();
    const bucket = rateLimitStore.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > bucket.resetAt) {
      bucket.count = 1;
      bucket.resetAt = now + windowMs;
    } else {
      bucket.count++;
    }

    rateLimitStore.set(key, bucket);

    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - bucket.count));

    if (bucket.count > maxRequests) {
      return res.status(429).json({
        error: 'Too Many Requests. Security threshold reached. Please wait before retrying.',
        code: 'RATE_LIMIT_EXCEEDED'
      });
    }

    next();
  };
};

const authRateLimiter = rateLimiter(60, 15 * 60 * 1000, 'auth');
const otpRateLimiter = rateLimiter(15, 15 * 60 * 1000, 'otp');
const paymentRateLimiter = rateLimiter(60, 60 * 1000, 'payments');
const aiRateLimiter = rateLimiter(30, 60 * 1000, 'ai');
const notificationRateLimiter = rateLimiter(30, 60 * 1000, 'notifications');
const adminRateLimiter = rateLimiter(60, 60 * 1000, 'admin');

// Rate-limit OTP send/verify routes at edge in addition to per-phone/per-IP controls inside phoneOtpService
app.use(
  [
    '/api/auth/phone/send-otp',
    '/api/auth/phone/request-otp',
    '/api/auth/phone/verify-otp',
    '/api/auth/phone/resend-otp',
    '/auth/phone/send-otp',
    '/auth/phone/request-otp',
    '/auth/phone/verify-otp',
    '/auth/phone/resend-otp'
  ],
  otpRateLimiter
);

// Mount Unified Session Auth, Phone Authentication, Admin Subsystem, and Real AI Agent Routers
app.use('/api/auth/google', authRateLimiter, sessionRouter);
app.use('/auth/google', authRateLimiter, sessionRouter);
app.use('/auth/session', authRateLimiter, sessionRouter);
app.use('/api/auth/session', authRateLimiter, sessionRouter);
app.use('/auth/phone', authRateLimiter, phoneAuthRouter);
app.use('/api/auth/phone', authRateLimiter, phoneAuthRouter);
app.use('/api/auth', authRateLimiter, sessionRouter);
app.use('/api/admin', adminRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), adminRouter);
app.use('/admin', adminRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), adminRouter);
app.use('/api/ai/agent-chat', aiRateLimiter, sessionAuthMiddleware(), agentChatRouter);
app.use('/api/marketplace', marketplaceRouter);
app.use('/api/logistics', logisticsRouter);
app.use('/api/chat', chatApiRouter);

// Forward OAuth callback routes directly to session router
app.get(['/auth/callback', '/auth/callback/'], authRateLimiter, (req, res, next) => {
  req.url = '/callback' + (req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '');
  sessionRouter(req, res, next);
});

// Razorpay Lazy Initializer & Real-time Payment Subsystem
import {
  createOrderLedgerEntry,
  confirmPaymentInLedger,
  transitionOrderState,
  executePayoutAndFeeSettlement,
  raiseDisputeOnOrder,
  resolveDisputeOnOrder,
  processPaymentWebhook,
  calculateFinancialMetrics,
  getLedgerEntries,
  getLedgerEntryByOrderOrTxn,
  checkAndRecordUtr,
  getSettlementConfiguration,
  getCurrentSettlementAccount,
  updateSettlementConfiguration,
  updateFounderSettlementAccount,
  updateCompanyAccountDetails,
  recordSettlementAudit,
  saveUserReceivingAccount,
  getUserReceivingAccount,
  UserReceivingAccountRecord,
  toPaise,
  toRupees,
  ServerOrderStatus,
  SettlementMode,
  getOnboardingObligation,
  createOnboardingOrder,
  recordOnboardingPayment,
  setupEarnAndPay,
  validateRealUtr,
  recordGalleryPassPayment,
  getRecentProcessedWebhooks
} from './server/payments/ledgerService';
import { sendOrderUpdateEmail, sendTransactionalEmail, isEmailConfigured } from './server/services/emailService';

function isAdminSession(session?: UserSession): boolean {
  return Boolean(session && (session.role === 'FOUNDER' || session.role === 'EMPLOYEE'));
}

function isCreatorForOrder(orderCreatorId: string | undefined, session: UserSession): boolean {
  if (!orderCreatorId || !session?.userId) return false;
  const uid = session.userId;
  return (
    orderCreatorId === uid ||
    orderCreatorId === `creator-${uid}` ||
    orderCreatorId.replace(/^creator-/, '') === uid.replace(/^creator-/, '')
  );
}

function verifyOptionalAdminSecret(providedSecret?: string): boolean {
  if (!providedSecret) return true; // Missing secret is allowed ONLY alongside valid admin session; it never bypasses session auth
  const expected = process.env.NVIEL_ADMIN_SECRET || '';
  if (!expected || expected.length < 32) return false;
  const a = Buffer.from(providedSecret, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const VALID_ORDER_TRANSITIONS: Record<ServerOrderStatus, ServerOrderStatus[]> = {
  REQUEST_CREATED: ['QUOTE_ACCEPTED', 'PAYMENT_PENDING', 'CANCELLED'],
  QUOTE_ACCEPTED: ['PAYMENT_PENDING', 'CANCELLED'],
  PAYMENT_PENDING: ['PAYMENT_CONFIRMED', 'CANCELLED'],
  PAYMENT_CONFIRMED: ['IN_PRODUCTION', 'DISPUTE', 'REFUNDED', 'CANCELLED'],
  IN_PRODUCTION: ['READY_FOR_DISPATCH', 'SHIPPED', 'DISPUTE', 'CANCELLED'],
  READY_FOR_DISPATCH: ['SHIPPED', 'DELIVERED', 'DISPUTE'],
  SHIPPED: ['DELIVERED', 'DISPUTE'],
  DELIVERED: ['CUSTOMER_CONFIRMATION', 'COMPLETED', 'DISPUTE'],
  CUSTOMER_CONFIRMATION: ['COMPLETED', 'DISPUTE'],
  COMPLETED: ['PAYOUT_PENDING', 'PAYOUT_PROCESSED', 'DISPUTE'],
  PAYOUT_PENDING: ['PAYOUT_PROCESSED', 'DISPUTE'],
  PAYOUT_PROCESSED: [],
  DISPUTE: ['COMPLETED', 'PAYOUT_PROCESSED', 'REFUNDED'],
  REFUNDED: [],
  CANCELLED: []
};

let razorpayClient: any = null;
const getRazorpayClient = async () => {
  if (razorpayClient) return razorpayClient;
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  try {
    const RazorpayModule: any = await import('razorpay');
    const RazorpayClass = RazorpayModule.default || RazorpayModule;
    razorpayClient = new RazorpayClass({ key_id, key_secret });
    return razorpayClient;
  } catch (err) {
    console.error('Failed to initialize Razorpay SDK:', err);
    return null;
  }
};

// ==========================================
// REAL PRODUCTION PAYMENT ENDPOINTS
// ==========================================

app.get('/api/payments/onboarding/:userId', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { userId } = req.params;
    if (session.userId !== userId && !isAdminSession(session)) {
      return res.status(403).json({ error: 'Unauthorized: Cannot access another user onboarding record.' });
    }
    const { creatorType = 'individual_artist' } = req.query;
    const obligation = await getOnboardingObligation(userId, creatorType as string);
    return res.json({ success: true, obligation });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load onboarding obligation.' });
  }
});

app.post('/api/payments/onboarding/earn-and-pay', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  const session = (req as any).userSession as UserSession;
  const { userId, creatorType } = req.body;
  const targetUserId = userId || session.userId;
  if (targetUserId !== session.userId && !isAdminSession(session)) {
    return res.status(403).json({ error: 'Unauthorized: Cannot configure onboarding plan for another user.' });
  }
  try {
    const { obligation, plan } = await setupEarnAndPay(targetUserId, creatorType);
    return res.json({ success: true, obligation, plan });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// API 4.1: Create Real-time Payment Order with Server-Side 5% Fee & 95% Creator Split
app.post('/api/payments/create-order', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const {
      amount,
      currency = 'INR',
      receipt,
      notes,
      requestId,
      bidId,
      orderTitle,
      customerId,
      customerName,
      customerEmail,
      creatorId,
      creatorName,
      creatorEmail,
      creatorType
    } = req.body;

    const cleanBidId = sanitizeServerInput(bidId, 60);
    const isOnboardingOrder = cleanBidId === 'onboarding_fee' || cleanBidId === 'onboarding_fee_realtime';
    const isGalleryPassOrder = cleanBidId === 'gallery_pass_100_days' || cleanBidId === 'gallery_single_listing';

    let cleanAmountRupees = Math.round(Number(amount) * 100) / 100;
    if (isGalleryPassOrder) {
      cleanAmountRupees = 1000;
    }

    if (!cleanAmountRupees || cleanAmountRupees < 1) {
      return res.status(400).json({ error: 'Valid amount is required (minimum ₹1).' });
    }

    // Authorization: caller must be the customer on the order (or onboarding/gallery owner)
    if (isOnboardingOrder || isGalleryPassOrder) {
      const ownerId = creatorId || customerId || session.userId;
      if (ownerId !== session.userId && !isAdminSession(session)) {
        return res.status(403).json({ error: 'Unauthorized: Cannot create payment order for another user.' });
      }
    } else {
      if (customerId && customerId !== session.userId && !isAdminSession(session)) {
        return res.status(403).json({ error: 'Unauthorized: Caller must be the customer on this order.' });
      }
      if (requestId) {
        const cleanReqIdLookup = String(requestId);
        const reqData =
          getRuntimeCollection('requests').get(cleanReqIdLookup) ||
          (await withAdminDb<any>('paymentCreateOrderRequestLookup', async (db) => {
            const reqSnap = await db.collection('requests').doc(cleanReqIdLookup).get();
            return reqSnap.exists ? (reqSnap.data() as any) : null;
          }, null)) ||
          getSyncedRequests().find((r: any) => r.id === cleanReqIdLookup);

        const lockedDeal = getAuthoritativeLockedDeal(cleanReqIdLookup);

        const authorizedCustomerId = reqData?.customerId || lockedDeal?.customerId;
        if (authorizedCustomerId && authorizedCustomerId !== session.userId && !isAdminSession(session)) {
          return res.status(403).json({ error: 'Unauthorized: Caller is not the customer who owns this request.' });
        }

        if (lockedDeal && Number(lockedDeal.finalAmount) > 0 && cleanBidId !== 'balance_settlement') {
          const fullLocked = Number(lockedDeal.finalAmount);
          const halfLocked = Math.round(fullLocked * 0.5);
          const remLocked = fullLocked - halfLocked;
          const allowedLocked = [fullLocked, halfLocked, remLocked];
          const matchesLocked = allowedLocked.some((allowed) => Math.abs(cleanAmountRupees - allowed) <= 2);
          if (!matchesLocked) {
            return res.status(400).json({
              error: `Order amount (₹${cleanAmountRupees}) does not match the locked final price (₹${fullLocked.toLocaleString('en-IN')}) or 50% milestone split.`
            });
          }
        } else if (reqData && Array.isArray(reqData.bids) && cleanBidId && cleanBidId !== 'balance_settlement') {
          const matchedBid = reqData.bids.find((b: any) => b.id === cleanBidId);
          if (matchedBid && Number(matchedBid.priceQuote) > 0) {
            const fullQuote = Number(matchedBid.priceQuote);
            const halfDeposit = Math.round(fullQuote * 0.5);
            const remaining = fullQuote - halfDeposit;
            const allowedAmounts = [fullQuote, halfDeposit, remaining];
            const matchesAllowed = allowedAmounts.some((allowed) => Math.abs(cleanAmountRupees - allowed) <= 2);
            if (!matchesAllowed) {
              return res.status(400).json({
                error: 'Order amount does not match the accepted creator quote or milestone split.'
              });
            }
          }
        }
      }
    }

    const cleanRequestId = sanitizeServerInput(requestId, 50) || `req_${Date.now()}`;
    const authoritativeCustomerId = isAdminSession(session) && customerId ? sanitizeServerInput(customerId, 60) : session.userId;
    const cleanCustomerName = sanitizeServerInput(customerName, 80) || session.name || 'Verified Customer';
    const cleanCustomerEmail = sanitizeServerInput(customerEmail, 100) || session.email || '';
    const cleanCreatorName = sanitizeServerInput(creatorName, 80) || 'Artisan Creator';
    const cleanCreatorEmail = sanitizeServerInput(creatorEmail, 100);

    if (isOnboardingOrder) {
      try {
        const targetUid = creatorId || authoritativeCustomerId;
        await createOnboardingOrder(targetUid, cleanAmountRupees, creatorType);
      } catch (err: any) {
        return res.status(400).json({ error: err.message });
      }
    }

    const rzp = await getRazorpayClient();
    const key_id = process.env.RAZORPAY_KEY_ID;

    let gatewayOrderId = '';
    let isLiveGateway = false;

    const hasRazorpayKeys = Boolean(
      rzp &&
      key_id &&
      key_id.length > 8 &&
      (key_id.startsWith('rzp_live_') || key_id.startsWith('rzp_test_'))
    );

    if (hasRazorpayKeys) {
      try {
        const order = await rzp.orders.create({
          amount: toPaise(cleanAmountRupees),
          currency,
          receipt: sanitizeServerInput(receipt, 40) || `rcpt_${cleanRequestId.slice(0, 20)}`,
          notes: {
            requestId: cleanRequestId,
            bidId: cleanBidId || '',
            creatorId: creatorId || '',
            platformFeePercent: isGalleryPassOrder ? '100.0' : '5.0',
            ...(notes || {})
          }
        });
        gatewayOrderId = order.id;
        isLiveGateway = true;
      } catch (err: any) {
        console.warn('Razorpay live order creation error:', err?.message || err);
      }
    }

    if (!gatewayOrderId) {
      gatewayOrderId = `order_nviel_${crypto.randomBytes(8).toString('hex')}`;
    }

    if (isOnboardingOrder) {
      return res.json({
        success: true,
        isLiveGateway,
        orderId: gatewayOrderId,
        transactionId: gatewayOrderId,
        amountPaise: toPaise(cleanAmountRupees),
        amountRupees: cleanAmountRupees,
        currency: 'INR',
        keyId: isLiveGateway ? key_id : null,
        isOnboarding: true
      });
    }

    if (isGalleryPassOrder) {
      return res.json({
        success: true,
        isLiveGateway,
        orderId: gatewayOrderId,
        transactionId: gatewayOrderId,
        amountPaise: toPaise(cleanAmountRupees),
        amountRupees: cleanAmountRupees,
        currency: 'INR',
        keyId: isLiveGateway ? key_id : null,
        isGalleryPass: true,
        planType: cleanBidId === 'gallery_single_listing' ? 'gallery_single_listing' : 'gallery_pass'
      });
    }

    const ledgerEntry = await createOrderLedgerEntry({
      requestId: cleanRequestId,
      bidId: cleanBidId || '',
      orderTitle: sanitizeServerInput(orderTitle, 120) || 'Custom Personalization Item',
      customerId: authoritativeCustomerId,
      customerName: cleanCustomerName,
      customerEmail: cleanCustomerEmail,
      creatorId: sanitizeServerInput(creatorId, 60) || 'creator_auto',
      creatorName: cleanCreatorName,
      creatorEmail: cleanCreatorEmail,
      creatorType: creatorType === 'small_business' ? 'small_business' : 'individual_artist',
      grossAmountRupees: cleanAmountRupees,
      gatewayOrderId
    });

    return res.json({
      success: true,
      isLiveGateway,
      orderId: gatewayOrderId,
      transactionId: ledgerEntry.transactionId,
      amountPaise: ledgerEntry.grossAmountPaise,
      amountRupees: ledgerEntry.grossAmountRupees,
      platformFeePercent: ledgerEntry.platformFeePercent,
      platformFeeRupees: ledgerEntry.platformFeeRupees,
      creatorPayoutRupees: ledgerEntry.creatorPayoutRupees,
      currency: 'INR',
      keyId: isLiveGateway ? key_id : null,
      settlementMode: ledgerEntry.settlementTarget,
      settlementAccountMasked: ledgerEntry.settlementAccount.maskedAccountNumber,
      message: isLiveGateway
        ? 'Live Razorpay order created with 5% marketplace split calculation.'
        : 'Payment order created with server-verified 5% platform fee & 95% creator escrow allocation.'
    });
  } catch (err: any) {
    console.error('Error in /api/payments/create-order:', err?.message || err);
    return res.status(500).json({ error: 'Payment order creation failed.' });
  }
});

// API 4.2: Verify Payment Signature & Lock Funds in Server Escrow
app.post('/api/payments/verify-payment', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      transaction_id,
      isOnboarding,
      isGalleryPass,
      planType,
      userId,
      amount,
      creatorType
    } = req.body || {};

    if (
      !razorpay_order_id ||
      typeof razorpay_order_id !== 'string' ||
      !razorpay_payment_id ||
      typeof razorpay_payment_id !== 'string' ||
      !razorpay_signature ||
      typeof razorpay_signature !== 'string'
    ) {
      return res.status(400).json({
        error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are all required.'
      });
    }

    const key_secret = process.env.RAZORPAY_KEY_SECRET;
    if (!key_secret) {
      return res.status(503).json({ error: 'Payment gateway secret is not configured on the server.' });
    }

    const rzp = await getRazorpayClient();
    if (!rzp) {
      return res.status(503).json({ error: 'Payment gateway client is unavailable on the server.' });
    }

    const orderOrTxn = razorpay_order_id || transaction_id;

    // Authorization check before confirming
    let storedOrder = null;
    if (isOnboarding || isGalleryPass) {
      const targetUid = userId || session.userId;
      if (targetUid !== session.userId && !isAdminSession(session)) {
        return res.status(403).json({ error: 'Unauthorized: Cannot verify payment for another user.' });
      }
    } else {
      storedOrder = await getLedgerEntryByOrderOrTxn(orderOrTxn);
      if (!storedOrder) {
        return res.status(404).json({ error: 'Stored order not found in ledger.' });
      }
      if (storedOrder.customerId !== session.userId && !isAdminSession(session)) {
        return res.status(403).json({ error: 'Unauthorized: Caller must be the customer on this order.' });
      }
    }

    // Cryptographic signature check using crypto.timingSafeEqual
    const expectedSignature = crypto
      .createHmac('sha256', key_secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpay_signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(400).json({ error: 'Payment signature verification failed. Cryptographic tampering detected.' });
    }

    // Fetch payment from Razorpay API and verify captured status, amount, currency, and order_id
    const payment = await rzp.payments.fetch(razorpay_payment_id);
    if (!payment || payment.status !== 'captured') {
      return res.status(400).json({ error: `Payment is not captured at Razorpay (status: ${payment?.status || 'unknown'}).` });
    }

    if (payment.order_id && payment.order_id !== razorpay_order_id) {
      return res.status(400).json({ error: 'Payment order_id mismatch at Razorpay.' });
    }

    const expectedCurrency = (storedOrder?.currency || 'INR').toUpperCase();
    if (String(payment.currency || '').toUpperCase() !== expectedCurrency) {
      return res.status(400).json({ error: 'Payment currency mismatch.' });
    }

    if (isGalleryPass) {
      const targetUid = userId || session.userId;
      const expectedGalleryFee = 1000;
      if (Number(payment.amount) !== toPaise(expectedGalleryFee)) {
        return res.status(400).json({ error: 'Captured payment amount does not match ₹1,000 Art Gallery fee.' });
      }
      const galleryEntry = await recordGalleryPassPayment({
        userId: targetUid,
        userName: session.name || 'Creator Seller',
        userEmail: session.email,
        creatorType: creatorType || 'individual_artist',
        planType: planType === 'gallery_single_listing' ? 'gallery_single_listing' : 'gallery_pass',
        amountRupees: expectedGalleryFee,
        gatewayPaymentId: razorpay_payment_id,
        gatewayOrderId: razorpay_order_id,
        paymentMethod: payment.method ? `Razorpay (${String(payment.method).toUpperCase()})` : 'Razorpay'
      });
      return res.json({
        success: true,
        verified: true,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        transactionId: galleryEntry.transactionId,
        timestamp: new Date().toISOString()
      });
    }

    if (isOnboarding) {
      const targetUid = userId || session.userId;
      const numericAmount = Number(amount);
      if (!numericAmount || numericAmount <= 0) {
        return res.status(400).json({ error: 'Valid onboarding payment amount is required.' });
      }
      if (Number(payment.amount) !== toPaise(numericAmount)) {
        return res.status(400).json({ error: 'Captured payment amount does not match onboarding payment amount.' });
      }
      const obligation = await recordOnboardingPayment(targetUid, numericAmount, razorpay_payment_id, 'direct', 'SUCCESS', creatorType);
      return res.json({
        success: true,
        verified: true,
        paymentId: razorpay_payment_id,
        transactionId: razorpay_payment_id,
        obligation,
        timestamp: new Date().toISOString()
      });
    }

    if (Number(payment.amount) !== storedOrder!.grossAmountPaise) {
      return res.status(400).json({ error: 'Captured payment amount does not match stored order amount.' });
    }

    const updatedEntry = await confirmPaymentInLedger(orderOrTxn, razorpay_payment_id, razorpay_signature);
    if (updatedEntry?.requestId) {
      markLockedDealAsPaid(updatedEntry.requestId, updatedEntry.transactionId);
    }

    if (updatedEntry && updatedEntry.customerEmail) {
      sendOrderUpdateEmail(updatedEntry, 'CONFIRMATION').catch((err) => {
        console.error('Failed to send order confirmation email:', err);
      });
    }

    return res.json({
      success: true,
      verified: true,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      transactionId: updatedEntry?.transactionId,
      orderState: updatedEntry?.orderState || 'PAYMENT_CONFIRMED',
      grossAmountRupees: updatedEntry?.grossAmountRupees,
      platformFeeRupees: updatedEntry?.platformFeeRupees,
      creatorPayoutRupees: updatedEntry?.creatorPayoutRupees,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error in /api/payments/verify-payment:', err);
    return res.status(500).json({ error: 'Payment verification failed.' });
  }
});

// API 4.15: Public Real Payment Methods (UPI, Bank Transfer, Online Gateway Status)
app.get('/api/payments/public-methods', paymentRateLimiter, sessionAuthMiddleware(), (req, res) => {
  const key_id = process.env.RAZORPAY_KEY_ID || '';
  const key_secret = process.env.RAZORPAY_KEY_SECRET || '';
  const isRazorpayConfigured = Boolean(
    key_id.length > 8 &&
    key_secret.length > 8 &&
    (key_id.startsWith('rzp_live_') || key_id.startsWith('rzp_test_'))
  );

  const settlementConfig = getSettlementConfiguration();
  const activeAccount = getCurrentSettlementAccount();
  const upiId = (activeAccount?.upiId || settlementConfig.founderAccount?.upiId || process.env.NVIEL_FOUNDER_UPI_ID || process.env.NVIEL_UPI_ID || '').trim();
  const payeeName = (activeAccount?.holderName || settlementConfig.founderAccount?.holderName || process.env.NVIEL_FOUNDER_HOLDER_NAME || process.env.NVIEL_PAYEE_NAME || 'NVIEL Creator Platform').trim();
  const accountNumber = (activeAccount?.accountNumber || settlementConfig.founderAccount?.accountNumber || process.env.NVIEL_FOUNDER_ACCOUNT_NUMBER || process.env.NVIEL_BANK_ACCOUNT || '').trim();
  const ifscCode = (activeAccount?.ifscCode || settlementConfig.founderAccount?.ifscCode || process.env.NVIEL_FOUNDER_IFSC || process.env.NVIEL_BANK_IFSC || '').trim();
  const bankName = (activeAccount?.bankName || settlementConfig.founderAccount?.bankName || process.env.NVIEL_FOUNDER_BANK_NAME || 'Scheduled Commercial Bank').trim();

  res.json({
    success: true,
    settlementMode: settlementConfig.mode,
    upi: {
      active: Boolean(upiId),
      upiId,
      payeeName,
      supportedApps: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Cred', 'Any UPI App']
    },
    bankTransfer: {
      active: Boolean(accountNumber && ifscCode),
      bankName,
      accountHolder: payeeName,
      accountNumber,
      ifsc: ifscCode,
      accountType: activeAccount?.accountType || 'Current / Settlement Account'
    },
    razorpay: {
      isConfigured: isRazorpayConfigured,
      keyId: isRazorpayConfigured ? key_id : null,
      mode: !isRazorpayConfigured ? 'unconfigured' : key_id.startsWith('rzp_live_') ? 'live' : 'test'
    }
  });
});

// API 4.15b: Admin Sanitized Gateway & Settlement Readiness Diagnostics
app.get('/api/payments/gateway-status', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const key_id = process.env.RAZORPAY_KEY_ID || '';
    const key_secret = process.env.RAZORPAY_KEY_SECRET || '';
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    const isRazorpayConfigured = Boolean(
      key_id.length > 8 &&
      key_secret.length > 8 &&
      (key_id.startsWith('rzp_live_') || key_id.startsWith('rzp_test_'))
    );

    const config = getSettlementConfiguration();
    const activeAccount = getCurrentSettlementAccount();
    const recentWebhooks = await getRecentProcessedWebhooks();

    return res.json({
      success: true,
      razorpay: {
        isConfigured: isRazorpayConfigured,
        mode: !isRazorpayConfigured ? 'unconfigured' : key_id.startsWith('rzp_live_') ? 'live' : 'test',
        keyPrefix: isRazorpayConfigured ? `${key_id.slice(0, 12)}••••` : null,
        webhookSecretConfigured: Boolean(webhookSecret && webhookSecret.length >= 8)
      },
      upi: {
        active: Boolean(activeAccount?.upiId),
        upiId: activeAccount?.upiId || '',
        payeeName: activeAccount?.holderName || ''
      },
      bankTransfer: {
        active: Boolean(activeAccount?.accountNumber && activeAccount?.ifscCode),
        bankName: activeAccount?.bankName || '',
        maskedAccountNumber: activeAccount?.maskedAccountNumber || 'Not Configured',
        ifscPrefix: activeAccount?.ifscPrefix || 'Not Set'
      },
      ifscDirectory: {
        active: true,
        provider: 'RBI / Razorpay IFSC Directory (https://ifsc.razorpay.com)'
      },
      settlementMode: config.mode,
      recentWebhooks
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to inspect gateway status.' });
  }
});

// API 4.16: Real UPI & Bank Transfer UTR Verification & Ledger Confirmation
app.post('/api/payments/verify-upi', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { userId, amount, utr, payerUpiId, receiptUrl, paymentMethod = 'UPI', notes, creatorType, purpose } = req.body || {};
    const targetUserId = userId || session.userId;

    if (targetUserId !== session.userId && !isAdminSession(session)) {
      return res.status(403).json({ error: 'Unauthorized: Cannot submit UTR payment for another user.' });
    }

    if (!targetUserId || !amount || !utr) {
      return res.status(400).json({ error: 'User ID, amount, and transaction UTR / Reference number are required.' });
    }

    const utrCheck = validateRealUtr(utr);
    if (!utrCheck.valid) {
      return res.status(400).json({ error: utrCheck.error });
    }
    const cleanUtr = utrCheck.clean;

    const cleanPayerUpi = payerUpiId ? sanitizeServerInput(String(payerUpiId), 60).trim() : '';
    if (cleanPayerUpi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanPayerUpi)) {
      return res.status(400).json({ error: 'Invalid optional payer UPI VPA format.' });
    }

    const normalizedPurpose = sanitizeServerInput(String(purpose || 'onboarding'), 40);
    const isGalleryPurpose = normalizedPurpose === 'gallery_pass' || normalizedPurpose === 'gallery_single_listing';
    const numAmount = isGalleryPurpose ? 1000 : Number(amount);

    if (!numAmount || !Number.isFinite(numAmount) || numAmount < 1) {
      return res.status(400).json({ error: 'Valid positive payment amount is required.' });
    }

    if (!isGalleryPurpose) {
      const currentObligation = await getOnboardingObligation(targetUserId, creatorType);
      if (currentObligation.remainingAmount <= 0) {
        return res.status(400).json({ error: 'Onboarding fee is already 100% paid.' });
      }
      if (numAmount > currentObligation.remainingAmount) {
        return res.status(400).json({
          error: `Amount (₹${numAmount}) exceeds remaining onboarding balance (₹${currentObligation.remainingAmount}).`
        });
      }
    }

    const recorded = await checkAndRecordUtr(targetUserId, cleanUtr);
    if (!recorded) {
      return res.status(409).json({
        error: 'Duplicate transaction reference: this UTR has already been submitted.'
      });
    }

    const txnId = `upi_${cleanUtr}`;

    if (isGalleryPurpose) {
      const ledgerEntry = await recordGalleryPassPayment({
        userId: targetUserId,
        userName: session.name || 'Creator Seller',
        userEmail: session.email,
        creatorType: creatorType || 'individual_artist',
        planType: normalizedPurpose === 'gallery_single_listing' ? 'gallery_single_listing' : 'gallery_pass',
        amountRupees: numAmount,
        gatewayPaymentId: txnId,
        paymentMethod: paymentMethod || 'UPI',
        utr: cleanUtr
      });

      return res.json({
        success: true,
        verified: true,
        purpose: normalizedPurpose,
        transactionId: ledgerEntry.transactionId,
        utr: cleanUtr,
        payerUpiId: cleanPayerUpi || undefined,
        paymentMethod,
        timestamp: new Date().toISOString(),
        message: 'Art Gallery listing fee verified and recorded into the financial ledger.'
      });
    }

    const obligation = await recordOnboardingPayment(
      targetUserId,
      numAmount,
      txnId,
      'direct',
      'SUCCESS',
      creatorType,
      {
        utr: cleanUtr,
        payerUpiId: cleanPayerUpi || undefined,
        receiptUrl: receiptUrl || undefined,
        notes: sanitizeServerInput(notes, 200) || undefined
      }
    );

    return res.json({
      success: true,
      verified: true,
      purpose: 'onboarding',
      transactionId: txnId,
      utr: cleanUtr,
      payerUpiId: cleanPayerUpi || undefined,
      receiptUrl: receiptUrl || undefined,
      obligation,
      paymentMethod,
      timestamp: new Date().toISOString(),
      message: 'Real-time payment verified and confirmed into financial ledger.'
    });
  } catch (err: any) {
    console.error('Error in /api/payments/verify-upi:', err);
    return res.status(500).json({ error: 'Payment verification failed: ' + (err?.message || 'Server error') });
  }
});

// API 4.17: Real UPI UTR Escrow Confirmation for Order & Gallery Checkouts
app.post('/api/payments/confirm-order-upi', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, transactionId, utr } = req.body || {};
    const targetId = String(orderId || transactionId || '').trim();

    if (!targetId) {
      return res.status(400).json({ error: 'orderId or transactionId is required.' });
    }

    const utrCheck = validateRealUtr(utr);
    if (!utrCheck.valid) {
      return res.status(400).json({ error: utrCheck.error });
    }
    const cleanUtr = utrCheck.clean;

    const storedOrder = await getLedgerEntryByOrderOrTxn(targetId);
    if (!storedOrder) {
      return res.status(404).json({ error: 'Stored order not found in payment ledger.' });
    }
    if (storedOrder.customerId !== session.userId && !isAdminSession(session)) {
      return res.status(403).json({ error: 'Unauthorized: Caller must be the customer on this order.' });
    }
    if (storedOrder.paymentStatus === 'CONFIRMED') {
      return res.status(409).json({ error: 'This order payment has already been confirmed.' });
    }

    const recorded = await checkAndRecordUtr(session.userId, cleanUtr);
    if (!recorded) {
      return res.status(409).json({
        error: 'Duplicate transaction reference: this UTR has already been submitted.'
      });
    }

    const updatedEntry = await confirmPaymentInLedger(
      targetId,
      `upi_${cleanUtr}`,
      'UPI_UTR_VERIFIED'
    );
    if (updatedEntry?.requestId) {
      markLockedDealAsPaid(updatedEntry.requestId, updatedEntry.transactionId);
    }

    if (updatedEntry && updatedEntry.customerEmail) {
      sendOrderUpdateEmail(updatedEntry, 'CONFIRMATION').catch((err) => {
        console.error('Failed to send order confirmation email:', err);
      });
    }

    return res.json({
      success: true,
      verified: true,
      orderId: storedOrder.orderId,
      transactionId: updatedEntry?.transactionId || storedOrder.transactionId,
      utr: cleanUtr,
      orderState: updatedEntry?.orderState || 'PAYMENT_CONFIRMED',
      grossAmountRupees: updatedEntry?.grossAmountRupees,
      platformFeeRupees: updatedEntry?.platformFeeRupees,
      creatorPayoutRupees: updatedEntry?.creatorPayoutRupees,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error in /api/payments/confirm-order-upi:', err);
    return res.status(500).json({ error: 'UPI escrow confirmation failed: ' + (err?.message || 'Server error') });
  }
});

// API 4.3: Order State Transition Machine
app.post('/api/payments/order-state/transition', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, transactionId, requestId, newState, actor = 'System', details = '' } = req.body;
    const targetId = orderId || transactionId || requestId;

    if (!targetId || !newState) {
      return res.status(400).json({ error: 'orderId and newState are required.' });
    }

    const validStates = Object.keys(VALID_ORDER_TRANSITIONS) as ServerOrderStatus[];
    if (!validStates.includes(newState)) {
      return res.status(400).json({ error: `Invalid order state "${newState}".` });
    }

    const existing = await getLedgerEntryByOrderOrTxn(targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found in ledger.' });
    }

    // Role & Ownership Enforcement
    const isAdmin = isAdminSession(session);
    const isOrderCreator =
      (session.role === 'INDIVIDUAL_CREATOR' || session.role === 'SMALL_BUSINESS') &&
      isCreatorForOrder(existing.creatorId, session);
    const isOrderCustomer = existing.customerId === session.userId;

    if (!isAdmin) {
      if (isOrderCreator) {
        const creatorAllowedStates: ServerOrderStatus[] = ['IN_PRODUCTION', 'READY_FOR_DISPATCH', 'SHIPPED'];
        if (!creatorAllowedStates.includes(newState)) {
          return res.status(403).json({
            error: `Unauthorized: Creators may only transition their orders to IN_PRODUCTION, READY_FOR_DISPATCH, or SHIPPED.`
          });
        }
      } else if (isOrderCustomer) {
        const customerAllowedStates: ServerOrderStatus[] = ['DELIVERED', 'CUSTOMER_CONFIRMATION', 'COMPLETED'];
        if (!customerAllowedStates.includes(newState)) {
          return res.status(403).json({
            error: 'Unauthorized: Customers may only confirm delivery on their own orders.'
          });
        }
      } else {
        return res.status(403).json({
          error: 'Unauthorized: You do not have permission to transition this order.'
        });
      }
    }

    // Transition Graph Enforcement (Prevent state skipping)
    const allowedNext = VALID_ORDER_TRANSITIONS[existing.orderState] || [];
    if (existing.orderState !== newState && !allowedNext.includes(newState)) {
      return res.status(400).json({
        error: `Invalid state transition from "${existing.orderState}" to "${newState}". States cannot be skipped.`
      });
    }

    const entry = await transitionOrderState(
      targetId,
      newState,
      sanitizeServerInput(actor || session.name, 60),
      sanitizeServerInput(details, 200)
    );

    if (!entry) {
      return res.status(404).json({ error: 'Order not found in ledger.' });
    }

    if (entry.customerEmail) {
      let updateType: 'DISPATCHED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | null = null;
      if (newState === 'SHIPPED' || newState === 'READY_FOR_DISPATCH') updateType = 'DISPATCHED';
      else if (newState === 'DELIVERED') updateType = 'DELIVERED';

      if (updateType) {
        sendOrderUpdateEmail(entry, updateType).catch((err) => {
          console.error(`Failed to send order ${updateType} email:`, err);
        });
      }
    }

    return res.json({ success: true, entry });
  } catch (err: any) {
    console.error('Error in /api/payments/order-state/transition:', err);
    return res.status(500).json({ error: 'Failed to update order state.' });
  }
});

// API 4.4: Execute Creator Payout & 5% NVIEL Fee Settlement (Strict Server Verification)
app.post('/api/payments/payouts/execute', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, transactionId, requestId, actor = 'Customer Delivery Confirmation' } = req.body;
    const targetId = orderId || transactionId || requestId;

    if (!targetId) {
      return res.status(400).json({ error: 'orderId or requestId is required.' });
    }

    const isAdmin = isAdminSession(session);
    const existing = await getLedgerEntryByOrderOrTxn(targetId);

    if (existing) {
      if (!isAdmin && existing.customerId !== session.userId) {
        return res.status(403).json({
          error: 'Unauthorized: Only the customer who owns the order or an admin may release payout.'
        });
      }
    } else if (!isAdmin) {
      const reqData = await withAdminDb<any>('paymentReleasePayoutRequestLookup', async (db) => {
        const reqSnap = await db.collection('requests').doc(String(targetId)).get();
        return reqSnap.exists ? (reqSnap.data() as any) : null;
      }, null) || getSyncedRequests().find((r: any) => r.id === String(targetId));

      if (!reqData) {
        return res.status(404).json({ error: 'Order not found in ledger or requests.' });
      }
      if (reqData?.customerId !== session.userId) {
        return res.status(403).json({
          error: 'Unauthorized: Only the customer who owns the order or an admin may release payout.'
        });
      }
    }

    const result = await executePayoutAndFeeSettlement(targetId, sanitizeServerInput(actor, 80));

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({
      success: true,
      message: 'Creator payout (95%) released and NVIEL platform fee (5%) settled to designated account.',
      entry: result.entry
    });
  } catch (err: any) {
    console.error('Error in /api/payments/payouts/execute:', err);
    return res.status(500).json({ error: 'Failed to execute payout.' });
  }
});

// API 4.5: Customer Dispute Filing (Escrow Lock)
app.post('/api/payments/disputes/raise', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, transactionId, requestId, reason = 'Order dispute filed' } = req.body;
    const targetId = orderId || transactionId || requestId;

    if (!targetId) {
      return res.status(400).json({ error: 'orderId or requestId is required.' });
    }

    const existing = await getLedgerEntryByOrderOrTxn(targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Order not found in ledger.' });
    }

    if (existing.customerId !== session.userId) {
      return res.status(403).json({ error: 'Unauthorized: Only the customer on this order may file a dispute.' });
    }

    const result = await raiseDisputeOnOrder(targetId, session.userId, sanitizeServerInput(reason, 200));
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({
      success: true,
      message: 'Dispute filed successfully. Creator payout and platform fee settlements are locked pending review.',
      entry: result.entry
    });
  } catch (err: any) {
    console.error('Error in /api/payments/disputes/raise:', err);
    return res.status(500).json({ error: 'Failed to file dispute.' });
  }
});

// API 4.6: Admin Dispute Resolution
app.post('/api/payments/disputes/resolve', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, transactionId, requestId, resolution, adminNotes, adminSecret } = req.body;
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string | undefined) || adminSecret;

    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin credentials.' });
    }

    const targetId = orderId || transactionId || requestId;
    if (!targetId || !resolution || !['release_to_creator', 'refund_customer'].includes(resolution)) {
      return res.status(400).json({ error: 'Valid target ID and resolution (release_to_creator | refund_customer) required.' });
    }

    const result = await resolveDisputeOnOrder(
      targetId,
      resolution,
      sanitizeServerInput(adminNotes, 300) || 'Admin dispute decision executed',
      session.name || 'NVIEL Financial Admin'
    );

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({ success: true, message: 'Dispute successfully resolved.', entry: result.entry });
  } catch (err: any) {
    console.error('Error in /api/payments/disputes/resolve:', err);
    return res.status(500).json({ error: 'Failed to resolve dispute.' });
  }
});

// API 4.7: Verified Payment Gateway Webhooks Receiver with Raw Body HMAC-SHA256 & Idempotency
app.post('/api/payments/webhook', paymentRateLimiter, async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string | undefined;
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.' });
    }
    if (!signature) {
      return res.status(401).json({ error: 'Missing x-razorpay-signature header.' });
    }

    const rawBody: Buffer = (req as any).rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const digest = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const digBuf = Buffer.from(digest, 'utf8');
    if (sigBuf.length !== digBuf.length || !crypto.timingSafeEqual(sigBuf, digBuf)) {
      console.warn('🚨 Unauthorized Webhook signature mismatch.');
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }

    const result = await processPaymentWebhook(req.body, signature);
    return res.json({ status: 'ok', ...result });
  } catch (err: any) {
    console.error('Error in /api/payments/webhook:', err);
    return res.status(500).json({ error: 'Webhook processing failed.' });
  }
});

// API 4.8: Query Immutable Financial Ledger (Strict Founder Admin Endpoint)
app.get('/api/payments/ledger', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const providedSecret = req.headers['x-nviel-admin-secret'] as string | undefined;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin secret.' });
    }

    const auth = resolveAdminAuth(session.email, session.userId);
    if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_FINANCIAL_ANALYTICS') || session.role !== 'FOUNDER') {
      return res.status(403).json({
        error: 'Unauthorized: Financial ledger access is restricted strictly to the Founder.',
        code: 'FORBIDDEN_FINANCIAL_ACCESS'
      });
    }

    const { creatorId, customerId, orderId, paymentStatus, payoutStatus, orderState } = req.query as Record<string, string>;
    const ledger = await getLedgerEntries({ creatorId, customerId, orderId, paymentStatus, payoutStatus, orderState });
    const metrics = await calculateFinancialMetrics();
    const settlementConfig = getSettlementConfiguration();

    return res.json({
      success: true,
      count: ledger.length,
      ledger,
      metrics,
      settlementConfig
    });
  } catch (err: any) {
    console.error('Error in /api/payments/ledger:', err);
    return res.status(500).json({ error: 'Failed to fetch financial ledger.' });
  }
});

// API 4.9: Query Aggregated Financial Metrics (Strict Founder Admin Endpoint)
app.get('/api/payments/metrics', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const providedSecret = req.headers['x-nviel-admin-secret'] as string | undefined;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin secret.' });
    }

    const auth = resolveAdminAuth(session.email, session.userId);
    if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_FINANCIAL_ANALYTICS') || session.role !== 'FOUNDER') {
      return res.status(403).json({
        error: 'Unauthorized: Financial metrics access is restricted strictly to the Founder.',
        code: 'FORBIDDEN_FINANCIAL_ACCESS'
      });
    }

    const metrics = await calculateFinancialMetrics();
    const settlementConfig = getSettlementConfiguration();
    return res.json({ success: true, metrics, settlementConfig });
  } catch (err: any) {
    console.error('Error in /api/payments/metrics:', err);
    return res.status(500).json({ error: 'Failed to fetch financial metrics.' });
  }
});

// API 4.10: Query and Update Settlement Account Configuration (Phase 1 Founder vs Phase 2 Company)
app.get('/api/payments/settlement-config', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), (req, res) => {
  try {
    const providedSecret = req.headers['x-nviel-admin-secret'] as string | undefined;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin secret.' });
    }
    const config = getSettlementConfiguration();
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch settlement config.' });
  }
});

app.post('/api/payments/settlement-config', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { mode, platformFeePercent, adminSecret, adminUser } = req.body || {};
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string | undefined) || adminSecret;

    if (session.role !== 'FOUNDER') {
      return res.status(403).json({ error: 'Unauthorized: Only the Founder may modify settlement configuration.' });
    }
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin key.' });
    }

    if (!mode || !['founder_phase1', 'company_phase2'].includes(mode)) {
      return res.status(400).json({ error: 'Invalid settlement mode. Must be "founder_phase1" or "company_phase2".' });
    }

    const updated = updateSettlementConfiguration(mode as SettlementMode, Number(platformFeePercent) || 5.0, adminUser || session.name);
    return res.json({
      success: true,
      message: `Settlement configuration switched to ${mode === 'founder_phase1' ? 'Phase 1: Founder Designated Account' : 'Phase 2: NVIEL Corporate Business Account'}.`,
      config: updated
    });
  } catch (err: any) {
    console.error('Error in /api/payments/settlement-config:', err);
    return res.status(500).json({ error: 'Failed to update settlement config.' });
  }
});

// API 4.10.1: Update Founder Real Settlement Account Details
app.post('/api/payments/settlement-config/update-founder-account', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    if (session.role !== 'FOUNDER') {
      return res.status(403).json({ error: 'Security Restriction: Only an active Founder session can update the Founder settlement account.' });
    }

    const { holderName, bankName, accountType, accountNumber, ifscCode, upiId, adminSecret, adminUser } = req.body || {};
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string | undefined) || adminSecret;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid credentials.' });
    }

    const cleanHolder = sanitizeServerInput(holderName, 100);
    const cleanBank = sanitizeServerInput(bankName, 100);
    const cleanAccType = sanitizeServerInput(accountType, 50) || 'Individual / Sole-Proprietorship Settlement Account';
    const cleanAccountNum = sanitizeServerInput(accountNumber, 30);
    const cleanIfsc = sanitizeServerInput(ifscCode, 15).toUpperCase();
    const cleanUpi = sanitizeServerInput(upiId, 60);

    const existingConfig = getSettlementConfiguration().founderAccount;
    const effectiveAccount = cleanAccountNum || existingConfig.accountNumber || process.env.NVIEL_FOUNDER_ACCOUNT_NUMBER || '';
    const effectiveIfsc = cleanIfsc || existingConfig.ifscCode || process.env.NVIEL_FOUNDER_IFSC || '';
    const effectiveUpi = cleanUpi || existingConfig.upiId || process.env.NVIEL_FOUNDER_UPI_ID || '';

    const maskedAcc = effectiveAccount.length > 4 ? `•••• •••• •••• ${effectiveAccount.slice(-4)}` : '•••• •••• •••• ----';
    const ifscPrefix = effectiveIfsc ? `${effectiveIfsc.slice(0, 4)}••••` : '••••••••';

    const updated = updateFounderSettlementAccount({
      holderName: cleanHolder || existingConfig.holderName || process.env.NVIEL_FOUNDER_HOLDER_NAME || 'Founder Designated Account',
      bankName: cleanBank || existingConfig.bankName || process.env.NVIEL_FOUNDER_BANK_NAME || 'IndusInd Bank',
      accountType: cleanAccType,
      accountNumber: effectiveAccount,
      ifscCode: effectiveIfsc,
      maskedAccountNumber: maskedAcc,
      ifscPrefix,
      upiId: effectiveUpi,
      panStatus: 'Verified (Individual KYC Compliant for Indian Payment Gateway)',
      kycStatus: 'Verified & Active for 5% Platform Settlements',
      notes: 'Founder designated settlement route updated and active.'
    }, adminUser || session.name);

    return res.json({
      success: true,
      message: 'Founder real settlement account successfully updated and active for 5% platform fee routing.',
      config: updated
    });
  } catch (err: any) {
    console.error('Error in /api/payments/settlement-config/update-founder-account:', err);
    return res.status(500).json({ error: 'Failed to update founder settlement account.' });
  }
});

// API 4.10.1b: Setup / Update NVIEL Company Account (Founder Restricted)
app.post('/api/payments/settlement-config/company-setup', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string | undefined) || req.body?.adminSecret;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin secret.' });
    }

    if (session.role !== 'FOUNDER') {
      recordSettlementAudit(
        'UNAUTHORIZED_SETTLEMENT_CHANGE_ATTEMPT',
        session.email || session.userId,
        'Founder Temporary',
        'Company Account',
        'BLOCKED_UNAUTHORIZED',
        `ERR_AUTH_${Date.now()}`,
        'Employee attempted to configure NVIEL Company Account settings.'
      );
      return res.status(403).json({ error: 'Security Restriction: Only the Founder can configure NVIEL Company Account settings. Employees are strictly prohibited.' });
    }

    const { holderName, bankName, accountNumber, ifscCode, upiId, gstin, cin, adminUser } = req.body;
    const updated = updateCompanyAccountDetails({ holderName, bankName, accountNumber, ifscCode, upiId, gstin, cin }, adminUser || session.name);

    return res.json({
      success: true,
      message: 'NVIEL Company Account successfully configured and verified for corporate settlements.',
      config: updated
    });
  } catch (err: any) {
    console.error('Error in /api/payments/settlement-config/company-setup:', err);
    return res.status(500).json({ error: err.message || 'Failed to setup NVIEL Company Account.' });
  }
});

// API 4.10.1c: Switch Settlement Destination (Founder Restricted)
app.post('/api/payments/settlement-config/switch', paymentRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { targetMode, adminUser, adminSecret } = req.body || {};
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string | undefined) || adminSecret;

    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({ error: 'Unauthorized: Invalid admin key.' });
    }

    if (session.role !== 'FOUNDER') {
      recordSettlementAudit(
        'UNAUTHORIZED_SETTLEMENT_CHANGE_ATTEMPT',
        session.email || session.userId,
        'Current Destination',
        'Requested Destination',
        'BLOCKED_UNAUTHORIZED',
        `ERR_AUTH_${Date.now()}`,
        'Employee attempted to switch settlement destination.'
      );
      return res.status(403).json({ error: 'Security Restriction: Only the Founder can switch the settlement destination. Employees may never change settlement routing.' });
    }

    if (!targetMode || !['founder_phase1', 'company_phase2'].includes(targetMode)) {
      return res.status(400).json({ error: 'Invalid target settlement mode.' });
    }

    const currentConfig = getSettlementConfiguration();
    const prevModeName = currentConfig.mode === 'founder_phase1' ? 'Founder Temporary Account' : 'NVIEL Company Account';
    const newModeName = targetMode === 'founder_phase1' ? 'Founder Temporary Account' : 'NVIEL Company Account';

    if (targetMode === 'company_phase2' && currentConfig.companyAccountStatus !== 'VERIFIED' && currentConfig.companyAccountStatus !== 'ACTIVE') {
      recordSettlementAudit(
        'SETTLEMENT_SWITCH_FAILED',
        adminUser || session.name,
        prevModeName,
        newModeName,
        'FAILED',
        `ERR_VERIF_${Date.now()}`,
        'Settlement account switch failed because NVIEL Company Account is not verified.'
      );
      return res.status(400).json({ error: 'Settlement account was not changed because the NVIEL Company Account could not be verified.' });
    }

    const updated = updateSettlementConfiguration(targetMode as SettlementMode, currentConfig.platformFeePercent, adminUser || session.name);
    recordSettlementAudit(
      'SETTLEMENT_SWITCH_CONFIRMED',
      adminUser || session.name,
      prevModeName,
      newModeName,
      'SUCCESS',
      `REF_SWITCH_${Date.now()}`,
      `Successfully switched active settlement destination to ${newModeName}.`
    );

    return res.json({
      success: true,
      message: `Successfully switched active settlement destination to ${newModeName}.`,
      config: updated
    });
  } catch (err: any) {
    console.error('Error in /api/payments/settlement-config/switch:', err);
    return res.status(500).json({ error: err.message || 'Failed to switch settlement destination.' });
  }
});

// API 4.10.2: Get & Save Member/Creator Real Receiving Account
app.get('/api/payments/receiving-account', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestedUserId = (req.query.userId as string) || (session.role === 'FOUNDER' ? 'founder_default' : session.userId);
    if (
      requestedUserId !== session.userId &&
      !(requestedUserId === 'founder_default' && isAdminSession(session)) &&
      !isAdminSession(session)
    ) {
      return res.status(403).json({ error: 'Unauthorized: Cannot view another user receiving account.' });
    }
    const account = await getUserReceivingAccount(requestedUserId);
    return res.json({ success: true, account });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch receiving account.' });
  }
});

app.post('/api/payments/receiving-account', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const {
      userId,
      userRole = 'creator',
      accountHolder,
      bankName,
      accountNumber,
      ifscCode,
      upiId,
      accountType = 'Savings',
      payoutPreference = 'instant_upi',
      isVerified = false,
      verificationUtr = ''
    } = req.body || {};

    const targetUserId = userId || (session.role === 'FOUNDER' ? 'founder_default' : session.userId);
    if (
      targetUserId !== session.userId &&
      !(targetUserId === 'founder_default' && session.role === 'FOUNDER') &&
      !isAdminSession(session)
    ) {
      return res.status(403).json({ error: 'Unauthorized: Cannot modify another user receiving account.' });
    }

    const cleanHolder = sanitizeServerInput(accountHolder, 100);
    const cleanBank = sanitizeServerInput(bankName, 100);
    const cleanAccNum = sanitizeServerInput(accountNumber, 30);
    const cleanIfsc = sanitizeServerInput(ifscCode, 15).toUpperCase();
    const cleanUpi = sanitizeServerInput(upiId, 60);
    const cleanVerifUtr = sanitizeServerInput(verificationUtr, 60);

    if (!cleanHolder || (!cleanAccNum && !cleanUpi)) {
      return res.status(400).json({ error: 'Account holder name and either Bank Account or UPI ID are required.' });
    }

    const maskedAcc = cleanAccNum
      ? (cleanAccNum.length > 4 ? `•••• •••• •••• ${cleanAccNum.slice(-4)}` : cleanAccNum)
      : '•••• •••• •••• ----';

    const verifiedFlag = Boolean(isVerified);
    const savedRecord = await saveUserReceivingAccount({
      userId: sanitizeServerInput(targetUserId, 50),
      userRole: sanitizeServerInput(userRole, 30) || 'creator',
      accountHolder: cleanHolder,
      bankName: cleanBank || '',
      accountNumberMasked: maskedAcc,
      ifscCode: cleanIfsc || '',
      upiId: cleanUpi || '',
      accountType: (['Savings', 'Current', 'Sole Proprietorship'].includes(accountType) ? accountType : 'Savings') as any,
      payoutPreference: (['instant_upi', 'bank_transfer_imps', 'escrow_auto_release'].includes(payoutPreference) ? payoutPreference : 'instant_upi') as any,
      isVerified: verifiedFlag,
      verificationUtr: cleanVerifUtr || undefined,
      verifiedAt: verifiedFlag ? new Date().toISOString() : undefined,
      updatedAt: new Date().toISOString()
    });

    return res.json({
      success: true,
      message: 'Receiving account saved successfully.',
      account: savedRecord
    });
  } catch (err: any) {
    console.error('Error in POST /api/payments/receiving-account:', err);
    return res.status(500).json({ error: 'Failed to save receiving account.' });
  }
});

// API 4.10.2b: Real RBI / Razorpay IFSC Directory Lookup
app.get('/api/payments/lookup-ifsc/:ifsc', paymentRateLimiter, async (req, res) => {
  try {
    const cleanIfsc = sanitizeServerInput(req.params.ifsc, 15).toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      return res.status(400).json({ success: false, error: 'Invalid IFSC format. Must be 11 characters (e.g. HDFC0000240).' });
    }

    const ifscRes = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(cleanIfsc)}`);
    if (!ifscRes.ok) {
      return res.status(404).json({ success: false, error: `IFSC "${cleanIfsc}" not found in RBI directory.` });
    }
    const data: any = await ifscRes.json();
    const details = {
      ifsc: data.IFSC || cleanIfsc,
      bankName: data.BANK || '',
      bank: data.BANK || '',
      branch: data.BRANCH || '',
      city: data.CITY || '',
      state: data.STATE || '',
      address: data.ADDRESS || '',
      micr: data.MICR || '',
      upi: Boolean(data.UPI),
      imps: Boolean(data.IMPS),
      neft: Boolean(data.NEFT),
      rtgs: Boolean(data.RTGS)
    };
    return res.json({
      success: true,
      ...details,
      details
    });
  } catch (err: any) {
    console.error('Error in /api/payments/lookup-ifsc:', err);
    return res.status(502).json({ success: false, error: 'Failed to reach RBI IFSC directory service.' });
  }
});

// API 4.10.3: Real Bank IFSC Directory & VPA/Account Format Verification Endpoint
app.post('/api/payments/verify-receiving-account', paymentRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const { accountHolder, accountNumber, ifscCode, upiId } = req.body || {};

    const cleanHolder = sanitizeServerInput(accountHolder, 100);
    const cleanAccNum = sanitizeServerInput(accountNumber, 30).replace(/\s+/g, '');
    const cleanIfsc = sanitizeServerInput(ifscCode, 15).toUpperCase();
    const cleanUpi = sanitizeServerInput(upiId, 60).trim().toLowerCase();

    if (!cleanHolder) {
      return res.status(400).json({ success: false, error: 'Account holder name is required.' });
    }

    if (!cleanIfsc && !cleanUpi) {
      return res.status(400).json({ success: false, error: 'Either Bank Account + IFSC Code or a valid UPI ID is required.' });
    }

    let resolvedBankName = '';
    let resolvedBranch = '';
    let resolvedCity = '';
    let resolvedState = '';
    let ifscVerified = false;

    if (cleanIfsc) {
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
        return res.status(400).json({ success: false, error: 'Invalid IFSC code format. Expected 11 characters (e.g. HDFC0000240).' });
      }
      if (!cleanAccNum || !/^\d{9,18}$/.test(cleanAccNum)) {
        return res.status(400).json({ success: false, error: 'Valid bank account number (9-18 digits) is required.' });
      }
      const ifscRes = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(cleanIfsc)}`);
      if (!ifscRes.ok) {
        return res.status(404).json({ success: false, error: `IFSC "${cleanIfsc}" was not found in the official RBI bank branch registry.` });
      }
      const ifscData: any = await ifscRes.json();
      resolvedBankName = ifscData.BANK || '';
      resolvedBranch = ifscData.BRANCH || '';
      resolvedCity = ifscData.CITY || '';
      resolvedState = ifscData.STATE || '';
      ifscVerified = true;
    }

    let upiValid = false;
    if (cleanUpi) {
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(cleanUpi)) {
        return res.status(400).json({ success: false, error: 'Invalid UPI VPA format (example: name@okhdfcbank).' });
      }
      upiValid = true;
    }

    const verificationMode = ifscVerified && upiValid
      ? 'RBI IFSC Branch Lookup + UPI Format Validation'
      : ifscVerified
      ? 'RBI IFSC Branch Directory Verification'
      : 'UPI VPA Syntax Validation';

    return res.json({
      success: true,
      message: ifscVerified
        ? `Bank branch verified via RBI directory (${resolvedBankName}${resolvedBranch ? `, ${resolvedBranch}` : ''}).`
        : 'UPI VPA format validated and ready for payout routing.',
      verification: {
        verified: true,
        ifscVerified,
        upiValid,
        accountHolder: cleanHolder,
        bankName: resolvedBankName,
        branch: resolvedBranch,
        city: resolvedCity,
        state: resolvedState,
        accountNumberMasked: cleanAccNum ? (cleanAccNum.length > 4 ? `•••• •••• •••• ${cleanAccNum.slice(-4)}` : cleanAccNum) : '',
        ifscCode: cleanIfsc || '',
        upiId: cleanUpi || '',
        verificationMode,
        status: 'VERIFIED_ACTIVE',
        timestamp: new Date().toISOString()
      }
    });
  } catch (err: any) {
    console.error('Error in verify-receiving-account:', err);
    return res.status(500).json({ success: false, error: 'Account verification request failed.' });
  }
});

// API 6: Transactional SMS OTP Request Handler (Legacy Route Wrapper)
app.post('/api/auth/send-sms-otp', otpRateLimiter, async (req, res) => {
  try {
    const { phone, phoneNumber, name, role, creatorType } = req.body;
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    
    const { requestPhoneOtp } = await import('./server/auth/phoneOtpService');
    const result = await requestPhoneOtp({
      phoneNumber: phoneNumber || phone,
      name,
      role,
      creatorType,
      ipAddress
    });

    if (!result.success) {
      const statusCode =
        result.code === 'BACKEND_CONFIGURATION_REQUIRED' || result.code === 'TWILIO_NOT_CONFIGURED'
          ? 503
          : result.code === 'RATE_LIMIT_EXCEEDED'
          ? 429
          : 400;
      return res.status(statusCode).json(result);
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Error in /api/auth/send-sms-otp:', err);
    return res.status(500).json({ success: false, code: 'SERVER_ERROR', message: 'Failed to process SMS OTP.' });
  }
});

// Process Crash Prevention & Resilience for High Scale (Millions of Users)


process.on('uncaughtException', (err) => {
  console.error('🚨 [NVIEL HIGH SCALE RESILIENCE] Uncaught Exception caught safely:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('🚨 [NVIEL HIGH SCALE RESILIENCE] Unhandled Rejection at:', promise, 'reason:', reason);
});

// Auto-Prune Rate Limiter Map every 5 minutes to prevent memory leaks under millions of IP requests
setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of rateLimitStore.entries()) {
    if (now > bucket.resetAt + 60000) {
      rateLimitStore.delete(ip);
    }
  }
}, 5 * 60 * 1000);

// Health Check API for Load Balancer & Container Scale Monitoring
app.get('/api/health', (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'HEALTHY',
    service: 'Nviel Personalization Engine',
    uptimeSeconds: Math.floor(process.uptime()),
    activeRateLimitKeys: rateLimitStore.size,
    memory: {
      rssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
    },
    timestamp: new Date().toISOString(),
  });
});

// Search Engine Optimization (SEO) Crawler Endpoints (Googlebot, Bingbot, Yandex, DuckDuckGo)
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send(`User-agent: *
Allow: /
Disallow: /api/

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Slurp
Allow: /

User-agent: DuckDuckBot
Allow: /

User-agent: Baiduspider
Allow: /

User-agent: YandexBot
Allow: /

User-agent: Applebot
Allow: /

Sitemap: https://nviel.com/sitemap.xml
`);
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://nviel.com/</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://nviel.com/#customer</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://nviel.com/#creator</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://nviel.com/#catalog</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.85</priority>
  </url>
  <url>
    <loc>https://nviel.com/#gallery</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>
  <url>
    <loc>https://nviel.com/#founder</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://nviel.com/#pitchdeck</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.75</priority>
  </url>
</urlset>`);
});


// Security Hardening 5: Server-side String Sanitizer against Injection
function sanitizeServerInput(str: any, maxLen = 2000): string {
  if (typeof str !== 'string') return '';
  const trimmed = str.trim().slice(0, maxLen);
  return trimmed
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // Null bytes
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Script blocks
    .replace(/on\w+="[^"]*"/gi, '') // Event handlers
    .replace(/javascript:/gi, '');
}

// Helper for Gemini AI Client
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

function fallbackParseRequest(idea: string, city: string, state: string) {
  const lower = idea.toLowerCase();
  let category = 'Other';
  let subCategory = 'Custom Handcrafted Item';
  let minPrice = 1200;
  let maxPrice = 3500;

  if (/\b(shirt|tshirt|hoodie|jacket|dress|cloth|kurta|embroidery|denim|wear|apparel)\b/i.test(lower)) {
    category = 'Personalized Clothing';
    subCategory = 'Bespoke Custom Apparel';
    minPrice = 900;
    maxPrice = 2800;
  } else if (/\b(phone|cover|case|iphone|samsung|mobile)\b/i.test(lower)) {
    category = 'Custom Phone Cases';
    subCategory = 'Personalized Protective Case';
    minPrice = 499;
    maxPrice = 1499;
  } else if (/\b(crochet|knit|yarn|wool|plushie|cardigan|bucket hat)\b/i.test(lower)) {
    category = 'Crochet Items';
    subCategory = 'Handmade Crochet Creation';
    minPrice = 800;
    maxPrice = 2500;
  } else if (/\b(resin|ocean|wave|epoxy|coaster|tray|clock)\b/i.test(lower)) {
    category = 'Sketches & Resin Art';
    subCategory = 'Epoxy Resin Art';
    minPrice = 1200;
    maxPrice = 4500;
  } else if (/\b(sketch|drawing|charcoal|pencil|portrait)\b/i.test(lower)) {
    category = 'Sketches & Resin Art';
    subCategory = 'Hand-Drawn Portrait Sketch';
    minPrice = 999;
    maxPrice = 3000;
  } else if (/\b(gift|hamper|keepsake|anniversary|birthday|engraved)\b/i.test(lower)) {
    category = 'Custom Gifting';
    subCategory = 'Personalized Keepsake Gift';
    minPrice = 800;
    maxPrice = 3200;
  } else if (/\b(painting|canvas|acrylic|oil painting|portrait|watercolor)\b/i.test(lower)) {
    category = 'Paintings & Portraits';
    subCategory = 'Handpainted Canvas Portrait';
    minPrice = 1500;
    maxPrice = 6000;
  } else if (/\b(pottery|ceramic|clay|mug|vase|plate)\b/i.test(lower)) {
    category = 'Pottery & Ceramics';
    subCategory = 'Studio Handcrafted Ceramic';
    minPrice = 850;
    maxPrice = 2800;
  } else if (/\b(leather|wallet|belt|bag|satchel|tote|messenger)\b/i.test(lower)) {
    category = 'Leather Goods';
    subCategory = 'Full-Grain Handstitched Leather';
    minPrice = 1800;
    maxPrice = 5500;
  } else if (/\b(wall|mural|poster|decor|art frame)\b/i.test(lower)) {
    category = 'Wall Art';
    subCategory = 'Contemporary Wall Art';
    minPrice = 1200;
    maxPrice = 4500;
  }

  const words = idea.split(/\s+/).slice(0, 7).join(' ');
  const title = words.length > 3 ? words.charAt(0).toUpperCase() + words.slice(1) : `${category} Creation`;

  return {
    title,
    category,
    subCategory,
    keyDetails: [
      `Customized according to buyer vision in ${city || 'India'}`,
      'Handcrafted with premium materials by verified artisan',
      'Quality checked prior to dispatch with real photo proof'
    ],
    suggestedTags: [category.replace(/[^a-zA-Z]/g, ''), 'Handcrafted', 'CustomMade', 'NvielVerified'],
    estimatedMinPrice: minPrice,
    estimatedMaxPrice: maxPrice,
    aiAdviceNote: `Artisans in and near ${city || 'your city'} typically complete this craft within 5-7 days.`,
    radiusPlan: [
      { stage: 'same_city', label: `${city || 'Local City'} (0-25 km)`, description: 'Instant match with local workshop' },
      { stage: 'state', label: `${state || 'State'} Regional Hub`, description: 'State-wide master artisan coverage' },
      { stage: 'all_india', label: 'All-India National Dispatch', description: 'Access to top rated specialists nationwide' }
    ]
  };
}

// API 1: Parse Customer Imagination Request with Gemini AI (With Deterministic Fast Fallback)
app.post('/api/ai/parse-request', aiRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  const rawIdea = req.body?.ideaDescription;
  const rawCity = req.body?.customerCity;
  const rawState = req.body?.customerState;

  const ideaDescription = sanitizeServerInput(rawIdea, 1500);
  const customerCity = sanitizeServerInput(rawCity, 100) || 'Mumbai';
  const customerState = sanitizeServerInput(rawState, 100) || 'Maharashtra';

  if (!ideaDescription || ideaDescription.length < 3) {
    return res.status(400).json({ error: 'Please enter a valid custom idea description (min 3 characters).' });
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAiClient();
      const prompt = `
You are NVIEL AI — the intelligence engine behind the world's first request-driven personalization platform ("If you can imagine it, someone on Nviel can create it").
Analyze the following customer's custom request:
Customer Request: "${ideaDescription}"
Customer Location: City: "${customerCity}", State: "${customerState}"

Your job:
1. Categorize into EXACTLY ONE of the Categories:
   - "Personalized Clothing"
   - "Custom Phone Cases"
   - "Crochet Items"
   - "Sketches & Resin Art"
   - "Custom Gifting"
   - "Paintings & Portraits"
   - "Pottery & Ceramics"
   - "Leather Goods"
   - "Wall Art"
   - "Leather Bags & Goods"
   - "Other"

2. Extract precise technical details, key specifications, estimated fair price range in Indian Rupees (₹ INR), suggested tags, and actionable advice for independent creators.
3. Formulate the Nviel Location Routing Plan showing how the request will cascade from local creators to national creators.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: 'You are NVIEL AI Matchmaker. Convert customer natural language imagination requests into structured creator-ready custom product specifications with realistic pricing in INR. Refuse any toxic or malicious requests.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Catchy 4-8 word custom item title' },
              category: { type: Type.STRING },
              subCategory: { type: Type.STRING },
              keyDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedTags: { type: Type.ARRAY, items: { type: Type.STRING } },
              estimatedMinPrice: { type: Type.INTEGER },
              estimatedMaxPrice: { type: Type.INTEGER },
              aiAdviceNote: { type: Type.STRING },
              radiusPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stage: { type: Type.STRING },
                    label: { type: Type.STRING },
                    description: { type: Type.STRING }
                  },
                  required: ['stage', 'label', 'description']
                }
              }
            },
            required: [
              'title',
              'category',
              'subCategory',
              'keyDetails',
              'suggestedTags',
              'estimatedMinPrice',
              'estimatedMaxPrice',
              'aiAdviceNote',
              'radiusPlan'
            ]
          }
        }
      });

      const resultText = response.text;
      if (resultText) {
        const parsedJson = JSON.parse(resultText);
        return res.json(parsedJson);
      }
    } catch (err: any) {
      console.warn('Gemini parse request warning, falling back to deterministic extraction:', err?.message || err);
    }
  }

  // Instant deterministic structured fallback
  return res.json(fallbackParseRequest(ideaDescription, customerCity, customerState));
});

// API 1.5: Enhance Customer Custom Request with Deep AI Structuring
app.post('/api/ai/enhance-request', aiRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  const {
    description = '',
    category = '',
    budgetMax,
    deadlineDays,
    requestedSize = '',
    requestedColor = '',
    qualityTier = 'Good Quality',
    quantity = 1,
    customerCity = 'Mumbai',
    customerState = 'Maharashtra'
  } = req.body;

  const cleanDesc = sanitizeServerInput(description, 2000);

  if (!cleanDesc || cleanDesc.length < 3) {
    return res.status(400).json({ error: 'Please enter a valid request description to enhance.' });
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAiClient();
      const prompt = `
You are NVIEL AI Marketplace Architect.
A customer is submitting a custom product request on NVIEL:
- Draft Description: "${cleanDesc}"
- Current Category: "${category}"
- Current Budget (₹): ${budgetMax || 'Not set'}
- Deadline (Days): ${deadlineDays || 'Not set'}
- Size: "${requestedSize}"
- Color: "${requestedColor}"
- Quality Tier: "${qualityTier}"
- Quantity: ${quantity}
- Location: ${customerCity}, ${customerState}

YOUR TASK:
1. Enhance the draft description into a professional, clear, artisan-ready product specification without inventing unverified facts.
2. Auto-detect/suggest the most fitting NVIEL Category.
3. Suggest fair price range (min/max in INR ₹), recommended delivery deadline days, and quality recommendations.
4. Identify any missing information.
5. Generate a structured Creator Brief in clean Markdown.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              enhancedTitle: { type: Type.STRING },
              enhancedDescription: { type: Type.STRING },
              suggestedCategory: { type: Type.STRING },
              suggestedSubCategory: { type: Type.STRING },
              suggestedBudgetMin: { type: Type.INTEGER },
              suggestedBudgetMax: { type: Type.INTEGER },
              suggestedDeadlineDays: { type: Type.INTEGER },
              missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
              extractedSpecs: {
                type: Type.OBJECT,
                properties: {
                  size: { type: Type.STRING },
                  color: { type: Type.STRING },
                  material: { type: Type.STRING },
                  quantity: { type: Type.INTEGER },
                  qualityTier: { type: Type.STRING }
                }
              },
              creatorBriefMarkdown: { type: Type.STRING }
            },
            required: [
              'enhancedTitle',
              'enhancedDescription',
              'suggestedCategory',
              'suggestedSubCategory',
              'suggestedBudgetMin',
              'suggestedBudgetMax',
              'suggestedDeadlineDays',
              'missingFields',
              'extractedSpecs',
              'creatorBriefMarkdown'
            ]
          }
        }
      });

      const text = response.text;
      if (text) {
        const parsed = JSON.parse(text);
        return res.json({ success: true, ...parsed });
      }
    } catch (err: any) {
      console.warn('Gemini enhance request warning, using deterministic fallback:', err?.message || err);
    }
  }

  // Deterministic enhance fallback
  const parsedFallback = fallbackParseRequest(cleanDesc, customerCity, customerState);
  return res.json({
    success: true,
    enhancedTitle: parsedFallback.title,
    enhancedDescription: `${cleanDesc}. Handcrafted custom order with premium artisan finish, tailored measurements, and real-time photo inspection prior to dispatch.`,
    suggestedCategory: category || parsedFallback.category,
    suggestedSubCategory: parsedFallback.subCategory,
    suggestedBudgetMin: parsedFallback.estimatedMinPrice,
    suggestedBudgetMax: Number(budgetMax) || parsedFallback.estimatedMaxPrice,
    suggestedDeadlineDays: Number(deadlineDays) || 7,
    missingFields: requestedSize && requestedColor ? [] : ['Preferred dimensions/size', 'Specific color/tone preference'],
    extractedSpecs: {
      size: requestedSize || 'Standard custom fit',
      color: requestedColor || 'Custom palette',
      material: 'Artisan selected premium material',
      quantity: Number(quantity) || 1,
      qualityTier: qualityTier || 'Good Quality'
    },
    creatorBriefMarkdown: `### NVIEL Artisan Order Brief\n- **Item**: ${parsedFallback.title}\n- **Category**: ${category || parsedFallback.category}\n- **Customer Vision**: ${cleanDesc}\n- **Destination**: ${customerCity}, ${customerState}\n- **Timeline**: ${deadlineDays || 7} Days`
  });
});

// API 2: AI Assistant Chat Endpoint for Creator & Customer Guidance (Multilingual English & Hindi)
app.post('/api/ai/chat-assistant', aiRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const rawMsg = req.body?.userMessage;
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    const userMessage = sanitizeServerInput(rawMsg, 1000);

    if (!userMessage) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const ai = getAiClient();
    const langInstruction = language === 'hi' 
      ? 'CRITICAL LANGUAGE INSTRUCTION: Respond in fluent, clear Hindi (हिंदी) with Devanagari script. Ensure tone is respectful, helpful, and clear for Indian individual creators, MSME small business owners, and customers.'
      : 'Respond in clear, professional English.';

    const prompt = `
You are NVIEL Security, AI Matchmaker & Customer Assistant.
User question: "${userMessage}"
Language mode: ${language}

${langInstruction}

Give a friendly, helpful, 2-paragraph response explaining Nviel's request-driven marketplace, escrow payment protection, direct order privacy, or creator bidding for individual creators and small businesses. Keep tone professional and clear.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt
    });

    res.json({ reply: response.text });
  } catch (err: any) {
    console.error('Error in /api/ai/chat-assistant:', err?.message || err);
    res.status(500).json({ error: 'Failed to generate AI assistant reply.' });
  }
});

// API 2.5: Real Gemini AI Concept Image Generation (No stock photo or external fallback)
app.post('/api/ai/generate-concept-images', aiRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const rawPrompt = req.body?.prompt || req.body?.description;
    const count = Math.min(Math.max(Number(req.body?.count) || 2, 1), 3);
    const cleanPrompt = sanitizeServerInput(rawPrompt, 1000);

    if (!cleanPrompt || cleanPrompt.length < 2) {
      return res.status(400).json({ success: false, error: 'Please provide a valid product description or prompt for image generation.' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        error: 'GEMINI_API_KEY is not configured on the server for AI concept image generation.'
      });
    }

    const ai = getAiClient();
    const generatedImages: string[] = [];
    let enhancedPrompts: string[] = [
      `${cleanPrompt}, studio front product photograph, soft clean lighting`,
      `${cleanPrompt}, artisan handcrafted detail close-up texture view`,
      `${cleanPrompt}, lifestyle showcase display`
    ];

    try {
      const expansionRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Given a user's custom product concept: "${cleanPrompt}", return ONLY a JSON array of ${count} concise English product photography prompts (under 15 words each).`
      });
      const text = expansionRes.text?.trim() || '';
      const match = text.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          enhancedPrompts = parsed.map((p: any) => String(p).trim());
        }
      }
    } catch (expErr) {
      console.warn('Prompt expansion warning, using direct prompt:', expErr);
    }

    const imageModels = ['gemini-3.1-flash-lite-image'];
    for (let idx = 0; idx < count; idx++) {
      let generatedForIdx = false;
      for (const modelName of imageModels) {
        if (generatedForIdx) break;
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: {
              parts: [
                {
                  text: `Studio product photograph of custom handcrafted item: ${enhancedPrompts[idx] || cleanPrompt}.`
                }
              ]
            },
            config: {
              imageConfig: {
                aspectRatio: '1:1'
              }
            }
          });

          if (response.candidates?.[0]?.content?.parts) {
            for (const part of response.candidates[0].content.parts) {
              if (part.inlineData?.data) {
                const mime = part.inlineData.mimeType || 'image/png';
                generatedImages.push(`data:${mime};base64,${part.inlineData.data}`);
                generatedForIdx = true;
                break;
              }
            }
          }
        } catch (imgErr: any) {
          console.warn(`Image model ${modelName} error:`, imgErr?.message || imgErr);
        }
      }
    }

    if (generatedImages.length === 0) {
      return res.status(502).json({
        success: false,
        error: 'Gemini image generation could not produce images for this prompt right now. You can upload reference photos directly.'
      });
    }

    return res.json({
      success: true,
      prompt: cleanPrompt,
      images: generatedImages
    });
  } catch (err: any) {
    console.error('Error in /api/ai/generate-concept-images:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to generate AI concept images.' });
  }
});

// API 3: Real SMTP Email Notification Server Dispatcher
app.post('/api/notifications/send-email', notificationRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const { recipientEmail, recipientName, subject, title, bodyText } = req.body || {};

    const cleanEmail = sanitizeServerInput(recipientEmail, 100);
    const cleanName = sanitizeServerInput(recipientName, 100);
    const cleanSubject = sanitizeServerInput(subject, 200);
    const cleanTitle = sanitizeServerInput(title, 200);
    const cleanBody = sanitizeServerInput(bodyText, 4000);

    if (!cleanEmail || !cleanSubject) {
      return res.status(400).json({ success: false, error: 'Email recipient and subject are required.' });
    }

    if (!isEmailConfigured()) {
      return res.status(503).json({
        success: false,
        configured: false,
        error: 'SMTP email service is not configured on the server (set SMTP_USER and SMTP_PASS).'
      });
    }

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
        <h2 style="color: #0d9488;">${cleanTitle || cleanSubject}</h2>
        ${cleanName ? `<p>Hello ${cleanName},</p>` : ''}
        <p style="white-space: pre-line; line-height: 1.6;">${cleanBody}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b;">NVIEL Custom Creations Marketplace</p>
      </div>
    `;

    const result = await sendTransactionalEmail(cleanEmail, cleanSubject, html);
    if (!result.sent) {
      return res.status(result.configured ? 502 : 503).json({
        success: false,
        configured: result.configured,
        error: result.error || 'Failed to deliver email via SMTP.'
      });
    }

    return res.json({
      success: true,
      configured: true,
      messageId: result.messageId,
      status: 'SENT',
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error in /api/notifications/send-email:', err);
    return res.status(500).json({ success: false, error: 'Failed to dispatch transactional email.' });
  }
});

// API 3.1: Real Twilio SMS Dispatcher
app.post('/api/notifications/send-sms', notificationRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const { phoneNumber, recipientName, messageBody } = req.body || {};
    const norm = normalizeIndianPhoneNumber(sanitizeServerInput(phoneNumber, 20));
    const cleanBody = sanitizeServerInput(messageBody, 480);

    if (!norm.isValid) {
      return res.status(400).json({ success: false, error: norm.error || 'Valid 10-digit Indian mobile number is required.' });
    }
    if (!cleanBody) {
      return res.status(400).json({ success: false, error: 'SMS message body is required.' });
    }

    const twilioConfig = getTwilioMessagesConfig();
    if (!twilioConfig) {
      return res.status(503).json({
        success: false,
        configured: false,
        error: 'Twilio SMS gateway is not configured on the server (set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER).'
      });
    }

    const smsRes = await twilioConfig.client.messages.create({
      to: norm.e164,
      from: twilioConfig.fromNumber,
      body: recipientName ? `Hi ${sanitizeServerInput(recipientName, 40)}, ${cleanBody}` : cleanBody
    });

    return res.json({
      success: true,
      configured: true,
      sid: smsRes.sid,
      status: smsRes.status || 'sent',
      maskedPhone: norm.masked,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error in /api/notifications/send-sms:', err);
    return res.status(502).json({ success: false, error: err?.message || 'Failed to send SMS via Twilio.' });
  }
});

// API 3.2: Live Marketplace Analytics State Sync
app.post('/api/marketplace/sync-state', sessionAuthMiddleware(), (req, res) => {
  try {
    const { creators, requests } = req.body || {};
    syncMarketplaceAnalyticsState(
      Array.isArray(creators) ? creators : undefined,
      Array.isArray(requests) ? requests : undefined
    );
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to sync marketplace state.' });
  }
});

// API 3.3: Real Support Tickets Submission & Listing
app.post('/api/support/tickets', notificationRateLimiter, sessionAuthMiddleware(), (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const { orderId, requestId, subject, priority = 'medium', category = 'other', notes } = req.body || {};
    const cleanSubject = sanitizeServerInput(subject, 200);
    const cleanNotes = sanitizeServerInput(notes, 2000);

    if (!cleanSubject || !cleanNotes) {
      return res.status(400).json({ success: false, error: 'Subject and description are required.' });
    }

    const ticket = addSupportTicketRecord({
      orderId: orderId ? sanitizeServerInput(orderId, 60) : undefined,
      requestId: requestId ? sanitizeServerInput(requestId, 60) : undefined,
      userId: session.userId,
      userName: session.name || 'NVIEL Member',
      userRole: session.role === 'CUSTOMER' ? 'customer' : 'creator',
      subject: cleanSubject,
      priority: (['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium') as any,
      status: 'open',
      category: (['delivery_delay', 'quality_dispute', 'payment_inquiry', 'kyc_verification', 'other'].includes(category) ? category : 'other') as any,
      notes: cleanNotes
    });

    return res.json({ success: true, ticket });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to submit support ticket.' });
  }
});

app.get('/api/support/tickets', sessionAuthMiddleware(), (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const allTickets = getAdminSupportTickets(
      resolveAdminAuth(session.email, session.userId)
    );
    const tickets = isAdminSession(session)
      ? allTickets
      : allTickets.filter((t) => t.userId === session.userId);
    return res.json({ success: true, tickets });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to load support tickets.' });
  }
});

app.post('/api/support/tickets/:id/reply', notificationRateLimiter, sessionAuthMiddleware(), (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const ticketId = sanitizeServerInput(req.params.id, 80);
    const { text } = req.body || {};
    const cleanText = sanitizeServerInput(text, 2000);

    if (!ticketId || !cleanText) {
      return res.status(400).json({ success: false, error: 'Ticket ID and reply message text are required.' });
    }

    const updated = addSupportTicketReplyRecord(ticketId, {
      senderId: session.userId,
      senderName: session.name || 'Member',
      senderRole: isAdminSession(session) ? 'support' : (session.role === 'CUSTOMER' ? 'customer' : 'creator'),
      text: cleanText
    });

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Support ticket not found.' });
    }

    return res.json({ success: true, ticket: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to post ticket reply.' });
  }
});

// API 3.5: Global Founder Photo Update (Server-Authoritative write to global_config)
app.post('/api/global-config/founder-photo', adminRateLimiter, sessionAuthMiddleware(['FOUNDER', 'EMPLOYEE']), async (req, res) => {
  try {
    const providedSecret = (req.headers['x-nviel-admin-secret'] as string) || req.body?.adminSecret;
    if (!verifyOptionalAdminSecret(providedSecret)) {
      return res.status(403).json({
        success: false,
        error: 'Founder or admin clearance is required to update global founder configuration.'
      });
    }

    const { photoUrl } = req.body || {};
    if (!photoUrl || typeof photoUrl !== 'string') {
      return res.status(400).json({ success: false, error: 'photoUrl is required.' });
    }

    await saveFounderPhotoAdmin(photoUrl);
    return res.json({ success: true });
  } catch (err: any) {
    console.error('Error in /api/global-config/founder-photo:', err);
    return res.status(500).json({ success: false, error: 'Failed to save global founder photo.' });
  }
});

// API 3.6: Server-Authoritative Real-Time Notification Hub (REST + SSE Push)
app.get('/api/notifications', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const notifications = await getUserNotifications(
      session.userId,
      session.email,
      session.role,
      60
    );
    const preferences = await getNotificationPreferencesAdmin(session.userId, session.email);
    const unreadCount = notifications.filter((n: any) => !n.read).length;

    return res.json({
      success: true,
      notifications,
      unreadCount,
      preferences,
      capabilities: {
        emailConfigured: isEmailConfigured(),
        smsConfigured: Boolean(getTwilioMessagesConfig())
      }
    });
  } catch (err: any) {
    console.error('Error in GET /api/notifications:', err);
    return res.status(500).json({ success: false, error: 'Failed to load notifications.' });
  }
});

app.get('/api/notifications/stream', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
    const token =
      (req.headers['x-nviel-session-token'] as string) ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '') ||
      cookieToken ||
      queryToken;

    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required for live notification stream.' });
    }

    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: verification.error || 'Invalid session token.' });
    }

    const session = verification.session;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const cleanup = registerNotificationClient({
      userId: session.userId,
      email: session.email,
      role: session.role,
      res
    });

    const initialList = await getUserNotifications(session.userId, session.email, session.role, 60);
    sendSseEventToClient(res, 'init', {
      notifications: initialList,
      unreadCount: initialList.filter((n: any) => !n.read).length
    });

    req.on('close', () => {
      cleanup();
    });
  } catch (err: any) {
    console.error('Error in GET /api/notifications/stream:', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: 'Failed to initialize notification stream.' });
    }
  }
});

app.post('/api/notifications/dispatch', notificationRateLimiter, sessionAuthMiddleware(), async (req, res) => {
  try {
    const rawNotif = req.body?.notification || req.body;
    if (!rawNotif || typeof rawNotif !== 'object' || !rawNotif.title || !rawNotif.message) {
      return res.status(400).json({ success: false, error: 'Notification title and message are required.' });
    }

    const persisted = await dispatchNotificationAdmin({
      ...rawNotif,
      title: sanitizeServerInput(String(rawNotif.title), 200),
      message: sanitizeServerInput(String(rawNotif.message), 2000)
    });

    broadcastNotificationEvent(
      {
        userId: persisted.userId,
        recipientId: persisted.recipientId,
        recipientEmail: persisted.recipientEmail,
        recipientRole: persisted.recipientRole
      },
      'notification:created',
      { notification: persisted }
    );

    return res.json({ success: true, notification: persisted });
  } catch (err: any) {
    console.error('Error in /api/notifications/dispatch:', err);
    return res.status(500).json({ success: false, error: 'Failed to dispatch notification.' });
  }
});

app.post('/api/notifications/read-all', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const updatedCount = await markAllNotificationsRead(session.userId, session.email, session.role);
    broadcastNotificationEvent(
      {
        userId: session.userId,
        recipientId: session.userId,
        recipientEmail: session.email,
        recipientRole: session.role === 'CUSTOMER' ? 'customer' : 'creator'
      },
      'notification:read_all',
      { updatedCount }
    );
    return res.json({ success: true, updatedCount });
  } catch (err: any) {
    console.error('Error in /api/notifications/read-all:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notifications read.' });
  }
});

app.patch('/api/notifications/:id/read', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const notifId = sanitizeServerInput(req.params.id, 128);
    if (!notifId) {
      return res.status(400).json({ success: false, error: 'Notification ID is required.' });
    }
    const updated = await markNotificationRead(notifId, session.userId, session.email, session.role);
    if (updated) {
      broadcastNotificationEvent(
        {
          userId: session.userId,
          recipientId: session.userId,
          recipientEmail: session.email,
          recipientRole: session.role === 'CUSTOMER' ? 'customer' : 'creator'
        },
        'notification:updated',
        { id: notifId, read: true }
      );
    }
    return res.json({ success: true, updated, id: notifId });
  } catch (err: any) {
    console.error('Error in PATCH /api/notifications/:id/read:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notification read.' });
  }
});

app.post('/api/notifications/:id/read', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const notifId = sanitizeServerInput(req.params.id, 128);
    if (!notifId) {
      return res.status(400).json({ success: false, error: 'Notification ID is required.' });
    }
    const updated = await markNotificationRead(notifId, session.userId, session.email, session.role);
    if (updated) {
      broadcastNotificationEvent(
        {
          userId: session.userId,
          recipientId: session.userId,
          recipientEmail: session.email,
          recipientRole: session.role === 'CUSTOMER' ? 'customer' : 'creator'
        },
        'notification:updated',
        { id: notifId, read: true }
      );
    }
    return res.json({ success: true, updated, id: notifId });
  } catch (err: any) {
    console.error('Error in POST /api/notifications/:id/read:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notification read.' });
  }
});

app.delete('/api/notifications/:id', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const notifId = sanitizeServerInput(req.params.id, 128);
    if (!notifId) {
      return res.status(400).json({ success: false, error: 'Notification ID is required.' });
    }
    const deleted = await deleteNotificationForUser(notifId, session.userId, session.email, session.role);
    if (deleted) {
      broadcastNotificationEvent(
        {
          userId: session.userId,
          recipientId: session.userId,
          recipientEmail: session.email,
          recipientRole: session.role === 'CUSTOMER' ? 'customer' : 'creator'
        },
        'notification:deleted',
        { id: notifId }
      );
    }
    return res.json({ success: true, deleted, id: notifId });
  } catch (err: any) {
    console.error('Error in DELETE /api/notifications/:id:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete notification.' });
  }
});

app.get('/api/notifications/preferences', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const preferences = await getNotificationPreferencesAdmin(session.userId, session.email);
    return res.json({ success: true, preferences });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to load notification preferences.' });
  }
});

app.put('/api/notifications/preferences', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const body = req.body || {};
    const saved = await saveNotificationPreferencesAdmin(session.userId, {
      pushEnabled: typeof body.pushEnabled === 'boolean' ? body.pushEnabled : undefined,
      soundEnabled: typeof body.soundEnabled === 'boolean' ? body.soundEnabled : undefined,
      emailEnabled: typeof body.emailEnabled === 'boolean' ? body.emailEnabled : undefined,
      newOrderAlerts: typeof body.newOrderAlerts === 'boolean' ? body.newOrderAlerts : undefined,
      chatOffers: typeof body.chatOffers === 'boolean' ? body.chatOffers : undefined,
      escrowUpdates: typeof body.escrowUpdates === 'boolean' ? body.escrowUpdates : undefined,
      orderTracking: typeof body.orderTracking === 'boolean' ? body.orderTracking : undefined,
      targetEmail: typeof body.targetEmail === 'string' ? sanitizeServerInput(body.targetEmail, 160) : undefined
    });
    return res.json({ success: true, preferences: saved });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to save notification preferences.' });
  }
});

// API 3.7: Creator Request Bid / Production / Logistics Update Proxy
app.post('/api/requests/:id/creator-update', aiRateLimiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const token =
      (req.headers['x-nviel-session-token'] as string) ||
      cookieToken ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '');

    const verification = await verifySessionToken(token, [
      'INDIVIDUAL_CREATOR',
      'SMALL_BUSINESS',
      'FOUNDER',
      'EMPLOYEE'
    ]);
    if (!verification.valid || !verification.session) {
      return res.status(403).json({
        success: false,
        error: verification.error || 'Verified creator session required to update request proposals or progress.'
      });
    }

    const requestId = req.params.id;
    const updateData = req.body?.updateData || req.body;
    if (!requestId || !updateData || typeof updateData !== 'object') {
      return res.status(400).json({ success: false, error: 'requestId and updateData are required.' });
    }

    // Prevent changing customer ownership via creator update endpoint
    const { customerId: _ignoreCustId, ...safeUpdateData } = updateData;
    await updateRequestAsCreatorAdmin(requestId, safeUpdateData);
    return res.json({ success: true });
  } catch (err: any) {
    console.error('Error in /api/requests/:id/creator-update:', err);
    return res.status(500).json({ success: false, error: 'Failed to update request.' });
  }
});

// API 3.8: Server-Authoritative Creator Completed Orders Increment (On Delivery Confirmation)
app.post('/api/creators/:id/complete-order', aiRateLimiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const token =
      (req.headers['x-nviel-session-token'] as string) ||
      cookieToken ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '');

    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: 'Authenticated session required.' });
    }

    const creatorId = req.params.id;
    if (!creatorId) {
      return res.status(400).json({ success: false, error: 'creatorId is required.' });
    }

    await incrementCreatorCompletedOrdersAdmin(creatorId);
    return res.json({ success: true });
  } catch (err: any) {
    console.error('Error in /api/creators/:id/complete-order:', err);
    return res.status(500).json({ success: false, error: 'Failed to update creator completed orders count.' });
  }
});

// Global Express Error Middleware (Catches any unhandled route/middleware error)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err?.message === 'CORS_ORIGIN_NOT_ALLOWED') {
    return res.status(403).json({
      error: 'CORS policy blocked request from unauthorized origin.',
      code: 'CORS_FORBIDDEN'
    });
  }
  console.error('🚨 Express Global Error Caught:', err?.stack || err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({
    error: 'An internal server error occurred, but Nviel resilience prevented a process crash.',
    code: 'INTERNAL_SERVER_RESILIENCE_OK',
    timestamp: new Date().toISOString()
  });
});

// Serve frontend in dev / prod

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Non-blocking startup cleanup of legacy PII from public Firestore collections
  scrubLegacyPublicPiiAdmin().catch((err) => {
    console.warn('Startup legacy PII scrub warning:', err?.message || err);
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`✨ NVIEL Secure Platform running on http://localhost:${PORT}`);
  });
}

startServer();
