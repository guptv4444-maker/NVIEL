/**
 * Government ID Format & Mathematical Checksum Validator for Aadhaar & PAN Cards.
 * - Aadhaar: 12-digit length check, non-0/1 leading digit check, & Verhoeff algorithm checksum validation.
 * - PAN: Income Tax Dept 10-character alphanumeric structure & 4th character entity type classification.
 * Note: Live government UIDAI / NSDL API calls require an external licensed ASP/GSP integration.
 */

export interface AadhaarVerificationResult {
  isValid: boolean;
  aadhaarNumber: string;
  maskedAadhaar: string;
  holderName: string;
  state: string;
  verificationMethod: 'VERHOEFF_CHECKSUM_VALIDATION';
  timestamp: string;
  referenceId: string;
  message: string;
}

export interface PanVerificationResult {
  isValid: boolean;
  panNumber: string;
  holderName: string;
  entityType: 'INDIVIDUAL' | 'SMALL_BUSINESS_FIRM' | 'COMPANY' | 'PROPRIETORSHIP' | 'TRUST';
  panStatus: 'FORMAT_AND_ENTITY_VALIDATED';
  timestamp: string;
  nsdlRefNumber: string;
  message: string;
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

export function validateVerhoeffAadhaar(numStr: string): boolean {
  const clean = numStr.replace(/\s/g, '').replace(/\D/g, '');
  if (clean.length !== 12) return false;
  if (/^0|1/.test(clean)) return false;

  let c = 0;
  const reversed = clean.split('').reverse().map(Number);

  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][reversed[i]]];
  }

  return c === 0;
}

export function validatePanCardFormat(pan: string): boolean {
  if (!pan) return false;
  const clean = pan.trim().toUpperCase();
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  return panRegex.test(clean);
}

export function getPanEntityType(pan: string): { type: string; category: 'INDIVIDUAL' | 'SMALL_BUSINESS_FIRM' | 'COMPANY' | 'PROPRIETORSHIP' | 'TRUST' } {
  if (!pan || pan.length < 4) {
    return { type: 'Individual', category: 'INDIVIDUAL' };
  }
  const fourthChar = pan.trim().toUpperCase().charAt(3);
  switch (fourthChar) {
    case 'P':
      return { type: 'Individual / Sole Proprietorship', category: 'INDIVIDUAL' };
    case 'F':
      return { type: 'Partnership Firm / LLP', category: 'SMALL_BUSINESS_FIRM' };
    case 'C':
      return { type: 'Company / Corporate Studio', category: 'COMPANY' };
    case 'H':
      return { type: 'Hindu Undivided Family (HUF)', category: 'INDIVIDUAL' };
    case 'A':
      return { type: 'Association of Persons (AOP)', category: 'SMALL_BUSINESS_FIRM' };
    case 'T':
      return { type: 'Trust / Society', category: 'TRUST' };
    case 'B':
      return { type: 'Body of Individuals', category: 'SMALL_BUSINESS_FIRM' };
    default:
      return { type: 'Commercial Entity', category: 'SMALL_BUSINESS_FIRM' };
  }
}

export async function verifyAadhaarCardRealtime(
  aadhaarNumber: string,
  enteredName: string,
  _city?: string,
  state?: string
): Promise<AadhaarVerificationResult> {
  const clean = aadhaarNumber.replace(/\s/g, '').replace(/\D/g, '');

  if (clean.length !== 12) {
    throw new Error('Aadhaar number must contain exactly 12 numerical digits.');
  }

  if (/^0|1/.test(clean)) {
    throw new Error('Invalid Aadhaar format: First digit cannot be 0 or 1.');
  }

  const isValidChecksum = validateVerhoeffAadhaar(clean);
  if (!isValidChecksum) {
    throw new Error('Invalid Aadhaar checksum (Verhoeff validation failed). Please verify the 12-digit number.');
  }

  const holderName = enteredName.trim().toUpperCase();
  if (!holderName) {
    throw new Error('Full Name as on Aadhaar Card is required.');
  }

  const formattedMasked = `XXXX XXXX ${clean.slice(-4)}`;
  const ref = `VERHOEFF-${Date.now().toString(36).toUpperCase()}`;

  return {
    isValid: true,
    aadhaarNumber: clean,
    maskedAadhaar: formattedMasked,
    holderName,
    state: state || '',
    verificationMethod: 'VERHOEFF_CHECKSUM_VALIDATION',
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    referenceId: ref,
    message: `Aadhaar checksum validated (Verhoeff pass) for ${holderName}.`
  };
}

export async function verifyPanCardRealtime(
  panNumber: string,
  enteredName: string,
  _isSmallBusiness = false
): Promise<PanVerificationResult> {
  const cleanPan = panNumber.trim().toUpperCase();

  if (!validatePanCardFormat(cleanPan)) {
    throw new Error('Invalid PAN format. PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).');
  }

  const holderName = enteredName.trim().toUpperCase();
  if (!holderName) {
    throw new Error('Taxpayer / Entity Name as on PAN Card is required.');
  }

  const entity = getPanEntityType(cleanPan);
  const ref = `PAN-${entity.category}-${Date.now().toString(36).toUpperCase()}`;

  return {
    isValid: true,
    panNumber: cleanPan,
    holderName,
    entityType: entity.category,
    panStatus: 'FORMAT_AND_ENTITY_VALIDATED',
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    nsdlRefNumber: ref,
    message: `PAN structure & entity classification verified: ${cleanPan} (${entity.type}).`
  };
}
