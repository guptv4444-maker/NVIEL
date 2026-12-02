import { GallerySellerSubscription } from '../types';

export const GALLERY_PASS_FEE = 1000;
export const GALLERY_PASS_DAYS = 100;
export const GALLERY_FREE_TRIAL_DAYS = 10;
export const GALLERY_FREE_TRIAL_MAX_PRODUCTS = 1;
export const GALLERY_SINGLE_LISTING_FEE = 1000;

export interface PostingEligibility {
  canPost: boolean;
  reason: 'pass_active' | 'trial_active' | 'trial_limit_reached' | 'trial_expired' | 'pass_expired' | 'no_plan';
  remainingDays: number;
  trialProductsPosted: number;
  trialProductsRemaining: number;
  isUnlimited: boolean;
  message: string;
}

/**
 * Retrieve the current creator/seller's Art Gallery subscription
 */
export function getGallerySubscription(
  creatorId?: string,
  fallbackName?: string,
  fallbackType?: 'individual_artist' | 'small_business_studio'
): GallerySellerSubscription {
  const effectiveId = creatorId || 'default_creator';
  const storageKey = `nviel_gallery_sub_${effectiveId}`;
  const genericKey = 'nviel_gallery_sub_active';

  let sub: GallerySellerSubscription | null = null;

  try {
    const raw = localStorage.getItem(storageKey) || localStorage.getItem(genericKey);
    if (raw) {
      sub = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Error reading gallery subscription:', err);
  }

  if (!sub) {
    sub = {
      creatorId: effectiveId,
      creatorName: fallbackName || 'Artisan Seller',
      creatorType: fallbackType || 'individual_artist',
      plan: 'none',
      status: 'none',
      trialProductsPosted: 0,
      hasUsedFreeTrial: false,
      totalProductsPosted: 0,
      activeListingsCount: 0,
      paymentHistory: []
    };
  }

  // Update dynamic expiration status
  const now = Date.now();
  if (sub.plan === 'free_trial' && sub.trialExpiresAt) {
    if (now > sub.trialExpiresAt) {
      sub.status = 'expired';
    } else {
      sub.status = 'active';
    }
  } else if (sub.plan === 'pass_100_days' && sub.passExpiresAt) {
    if (now > sub.passExpiresAt) {
      sub.status = 'expired';
    } else {
      sub.status = 'active';
    }
  }

  return sub;
}

/**
 * Save updated subscription to localStorage and broadcast change
 */
export function saveGallerySubscription(sub: GallerySellerSubscription): void {
  try {
    const json = JSON.stringify(sub);
    localStorage.setItem(`nviel_gallery_sub_${sub.creatorId}`, json);
    localStorage.setItem('nviel_gallery_sub_active', json);
    window.dispatchEvent(new CustomEvent('nviel_gallery_sub_updated', { detail: sub }));
  } catch (e) {
    console.warn('Error saving gallery subscription:', e);
  }
}

/**
 * Calculate posting eligibility based on current subscription state
 */
export function checkPostingEligibility(sub: GallerySellerSubscription): PostingEligibility {
  const now = Date.now();

  // 1. Active 100-Day Unlimited Pass
  if (sub.plan === 'pass_100_days' && sub.passExpiresAt) {
    if (now <= sub.passExpiresAt) {
      const remainingDays = Math.max(1, Math.ceil((sub.passExpiresAt - now) / (1000 * 60 * 60 * 24)));
      return {
        canPost: true,
        reason: 'pass_active',
        remainingDays,
        trialProductsPosted: sub.trialProductsPosted || 0,
        trialProductsRemaining: 0,
        isUnlimited: false,
        message: `100-Day Product Pass Active (${remainingDays} days remaining). 1 product artwork listing enabled.`
      };
    } else {
      return {
        canPost: false,
        reason: 'pass_expired',
        remainingDays: 0,
        trialProductsPosted: sub.trialProductsPosted || 0,
        trialProductsRemaining: 0,
        isUnlimited: false,
        message: 'Your 100-Day Product Pass has expired. Renew for ₹1,000 per product to resume listing.'
      };
    }
  }

  // 2. Active Free Trial (10 days, max 1 product)
  if (sub.plan === 'free_trial' && sub.trialExpiresAt) {
    if (now <= sub.trialExpiresAt) {
      const remainingDays = Math.max(1, Math.ceil((sub.trialExpiresAt - now) / (1000 * 60 * 60 * 24)));
      const posted = sub.trialProductsPosted || 0;
      const remainingAllowed = Math.max(0, GALLERY_FREE_TRIAL_MAX_PRODUCTS - posted);

      if (remainingAllowed > 0) {
        return {
          canPost: true,
          reason: 'trial_active',
          remainingDays,
          trialProductsPosted: posted,
          trialProductsRemaining: remainingAllowed,
          isUnlimited: false,
          message: `10-Day Free Trial Active: ${remainingDays} days left. You can post ${remainingAllowed} of ${GALLERY_FREE_TRIAL_MAX_PRODUCTS} free product.`
        };
      } else {
        return {
          canPost: false,
          reason: 'trial_limit_reached',
          remainingDays,
          trialProductsPosted: posted,
          trialProductsRemaining: 0,
          isUnlimited: false,
          message: `Free Trial Product Posted (${posted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} product). Active in gallery for ${remainingDays} more days. Get the 100-Day Pass for ₹1,000 per product.`
        };
      }
    } else {
      return {
        canPost: false,
        reason: 'trial_expired',
        remainingDays: 0,
        trialProductsPosted: sub.trialProductsPosted || 0,
        trialProductsRemaining: 0,
        isUnlimited: false,
        message: 'Your 10-Day Free Trial has expired. Activate the 100-Day Pass for ₹1,000 per product to keep or post ready-made products.'
      };
    }
  }

  // 3. No active plan
  return {
    canPost: false,
    reason: 'no_plan',
    remainingDays: 0,
    trialProductsPosted: sub.trialProductsPosted || 0,
    trialProductsRemaining: sub.hasUsedFreeTrial ? 0 : GALLERY_FREE_TRIAL_MAX_PRODUCTS,
    isUnlimited: false,
    message: sub.hasUsedFreeTrial
      ? 'No active seller pass. Get the 100-Day Pass for ₹1,000 per product for 100 days listing.'
      : 'Activate your 10-Day Free Trial (1 free product for 10 days) or get the 100-Day Pass for ₹1,000 per product.'
  };
}

/**
 * Activate the 10-Day Free Trial for 1 product
 */
export function activateFreeTrial(
  creatorId?: string,
  creatorName?: string,
  creatorType?: 'individual_artist' | 'small_business_studio',
  businessName?: string
): GallerySellerSubscription {
  const current = getGallerySubscription(creatorId, creatorName, creatorType);
  const now = Date.now();
  const tenDaysMs = GALLERY_FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;

  const updated: GallerySellerSubscription = {
    ...current,
    creatorId: creatorId || current.creatorId,
    creatorName: creatorName || current.creatorName,
    creatorType: creatorType || current.creatorType,
    businessName: businessName || current.businessName,
    plan: 'free_trial',
    status: 'active',
    trialStartedAt: now,
    trialExpiresAt: now + tenDaysMs,
    trialProductsPosted: 0,
    hasUsedFreeTrial: true
  };

  saveGallerySubscription(updated);
  return updated;
}

/**
 * Activate or Renew 100-Day Unlimited Gallery Pass (₹1,000)
 */
export function purchase100DayPass(
  creatorId: string,
  creatorName: string,
  creatorType: 'individual_artist' | 'small_business_studio',
  paymentData: {
    paymentMethod: string;
    utrNumber: string;
    transactionId?: string;
    businessName?: string;
  }
): GallerySellerSubscription {
  if (!creatorId) {
    throw new Error('Creator identity is required to activate the 100-Day Gallery Pass.');
  }
  const cleanUtr = (paymentData.utrNumber || '').trim();
  if (!cleanUtr || cleanUtr.length < 6) {
    throw new Error('A verified payment UTR or transaction reference is required.');
  }

  const current = getGallerySubscription(creatorId, creatorName, creatorType);
  const now = Date.now();
  const hundredDaysMs = GALLERY_PASS_DAYS * 24 * 60 * 60 * 1000;

  // If already active with remaining time, add 100 days to existing expiration; otherwise start from now
  const baseStart = (current.plan === 'pass_100_days' && current.passExpiresAt && current.passExpiresAt > now)
    ? current.passExpiresAt
    : now;

  const txnId = paymentData.transactionId || `TXN_GALLERY_100D_${now}`;

  const newTxn = {
    txnId,
    planType: 'pass_100_days' as const,
    amount: GALLERY_PASS_FEE,
    paidAt: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    paidAtTimestamp: now,
    paymentMethod: paymentData.paymentMethod,
    utrNumber: cleanUtr,
    daysGranted: GALLERY_PASS_DAYS,
    status: 'success' as const
  };

  const updated: GallerySellerSubscription = {
    ...current,
    creatorId,
    creatorName,
    creatorType,
    businessName: paymentData.businessName || current.businessName,
    plan: 'pass_100_days',
    status: 'active',
    passStartedAt: now,
    passExpiresAt: baseStart + hundredDaysMs,
    paymentHistory: [newTxn, ...(current.paymentHistory || [])]
  };

  saveGallerySubscription(updated);
  return updated;
}

/**
 * Pay for a single listing (₹1,000 per product)
 */
export function purchaseSingleListing(
  creatorId: string,
  creatorName: string,
  creatorType: 'individual_artist' | 'small_business_studio',
  paymentData: {
    paymentMethod: string;
    utrNumber: string;
    transactionId?: string;
    businessName?: string;
  }
): { sub: GallerySellerSubscription; txnId: string } {
  if (!creatorId) {
    throw new Error('Creator identity is required to purchase a listing.');
  }
  const cleanUtr = (paymentData.utrNumber || '').trim();
  if (!cleanUtr || cleanUtr.length < 6) {
    throw new Error('A verified payment UTR or transaction reference is required.');
  }

  const current = getGallerySubscription(creatorId, creatorName, creatorType);
  const now = Date.now();
  const txnId = paymentData.transactionId || `TXN_GALLERY_SINGLE_${now}`;

  const newTxn = {
    txnId,
    planType: 'single_listing' as const,
    amount: GALLERY_SINGLE_LISTING_FEE,
    paidAt: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    paidAtTimestamp: now,
    paymentMethod: paymentData.paymentMethod,
    utrNumber: cleanUtr,
    daysGranted: 0,
    status: 'success' as const
  };

  const updated: GallerySellerSubscription = {
    ...current,
    paymentHistory: [newTxn, ...(current.paymentHistory || [])]
  };

  saveGallerySubscription(updated);
  return { sub: updated, txnId };
}

/**
 * Record successful product listing in Art Gallery
 */
export function recordProductListing(creatorId?: string): GallerySellerSubscription {
  const current = getGallerySubscription(creatorId);

  const updated: GallerySellerSubscription = {
    ...current,
    trialProductsPosted: current.plan === 'free_trial' ? (current.trialProductsPosted || 0) + 1 : current.trialProductsPosted,
    totalProductsPosted: (current.totalProductsPosted || 0) + 1,
    activeListingsCount: (current.activeListingsCount || 0) + 1
  };

  saveGallerySubscription(updated);
  return updated;
}
