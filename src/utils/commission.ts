/**
 * Utility to manage the centrally configurable NVIEL Platform Commission Rate.
 * Source of truth is fetched from the backend `/api/payments/settlement-config`.
 */

import { getActiveSession, getActiveSessionToken } from '../lib/sessionManager';

export function getPlatformCommissionRate(): number {
  try {
    const saved = localStorage.getItem('nviel_platform_commission_percent');
    if (saved) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed > 0 && parsed <= 10) {
        return parsed;
      }
    }
  } catch {}
  return 5.0; // Central fallback is exactly 5% as mandated
}

export async function syncPlatformCommissionRate(): Promise<number> {
  try {
    const session = getActiveSession();
    const token = getActiveSessionToken();
    if (!token || !session || (session.role !== 'FOUNDER' && session.role !== 'EMPLOYEE')) {
      return getPlatformCommissionRate();
    }
    const res = await fetch('/api/payments/settlement-config', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'x-nviel-session-token': token
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.config && typeof data.config.platformFeePercent === 'number') {
        const rate = data.config.platformFeePercent;
        localStorage.setItem('nviel_platform_commission_percent', String(rate));
        return rate;
      }
    }
  } catch (err) {
    console.debug('Failed to sync NVIEL commission rate from backend:', err);
  }
  return getPlatformCommissionRate();
}

/**
 * Calculates transparent breakdown of order value.
 * Matches backend calculations and avoids floating point errors.
 * @param grossAmount The total order value paid by customer
 */
export function calculateCommissionBreakdown(grossAmount: number) {
  const rate = getPlatformCommissionRate();
  const commissionAmount = Math.round(grossAmount * (rate / 100));
  const creatorShare = grossAmount - commissionAmount;

  return {
    grossAmount,
    commissionRate: rate,
    commissionAmount,
    creatorShare
  };
}
