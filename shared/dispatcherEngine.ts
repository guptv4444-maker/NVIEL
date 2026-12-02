import {
  CustomRequest,
  CreatorProfile,
  CreatorBid,
  CreatorType,
  RadiusStage
} from '../src/types';

export interface IndianCityCentroid {
  city: string;
  state: string;
  lat: number;
  lng: number;
  pincode: string;
}

export const INDIAN_CITY_CENTROIDS: IndianCityCentroid[] = [
  // Bihar
  { city: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376, pincode: '800001' },
  { city: 'Gaya', state: 'Bihar', lat: 24.7914, lng: 85.0002, pincode: '823001' },
  { city: 'Muzaffarpur', state: 'Bihar', lat: 26.1209, lng: 85.3647, pincode: '842001' },
  { city: 'Bhagalpur', state: 'Bihar', lat: 25.2425, lng: 86.9842, pincode: '812001' },
  { city: 'Darbhanga', state: 'Bihar', lat: 26.1542, lng: 85.8918, pincode: '846004' },
  { city: 'Purnea', state: 'Bihar', lat: 25.7771, lng: 87.4753, pincode: '854301' },
  { city: 'Begusarai', state: 'Bihar', lat: 25.4182, lng: 86.1272, pincode: '851101' },
  { city: 'Arrah', state: 'Bihar', lat: 25.556, lng: 84.6603, pincode: '802301' },
  { city: 'Samastipur', state: 'Bihar', lat: 25.8628, lng: 85.7811, pincode: '848101' },
  { city: 'Hajipur', state: 'Bihar', lat: 25.6858, lng: 85.2146, pincode: '844101' },
  { city: 'Siwan', state: 'Bihar', lat: 26.2196, lng: 84.3567, pincode: '841226' },
  { city: 'Chhapra', state: 'Bihar', lat: 25.7796, lng: 84.7499, pincode: '841301' },

  // Maharashtra
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777, pincode: '400001' },
  { city: 'Thane', state: 'Maharashtra', lat: 19.2183, lng: 72.9781, pincode: '400601' },
  { city: 'Navi Mumbai', state: 'Maharashtra', lat: 19.033, lng: 73.0297, pincode: '400703' },
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, pincode: '411001' },
  { city: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898, pincode: '422001' },
  { city: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882, pincode: '440001' },
  { city: 'Aurangabad', state: 'Maharashtra', lat: 19.8762, lng: 75.3433, pincode: '431001' },
  { city: 'Kolhapur', state: 'Maharashtra', lat: 16.705, lng: 74.2433, pincode: '416001' },
  { city: 'Solapur', state: 'Maharashtra', lat: 17.6599, lng: 75.9064, pincode: '413001' },

  // Delhi NCR
  { city: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209, pincode: '110001' },
  { city: 'Delhi', state: 'Delhi', lat: 28.7041, lng: 77.1025, pincode: '110006' },
  { city: 'Noida', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.391, pincode: '201301' },
  { city: 'Greater Noida', state: 'Uttar Pradesh', lat: 28.4744, lng: 77.504, pincode: '201310' },
  { city: 'Ghaziabad', state: 'Uttar Pradesh', lat: 28.6692, lng: 77.4538, pincode: '201001' },
  { city: 'Gurugram', state: 'Haryana', lat: 28.4595, lng: 77.0266, pincode: '122001' },
  { city: 'Faridabad', state: 'Haryana', lat: 28.4089, lng: 77.3178, pincode: '121001' },

  // Uttar Pradesh
  { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462, pincode: '226001' },
  { city: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lng: 80.3319, pincode: '208001' },
  { city: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lng: 82.9739, pincode: '221001' },
  { city: 'Prayagraj', state: 'Uttar Pradesh', lat: 25.4358, lng: 81.8463, pincode: '211001' },
  { city: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081, pincode: '282001' },
  { city: 'Gorakhpur', state: 'Uttar Pradesh', lat: 26.7606, lng: 83.3732, pincode: '273001' },
  { city: 'Meerut', state: 'Uttar Pradesh', lat: 28.9845, lng: 77.7064, pincode: '250001' },
  { city: 'Moradabad', state: 'Uttar Pradesh', lat: 28.8386, lng: 78.7733, pincode: '244001' },
  { city: 'Aligarh', state: 'Uttar Pradesh', lat: 27.8974, lng: 78.088, pincode: '202001' },

  // Karnataka
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946, pincode: '560001' },
  { city: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394, pincode: '570001' },
  { city: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lng: 74.856, pincode: '575001' },
  { city: 'Hubli', state: 'Karnataka', lat: 15.3647, lng: 75.124, pincode: '580020' },

  // Tamil Nadu
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, pincode: '600001' },
  { city: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558, pincode: '641001' },
  { city: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198, pincode: '625001' },
  { city: 'Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7905, lng: 78.7047, pincode: '620001' },

  // Telangana & Andhra Pradesh
  { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867, pincode: '500001' },
  { city: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941, pincode: '506001' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, pincode: '530001' },
  { city: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648, pincode: '520001' },

  // West Bengal
  { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639, pincode: '700001' },
  { city: 'Howrah', state: 'West Bengal', lat: 22.5958, lng: 88.2636, pincode: '711101' },
  { city: 'Siliguri', state: 'West Bengal', lat: 26.7271, lng: 88.3953, pincode: '734001' },
  { city: 'Durgapur', state: 'West Bengal', lat: 23.5204, lng: 87.3119, pincode: '713201' },

  // Gujarat
  { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714, pincode: '380001' },
  { city: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311, pincode: '395001' },
  { city: 'Vadodara', state: 'Gujarat', lat: 22.3072, lng: 73.1812, pincode: '390001' },
  { city: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022, pincode: '360001' },

  // Rajasthan
  { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, pincode: '302001' },
  { city: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243, pincode: '342001' },
  { city: 'Udaipur', state: 'Rajasthan', lat: 24.5854, lng: 73.7125, pincode: '313001' },
  { city: 'Kota', state: 'Rajasthan', lat: 25.2138, lng: 75.8648, pincode: '324001' },

  // Madhya Pradesh
  { city: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577, pincode: '452001' },
  { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126, pincode: '462001' },
  { city: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lng: 78.1828, pincode: '474001' },
  { city: 'Jabalpur', state: 'Madhya Pradesh', lat: 23.1815, lng: 79.9864, pincode: '482001' },

  // Jharkhand
  { city: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lng: 85.3096, pincode: '834001' },
  { city: 'Jamshedpur', state: 'Jharkhand', lat: 22.8046, lng: 86.2029, pincode: '831001' },
  { city: 'Dhanbad', state: 'Jharkhand', lat: 23.7957, lng: 86.4304, pincode: '826001' },

  // Punjab / Chandigarh / Haryana / Uttarakhand / Himachal
  { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794, pincode: '160017' },
  { city: 'Ludhiana', state: 'Punjab', lat: 30.901, lng: 75.8573, pincode: '141001' },
  { city: 'Amritsar', state: 'Punjab', lat: 31.634, lng: 74.8723, pincode: '143001' },
  { city: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322, pincode: '248001' },
  { city: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734, pincode: '171001' },

  // Kerala / Goa / Odisha / Assam / Chhattisgarh / J&K
  { city: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673, pincode: '682001' },
  { city: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lng: 76.9366, pincode: '695001' },
  { city: 'Kozhikode', state: 'Kerala', lat: 11.2588, lng: 75.7804, pincode: '673001' },
  { city: 'Panaji', state: 'Goa', lat: 15.4909, lng: 73.8278, pincode: '403001' },
  { city: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245, pincode: '751001' },
  { city: 'Cuttack', state: 'Odisha', lat: 20.4625, lng: 85.8828, pincode: '753001' },
  { city: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362, pincode: '781001' },
  { city: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296, pincode: '492001' },
  { city: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.0837, lng: 74.7973, pincode: '190001' }
];

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  calicut: 'kozhikode',
  gurgaon: 'gurugram',
  allahabad: 'prayagraj',
  mysore: 'mysuru',
  mangalore: 'mangaluru',
  'new delhi': 'new delhi',
  delhi: 'delhi'
};

const STATE_ALIASES: Record<string, string> = {
  nct: 'delhi',
  'nct of delhi': 'delhi',
  'new delhi': 'delhi',
  orissa: 'odisha',
  pondicherry: 'puducherry',
  uttaranchal: 'uttarakhand',
  'jammu & kashmir': 'jammu and kashmir',
  'j&k': 'jammu and kashmir'
};

export const INDIAN_STATES_NORMALIZED = new Set<string>([
  'andhra pradesh',
  'arunachal pradesh',
  'assam',
  'bihar',
  'chhattisgarh',
  'goa',
  'gujarat',
  'haryana',
  'himachal pradesh',
  'jharkhand',
  'karnataka',
  'kerala',
  'madhya pradesh',
  'maharashtra',
  'manipur',
  'meghalaya',
  'mizoram',
  'nagaland',
  'odisha',
  'punjab',
  'rajasthan',
  'sikkim',
  'tamil nadu',
  'telangana',
  'tripura',
  'uttar pradesh',
  'uttarakhand',
  'west bengal',
  'delhi',
  'chandigarh',
  'puducherry',
  'jammu and kashmir',
  'ladakh',
  'andaman and nicobar islands',
  'dadra and nagar haveli and daman and diu',
  'lakshadweep'
]);

const CITY_TO_STATE_LOOKUP = new Map<string, string>();
const CITY_CENTROID_LOOKUP = new Map<string, IndianCityCentroid>();
for (const entry of INDIAN_CITY_CENTROIDS) {
  const normCity = entry.city.toLowerCase();
  CITY_TO_STATE_LOOKUP.set(normCity, entry.state.toLowerCase());
  CITY_CENTROID_LOOKUP.set(normCity, entry);
}

export function normalizeCityName(city?: string): string {
  const clean = (city || '').trim().toLowerCase();
  if (!clean) return '';
  return CITY_ALIASES[clean] || clean;
}

export function normalizeStateName(state?: string): string {
  const clean = (state || '').trim().toLowerCase();
  if (!clean) return '';
  return STATE_ALIASES[clean] || clean;
}

export function inferIndianState(city?: string, state?: string): string {
  const normState = normalizeStateName(state);
  if (normState && INDIAN_STATES_NORMALIZED.has(normState)) {
    return normState;
  }
  const normCity = normalizeCityName(city);
  if (normCity && CITY_TO_STATE_LOOKUP.has(normCity)) {
    return CITY_TO_STATE_LOOKUP.get(normCity)!;
  }
  return normState;
}

export function isIndiaCountry(country?: string): boolean {
  const norm = (country || '').trim().toLowerCase();
  if (!norm) return true; // Default domestic behavior when unspecified
  return norm === 'india' || norm === 'in' || norm === 'ind' || norm === 'bharat';
}

export function isWithinIndiaBoundingBox(lat?: number, lng?: number): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return false;
  }
  return lat >= 6.0 && lat <= 38.0 && lng >= 68.0 && lng <= 98.0;
}

/**
 * Strictly ensures creators eligible for NVIEL dispatch are India-based only.
 */
export function isIndiaBasedCreator(creator: CreatorProfile): boolean {
  if (!creator || creator.isAcceptingRequests === false) return false;

  const rawCountry = (creator.country || '').trim().toLowerCase();
  if (rawCountry && !isIndiaCountry(rawCountry)) {
    return false;
  }

  // If creator provided coordinates outside India and didn't explicitly certify India, reject
  if (
    typeof creator.latitude === 'number' &&
    typeof creator.longitude === 'number' &&
    !Number.isNaN(creator.latitude) &&
    !Number.isNaN(creator.longitude)
  ) {
    if (!isWithinIndiaBoundingBox(creator.latitude, creator.longitude)) {
      return false;
    }
    return true;
  }

  const normState = normalizeStateName(creator.state);
  const normCity = normalizeCityName(creator.city);

  if (normState && INDIAN_STATES_NORMALIZED.has(normState)) return true;
  if (normCity && CITY_TO_STATE_LOOKUP.has(normCity)) return true;
  if (rawCountry && isIndiaCountry(rawCountry)) return true;

  // Newly onboarded Indian studio/creator profiles without foreign country tags remain India-eligible
  return !rawCountry;
}

export function resolveIndianCoordinates(
  city?: string,
  state?: string,
  lat?: number,
  lng?: number
): { lat: number; lng: number; isEstimatedCentroid: boolean } | null {
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return { lat, lng, isEstimatedCentroid: false };
  }
  const normCity = normalizeCityName(city);
  if (normCity && CITY_CENTROID_LOOKUP.has(normCity)) {
    const c = CITY_CENTROID_LOOKUP.get(normCity)!;
    return { lat: c.lat, lng: c.lng, isEstimatedCentroid: true };
  }
  const normState = inferIndianState(city, state);
  if (normState) {
    const stateMatch = INDIAN_CITY_CENTROIDS.find((c) => c.state.toLowerCase() === normState);
    if (stateMatch) {
      return { lat: stateMatch.lat, lng: stateMatch.lng, isEstimatedCentroid: true };
    }
  }
  return null;
}

export function calculateGeodesicDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const STOP_WORDS = new Set([
  'with', 'from', 'that', 'this', 'your', 'have', 'need', 'want', 'make',
  'custom', 'personalized', 'handmade', 'crafted', 'india', 'order', 'item',
  'product', 'design', 'style', 'high', 'good', 'best', 'size', 'color', 'sure'
]);

const CRAFT_SYNONYM_CLUSTERS: Record<string, string[]> = {
  clothing: ['clothing', 'shirt', 't-shirt', 'tshirt', 'hoodie', 'jacket', 'denim', 'embroidery', 'kurta', 'apparel', 'garment', 'handpainted', 'fabric', 'textile', 'fashion'],
  leather: ['leather', 'wallet', 'bag', 'tote', 'satchel', 'messenger', 'belt', 'briefcase', 'saddle', 'full-grain', 'hide', 'stitching'],
  crochet: ['crochet', 'knit', 'knitted', 'wool', 'yarn', 'macrame', 'amigurumi', 'plushie', 'cardigan', 'blanket', 'handloomed', 'woven'],
  pottery: ['pottery', 'ceramic', 'ceramics', 'clay', 'terracotta', 'stoneware', 'mug', 'vase', 'wheel', 'glaze', 'kiln', 'porcelain'],
  painting: ['painting', 'paintings', 'portrait', 'portraits', 'canvas', 'oil', 'acrylic', 'watercolor', 'wall art', 'mural', 'artwork', 'fine art'],
  sketch: ['sketch', 'sketches', 'drawing', 'charcoal', 'pencil', 'graphite', 'portrait', 'illustration', 'caricature'],
  resin: ['resin', 'epoxy', 'ocean', 'coaster', 'clock', 'geode', 'preserved', 'floral', 'keychain', 'tray'],
  woodcraft: ['wood', 'wooden', 'woodcraft', 'furniture', 'walnut', 'teak', 'oak', 'carved', 'carving', 'engraved', 'table', 'shelf', 'nameplate'],
  jewelry: ['jewelry', 'jewellery', 'silver', 'brass', 'ring', 'necklace', 'earring', 'pendant', 'beaded', 'terracotta', 'kundan'],
  phonecase: ['phone', 'case', 'cases', 'cover', 'iphone', 'samsung', 'mobile'],
  gifting: ['gift', 'gifting', 'hamper', 'hampers', 'corporate', 'keepsake', 'wedding', 'anniversary', 'birthday', 'memory', 'box', 'engraving']
};

function tokenizeTerms(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

const CLUSTER_REGEX_MAP: Record<string, RegExp[]> = Object.fromEntries(
  Object.entries(CRAFT_SYNONYM_CLUSTERS).map(([cluster, terms]) => [
    cluster,
    terms.map((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'))
  ])
);

function getCraftClustersForText(text: string): Set<string> {
  const normalized = (text || '').toLowerCase();
  const clusters = new Set<string>();
  for (const [cluster, regexes] of Object.entries(CLUSTER_REGEX_MAP)) {
    if (regexes.some((rx) => rx.test(normalized))) {
      clusters.add(cluster);
    }
  }
  return clusters;
}

export interface CreatorMatchEvaluation {
  creator: CreatorProfile;
  tier: RadiusStage;
  isHyperlocalNearby: boolean;
  distanceKm: number | null;
  skillMatchScore: number;
  hasSkillOrCategoryFit: boolean;
  matchedSkills: string[];
  matchReason: string;
  hasBookedSlot: boolean;
  bookedSlotLabel: string;
  matchedGigTitle?: string;
}

export interface DispatchCascadePlan {
  isInternationalOrder: boolean;
  customerCountry: string;
  customerCity: string;
  customerState: string;
  activeStage: RadiusStage;
  stageBreakdown: {
    nearby: number;
    sameCity: number;
    nearbyCities: number;
    state: number;
    allIndia: number;
  };
  rankedCandidates: CreatorMatchEvaluation[];
}

export function evaluateCreatorForRequest(
  request: CustomRequest,
  creator: CreatorProfile,
  isInternationalOrder: boolean
): CreatorMatchEvaluation {
  const targetCategory = (request.category || '').trim().toLowerCase();
  const targetSubCategory = (request.subCategory || '').trim().toLowerCase();
  const targetSlotNorm = (request.targetHourSlot || '').trim().toLowerCase();

  const requestCorpus = [
    request.category,
    request.subCategory,
    request.title,
    request.rawDescription,
    request.requestedSize,
    request.requestedColor,
    ...(request.aiSpecs?.keyDetails || []),
    ...(request.aiSpecs?.suggestedTags || [])
  ]
    .filter(Boolean)
    .join(' ');

  const requestTokens = Array.from(
    new Set(
      tokenizeTerms(requestCorpus.replace(/-/g, ' '))
    )
  );
  const requestTokenSet = new Set(requestTokens);
  const requestClusters = getCraftClustersForText(requestCorpus);

  const creatorCategories = (creator.categories || []).map((c) => c.toLowerCase());
  const creatorPortfolioText = (creator.portfolio || [])
    .map((p) => `${p.title || ''} ${p.category || ''}`)
    .join(' ')
    .toLowerCase();
  const activeGigs = (creator.gigs || []).filter((g) => g.active);
  const creatorCorpus = [
    creator.skillCategory || '',
    creator.bio || '',
    creatorCategories.join(' '),
    (creator.skills || []).join(' '),
    creatorPortfolioText,
    activeGigs.map((g) => `${g.title} ${g.category} ${g.subCategory || ''} ${g.description || ''}`).join(' ')
  ]
    .join(' ')
    .toLowerCase();

  const creatorTokenSet = new Set(tokenizeTerms(creatorCorpus.replace(/-/g, ' ')));
  const creatorClusters = getCraftClustersForText(creatorCorpus);

  // 1. Category Match (0 - 35)
  let categoryScore = 0;
  const exactCategoryMatch = creatorCategories.some(
    (cat) => cat === targetCategory || (targetCategory && (cat.includes(targetCategory) || targetCategory.includes(cat)))
  );
  const gigCategoryMatch = activeGigs.some(
    (g) =>
      g.category?.toLowerCase() === targetCategory ||
      (targetCategory && g.title?.toLowerCase().includes(targetCategory)) ||
      (targetSubCategory && g.subCategory?.toLowerCase().includes(targetSubCategory))
  );

  if (exactCategoryMatch) categoryScore += 28;
  if (gigCategoryMatch) categoryScore += 10;
  categoryScore = Math.min(35, categoryScore);

  // 2. Skill & Product Keyword Overlap (0 - 30)
  const matchedSkillsSet = new Set<string>();
  let keywordHits = 0;
  const requestLower = requestCorpus.toLowerCase();

  for (const rawSkill of creator.skills || []) {
    const sLow = rawSkill.toLowerCase().trim();
    const skillPhraseRegex = new RegExp(`\\b${sLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const skillWords = tokenizeTerms(sLow.replace(/-/g, ' '));
    const hasWordMatch = skillWords.some((sw) =>
      requestTokenSet.has(sw) ||
      (sw.length >= 5 && requestTokens.some((rt) => rt.startsWith(sw) || sw.startsWith(rt)))
    );

    if (skillPhraseRegex.test(requestLower) || hasWordMatch) {
      matchedSkillsSet.add(rawSkill);
      keywordHits += 2;
    }
  }

  for (const tok of requestTokens) {
    if (creatorTokenSet.has(tok)) {
      keywordHits += 1;
    }
  }

  let clusterOverlap = 0;
  for (const cl of requestClusters) {
    if (creatorClusters.has(cl)) {
      clusterOverlap += 1;
    }
  }

  const keywordScore = Math.min(30, keywordHits * 4 + clusterOverlap * 8);
  const hasSkillOrCategoryFit = exactCategoryMatch || gigCategoryMatch || matchedSkillsSet.size > 0 || clusterOverlap > 0;

  // 3. Creator Type Fit (Individual Artist vs Small Business) + International Export Fit (0 - 20)
  let typeAndScaleScore = 0;
  const explicitPref =
    request.preferredCreatorType && request.preferredCreatorType !== 'any'
      ? request.preferredCreatorType
      : request.currentAssignedCreatorType;

  const qty = Number(request.quantity) || 1;
  const budget = Number(request.budgetMax) || 0;
  const isBulkOrCorporate =
    qty >= 4 ||
    budget >= 15000 ||
    /\b(bulk|wholesale|corporate|event|wedding favors|company|branding|logo|batch|uniform|team|set of [5-9]|\d{2,} pieces)\b/i.test(
      requestCorpus
    );
  const isOneOfOneArtisan =
    qty <= 2 &&
    /\b(portrait|sketch|charcoal|watercolor|oil painting|handpainted|hand-painted|crochet|amigurumi|calligraphy|one of a kind|bespoke)\b/i.test(
      requestCorpus
    );

  if (explicitPref) {
    typeAndScaleScore += creator.creatorType === explicitPref ? 15 : 0;
  } else if (isBulkOrCorporate) {
    typeAndScaleScore += creator.creatorType === 'small_business' ? 14 : 6;
  } else if (isOneOfOneArtisan) {
    typeAndScaleScore += creator.creatorType === 'individual_artist' ? 14 : 8;
  } else {
    typeAndScaleScore += 10;
  }

  const shippingNorm = (creator.shippingScope || '').toLowerCase();
  const supportsExport = Boolean(
    creator.internationalShipping ||
      shippingNorm.includes('international') ||
      shippingNorm.includes('worldwide') ||
      shippingNorm.includes('global') ||
      shippingNorm.includes('export')
  );
  if (isInternationalOrder) {
    typeAndScaleScore += supportsExport ? 8 : 3;
  }

  typeAndScaleScore = Math.min(20, typeAndScaleScore);

  // 4. Booked Gig Slot + Budget Fit (0 - 8)
  const matchingGig =
    activeGigs.find(
      (g) =>
        g.category?.toLowerCase() === targetCategory ||
        (targetSlotNorm && g.hourSlotLabel?.toLowerCase().includes(targetSlotNorm))
    ) || activeGigs[0];
  const hasBookedSlot = Boolean(matchingGig);
  let readinessScore = hasBookedSlot ? 5 : 0;
  if (budget > 0 && (!creator.startingPrice || creator.startingPrice <= budget * 1.15)) {
    readinessScore += 3;
  }

  // 5. Quality, Verification & Track Record (0 - 7)
  const ratingBonus = Math.min(4, Math.max(0, ((creator.rating || 4.5) - 3) * 2));
  const verifiedBonus = creator.verified ? 2 : 0;
  const orderBonus = (creator.completedOrders || 0) > 0 ? 1 : 0;
  const qualityScore = Math.min(7, ratingBonus + verifiedBonus + orderBonus);

  const skillMatchScore = Math.min(
    100,
    Math.round(categoryScore + keywordScore + typeAndScaleScore + readinessScore + qualityScore)
  );

  // Geographic Distance & Cascade Stage (Domestic India vs International Buyer)
  let distanceKm: number | null = null;
  let tier: RadiusStage = 'all_india';
  let isHyperlocalNearby = false;

  if (!isInternationalOrder) {
    const custCoords = resolveIndianCoordinates(
      request.customerCity,
      request.customerState,
      request.customerLatitude,
      request.customerLongitude
    );
    const creatorCoords = resolveIndianCoordinates(
      creator.city,
      creator.state,
      creator.latitude,
      creator.longitude
    );

    if (custCoords && creatorCoords) {
      distanceKm = calculateGeodesicDistanceKm(
        custCoords.lat,
        custCoords.lng,
        creatorCoords.lat,
        creatorCoords.lng
      );
    }

    const reqCityNorm = normalizeCityName(request.customerCity);
    const creatorCityNorm = normalizeCityName(creator.city);
    const reqStateNorm = inferIndianState(request.customerCity, request.customerState);
    const creatorStateNorm = inferIndianState(creator.city, creator.state);

    const sameCityName = Boolean(reqCityNorm && creatorCityNorm && reqCityNorm === creatorCityNorm);
    const withinNearbyRadius = distanceKm !== null && distanceKm <= 50;
    const withinRegionalCities = distanceKm !== null && distanceKm <= 200;
    const sameStateName = Boolean(reqStateNorm && creatorStateNorm && reqStateNorm === creatorStateNorm);

    if (withinNearbyRadius || sameCityName) {
      tier = 'same_city';
      isHyperlocalNearby = Boolean(distanceKm !== null && distanceKm <= 35);
    } else if (withinRegionalCities) {
      tier = 'nearby_cities';
    } else if (sameStateName) {
      tier = 'state';
    } else {
      tier = 'all_india';
    }
  } else {
    tier = 'all_india';
  }

  const matchedSkills =
    matchedSkillsSet.size > 0
      ? Array.from(matchedSkillsSet).slice(0, 4)
      : exactCategoryMatch
      ? [request.category]
      : (creator.skills || []).slice(0, 3);

  const bookedSlotLabel = matchingGig?.hourSlotLabel || request.targetHourSlot || '2:00 PM - 3:00 PM';
  const typeLabel = creator.creatorType === 'small_business' ? 'Small Business Studio' : 'Independent Artist';

  let matchReason = '';
  if (isInternationalOrder) {
    matchReason = `International Order -> India ${typeLabel} in ${creator.city}, ${creator.state} (${skillMatchScore}% skill fit)`;
  } else if (tier === 'same_city') {
    matchReason =
      distanceKm !== null
        ? `${isHyperlocalNearby ? 'Nearby GPS' : 'Same City'} (${distanceKm} km) • ${typeLabel} (${skillMatchScore}% skill fit)`
        : `Same City (${creator.city}) • ${typeLabel} (${skillMatchScore}% skill fit)`;
  } else if (tier === 'nearby_cities') {
    matchReason = `Nearby City (${creator.city}${distanceKm !== null ? `, ${distanceKm} km` : ''}) • ${skillMatchScore}% skill fit`;
  } else if (tier === 'state') {
    matchReason = `State Level (${creator.city}, ${creator.state}) • ${skillMatchScore}% skill fit`;
  } else {
    matchReason = `Pan-India Specialist (${creator.city}, ${creator.state}) • ${skillMatchScore}% skill fit`;
  }

  return {
    creator,
    tier,
    isHyperlocalNearby,
    distanceKm,
    skillMatchScore,
    hasSkillOrCategoryFit,
    matchedSkills,
    matchReason,
    hasBookedSlot,
    bookedSlotLabel,
    matchedGigTitle: matchingGig?.title
  };
}

const STAGE_ORDER: Record<RadiusStage, number> = {
  same_city: 0,
  nearby_cities: 1,
  state: 2,
  all_india: 3
};

export function buildDispatchCascadePlan(
  request: CustomRequest,
  allCreators: CreatorProfile[],
  excludeCreatorIds: string[] = []
): DispatchCascadePlan {
  const excludedSet = new Set(
    [...(request.declinedByCreatorIds || []), ...excludeCreatorIds].filter(Boolean)
  );
  const customerCountry = (request.customerCountry || '').trim() || 'India';
  const isInternationalOrder =
    request.isInternationalOrder === true || !isIndiaCountry(customerCountry);

  // Strictly India-based creators only
  const eligibleIndianCreators = allCreators.filter(
    (c) => isIndiaBasedCreator(c) && !excludedSet.has(c.id)
  );

  // Evaluate every eligible Indian creator
  const evaluations = eligibleIndianCreators.map((c) =>
    evaluateCreatorForRequest(request, c, isInternationalOrder)
  );

  const stageBreakdown = {
    nearby: evaluations.filter((e) => e.isHyperlocalNearby).length,
    sameCity: evaluations.filter((e) => e.tier === 'same_city').length,
    nearbyCities: evaluations.filter((e) => e.tier === 'nearby_cities').length,
    state: evaluations.filter((e) => e.tier === 'state').length,
    allIndia: evaluations.length
  };

  const sortInsideBucket = (a: CreatorMatchEvaluation, b: CreatorMatchEvaluation): number => {
    // 1. Direct target creator (if not excluded) always leads if explicitly set for direct orders
    if (request.currentAssignedCreatorId && !excludedSet.has(request.currentAssignedCreatorId)) {
      if (a.creator.id === request.currentAssignedCreatorId) return -1;
      if (b.creator.id === request.currentAssignedCreatorId) return 1;
    }

    if (isInternationalOrder) {
      // International orders route directly to highest skill match + export readiness across India
      if (a.hasSkillOrCategoryFit !== b.hasSkillOrCategoryFit) {
        return a.hasSkillOrCategoryFit ? -1 : 1;
      }
      if (Math.abs(a.skillMatchScore - b.skillMatchScore) >= 3) {
        return b.skillMatchScore - a.skillMatchScore;
      }
      return (b.creator.rating || 0) - (a.creator.rating || 0);
    }

    // Domestic Indian order:
    // Priority A: Skill-matched creators strictly cascade Nearby -> Same City -> Nearby Cities -> State -> All-India
    if (a.hasSkillOrCategoryFit !== b.hasSkillOrCategoryFit) {
      return a.hasSkillOrCategoryFit ? -1 : 1;
    }

    const stageDiff = STAGE_ORDER[a.tier] - STAGE_ORDER[b.tier];
    if (stageDiff !== 0) return stageDiff;

    // Inside Stage 1 ('same_city'), hyperlocal nearby GPS <= 35km leads
    if (a.tier === 'same_city' && a.isHyperlocalNearby !== b.isHyperlocalNearby) {
      return a.isHyperlocalNearby ? -1 : 1;
    }

    // Inside the same geographic tier, prioritize significantly better skill match first
    if (Math.abs(a.skillMatchScore - b.skillMatchScore) >= 8) {
      return b.skillMatchScore - a.skillMatchScore;
    }

    // Then closest real geodesic km distance if available
    if (a.distanceKm !== null && b.distanceKm !== null && Math.abs(a.distanceKm - b.distanceKm) > 1) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null && b.distanceKm === null) return -1;
    if (a.distanceKm === null && b.distanceKm !== null) return 1;

    // Higher skill score tie-breaker, then rating
    if (a.skillMatchScore !== b.skillMatchScore) {
      return b.skillMatchScore - a.skillMatchScore;
    }
    return (b.creator.rating || 0) - (a.creator.rating || 0);
  };

  const rankedCandidates = [...evaluations].sort(sortInsideBucket);
  const topCandidate = rankedCandidates[0];
  const activeStage: RadiusStage = isInternationalOrder
    ? 'all_india'
    : topCandidate?.tier || 'same_city';

  return {
    isInternationalOrder,
    customerCountry,
    customerCity: request.customerCity || '',
    customerState: request.customerState || '',
    activeStage,
    stageBreakdown,
    rankedCandidates
  };
}

export function buildRoundRobinInfoFromPlan(
  request: CustomRequest,
  plan: DispatchCascadePlan,
  activeIndex: number = 1
) {
  return {
    totalCityCreatorsMatched: plan.rankedCandidates.length,
    city: request.customerCity,
    state: request.customerState,
    country: plan.customerCountry,
    category: request.category,
    currentStage: plan.activeStage,
    isInternationalOrder: plan.isInternationalOrder,
    stageBreakdown: plan.stageBreakdown,
    currentDispatchedIndex: activeIndex,
    dispatchedCreatorsList: plan.rankedCandidates.slice(0, 12).map((ev, idx) => ({
      creatorId: ev.creator.id,
      creatorName: ev.creator.name,
      businessName: ev.creator.businessName,
      creatorType: ev.creator.creatorType,
      city: ev.creator.city,
      state: ev.creator.state,
      stage: ev.tier,
      distanceKm: ev.distanceKm,
      skillMatchScore: ev.skillMatchScore,
      matchedSkills: ev.matchedSkills,
      matchReason: ev.matchReason,
      isLiveGpsVerified: ev.creator.isLiveGpsVerified,
      receivedAt: idx === 0 ? 'Assigned Now (15-min SLA)' : `Queue Position #${idx + 1}`,
      gigTitle: ev.matchedGigTitle || 'Custom Craft Lead',
      bookedHourSlot: ev.bookedSlotLabel
    }))
  };
}

export function getStageHumanLabel(stage: RadiusStage, isInternational: boolean = false): string {
  if (isInternational || stage === 'all_india') {
    return isInternational
      ? 'International Order -> Pan-India Skill Dispatch'
      : 'Pan-India Countrywide Match';
  }
  if (stage === 'same_city') return 'Nearby & Same City';
  if (stage === 'nearby_cities') return 'Nearby Cities (Regional)';
  return 'State-Wide Match';
}

export function buildInitialDispatchPatch(
  rawRequest: CustomRequest,
  allCreators: CreatorProfile[]
): {
  updatedRequest: CustomRequest;
  assignedCreator?: CreatorProfile;
  plan: DispatchCascadePlan;
} {
  const plan = buildDispatchCascadePlan(rawRequest, allCreators);
  const primaryEval = plan.rankedCandidates[0];
  const primaryCreator = primaryEval?.creator;

  const now = new Date();
  const assignedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  const dispatchReason = primaryEval
    ? primaryEval.matchReason
    : 'No eligible India-based creators currently available';

  const initialDispatchHistory = primaryCreator
    ? [
        {
          creatorId: primaryCreator.id,
          creatorName: primaryCreator.name,
          businessName: primaryCreator.businessName,
          creatorType: primaryCreator.creatorType,
          stage: plan.activeStage,
          status: 'pending' as const,
          timestamp: assignedAt,
          reason: dispatchReason
        }
      ]
    : [];

  const roundRobinDispatchInfo = buildRoundRobinInfoFromPlan(rawRequest, plan, primaryCreator ? 1 : 0);
  const creatorPhone = primaryCreator?.whatsappNumber || (primaryCreator as any)?.phone || '';

  const updatedRequest: CustomRequest = {
    ...rawRequest,
    customerCountry: plan.customerCountry,
    isInternationalOrder: plan.isInternationalOrder,
    matchingRadiusStage: plan.activeStage,
    dispatchScopeLabel: getStageHumanLabel(plan.activeStage, plan.isInternationalOrder),
    currentAssignedCreatorId: primaryCreator?.id,
    currentAssignedCreatorName: primaryCreator?.businessName || primaryCreator?.name,
    currentAssignedCreatorType: primaryCreator?.creatorType,
    assignedAt,
    assignmentExpiresAt: expiresAt,
    declinedByCreatorIds: rawRequest.declinedByCreatorIds || [],
    dispatchHistory: initialDispatchHistory,
    roundRobinDispatchInfo,
    smsAlertSent: Boolean(creatorPhone),
    pushAlertSent: true,
    smsRecipientPhone: creatorPhone || undefined
  };

  return { updatedRequest, assignedCreator: primaryCreator, plan };
}

export function buildAcceptDispatchPatch(
  request: CustomRequest,
  creator: CreatorProfile,
  quoteDetails?: { priceQuote?: number; completionDays?: number; proposalNote?: string }
): { updatedRequest: CustomRequest; newBid: CreatorBid } {
  const isInternational =
    request.isInternationalOrder === true || !isIndiaCountry(request.customerCountry);
  const evaluation = evaluateCreatorForRequest(request, creator, isInternational);

  const priceQuote =
    quoteDetails?.priceQuote || (request.budgetMax > 0 ? Math.round(request.budgetMax * 0.92) : 1200);
  const completionDays = quoteDetails?.completionDays || Math.max(2, (request.deadlineDays || 5) - 1);
  const proposalNote =
    quoteDetails?.proposalNote ||
    `[Direct Request Accepted] Hello ${request.customerName}! ${creator.businessName || creator.name} in ${creator.city}, ${creator.state} accepted your custom request. Ready to craft!`;

  const nowIso = new Date().toISOString();
  const newBid: CreatorBid = {
    id: `bid-direct-${request.id}-${creator.id}-${Date.now()}`,
    requestId: request.id,
    creatorId: creator.id,
    creatorEmail: creator.email || (creator as any).userEmail || '',
    creatorName: creator.name,
    creatorType: creator.creatorType,
    businessName: creator.businessName,
    creatorCity: creator.city,
    creatorState: creator.state,
    creatorRating: creator.rating || 5.0,
    creatorReviewsCount: creator.reviewsCount || 0,
    creatorBadge: creator.badge || 'Verified Artisan',
    creatorAvatar: creator.avatar || '',
    priceQuote,
    completionDays,
    proposalNote,
    sampleWorkImage: creator.portfolio?.[0]?.imageUrl || request.referenceImage,
    createdAt: nowIso,
    matchedRadius: evaluation.tier,
    bookedHourSlotLabel: evaluation.bookedSlotLabel
  };

  const updatedHistory = [
    {
      creatorId: creator.id,
      creatorName: creator.name,
      businessName: creator.businessName,
      creatorType: creator.creatorType,
      stage: evaluation.tier,
      status: 'accepted' as const,
      timestamp: nowIso,
      reason: `Accepted request in ${getStageHumanLabel(evaluation.tier, isInternational)} (${evaluation.skillMatchScore}% skill fit) at ₹${priceQuote}`
    },
    ...(request.dispatchHistory || []).filter((h) => h.creatorId !== creator.id)
  ];

  const updatedRequest: CustomRequest = {
    ...request,
    matchingRadiusStage: evaluation.tier,
    bids: [newBid, ...(request.bids || []).filter((b) => b.creatorId !== creator.id)],
    dispatchHistory: updatedHistory,
    currentAssignedCreatorId: creator.id,
    currentAssignedCreatorName: creator.businessName || creator.name,
    currentAssignedCreatorType: creator.creatorType
  };

  return { updatedRequest, newBid };
}

export function buildEscalateDispatchPatch(
  request: CustomRequest,
  allCreators: CreatorProfile[],
  reason: string,
  outcomeStatus: 'declined' | 'timed_out',
  actingCreator?: CreatorProfile | { id: string; name?: string; businessName?: string; creatorType?: CreatorType }
): {
  updatedRequest: CustomRequest;
  nextCreator?: CreatorProfile;
  previousStage: RadiusStage;
  newStage: RadiusStage;
  wasRerouted: boolean;
} {
  const previousStage: RadiusStage = request.matchingRadiusStage || 'same_city';
  const actingId = actingCreator?.id || request.currentAssignedCreatorId;
  const declinedSet = new Set(request.declinedByCreatorIds || []);
  if (actingId) declinedSet.add(actingId);
  const declinedList = Array.from(declinedSet);

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  const updatedHistory = [
    ...(actingId
      ? [
          {
            creatorId: actingId,
            creatorName: actingCreator?.name || request.currentAssignedCreatorName || 'Assigned Creator',
            businessName: actingCreator?.businessName,
            creatorType:
              actingCreator?.creatorType || request.currentAssignedCreatorType || ('individual_artist' as CreatorType),
            stage: previousStage,
            status: outcomeStatus,
            timestamp: nowIso,
            reason
          }
        ]
      : []),
    ...(request.dispatchHistory || []).filter((h) => h.creatorId !== actingId)
  ];

  // Clear currentAssignedCreatorId and transient type before computing next cascade rank
  const cleanRequestForPlan: CustomRequest = {
    ...request,
    currentAssignedCreatorId: undefined,
    currentAssignedCreatorType: undefined,
    declinedByCreatorIds: declinedList
  };

  const plan = buildDispatchCascadePlan(cleanRequestForPlan, allCreators, declinedList);
  const nextEval = plan.rankedCandidates[0];
  const nextCreator = nextEval?.creator;

  if (nextCreator && nextEval) {
    const newStage = plan.isInternationalOrder ? 'all_india' : nextEval.tier;
    const escalatedTierNote =
      newStage !== previousStage
        ? `Escalated from ${getStageHumanLabel(previousStage, plan.isInternationalOrder)} to ${getStageHumanLabel(newStage, plan.isInternationalOrder)}`
        : `Forwarded inside ${getStageHumanLabel(newStage, plan.isInternationalOrder)}`;

    const fullHistory = [
      {
        creatorId: nextCreator.id,
        creatorName: nextCreator.name,
        businessName: nextCreator.businessName,
        creatorType: nextCreator.creatorType,
        stage: newStage,
        status: 'pending' as const,
        timestamp: nowIso,
        reason: `${escalatedTierNote} • ${nextEval.matchReason}`
      },
      ...updatedHistory
    ];

    const previousIndex = request.roundRobinDispatchInfo?.currentDispatchedIndex || 1;
    const roundRobinDispatchInfo = buildRoundRobinInfoFromPlan(
      cleanRequestForPlan,
      plan,
      previousIndex + 1
    );

    const creatorPhone = nextCreator.whatsappNumber || (nextCreator as any).phone || '';

    const updatedRequest: CustomRequest = {
      ...request,
      status: 'open',
      customerCountry: plan.customerCountry,
      isInternationalOrder: plan.isInternationalOrder,
      matchingRadiusStage: newStage,
      dispatchScopeLabel: getStageHumanLabel(newStage, plan.isInternationalOrder),
      currentAssignedCreatorId: nextCreator.id,
      currentAssignedCreatorName: nextCreator.businessName || nextCreator.name,
      currentAssignedCreatorType: nextCreator.creatorType,
      assignedAt: nowIso,
      assignmentExpiresAt: expiresAt,
      declinedByCreatorIds: declinedList,
      dispatchHistory: fullHistory,
      roundRobinDispatchInfo,
      smsAlertSent: Boolean(creatorPhone),
      pushAlertSent: true
    };

    return {
      updatedRequest,
      nextCreator,
      previousStage,
      newStage,
      wasRerouted: true
    };
  }

  return {
    updatedRequest: {
      ...request,
      status: 'open',
      matchingRadiusStage: 'all_india',
      dispatchScopeLabel: 'Open to Pan-India Verified Creators',
      currentAssignedCreatorId: undefined,
      currentAssignedCreatorName: undefined,
      currentAssignedCreatorType: undefined,
      declinedByCreatorIds: declinedList,
      dispatchHistory: updatedHistory
    },
    nextCreator: undefined,
    previousStage,
    newStage: 'all_india',
    wasRerouted: false
  };
}
