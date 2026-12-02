import { AuthContext, hasPermission } from './adminAuthService';
import { listRuntimeUsers } from '../db/firestoreService';
import {
  getLedgerEntries,
  calculateFinancialMetrics,
  getSettlementConfiguration,
  PaymentLedgerEntry
} from '../payments/ledgerService';

export function maskPhoneNumber(phone?: string): string {
  if (!phone) return '•••• ••••';
  const clean = phone.replace(/\D/g, '');
  if (clean.length < 4) return '••••';
  return `••••••${clean.slice(-4)}`;
}

export function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '••••@••••';
  const parts = email.split('@');
  const user = parts[0];
  const domain = parts[1];
  const maskedUser = user.length > 2 ? `${user.slice(0, 2)}••••` : '••';
  return `${maskedUser}@${domain}`;
}

export interface AdminUserRecordDTO {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'creator';
  creatorType?: 'individual_artist' | 'small_business';
  city: string;
  state: string;
  businessName?: string;
  ordersCount: number;
  requestsCount: number;
  totalSpendRupees?: number;
  totalEarningsRupees?: number;
  status: 'active' | 'new' | 'inactive';
  isVerified: boolean;
  joinedAt: string;
  lastActiveAt: string;
}

export interface AdminRequestDTO {
  id: string;
  title: string;
  category: string;
  subCategory: string;
  customerId: string;
  customerName: string;
  customerCity: string;
  customerPhone?: string;
  customerEmail?: string;
  status: 'new' | 'active' | 'completed' | 'expired' | 'cancelled' | 'unmatched';
  bidsCount: number;
  suggestedBudgetRupees?: number;
  timeToFirstResponseMinutes?: number;
  assignedCreatorName?: string;
  assignedCreatorType?: 'individual_artist' | 'small_business';
  requiresSupportIntervention: boolean;
  supportReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderDTO {
  id: string;
  orderId: string;
  transactionId: string;
  orderTitle: string;
  category: string;
  customerId: string;
  customerName: string;
  customerCity: string;
  creatorId: string;
  creatorName: string;
  creatorType: 'individual_artist' | 'small_business';
  creatorCity: string;
  orderStatus: 'IN_PRODUCTION' | 'READY_FOR_DISPATCH' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
  productionDays: number;
  isDelayed: boolean;
  requiresIntervention: boolean;
  deliveryStatus: string;
  deliveryPartner?: string;
  trackingNumber?: string;
  pickupStatus?: string;
  disputeReason?: string;
  createdAt: string;
  updatedAt: string;
  grossAmountRupees?: number;
  platformFeeRupees?: number;
  creatorPayoutRupees?: number;
  settlementStatus?: string;
  paymentGatewayTxnId?: string;
}

export interface AdminCreatorDTO {
  id: string;
  name: string;
  email: string;
  phone?: string;
  creatorType: 'individual_artist' | 'small_business';
  businessName: string;
  city: string;
  state: string;
  categories: string[];
  isVerified: boolean;
  rating: number;
  reviewsCount: number;
  responseRatePercent: number;
  avgResponseTimeHours: number;
  requestsReceived: number;
  requestsResponded: number;
  ordersCompleted: number;
  completionRatePercent: number;
  cancellationRatePercent: number;
  status: 'active' | 'new' | 'busy' | 'inactive';
  joinedAt: string;
  totalGrossEarningsRupees?: number;
  payoutPendingRupees?: number;
  bankAccountMasked?: string;
  upiId?: string;
}

export interface SupportTicketDTO {
  id: string;
  ticketNumber: string;
  orderId?: string;
  requestId?: string;
  userId: string;
  userName: string;
  userRole: 'customer' | 'creator';
  subject: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_on_user' | 'resolved';
  category: 'delivery_delay' | 'quality_dispute' | 'payment_inquiry' | 'kyc_verification' | 'other';
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
  notes: string;
  replies?: {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: 'customer' | 'creator' | 'support';
    text: string;
    message?: string;
    createdAt: string;
  }[];
}

// ==========================================
// LIVE RUNTIME MARKETPLACE STORES (ZERO MOCK DATA)
// ==========================================

let syncedCreatorsStore: any[] = [];
let syncedRequestsStore: any[] = [];
const supportTicketsStore: SupportTicketDTO[] = [];

export function syncMarketplaceAnalyticsState(creators?: any[], requests?: any[]): void {
  if (Array.isArray(creators)) {
    syncedCreatorsStore = creators;
  }
  if (Array.isArray(requests)) {
    syncedRequestsStore = requests;
  }
}

export function addSupportTicketRecord(ticket: Omit<SupportTicketDTO, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt'>): SupportTicketDTO {
  const now = new Date().toISOString();
  const created: SupportTicketDTO = {
    ...ticket,
    id: `tkt_${Date.now()}`,
    ticketNumber: `TKT-${1000 + supportTicketsStore.length + 1}`,
    createdAt: now,
    updatedAt: now,
    replies: []
  };
  supportTicketsStore.unshift(created);
  return created;
}

export function updateSupportTicketStatusRecord(
  ticketId: string,
  status: SupportTicketDTO['status'],
  assignedTo?: string
): SupportTicketDTO | null {
  const target = supportTicketsStore.find((t) => t.id === ticketId || t.ticketNumber === ticketId);
  if (!target) return null;
  target.status = status;
  if (assignedTo !== undefined) {
    target.assignedTo = assignedTo;
  }
  target.updatedAt = new Date().toISOString();
  return target;
}

export function addSupportTicketReplyRecord(
  ticketId: string,
  reply: { senderId: string; senderName: string; senderRole: 'customer' | 'creator' | 'support'; text: string }
): SupportTicketDTO | null {
  const target = supportTicketsStore.find((t) => t.id === ticketId || t.ticketNumber === ticketId);
  if (!target) return null;
  const now = new Date().toISOString();
  if (!target.replies) target.replies = [];
  target.replies.push({
    id: `reply_${Date.now()}`,
    ...reply,
    message: reply.text,
    createdAt: now
  });
  target.updatedAt = now;
  if (reply.senderRole === 'customer') {
    target.status = 'in_progress';
  } else if (reply.senderRole === 'support' && target.status === 'open') {
    target.status = 'in_progress';
  }
  return target;
}

export function getSyncedRequests(): any[] {
  return syncedRequestsStore;
}

export function getSyncedCreators(): any[] {
  return syncedCreatorsStore;
}

function mapLedgerStateToAdminOrderStatus(entry: PaymentLedgerEntry): AdminOrderDTO['orderStatus'] {
  if (entry.disputeStatus === 'RAISED' || entry.orderState === 'DISPUTE') return 'DISPUTED';
  if (entry.orderState === 'CANCELLED' || entry.orderState === 'REFUNDED') return 'CANCELLED';
  if (entry.orderState === 'COMPLETED' || entry.orderState === 'PAYOUT_PROCESSED') return 'COMPLETED';
  if (entry.orderState === 'DELIVERED' || entry.orderState === 'CUSTOMER_CONFIRMATION') return 'DELIVERED';
  if (entry.orderState === 'SHIPPED') return 'SHIPPED';
  if (entry.orderState === 'READY_FOR_DISPATCH') return 'READY_FOR_DISPATCH';
  return 'IN_PRODUCTION';
}

function buildLiveUsersList(ledgerEntries: PaymentLedgerEntry[]): AdminUserRecordDTO[] {
  const map = new Map<string, AdminUserRecordDTO>();

  for (const u of listRuntimeUsers()) {
    if (u.role === 'FOUNDER' || u.role === 'EMPLOYEE') continue;
    const isCreator = u.role === 'INDIVIDUAL_CREATOR' || u.role === 'SMALL_BUSINESS';
    map.set(u.id, {
      id: u.id,
      name: u.name || 'NVIEL Member',
      email: u.email || '',
      phone: u.phone,
      role: isCreator ? 'creator' : 'customer',
      creatorType: isCreator ? (u.creatorType || (u.role === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist')) : undefined,
      city: u.city || 'Not specified',
      state: u.state || 'India',
      businessName: u.businessName,
      ordersCount: 0,
      requestsCount: 0,
      totalSpendRupees: 0,
      totalEarningsRupees: 0,
      status: u.status === 'active' ? 'active' : 'new',
      isVerified: Boolean(u.email_verified || u.phone_verified),
      joinedAt: u.created_at || new Date().toISOString(),
      lastActiveAt: u.last_login_at || u.updated_at || new Date().toISOString()
    });
  }

  for (const c of syncedCreatorsStore) {
    const existing = map.get(c.id);
    if (!existing) {
      map.set(c.id, {
        id: c.id,
        name: c.name || 'Creator',
        email: c.email || '',
        phone: c.phone,
        role: 'creator',
        creatorType: c.creatorType || 'individual_artist',
        city: c.city || 'Not specified',
        state: c.state || 'India',
        businessName: c.businessName || c.name,
        ordersCount: Number(c.completedOrders || 0),
        requestsCount: 0,
        totalEarningsRupees: 0,
        status: 'active',
        isVerified: Boolean(c.verified),
        joinedAt: c.createdAt || new Date().toISOString(),
        lastActiveAt: c.updatedAt || new Date().toISOString()
      });
    }
  }

  for (const r of syncedRequestsStore) {
    if (r.customerId) {
      const cust = map.get(r.customerId);
      if (cust) {
        cust.requestsCount += 1;
        if (['completed', 'delivered'].includes(r.status)) {
          cust.ordersCount += 1;
        }
      } else {
        map.set(r.customerId, {
          id: r.customerId,
          name: r.customerName || 'Customer',
          email: r.customerEmail || '',
          phone: r.customerPhone,
          role: 'customer',
          city: r.customerCity || 'Not specified',
          state: r.customerState || 'India',
          ordersCount: ['completed', 'delivered'].includes(r.status) ? 1 : 0,
          requestsCount: 1,
          totalSpendRupees: Number(r.paidAmount || 0),
          status: 'active',
          isVerified: true,
          joinedAt: r.createdAt || new Date().toISOString(),
          lastActiveAt: r.updatedAt || r.createdAt || new Date().toISOString()
        });
      }
    }
  }

  for (const entry of ledgerEntries) {
    const cust = map.get(entry.customerId);
    if (cust) {
      cust.ordersCount += 1;
      cust.totalSpendRupees = (cust.totalSpendRupees || 0) + (entry.grossAmountRupees || 0);
    }
    const creator = map.get(entry.creatorId);
    if (creator) {
      creator.totalEarningsRupees = (creator.totalEarningsRupees || 0) + (entry.creatorPayoutRupees || 0);
    }
  }

  return Array.from(map.values());
}

function buildLiveRequestsList(): AdminRequestDTO[] {
  return syncedRequestsStore.map((r: any) => {
    const selectedBid = Array.isArray(r.bids)
      ? r.bids.find((b: any) => b.id === r.selectedBidId)
      : undefined;
    const statusMap: Record<string, AdminRequestDTO['status']> = {
      open: 'active',
      accepted: 'active',
      in_production: 'active',
      shipped: 'active',
      delivered: 'completed',
      completed: 'completed',
      cancelled: 'cancelled',
      expired: 'expired'
    };

    return {
      id: r.id,
      title: r.title || 'Custom Request',
      category: r.category || 'Other',
      subCategory: r.subCategory || 'Custom Creation',
      customerId: r.customerId || '',
      customerName: r.customerName || 'Customer',
      customerCity: r.customerCity || 'Not specified',
      customerPhone: r.customerPhone,
      customerEmail: r.customerEmail,
      status: statusMap[r.status] || 'active',
      bidsCount: Array.isArray(r.bids) ? r.bids.length : 0,
      suggestedBudgetRupees: Number(r.budgetMax || 0),
      assignedCreatorName: selectedBid?.creatorName,
      assignedCreatorType: selectedBid?.creatorType,
      requiresSupportIntervention: r.status === 'dispute',
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.updatedAt || r.createdAt || new Date().toISOString()
    };
  });
}

function buildLiveOrdersList(ledgerEntries: PaymentLedgerEntry[]): AdminOrderDTO[] {
  const byId = new Map<string, AdminOrderDTO>();

  for (const entry of ledgerEntries) {
    const matchedReq = syncedRequestsStore.find((r) => r.id === entry.orderId);
    const liveLog = matchedReq?.deliveryLogistics;
    byId.set(entry.orderId, {
      id: entry.transactionId,
      orderId: entry.orderId,
      transactionId: entry.transactionId,
      orderTitle: entry.orderTitle,
      category: matchedReq?.category || 'Custom Order',
      customerId: entry.customerId,
      customerName: entry.customerName,
      customerCity: matchedReq?.customerCity || 'India',
      creatorId: entry.creatorId,
      creatorName: entry.creatorName,
      creatorType: entry.creatorType,
      creatorCity: matchedReq?.bids?.find((b: any) => b.id === matchedReq?.selectedBidId)?.creatorCity || 'India',
      orderStatus: matchedReq?.status === 'completed'
        ? 'COMPLETED'
        : liveLog?.currentStatus === 'delivered'
        ? 'DELIVERED'
        : matchedReq?.status === 'shipped' || Boolean(liveLog)
        ? 'SHIPPED'
        : mapLedgerStateToAdminOrderStatus(entry),
      productionDays: 5,
      isDelayed: false,
      requiresIntervention: entry.disputeStatus === 'RAISED',
      deliveryStatus: (liveLog?.currentStatus || entry.orderState).replace(/_/g, ' '),
      deliveryPartner: liveLog?.partner ? `${liveLog.partner}${liveLog.riderName ? ` · ${liveLog.riderName}` : ''}` : undefined,
      trackingNumber: liveLog?.trackingNumber,
      pickupStatus: liveLog?.pickupVerified ? 'Picked Up Verified' : liveLog?.currentStatus === 'en_route_pickup' ? 'Partner En Route to Studio' : liveLog ? 'Pickup Assigned' : 'Pending Studio Booking',
      disputeReason: entry.disputeReason,
      createdAt: entry.createdAt,
      updatedAt: matchedReq?.updatedAt || entry.updatedAt,
      grossAmountRupees: entry.grossAmountRupees,
      platformFeeRupees: entry.platformFeeRupees,
      creatorPayoutRupees: entry.creatorPayoutRupees,
      settlementStatus: entry.settlementStatus,
      paymentGatewayTxnId: entry.paymentGatewayTxnId
    });
  }

  for (const r of syncedRequestsStore) {
    if (['accepted', 'bid_accepted', 'payment_held', 'in_production', 'shipped', 'delivered', 'completed'].includes(r.status) && !byId.has(r.id)) {
      const selectedBid = Array.isArray(r.bids) ? r.bids.find((b: any) => b.id === r.selectedBidId) : undefined;
      const gross = Number(r.paidAmount || selectedBid?.priceQuote || r.budgetMax || 0);
      const fee = Math.round(gross * 0.05);
      const payout = gross - fee;
      const liveLog = r.deliveryLogistics;
      const statusMap: Record<string, AdminOrderDTO['orderStatus']> = {
        accepted: 'IN_PRODUCTION',
        bid_accepted: 'IN_PRODUCTION',
        payment_held: 'IN_PRODUCTION',
        in_production: 'IN_PRODUCTION',
        shipped: liveLog?.currentStatus === 'delivered' ? 'DELIVERED' : 'SHIPPED',
        delivered: 'DELIVERED',
        completed: 'COMPLETED'
      };
      byId.set(r.id, {
        id: r.id,
        orderId: r.id,
        transactionId: r.razorpayPaymentId || r.id,
        orderTitle: r.title || 'Custom Order',
        category: r.category || 'Other',
        customerId: r.customerId || '',
        customerName: r.customerName || 'Customer',
        customerCity: r.customerCity || 'India',
        creatorId: selectedBid?.creatorId || '',
        creatorName: selectedBid?.creatorName || 'Assigned Creator',
        creatorType: selectedBid?.creatorType || 'individual_artist',
        creatorCity: selectedBid?.creatorCity || 'India',
        orderStatus: statusMap[r.status] || 'IN_PRODUCTION',
        productionDays: selectedBid?.completionDays || r.deadlineDays || 5,
        isDelayed: false,
        requiresIntervention: false,
        deliveryStatus: (liveLog?.currentStatus || r.status || 'in_production').replace(/_/g, ' '),
        deliveryPartner: liveLog?.partner ? `${liveLog.partner}${liveLog.riderName ? ` · ${liveLog.riderName}` : ''}` : undefined,
        trackingNumber: liveLog?.trackingNumber,
        pickupStatus: liveLog?.pickupVerified ? 'Picked Up Verified' : liveLog?.currentStatus === 'en_route_pickup' ? 'Partner En Route to Studio' : liveLog ? 'Pickup Assigned' : 'Pending Studio Booking',
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || r.createdAt || new Date().toISOString(),
        grossAmountRupees: gross,
        platformFeeRupees: fee,
        creatorPayoutRupees: payout,
        settlementStatus: r.escrowStatus === 'released' || r.escrowStatus === 'payout_processed' ? 'SETTLED_TO_FOUNDER' : 'HELD_IN_ESCROW'
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function buildLiveCreatorsList(ledgerEntries: PaymentLedgerEntry[]): AdminCreatorDTO[] {
  return syncedCreatorsStore.map((c: any) => {
    const creatorEntries = ledgerEntries.filter((e) => e.creatorId === c.id);
    const grossEarnings = creatorEntries.reduce((acc, e) => acc + (e.creatorPayoutRupees || 0), 0);
    const pendingPayout = creatorEntries
      .filter((e) => e.payoutStatus === 'HELD_IN_ESCROW')
      .reduce((acc, e) => acc + (e.creatorPayoutRupees || 0), 0);

    return {
      id: c.id,
      name: c.name || 'Creator',
      email: c.email || '',
      phone: c.phone,
      creatorType: c.creatorType || 'individual_artist',
      businessName: c.businessName || c.name || 'Artisan Studio',
      city: c.city || 'Not specified',
      state: c.state || 'India',
      categories: Array.isArray(c.categories) ? c.categories : [],
      isVerified: Boolean(c.verified),
      rating: Number(c.rating || 0),
      reviewsCount: Number(c.reviewsCount || 0),
      responseRatePercent: 100,
      avgResponseTimeHours: 0,
      requestsReceived: syncedRequestsStore.length,
      requestsResponded: 0,
      ordersCompleted: Number(c.completedOrders || 0),
      completionRatePercent: 100,
      cancellationRatePercent: 0,
      status: 'active',
      joinedAt: c.createdAt || new Date().toISOString(),
      totalGrossEarningsRupees: grossEarnings,
      payoutPendingRupees: pendingPayout
    };
  });
}

// ==========================================
// CORE ANALYTICS ENGINE WITH STRICT LIVE METRICS & ABAC FILTERING
// ==========================================

export async function getAdminOverview(context: AuthContext, dateRange: string = '30d') {
  const isFounder = context.role === 'FOUNDER';
  const ledgerEntries = await getLedgerEntries();

  const users = buildLiveUsersList(ledgerEntries);
  const requests = buildLiveRequestsList();
  const orders = buildLiveOrdersList(ledgerEntries);
  const creators = buildLiveCreatorsList(ledgerEntries);

  const totalUsers = users.length;
  const totalCustomers = users.filter((u) => u.role === 'customer').length;
  const totalCreators = users.filter((u) => u.role === 'creator' && u.creatorType !== 'small_business').length;
  const totalSmallBusinesses = users.filter((u) => u.role === 'creator' && u.creatorType === 'small_business').length;
  const activeUsers = users.filter((u) => u.status === 'active').length;

  const totalRequests = requests.length;
  const activeRequests = requests.filter((r) => r.status === 'active' || r.status === 'new').length;
  const completedRequests = requests.filter((r) => r.status === 'completed').length;
  const cancelledRequests = requests.filter((r) => r.status === 'cancelled').length;
  const unmatchedRequests = requests.filter((r) => r.bidsCount === 0 && r.status === 'active').length;

  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.orderStatus === 'COMPLETED' || o.orderStatus === 'DELIVERED').length;
  const inProductionOrders = orders.filter((o) => o.orderStatus === 'IN_PRODUCTION' || o.orderStatus === 'SHIPPED' || o.orderStatus === 'READY_FOR_DISPATCH').length;
  const disputedOrders = orders.filter((o) => o.orderStatus === 'DISPUTED').length;
  const cancelledOrders = orders.filter((o) => o.orderStatus === 'CANCELLED').length;

  const totalBids = requests.reduce((acc, r) => acc + r.bidsCount, 0);
  const avgBidsPerRequest = totalRequests > 0 ? Number((totalBids / totalRequests).toFixed(1)) : 0;
  const respondedRequests = requests.filter((r) => r.bidsCount > 0).length;
  const creatorResponseRate = totalRequests > 0 ? Number(((respondedRequests / totalRequests) * 100).toFixed(1)) : 0;
  const requestConversionRate = totalRequests > 0 ? Number(((completedOrders / totalRequests) * 100).toFixed(1)) : 0;
  const fulfillmentSuccessRate = totalOrders > 0 ? Number((((totalOrders - cancelledOrders - disputedOrders) / totalOrders) * 100).toFixed(1)) : 0;

  // Dynamic city aggregation
  const cityMap = new Map<string, { city: string; requests: number; orders: number; activeCreators: number }>();
  for (const r of requests) {
    const city = r.customerCity || 'Other';
    const cur = cityMap.get(city) || { city, requests: 0, orders: 0, activeCreators: 0 };
    cur.requests += 1;
    cityMap.set(city, cur);
  }
  for (const o of orders) {
    const city = o.customerCity || 'Other';
    const cur = cityMap.get(city) || { city, requests: 0, orders: 0, activeCreators: 0 };
    cur.orders += 1;
    cityMap.set(city, cur);
  }
  for (const c of creators) {
    const city = c.city || 'Other';
    const cur = cityMap.get(city) || { city, requests: 0, orders: 0, activeCreators: 0 };
    cur.activeCreators += 1;
    cityMap.set(city, cur);
  }
  const cityWiseActivity = Array.from(cityMap.values()).sort((a, b) => (b.requests + b.orders) - (a.requests + a.orders));

  // Dynamic category aggregation
  const catMap = new Map<string, { category: string; requests: number; orders: number; sharePercent: number }>();
  for (const r of requests) {
    const cat = r.category || 'Other';
    const cur = catMap.get(cat) || { category: cat, requests: 0, orders: 0, sharePercent: 0 };
    cur.requests += 1;
    catMap.set(cat, cur);
  }
  for (const o of orders) {
    const cat = o.category || 'Other';
    const cur = catMap.get(cat) || { category: cat, requests: 0, orders: 0, sharePercent: 0 };
    cur.orders += 1;
    catMap.set(cat, cur);
  }
  const totalCatItems = Array.from(catMap.values()).reduce((sum, item) => sum + item.requests + item.orders, 0);
  const categoryWiseActivity = Array.from(catMap.values())
    .map((item) => ({
      ...item,
      sharePercent: totalCatItems > 0 ? Math.round(((item.requests + item.orders) / totalCatItems) * 100) : 0
    }))
    .sort((a, b) => (b.requests + b.orders) - (a.requests + a.orders));

  const response: any = {
    role: context.role,
    userSpecialization: context.name,
    dateRange,
    timestamp: new Date().toISOString(),
    userMetrics: {
      totalUsers,
      totalCustomers,
      totalCreators,
      totalSmallBusinesses,
      activeUsers,
      newUsers: users.filter((u) => u.status === 'new').length,
      customerGrowthRatePercent: 0,
      creatorGrowthRatePercent: 0
    },
    requestMetrics: {
      totalRequests,
      activeRequests,
      completedRequests,
      cancelledRequests,
      unmatchedRequests,
      requestResponseRate: creatorResponseRate,
      avgResponseTimeMinutes: 0,
      avgBidsPerRequest
    },
    orderMetrics: {
      totalOrders,
      completedOrders,
      inProductionOrders,
      disputedOrders,
      cancelledOrders,
      fulfillmentSuccessRate,
      onTimeDeliveryRate: fulfillmentSuccessRate
    },
    marketplaceMetrics: {
      requestToOrderConversionRate: requestConversionRate,
      repeatCustomerRatePercent: 0,
      activeCreatorsCount: creators.length,
      verifiedCreatorsCount: creators.filter((c) => c.isVerified).length
    },
    cityWiseActivity,
    categoryWiseActivity
  };

  if (isFounder) {
    const financialSummary = await calculateFinancialMetrics();
    const settlementConfig = getSettlementConfiguration();
    const gmv = financialSummary.totalGmvRupees;
    const avgOrderVal = financialSummary.totalTransactionsCount > 0 ? Math.round(gmv / financialSummary.totalTransactionsCount) : 0;

    response.financialOverview = {
      gmvRupees: gmv,
      nvielPlatformFeeRupees: financialSummary.totalPlatformFeeRupees,
      creatorPayoutsRupees: financialSummary.totalCreatorPayoutRupees,
      pendingEscrowRupees: financialSummary.pendingEscrowRupees,
      settledRevenueRupees: financialSummary.settledFeesRupees,
      gatewayChargesRupees: financialSummary.totalGatewayChargesRupees,
      netPlatformProfitRupees: financialSummary.totalNetRevenueRupees,
      averageOrderValueRupees: avgOrderVal,
      activeDisputesCount: financialSummary.activeDisputesCount,
      settlementMode: settlementConfig.mode,
      designatedSettlementHolder: settlementConfig.founderAccount.holderName,
      settlementAccountMasked: settlementConfig.founderAccount.maskedAccountNumber
    };
  }

  return response;
}

export async function getAdminUsersList(context: AuthContext, query?: { search?: string; role?: string; city?: string }) {
  const isFounder = context.role === 'FOUNDER';
  const ledgerEntries = await getLedgerEntries();
  let filtered = buildLiveUsersList(ledgerEntries);

  if (query?.role && query.role !== 'all') {
    filtered = filtered.filter((u) => u.role === query.role);
  }
  if (query?.city && query.city !== 'all') {
    filtered = filtered.filter((u) => u.city.toLowerCase() === query.city!.toLowerCase());
  }
  if (query?.search) {
    const q = query.search.toLowerCase();
    filtered = filtered.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        (u.businessName && u.businessName.toLowerCase().includes(q))
    );
  }

  return filtered.map((user) => {
    if (isFounder) return user;
    const { totalSpendRupees: _s, totalEarningsRupees: _e, ...rest } = user;
    return {
      ...rest,
      phone: maskPhoneNumber(user.phone),
      email: maskEmail(user.email)
    };
  });
}

export function getAdminRequestsList(context: AuthContext, query?: { category?: string; status?: string; city?: string; search?: string }) {
  const isFounder = context.role === 'FOUNDER';
  let filtered = buildLiveRequestsList();

  if (query?.category && query.category !== 'all') {
    filtered = filtered.filter((r) => r.category === query.category);
  }
  if (query?.status && query.status !== 'all') {
    filtered = filtered.filter((r) => r.status === query.status);
  }
  if (query?.city && query.city !== 'all') {
    filtered = filtered.filter((r) => r.customerCity.toLowerCase() === query.city!.toLowerCase());
  }
  if (query?.search) {
    const q = query.search.toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.customerCity.toLowerCase().includes(q)
    );
  }

  return filtered.map((req) => {
    if (isFounder) return req;
    const { suggestedBudgetRupees: _b, ...rest } = req;
    return {
      ...rest,
      customerPhone: maskPhoneNumber(req.customerPhone),
      customerEmail: maskEmail(req.customerEmail)
    };
  });
}

export async function getAdminOrdersList(context: AuthContext, query?: { status?: string; category?: string; search?: string }) {
  const isFounder = context.role === 'FOUNDER';
  const ledgerEntries = await getLedgerEntries();
  let filtered = buildLiveOrdersList(ledgerEntries);

  if (query?.status && query.status !== 'all') {
    filtered = filtered.filter((o) => o.orderStatus === query.status);
  }
  if (query?.category && query.category !== 'all') {
    filtered = filtered.filter((o) => o.category === query.category);
  }
  if (query?.search) {
    const q = query.search.toLowerCase();
    filtered = filtered.filter(
      (o) =>
        o.orderId.toLowerCase().includes(q) ||
        o.orderTitle.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.creatorName.toLowerCase().includes(q)
    );
  }

  return filtered.map((order) => {
    if (isFounder) return order;
    const {
      grossAmountRupees: _g,
      platformFeeRupees: _p,
      creatorPayoutRupees: _c,
      settlementStatus: _ss,
      paymentGatewayTxnId: _pg,
      ...operationalOnly
    } = order;
    return operationalOnly;
  });
}

export async function getAdminCreatorsList(context: AuthContext, query?: { type?: string; city?: string; search?: string }) {
  const isFounder = context.role === 'FOUNDER';
  const ledgerEntries = await getLedgerEntries();
  let filtered = buildLiveCreatorsList(ledgerEntries);

  if (query?.type && query.type !== 'all') {
    filtered = filtered.filter((c) => c.creatorType === query.type);
  }
  if (query?.city && query.city !== 'all') {
    filtered = filtered.filter((c) => c.city.toLowerCase() === query.city!.toLowerCase());
  }
  if (query?.search) {
    const q = query.search.toLowerCase();
    filtered = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.businessName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.categories.some((cat) => cat.toLowerCase().includes(q))
    );
  }

  return filtered.map((creator) => {
    if (isFounder) return creator;
    const {
      totalGrossEarningsRupees: _t,
      payoutPendingRupees: _p,
      bankAccountMasked: _b,
      upiId: _u,
      ...operationalOnly
    } = creator;
    return {
      ...operationalOnly,
      phone: maskPhoneNumber(creator.phone),
      email: maskEmail(creator.email)
    };
  });
}

export async function getAdminBusinessesList(context: AuthContext, query?: { city?: string; search?: string }) {
  return await getAdminCreatorsList(context, { ...query, type: 'small_business' });
}

export function getAdminSupportTickets(_context: AuthContext, query?: { status?: string; priority?: string }) {
  let filtered = [...supportTicketsStore];

  if (query?.status && query.status !== 'all') {
    filtered = filtered.filter((t) => t.status === query.status);
  }
  if (query?.priority && query.priority !== 'all') {
    filtered = filtered.filter((t) => t.priority === query.priority);
  }

  return filtered;
}

/**
 * STRICT FOUNDER FINANCIAL SERVICE (Computes real historical buckets from actual ledger entries)
 */
export async function getFounderFinancialDashboard(context: AuthContext) {
  if (!hasPermission(context, 'VIEW_FINANCIAL_ANALYTICS')) {
    throw new Error('FORBIDDEN_FINANCIAL_ACCESS: Employee accounts are strictly restricted from financial visibility.');
  }

  const ledger = await getLedgerEntries();
  const metrics = await calculateFinancialMetrics();
  const settlementConfig = getSettlementConfiguration();

  // Compute monthly revenue buckets strictly from real ledger entries
  const monthBuckets = new Map<string, { month: string; gmvRupees: number; fee5PercentRupees: number; payoutsRupees: number; orders: number }>();
  for (const entry of ledger) {
    const d = new Date(entry.createdAt);
    const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
    const existing = monthBuckets.get(label) || {
      month: label,
      gmvRupees: 0,
      fee5PercentRupees: 0,
      payoutsRupees: 0,
      orders: 0
    };
    existing.gmvRupees += entry.grossAmountRupees || 0;
    existing.fee5PercentRupees += entry.platformFeeRupees || 0;
    existing.payoutsRupees += entry.creatorPayoutRupees || 0;
    existing.orders += 1;
    monthBuckets.set(label, existing);
  }

  const revenueHistory = Array.from(monthBuckets.values());

  // Compute real creator / small business onboarding fee stats from live runtime accounts
  const runtimeCreators = listRuntimeUsers().filter(
    (u) => u.role === 'INDIVIDUAL_CREATOR' || u.role === 'SMALL_BUSINESS'
  );
  const onboardingRecords: Array<{
    id: string;
    date: string;
    userName: string;
    creatorType: 'individual_artist' | 'small_business';
    totalFeeRupees: number;
    amountPaidRupees: number;
    remainingRupees: number;
    paymentPlan: 'PAY NOW' | 'EARN & PAY';
    status: 'FULLY PAID' | 'PARTIALLY PAID' | 'PENDING';
  }> = [];

  for (const u of runtimeCreators) {
    const feeInfo = (u as any).onboardingFee;
    const isSmallBiz = u.role === 'SMALL_BUSINESS' || u.creatorType === 'small_business';
    const totalFee = Number(feeInfo?.totalFee ?? (isSmallBiz ? 1500 : 1000));
    const paid = Number(feeInfo?.recoveredAmount ?? 0);
    if (paid > 0 || feeInfo) {
      const remaining = Math.max(0, totalFee - paid);
      onboardingRecords.push({
        id: u.id,
        date: feeInfo?.paymentDate || u.updated_at || u.created_at || new Date().toISOString(),
        userName: u.businessName || u.name || u.email || 'Creator',
        creatorType: isSmallBiz ? 'small_business' : 'individual_artist',
        totalFeeRupees: totalFee,
        amountPaidRupees: paid,
        remainingRupees: remaining,
        paymentPlan: feeInfo?.plan === 'earn_and_pay' ? 'EARN & PAY' : 'PAY NOW',
        status: remaining === 0 && paid > 0 ? 'FULLY PAID' : paid > 0 ? 'PARTIALLY PAID' : 'PENDING'
      });
    }
  }

  const totalOnboardingCollectedRupees = onboardingRecords.reduce((sum, r) => sum + r.amountPaidRupees, 0);
  const individualOnboardingCollectedRupees = onboardingRecords
    .filter((r) => r.creatorType !== 'small_business')
    .reduce((sum, r) => sum + r.amountPaidRupees, 0);
  const smallBusinessOnboardingCollectedRupees = onboardingRecords
    .filter((r) => r.creatorType === 'small_business')
    .reduce((sum, r) => sum + r.amountPaidRupees, 0);
  const earnAndPayOutstandingRupees = onboardingRecords
    .filter((r) => r.paymentPlan === 'EARN & PAY')
    .reduce((sum, r) => sum + r.remainingRupees, 0);

  return {
    success: true,
    metrics,
    settlementConfig,
    revenueHistory,
    ledgerEntries: ledger.slice(0, 50),
    onboardingStats: {
      totalCollectedRupees: totalOnboardingCollectedRupees,
      totalAccounts: onboardingRecords.length,
      individualCreatorsCount: onboardingRecords.filter((r) => r.creatorType !== 'small_business').length,
      individualCollectedRupees: individualOnboardingCollectedRupees,
      smallBusinessCount: onboardingRecords.filter((r) => r.creatorType === 'small_business').length,
      smallBusinessCollectedRupees: smallBusinessOnboardingCollectedRupees,
      earnAndPayOutstandingRupees,
      records: onboardingRecords
    }
  };
}

export async function generateExportData(context: AuthContext, datasetType: 'users' | 'requests' | 'orders' | 'creators' | 'financials') {
  if (datasetType === 'financials') {
    if (!hasPermission(context, 'EXPORT_FINANCIAL_DATA')) {
      throw new Error('FORBIDDEN_EXPORT: Employees are strictly forbidden from exporting financial ledgers.');
    }
    return {
      type: 'financials',
      data: await getFounderFinancialDashboard(context)
    };
  }

  if (datasetType === 'users') {
    return { type: 'users', data: await getAdminUsersList(context) };
  }
  if (datasetType === 'requests') {
    return { type: 'requests', data: getAdminRequestsList(context) };
  }
  if (datasetType === 'orders') {
    return { type: 'orders', data: await getAdminOrdersList(context) };
  }
  if (datasetType === 'creators') {
    return { type: 'creators', data: await getAdminCreatorsList(context) };
  }

  throw new Error('Invalid export dataset type.');
}
