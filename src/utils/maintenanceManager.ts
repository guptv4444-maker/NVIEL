import { UserAccount, OnboardingFeeDetails, MonthlyMaintenanceDetails, CreatorType } from '../types';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

/**
 * Platform Monthly Maintenance Fee rates:
 * - Individual Artist: ₹99/month
 * - Small Business Studio: ₹499/month
 */
export function getMonthlyMaintenanceRate(creatorType?: CreatorType): number {
  return 0;
}

/**
 * Format date nicely for Indian locale
 */
export function formatBillingDate(isoStringOrTimestamp: string | number): string {
  try {
    const d = new Date(isoStringOrTimestamp);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return 'Next Month';
  }
}

/**
 * Get Month Name e.g. "September 2026", "October 2026"
 */
export function getBillingCycleMonthName(d: Date = new Date()): string {
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export interface CreatorFeeStatus {
  isFirstTimeOnboardingRequired: boolean;
  isMaintenanceDue: boolean;
  maintenanceStatus: 'PAID' | 'PENDING' | 'OVERDUE' | 'GRACE_PERIOD';
  monthlyRate: number;
  nextDueDate: string;
  formattedDueDate: string;
  daysRemainingOrOverdue: number; // positive = days left, negative = days overdue
  billingCycleMonth: string;
  autoDeductEnabled: boolean;
  onboardingFee?: OnboardingFeeDetails;
  monthlyMaintenance?: MonthlyMaintenanceDetails;
}

/**
 * Core Evaluation: Checks whether creator needs first-time onboarding OR monthly maintenance
 */
export function getCreatorOnboardingAndMaintenanceStatus(user: UserAccount | null): CreatorFeeStatus {
  const defaultMonthlyRate = getMonthlyMaintenanceRate(user?.creatorType);
  const now = Date.now();

  if (!user || (user.role !== 'creator' && !user.creatorType)) {
    return {
      isFirstTimeOnboardingRequired: false,
      isMaintenanceDue: false,
      maintenanceStatus: 'PAID',
      monthlyRate: defaultMonthlyRate,
      nextDueDate: new Date(now + 30 * 86400000).toISOString(),
      formattedDueDate: formatBillingDate(now + 30 * 86400000),
      daysRemainingOrOverdue: 30,
      billingCycleMonth: getBillingCycleMonthName(),
      autoDeductEnabled: true
    };
  }

  // 1. Check First-Time Onboarding Flag
  let hasCompletedOnboard = false;
  try {
    const localOnboardKey = `nviel_onboarded_${user.id}`;
    const localSavedFlag = localStorage.getItem(localOnboardKey);
    const globalSavedFlag = localStorage.getItem('nviel_onboarded_any');
    if (
      localSavedFlag === 'true' ||
      globalSavedFlag === 'true' ||
      user.hasCompletedFirstTimeOnboarding ||
      user.onboardingFee?.hasCompletedFirstTimeOnboarding ||
      user.onboardingFee?.paymentPlan === 'EARN_AND_PAY' ||
      user.onboardingFee?.status === 'PAID' ||
      user.onboardingFee?.status === 'COMPLETED'
    ) {
      hasCompletedOnboard = true;
    } else {
      const savedFeeStr = localStorage.getItem(`nviel_onboarding_${user.id}`);
      if (savedFeeStr) {
        const parsedFee = JSON.parse(savedFeeStr);
        if (
          parsedFee?.hasCompletedFirstTimeOnboarding ||
          parsedFee?.paymentPlan === 'EARN_AND_PAY' ||
          parsedFee?.status === 'PAID' ||
          parsedFee?.status === 'COMPLETED'
        ) {
          hasCompletedOnboard = true;
        }
      }
    }
  } catch {}

  // If user has never completed first-time onboarding, flag it
  if (!hasCompletedOnboard) {
    return {
      isFirstTimeOnboardingRequired: true,
      isMaintenanceDue: false,
      maintenanceStatus: 'PENDING',
      monthlyRate: defaultMonthlyRate,
      nextDueDate: new Date(now + 30 * 86400000).toISOString(),
      formattedDueDate: formatBillingDate(now + 30 * 86400000),
      daysRemainingOrOverdue: 30,
      billingCycleMonth: getBillingCycleMonthName(),
      autoDeductEnabled: true,
      onboardingFee: user.onboardingFee
    };
  }

  // 2. Monthly Maintenance is deactivated (₹0 monthly fee)
  return {
    isFirstTimeOnboardingRequired: false,
    isMaintenanceDue: false,
    maintenanceStatus: 'PAID',
    monthlyRate: 0,
    nextDueDate: '',
    formattedDueDate: '',
    daysRemainingOrOverdue: 999,
    billingCycleMonth: getBillingCycleMonthName(),
    autoDeductEnabled: false,
    onboardingFee: user.onboardingFee,
    monthlyMaintenance: user.monthlyMaintenance
  };
}

/**
 * Mark First Time Onboarding as Completed and initialize next month's maintenance schedule
 */
export async function completeFirstTimeOnboarding(
  user: UserAccount | null | undefined,
  feeDetails: OnboardingFeeDetails
): Promise<UserAccount> {
  const safeUser: UserAccount = user || {
    id: 'creator_' + Date.now(),
    name: 'Artisan Creator',
    role: 'creator' as const,
    creatorType: 'individual_artist' as const,
    email: '',
    city: ''
  };
  const now = new Date();
  const nextMonthDate = new Date(now.getTime() + 30 * 86400000);
  const monthlyRate = getMonthlyMaintenanceRate(safeUser.creatorType);

  const updatedOnboardingFee: OnboardingFeeDetails = {
    ...feeDetails,
    hasCompletedFirstTimeOnboarding: true,
    nextMonthlyMaintenanceDueDate: nextMonthDate.toISOString(),
    monthlyMaintenanceStatus: 'paid'
  };

  const initialMonthlyMaintenance: MonthlyMaintenanceDetails = {
    status: 'PAID',
    amount: monthlyRate,
    lastPaidDate: now.toISOString(),
    nextDueDate: nextMonthDate.toISOString(),
    billingCycleMonth: getBillingCycleMonthName(nextMonthDate),
    autoDeductFromEarnings: true,
    paymentMethod: feeDetails.utr ? 'Verified UPI / Bank' : 'Onboarding Activation'
  };

  const updatedUser: UserAccount = {
    ...safeUser,
    hasCompletedFirstTimeOnboarding: true,
    onboardingFee: updatedOnboardingFee,
    monthlyMaintenance: initialMonthlyMaintenance
  };

  // Immediate synchronous Local Storage persistence
  try {
    localStorage.setItem('nviel_onboarded_any', 'true');
    if (safeUser.id) {
      localStorage.setItem(`nviel_onboarded_${safeUser.id}`, 'true');
      localStorage.setItem(`nviel_onboarding_${safeUser.id}`, JSON.stringify(updatedOnboardingFee));
      localStorage.setItem(`nviel_maintenance_${safeUser.id}`, JSON.stringify(initialMonthlyMaintenance));
    }
    localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
  } catch (err) {
    console.warn('LocalStorage save warning:', err);
  }

  // Asynchronous background Firestore persistence (does not block local UI transition)
  try {
    if (db && safeUser.id && auth?.currentUser?.uid === safeUser.id) {
      setDoc(doc(db, 'users', safeUser.id), {
        hasCompletedFirstTimeOnboarding: true,
        onboardingFee: updatedOnboardingFee,
        monthlyMaintenance: initialMonthlyMaintenance,
        updatedAt: now.toISOString()
      }, { merge: true }).catch(() => {
        // Safe fallback - local state is already saved
      });
    }
  } catch (fsErr) {
    // Non-blocking fallback
  }

  return updatedUser;
}

/**
 * Record Monthly Maintenance Fee Payment (Advances next billing cycle by 30 days)
 */
export async function payMonthlyMaintenanceFee(
  user: UserAccount,
  payment: {
    amount: number;
    utr?: string;
    transactionId?: string;
    paymentMethod: string;
  }
): Promise<UserAccount> {
  const now = new Date();
  const nextDueDate = new Date(now.getTime() + 30 * 86400000);
  const nextBillingMonth = getBillingCycleMonthName(nextDueDate);

  const updatedMaintenance: MonthlyMaintenanceDetails = {
    status: 'PAID',
    amount: payment.amount,
    lastPaidDate: now.toISOString(),
    nextDueDate: nextDueDate.toISOString(),
    billingCycleMonth: nextBillingMonth,
    transactionId: payment.transactionId || `TXN-MAINT-${Date.now()}`,
    utr: payment.utr,
    paymentMethod: payment.paymentMethod,
    autoDeductFromEarnings: true
  };

  const updatedUser: UserAccount = {
    ...user,
    monthlyMaintenance: updatedMaintenance
  };

  // Local storage persistence
  try {
    localStorage.setItem(`nviel_maintenance_${user.id}`, JSON.stringify(updatedMaintenance));
    localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
  } catch {}

  // Firestore persistence
  try {
    if (db && user.id && auth?.currentUser?.uid === user.id) {
      await setDoc(doc(db, 'users', user.id), {
        monthlyMaintenance: updatedMaintenance,
        updatedAt: now.toISOString()
      }, { merge: true }).catch(() => {});
    }
  } catch (fsErr) {
    // Non-blocking fallback
  }

  return updatedUser;
}
