import {
  CustomRequest,
  CreatorProfile,
  CreatorBid,
  Version1Category,
  CreatorGig,
  CreatorType
} from '../types';
import { sendDirectSmsNotification } from './smsGateway';
import {
  calculateGeodesicDistanceKm,
  isIndiaBasedCreator,
  isIndiaCountry,
  normalizeCityName,
  inferIndianState,
  evaluateCreatorForRequest,
  buildDispatchCascadePlan,
  buildInitialDispatchPatch,
  buildAcceptDispatchPatch,
  buildEscalateDispatchPatch,
  getStageHumanLabel,
  resolveIndianCoordinates
} from '../../shared/dispatcherEngine';

export {
  calculateGeodesicDistanceKm,
  isIndiaBasedCreator,
  isIndiaCountry,
  evaluateCreatorForRequest,
  buildDispatchCascadePlan,
  getStageHumanLabel,
  resolveIndianCoordinates
};

/**
 * Multi-tier Category & Skill Lookup across strictly India-based creators
 */
export function getMatchingCreatorsForCategory(
  city: string,
  category: Version1Category | string,
  allCreators: CreatorProfile[],
  creatorTypePreference?: CreatorType,
  state?: string,
  country?: string
): {
  cityMatched: CreatorProfile[];
  nearbyMatched: CreatorProfile[];
  stateMatched: CreatorProfile[];
  allMatched: CreatorProfile[];
} {
  const syntheticRequest: CustomRequest = {
    id: 'lookup',
    title: String(category || ''),
    rawDescription: String(category || ''),
    category: (category as Version1Category) || 'Other',
    subCategory: '',
    customerName: '',
    customerCity: city || '',
    customerState: state || '',
    customerCountry: country || 'India',
    preferredCreatorType: creatorTypePreference || 'any',
    budgetMax: 0,
    deadlineDays: 7,
    status: 'open',
    matchingRadiusStage: 'same_city',
    escrowStatus: 'unfunded',
    bids: [],
    createdAt: new Date().toISOString()
  };

  const plan = buildDispatchCascadePlan(syntheticRequest, allCreators);
  const matchedEvals = plan.rankedCandidates;

  const cityMatched = matchedEvals.filter((e) => e.tier === 'same_city').map((e) => e.creator);
  const nearbyMatched = matchedEvals.filter((e) => e.tier === 'nearby_cities').map((e) => e.creator);
  const stateMatched = matchedEvals.filter((e) => e.tier === 'state').map((e) => e.creator);
  const allMatched = matchedEvals.map((e) => e.creator);

  return { cityMatched, nearbyMatched, stateMatched, allMatched };
}

/**
 * Returns ranked India-only candidate creators ordered by:
 * - International orders -> Top Skill-Matched Indian Independent Artist / Small Business Studio
 * - Domestic Indian orders -> Skill Match through Nearby GPS -> Same City -> Nearby Cities -> Same State -> All-India
 */
export function getSortedCandidateCreators(
  request: CustomRequest,
  allCreators: CreatorProfile[]
): CreatorProfile[] {
  const plan = buildDispatchCascadePlan(request, allCreators);
  return plan.rankedCandidates.map((ev) => ev.creator);
}

/**
 * 1. Post & Dispatch Request to Primary India-based Creator with Direct Push & SMS Alert.
 * Sets a 15-minute acceptance window. If not accepted, escalates automatically across stages.
 */
export function dispatchNewRequestWithSmsAndPush(
  rawRequest: CustomRequest,
  allCreators: CreatorProfile[]
): {
  updatedRequest: CustomRequest;
  assignedCreator?: CreatorProfile;
  smsResult?: string;
} {
  const { updatedRequest, assignedCreator, plan } = buildInitialDispatchPatch(rawRequest, allCreators);
  const creatorPhone = assignedCreator?.whatsappNumber || (assignedCreator as any)?.phone || '';

  if (assignedCreator) {
    const scopeHint = plan.isInternationalOrder
      ? `International Order (${rawRequest.customerCountry || 'Global'})`
      : rawRequest.customerCity || 'India';
    const smsText = `New Custom Request! "${rawRequest.title.slice(0, 30)}" from ${scopeHint} (Budget: ₹${rawRequest.budgetMax}). Accept or Decline in your Nviel dashboard within 15 mins.`;

    if (creatorPhone) {
      sendDirectSmsNotification({
        recipientPhone: creatorPhone,
        recipientName: assignedCreator.businessName || assignedCreator.name,
        recipientRole: 'creator',
        text: smsText,
        category: 'order_alert',
        requestId: rawRequest.id,
        senderHeader: 'VD-NVIEL'
      }).catch((err) => console.warn('SMS dispatch error:', err));
    }
  }

  return {
    updatedRequest,
    assignedCreator,
    smsResult: assignedCreator
      ? creatorPhone
        ? `Dispatch initiated for ${assignedCreator.name} (${creatorPhone})`
        : `Dispatched in-app to ${assignedCreator.name} (no SMS phone registered)`
      : 'No eligible India-based creator candidates available yet'
  };
}

/**
 * 2. Small Business & Individual Creator "Accept Request" Action.
 */
export function acceptDirectIncomingRequest(
  request: CustomRequest,
  creator: CreatorProfile,
  quoteDetails?: { priceQuote?: number; completionDays?: number; proposalNote?: string }
): { updatedRequest: CustomRequest; newBid: CreatorBid } {
  const { updatedRequest, newBid } = buildAcceptDispatchPatch(request, creator, quoteDetails);

  const customerPhone = (request as any).customerPhone || '';
  if (customerPhone) {
    sendDirectSmsNotification({
      recipientPhone: customerPhone,
      recipientName: request.customerName,
      recipientRole: 'customer',
      text: `${creator.businessName || creator.name} accepted your request "${request.title.slice(0, 25)}" for ₹${newBid.priceQuote}. Review their proposal & secure escrow in Nviel.`,
      category: 'order_alert',
      requestId: request.id,
      senderHeader: 'VD-NVIEL'
    }).catch((err) => console.warn('Customer acceptance SMS trace:', err));
  }

  return { updatedRequest, newBid };
}

/**
 * 3. Small Business & Individual Creator "Decline & Auto-Forward" Action.
 */
export function declineAndAutoForwardRequest(
  request: CustomRequest,
  decliningCreator: CreatorProfile,
  allCreators: CreatorProfile[],
  declineReason: string = 'Workshop at full capacity'
): {
  updatedRequest: CustomRequest;
  nextCreator?: CreatorProfile;
  isRerouted: boolean;
} {
  const res = buildEscalateDispatchPatch(
    request,
    allCreators,
    declineReason,
    'declined',
    decliningCreator
  );

  if (res.nextCreator) {
    const creatorPhone = res.nextCreator.whatsappNumber || (res.nextCreator as any).phone || '';
    if (creatorPhone) {
      sendDirectSmsNotification({
        recipientPhone: creatorPhone,
        recipientName: res.nextCreator.businessName || res.nextCreator.name,
        recipientRole: 'creator',
        text: `Rerouted Custom Request! "${request.title.slice(0, 30)}" (${request.category}) from ${request.customerCity}. Accept or Decline within 15 mins.`,
        category: 'auto_forward',
        requestId: request.id,
        senderHeader: 'VD-NVIEL'
      }).catch((err) => console.warn('Rerouted SMS trace:', err));
    }

    const customerPhone = (request as any).customerPhone || '';
    if (customerPhone) {
      sendDirectSmsNotification({
        recipientPhone: customerPhone,
        recipientName: request.customerName,
        recipientRole: 'customer',
        text: `Update: Your request "${request.title.slice(0, 25)}" moved to ${res.nextCreator.businessName || res.nextCreator.name} in ${res.nextCreator.city}, ${res.nextCreator.state} (${getStageHumanLabel(res.newStage, res.updatedRequest.isInternationalOrder)}).`,
        category: 'auto_forward',
        requestId: request.id,
        senderHeader: 'VD-NVIEL'
      }).catch((err) => console.warn('Customer auto-route SMS trace:', err));
    }
  }

  return {
    updatedRequest: res.updatedRequest,
    nextCreator: res.nextCreator,
    isRerouted: res.wasRerouted
  };
}

/**
 * 4. Automatic 15-Minute Timeout Auto-Forwarding.
 */
export function autoForwardExpiredRequest(
  request: CustomRequest,
  allCreators: CreatorProfile[]
): {
  updatedRequest: CustomRequest;
  nextCreator?: CreatorProfile;
  wasForwarded: boolean;
} {
  if (!request.currentAssignedCreatorId) {
    return { updatedRequest: request, wasForwarded: false };
  }

  const currentCreator = allCreators.find((c) => c.id === request.currentAssignedCreatorId) || {
    id: request.currentAssignedCreatorId,
    name: request.currentAssignedCreatorName || 'Previous Creator',
    creatorType: request.currentAssignedCreatorType || ('individual_artist' as CreatorType)
  };

  const res = buildEscalateDispatchPatch(
    request,
    allCreators,
    '15-minute response window expired without confirmation',
    'timed_out',
    currentCreator
  );

  if (res.nextCreator) {
    const creatorPhone = res.nextCreator.whatsappNumber || (res.nextCreator as any).phone || '';
    if (creatorPhone) {
      sendDirectSmsNotification({
        recipientPhone: creatorPhone,
        recipientName: res.nextCreator.businessName || res.nextCreator.name,
        recipientRole: 'creator',
        text: `Auto-Escalated Custom Request! "${request.title.slice(0, 30)}" from ${request.customerCity} (Budget: ₹${request.budgetMax}). Accept or Decline within 15 mins.`,
        category: 'auto_forward',
        requestId: request.id,
        senderHeader: 'VD-NVIEL'
      }).catch((err) => console.warn('Auto-escalated SMS trace:', err));
    }
  }

  return {
    updatedRequest: res.updatedRequest,
    nextCreator: res.nextCreator,
    wasForwarded: res.wasRerouted
  };
}

/**
 * 5. Customer/System "Cancel & Auto-Forward to Next Creator of Same Art Profession".
 */
export function cancelAndAutoForwardRequest(
  request: CustomRequest,
  cancellingCreatorId: string | undefined,
  allCreators: CreatorProfile[],
  cancelReason: string = 'Order re-routed to next available India artisan of same craft'
): {
  updatedRequest: CustomRequest;
  nextCreator?: CreatorProfile;
  isRerouted: boolean;
} {
  const currentCreatorId = cancellingCreatorId || request.currentAssignedCreatorId;
  const currentCreator = allCreators.find((c) => c.id === currentCreatorId) || (currentCreatorId
    ? {
        id: currentCreatorId,
        name: request.currentAssignedCreatorName || 'Assigned Creator',
        creatorType: request.currentAssignedCreatorType || ('individual_artist' as CreatorType)
      }
    : undefined);

  const res = buildEscalateDispatchPatch(
    request,
    allCreators,
    cancelReason,
    'declined',
    currentCreator
  );

  if (res.nextCreator) {
    const creatorPhone = res.nextCreator.whatsappNumber || (res.nextCreator as any).phone || '';
    if (creatorPhone) {
      sendDirectSmsNotification({
        recipientPhone: creatorPhone,
        recipientName: res.nextCreator.businessName || res.nextCreator.name,
        recipientRole: 'creator',
        text: `Re-Routed Custom Order! "${request.title.slice(0, 30)}" (${request.category}) from ${request.customerCity}. Budget: ₹${request.budgetMax}. Review & accept in 15 mins.`,
        category: 'auto_forward',
        requestId: request.id,
        senderHeader: 'VD-NVIEL'
      }).catch((err) => console.warn('Rerouted SMS trace:', err));
    }
  }

  return {
    updatedRequest: res.updatedRequest,
    nextCreator: res.nextCreator,
    isRerouted: res.wasRerouted
  };
}

/**
 * 6. Direct Creator Gig Real-Time Booking Creator.
 */
export function createDirectGigBookingRequest(params: {
  creator: CreatorProfile;
  gig?: CreatorGig;
  customerId?: string;
  customerName: string;
  customerCity: string;
  customerState?: string;
  customerCountry?: string;
  customerPhone?: string;
  customNotes?: string;
  referenceImages?: string[];
  bookedHourSlot?: string;
  price?: number;
  deliveryDays?: number;
}): CustomRequest {
  const {
    creator,
    gig,
    customerId,
    customerName,
    customerCity,
    customerState,
    customerCountry = 'India',
    customerPhone = '',
    customNotes = '',
    referenceImages = [],
    bookedHourSlot,
    price,
    deliveryDays
  } = params;

  const now = new Date();
  const reqId = `req-gig-${Date.now()}`;
  const effectiveCategory = (gig?.category || creator.categories?.[0] || 'Personalized Clothing') as Version1Category;
  const effectiveTitle = gig ? `Direct Gig: ${gig.title}` : `Custom Order for ${creator.businessName || creator.name}`;
  const effectivePrice = price || gig?.price || 1500;
  const effectiveDays = deliveryDays || gig?.estimatedDays || 5;
  const effectiveSlot = bookedHourSlot || gig?.hourSlotLabel || 'Flexible Slot';
  const creatorPhone = creator.whatsappNumber || (creator as any).phone || '';
  const isInternational = !isIndiaCountry(customerCountry);

  const sameCity =
    !isInternational &&
    Boolean(customerCity && creator.city && normalizeCityName(customerCity) === normalizeCityName(creator.city));
  const sameState =
    !isInternational &&
    Boolean(inferIndianState(customerCity, customerState) === inferIndianState(creator.city, creator.state));

  const stage = isInternational ? 'all_india' : sameCity ? 'same_city' : sameState ? 'state' : 'all_india';

  const assignedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  const dispatchHistory = [
    {
      creatorId: creator.id,
      creatorName: creator.name,
      businessName: creator.businessName,
      creatorType: creator.creatorType,
      stage: stage as 'same_city' | 'nearby_cities' | 'state' | 'all_india',
      status: 'pending' as const,
      timestamp: assignedAt,
      reason: `Direct Gig booking by ${customerName} for ${gig?.title || effectiveCategory} (${effectiveSlot})`
    }
  ];

  const newRequest: CustomRequest = {
    id: reqId,
    ...(customerId ? { customerId } : {}),
    ...(customerPhone ? { customerPhone } : {}),
    title: effectiveTitle,
    category: effectiveCategory,
    subCategory: gig?.title || effectiveCategory,
    rawDescription: customNotes.trim()
      ? customNotes
      : `Customer booked ${effectiveTitle}. Estimated completion: ${effectiveDays} days. Scheduled window: ${effectiveSlot}.`,
    budgetMax: effectivePrice,
    deadlineDays: effectiveDays,
    customerName,
    customerCity: customerCity || creator.city || '',
    customerState: customerState || creator.state || '',
    customerCountry,
    isInternationalOrder: isInternational,
    referenceImage: referenceImages?.[0],
    status: 'open',
    matchingRadiusStage: stage,
    dispatchScopeLabel: getStageHumanLabel(stage, isInternational),
    escrowStatus: 'unfunded',
    bids: [],
    createdAt: assignedAt,
    currentAssignedCreatorId: creator.id,
    currentAssignedCreatorName: creator.businessName || creator.name,
    currentAssignedCreatorType: creator.creatorType,
    assignedAt,
    assignmentExpiresAt: expiresAt,
    targetHourSlot: effectiveSlot,
    declinedByCreatorIds: [],
    dispatchHistory,
    smsAlertSent: Boolean(creatorPhone),
    pushAlertSent: true,
    smsRecipientPhone: creatorPhone || undefined
  };

  if (creatorPhone) {
    sendDirectSmsNotification({
      recipientPhone: creatorPhone,
      recipientName: creator.businessName || creator.name,
      recipientRole: 'creator',
      text: `NEW GIG BOOKING! ${customerName} in ${customerCity} booked "${effectiveTitle}" for ₹${effectivePrice}. Please Accept or Decline in 15 mins.`,
      category: 'order_alert',
      requestId: reqId,
      senderHeader: 'VD-NVIEL'
    }).catch((err) => console.warn('Direct Gig Booking SMS trace:', err));
  }

  return newRequest;
}

export function generateAutomatedRoundRobinBids(
  request: CustomRequest,
  allCreators: CreatorProfile[]
): { updatedRequest: CustomRequest; matchedCreatorsCount: number } {
  const result = dispatchNewRequestWithSmsAndPush(request, allCreators);
  return {
    updatedRequest: result.updatedRequest,
    matchedCreatorsCount: result.updatedRequest.roundRobinDispatchInfo?.totalCityCreatorsMatched || 0
  };
}
