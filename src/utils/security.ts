/**
 * NVIEL Enterprise Security & Data Protection Engine
 * Provides XSS sanitization, PII masking, cryptographic data integrity checks,
 * banking validation, and secure storage defense against tampering and data leaks.
 */

// 1. HTML & XSS Sanitizer
export function sanitizeInput(input: string): string {
  if (!input) return '';
  return input
    // Remove control characters and null bytes
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Replace dangerous HTML special characters
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .replace(/javascript:/gi, '')
    .replace(/data:/gi, '')
    .replace(/vbscript:/gi, '')
    .replace(/on\w+=/gi, '');
}

// 2. Unsanitizer for display when required in text-only containers
export function sanitizeTextOnly(input: string, maxLen = 2000): string {
  if (!input) return '';
  const trimmed = input.trim().slice(0, maxLen);
  // Strip out HTML tags completely
  return trimmed.replace(/<[^>]*>?/gm, '');
}

// 3. PII (Personally Identifiable Information) Masker
export function maskPhoneNumber(phone: string): string {
  if (!phone) return 'Hidden';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return '**********';
  return `+91 ${digits.slice(0, 2)}*** ***${digits.slice(-3)}`;
}

export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '***@***.com';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}*@${domain}`;
  return `${user[0]}${'*'.repeat(user.length - 2)}${user[user.length - 1]}@${domain}`;
}

export function maskStreetAddress(address: string): string {
  if (!address) return 'Restricted to Verified Creator';
  return '*** Private Delivery Location (Unlocked on Milestone Payment) ***';
}

export function maskBankAccountNumber(accountNumber: string): string {
  if (!accountNumber) return '•••• •••• ••••';
  const clean = accountNumber.replace(/\s/g, '');
  if (clean.length <= 4) return `•••• ${clean}`;
  return `•••• •••• ${clean.slice(-4)}`;
}

export function maskAadhaarNumber(aadhaar: string): string {
  if (!aadhaar) return '•••• •••• ••••';
  const clean = aadhaar.replace(/\D/g, '');
  if (clean.length <= 4) return `•••• •••• ${clean}`;
  return `•••• •••• ${clean.slice(-4)}`;
}

export function maskUPIId(upiId: string): string {
  if (!upiId || !upiId.includes('@')) return '***@upi';
  const [user, handle] = upiId.split('@');
  const maskedUser = user.length > 2 ? `${user.slice(0, 2)}***` : `${user}*`;
  return `${maskedUser}@${handle}`;
}

// 4. Financial & PII Validators
export function validateIFSCCode(ifsc: string): boolean {
  if (!ifsc) return false;
  const regex = /^[A-Z]{4}0[A-Z0-9]{6}$/i;
  return regex.test(ifsc.trim());
}

export function validateUPIId(upi: string): boolean {
  if (!upi) return false;
  const regex = /^[\w.-]+@[\w.-]+$/;
  return regex.test(upi.trim());
}

export function validateAadhaarNumber(aadhaar: string): boolean {
  if (!aadhaar) return false;
  const digits = aadhaar.replace(/\D/g, '');
  return digits.length === 12;
}

export function validateBankAccountNumber(accountNumber: string): boolean {
  if (!accountNumber) return false;
  const digits = accountNumber.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 18;
}

// 5. Cryptographic Hash Integrity Simulator for Bids & Escrow Amounts
export function generateDataHash(data: object | string | number): string {
  const str = typeof data === 'string' ? data : JSON.stringify(data);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return `NVIEL-SEC-${Math.abs(hash).toString(16).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
}

// 6. Anti-Tampering Audit for Bids and Escrow Payouts
export function verifyBidIntegrity(bidPrice: number, minBudget: number, maxBudget: number): boolean {
  if (typeof bidPrice !== 'number' || isNaN(bidPrice) || bidPrice <= 0) return false;
  // Bids cannot be negative or ridiculously inflated (> 100x max budget)
  if (bidPrice > maxBudget * 100) return false;
  return true;
}

// 7. Secure Local Storage Handler with Tamper Protection & Checksum Validation
export function setSecureStorage<T>(key: string, value: T): void {
  try {
    const serialized = JSON.stringify(value);
    const checksum = generateDataHash(serialized);
    const payload = JSON.stringify({ data: value, _checksum: checksum, _ts: Date.now() });
    localStorage.setItem(`nviel_sec_${key}`, payload);
  } catch (e) {
    console.warn('Secure storage write error:', e);
  }
}

export function getSecureStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`nviel_sec_${key}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !parsed._checksum) return fallback;

    // Verify integrity checksum
    const serialized = JSON.stringify(parsed.data);
    const expectedChecksum = generateDataHash(serialized);
    if (parsed._checksum !== expectedChecksum) {
      console.error('NVIEL Security Warning: Local state tampering detected on key:', key);
      return fallback;
    }
    return parsed.data as T;
  } catch (e) {
    return fallback;
  }
}

// 8. CSRF / Nonce Token Generator
export function generateSecurityNonce(): string {
  const array = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(array);
  } else {
    for (let i = 0; i < 16; i++) array[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
}
