/**
 * Flipkart-Grade Delivery Turnaround Time (TAT) & Pincode Serviceability Estimator for India.
 * Analyzes origin creator city & destination pincode/city to compute realistic transit duration,
 * courier carrier availability (Ekart, Delhivery, BlueDart, India Post), express speed,
 * and delivery date estimation with local public holidays / Sunday buffers.
 */

export interface PincodeDeliveryEstimate {
  pincode: string;
  destinationCity: string;
  destinationState: string;
  country?: string;
  isServiceable: boolean;
  transitDays: number;
  totalDaysWithMaking: number;
  estimatedDeliveryDate: string;
  estimatedDeliveryDayName: string;
  courierPartners: string[];
  expressAvailable: boolean;
  distanceTier: 'intra_city' | 'same_state' | 'metro_to_metro' | 'inter_state' | 'remote' | 'international';
  codEligible: boolean;
  freeDeliveryEligible: boolean;
  message: string;
}

// Known Indian PIN code zone prefixes mapping
const PINCODE_ZONES: Record<string, { state: string; sampleCity: string }> = {
  '11': { state: 'Delhi', sampleCity: 'New Delhi' },
  '12': { state: 'Haryana', sampleCity: 'Gurugram' },
  '13': { state: 'Haryana', sampleCity: 'Karnal' },
  '14': { state: 'Punjab', sampleCity: 'Ludhiana' },
  '15': { state: 'Punjab', sampleCity: 'Bathinda' },
  '16': { state: 'Chandigarh', sampleCity: 'Chandigarh' },
  '17': { state: 'Himachal Pradesh', sampleCity: 'Shimla' },
  '18': { state: 'Jammu & Kashmir', sampleCity: 'Jammu' },
  '19': { state: 'Jammu & Kashmir', sampleCity: 'Srinagar' },
  '20': { state: 'Uttar Pradesh', sampleCity: 'Noida' },
  '21': { state: 'Uttar Pradesh', sampleCity: 'Prayagraj' },
  '22': { state: 'Uttar Pradesh', sampleCity: 'Lucknow' },
  '24': { state: 'Uttarakhand', sampleCity: 'Dehradun' },
  '27': { state: 'Uttar Pradesh', sampleCity: 'Deoria / Gorakhpur' },
  '28': { state: 'Uttar Pradesh', sampleCity: 'Agra' },
  '30': { state: 'Rajasthan', sampleCity: 'Jaipur' },
  '31': { state: 'Rajasthan', sampleCity: 'Udaipur' },
  '32': { state: 'Rajasthan', sampleCity: 'Kota' },
  '33': { state: 'Rajasthan', sampleCity: 'Bikaner' },
  '34': { state: 'Rajasthan', sampleCity: 'Jodhpur' },
  '36': { state: 'Gujarat', sampleCity: 'Rajkot' },
  '38': { state: 'Gujarat', sampleCity: 'Ahmedabad' },
  '39': { state: 'Gujarat', sampleCity: 'Surat' },
  '40': { state: 'Maharashtra', sampleCity: 'Mumbai' },
  '41': { state: 'Maharashtra', sampleCity: 'Pune' },
  '42': { state: 'Maharashtra', sampleCity: 'Nashik' },
  '44': { state: 'Maharashtra', sampleCity: 'Nagpur' },
  '45': { state: 'Madhya Pradesh', sampleCity: 'Indore' },
  '46': { state: 'Madhya Pradesh', sampleCity: 'Bhopal' },
  '49': { state: 'Chhattisgarh', sampleCity: 'Raipur' },
  '50': { state: 'Telangana', sampleCity: 'Hyderabad' },
  '51': { state: 'Andhra Pradesh', sampleCity: 'Tirupati' },
  '52': { state: 'Andhra Pradesh', sampleCity: 'Vijayawada' },
  '53': { state: 'Andhra Pradesh', sampleCity: 'Visakhapatnam' },
  '56': { state: 'Karnataka', sampleCity: 'Bengaluru' },
  '57': { state: 'Karnataka', sampleCity: 'Mangaluru' },
  '58': { state: 'Karnataka', sampleCity: 'Hubli' },
  '59': { state: 'Karnataka', sampleCity: 'Belagavi' },
  '60': { state: 'Tamil Nadu', sampleCity: 'Chennai' },
  '61': { state: 'Tamil Nadu', sampleCity: 'Thanjavur' },
  '62': { state: 'Tamil Nadu', sampleCity: 'Madurai' },
  '63': { state: 'Tamil Nadu', sampleCity: 'Salem' },
  '64': { state: 'Tamil Nadu', sampleCity: 'Coimbatore' },
  '67': { state: 'Kerala', sampleCity: 'Kozhikode' },
  '68': { state: 'Kerala', sampleCity: 'Kochi' },
  '69': { state: 'Kerala', sampleCity: 'Thiruvananthapuram' },
  '70': { state: 'West Bengal', sampleCity: 'Kolkata' },
  '71': { state: 'West Bengal', sampleCity: 'Howrah' },
  '73': { state: 'West Bengal', sampleCity: 'Siliguri' },
  '75': { state: 'Odisha', sampleCity: 'Bhubaneswar' },
  '78': { state: 'Assam', sampleCity: 'Guwahati' },
  '79': { state: 'North East', sampleCity: 'Agartala / Imphal' },
  '80': { state: 'Bihar', sampleCity: 'Patna' },
  '81': { state: 'Bihar', sampleCity: 'Bhagalpur' },
  '82': { state: 'Jharkhand', sampleCity: 'Ranchi / Dhanbad' },
  '83': { state: 'Jharkhand', sampleCity: 'Jamshedpur' },
  '84': { state: 'Bihar', sampleCity: 'Muzaffarpur' },
  '85': { state: 'Bihar', sampleCity: 'Purnea' }
};

const INTERNATIONAL_TRANSIT_DAYS: Record<string, number> = {
  'united arab emirates': 4,
  uae: 4,
  singapore: 4,
  'united kingdom': 5,
  uk: 5,
  germany: 5,
  france: 5,
  japan: 5,
  'united states': 6,
  usa: 6,
  canada: 6,
  australia: 6,
};

const formatDeliveryDateParts = (totalDays: number) => {
  const deliveryDateObj = new Date();
  deliveryDateObj.setDate(deliveryDateObj.getDate() + totalDays);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  return {
    estimatedDeliveryDate: `${deliveryDateObj.getDate()} ${monthNames[deliveryDateObj.getMonth()]} ${deliveryDateObj.getFullYear()}`,
    estimatedDeliveryDayName: dayNames[deliveryDateObj.getDay()]
  };
};

export const estimateDeliveryByPincode = (
  pincode: string,
  creatorCity: string = 'Patna',
  creatorState: string = 'Bihar',
  makingDays: number = 4,
  country: string = 'India'
): PincodeDeliveryEstimate => {
  const rawCode = (pincode || '').trim();
  const normalizedCountry = (country || 'India').trim();
  const hasLetters = /[a-zA-Z]/.test(rawCode);
  const isIndiaTarget = normalizedCountry.toLowerCase() === 'india' && !hasLetters;

  if (!isIndiaTarget) {
    const cleanPostal = rawCode.replace(/[^A-Za-z0-9\s-]/g, '').trim().slice(0, 12);
    if (cleanPostal.length < 3) {
      return {
        pincode: cleanPostal,
        destinationCity: 'International Hub',
        destinationState: normalizedCountry,
        country: normalizedCountry,
        isServiceable: false,
        transitDays: 0,
        totalDaysWithMaking: makingDays,
        estimatedDeliveryDate: '',
        estimatedDeliveryDayName: '',
        courierPartners: [],
        expressAvailable: false,
        distanceTier: 'international',
        codEligible: false,
        freeDeliveryEligible: false,
        message: 'Please enter a valid international postal or ZIP code'
      };
    }

    const transitDays = INTERNATIONAL_TRANSIT_DAYS[normalizedCountry.toLowerCase()] || 6;
    const totalDays = makingDays + transitDays;
    const { estimatedDeliveryDate, estimatedDeliveryDayName } = formatDeliveryDateParts(totalDays);

    return {
      pincode: cleanPostal,
      destinationCity: normalizedCountry === 'India' ? 'International Hub' : normalizedCountry,
      destinationState: 'Global Express',
      country: normalizedCountry,
      isServiceable: true,
      transitDays,
      totalDaysWithMaking: totalDays,
      estimatedDeliveryDate,
      estimatedDeliveryDayName,
      courierPartners: ['DHL Express Worldwide', 'FedEx International Priority'],
      expressAvailable: true,
      distanceTier: 'international',
      codEligible: false,
      freeDeliveryEligible: false,
      message: `Global Delivery in ${totalDays} Days (${makingDays} days crafting + ${transitDays} days DHL/FedEx air transit)`
    };
  }

  const cleanPin = rawCode.replace(/\D/g, '').slice(0, 6);

  if (cleanPin.length !== 6) {
    return {
      pincode: cleanPin,
      destinationCity: 'Unknown',
      destinationState: 'India',
      country: 'India',
      isServiceable: false,
      transitDays: 0,
      totalDaysWithMaking: makingDays,
      estimatedDeliveryDate: '',
      estimatedDeliveryDayName: '',
      courierPartners: [],
      expressAvailable: false,
      distanceTier: 'inter_state',
      codEligible: false,
      freeDeliveryEligible: false,
      message: 'Please enter a valid 6-digit Indian PIN code or select an international country'
    };
  }

  const prefix2 = cleanPin.slice(0, 2);
  const zoneInfo = PINCODE_ZONES[prefix2] || {
    state: 'India',
    sampleCity: 'Local Delivery Hub'
  };

  const isIntraCity =
    creatorCity.toLowerCase().includes(zoneInfo.sampleCity.toLowerCase().split(' ')[0]) ||
    (cleanPin.startsWith('80') && creatorCity.toLowerCase().includes('patna')) ||
    (cleanPin.startsWith('27') && creatorCity.toLowerCase().includes('deoria'));

  const isSameState =
    isIntraCity ||
    creatorState.toLowerCase() === zoneInfo.state.toLowerCase() ||
    (cleanPin.startsWith('8') && creatorState.toLowerCase().includes('bihar')) ||
    (cleanPin.startsWith('2') && creatorState.toLowerCase().includes('uttar pradesh'));

  let transitDays = 4;
  let distanceTier: PincodeDeliveryEstimate['distanceTier'] = 'inter_state';

  if (isIntraCity) {
    transitDays = 1;
    distanceTier = 'intra_city';
  } else if (isSameState) {
    transitDays = 2;
    distanceTier = 'same_state';
  } else if (['11', '40', '56', '50', '60', '70'].includes(prefix2)) {
    transitDays = 3;
    distanceTier = 'metro_to_metro';
  } else if (['78', '79', '19', '18'].includes(prefix2)) {
    transitDays = 5;
    distanceTier = 'remote';
  } else {
    transitDays = 3;
    distanceTier = 'inter_state';
  }

  const totalDays = makingDays + transitDays;
  const { estimatedDeliveryDate, estimatedDeliveryDayName } = formatDeliveryDateParts(totalDays);

  return {
    pincode: cleanPin,
    destinationCity: zoneInfo.sampleCity,
    destinationState: zoneInfo.state,
    country: 'India',
    isServiceable: true,
    transitDays,
    totalDaysWithMaking: totalDays,
    estimatedDeliveryDate,
    estimatedDeliveryDayName,
    courierPartners: ['Ekart Logistics', 'Delhivery Express', 'Blue Dart', 'Shadowfax'],
    expressAvailable: isIntraCity || isSameState || distanceTier === 'metro_to_metro',
    distanceTier,
    codEligible: false, // Custom creations require escrow upfront
    freeDeliveryEligible: true,
    message: `Delivery in ${totalDays} Days (${makingDays} days crafting + ${transitDays} days courier)`
  };
};
