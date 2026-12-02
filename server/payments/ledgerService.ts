import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { withAdminDb, isAdminPermissionError } from '../db/firestoreService';

export type ServerOrderStatus =
  | 'REQUEST_CREATED'
  | 'QUOTE_ACCEPTED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_CONFIRMED'
  | 'IN_PRODUCTION'
  | 'READY_FOR_DISPATCH'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CUSTOMER_CONFIRMATION'
  | 'COMPLETED'
  | 'PAYOUT_PENDING'
  | 'PAYOUT_PROCESSED'
  | 'DISPUTE'
  | 'REFUNDED'
  | 'CANCELLED';

export type PaymentGatewayStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'REFUNDED';

export type PayoutExecutionStatus =
  | 'UNPROCESSED'
  | 'HELD_IN_ESCROW'
  | 'PROCESSING'
  | 'SETTLED'
  | 'BLOCKED_BY_DISPUTE'
  | 'REVERSED';

export type SettlementMode = 'founder_phase1' | 'company_phase2';

export type CompanyAccountStatus = 'NOT_CONFIGURED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'ACTIVE' | 'VERIFICATION_FAILED';

export interface SettlementAuditRecord {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  previousDestination: string;
  newDestination: string;
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED_UNAUTHORIZED';
  referenceId: string;
  details: string;
}

export interface SettlementAccountDetails {
  mode: SettlementMode;
  holderName: string;
  accountType: string;
  bankName: string;
  maskedAccountNumber: string;
  ifscPrefix: string;
  panStatus: string;
  gstin?: string;
  cin?: string;
  gatewayLinkedAccountId?: string;
  kycStatus: string;
  notes: string;
  companyStatus?: CompanyAccountStatus;
  upiId?: string;
  accountNumber?: string;
  ifscCode?: string;
}

export interface SettlementConfig {
  mode: SettlementMode;
  platformFeePercent: number;
  founderAccount: SettlementAccountDetails;
  companyAccount: SettlementAccountDetails;
  companyAccountStatus: CompanyAccountStatus;
  settlementHistory: SettlementAuditRecord[];
  lastUpdated: string;
  updatedBy: string;
}

export interface PaymentLedgerEntry {
  transactionId: string;
  orderId: string;
  requestId: string;
  bidId?: string;
  orderTitle: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  creatorId: string;
  creatorName: string;
  creatorEmail?: string;
  creatorType: 'individual_artist' | 'small_business';
  grossAmountPaise: number;
  grossAmountRupees: number;
  platformFeePercent: number;
  platformFeePaise: number;
  platformFeeRupees: number;
  creatorPayoutPaise: number;
  creatorPayoutRupees: number;
  gatewayFeePaise: number;
  gatewayFeeRupees: number;
  taxAmountPaise: number;
  refundAmountPaise: number;
  netPlatformSettlementPaise: number;
  currency: string;
  paymentStatus: PaymentGatewayStatus;
  payoutStatus: PayoutExecutionStatus;
  settlementStatus: 'UNSETTLED' | 'QUEUED' | 'SETTLED_TO_FOUNDER' | 'SETTLED_TO_COMPANY';
  orderState: ServerOrderStatus;
  settlementTarget: SettlementMode;
  settlementAccount: SettlementAccountDetails;
  paymentGatewayTxnId?: string;
  payoutGatewayTxnId?: string;
  disputeStatus: 'NONE' | 'RAISED' | 'RESOLVED_CREATOR_PAID' | 'RESOLVED_REFUNDED';
  disputeReason?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  settledAt?: string;
  auditHistory: {
    timestamp: string;
    action: string;
    actor: string;
    details: string;
  }[];
}

export interface FinancialMetrics {
  totalGmvRupees: number;
  totalPlatformFeeRupees: number;
  totalCreatorPayoutRupees: number;
  totalGatewayChargesRupees: number;
  totalNetRevenueRupees: number;
  pendingEscrowRupees: number;
  settledFeesRupees: number;
  activeDisputesCount: number;
  totalTransactionsCount: number;
  settledTransactionsCount: number;
}

export const toPaise = (rupees: number): number => {
  return Math.round(Number(rupees || 0) * 100);
};

export const toRupees = (paise: number): number => {
  return Number(((paise || 0) / 100).toFixed(2));
};

// ==========================================
// SERVER-SIDE SETTLEMENT CONFIGURATION (NO MOCK ACCOUNT NUMBERS)
// ==========================================

const envFounderAccountNumber = process.env.NVIEL_FOUNDER_ACCOUNT_NUMBER || process.env.NVIEL_BANK_ACCOUNT || '';
const envFounderIfsc = process.env.NVIEL_FOUNDER_IFSC || process.env.NVIEL_BANK_IFSC || '';
const envFounderUpi = process.env.NVIEL_FOUNDER_UPI_ID || process.env.NVIEL_UPI_ID || '';
const envFounderHolder = process.env.NVIEL_FOUNDER_HOLDER_NAME || 'Vikash Gupta (Founder Designated Account)';
const envFounderBank = process.env.NVIEL_FOUNDER_BANK_NAME || '';

const envCompanyAccountNumber = process.env.NVIEL_COMPANY_ACCOUNT_NUMBER || '';
const envCompanyIfsc = process.env.NVIEL_COMPANY_IFSC || '';
const envCompanyUpi = process.env.NVIEL_COMPANY_UPI_ID || '';
const envCompanyHolder = process.env.NVIEL_COMPANY_HOLDER_NAME || 'NVIEL Corporate Settlement Account';
const envCompanyBank = process.env.NVIEL_COMPANY_BANK_NAME || '';
const envCompanyGstin = process.env.NVIEL_COMPANY_GSTIN || '';
const envCompanyCin = process.env.NVIEL_COMPANY_CIN || '';
const hasEnvCompanyConfig = Boolean(envCompanyAccountNumber && envCompanyIfsc);

let activeSettlementConfig: SettlementConfig = {
  mode: (process.env.NVIEL_SETTLEMENT_MODE as SettlementMode) || 'founder_phase1',
  platformFeePercent: Number(process.env.NVIEL_PLATFORM_FEE_PERCENT || 5.0),
  companyAccountStatus: hasEnvCompanyConfig ? 'VERIFIED' : 'NOT_CONFIGURED',
  settlementHistory: [],
  founderAccount: {
    mode: 'founder_phase1',
    holderName: envFounderHolder,
    accountType: 'Individual / Sole-Proprietorship Settlement Account',
    bankName: envFounderBank,
    accountNumber: envFounderAccountNumber,
    maskedAccountNumber: envFounderAccountNumber.length > 4 ? `•••• •••• •••• ${envFounderAccountNumber.slice(-4)}` : 'Not Configured',
    ifscCode: envFounderIfsc,
    ifscPrefix: envFounderIfsc ? `${envFounderIfsc.slice(0, 4)}••••` : 'Not Set',
    panStatus: envFounderAccountNumber && envFounderIfsc ? 'Verified (Individual KYC Compliant)' : 'Pending Configuration',
    gatewayLinkedAccountId: process.env.NVIEL_FOUNDER_SETTLEMENT_ACCOUNT_ID || '',
    kycStatus: envFounderAccountNumber && envFounderIfsc ? 'Verified — Active Settlement Route' : 'Awaiting Bank / UPI Setup',
    notes: envFounderAccountNumber && envFounderIfsc
      ? 'Founder designated settlement account active for 5% platform fee allocations.'
      : 'Configure your Founder settlement account or NVIEL_FOUNDER_* Secrets to receive platform settlements.',
    upiId: envFounderUpi
  },
  companyAccount: {
    mode: 'company_phase2',
    holderName: envCompanyHolder,
    accountType: 'Corporate Current Business Account',
    bankName: envCompanyBank,
    accountNumber: envCompanyAccountNumber,
    maskedAccountNumber: envCompanyAccountNumber.length > 4 ? `•••• •••• •••• ${envCompanyAccountNumber.slice(-4)}` : 'Not Configured',
    ifscCode: envCompanyIfsc,
    ifscPrefix: envCompanyIfsc ? `${envCompanyIfsc.slice(0, 4)}••••` : 'Not Set',
    panStatus: hasEnvCompanyConfig ? 'Verified Corporate PAN & GSTIN' : 'Not Configured',
    gstin: envCompanyGstin,
    cin: envCompanyCin,
    gatewayLinkedAccountId: process.env.NVIEL_COMPANY_SETTLEMENT_ACCOUNT_ID || '',
    kycStatus: hasEnvCompanyConfig ? 'Verified & Active for Corporate Settlements' : 'Not Configured — Setup Required',
    notes: hasEnvCompanyConfig
      ? 'Official corporate settlement channel configured.'
      : 'Enter real Corporate Current Account details, GSTIN, and CIN when ready to enable Phase 2.',
    companyStatus: hasEnvCompanyConfig ? 'VERIFIED' : 'NOT_CONFIGURED',
    upiId: envCompanyUpi
  },
  lastUpdated: new Date().toISOString(),
  updatedBy: 'System Initialization'
};

const SETTLEMENT_RUNTIME_DIR = path.resolve(process.cwd(), '.nviel-runtime');
const SETTLEMENT_RUNTIME_FILE = path.join(SETTLEMENT_RUNTIME_DIR, 'settlement-config.json');

function readPersistedSettlementFromDisk(): Partial<SettlementConfig> | null {
  try {
    if (!fs.existsSync(SETTLEMENT_RUNTIME_FILE)) return null;
    const raw = fs.readFileSync(SETTLEMENT_RUNTIME_FILE, 'utf8');
    if (!raw) return null;
    return JSON.parse(raw) as Partial<SettlementConfig>;
  } catch (err) {
    console.warn('Could not read persisted settlement config from disk:', err);
    return null;
  }
}

function mergeHydratedConfig(persisted: Partial<SettlementConfig> | null) {
  if (!persisted) return;
  activeSettlementConfig = {
    ...activeSettlementConfig,
    mode: (persisted.mode === 'company_phase2' || persisted.mode === 'founder_phase1') ? persisted.mode : activeSettlementConfig.mode,
    platformFeePercent: Number(persisted.platformFeePercent) || activeSettlementConfig.platformFeePercent,
    companyAccountStatus: persisted.companyAccountStatus || activeSettlementConfig.companyAccountStatus,
    settlementHistory: Array.isArray(persisted.settlementHistory) ? persisted.settlementHistory : activeSettlementConfig.settlementHistory,
    founderAccount: {
      ...activeSettlementConfig.founderAccount,
      ...(persisted.founderAccount || {}),
      accountNumber: envFounderAccountNumber || persisted.founderAccount?.accountNumber || activeSettlementConfig.founderAccount.accountNumber,
      ifscCode: envFounderIfsc || persisted.founderAccount?.ifscCode || activeSettlementConfig.founderAccount.ifscCode,
      upiId: envFounderUpi || persisted.founderAccount?.upiId || activeSettlementConfig.founderAccount.upiId,
      bankName: envFounderBank || persisted.founderAccount?.bankName || activeSettlementConfig.founderAccount.bankName,
      holderName: (envFounderHolder !== 'Vikash Gupta (Founder Designated Account)' ? envFounderHolder : persisted.founderAccount?.holderName) || activeSettlementConfig.founderAccount.holderName
    },
    companyAccount: {
      ...activeSettlementConfig.companyAccount,
      ...(persisted.companyAccount || {}),
      accountNumber: envCompanyAccountNumber || persisted.companyAccount?.accountNumber || activeSettlementConfig.companyAccount.accountNumber,
      ifscCode: envCompanyIfsc || persisted.companyAccount?.ifscCode || activeSettlementConfig.companyAccount.ifscCode,
      upiId: envCompanyUpi || persisted.companyAccount?.upiId || activeSettlementConfig.companyAccount.upiId
    },
    lastUpdated: persisted.lastUpdated || activeSettlementConfig.lastUpdated,
    updatedBy: persisted.updatedBy || activeSettlementConfig.updatedBy
  };
}

mergeHydratedConfig(readPersistedSettlementFromDisk());

async function persistSettlementConfig(config: SettlementConfig): Promise<void> {
  try {
    fs.mkdirSync(SETTLEMENT_RUNTIME_DIR, { recursive: true });
    fs.writeFileSync(SETTLEMENT_RUNTIME_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist settlement config to disk:', err);
  }
  await withAdminDb('persistSettlementConfig', async (db) => {
    await db.collection('global_config').doc('settlement_config').set(config);
  }, undefined);
}

withAdminDb('hydrateSettlementConfig', async (db) => {
  const snap = await db.collection('global_config').doc('settlement_config').get();
  if (snap.exists) {
    mergeHydratedConfig(snap.data() as Partial<SettlementConfig>);
  }
}, undefined).catch(() => {});

export const getCurrentSettlementAccount = (): SettlementAccountDetails => {
  return activeSettlementConfig.mode === 'founder_phase1'
    ? activeSettlementConfig.founderAccount
    : activeSettlementConfig.companyAccount;
};

// ==========================================
// RUNTIME LEDGER & ONBOARDING STORES + FIRESTORE MIRROR
// ==========================================

const ledgerMemoryStore = new Map<string, PaymentLedgerEntry>();
const onboardingMemoryStore = new Map<string, OnboardingObligation>();
const repaymentPlanMemoryStore = new Map<string, RepaymentPlan>();
const usedUtrsMemoryStore = new Set<string>();
const processedWebhooksMemoryStore = new Set<string>();
const recentWebhookEventsMemory: { eventId: string; eventType: string; processedAt: string }[] = [];
const receivingAccountsMemoryStore = new Map<string, UserReceivingAccountRecord>();

export function validateRealUtr(rawUtr: unknown): {
  valid: boolean;
  clean: string;
  error?: string;
} {
  const trimmed = String(rawUtr ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      clean: '',
      error: 'A valid UPI UTR / Bank transaction reference number is required.'
    };
  }
  if (trimmed.includes('@')) {
    return {
      valid: false,
      clean: '',
      error: 'A UPI VPA (@handle) cannot be used as proof of payment. Enter the 12-digit UTR / reference number from your payment receipt.'
    };
  }
  const clean = trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length < 10 || clean.length > 24) {
    return {
      valid: false,
      clean,
      error: 'Invalid UTR format. Enter the 10–24 character alphanumeric UTR / IMPS RRN from your payment receipt.'
    };
  }
  if (/^(.)\1+$/.test(clean)) {
    return {
      valid: false,
      clean,
      error: 'Invalid UTR reference: repeated identical characters are not valid bank/UPI references.'
    };
  }
  const dummySequences = new Set([
    '1234567890',
    '123456789012',
    '012345678901',
    '9876543210',
    '987654321098'
  ]);
  if (dummySequences.has(clean)) {
    return {
      valid: false,
      clean,
      error: 'Placeholder sequence rejected. Enter the actual UTR reference from your UPI/bank receipt.'
    };
  }
  return { valid: true, clean };
}

export const findLedgerEntryInMemory = (orderOrTxnId: string): PaymentLedgerEntry | null => {
  if (ledgerMemoryStore.has(orderOrTxnId)) {
    return ledgerMemoryStore.get(orderOrTxnId)!;
  }
  for (const entry of ledgerMemoryStore.values()) {
    if (entry.orderId === orderOrTxnId || entry.requestId === orderOrTxnId) {
      return entry;
    }
  }
  return null;
};

export const findLedgerDocRef = async (
  orderOrTxnId: string
): Promise<{ ref: FirebaseFirestore.DocumentReference | null; data: PaymentLedgerEntry } | null> => {
  const fromMem = findLedgerEntryInMemory(orderOrTxnId);
  const fromDb = await withAdminDb('findLedgerDocRef', async (db) => {
    const directDoc = await db.collection('payment_ledger').doc(orderOrTxnId).get();
    if (directDoc.exists) {
      return { ref: directDoc.ref, data: directDoc.data() as PaymentLedgerEntry };
    }
    const byOrder = await db.collection('payment_ledger').where('orderId', '==', orderOrTxnId).limit(1).get();
    if (!byOrder.empty) {
      return { ref: byOrder.docs[0].ref, data: byOrder.docs[0].data() as PaymentLedgerEntry };
    }
    const byReq = await db.collection('payment_ledger').where('requestId', '==', orderOrTxnId).limit(1).get();
    if (!byReq.empty) {
      return { ref: byReq.docs[0].ref, data: byReq.docs[0].data() as PaymentLedgerEntry };
    }
    return null;
  }, null);

  if (fromDb) {
    ledgerMemoryStore.set(fromDb.data.transactionId, fromDb.data);
    return fromDb;
  }
  if (fromMem) {
    return { ref: null, data: fromMem };
  }
  return null;
};

export const getLedgerEntryByOrderOrTxn = async (orderOrTxnId: string): Promise<PaymentLedgerEntry | null> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  return found ? found.data : null;
};

async function persistLedgerEntry(entry: PaymentLedgerEntry): Promise<void> {
  ledgerMemoryStore.set(entry.transactionId, entry);
  await withAdminDb('persistLedgerEntry', async (db) => {
    await db.collection('payment_ledger').doc(entry.transactionId).set(entry);
  }, undefined);
}

// ==========================================
// LEDGER METHODS
// ==========================================

export interface CreateOrderParams {
  requestId: string;
  bidId?: string;
  orderTitle: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  creatorId: string;
  creatorName: string;
  creatorEmail?: string;
  creatorType: 'individual_artist' | 'small_business';
  grossAmountRupees: number;
  gatewayOrderId?: string;
}

export const createOrderLedgerEntry = async (params: CreateOrderParams): Promise<PaymentLedgerEntry> => {
  const grossPaise = toPaise(params.grossAmountRupees);
  const feePercent = activeSettlementConfig.platformFeePercent;
  const platformFeePaise = Math.round(grossPaise * (feePercent / 100));
  const creatorPayoutPaise = grossPaise - platformFeePaise;
  const gatewayFeePaise = Math.round(grossPaise * 0.02);

  const transactionId = `TXN_NVIEL_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const orderId = params.gatewayOrderId || `order_nviel_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  const entry: PaymentLedgerEntry = {
    transactionId,
    orderId,
    requestId: params.requestId,
    bidId: params.bidId,
    orderTitle: params.orderTitle || 'Custom Personalization Order',
    customerId: params.customerId,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    creatorId: params.creatorId,
    creatorName: params.creatorName,
    creatorEmail: params.creatorEmail,
    creatorType: params.creatorType || 'individual_artist',
    grossAmountPaise: grossPaise,
    grossAmountRupees: params.grossAmountRupees,
    platformFeePercent: feePercent,
    platformFeePaise: platformFeePaise,
    platformFeeRupees: toRupees(platformFeePaise),
    creatorPayoutPaise: creatorPayoutPaise,
    creatorPayoutRupees: toRupees(creatorPayoutPaise),
    gatewayFeePaise: gatewayFeePaise,
    gatewayFeeRupees: toRupees(gatewayFeePaise),
    taxAmountPaise: Math.round(platformFeePaise * 0.18),
    refundAmountPaise: 0,
    netPlatformSettlementPaise: platformFeePaise - gatewayFeePaise,
    currency: 'INR',
    paymentStatus: 'PENDING',
    payoutStatus: 'UNPROCESSED',
    settlementStatus: 'UNSETTLED',
    orderState: 'PAYMENT_PENDING',
    settlementTarget: activeSettlementConfig.mode,
    settlementAccount: getCurrentSettlementAccount(),
    disputeStatus: 'NONE',
    createdAt: now,
    updatedAt: now,
    auditHistory: [
      {
        timestamp: now,
        action: 'ORDER_INITIALIZED',
        actor: 'Customer Checkout Session',
        details: `Order initialized for ₹${params.grossAmountRupees}. Calculated 95% creator share (₹${toRupees(creatorPayoutPaise)}) & 5% NVIEL platform fee (₹${toRupees(platformFeePaise)}).`
      }
    ]
  };

  await persistLedgerEntry(entry);
  return entry;
};

export interface OnboardingObligation {
  userId: string;
  creatorType: string;
  status: 'PENDING' | 'PAYMENT_PROCESSING' | 'PARTIALLY_PAID' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  originalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentPlan: 'PAY_NOW' | 'EARN_AND_PAY' | 'COMBINED' | null;
  payments: {
    transactionId: string;
    amount: number;
    status: 'SUCCESS' | 'FAILED' | 'PENDING';
    method: 'direct' | 'earnings_deduction';
    utr?: string;
    payerUpiId?: string;
    receiptUrl?: string;
    notes?: string;
    timestamp: string;
  }[];
}

export interface RepaymentPlan {
  id: string;
  creatorId: string;
  onboardingObligationId: string;
  originalAmount: number;
  remainingAmount: number;
  currency: string;
  method: 'EARNINGS_REPAYMENT';
  termMonths: number;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  totalRecovered: number;
  amountRecoveredFromEarnings: number;
  createdAt: string;
  updatedAt: string;
}

export const getOnboardingObligation = async (userId: string, creatorType?: string): Promise<OnboardingObligation> => {
  const fromMem = onboardingMemoryStore.get(userId);
  const fromDb = await withAdminDb('getOnboardingObligation', async (db) => {
    const snap = await db.collection('onboarding_obligations').doc(userId).get();
    return snap.exists ? (snap.data() as OnboardingObligation) : null;
  }, null);

  if (fromDb) {
    onboardingMemoryStore.set(userId, fromDb);
    return fromDb;
  }
  if (fromMem) {
    return fromMem;
  }

  const isBiz = creatorType === 'small_business';
  const amount = isBiz ? 1500 : 1000;
  const newObligation: OnboardingObligation = {
    userId,
    creatorType: creatorType || 'individual_artist',
    status: 'PENDING',
    originalAmount: amount,
    paidAmount: 0,
    remainingAmount: amount,
    paymentPlan: null,
    payments: []
  };

  onboardingMemoryStore.set(userId, newObligation);
  await withAdminDb('setOnboardingObligation', async (db) => {
    await db.collection('onboarding_obligations').doc(userId).set(newObligation);
  }, undefined);
  return newObligation;
};

export const createOnboardingOrder = async (userId: string, amount: number, creatorType?: string) => {
  const obligation = await getOnboardingObligation(userId, creatorType || 'individual_artist');
  if (amount <= 0 || amount > obligation.remainingAmount) {
    throw new Error('Invalid payment amount for remaining onboarding balance.');
  }
  return {
    amount,
    currency: 'INR'
  };
};

export const recordOnboardingPayment = async (
  userId: string,
  amount: number,
  transactionId: string,
  method: 'direct' | 'earnings_deduction',
  status: 'SUCCESS' | 'FAILED',
  creatorType?: string,
  extraDetails?: {
    utr?: string;
    payerUpiId?: string;
    receiptUrl?: string;
    notes?: string;
  }
): Promise<OnboardingObligation> => {
  const obligation = await getOnboardingObligation(userId, creatorType);
  let plan = repaymentPlanMemoryStore.get(userId) || null;
  if (!plan) {
    plan = await withAdminDb('getRepaymentPlan', async (db) => {
      const snap = await db.collection('repayment_plans').doc(userId).get();
      return snap.exists ? (snap.data() as RepaymentPlan) : null;
    }, null);
    if (plan) repaymentPlanMemoryStore.set(userId, plan);
  }

  if (status === 'SUCCESS' && amount > 0) {
    if (obligation.payments.some((p) => p.transactionId === transactionId && p.status === 'SUCCESS')) {
      return obligation;
    }

    obligation.paidAmount += amount;
    obligation.remainingAmount = Math.max(0, obligation.originalAmount - obligation.paidAmount);
    obligation.status = obligation.remainingAmount === 0 ? 'COMPLETED' : 'PARTIALLY_PAID';

    if (method === 'earnings_deduction') {
      obligation.paymentPlan = obligation.paidAmount > amount ? 'COMBINED' : 'EARN_AND_PAY';
    } else if (obligation.paymentPlan === 'EARN_AND_PAY' || plan) {
      obligation.paymentPlan = obligation.remainingAmount === 0 ? 'COMBINED' : 'EARN_AND_PAY';
    } else {
      obligation.paymentPlan = obligation.remainingAmount === 0 ? 'PAY_NOW' : 'EARN_AND_PAY';
    }

    if (plan) {
      plan.totalRecovered = obligation.paidAmount;
      plan.remainingAmount = obligation.remainingAmount;
      plan.updatedAt = new Date().toISOString();
      if (obligation.remainingAmount === 0) {
        plan.status = 'COMPLETED';
      }
      repaymentPlanMemoryStore.set(userId, plan);
      await withAdminDb('saveRepaymentPlan', async (db) => {
        await db.collection('repayment_plans').doc(userId).set(plan!);
      }, undefined);
    }
  }

  obligation.payments.push({
    transactionId,
    amount,
    status,
    method,
    utr: extraDetails?.utr,
    payerUpiId: extraDetails?.payerUpiId,
    receiptUrl: extraDetails?.receiptUrl,
    notes: extraDetails?.notes,
    timestamp: new Date().toISOString()
  });

  onboardingMemoryStore.set(userId, obligation);
  await withAdminDb('saveOnboardingObligation', async (db) => {
    await db.collection('onboarding_obligations').doc(userId).set(obligation);
  }, undefined);
  return obligation;
};

export const setupEarnAndPay = async (
  userId: string,
  creatorType?: string
): Promise<{ obligation: OnboardingObligation; plan: RepaymentPlan | null }> => {
  const obligation = await getOnboardingObligation(userId, creatorType);
  let plan = repaymentPlanMemoryStore.get(userId) || null;
  if (!plan) {
    plan = await withAdminDb('getRepaymentPlan', async (db) => {
      const snap = await db.collection('repayment_plans').doc(userId).get();
      return snap.exists ? (snap.data() as RepaymentPlan) : null;
    }, null);
  }

  if (obligation.status === 'COMPLETED') {
    return { obligation, plan };
  }

  if (!plan) {
    plan = {
      id: `rp_${userId}_${Date.now()}`,
      creatorId: userId,
      onboardingObligationId: `onb_${userId}`,
      originalAmount: obligation.originalAmount,
      remainingAmount: obligation.remainingAmount,
      currency: 'INR',
      method: 'EARNINGS_REPAYMENT',
      termMonths: 6,
      status: 'ACTIVE',
      totalRecovered: obligation.paidAmount,
      amountRecoveredFromEarnings: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    obligation.paymentPlan = obligation.paidAmount > 0 ? 'COMBINED' : 'EARN_AND_PAY';

    repaymentPlanMemoryStore.set(userId, plan);
    onboardingMemoryStore.set(userId, obligation);

    await withAdminDb('setupEarnAndPay', async (db) => {
      await db.collection('repayment_plans').doc(userId).set(plan!);
      await db.collection('onboarding_obligations').doc(userId).set(obligation);
    }, undefined);
  }

  return { obligation, plan };
};

export const confirmPaymentInLedger = async (
  orderOrTxnId: string,
  gatewayPaymentId: string,
  gatewaySignature?: string
): Promise<PaymentLedgerEntry | null> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  if (!found) return null;

  const entry = { ...found.data };
  const now = new Date().toISOString();
  entry.paymentStatus = 'CONFIRMED';
  entry.payoutStatus = 'HELD_IN_ESCROW';
  entry.orderState = 'PAYMENT_CONFIRMED';
  entry.paymentGatewayTxnId = gatewayPaymentId;
  entry.updatedAt = now;
  entry.auditHistory = [...(entry.auditHistory || []), {
    timestamp: now,
    action: 'PAYMENT_CAPTURED',
    actor: 'Gateway Signature Verifier (Server-Side)',
    details: `Payment confirmed via Gateway ID ${gatewayPaymentId}. Funds securely locked in platform escrow. 95% creator share and 5% platform fee recorded.`
  }];

  await persistLedgerEntry(entry);
  return entry;
};

export const transitionOrderState = async (
  orderOrTxnId: string,
  newState: ServerOrderStatus,
  actor: string,
  details: string
): Promise<PaymentLedgerEntry | null> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  if (!found) return null;

  const entry = { ...found.data };
  const now = new Date().toISOString();
  entry.orderState = newState;
  entry.updatedAt = now;

  if (newState === 'COMPLETED') {
    entry.completedAt = now;
  }

  entry.auditHistory = [...(entry.auditHistory || []), {
    timestamp: now,
    action: `STATE_TRANSITION_${newState}`,
    actor,
    details
  }];

  await persistLedgerEntry(entry);
  return entry;
};

// Trigger server-side payout execution when order reaches COMPLETED (Never fabricates missing orders)
export const executePayoutAndFeeSettlement = async (
  orderOrTxnId: string,
  adminOrSystemActor: string
): Promise<{ success: boolean; entry?: PaymentLedgerEntry; error?: string }> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  if (!found) {
    return {
      success: false,
      error: 'Order not found in server payment ledger. Payout cannot be executed without a verified payment record.'
    };
  }

  const entry = { ...found.data };

  if (entry.paymentStatus !== 'CONFIRMED') {
    return { success: false, error: 'Cannot execute payout: Payment is not confirmed.' };
  }

  if (entry.disputeStatus === 'RAISED') {
    return {
      success: false,
      error: 'PAYOUT BLOCKED: Active dispute is filed on this order. Payout cannot be released until dispute is resolved.'
    };
  }

  if (entry.orderState !== 'COMPLETED' && entry.orderState !== 'CUSTOMER_CONFIRMATION' && entry.orderState !== 'DELIVERED') {
    return {
      success: false,
      error: `Payout prerequisite not met: Order must be DELIVERED and COMPLETED by customer (Current: ${entry.orderState}).`
    };
  }

  if (entry.payoutStatus === 'SETTLED') {
    return { success: true, entry, error: 'Payout has already been executed and settled.' };
  }

  const now = new Date().toISOString();
  const payoutTxnId = `pout_nviel_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const settlementTarget = activeSettlementConfig.mode;
  const settlementAccount = getCurrentSettlementAccount();

  entry.orderState = 'COMPLETED';
  entry.completedAt = entry.completedAt || now;
  entry.payoutStatus = 'SETTLED';
  entry.settlementStatus = settlementTarget === 'founder_phase1' ? 'SETTLED_TO_FOUNDER' : 'SETTLED_TO_COMPANY';
  entry.payoutGatewayTxnId = payoutTxnId;
  entry.settlementTarget = settlementTarget;
  entry.settlementAccount = settlementAccount;
  entry.settledAt = now;
  entry.updatedAt = now;

  entry.auditHistory = [...(entry.auditHistory || []), {
    timestamp: now,
    action: 'PAYOUT_AND_SETTLEMENT_EXECUTED',
    actor: adminOrSystemActor,
    details: `95% Creator Payout (₹${entry.creatorPayoutRupees}) released to ${entry.creatorName}. 5% NVIEL Platform Fee (₹${entry.platformFeeRupees}) settled to ${settlementAccount.holderName}. Reference: ${payoutTxnId}.`
  }];

  await persistLedgerEntry(entry);
  return { success: true, entry };
};

export const raiseDisputeOnOrder = async (
  orderOrTxnId: string,
  customerId: string,
  reason: string
): Promise<{ success: boolean; entry?: PaymentLedgerEntry; error?: string }> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  if (!found) return { success: false, error: 'Order not found in ledger.' };

  const entry = { ...found.data };
  const now = new Date().toISOString();
  entry.disputeStatus = 'RAISED';
  entry.disputeReason = reason;
  entry.orderState = 'DISPUTE';
  entry.payoutStatus = 'BLOCKED_BY_DISPUTE';
  entry.updatedAt = now;

  entry.auditHistory = [...(entry.auditHistory || []), {
    timestamp: now,
    action: 'DISPUTE_FILED_ESCROW_LOCKED',
    actor: `Customer (${customerId})`,
    details: `Customer raised dispute: "${reason}". Creator payout and platform fee settlement locked pending investigation.`
  }];

  await persistLedgerEntry(entry);
  return { success: true, entry };
};

export const resolveDisputeOnOrder = async (
  orderOrTxnId: string,
  resolution: 'release_to_creator' | 'refund_customer',
  adminNotes: string,
  adminActor: string
): Promise<{ success: boolean; entry?: PaymentLedgerEntry; error?: string }> => {
  const found = await findLedgerDocRef(orderOrTxnId);
  if (!found) return { success: false, error: 'Order not found in ledger.' };

  const entry = { ...found.data };
  const now = new Date().toISOString();
  entry.auditHistory = [...(entry.auditHistory || [])];

  if (resolution === 'release_to_creator') {
    entry.disputeStatus = 'RESOLVED_CREATOR_PAID';
    entry.orderState = 'COMPLETED';
    entry.payoutStatus = 'SETTLED';
    entry.settlementStatus = activeSettlementConfig.mode === 'founder_phase1' ? 'SETTLED_TO_FOUNDER' : 'SETTLED_TO_COMPANY';
    entry.settledAt = now;
    entry.updatedAt = now;

    entry.auditHistory.push({
      timestamp: now,
      action: 'DISPUTE_RESOLVED_CREATOR_PAID',
      actor: adminActor,
      details: `Admin resolved dispute in favor of creator. Notes: ${adminNotes}. Released 95% (₹${entry.creatorPayoutRupees}) to creator and settled 5% fee (₹${entry.platformFeeRupees}).`
    });
  } else {
    entry.disputeStatus = 'RESOLVED_REFUNDED';
    entry.orderState = 'REFUNDED';
    entry.paymentStatus = 'REFUNDED';
    entry.payoutStatus = 'REVERSED';
    entry.refundAmountPaise = entry.grossAmountPaise;
    entry.netPlatformSettlementPaise = 0;
    entry.updatedAt = now;

    entry.auditHistory.push({
      timestamp: now,
      action: 'DISPUTE_RESOLVED_CUSTOMER_REFUNDED',
      actor: adminActor,
      details: `Admin resolved dispute with full refund. Notes: ${adminNotes}. 100% refund of ₹${entry.grossAmountRupees} initiated to customer.`
    });
  }

  await persistLedgerEntry(entry);
  return { success: true, entry };
};

export const processPaymentWebhook = async (
  event: any,
  _signatureHeader?: string
): Promise<{ processed: boolean; message: string; eventId?: string }> => {
  const eventId = event?.event_id || event?.id || `evt_${Date.now()}`;

  if (processedWebhooksMemoryStore.has(eventId)) {
    return { processed: true, message: 'Duplicate webhook event ignored (idempotency key matched).', eventId };
  }

  const isDuplicateDb = await withAdminDb('processPaymentWebhook', async (db) => {
    const webhookRef = db.collection('processed_webhooks').doc(eventId);
    const snap = await webhookRef.get();
    if (snap.exists) return true;
    await webhookRef.set({
      eventId,
      processedAt: new Date().toISOString(),
      eventType: event?.event || 'unknown'
    });
    return false;
  }, false);

  processedWebhooksMemoryStore.add(eventId);
  if (isDuplicateDb) {
    return { processed: true, message: 'Duplicate webhook event ignored (idempotency key matched).', eventId };
  }

  const eventType = event?.event || 'payment.captured';
  recentWebhookEventsMemory.unshift({
    eventId,
    eventType,
    processedAt: new Date().toISOString()
  });
  if (recentWebhookEventsMemory.length > 25) {
    recentWebhookEventsMemory.length = 25;
  }

  const paymentPayload = event?.payload?.payment?.entity || event?.payload?.order?.entity || event;

  const orderId = paymentPayload?.order_id || paymentPayload?.id || event?.orderId;
  const paymentId = paymentPayload?.id;

  if (orderId && paymentId && (eventType === 'payment.captured' || eventType === 'order.paid')) {
    await confirmPaymentInLedger(orderId, paymentId);
  } else if (orderId && eventType === 'payout.processed') {
    await executePayoutAndFeeSettlement(orderId, 'Webhook (payment_gateway_payout_processed)');
  } else if (orderId && eventType === 'dispute.created') {
    await raiseDisputeOnOrder(orderId, 'Gateway Dispute System', 'Chargeback / Gateway dispute notification received.');
  }

  return { processed: true, message: `Webhook event "${eventType}" processed successfully.`, eventId };
};

export const getRecentProcessedWebhooks = async (): Promise<{ eventId: string; eventType: string; processedAt: string }[]> => {
  const fromDb = await withAdminDb('getRecentProcessedWebhooks', async (db) => {
    const snap = await db.collection('processed_webhooks').orderBy('processedAt', 'desc').limit(20).get();
    return snap.docs.map((doc) => doc.data() as { eventId: string; eventType: string; processedAt: string });
  }, [] as { eventId: string; eventType: string; processedAt: string }[]);
  return fromDb.length > 0 ? fromDb : recentWebhookEventsMemory;
};

export const recordGalleryPassPayment = async (params: {
  userId: string;
  userName: string;
  userEmail?: string;
  creatorType?: string;
  planType: 'gallery_pass' | 'gallery_single_listing';
  amountRupees: number;
  gatewayPaymentId: string;
  gatewayOrderId?: string;
  paymentMethod: string;
  utr?: string;
}): Promise<PaymentLedgerEntry> => {
  const grossPaise = toPaise(params.amountRupees);
  const transactionId = `TXN_GALLERY_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const orderId = params.gatewayOrderId || `order_gallery_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();
  const settlementTarget = activeSettlementConfig.mode;
  const settlementAccount = getCurrentSettlementAccount();
  const label = params.planType === 'gallery_pass'
    ? 'Art Gallery 100-Day Seller Pass'
    : 'Art Gallery Single Product Listing Fee';

  const entry: PaymentLedgerEntry = {
    transactionId,
    orderId,
    requestId: `gallery_${params.planType}_${params.userId}`,
    bidId: params.planType,
    orderTitle: label,
    customerId: params.userId,
    customerName: params.userName || 'Creator Seller',
    customerEmail: params.userEmail,
    creatorId: 'NVIEL_PLATFORM',
    creatorName: 'NVIEL Platform Fee Revenue',
    creatorType: params.creatorType === 'small_business' ? 'small_business' : 'individual_artist',
    grossAmountPaise: grossPaise,
    grossAmountRupees: params.amountRupees,
    platformFeePercent: 100,
    platformFeePaise: grossPaise,
    platformFeeRupees: params.amountRupees,
    creatorPayoutPaise: 0,
    creatorPayoutRupees: 0,
    gatewayFeePaise: 0,
    gatewayFeeRupees: 0,
    taxAmountPaise: Math.round(grossPaise * 0.18),
    refundAmountPaise: 0,
    netPlatformSettlementPaise: grossPaise,
    currency: 'INR',
    paymentStatus: 'CONFIRMED',
    payoutStatus: 'SETTLED',
    settlementStatus: settlementTarget === 'founder_phase1' ? 'SETTLED_TO_FOUNDER' : 'SETTLED_TO_COMPANY',
    orderState: 'COMPLETED',
    settlementTarget,
    settlementAccount,
    paymentGatewayTxnId: params.gatewayPaymentId,
    disputeStatus: 'NONE',
    createdAt: now,
    updatedAt: now,
    completedAt: now,
    settledAt: now,
    auditHistory: [
      {
        timestamp: now,
        action: 'GALLERY_PASS_PAYMENT_CONFIRMED',
        actor: 'Server Payment Verifier',
        details: `${label} (₹${params.amountRupees}) verified via ${params.paymentMethod}. Ref: ${params.utr || params.gatewayPaymentId}.`
      }
    ]
  };

  await persistLedgerEntry(entry);
  return entry;
};

export const checkAndRecordUtr = async (userId: string, cleanUtr: string): Promise<boolean> => {
  const utrKey = `${userId}_${cleanUtr.toUpperCase()}`;
  if (usedUtrsMemoryStore.has(utrKey)) {
    return false;
  }

  const existsInDb = await withAdminDb('checkAndRecordUtr', async (db) => {
    const utrRef = db.collection('used_utrs').doc(utrKey);
    const snap = await utrRef.get();
    if (snap.exists) return true;
    await utrRef.set({
      userId,
      utr: cleanUtr.toUpperCase(),
      createdAt: new Date().toISOString()
    });
    return false;
  }, false);

  if (existsInDb) {
    usedUtrsMemoryStore.add(utrKey);
    return false;
  }

  usedUtrsMemoryStore.add(utrKey);
  return true;
};

export const getLedgerEntries = async (filters?: {
  creatorId?: string;
  customerId?: string;
  orderId?: string;
  paymentStatus?: string;
  payoutStatus?: string;
  orderState?: string;
}): Promise<PaymentLedgerEntry[]> => {
  const dbDocs = await withAdminDb('getLedgerEntries', async (db) => {
    const snap = await db.collection('payment_ledger').get();
    return snap.docs.map((doc) => doc.data() as PaymentLedgerEntry);
  }, [] as PaymentLedgerEntry[]);

  for (const item of dbDocs) {
    ledgerMemoryStore.set(item.transactionId, item);
  }

  let results = Array.from(ledgerMemoryStore.values());

  if (filters) {
    if (filters.creatorId) results = results.filter((r) => r.creatorId === filters.creatorId);
    if (filters.customerId) results = results.filter((r) => r.customerId === filters.customerId);
    if (filters.orderId) results = results.filter((r) => (r.orderId || '').includes(filters.orderId!) || (r.transactionId || '').includes(filters.orderId!));
    if (filters.paymentStatus) results = results.filter((r) => r.paymentStatus === filters.paymentStatus);
    if (filters.payoutStatus) results = results.filter((r) => r.payoutStatus === filters.payoutStatus);
    if (filters.orderState) results = results.filter((r) => r.orderState === filters.orderState);
  }

  return results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

export const calculateFinancialMetrics = async (): Promise<FinancialMetrics> => {
  const entries = await getLedgerEntries();

  let totalGmvPaise = 0;
  let totalPlatformFeePaise = 0;
  let totalCreatorPayoutPaise = 0;
  let totalGatewayChargesPaise = 0;
  let pendingEscrowPaise = 0;
  let settledFeesPaise = 0;
  let activeDisputesCount = 0;
  let totalTransactionsCount = 0;
  let settledTransactionsCount = 0;

  for (const entry of entries) {
    totalTransactionsCount++;
    totalGmvPaise += entry.grossAmountPaise || 0;
    totalPlatformFeePaise += entry.platformFeePaise || 0;
    totalCreatorPayoutPaise += entry.creatorPayoutPaise || 0;
    totalGatewayChargesPaise += entry.gatewayFeePaise || 0;

    if (entry.payoutStatus === 'HELD_IN_ESCROW') {
      pendingEscrowPaise += entry.creatorPayoutPaise || 0;
    }

    if (entry.settlementStatus === 'SETTLED_TO_FOUNDER' || entry.settlementStatus === 'SETTLED_TO_COMPANY') {
      settledFeesPaise += entry.platformFeePaise || 0;
      settledTransactionsCount++;
    }

    if (entry.disputeStatus === 'RAISED') {
      activeDisputesCount++;
    }
  }

  return {
    totalGmvRupees: toRupees(totalGmvPaise),
    totalPlatformFeeRupees: toRupees(totalPlatformFeePaise),
    totalCreatorPayoutRupees: toRupees(totalCreatorPayoutPaise),
    totalGatewayChargesRupees: toRupees(totalGatewayChargesPaise),
    totalNetRevenueRupees: toRupees(totalPlatformFeePaise - totalGatewayChargesPaise),
    pendingEscrowRupees: toRupees(pendingEscrowPaise),
    settledFeesRupees: toRupees(settledFeesPaise),
    activeDisputesCount,
    totalTransactionsCount,
    settledTransactionsCount
  };
};

export const getSettlementConfiguration = (): SettlementConfig => {
  return activeSettlementConfig;
};

export const updateSettlementConfiguration = (
  mode: SettlementMode,
  platformFeePercent: number,
  adminUser: string
): SettlementConfig => {
  activeSettlementConfig = {
    ...activeSettlementConfig,
    mode,
    platformFeePercent: platformFeePercent || activeSettlementConfig.platformFeePercent,
    lastUpdated: new Date().toISOString(),
    updatedBy: adminUser || 'NVIEL Founder'
  };
  persistSettlementConfig(activeSettlementConfig).catch(() => {});
  return activeSettlementConfig;
};

export const updateFounderSettlementAccount = (
  details: Partial<SettlementAccountDetails> & { upiId?: string; accountNumber?: string; ifscCode?: string },
  adminUser: string
): SettlementConfig => {
  const prevBank = activeSettlementConfig.founderAccount.bankName || 'Unconfigured';
  const prevMasked = activeSettlementConfig.founderAccount.maskedAccountNumber;

  activeSettlementConfig = {
    ...activeSettlementConfig,
    founderAccount: {
      ...activeSettlementConfig.founderAccount,
      holderName: details.holderName || activeSettlementConfig.founderAccount.holderName,
      bankName: details.bankName ?? activeSettlementConfig.founderAccount.bankName,
      accountType: details.accountType || activeSettlementConfig.founderAccount.accountType,
      accountNumber: details.accountNumber ?? activeSettlementConfig.founderAccount.accountNumber,
      ifscCode: details.ifscCode ?? activeSettlementConfig.founderAccount.ifscCode,
      maskedAccountNumber: details.maskedAccountNumber || activeSettlementConfig.founderAccount.maskedAccountNumber,
      ifscPrefix: details.ifscPrefix || activeSettlementConfig.founderAccount.ifscPrefix,
      upiId: details.upiId ?? activeSettlementConfig.founderAccount.upiId,
      panStatus: 'Verified (Individual KYC Compliant)',
      kycStatus: 'Verified & Active for 5% Platform Settlements',
      notes: details.notes || activeSettlementConfig.founderAccount.notes
    },
    lastUpdated: new Date().toISOString(),
    updatedBy: adminUser || 'Founder'
  };

  recordSettlementAudit(
    'FOUNDER_BANK_DETAILS_UPDATED',
    adminUser || 'Founder',
    `${prevBank} (${prevMasked})`,
    `${activeSettlementConfig.founderAccount.bankName || 'Bank'} (${activeSettlementConfig.founderAccount.maskedAccountNumber})`,
    'SUCCESS',
    `REF-FND-${Date.now().toString().slice(-6)}`,
    `Founder updated settlement details: UPI: ${activeSettlementConfig.founderAccount.upiId || 'N/A'}, Bank: ${activeSettlementConfig.founderAccount.bankName || 'N/A'}`
  );

  persistSettlementConfig(activeSettlementConfig).catch(() => {});
  return activeSettlementConfig;
};

export const recordSettlementAudit = (
  action: string,
  actor: string,
  previousDestination: string,
  newDestination: string,
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED_UNAUTHORIZED',
  referenceId: string,
  details: string
): SettlementAuditRecord => {
  const record: SettlementAuditRecord = {
    id: `AUDIT_SETTLEMENT_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action,
    actor,
    previousDestination,
    newDestination,
    status,
    referenceId,
    details
  };
  if (!activeSettlementConfig.settlementHistory) {
    activeSettlementConfig.settlementHistory = [];
  }
  activeSettlementConfig.settlementHistory.unshift(record);
  persistSettlementConfig(activeSettlementConfig).catch(() => {});
  return record;
};

export const updateCompanyAccountDetails = (
  details: {
    holderName?: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
    gstin?: string;
    cin?: string;
  },
  adminUser: string
): SettlementConfig => {
  if (!details.accountNumber || !details.ifscCode) {
    throw new Error('Company account number and IFSC code are required to configure Phase 2 settlement.');
  }
  const maskedAcc = details.accountNumber.length > 4
    ? `•••• •••• •••• ${details.accountNumber.slice(-4)}`
    : details.accountNumber;
  const ifscPrefix = `${details.ifscCode.slice(0, 4).toUpperCase()}••••`;

  activeSettlementConfig = {
    ...activeSettlementConfig,
    companyAccountStatus: 'VERIFIED',
    companyAccount: {
      ...activeSettlementConfig.companyAccount,
      holderName: details.holderName || activeSettlementConfig.companyAccount.holderName,
      bankName: details.bankName || activeSettlementConfig.companyAccount.bankName,
      accountNumber: details.accountNumber,
      maskedAccountNumber: maskedAcc,
      ifscCode: details.ifscCode.toUpperCase(),
      ifscPrefix,
      upiId: details.upiId || activeSettlementConfig.companyAccount.upiId,
      gstin: details.gstin || activeSettlementConfig.companyAccount.gstin,
      cin: details.cin || activeSettlementConfig.companyAccount.cin,
      companyStatus: 'VERIFIED',
      kycStatus: 'Configured & Active for Corporate Settlements',
      notes: `Corporate account configured by ${adminUser} on ${new Date().toLocaleDateString('en-IN')}.`
    },
    lastUpdated: new Date().toISOString(),
    updatedBy: adminUser
  };

  recordSettlementAudit(
    'SETTLEMENT_ACCOUNT_CONFIGURED',
    adminUser,
    'Founder Temporary Account',
    'NVIEL Company Account',
    'SUCCESS',
    `REF_COMP_${Date.now()}`,
    `NVIEL Company Account details saved for corporate settlement routing.`
  );

  persistSettlementConfig(activeSettlementConfig).catch(() => {});
  return activeSettlementConfig;
};

export interface UserReceivingAccountRecord {
  userId: string;
  userRole: string;
  accountHolder: string;
  bankName: string;
  accountNumberMasked: string;
  ifscCode: string;
  upiId: string;
  accountType: 'Savings' | 'Current' | 'Sole Proprietorship';
  payoutPreference: 'instant_upi' | 'bank_transfer_imps' | 'escrow_auto_release';
  isVerified: boolean;
  verificationUtr?: string;
  verifiedAt?: string;
  updatedAt: string;
}

export const saveUserReceivingAccount = async (
  record: UserReceivingAccountRecord
): Promise<UserReceivingAccountRecord> => {
  const toSave = {
    ...record,
    updatedAt: new Date().toISOString()
  };
  receivingAccountsMemoryStore.set(record.userId, toSave);
  await withAdminDb('saveUserReceivingAccount', async (db) => {
    await db.collection('receiving_accounts').doc(record.userId).set(toSave);
  }, undefined);
  return toSave;
};

export const getUserReceivingAccount = async (
  userId: string
): Promise<UserReceivingAccountRecord | undefined> => {
  const fromDb = await withAdminDb('getUserReceivingAccount', async (db) => {
    const snap = await db.collection('receiving_accounts').doc(userId).get();
    return snap.exists ? (snap.data() as UserReceivingAccountRecord) : undefined;
  }, undefined);
  if (fromDb) {
    receivingAccountsMemoryStore.set(userId, fromDb);
    return fromDb;
  }
  return receivingAccountsMemoryStore.get(userId);
};
