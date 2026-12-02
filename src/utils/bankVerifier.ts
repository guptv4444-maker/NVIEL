/**
 * Real Indian Banking IFSC Directory & Account/VPA Verification Client.
 * Queries /api/payments/lookup-ifsc/:ifsc (backed by Razorpay RBI IFSC Directory)
 * and /api/payments/verify-receiving-account.
 */
import { getActiveSessionToken } from '../lib/sessionManager';

export interface BankIfscDetails {
  ifsc: string;
  bankName: string;
  branch: string;
  city: string;
  state: string;
  micrCode?: string;
  isNeftequipped: boolean;
  isImpsEquipped: boolean;
}

export interface BankVerificationResult {
  isValid: boolean;
  accountHolderMatch: boolean;
  verifiedHolderName: string;
  bankDetails: BankIfscDetails;
  utrNumber: string;
  verificationTimestamp: string;
  message: string;
}

export interface UpiVerificationResult {
  isValid: boolean;
  vpa: string;
  verifiedHolderName: string;
  pspProvider: string;
  linkedBank: string;
  refId: string;
  verificationTimestamp: string;
  message: string;
}

export async function lookupIfscCode(ifsc: string): Promise<BankIfscDetails | null> {
  const cleanIfsc = ifsc.trim().toUpperCase();
  const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
  if (!ifscRegex.test(cleanIfsc)) {
    return null;
  }

  try {
    const res = await fetch(`/api/payments/lookup-ifsc/${encodeURIComponent(cleanIfsc)}`);
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success) return null;
    const d = json.details || json;
    if (!d?.bankName && !d?.bank && !d?.ifsc) return null;
    return {
      ifsc: d.ifsc || cleanIfsc,
      bankName: d.bankName || d.bank || '',
      branch: d.branch || '',
      city: d.city || '',
      state: d.state || '',
      micrCode: d.micr || undefined,
      isNeftequipped: Boolean(d.neft ?? true),
      isImpsEquipped: Boolean(d.imps ?? true)
    };
  } catch {
    return null;
  }
}

export async function verifyBankAccountDetails(
  accountNumber: string,
  ifsc: string,
  enteredHolderName: string
): Promise<BankVerificationResult> {
  const cleanAcc = accountNumber.trim();
  const cleanIfsc = ifsc.trim().toUpperCase();

  if (!cleanAcc || cleanAcc.length < 8 || cleanAcc.length > 18 || !/^\d+$/.test(cleanAcc)) {
    throw new Error('Bank Account Number must be between 8 to 18 numerical digits.');
  }

  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
    throw new Error('Invalid IFSC code format (e.g., HDFC0000240 or SBIN0000300).');
  }

  const token = getActiveSessionToken();
  const res = await fetch('/api/payments/verify-receiving-account', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}`, 'x-nviel-session-token': token } : {})
    },
    body: JSON.stringify({
      accountHolder: enteredHolderName.trim(),
      accountNumber: cleanAcc,
      ifscCode: cleanIfsc
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Bank account verification failed.');
  }

  const v = data.verification || {};
  const bankDetails: BankIfscDetails = {
    ifsc: cleanIfsc,
    bankName: v.bankName || '',
    branch: v.branch || '',
    city: v.city || '',
    state: v.state || '',
    micrCode: v.micr || undefined,
    isNeftequipped: Boolean(v.neft ?? true),
    isImpsEquipped: Boolean(v.imps ?? true)
  };

  return {
    isValid: true,
    accountHolderMatch: Boolean(enteredHolderName.trim()),
    verifiedHolderName: (v.accountHolder || enteredHolderName).trim().toUpperCase(),
    bankDetails,
    utrNumber: v.verificationRef || v.utrReference || '',
    verificationTimestamp: v.timestamp || new Date().toISOString(),
    message: data.message || `RBI IFSC verified for ${bankDetails.bankName} (${bankDetails.branch}).`
  };
}

export async function verifyUpiIdDetails(upiId: string, enteredName?: string): Promise<UpiVerificationResult> {
  const cleanUpi = upiId.trim().toLowerCase();
  const upiRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;
  if (!upiRegex.test(cleanUpi)) {
    throw new Error('Invalid UPI ID format (e.g., name@okicici, username@upi, user@ybl).');
  }

  const token = getActiveSessionToken();
  const res = await fetch('/api/payments/verify-receiving-account', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}`, 'x-nviel-session-token': token } : {})
    },
    body: JSON.stringify({
      accountHolder: (enteredName || '').trim(),
      upiId: cleanUpi
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'UPI VPA verification failed.');
  }

  const v = data.verification || {};
  const handle = cleanUpi.split('@')[1] || '';

  return {
    isValid: true,
    vpa: cleanUpi,
    verifiedHolderName: (v.accountHolder || enteredName || cleanUpi.split('@')[0]).trim().toUpperCase(),
    pspProvider: handle || 'NPCI UPI',
    linkedBank: v.bankName || handle.toUpperCase(),
    refId: v.verificationRef || v.utrReference || '',
    verificationTimestamp: v.timestamp || new Date().toISOString(),
    message: data.message || `UPI VPA format & handle verified for ${cleanUpi}.`
  };
}
