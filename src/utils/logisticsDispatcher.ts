import {
  Version1Category,
  CustomRequest,
  DeliveryLifecycleStatus,
  DeliveryPartnerName,
  DeliveryPartnerProfile
} from '../types';

export interface LogisticsEstimate {
  isSameCity: boolean;
  isInternational: boolean;
  mode: 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
  partner: DeliveryPartnerName;
  vehicleType: '2_wheeler_bike' | '3_wheeler' | 'tata_ace_truck' | 'express_air' | 'surface' | 'international_air';
  estimatedHoursOrDays: string;
  estimatedCost: number;
  deliveryPromiseText: string;
}

export interface DeliveryStageMeta {
  stepIndex: number; // 0 to 5
  progressPercent: number;
  labelEn: string;
  labelHi: string;
  shortLabelEn: string;
  shortLabelHi: string;
  descriptionEn: string;
  descriptionHi: string;
  tone: 'amber' | 'sky' | 'indigo' | 'emerald' | 'rose';
}

export const DELIVERY_STAGE_STEPS: {
  key: DeliveryLifecycleStatus;
  labelEn: string;
  labelHi: string;
  shortEn: string;
  shortHi: string;
}[] = [
  { key: 'partner_assigned', labelEn: 'Pickup Booked', labelHi: 'पिकअप बुक', shortEn: 'Booked', shortHi: 'बुक' },
  { key: 'en_route_pickup', labelEn: 'En Route Pickup', labelHi: 'पिकअप के रास्ते', shortEn: 'En Route', shortHi: 'रास्ते में' },
  { key: 'picked_up', labelEn: 'Picked Up', labelHi: 'पार्सल लिया गया', shortEn: 'Picked Up', shortHi: 'पिकअप' },
  { key: 'in_transit', labelEn: 'Hub Transit', labelHi: 'हब ट्रांज़िट', shortEn: 'Transit', shortHi: 'ट्रांज़िट' },
  { key: 'out_for_delivery', labelEn: 'Out for Delivery', labelHi: 'डिलीवरी हेतु निकला', shortEn: 'Delivering', shortHi: 'डिलीवरी' },
  { key: 'delivered', labelEn: 'Delivered', labelHi: 'डिलीवर हुआ', shortEn: 'Delivered', shortHi: 'पूर्ण' }
];

export const getDeliveryStatusMeta = (
  status?: DeliveryLifecycleStatus | string
): DeliveryStageMeta => {
  switch (status) {
    case 'pickup_scheduled':
      return {
        stepIndex: 0,
        progressPercent: 12,
        labelEn: 'Pickup Scheduled',
        labelHi: 'पिकअप शेड्यूल',
        shortLabelEn: 'Pickup Scheduled',
        shortLabelHi: 'पिकअप शेड्यूल',
        descriptionEn: 'Airway bill issued & creator studio pickup window confirmed.',
        descriptionHi: 'एयरवे बिल जारी और कारीगर स्टूडियो पिकअप स्लॉट तय।',
        tone: 'amber'
      };
    case 'partner_assigned':
    case 'dispatched':
      return {
        stepIndex: 0,
        progressPercent: 22,
        labelEn: 'Partner Assigned',
        labelHi: 'पार्टनर असाइन',
        shortLabelEn: 'Partner Assigned',
        shortLabelHi: 'पार्टनर असाइन',
        descriptionEn: 'Verified delivery partner assigned for creator workshop pickup.',
        descriptionHi: 'कारीगर कार्यशाला से पिकअप के लिए सत्यापित डिलीवरी पार्टनर नियुक्त।',
        tone: 'amber'
      };
    case 'en_route_pickup':
      return {
        stepIndex: 1,
        progressPercent: 36,
        labelEn: 'En Route to Pickup',
        labelHi: 'पिकअप के लिए रवाना',
        shortLabelEn: 'En Route Pickup',
        shortLabelHi: 'पिकअप रास्ते में',
        descriptionEn: 'Delivery captain is arriving at creator workshop with pickup scan.',
        descriptionHi: 'डिलीवरी कैप्टन पिकअप के लिए कारीगर स्टूडियो आ रहे हैं।',
        tone: 'sky'
      };
    case 'picked_up':
      return {
        stepIndex: 2,
        progressPercent: 52,
        labelEn: 'Picked Up from Creator',
        labelHi: 'कारीगर से पार्सल प्राप्त',
        shortLabelEn: 'Picked Up',
        shortLabelHi: 'पिकअप पूर्ण',
        descriptionEn: 'Parcel sealed & verified via 4-digit Creator Hand-Off PIN.',
        descriptionHi: '4-अंकीय पिकअप पिन से सत्यापित होकर पार्सल सील और प्राप्त।',
        tone: 'sky'
      };
    case 'in_transit':
      return {
        stepIndex: 3,
        progressPercent: 70,
        labelEn: 'In Transit via Hub',
        labelHi: 'कूरियर हब ट्रांज़िट में',
        shortLabelEn: 'In Transit',
        shortLabelHi: 'ट्रांज़िट में',
        descriptionEn: 'Parcel cleared origin hub and is moving towards destination city.',
        descriptionHi: 'पार्सल सॉर्टिंग हब से निकलकर आपके शहर की ओर बढ़ रहा है।',
        tone: 'indigo'
      };
    case 'delivery_attempted':
      return {
        stepIndex: 4,
        progressPercent: 82,
        labelEn: 'Delivery Attempted',
        labelHi: 'डिलीवरी प्रयास दर्ज',
        shortLabelEn: 'Rescheduled',
        shortLabelHi: 'पुनः प्रयास',
        descriptionEn: 'Courier logged a delivery attempt & scheduled next doorstep slot.',
        descriptionHi: 'कूरियर ने डिलीवरी का प्रयास किया और अगला स्लॉट निर्धारित किया।',
        tone: 'rose'
      };
    case 'out_for_delivery':
      return {
        stepIndex: 4,
        progressPercent: 88,
        labelEn: 'Out for Delivery',
        labelHi: 'डिलीवरी के लिए रवाना',
        shortLabelEn: 'Out for Delivery',
        shortLabelHi: 'डिलीवरी रास्ते में',
        descriptionEn: 'Delivery partner is near your address. Share your 4-digit Delivery OTP.',
        descriptionHi: 'डिलीवरी पार्टनर आपके पते के पास है। 4-अंकीय डिलीवरी OTP साझा करें।',
        tone: 'emerald'
      };
    case 'delivered':
      return {
        stepIndex: 5,
        progressPercent: 100,
        labelEn: 'Delivered & Verified',
        labelHi: 'डिलीवरी पूर्ण एवं सत्यापित',
        shortLabelEn: 'Delivered',
        shortLabelHi: 'डिलीवर हुआ',
        descriptionEn: 'Hand-off confirmed at customer doorstep with security verification.',
        descriptionHi: 'सुरक्षा सत्यापन के साथ ग्राहक को डिलीवरी सफलतापूर्वक प्राप्त हुई।',
        tone: 'emerald'
      };
    default:
      return {
        stepIndex: 0,
        progressPercent: 18,
        labelEn: 'Preparing Dispatch',
        labelHi: 'डिस्पैच की तैयारी',
        shortLabelEn: 'Preparing',
        shortLabelHi: 'तैयारी में',
        descriptionEn: 'Booking courier pickup and airway bill.',
        descriptionHi: 'कूरियर पिकअप और एयरवे बिल तैयार किया जा रहा है।',
        tone: 'amber'
      };
  }
};

export const isSameMetroOrCity = (cityA?: string, cityB?: string): boolean => {
  if (!cityA || !cityB) return false;
  const a = cityA.trim().toLowerCase();
  const b = cityB.trim().toLowerCase();

  if (a === b) return true;

  const clusters = [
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

  return clusters.some((c) => c.includes(a) && c.includes(b));
};

const INTERNATIONAL_KEYWORDS = [
  'london', 'new york', 'dubai', 'abu dhabi', 'singapore', 'tokyo', 'paris', 'berlin',
  'toronto', 'vancouver', 'sydney', 'melbourne', 'los angeles', 'san francisco', 'chicago',
  'usa', 'uk', 'uae', 'canada', 'australia', 'germany', 'france', 'japan', 'europe'
];

export const isInternationalCityRoute = (cityA?: string, cityB?: string): boolean => {
  const combined = `${cityA || ''} ${cityB || ''}`.toLowerCase();
  return INTERNATIONAL_KEYWORDS.some((kw) => combined.includes(kw));
};

export const calculateLogisticsEstimate = (
  creatorCity: string = '',
  customerCity: string = '',
  category?: Version1Category
): LogisticsEstimate => {
  const international = isInternationalCityRoute(creatorCity, customerCity);
  const sameCity = !international && Boolean(creatorCity && customerCity) && isSameMetroOrCity(creatorCity, customerCity);
  const isBulky = category === 'Handmade Crafts' || category === 'Resin Art' || category === 'Woodcraft & Furniture' || category === 'Pottery & Ceramics';

  if (international) {
    return {
      isSameCity: false,
      isInternational: true,
      mode: 'international_express',
      partner: 'DHL Express',
      vehicleType: 'international_air',
      estimatedHoursOrDays: '4 - 6 Business Days',
      estimatedCost: 1650,
      deliveryPromiseText: `International Express Air (${creatorCity || 'India'} -> ${customerCity})`
    };
  }

  if (sameCity) {
    return {
      isSameCity: true,
      isInternational: false,
      mode: 'same_day_hyperlocal',
      partner: 'Porter',
      vehicleType: isBulky ? '3_wheeler' : '2_wheeler_bike',
      estimatedHoursOrDays: 'Within 2 - 4 Hours (Today)',
      estimatedCost: isBulky ? 150 : 75,
      deliveryPromiseText: `Same-Day Hyperlocal Hand-Off (${creatorCity} Metro)`
    };
  }

  const routeLabel = creatorCity && customerCity ? ` (${creatorCity} -> ${customerCity})` : '';
  return {
    isSameCity: false,
    isInternational: false,
    mode: 'intercity_courier',
    partner: 'BlueDart',
    vehicleType: 'express_air',
    estimatedHoursOrDays: '2 - 4 Business Days',
    estimatedCost: 145,
    deliveryPromiseText: `Pan-India Express Air Courier${routeLabel}`
  };
};

export const DEFAULT_LOCAL_PARTNER_CATALOG = (
  creatorCity: string = '',
  customerCity: string = '',
  category?: Version1Category,
  weightKg: number = 1.2
): {
  recommendedMode: 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
  isSameCity: boolean;
  isInternational: boolean;
  partners: DeliveryPartnerProfile[];
} => {
  const est = calculateLogisticsEstimate(creatorCity, customerCity, category);
  const extra = Math.max(0, Math.round((weightKg - 1) * 35));

  if (est.isInternational) {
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
          serviceLevel: 'International Priority Air + Customs',
          vehicleType: 'international_air',
          etaLabel: '4 - 6 Business Days',
          baseCostRupees: 1650 + extra * 6,
          maxWeightKg: 50,
          rating: 4.9,
          onTimePercent: 98,
          insuredUpToRupees: 100000,
          coverageSummary: 'Global customs-cleared air express',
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
          baseCostRupees: 1380 + extra * 5,
          maxWeightKg: 35,
          rating: 4.8,
          onTimePercent: 96,
          insuredUpToRupees: 75000,
          coverageSummary: 'Global export courier gateway'
        }
      ]
    };
  }

  if (est.isSameCity) {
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
          serviceLevel: est.vehicleType === '3_wheeler' ? '3-Wheeler Secured Van' : 'Express 2-Wheeler',
          vehicleType: est.vehicleType,
          etaLabel: '2 - 4 Hours (Today)',
          baseCostRupees: est.estimatedCost + Math.round(extra * 0.5),
          maxWeightKg: 35,
          rating: 4.9,
          onTimePercent: 97,
          insuredUpToRupees: 25000,
          coverageSummary: `Direct studio pickup & doorstep delivery in ${creatorCity}`,
          recommended: true
        },
        {
          id: 'partner-borzo',
          name: 'Borzo',
          displayName: 'Borzo Instant Courier',
          mode: 'same_day_hyperlocal',
          serviceLevel: 'Priority Direct (60-120 Mins)',
          vehicleType: '2_wheeler_bike',
          etaLabel: '60 - 120 Minutes',
          baseCostRupees: 95 + Math.round(extra * 0.6),
          maxWeightKg: 12,
          rating: 4.8,
          onTimePercent: 96,
          insuredUpToRupees: 20000,
          coverageSummary: 'Dedicated point-to-point artisan pickup'
        },
        {
          id: 'partner-shadowfax',
          name: 'Shadowfax',
          displayName: 'Shadowfax Flash Parcel',
          mode: 'same_day_hyperlocal',
          serviceLevel: 'Insured City Same-Day',
          vehicleType: '2_wheeler_bike',
          etaLabel: '3 - 5 Hours (Today)',
          baseCostRupees: 68 + Math.round(extra * 0.5),
          maxWeightKg: 20,
          rating: 4.8,
          onTimePercent: 95,
          insuredUpToRupees: 20000,
          coverageSummary: 'Tamper-proof metro express dispatch'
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
        baseCostRupees: 185 + extra * 2,
        maxWeightKg: 35,
        rating: 4.9,
        onTimePercent: 98,
        insuredUpToRupees: 50000,
        coverageSummary: 'Priority air linehaul with fragile hub custody',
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
        baseCostRupees: 145 + extra,
        maxWeightKg: 35,
        rating: 4.8,
        onTimePercent: 96,
        insuredUpToRupees: 50000,
        coverageSummary: 'Pan-India express sortation & OTP doorstep delivery'
      },
      {
        id: 'partner-shiprocket',
        name: 'Shiprocket',
        displayName: 'Shiprocket Multi-Carrier Direct',
        mode: 'intercity_courier',
        serviceLevel: 'Smart Courier Routing',
        vehicleType: 'express_air',
        etaLabel: '2 - 4 Business Days',
        baseCostRupees: 130 + extra,
        maxWeightKg: 30,
        rating: 4.8,
        onTimePercent: 95,
        insuredUpToRupees: 35000,
        coverageSummary: 'Automated studio pickup & waybill routing'
      },
      {
        id: 'partner-dtdc',
        name: 'DTDC',
        displayName: 'DTDC Surface Express',
        mode: 'intercity_courier',
        serviceLevel: 'Insured Surface Linehaul',
        vehicleType: 'surface',
        etaLabel: '3 - 5 Business Days',
        baseCostRupees: 105 + extra,
        maxWeightKg: 50,
        rating: 4.7,
        onTimePercent: 94,
        insuredUpToRupees: 25000,
        coverageSummary: 'Oversized handcrafted goods surface express'
      }
    ]
  };
};

export const createDispatchedLogisticsRecord = (
  creatorCity: string = '',
  customerCity: string = '',
  category?: Version1Category,
  chosenPartner?: string
): NonNullable<CustomRequest['deliveryLogistics']> => {
  const estimate = calculateLogisticsEstimate(creatorCity, customerCity, category);
  const now = new Date();
  const nowIso = now.toISOString();
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const randArr = new Uint32Array(3);
  crypto.getRandomValues(randArr);
  const pickupOtp = String(1000 + (randArr[0] % 9000));
  const randomOtp = String(1000 + (randArr[1] % 9000));
  const prefix = estimate.isSameCity ? 'NVL-HYP' : estimate.isInternational ? 'NVL-INTL' : 'NVL-EXP';
  const randomAWB = `${prefix}-${100000 + (randArr[2] % 900000)}`;
  const partnerName = (chosenPartner as DeliveryPartnerName) || estimate.partner;

  return {
    shipmentId: `SHP-${Date.now()}`,
    mode: estimate.mode,
    partner: partnerName,
    serviceLevel: estimate.deliveryPromiseText,
    vehicleType: estimate.vehicleType,
    trackingNumber: randomAWB,
    dispatchedAt: `Booked Today at ${timeString}`,
    pickupScheduledAt: estimate.isSameCity ? `Today · ${timeString}` : 'Today 2:00 PM – 6:00 PM Window',
    estimatedDeliveryTime: estimate.isSameCity ? 'Today by 8:00 PM' : estimate.estimatedHoursOrDays,
    estimatedCost: estimate.estimatedCost,
    isSameCity: estimate.isSameCity,
    senderCity: creatorCity,
    recipientCity: customerCity,
    pickupOtp,
    pickupVerified: false,
    deliveryVerified: false,
    currentStatus: 'partner_assigned',
    liveLocation: {
      lat: 19.076,
      lng: 72.877,
      address: `${partnerName} Partner assigned · Heading to ${creatorCity || 'studio'}`,
      lastUpdated: nowIso,
      progressPercent: 22
    },
    checkpoints: [
      {
        id: `chk_${Date.now()}_1`,
        status: 'partner_assigned',
        title: `Delivery Partner Assigned · ${partnerName}`,
        description: `Airway Bill ${randomAWB} issued. Partner assigned for studio pickup.`,
        location: `${creatorCity || 'Creator Studio'}`,
        timestamp: nowIso,
        actorRole: 'partner',
        actorName: partnerName
      }
    ],
    otpForDelivery: randomOtp
  };
};
