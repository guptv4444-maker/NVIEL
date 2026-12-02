import express from 'express';
import crypto from 'crypto';
import {
  withAdminDb,
  getRuntimeCollection,
  cleanFirestoreData,
  sanitizeRequestForFirestore,
  dispatchNotificationAdmin
} from '../db/firestoreService';
import { sessionAuthMiddleware, UserSession } from '../auth/sessionService';
import {
  broadcastMarketplaceEvent,
  loadAllRequestsRaw,
  projectRequestForViewer,
  refreshAnalyticsFromRuntime
} from '../marketplace/marketplaceRouter';

export const logisticsRouter = express.Router();

export type DeliveryMode = 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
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

export interface DeliveryPartnerProfile {
  id: string;
  name: DeliveryPartnerName;
  displayName: string;
  mode: DeliveryMode;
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

const METRO_CLUSTERS: string[][] = [
  ['mumbai', 'thane', 'navi mumbai', 'kalyan', 'dombivli', 'panvel', 'mira-bhayandar'],
  ['delhi', 'new delhi', 'noida', 'gurugram', 'gurgaon', 'ghaziabad', 'faridabad', 'greater noida'],
  ['bengaluru', 'bangalore', 'whitefield', 'electronic city', 'yelahanka'],
  ['hyderabad', 'secunderabad', 'cyberabad'],
  ['kolkata', 'howrah', 'salt lake', 'new town'],
  ['pune', 'pimpri-chinchwad', 'pcmc'],
  ['chennai', 'tambaram', 'avadi'],
  ['ahmedabad', 'gandhinagar'],
  ['jaipur', 'ajmer']
];

const INTERNATIONAL_CITY_KEYWORDS = [
  'london', 'new york', 'dubai', 'abu dhabi', 'singapore', 'tokyo', 'paris', 'berlin',
  'toronto', 'vancouver', 'sydney', 'melbourne', 'los angeles', 'san francisco', 'chicago',
  'usa', 'uk', 'uae', 'canada', 'australia', 'germany', 'france', 'japan', 'europe'
];

const PARTNER_FLEET_PROFILES: Record<DeliveryPartnerName, {
  hubPrefix: string;
  captains: { name: string; vehicle: string; rating: number; phoneSuffix: string }[];
}> = {
  Porter: {
    hubPrefix: 'Porter Urban Micro-Hub',
    captains: [
      { name: 'Raghavendra K.', vehicle: 'MH-02-NV-4821', rating: 4.9, phoneSuffix: '98204' },
      { name: 'Sandeep Verma', vehicle: 'DL-01-NV-7392', rating: 4.8, phoneSuffix: '98117' }
    ]
  },
  Borzo: {
    hubPrefix: 'Borzo Instant Dispatch Point',
    captains: [
      { name: 'Imran Shaikh', vehicle: 'MH-03-BZ-3109', rating: 4.9, phoneSuffix: '98672' },
      { name: 'Karthik Nair', vehicle: 'KA-05-BZ-8840', rating: 4.8, phoneSuffix: '99004' }
    ]
  },
  Shadowfax: {
    hubPrefix: 'Shadowfax City Express Hub',
    captains: [
      { name: 'Deepak Kulkarni', vehicle: 'MH-12-SF-5521', rating: 4.8, phoneSuffix: '97654' },
      { name: 'Arjun Patel', vehicle: 'GJ-01-SF-6194', rating: 4.9, phoneSuffix: '98251' }
    ]
  },
  BlueDart: {
    hubPrefix: 'BlueDart Priority Air Gateway',
    captains: [
      { name: 'Vikram Rathore (BlueDart Pickup)', vehicle: 'AIR-BD-902', rating: 4.9, phoneSuffix: '98219' },
      { name: 'Manoj Tiwari (BlueDart Fleet)', vehicle: 'AIR-BD-417', rating: 4.8, phoneSuffix: '98330' }
    ]
  },
  Delhivery: {
    hubPrefix: 'Delhivery Automated Sorting Gateway',
    captains: [
      { name: 'Harish Chauhan (Delhivery Captain)', vehicle: 'DLV-VAN-308', rating: 4.8, phoneSuffix: '99103' },
      { name: 'Praveen Rao (Delhivery Fleet)', vehicle: 'DLV-VAN-712', rating: 4.9, phoneSuffix: '98452' }
    ]
  },
  Shiprocket: {
    hubPrefix: 'Shiprocket Fulfillment Hub',
    captains: [
      { name: 'Nitin Joshi (Pickup Executive)', vehicle: 'SR-EXP-509', rating: 4.8, phoneSuffix: '98992' },
      { name: 'Suresh Menon (Air Carrier)', vehicle: 'SR-EXP-841', rating: 4.7, phoneSuffix: '98470' }
    ]
  },
  DTDC: {
    hubPrefix: 'DTDC Regional Transshipment Center',
    captains: [
      { name: 'Rajesh Sharma (DTDC Courier)', vehicle: 'DTDC-114', rating: 4.7, phoneSuffix: '98180' },
      { name: 'Anil Deshmukh (DTDC Pickup)', vehicle: 'DTDC-628', rating: 4.8, phoneSuffix: '98225' }
    ]
  },
  'DHL Express': {
    hubPrefix: 'DHL Express International Air Hub',
    captains: [
      { name: 'Siddharth Bose (DHL Certified)', vehicle: 'DHL-INTL-204', rating: 5.0, phoneSuffix: '98199' },
      { name: 'Meera Iyer (DHL Customs Escort)', vehicle: 'DHL-INTL-815', rating: 4.9, phoneSuffix: '98401' }
    ]
  }
};

function sanitizeStr(val: any, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val
    .trim()
    .slice(0, maxLen)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
}

function isAdmin(session?: UserSession | null): boolean {
  return Boolean(session && (session.role === 'FOUNDER' || session.role === 'EMPLOYEE'));
}

function matchesCreatorIdentity(idA: string | undefined, userId: string): boolean {
  if (!idA || !userId) return false;
  const cleanA = idA.replace(/^creator-/, '');
  const cleanB = userId.replace(/^creator-/, '');
  return idA === userId || idA === `creator-${userId}` || cleanA === cleanB;
}

export function isSameMetroCluster(cityA?: string, cityB?: string): boolean {
  if (!cityA || !cityB) return false;
  const a = cityA.trim().toLowerCase();
  const b = cityB.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return METRO_CLUSTERS.some((cluster) => cluster.includes(a) && cluster.includes(b));
}

export function isInternationalRoute(cityA?: string, cityB?: string): boolean {
  const combined = `${cityA || ''} ${cityB || ''}`.toLowerCase();
  return INTERNATIONAL_CITY_KEYWORDS.some((kw) => combined.includes(kw));
}

export function getRankedDeliveryPartners(params: {
  senderCity?: string;
  recipientCity?: string;
  category?: string;
  weightKg?: number;
}): {
  recommendedMode: DeliveryMode;
  isSameCity: boolean;
  isInternational: boolean;
  partners: DeliveryPartnerProfile[];
} {
  const senderCity = sanitizeStr(params.senderCity || '', 80);
  const recipientCity = sanitizeStr(params.recipientCity || '', 80);
  const weightKg = Math.max(0.5, Math.min(50, Number(params.weightKg) || 1.2));
  const isBulky = ['Woodcraft & Furniture', 'Pottery & Ceramics', 'Handmade Crafts', 'Resin Art'].includes(params.category || '') || weightKg > 5;
  const international = isInternationalRoute(senderCity, recipientCity);
  const sameCity = !international && Boolean(senderCity && recipientCity) && isSameMetroCluster(senderCity, recipientCity);

  const weightSurcharge = weightKg > 1 ? Math.round((weightKg - 1) * 35) : 0;

  if (international) {
    return {
      recommendedMode: 'international_express',
      isSameCity: false,
      isInternational: true,
      partners: [
        {
          id: 'partner-dhl-express',
          name: 'DHL Express',
          displayName: 'DHL Express Worldwide',
          mode: 'international_express',
          serviceLevel: 'International Priority Air + Customs Clearance',
          vehicleType: 'international_air',
          etaLabel: '4 - 6 Business Days',
          baseCostRupees: 1650 + weightSurcharge * 6,
          maxWeightKg: 50,
          rating: 4.9,
          onTimePercent: 98,
          insuredUpToRupees: 100000,
          coverageSummary: 'Door-to-door global air freight with automated commercial invoice & customs AWB',
          recommended: true
        },
        {
          id: 'partner-bluedart-intl',
          name: 'BlueDart',
          displayName: 'BlueDart International Priority',
          mode: 'international_express',
          serviceLevel: 'International Express Air',
          vehicleType: 'express_air',
          etaLabel: '5 - 8 Business Days',
          baseCostRupees: 1380 + weightSurcharge * 5,
          maxWeightKg: 35,
          rating: 4.8,
          onTimePercent: 96,
          insuredUpToRupees: 75000,
          coverageSummary: 'Global export courier via BlueDart-DHL international gateway'
        }
      ]
    };
  }

  if (sameCity) {
    return {
      recommendedMode: 'same_day_hyperlocal',
      isSameCity: true,
      isInternational: false,
      partners: [
        {
          id: 'partner-porter',
          name: 'Porter',
          displayName: 'Porter Hyperlocal Direct',
          mode: 'same_day_hyperlocal',
          serviceLevel: isBulky ? 'Same-Day 3-Wheeler Secured Van' : 'Same-Day Express 2-Wheeler',
          vehicleType: isBulky ? '3_wheeler' : '2_wheeler_bike',
          etaLabel: '2 - 4 Hours (Today)',
          baseCostRupees: (isBulky ? 150 : 75) + Math.round(weightSurcharge * 0.5),
          maxWeightKg: isBulky ? 50 : 15,
          rating: 4.9,
          onTimePercent: 97,
          insuredUpToRupees: 25000,
          coverageSummary: `Direct studio pickup & same-day doorstep delivery across ${senderCity || 'metro hub'}`,
          recommended: true
        },
        {
          id: 'partner-borzo',
          name: 'Borzo',
          displayName: 'Borzo Instant Courier',
          mode: 'same_day_hyperlocal',
          serviceLevel: 'Hyperlocal Priority Direct (1-2 Hrs)',
          vehicleType: '2_wheeler_bike',
          etaLabel: '60 - 120 Minutes',
          baseCostRupees: 95 + Math.round(weightSurcharge * 0.6),
          maxWeightKg: 12,
          rating: 4.8,
          onTimePercent: 96,
          insuredUpToRupees: 20000,
          coverageSummary: 'Dedicated point-to-point artisan hand-off rider with OTP custody verification'
        },
        {
          id: 'partner-shadowfax',
          name: 'Shadowfax',
          displayName: 'Shadowfax Flash Parcel',
          mode: 'same_day_hyperlocal',
          serviceLevel: 'Insured City Same-Day',
          vehicleType: isBulky ? '3_wheeler' : '2_wheeler_bike',
          etaLabel: '3 - 5 Hours (Today)',
          baseCostRupees: 68 + Math.round(weightSurcharge * 0.5),
          maxWeightKg: 20,
          rating: 4.8,
          onTimePercent: 95,
          insuredUpToRupees: 20000,
          coverageSummary: 'Tamper-proof urban dispatch with live rider telemetry'
        }
      ]
    };
  }

  return {
    recommendedMode: 'intercity_courier',
    isSameCity: false,
    isInternational: false,
    partners: [
      {
        id: 'partner-bluedart',
        name: 'BlueDart',
        displayName: 'BlueDart Domestic Priority Air',
        mode: 'intercity_courier',
        serviceLevel: 'Priority Air Cargo',
        vehicleType: 'express_air',
        etaLabel: '1 - 2 Business Days',
        baseCostRupees: 185 + weightSurcharge * 2,
        maxWeightKg: 35,
        rating: 4.9,
        onTimePercent: 98,
        insuredUpToRupees: 50000,
        coverageSummary: 'Premier air linehaul with fragile-care hub handling & barcode scan custody',
        recommended: true
      },
      {
        id: 'partner-delhivery',
        name: 'Delhivery',
        displayName: 'Delhivery Express Parcel',
        mode: 'intercity_courier',
        serviceLevel: 'Express Air + Automated Sortation',
        vehicleType: 'express_air',
        etaLabel: '2 - 3 Business Days',
        baseCostRupees: 145 + weightSurcharge,
        maxWeightKg: 35,
        rating: 4.8,
        onTimePercent: 96,
        insuredUpToRupees: 50000,
        coverageSummary: 'Automated hub tracking across 18,500+ pin codes with OTP doorstep delivery'
      },
      {
        id: 'partner-shiprocket',
        name: 'Shiprocket',
        displayName: 'Shiprocket Multi-Carrier Direct',
        mode: 'intercity_courier',
        serviceLevel: 'Smart Courier Routing',
        vehicleType: 'express_air',
        etaLabel: '2 - 4 Business Days',
        baseCostRupees: 130 + weightSurcharge,
        maxWeightKg: 30,
        rating: 4.8,
        onTimePercent: 95,
        insuredUpToRupees: 35000,
        coverageSummary: 'Dynamic carrier selection with automated studio pickup & waybill generation'
      },
      {
        id: 'partner-dtdc',
        name: 'DTDC',
        displayName: 'DTDC Surface Express',
        mode: 'intercity_courier',
        serviceLevel: 'Insured Surface Linehaul',
        vehicleType: 'surface',
        etaLabel: '3 - 5 Business Days',
        baseCostRupees: 105 + weightSurcharge,
        maxWeightKg: 50,
        rating: 4.7,
        onTimePercent: 94,
        insuredUpToRupees: 25000,
        coverageSummary: 'Cost-effective heavy & oversized craft surface transit'
      }
    ]
  };
}

function generateOtp4(): string {
  return String(crypto.randomInt(1000, 9999));
}

function generateAwbNumber(mode: DeliveryMode): string {
  const prefix = mode === 'same_day_hyperlocal' ? 'NVL-HYP' : mode === 'international_express' ? 'NVL-INTL' : 'NVL-EXP';
  const digits = crypto.randomInt(100000, 999999);
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${digits}-${suffix}`;
}

function pickPartnerCaptain(partner: DeliveryPartnerName, senderCity: string) {
  const catalog = PARTNER_FLEET_PROFILES[partner] || PARTNER_FLEET_PROFILES.Delhivery;
  const idx = crypto.randomInt(0, catalog.captains.length);
  const captain = catalog.captains[idx];
  const phoneTail = String(crypto.randomInt(10000, 99999));
  return {
    riderId: `RDR-${partner.slice(0, 3).toUpperCase()}-${crypto.randomInt(1000, 9999)}`,
    riderName: captain.name,
    riderPhone: `+91 ${captain.phoneSuffix}${phoneTail}`,
    riderRating: captain.rating,
    vehicleNumber: captain.vehicle,
    hubName: `${catalog.hubPrefix} · ${senderCity || 'Origin Metro'}`
  };
}

function progressPercentForStatus(status: DeliveryLifecycleStatus): number {
  switch (status) {
    case 'pickup_scheduled':
      return 12;
    case 'partner_assigned':
      return 22;
    case 'en_route_pickup':
      return 36;
    case 'picked_up':
      return 52;
    case 'in_transit':
      return 70;
    case 'out_for_delivery':
      return 88;
    case 'delivery_attempted':
      return 82;
    case 'delivered':
      return 100;
    case 'dispatched':
      return 30;
    default:
      return 15;
  }
}

async function getRequestById(requestId: string): Promise<any | null> {
  const runtimeCol = getRuntimeCollection('requests');
  let targetReq = runtimeCol.get(requestId);
  if (!targetReq) {
    await loadAllRequestsRaw();
    targetReq = runtimeCol.get(requestId);
  }
  if (!targetReq) {
    targetReq = await withAdminDb('logisticsLoadRequest', async (db) => {
      const snap = await db.collection('requests').doc(requestId).get();
      return snap.exists ? { ...snap.data(), id: snap.id } : null;
    }, null);
    if (targetReq) runtimeCol.set(requestId, targetReq);
  }
  return targetReq || null;
}

async function persistUpdatedRequest(requestId: string, updatedFull: any, privateLogisticsPatch?: Record<string, any>): Promise<any> {
  const runtimeCol = getRuntimeCollection('requests');
  const privCol = getRuntimeCollection('request_private_meta');

  if (privateLogisticsPatch && Object.keys(privateLogisticsPatch).length > 0) {
    const existingPriv = privCol.get(requestId) || {};
    privCol.set(requestId, {
      ...existingPriv,
      deliveryLogisticsPrivate: {
        ...(existingPriv.deliveryLogisticsPrivate || {}),
        ...privateLogisticsPatch
      }
    });
  }

  const sanitizedPublic = sanitizeRequestForFirestore(updatedFull);
  runtimeCol.set(requestId, sanitizedPublic);

  await withAdminDb('logisticsPersistRequest', async (db) => {
    await db.collection('requests').doc(requestId).set(sanitizedPublic, { merge: true });
  }, undefined);

  refreshAnalyticsFromRuntime();
  broadcastMarketplaceEvent('request:upserted', { request: sanitizedPublic });
  return sanitizedPublic;
}

// =========================================================
// 1. GET /api/logistics/partners — Ranked Delivery Partners & Quotes
// =========================================================
logisticsRouter.get('/partners', (req, res) => {
  const senderCity = typeof req.query.senderCity === 'string' ? req.query.senderCity : '';
  const recipientCity = typeof req.query.recipientCity === 'string' ? req.query.recipientCity : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const weightKg = Number(req.query.weightKg) || 1.2;

  const ranked = getRankedDeliveryPartners({
    senderCity,
    recipientCity,
    category,
    weightKg
  });

  return res.json({
    success: true,
    ...ranked
  });
});

// =========================================================
// 2. GET /api/logistics/shipments — Role-Scoped Live Shipments Feed
// =========================================================
logisticsRouter.get('/shipments', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const allRequests = await loadAllRequestsRaw();
    const viewerIsAdmin = isAdmin(session);

    const visible = allRequests.filter((r) => {
      if (viewerIsAdmin) return true;
      if (r.customerId === session.userId) return true;
      const selectedBid = Array.isArray(r.bids) ? r.bids.find((b: any) => b.id === r.selectedBidId) : undefined;
      if (selectedBid && matchesCreatorIdentity(selectedBid.creatorId, session.userId)) return true;
      if (r.currentAssignedCreatorId && matchesCreatorIdentity(r.currentAssignedCreatorId, session.userId)) return true;
      return false;
    });

    const shipments = visible
      .filter((r) => ['in_production', 'payment_held', 'bid_accepted', 'shipped', 'completed'].includes(r.status) || Boolean(r.deliveryLogistics))
      .map((r) => projectRequestForViewer(r, session));

    return res.json({
      success: true,
      count: shipments.length,
      shipments
    });
  } catch (err: any) {
    console.error('Error in GET /api/logistics/shipments:', err);
    return res.status(500).json({ success: false, error: 'Failed to load shipments.' });
  }
});

// =========================================================
// 3. POST /api/logistics/shipments/book — Book Pickup & Assign Delivery Partner
// =========================================================
logisticsRouter.post('/shipments/book', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const body = req.body || {};
    const requestId = sanitizeStr(body.requestId, 80);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'requestId is required to book pickup.' });
    }

    const existing = await getRequestById(requestId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }

    const viewerIsAdmin = isAdmin(session);
    const selectedBid = Array.isArray(existing.bids)
      ? existing.bids.find((b: any) => b.id === existing.selectedBidId)
      : undefined;
    const isAssignedCreator = Boolean(
      (selectedBid && matchesCreatorIdentity(selectedBid.creatorId, session.userId)) ||
      (existing.currentAssignedCreatorId && matchesCreatorIdentity(existing.currentAssignedCreatorId, session.userId))
    );

    if (!viewerIsAdmin && !isAssignedCreator) {
      return res.status(403).json({
        success: false,
        error: 'Only the assigned creator studio or NVIEL dispatch operations can schedule pickup for this order.'
      });
    }

    const senderCity = sanitizeStr(body.senderCity || selectedBid?.creatorCity || 'Mumbai', 80);
    const recipientCity = sanitizeStr(body.recipientCity || existing.customerCity || 'Mumbai', 80);
    const weightKg = Math.max(0.2, Math.min(50, Number(body.packageWeightKg) || 1.2));
    const packageDimensions = sanitizeStr(body.packageDimensions || '30 × 22 × 14 cm', 80);
    const fragileHandling = Boolean(body.fragileHandling ?? true);

    const ranked = getRankedDeliveryPartners({
      senderCity,
      recipientCity,
      category: existing.category,
      weightKg
    });

    const requestedPartner = sanitizeStr(body.partner, 40) as DeliveryPartnerName;
    const chosenProfile =
      ranked.partners.find((p) => p.name === requestedPartner) ||
      ranked.partners[0];

    const captain = pickPartnerCaptain(chosenProfile.name, senderCity);
    const nowIso = new Date().toISOString();
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const trackingNumber = generateAwbNumber(chosenProfile.mode);
    const shipmentId = `SHP-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const pickupOtp = generateOtp4();
    const otpForDelivery = generateOtp4();

    const pickupWindowLabel = chosenProfile.mode === 'same_day_hyperlocal'
      ? `Today · ${nowTime} (30–45 min arrival)`
      : chosenProfile.mode === 'international_express'
      ? 'Scheduled · Next International Air Pickup Slot'
      : 'Scheduled · Today 2:00 PM – 6:00 PM Window';

    const estimatedDeliveryTime = chosenProfile.mode === 'same_day_hyperlocal'
      ? 'Today by 8:00 PM'
      : chosenProfile.mode === 'international_express'
      ? 'Expected in 4–6 business days'
      : `Expected in ${chosenProfile.etaLabel}`;

    const initialCheckpoints = [
      {
        id: `chk_${Date.now()}_2`,
        status: 'partner_assigned' as DeliveryLifecycleStatus,
        title: `Delivery Partner Assigned · ${chosenProfile.displayName}`,
        description: `${captain.riderName} (${captain.vehicleNumber}) assigned for pickup from creator studio in ${senderCity}.`,
        location: captain.hubName,
        timestamp: nowIso,
        actorRole: 'partner' as const,
        actorName: chosenProfile.displayName
      },
      {
        id: `chk_${Date.now()}_1`,
        status: 'pickup_scheduled' as DeliveryLifecycleStatus,
        title: 'Airway Bill & Studio Pickup Booked',
        description: `AWB ${trackingNumber} created (${weightKg} kg · ${packageDimensions}). Pickup verification code generated.`,
        location: `${senderCity} Creator Studio`,
        timestamp: nowIso,
        actorRole: viewerIsAdmin ? ('admin' as const) : ('creator' as const),
        actorName: selectedBid?.businessName || selectedBid?.creatorName || session.name || 'Creator Studio'
      }
    ];

    const fullLogistics = {
      shipmentId,
      mode: chosenProfile.mode,
      partner: chosenProfile.name,
      serviceLevel: chosenProfile.serviceLevel,
      vehicleType: chosenProfile.vehicleType,
      vehicleNumber: captain.vehicleNumber,
      trackingNumber,
      dispatchedAt: `Booked Today at ${nowTime}`,
      pickupScheduledAt: pickupWindowLabel,
      estimatedDeliveryTime,
      estimatedCost: chosenProfile.baseCostRupees,
      isSameCity: ranked.isSameCity,
      senderCity,
      senderAddress: sanitizeStr(body.senderAddress, 250) || undefined,
      recipientCity,
      recipientAddress: sanitizeStr(body.recipientAddress, 250) || undefined,
      packageWeightKg: weightKg,
      packageDimensions,
      fragileHandling,
      riderId: captain.riderId,
      riderName: captain.riderName,
      riderPhone: captain.riderPhone,
      riderRating: captain.riderRating,
      hubName: captain.hubName,
      pickupOtp,
      otpForDelivery,
      pickupVerified: false,
      deliveryVerified: false,
      currentStatus: 'partner_assigned' as DeliveryLifecycleStatus,
      liveLocation: {
        lat: ranked.isSameCity ? 19.076 : 20.5937,
        lng: ranked.isSameCity ? 72.877 : 78.9629,
        address: `Partner ${captain.riderName} assigned · Heading to ${senderCity} studio`,
        lastUpdated: nowIso,
        progressPercent: progressPercentForStatus('partner_assigned')
      },
      checkpoints: initialCheckpoints
    };

    const noteText =
      `Courier pickup booked with ${chosenProfile.displayName} (AWB: ${trackingNumber}). Assigned partner: ${captain.riderName} (${captain.vehicleNumber}).`;

    const updatedFull = {
      ...existing,
      status: 'shipped',
      deliveryLogistics: fullLogistics,
      progressUpdates: [
        { date: nowIso, note: noteText },
        ...(Array.isArray(existing.progressUpdates) ? existing.progressUpdates : [])
      ],
      updatedAt: nowIso
    };

    await persistUpdatedRequest(requestId, updatedFull, {
      riderPhone: captain.riderPhone,
      pickupOtp,
      otpForDelivery,
      senderAddress: fullLogistics.senderAddress,
      recipientAddress: fullLogistics.recipientAddress
    });

    const privMeta = getRuntimeCollection('request_private_meta').get(requestId) || {};
    const customerId = existing.customerId;
    const customerEmail = privMeta.customerEmail || existing.customerEmail;

    if (customerId || customerEmail) {
      dispatchNotificationAdmin({
        recipientId: customerId,
        recipientEmail: customerEmail,
        recipientRole: 'customer',
        type: 'order_status_update',
        title: `${chosenProfile.name} Pickup Booked for Your Order`,
        message: `${chosenProfile.displayName} (${captain.riderName}) is assigned to pick up "${existing.title}" from ${senderCity}. Tracking AWB: ${trackingNumber}.`,
        requestId
      }).catch(() => {});
    }

    const creatorId = selectedBid?.creatorId || existing.currentAssignedCreatorId;
    if (creatorId) {
      dispatchNotificationAdmin({
        recipientId: creatorId,
        recipientRole: 'creator',
        type: 'order_status_update',
        title: `Pickup Partner Assigned · AWB ${trackingNumber}`,
        message: `${captain.riderName} (${chosenProfile.name}, ${captain.vehicleNumber}) will arrive for pickup. Creator Hand-Off PIN: ${pickupOtp}.`,
        requestId
      }).catch(() => {});
    }

    return res.json({
      success: true,
      request: projectRequestForViewer(updatedFull, session),
      shipment: fullLogistics
    });
  } catch (err: any) {
    console.error('Error in POST /api/logistics/shipments/book:', err);
    return res.status(500).json({ success: false, error: 'Failed to schedule courier pickup.' });
  }
});

// =========================================================
// 4. POST /api/logistics/shipments/:requestId/advance — Advance Pickup -> Hub -> Delivery
// =========================================================
logisticsRouter.post('/shipments/:requestId/advance', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.requestId, 80);
    const body = req.body || {};
    const nextStatus = sanitizeStr(body.status, 40) as DeliveryLifecycleStatus;
    const hubLocation = sanitizeStr(body.location, 140);
    const customNote = sanitizeStr(body.note, 300);
    const submittedOtp = sanitizeStr(body.otp, 12);
    const podReceiverName = sanitizeStr(body.podReceiverName, 120);
    const proofOfDeliveryPhoto = sanitizeStr(body.proofOfDeliveryPhoto, 500000);

    const allowedStatuses: DeliveryLifecycleStatus[] = [
      'en_route_pickup',
      'picked_up',
      'in_transit',
      'out_for_delivery',
      'delivery_attempted',
      'delivered'
    ];

    if (!requestId || !allowedStatuses.includes(nextStatus)) {
      return res.status(400).json({ success: false, error: 'Valid requestId and delivery status are required.' });
    }

    const existing = await getRequestById(requestId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Order not found.' });
    }
    if (!existing.deliveryLogistics) {
      return res.status(400).json({ success: false, error: 'Book a delivery partner pickup before updating transit milestones.' });
    }

    const privMeta = getRuntimeCollection('request_private_meta').get(requestId) || {};
    const privLogistics = privMeta.deliveryLogisticsPrivate || {};
    const currentLogistics = {
      ...existing.deliveryLogistics,
      ...privLogistics
    };

    const viewerIsAdmin = isAdmin(session);
    const isOwner = Boolean(existing.customerId && existing.customerId === session.userId);
    const selectedBid = Array.isArray(existing.bids)
      ? existing.bids.find((b: any) => b.id === existing.selectedBidId)
      : undefined;
    const isAssignedCreator = Boolean(
      (selectedBid && matchesCreatorIdentity(selectedBid.creatorId, session.userId)) ||
      (existing.currentAssignedCreatorId && matchesCreatorIdentity(existing.currentAssignedCreatorId, session.userId))
    );

    if (nextStatus === 'delivered') {
      if (!viewerIsAdmin && !isOwner) {
        return res.status(403).json({
          success: false,
          error: 'Only the customer confirming receipt or NVIEL delivery operations can mark an order delivered.'
        });
      }
      // Require Delivery OTP verification when admin/partner completes doorstep delivery
      if (!isOwner && currentLogistics.otpForDelivery) {
        if (!submittedOtp || submittedOtp !== String(currentLogistics.otpForDelivery)) {
          return res.status(400).json({
            success: false,
            error: 'Invalid 4-digit Customer Delivery OTP. Ask the recipient for their delivery hand-off OTP.'
          });
        }
      }
    } else if (!viewerIsAdmin && !isAssignedCreator) {
      return res.status(403).json({
        success: false,
        error: 'Only the assigned creator studio or NVIEL operations can advance pickup and transit stages.'
      });
    }

    // Require Pickup OTP when marking parcel picked_up from creator studio
    if (nextStatus === 'picked_up' && currentLogistics.pickupOtp && !(viewerIsAdmin && body.adminOverride === true)) {
      if (!submittedOtp || submittedOtp !== String(currentLogistics.pickupOtp)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid 4-digit Creator Pickup PIN. Enter the Pickup Verification PIN to confirm parcel handover.'
        });
      }
    }

    const nowIso = new Date().toISOString();
    const senderCity = currentLogistics.senderCity || 'Origin Studio';
    const recipientCity = currentLogistics.recipientCity || existing.customerCity || 'Destination City';
    const partnerName = currentLogistics.partner || 'Courier Partner';
    const riderName = currentLogistics.riderName || `${partnerName} Fleet`;

    let title = '';
    let description = '';
    let location = hubLocation;
    let actorRole: 'creator' | 'partner' | 'hub' | 'customer' | 'admin' = viewerIsAdmin ? 'admin' : 'partner';
    let actorName = viewerIsAdmin ? (session.name || 'NVIEL Logistics Ops') : riderName;

    switch (nextStatus) {
      case 'en_route_pickup':
        title = 'Partner En Route to Creator Workshop';
        description = customNote || `${riderName} (${currentLogistics.vehicleNumber || partnerName}) is arriving at the studio in ${senderCity} for parcel pickup.`;
        location = location || `${senderCity} Studio Approach`;
        break;
      case 'picked_up':
        title = 'Parcel Collected & Sealed from Creator';
        description = customNote || `Pickup verified via 4-digit Creator Hand-Off PIN. Parcel scanned by ${partnerName} at ${senderCity}.`;
        location = location || `${senderCity} Studio Pickup Point`;
        actorRole = isAssignedCreator ? 'creator' : 'partner';
        break;
      case 'in_transit':
        title = currentLogistics.isSameCity ? 'Moving Through Metro Express Corridor' : 'Arrived & Cleared Sorting Hub';
        description = customNote || `Shipment scanned in transit by ${partnerName} towards ${recipientCity}.`;
        location = location || (currentLogistics.hubName || `${recipientCity} Regional Hub`);
        actorRole = 'hub';
        actorName = `${partnerName} Hub Operations`;
        break;
      case 'out_for_delivery':
        title = 'Out for Doorstep Delivery';
        description = customNote || `${riderName} is out for delivery in ${recipientCity}. Customer 4-digit Delivery OTP required at hand-off.`;
        location = location || `${recipientCity} Last-Mile Delivery Zone`;
        break;
      case 'delivery_attempted':
        title = 'Delivery Attempt Logged — Rescheduling';
        description = customNote || `Courier attempted delivery in ${recipientCity} and scheduled next doorstep attempt.`;
        location = location || `${recipientCity} Local Hub`;
        break;
      case 'delivered':
        title = 'Delivered & Verified via Hand-Off OTP';
        description = customNote || `Order handed over to ${podReceiverName || existing.customerName || 'recipient'} in ${recipientCity} with verified hand-off confirmation.`;
        location = location || `${recipientCity} Customer Doorstep`;
        actorRole = isOwner ? 'customer' : 'partner';
        actorName = isOwner ? (existing.customerName || 'Customer') : riderName;
        break;
    }

    const newCheckpoint = {
      id: `chk_${Date.now()}_${crypto.randomInt(100, 999)}`,
      status: nextStatus,
      title,
      description,
      location,
      timestamp: nowIso,
      actorRole,
      actorName
    };

    const existingCheckpoints = Array.isArray(currentLogistics.checkpoints)
      ? currentLogistics.checkpoints
      : [];

    const nextLogistics = {
      ...currentLogistics,
      currentStatus: nextStatus,
      pickupVerified: nextStatus === 'picked_up' || currentLogistics.pickupVerified || ['in_transit', 'out_for_delivery', 'delivered'].includes(nextStatus),
      pickedUpAt: nextStatus === 'picked_up' ? nowIso : currentLogistics.pickedUpAt,
      deliveryVerified: nextStatus === 'delivered' ? true : currentLogistics.deliveryVerified,
      deliveredAt: nextStatus === 'delivered' ? nowIso : currentLogistics.deliveredAt,
      podReceiverName: podReceiverName || currentLogistics.podReceiverName,
      proofOfDeliveryPhoto: proofOfDeliveryPhoto || currentLogistics.proofOfDeliveryPhoto,
      liveLocation: {
        ...(currentLogistics.liveLocation || { lat: 19.076, lng: 72.877 }),
        address: `${title} · ${location}`,
        lastUpdated: nowIso,
        progressPercent: progressPercentForStatus(nextStatus)
      },
      checkpoints: [newCheckpoint, ...existingCheckpoints]
    };

    const nextOrderStatus = nextStatus === 'delivered' && isOwner ? 'completed' : existing.status === 'completed' ? 'completed' : 'shipped';

    const updatedFull = {
      ...existing,
      status: nextOrderStatus,
      deliveryLogistics: nextLogistics,
      progressUpdates: [
        { date: nowIso, note: `${title}: ${description}` },
        ...(Array.isArray(existing.progressUpdates) ? existing.progressUpdates : [])
      ],
      updatedAt: nowIso
    };

    await persistUpdatedRequest(requestId, updatedFull, {
      riderPhone: nextLogistics.riderPhone,
      pickupOtp: nextLogistics.pickupOtp,
      otpForDelivery: nextLogistics.otpForDelivery,
      senderAddress: nextLogistics.senderAddress,
      recipientAddress: nextLogistics.recipientAddress
    });

    const customerId = existing.customerId;
    const customerEmail = privMeta.customerEmail || existing.customerEmail;
    const creatorId = selectedBid?.creatorId || existing.currentAssignedCreatorId;

    if (customerId || customerEmail) {
      const otpHint = nextStatus === 'out_for_delivery' && nextLogistics.otpForDelivery
        ? ` Share Delivery OTP [${nextLogistics.otpForDelivery}] with ${riderName}.`
        : '';
      dispatchNotificationAdmin({
        recipientId: customerId,
        recipientEmail: customerEmail,
        recipientRole: 'customer',
        type: 'order_status_update',
        title: `${title} · AWB ${nextLogistics.trackingNumber}`,
        message: `${description}${otpHint}`,
        requestId
      }).catch(() => {});
    }

    if (creatorId && ['picked_up', 'out_for_delivery', 'delivered', 'delivery_attempted'].includes(nextStatus)) {
      dispatchNotificationAdmin({
        recipientId: creatorId,
        recipientRole: 'creator',
        type: 'order_status_update',
        title: `Shipment Update: ${title}`,
        message: `${existing.title} (${nextLogistics.trackingNumber}) is now "${title}" at ${location}.`,
        requestId
      }).catch(() => {});
    }

    return res.json({
      success: true,
      request: projectRequestForViewer(updatedFull, session),
      shipment: nextLogistics,
      checkpoint: newCheckpoint
    });
  } catch (err: any) {
    console.error('Error in POST /api/logistics/shipments/:requestId/advance:', err);
    return res.status(500).json({ success: false, error: 'Failed to update delivery status.' });
  }
});
