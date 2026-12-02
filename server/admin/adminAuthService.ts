import crypto from 'crypto';
import { dispatchFounderSecurityAlert } from './securityAlertService';
import { hashPassword, verifyPasswordHash } from '../db/firestoreService';

export type AdminRole = 'FOUNDER' | 'EMPLOYEE';

export type EmployeeSpecialization =
  | 'General Operations'
  | 'Customer Support'
  | 'Creator Success'
  | 'Growth & Marketing'
  | 'City Manager'
  | 'Business Development'
  | 'Logistics & Dispatch';

export type AdminPermission =
  // Operational Permissions (Available to Founder & Employees)
  | 'VIEW_USER_ANALYTICS'
  | 'VIEW_REQUEST_ANALYTICS'
  | 'VIEW_ORDER_ANALYTICS'
  | 'VIEW_CREATOR_ANALYTICS'
  | 'VIEW_BUSINESS_ANALYTICS'
  | 'VIEW_SUPPORT_DATA'
  | 'OPERATIONAL_EXPORTS'
  | 'MANAGE_SUPPORT_TICKETS'
  // Founder Only Permissions (STRICTLY FORBIDDEN to Employees)
  | 'FOUNDER_FULL_ACCESS'
  | 'VIEW_FINANCIAL_ANALYTICS'
  | 'VIEW_REVENUE'
  | 'VIEW_PAYMENTS'
  | 'VIEW_PAYOUTS'
  | 'VIEW_SETTLEMENTS'
  | 'VIEW_FINANCIAL_TRANSACTIONS'
  | 'EXPORT_FINANCIAL_DATA'
  | 'MANAGE_FINANCIAL_SETTINGS'
  | 'MANAGE_EMPLOYEES'
  | 'VIEW_AUDIT_LOGS';

export interface AdminUserRecord {
  id: string;
  employeeId: string;
  email: string;
  name: string;
  role: AdminRole;
  specialization?: EmployeeSpecialization;
  permissions: AdminPermission[];
  isActive: boolean;
  department: string;
  createdAt: string;
  lastLoginAt?: string;
  createdBy: string;
  notes?: string;
  passwordHash?: string;
  passwordSalt?: string;
}

export interface AuthContext {
  userId: string;
  employeeId?: string;
  email: string;
  name: string;
  role: AdminRole;
  permissions: AdminPermission[];
  isAuthenticated: boolean;
}

export const PRIMARY_FOUNDER_EMAIL = 'guptvikash17@gmail.com';
export const FOUNDER_EMAILS = ['guptvikash17@gmail.com'] as const;

export function isFounderEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === PRIMARY_FOUNDER_EMAIL;
}

const DEFAULT_EMPLOYEE_PERMISSIONS: AdminPermission[] = [
  'VIEW_USER_ANALYTICS',
  'VIEW_REQUEST_ANALYTICS',
  'VIEW_ORDER_ANALYTICS',
  'VIEW_CREATOR_ANALYTICS',
  'VIEW_BUSINESS_ANALYTICS',
  'VIEW_SUPPORT_DATA',
  'OPERATIONAL_EXPORTS',
  'MANAGE_SUPPORT_TICKETS',
];

const ALL_FOUNDER_PERMISSIONS: AdminPermission[] = [
  'FOUNDER_FULL_ACCESS',
  'VIEW_USER_ANALYTICS',
  'VIEW_REQUEST_ANALYTICS',
  'VIEW_ORDER_ANALYTICS',
  'VIEW_CREATOR_ANALYTICS',
  'VIEW_BUSINESS_ANALYTICS',
  'VIEW_SUPPORT_DATA',
  'OPERATIONAL_EXPORTS',
  'MANAGE_SUPPORT_TICKETS',
  'VIEW_FINANCIAL_ANALYTICS',
  'VIEW_REVENUE',
  'VIEW_PAYMENTS',
  'VIEW_PAYOUTS',
  'VIEW_SETTLEMENTS',
  'VIEW_FINANCIAL_TRANSACTIONS',
  'EXPORT_FINANCIAL_DATA',
  'MANAGE_FINANCIAL_SETTINGS',
  'MANAGE_EMPLOYEES',
  'VIEW_AUDIT_LOGS',
];

const employeeRegistry = new Map<string, AdminUserRecord>();

// Bootstrap strictly the single authorized Founder account (guptvikash17@gmail.com)
const bootstrapFounderAccounts = () => {
  const founders: AdminUserRecord[] = [
    {
      id: 'admin_founder_vikash',
      employeeId: 'NVL-FND-0001',
      email: PRIMARY_FOUNDER_EMAIL,
      name: 'Vikash Gupta',
      role: 'FOUNDER',
      permissions: ALL_FOUNDER_PERMISSIONS,
      isActive: true,
      department: 'Executive / Platform Leadership',
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'System Root Bootstrap',
      notes: 'Sole Authorized Founder & Chief Architect with complete administrative & financial clearance.'
    }
  ];

  for (const founder of founders) {
    employeeRegistry.set(founder.email.toLowerCase(), founder);
  }
};

bootstrapFounderAccounts();

/**
 * Strip credential hashes before returning employee records to UI
 */
function sanitizeAdminRecord(rec: AdminUserRecord): AdminUserRecord {
  const { passwordHash: _ph, passwordSalt: _ps, ...safe } = rec;
  return safe;
}

export function getEmployeeByIdentifier(identifier?: string | null): AdminUserRecord | undefined {
  const clean = (identifier || '').trim().toLowerCase();
  if (!clean) return undefined;
  const direct = employeeRegistry.get(clean);
  if (direct) return direct;
  for (const emp of employeeRegistry.values()) {
    if (emp.employeeId.toLowerCase() === clean || emp.id.toLowerCase() === clean) {
      return emp;
    }
  }
  return undefined;
}

/**
 * Resolve authenticated user & verify admin authorization against registry
 */
export function resolveAdminAuth(
  providedEmailOrId?: string,
  providedUserId?: string,
  adminSecretHeader?: string
): AuthContext {
  const queryTerm = (providedEmailOrId || '').toLowerCase().trim();
  const envSecret = (process.env.NVIEL_ADMIN_SECRET || '').trim();

  if (adminSecretHeader && envSecret && envSecret.length >= 32) {
    const providedBuf = Buffer.from(adminSecretHeader, 'utf8');
    const expectedBuf = Buffer.from(envSecret, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      // Even with a valid admin secret, never allow impersonating Founder with any other Gmail
      if (queryTerm && queryTerm.includes('@') && !isFounderEmail(queryTerm)) {
        return {
          userId: providedUserId || 'unauthorized',
          email: queryTerm,
          name: 'Unauthorized Account',
          role: 'EMPLOYEE',
          permissions: [],
          isAuthenticated: false
        };
      }
      return {
        userId: 'admin_service_root',
        employeeId: 'NVL-FND-0001',
        email: PRIMARY_FOUNDER_EMAIL,
        name: 'Vikash Gupta (Founder Clearance)',
        role: 'FOUNDER',
        permissions: ALL_FOUNDER_PERMISSIONS,
        isAuthenticated: true
      };
    }
  }

  if (isFounderEmail(queryTerm)) {
    const founderRecord = employeeRegistry.get(PRIMARY_FOUNDER_EMAIL);
    return {
      userId: founderRecord?.id || 'admin_founder_vikash',
      employeeId: founderRecord?.employeeId || 'NVL-FND-0001',
      email: PRIMARY_FOUNDER_EMAIL,
      name: founderRecord?.name || 'Vikash Gupta',
      role: 'FOUNDER',
      permissions: ALL_FOUNDER_PERMISSIONS,
      isAuthenticated: true
    };
  }

  const employee =
    (queryTerm ? getEmployeeByIdentifier(queryTerm) : undefined) ||
    (providedUserId ? getEmployeeByIdentifier(providedUserId) : undefined);

  if (employee && employee.role === 'EMPLOYEE') {
    const hasAssignedPermissions = Array.isArray(employee.permissions) && employee.permissions.length > 0;
    if (!employee.isActive || !hasAssignedPermissions) {
      return {
        userId: employee.id,
        employeeId: employee.employeeId,
        email: employee.email,
        name: employee.name,
        role: 'EMPLOYEE',
        permissions: [],
        isAuthenticated: false
      };
    }

    return {
      userId: employee.id,
      employeeId: employee.employeeId,
      email: employee.email,
      name: employee.name,
      role: 'EMPLOYEE',
      permissions: employee.permissions,
      isAuthenticated: true
    };
  }

  return {
    userId: providedUserId || 'anonymous',
    email: queryTerm || '',
    name: 'Guest / Customer',
    role: 'EMPLOYEE',
    permissions: [],
    isAuthenticated: false
  };
}

/**
 * Verify employee/staff password or passcode credentials against registered hash.
 * Strictly requires an active employee account with explicit authorized permissions.
 */
export function verifyEmployeePassword(identifier: string, passwordOrPasscode: string): boolean {
  const emp = getEmployeeByIdentifier(identifier);
  if (!emp || emp.role !== 'EMPLOYEE' || !emp.isActive) return false;
  if (!Array.isArray(emp.permissions) || emp.permissions.length === 0) return false;
  if (!emp.passwordHash || !emp.passwordSalt) {
    // Accounts without an assigned staff passcode must sign in via verified Google / Firebase OAuth
    return false;
  }
  return verifyPasswordHash(passwordOrPasscode, emp.passwordSalt, emp.passwordHash);
}

/**
 * Check if the given context has the required permission
 */
export function hasPermission(context: AuthContext, permission: AdminPermission): boolean {
  if (!context.isAuthenticated) return false;
  if (context.role === 'FOUNDER') return true;
  return context.permissions.includes(permission);
}

/**
 * Employee Management Operations (Founder ONLY)
 */
export function listAllEmployees(context: AuthContext): AdminUserRecord[] {
  if (!hasPermission(context, 'MANAGE_EMPLOYEES')) {
    throw new Error('UNAUTHORIZED_FINANCIAL_OR_ADMIN_ACTION: Only the Founder can view the employee directory.');
  }
  return Array.from(employeeRegistry.values()).map(sanitizeAdminRecord);
}

export function createEmployeeAccount(
  context: AuthContext,
  data: {
    name: string;
    email: string;
    department: string;
    specialization?: EmployeeSpecialization;
    permissions?: AdminPermission[];
    notes?: string;
    passcode?: string;
  }
): AdminUserRecord {
  if (!hasPermission(context, 'MANAGE_EMPLOYEES')) {
    throw new Error('UNAUTHORIZED_ACTION: Only the Founder can create employee accounts.');
  }

  const cleanEmail = data.email.toLowerCase().trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please provide a valid company or employee email address.');
  }

  if (isFounderEmail(cleanEmail) || employeeRegistry.has(cleanEmail)) {
    throw new Error(`An internal account already exists for ${cleanEmail}.`);
  }

  const rawPermissions = data.permissions;
  const sanitizedPermissions = (rawPermissions || DEFAULT_EMPLOYEE_PERMISSIONS).filter(
    perm => !perm.includes('FINANCIAL') && !perm.includes('REVENUE') && !perm.includes('PAYMENT') && !perm.includes('PAYOUT') && !perm.includes('SETTLEMENT') && perm !== 'FOUNDER_FULL_ACCESS' && perm !== 'MANAGE_EMPLOYEES' && perm !== 'VIEW_AUDIT_LOGS'
  );

  if (rawPermissions !== undefined && sanitizedPermissions.length === 0) {
    throw new Error('Employees must be granted at least one authorized operational permission.');
  }

  let passwordFields: { passwordHash?: string; passwordSalt?: string } = {};
  if (data.passcode && data.passcode.trim().length >= 8) {
    const { hash, salt } = hashPassword(data.passcode.trim());
    passwordFields = { passwordHash: hash, passwordSalt: salt };
  }

  const nextEmpNum = 1001 + Array.from(employeeRegistry.values()).filter((e) => e.role === 'EMPLOYEE').length;
  const newEmp: AdminUserRecord = {
    id: `emp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    employeeId: `NVL-EMP-${nextEmpNum}`,
    email: cleanEmail,
    name: data.name.trim(),
    role: 'EMPLOYEE',
    specialization: data.specialization || 'General Operations',
    permissions: sanitizedPermissions.length > 0 ? sanitizedPermissions : [...DEFAULT_EMPLOYEE_PERMISSIONS],
    isActive: true,
    department: data.department.trim() || 'Operations',
    createdAt: new Date().toISOString(),
    createdBy: context.name || 'Founder',
    notes: data.notes || '',
    ...passwordFields
  };

  employeeRegistry.set(cleanEmail, newEmp);
  return sanitizeAdminRecord(newEmp);
}

export function updateEmployeeAccount(
  context: AuthContext,
  employeeId: string,
  updates: {
    name?: string;
    department?: string;
    specialization?: EmployeeSpecialization;
    permissions?: AdminPermission[];
    isActive?: boolean;
    notes?: string;
    passcode?: string;
  }
): AdminUserRecord {
  if (!hasPermission(context, 'MANAGE_EMPLOYEES')) {
    throw new Error('UNAUTHORIZED_ACTION: Only the Founder can modify employee roles and permissions.');
  }

  let foundEmail = '';
  for (const [email, emp] of employeeRegistry.entries()) {
    if (emp.id === employeeId) {
      foundEmail = email;
      break;
    }
  }

  if (!foundEmail) {
    throw new Error('Employee record not found.');
  }

  const current = employeeRegistry.get(foundEmail)!;
  if (current.role === 'FOUNDER') {
    throw new Error('Founder master permissions cannot be modified.');
  }

  let newPerms = current.permissions;
  if (updates.permissions) {
    newPerms = updates.permissions.filter(
      perm => !perm.includes('FINANCIAL') && !perm.includes('REVENUE') && !perm.includes('PAYMENT') && !perm.includes('PAYOUT') && !perm.includes('SETTLEMENT') && perm !== 'FOUNDER_FULL_ACCESS' && perm !== 'MANAGE_EMPLOYEES' && perm !== 'VIEW_AUDIT_LOGS'
    );
  }

  let passwordFields: { passwordHash?: string; passwordSalt?: string } = {};
  if (updates.passcode && updates.passcode.trim().length >= 8) {
    const { hash, salt } = hashPassword(updates.passcode.trim());
    passwordFields = { passwordHash: hash, passwordSalt: salt };
  }

  const updated: AdminUserRecord = {
    ...current,
    name: updates.name ? updates.name.trim() : current.name,
    department: updates.department ? updates.department.trim() : current.department,
    specialization: updates.specialization || current.specialization,
    permissions: newPerms,
    isActive: updates.isActive !== undefined ? updates.isActive : current.isActive,
    notes: updates.notes !== undefined ? updates.notes : current.notes,
    ...passwordFields
  };

  employeeRegistry.set(foundEmail, updated);
  return sanitizeAdminRecord(updated);
}

export function deleteEmployeeAccount(context: AuthContext, employeeId: string): boolean {
  if (!hasPermission(context, 'MANAGE_EMPLOYEES')) {
    throw new Error('UNAUTHORIZED_ACTION: Only the Founder can revoke employee access.');
  }

  for (const [email, emp] of employeeRegistry.entries()) {
    if (emp.id === employeeId) {
      if (emp.role === 'FOUNDER') {
        throw new Error('Founder master record cannot be deleted.');
      }
      employeeRegistry.delete(email);
      return true;
    }
  }
  return false;
}

// =========================================================================
// FOUNDER SECURE PROFILE & BANK ACCOUNT REPOSITORY
// =========================================================================

export interface FounderBankDetails {
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  maskedAccountNumber: string;
  ifscCode: string;
  accountType: string;
  upiId: string;
  panNumber: string;
  kycStatus: 'VERIFIED' | 'PENDING' | 'ACTION_REQUIRED';
  settlementMode: 'founder_phase1' | 'company_phase2';
  lastUpdated: string;
  updatedBy: string;
  platformFeeSharePercent: number; // 5.0%
}

export interface FounderProfileDetails {
  name: string;
  email: string;
  title: string;
  phone: string;
  bio: string;
  location: string;
  securityLevel: string;
  twoFactorEnabled: boolean;
  clearanceRole: 'FOUNDER';
  lastUpdated: string;
}

const envFounderAcc = process.env.NVIEL_FOUNDER_ACCOUNT_NUMBER || process.env.NVIEL_BANK_ACCOUNT || '';
const envFounderIfsc = process.env.NVIEL_FOUNDER_IFSC || process.env.NVIEL_BANK_IFSC || '';
const envFounderUpi = process.env.NVIEL_FOUNDER_UPI_ID || process.env.NVIEL_UPI_ID || '';
const envFounderBank = process.env.NVIEL_FOUNDER_BANK_NAME || '';
const envFounderHolder = process.env.NVIEL_FOUNDER_HOLDER_NAME || 'Vikash Gupta';
const envFounderPan = process.env.NVIEL_FOUNDER_PAN || '';
const envFounderPhone = process.env.NVIEL_FOUNDER_PHONE || '';

let activeFounderBankDetails: FounderBankDetails = {
  bankName: envFounderBank,
  accountHolderName: envFounderHolder,
  accountNumber: envFounderAcc,
  maskedAccountNumber: envFounderAcc.length > 4 ? `•••• •••• ${envFounderAcc.slice(-4)}` : 'Not Configured',
  ifscCode: envFounderIfsc,
  accountType: 'Phase 1: Founder Individual & Sole-Proprietorship Settlement Node',
  upiId: envFounderUpi,
  panNumber: envFounderPan,
  kycStatus: envFounderAcc && envFounderIfsc ? 'VERIFIED' : 'ACTION_REQUIRED',
  settlementMode: 'founder_phase1',
  lastUpdated: new Date().toISOString(),
  updatedBy: envFounderAcc ? 'Founder Settlement Environment Profile' : 'Pending Configuration',
  platformFeeSharePercent: 5.0
};

let activeFounderProfile: FounderProfileDetails = {
  name: 'Vikash Gupta',
  email: PRIMARY_FOUNDER_EMAIL,
  title: 'Founder, CEO & Chief Platform Architect',
  phone: envFounderPhone,
  bio: 'Architecting NVIEL: World\'s First Hyper-Personalized Custom Creations Ecosystem.',
  location: 'Mumbai / Bangalore, India',
  securityLevel: 'LEVEL_5_EXECUTIVE_ROOT',
  twoFactorEnabled: true,
  clearanceRole: 'FOUNDER',
  lastUpdated: new Date().toISOString()
};

export function getFounderProfile(context: AuthContext): FounderProfileDetails {
  if (!context.isAuthenticated || context.role !== 'FOUNDER') {
    return {
      ...activeFounderProfile,
      phone: activeFounderProfile.phone ? '+91 ••••• •••••' : '',
      email: 'Protected Root'
    };
  }
  return { ...activeFounderProfile };
}

export function updateFounderProfile(
  context: AuthContext,
  updates: Partial<FounderProfileDetails>,
  meta?: { ipAddress?: string; userAgent?: string }
): FounderProfileDetails {
  if (!context.isAuthenticated || context.role !== 'FOUNDER') {
    dispatchFounderSecurityAlert({
      employeeEmail: context.email || 'unauthorized_user',
      employeeName: context.name || 'Unknown Employee',
      employeeId: context.userId || 'emp_unknown',
      attemptedAction: 'MODIFY_FOUNDER_PROFILE',
      targetResource: 'Profile & Executive Credentials',
      ipAddress: meta?.ipAddress || '127.0.0.1',
      userAgent: meta?.userAgent,
      payloadDetails: updates
    });

    throw new Error('SECURITY_BREACH_DETECTED: Employees are strictly forbidden from modifying Founder Profile information. An urgent alert has been dispatched to the Founder.');
  }

  activeFounderProfile = {
    ...activeFounderProfile,
    name: updates.name ? updates.name.trim() : activeFounderProfile.name,
    title: updates.title ? updates.title.trim() : activeFounderProfile.title,
    phone: updates.phone !== undefined ? updates.phone.trim() : activeFounderProfile.phone,
    bio: updates.bio ? updates.bio.trim() : activeFounderProfile.bio,
    location: updates.location ? updates.location.trim() : activeFounderProfile.location,
    lastUpdated: new Date().toISOString()
  };

  return { ...activeFounderProfile };
}

export function getFounderBankDetails(
  context: AuthContext,
  meta?: { ipAddress?: string; userAgent?: string }
): FounderBankDetails {
  if (!context.isAuthenticated || context.role !== 'FOUNDER') {
    dispatchFounderSecurityAlert({
      employeeEmail: context.email || 'unauthorized_user',
      employeeName: context.name || 'Unknown Employee',
      employeeId: context.userId || 'emp_unknown',
      attemptedAction: 'READ_FOUNDER_BANK_ACCOUNT',
      targetResource: 'Bank Account & Settlement Configuration',
      ipAddress: meta?.ipAddress || '127.0.0.1',
      userAgent: meta?.userAgent
    });

    throw new Error('SECURITY_BREACH_DETECTED: Employee accounts have zero authorization to view Founder Bank Account Information. This unauthorized access attempt was logged and dispatched to the Founder.');
  }

  return { ...activeFounderBankDetails };
}

export function updateFounderBankDetails(
  context: AuthContext,
  updates: Partial<FounderBankDetails>,
  meta?: { ipAddress?: string; userAgent?: string }
): FounderBankDetails {
  if (!context.isAuthenticated || context.role !== 'FOUNDER') {
    dispatchFounderSecurityAlert({
      employeeEmail: context.email || 'unauthorized_user',
      employeeName: context.name || 'Unknown Employee',
      employeeId: context.userId || 'emp_unknown',
      attemptedAction: 'MODIFY_FOUNDER_BANK_ACCOUNT',
      targetResource: 'Bank Account & 5% Fee Routing Node',
      ipAddress: meta?.ipAddress || '127.0.0.1',
      userAgent: meta?.userAgent,
      payloadDetails: updates
    });

    throw new Error('SECURITY_BREACH_DETECTED: Employees are strictly forbidden from modifying Founder Bank Account Information or 5% fee routing. An emergency security alert has been dispatched to the Founder.');
  }

  const cleanAccNum = updates.accountNumber ? updates.accountNumber.trim().replace(/\s+/g, '') : activeFounderBankDetails.accountNumber;
  const masked = cleanAccNum.length > 4 ? `•••• •••• ${cleanAccNum.slice(-4)}` : 'Not Configured';

  activeFounderBankDetails = {
    ...activeFounderBankDetails,
    bankName: updates.bankName ? updates.bankName.trim() : activeFounderBankDetails.bankName,
    accountHolderName: updates.accountHolderName ? updates.accountHolderName.trim() : activeFounderBankDetails.accountHolderName,
    accountNumber: cleanAccNum,
    maskedAccountNumber: masked,
    ifscCode: updates.ifscCode ? updates.ifscCode.trim().toUpperCase() : activeFounderBankDetails.ifscCode,
    accountType: updates.accountType ? updates.accountType.trim() : activeFounderBankDetails.accountType,
    upiId: updates.upiId !== undefined ? updates.upiId.trim() : activeFounderBankDetails.upiId,
    panNumber: updates.panNumber !== undefined ? updates.panNumber.trim().toUpperCase() : activeFounderBankDetails.panNumber,
    kycStatus: cleanAccNum && (updates.ifscCode || activeFounderBankDetails.ifscCode) ? 'VERIFIED' : activeFounderBankDetails.kycStatus,
    settlementMode: updates.settlementMode || activeFounderBankDetails.settlementMode,
    lastUpdated: new Date().toISOString(),
    updatedBy: `${context.name} (${context.email})`
  };

  return { ...activeFounderBankDetails };
}
