export type CreatorType = 'individual_artist' | 'small_business';

export type UserRole = 'customer' | 'creator' | 'admin';

export type OnboardingFeeStatus = 'PENDING' | 'PAYMENT_PROCESSING' | 'PARTIALLY_PAID' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'PAID' | 'PAY_FROM_EARNINGS' | 'OVERDUE';

export interface OnboardingFeeRecovery {
  amount: number;
  dateTimestamp: number;
  orderId: string;
  utr?: string;
  payerUpiId?: string;
  receiptUrl?: string;
  method?: string;
  status?: string;
  notes?: string;
  timestamp?: string;
  creatorType?: CreatorType;
}

export interface OnboardingFeeDetails {
  status: OnboardingFeeStatus;
  amount: number; // usually 1000 for individual, 1500 for small_business
  recoveredAmount: number;
  remainingAmount: number;
  deadlineTimestamp?: number;
  paymentDateTimestamp?: number;
  transactionId?: string;
  utr?: string;
  payerUpiId?: string;
  receiptUrl?: string;
  recoveryHistory?: OnboardingFeeRecovery[];
  payoutDeductionAmount?: number;
  planStartDate?: number;
  planActivatedAt?: string;
  paymentPlan?: 'PAY_NOW' | 'EARN_AND_PAY';
  
  // Exact 6-month repayment tracking specifications requested by NVIEL
  onboardingFeeAmount?: number;
  onboardingPaymentMethod?: 'pay_now' | 'pay_from_earnings';
  onboardingFeeStatus?: 'pending' | 'paid' | 'repayment_active' | 'completed' | 'overdue';
  onboardingOriginalAmount?: number;
  onboardingPaidAmount?: number;
  onboardingRemainingAmount?: number;
  repaymentStartDate?: number;
  repaymentDeadline?: number;
  repaymentPlanStatus?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  repaymentMethod?: string;
  repaymentTermMonths?: number;
  repaymentMonths?: number;
  nextRepaymentAmount?: number;
  totalRepayments?: number;
  lastRepaymentDate?: number;
  paymentTransactionId?: string;
  hasCompletedFirstTimeOnboarding?: boolean;
  nextMonthlyMaintenanceDueDate?: string;
  monthlyMaintenanceStatus?: 'paid' | 'pending' | 'due' | 'grace_period';
}

export interface MonthlyMaintenanceDetails {
  status: 'PAID' | 'PENDING' | 'OVERDUE' | 'GRACE_PERIOD';
  amount: number; // ₹99 for individual_artist, ₹499 for small_business
  lastPaidDate?: string;
  nextDueDate: string; // ISO date string e.g. 2026-10-02T...
  billingCycleMonth: string; // e.g. "October 2026"
  transactionId?: string;
  utr?: string;
  paymentMethod?: string;
  autoDeductFromEarnings?: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  creatorType?: CreatorType;
  city: string;
  businessName?: string;
  phone?: string;
  state?: string;
  bio?: string;
  avatar?: string;
  coverImage?: string;
  recipientName?: string;
  deliveryPhone?: string;
  addressLine1?: string;
  addressLine2?: string;
  pincode?: string;
  landmark?: string;
  altPhone?: string;
  deliveryNotes?: string;
  whatsappAlerts?: boolean;
  bidAlerts?: boolean;
  aadhaarNumber?: string;
  aadhaarStatus?: 'not_submitted' | 'pending' | 'verified';
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  panNumber?: string;
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
    isVerified?: boolean;
  };
  onboardingFee?: OnboardingFeeDetails;
  hasCompletedFirstTimeOnboarding?: boolean;
  authProvider?: string;
  monthlyMaintenance?: MonthlyMaintenanceDetails;
  latitude?: number;
  longitude?: number;
  isLiveGpsVerified?: boolean;
  gpsAccuracy?: number;
  locationUpdatedAt?: number;
  gigs?: CreatorGig[];
  isAcceptingRequests?: boolean;
}

export type Version1Category =
  | 'Personalized Clothing'
  | 'Personalized Phone Cases'
  | 'Custom Phone Cases'
  | 'Leather Bags & Goods'
  | 'Leather Goods'
  | 'Crochet Items'
  | 'Woodcraft & Furniture'
  | 'Pottery & Ceramics'
  | 'Handcrafted Jewelry'
  | 'Paintings & Portraits'
  | 'Sketches & Resin Art'
  | 'Custom Gifting'
  | 'Woven & Handloomed Bags'
  | 'Wall Art'
  | 'Sketches'
  | 'Resin Art'
  | 'Handmade Crafts'
  | 'Other';

export interface ProductIdeaItem {
  id: string;
  productName: string;
  category: Version1Category;
  subCategory: string;
  description: string;
  imageUrl: string;
  suggestedBudget: number;
  estimatedDays: number;
  popularTags: string[];
  materialsSuggested: string;
}

export interface GalleryProduct {
  id: string;
  title: string;
  category: Version1Category | string;
  creatorId: string;
  creatorName: string;
  creatorCity: string;
  creatorState?: string;
  creatorAvatar?: string;
  creatorRating?: number;
  creatorReviewsCount?: number;
  customerStory?: string;
  description?: string;
  imageUrl: string;
  price: number;
  likes: number;
  tags?: string[];
  inStock?: boolean;
  completionDays?: number;
  materials?: string[];
  dimensions?: string;
  postedAt?: string;
  isCreatorOriginal?: boolean;
  creatorEmail?: string;
}

export type RadiusStage = 'same_city' | 'nearby_cities' | 'state' | 'all_india';

export type OrderStatus =
  | 'open'
  | 'bid_accepted'
  | 'payment_held'
  | 'in_production'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export type EscrowStatus =
  | 'unfunded'
  | 'paid_held_in_nviel'
  | 'payout_processed';

export interface CreatorBid {
  id: string;
  requestId: string;
  creatorId: string;
  creatorName: string;
  creatorEmail?: string;
  creatorType: CreatorType;
  businessName?: string;
  creatorCity: string;
  creatorState: string;
  creatorRating: number;
  creatorReviewsCount: number;
  creatorBadge: string;
  creatorAvatar: string;
  priceQuote: number;
  completionDays: number;
  proposalNote: string;
  sampleWorkImage?: string;
  createdAt: string;
  matchedRadius: RadiusStage;
  bookedHourSlotLabel?: string;
}

export interface AiExtractedSpecs {
  title: string;
  category: Version1Category;
  subCategory: string;
  keyDetails: string[];
  suggestedTags: string[];
  estimatedMinPrice: number;
  estimatedMaxPrice: number;
  aiAdviceNote: string;
  radiusPlan: {
    stage: RadiusStage;
    label: string;
    description: string;
  }[];
}

export type DeliveryPartnerName =
  | 'Porter'
  | 'Borzo'
  | 'Shadowfax'
  | 'Shiprocket'
  | 'Delhivery'
  | 'DTDC'
  | 'BlueDart'
  | 'DHL Express';

export type DeliveryLifecycleStatus =
  | 'pickup_scheduled'
  | 'partner_assigned'
  | 'en_route_pickup'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'delivery_attempted'
  | 'dispatched';

export interface DeliveryCheckpoint {
  id: string;
  status: DeliveryLifecycleStatus;
  title: string;
  description: string;
  location: string;
  timestamp: string;
  actorRole: 'creator' | 'partner' | 'hub' | 'customer' | 'admin' | 'system';
  actorName: string;
}

export interface DeliveryPartnerProfile {
  id: string;
  name: DeliveryPartnerName;
  displayName: string;
  mode: 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
  serviceLevel: string;
  vehicleType: '2_wheeler_bike' | '3_wheeler' | 'tata_ace_truck' | 'express_air' | 'surface' | 'international_air';
  etaLabel: string;
  baseCostRupees: number;
  maxWeightKg: number;
  rating: number;
  onTimePercent: number;
  insuredUpToRupees: number;
  coverageSummary: string;
  recommended?: boolean;
}

export interface CustomRequest {
  id: string;
  title: string;
  rawDescription: string;
  category: Version1Category;
  subCategory: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  customerId?: string;
  customerCity: string;
  customerState: string;
  budgetMax: number;
  deadlineDays: number;
  referenceImage?: string;
  status: OrderStatus;
  matchingRadiusStage: RadiusStage;
  createdAt: string;
  aiSpecs?: AiExtractedSpecs;
  bids: CreatorBid[];
  selectedBidId?: string;
  escrowStatus: EscrowStatus;
  paymentPlan?: 'full' | 'partial_50_50';
  depositAmount?: number;
  remainingAmount?: number;
  remainingPaid?: boolean;
  paidAmount?: number;
  paidAt?: string;
  payoutProcessedAt?: string;
  progressUpdates?: {
    date: string;
    note: string;
    photoUrl?: string;
  }[];
  dispute?: {
    reason: string;
    description: string;
    photoUrl?: string;
    filedAt: string;
    status: 'under_review' | 'resolved' | 'refunded';
    resolutionNote?: string;
  };
  targetHourSlot?: string;
  requestedSize?: string;
  requestedColor?: string;
  qualityTier?: 'Medium Quality' | 'Good Quality';
  customerPincode?: string;
  customerLatitude?: number;
  customerLongitude?: number;
  customerLocationAddress?: string;
  isLiveGpsVerified?: boolean;
  quantity?: number;
  referenceImages?: string[];
  deliveryLogistics?: {
    shipmentId?: string;
    mode: 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
    partner: 'Porter' | 'Borzo' | 'Shadowfax' | 'Shiprocket' | 'Delhivery' | 'DTDC' | 'BlueDart' | 'DHL Express';
    serviceLevel?: string;
    vehicleType?: '2_wheeler_bike' | '3_wheeler' | 'tata_ace_truck' | 'express_air' | 'surface' | 'international_air';
    vehicleNumber?: string;
    trackingNumber: string;
    dispatchedAt: string;
    pickupScheduledAt?: string;
    pickedUpAt?: string;
    deliveredAt?: string;
    estimatedDeliveryTime: string;
    estimatedCost?: number;
    isSameCity: boolean;
    senderCity: string;
    senderAddress?: string;
    recipientCity: string;
    recipientAddress?: string;
    packageWeightKg?: number;
    packageDimensions?: string;
    fragileHandling?: boolean;
    riderId?: string;
    riderName?: string;
    riderPhone?: string;
    riderRating?: number;
    hubName?: string;
    pickupOtp?: string;
    pickupVerified?: boolean;
    deliveryVerified?: boolean;
    podReceiverName?: string;
    proofOfDeliveryPhoto?: string;
    currentStatus: DeliveryLifecycleStatus;
    liveLocation?: {
      lat: number;
      lng: number;
      address: string;
      lastUpdated: string;
      progressPercent?: number;
    };
    otpForDelivery?: string;
    checkpoints?: DeliveryCheckpoint[];
  };
  roundRobinDispatchInfo?: {
    totalCityCreatorsMatched: number;
    city: string;
    state?: string;
    country?: string;
    category: Version1Category;
    currentStage?: RadiusStage;
    isInternationalOrder?: boolean;
    stageBreakdown?: {
      nearby: number;
      sameCity: number;
      nearbyCities: number;
      state: number;
      allIndia: number;
    };
    currentDispatchedIndex: number;
    dispatchedCreatorsList: {
      creatorId: string;
      creatorName: string;
      businessName?: string;
      creatorType: CreatorType;
      city?: string;
      state?: string;
      stage?: RadiusStage;
      distanceKm?: number | null;
      skillMatchScore?: number;
      matchedSkills?: string[];
      matchReason?: string;
      isLiveGpsVerified?: boolean;
      receivedAt: string;
      gigTitle?: string;
      bookedHourSlot?: string;
    }[];
  };
  // International & Skill-Aware Dispatch Metadata
  customerCountry?: string;
  isInternationalOrder?: boolean;
  preferredCreatorType?: CreatorType | 'any';
  dispatchScopeLabel?: string;
  // Direct Push & SMS Auto-Forwarding Fields
  currentAssignedCreatorId?: string;
  currentAssignedCreatorName?: string;
  currentAssignedCreatorType?: CreatorType;
  assignedAt?: string;
  assignmentExpiresAt?: string; // ISO date string or timestamp for auto-escalation
  declinedByCreatorIds?: string[];
  dispatchHistory?: {
    creatorId: string;
    creatorName: string;
    businessName?: string;
    creatorType: CreatorType;
    stage?: RadiusStage;
    status: 'pending' | 'accepted' | 'declined' | 'timed_out';
    timestamp: string;
    reason?: string;
  }[];
  smsAlertSent?: boolean;
  smsRecipientPhone?: string;
  pushAlertSent?: boolean;
  isDirectToCreator?: boolean;
  isEscrowPaid?: boolean;
  galleryProductId?: string;
  customerReview?: CustomerReviewSubmission;
  billingBreakdown?: {
    basePrice: number;
    customizationFee: number;
    gstAmount: number;
    deliveryFee: number;
    platformProtectionFee: number;
    totalAmount: number;
  };
}

export interface CustomerAddress {
  id: string;
  userId?: string;
  type: 'home' | 'work' | 'other';
  fullName: string;
  phone: string;
  alternatePhone?: string;
  streetAddress: string;
  localityLandmark: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  isDefault: boolean;
  latitude?: number;
  longitude?: number;
  isLiveGpsVerified?: boolean;
}

export interface CustomerReviewSubmission {
  id: string;
  requestId: string;
  creatorId: string;
  customerName: string;
  customerCity: string;
  rating: number; // 1 to 5
  craftsmanshipRating: number;
  communicationRating: number;
  deliverySpeedRating: number;
  comment: string;
  photoUrls?: string[];
  createdAt: string;
  verifiedPurchase: boolean;
}

export interface SavedDemandItem {
  id: string;
  title: string;
  category: Version1Category | string;
  subCategory?: string;
  description: string;
  estimatedPrice?: number;
  imageUrl?: string;
  savedAt: string;
  tags?: string[];
}

export interface SupportTicket {
  id: string;
  userId?: string;
  requestId?: string;
  orderTitle?: string;
  category: 'delivery_delay' | 'quality_craftsmanship' | 'escrow_payment' | 'creator_communication' | 'cancellation_refund' | 'general';
  subject: string;
  description: string;
  status: 'open' | 'investigating' | 'resolved';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt?: string;
  resolutionNote?: string;
  chatHistory?: {
    sender: 'customer' | 'support_agent' | 'system';
    text: string;
    timestamp: string;
  }[];
}

export interface CreatorReview {
  id: string;
  customerName: string;
  customerCity: string;
  rating: number;
  date: string;
  comment: string;
  productTitle?: string;
  productImage?: string;
  verifiedPurchase: boolean;
}

export interface PortfolioItem {
  id: string;
  title: string;
  imageUrl: string;
  category: Version1Category;
  price?: number;
  deliveredPrice?: number;
  completionDays?: number;
  completionTime?: string;
  clientName?: string;
  rating?: number;
  reviewText?: string;
  likes?: number;
  likesCount?: number;
}

export interface CreatorGig {
  id: string;
  creatorId: string;
  title: string;
  category: Version1Category;
  subCategory: string;
  estimatedDays: number;
  price: number;
  availableSlots: number;
  totalSlots: number;
  timeSlotBatchLabel: string;
  description: string;
  isRushOption?: boolean;
  active: boolean;
  startHour?: number; // 0 to 23
  endHour?: number; // 0 to 23
  hourSlotLabel?: string; // e.g., "1:00 AM - 2:00 AM", "2:00 PM - 3:00 PM"
  dayOfWeek?: string; // e.g., "Monday", "Tuesday"
}

export interface CreatorProfile {
  id: string;
  userId?: string;
  name: string;
  email?: string;
  skillCategory?: string;
  creatorType: CreatorType;
  businessName?: string;
  city: string;
  state: string;
  country?: string;
  internationalShipping?: boolean;
  skills: string[];
  categories: Version1Category[];
  rating: number;
  reviewsCount: number;
  completedOrders: number;
  avatar: string;
  bio: string;
  badge: string;
  portfolio: PortfolioItem[];
  reviews?: CreatorReview[];
  verified: boolean;
  isAcceptingRequests?: boolean;
  estMonthlyEarning: string;
  gigs?: CreatorGig[];
  dispatchQueueCount?: number;
  aadhaarNumber?: string;
  aadhaarStatus?: 'not_submitted' | 'pending' | 'verified';
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
    isVerified?: boolean;
  };
  bankAccount?: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
    isVerified?: boolean;
  };
  instagramHandle?: string;
  whatsappNumber?: string;
  websiteUrl?: string;
  gstinNumber?: string;
  coverImage?: string;
  specialties?: string[];
  startingPrice?: number;
  turnaroundDays?: string;
  shippingScope?: string;
  workshopAddress?: string;
  latitude?: number;
  longitude?: number;
  isLiveGpsVerified?: boolean;
  gpsAccuracy?: number;
  locationUpdatedAt?: number;
  pincode?: string;
}

export interface DirectMessage {
  id: string;
  requestId: string;
  bidId?: string;
  senderRole: UserRole;
  senderName: string;
  senderAvatar?: string;
  text: string;
  imageUrl?: string;
  timestamp: string;
  offerProposal?: {
    finalAmount: number;
    completionDays: number;
    notes?: string;
    accepted?: boolean;
    acceptedAt?: string;
  };
}

export type Language = 'en' | 'hi';

export type NotificationType =
  | 'new_automated_request'
  | 'incoming_direct_request'
  | 'request_declined_rerouted'
  | 'request_auto_forwarded'
  | 'sms_alert_dispatched'
  | 'push_alert_dispatched'
  | 'proposal_accepted'
  | 'bid_received'
  | 'order_status_update'
  | 'slot_booked'
  | 'payment_escrow_secured'
  | 'direct_message'
  | 'system'
  | 'bid'
  | 'order';

export interface AppNotification {
  id: string;
  recipientRole: UserRole | 'all';
  recipientId?: string; // specific creatorId or customerId
  recipientEmail?: string; // target user email
  recipientType?: CreatorType; // 'individual_artist' | 'small_business'
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  createdAt?: string;
  created_at?: string;
  read: boolean;
  requestId?: string;
  category?: Version1Category;
  bookedSlot?: string;
  smsPreview?: string;
  pushPreview?: string;
}

export interface SmsMessageLog {
  id: string;
  senderHeader: string; // e.g. "VD-NVIEL" or "AD-NVIEL"
  recipientPhone: string;
  recipientName: string;
  recipientRole: UserRole;
  text: string;
  timestamp: string;
  status: 'delivered' | 'sent' | 'failed';
  category: 'order_alert' | 'auto_forward' | 'escrow' | 'otp' | 'general';
  requestId?: string;
}

// ==========================================
// REAL PRODUCTION PAYMENT & LEDGER TYPES
// ==========================================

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
  upiId?: string;
  accountNumber?: string;
  ifscCode?: string;
}

export interface PaymentLedgerEntry {
  transactionId: string;
  orderId: string;
  requestId: string;
  bidId?: string;
  orderTitle: string;
  customerId: string;
  customerName: string;
  creatorId: string;
  creatorName: string;
  creatorType: CreatorType;
  grossAmountPaise: number;
  grossAmountRupees: number;
  platformFeePercent: number; // e.g. 5.0
  platformFeePaise: number; // 5% of gross
  platformFeeRupees: number;
  creatorPayoutPaise: number; // 95% of gross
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

export interface SettlementConfig {
  mode: SettlementMode;
  platformFeePercent: number;
  founderAccount: SettlementAccountDetails;
  companyAccount: SettlementAccountDetails;
  lastUpdated: string;
  updatedBy: string;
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

export type AdminRole = 'FOUNDER' | 'EMPLOYEE';

export type EmployeeSpecialization =
  | 'General Operations'
  | 'Customer Support'
  | 'Creator Success'
  | 'Growth & Marketing'
  | 'City Manager'
  | 'Business Development'
  | 'Logistics & Dispatch';

export type AdminPermission =
  // Operational Permissions
  | 'VIEW_USER_ANALYTICS'
  | 'VIEW_REQUEST_ANALYTICS'
  | 'VIEW_ORDER_ANALYTICS'
  | 'VIEW_CREATOR_ANALYTICS'
  | 'VIEW_BUSINESS_ANALYTICS'
  | 'VIEW_SUPPORT_DATA'
  | 'OPERATIONAL_EXPORTS'
  | 'MANAGE_SUPPORT_TICKETS'
  | 'ACCESS_AI_STUDIO'
  // Founder Only Permissions
  | 'FOUNDER_FULL_ACCESS'
  | 'VIEW_FINANCIAL_ANALYTICS'
  | 'VIEW_REVENUE'
  | 'VIEW_PAYMENTS'
  | 'VIEW_PAYOUTS'
  | 'VIEW_SETTLEMENTS'
  | 'VIEW_FINANCIAL_TRANSACTIONS'
  | 'EXPORT_FINANCIAL_DATA'
  | 'MANAGE_FINANCIAL_SETTINGS'
  | 'MANAGE_EMPLOYEES'
  | 'VIEW_AUDIT_LOGS';

export interface AdminAuthProfile {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  specialization?: EmployeeSpecialization;
  permissions: AdminPermission[];
  department?: string;
  isAuthenticated: boolean;
}

export interface AdminOverviewData {
  role: AdminRole;
  userSpecialization?: string;
  dateRange: string;
  timestamp: string;
  userMetrics: {
    totalUsers: number;
    totalCustomers: number;
    totalCreators: number;
    totalSmallBusinesses: number;
    activeUsers: number;
    newUsers: number;
    customerGrowthRatePercent: number;
    creatorGrowthRatePercent: number;
  };
  requestMetrics: {
    totalRequests: number;
    activeRequests: number;
    completedRequests: number;
    cancelledRequests: number;
    unmatchedRequests: number;
    requestResponseRate: number;
    avgResponseTimeMinutes: number;
    avgBidsPerRequest: number;
  };
  orderMetrics: {
    totalOrders: number;
    completedOrders: number;
    inProductionOrders: number;
    disputedOrders: number;
    cancelledOrders: number;
    fulfillmentSuccessRate: number;
    onTimeDeliveryRate: number;
  };
  marketplaceMetrics: {
    requestToOrderConversionRate: number;
    repeatCustomerRatePercent: number;
    activeCreatorsCount: number;
    verifiedCreatorsCount: number;
  };
  cityWiseActivity: {
    city: string;
    requests: number;
    orders: number;
    activeCreators: number;
  }[];
  categoryWiseActivity: {
    category: string;
    requests: number;
    orders: number;
    sharePercent: number;
  }[];
  financialOverview?: {
    gmvRupees: number;
    nvielPlatformFeeRupees: number;
    creatorPayoutsRupees: number;
    pendingEscrowRupees: number;
    settledRevenueRupees: number;
    gatewayChargesRupees: number;
    netPlatformProfitRupees: number;
    averageOrderValueRupees: number;
    activeDisputesCount: number;
    settlementMode: string;
    designatedSettlementHolder: string;
    settlementAccountMasked: string;
  };
}

export interface AdminUserListItem {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'creator';
  creatorType?: CreatorType;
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

export interface AdminRequestListItem {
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
  assignedCreatorType?: CreatorType;
  requiresSupportIntervention: boolean;
  supportReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderListItem {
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
  creatorType: CreatorType;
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

export interface AdminCreatorListItem {
  id: string;
  name: string;
  email: string;
  phone?: string;
  creatorType: CreatorType;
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

export interface AdminEmployeeRecord {
  id: string;
  employeeId?: string;
  email: string;
  name: string;
  role: AdminRole;
  specialization?: EmployeeSpecialization;
  permissions: AdminPermission[];
  isActive: boolean;
  department: string;
  createdAt: string;
  lastLoginAt?: string;
  createdBy: string;
  notes?: string;
}

export interface PlatformBannerItem {
  id: string;
  title: string;
  message: string;
  active: boolean;
  type: 'announcement' | 'info' | 'festive' | 'alert';
  targetAudience: 'all' | 'customers' | 'creators' | 'businesses';
  lastUpdated?: string;
  updatedBy?: string;
}

export interface PlatformCategoryItem {
  id: string;
  name: string;
  description: string;
  subCategories: string[];
  suggestedMinBudget: number;
  averageTurnaroundDays: number;
  active: boolean;
  lastUpdated?: string;
  updatedBy?: string;
}

export interface PlatformFaqItem {
  id: string;
  question: string;
  answer: string;
  category: 'Orders & Requests' | 'Payments & 5% Fee' | 'Artisans & MSME' | 'Delivery & Tracking';
  order: number;
  active: boolean;
  lastUpdated?: string;
  updatedBy?: string;
}

export interface PlatformNoticeItem {
  id: string;
  title: string;
  content: string;
  severity: 'normal' | 'priority' | 'urgent';
  enabled: boolean;
  lastUpdated?: string;
  updatedBy?: string;
}

export interface PlatformEditableContent {
  banners: PlatformBannerItem[];
  categories: PlatformCategoryItem[];
  faqs: PlatformFaqItem[];
  notices: PlatformNoticeItem[];
}

export interface AdminAuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: 'FOUNDER' | 'EMPLOYEE' | 'UNAUTHENTICATED';
  action: string;
  category: 'AUTHENTICATION' | 'DASHBOARD_ACCESS' | 'OPERATIONAL_QUERY' | 'FINANCIAL_ACCESS' | 'EMPLOYEE_MANAGEMENT' | 'SECURITY_VIOLATION' | 'DATA_EXPORT';
  endpoint: string;
  resourceId?: string;
  ipAddress: string;
  userAgent?: string;
  status: 'SUCCESS' | 'FORBIDDEN_DENIED' | 'UNAUTHORIZED' | 'FAILED';
  details: string;
  isSecurityAlert?: boolean;
}

export interface AdminSupportTicket {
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
  replies?: Array<{
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    message?: string;
    text?: string;
    createdAt: string;
  }>;
}

export interface GallerySellerSubscription {
  creatorId: string;
  creatorName: string;
  creatorType: 'individual_artist' | 'small_business_studio';
  businessName?: string;
  plan: 'free_trial' | 'pass_100_days' | 'single_listing' | 'none';
  status: 'active' | 'expired' | 'none';
  trialStartedAt?: number;
  trialExpiresAt?: number; // 5 days from trialStartedAt
  trialProductsPosted: number; // max 1 product during trial
  hasUsedFreeTrial: boolean;
  passStartedAt?: number;
  passExpiresAt?: number; // 100 days from passStartedAt
  totalProductsPosted: number;
  activeListingsCount?: number;
  paymentHistory: Array<{
    txnId: string;
    planType: 'pass_100_days' | 'single_listing';
    amount: number;
    paidAt: string;
    paidAtTimestamp: number;
    paymentMethod: string;
    utrNumber?: string;
    daysGranted: number;
    status: 'success';
  }>;
}




