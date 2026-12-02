import { initializeApp, getApps, cert, applicationDefault, App, ServiceAccount } from 'firebase-admin/app';
import { getFirestore, Firestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// Types for NVIEL Multi-Role Architecture
export type AuthRole = 'CUSTOMER' | 'INDIVIDUAL_CREATOR' | 'SMALL_BUSINESS' | 'EMPLOYEE' | 'FOUNDER';

export interface UserEntity {
  id: string;
  auth_provider: 'google' | 'phone' | 'password' | 'admin' | 'firebase';
  provider_user_id: string;
  email: string;
  email_verified: boolean;
  phone?: string;
  phone_verified?: boolean;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  status: 'active' | 'suspended' | 'pending';
  name: string;
  avatar?: string;
  city?: string;
  state?: string;
  businessName?: string;
  welcomeShown?: boolean;
  created_at: string;
  updated_at: string;
  last_login_at?: string;
}

export interface AuthIdentityEntity {
  id: string;
  userId: string;
  provider: 'google' | 'phone' | 'password' | 'firebase';
  provider_user_id: string;
  email?: string;
  password_hash?: string;
  password_salt?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerProfileEntity {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  defaultAddressId?: string;
  preferences?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreatorProfileEntity {
  id: string;
  userId: string;
  artisanName: string;
  email?: string;
  phone?: string;
  specialties?: string;
  bio?: string;
  city?: string;
  rating?: number;
  ordersCompleted?: number;
  bankDetails?: Record<string, any>;
  onboardingFee?: Record<string, any>;
  monthlyMaintenance?: Record<string, any>;
  aadhaarStatus?: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessProfileEntity {
  id: string;
  userId: string;
  businessName: string;
  email?: string;
  phone?: string;
  gstin?: string;
  craftType?: string;
  city?: string;
  workshopCapacity?: number;
  bankDetails?: Record<string, any>;
  onboardingFee?: Record<string, any>;
  monthlyMaintenance?: Record<string, any>;
  verified?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SessionEntity {
  id: string; // sessionId
  token_hash: string;
  userId: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  email: string;
  name: string;
  expires_at: string;
  created_at: string;
  last_active_at: string;
  ip_address?: string;
  user_agent?: string;
  revoked: boolean;
}

export interface OAuthAccountEntity {
  id: string;
  userId: string;
  provider: 'google';
  provider_user_id: string;
  email: string;
  email_verified: boolean;
  name?: string;
  avatar?: string;
  created_at: string;
}

export interface AddressEntity {
  id: string;
  userId: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state?: string;
  pincode: string;
  isDefault?: boolean;
  created_at: string;
}

export interface NotificationEntity {
  id: string;
  userId: string;
  recipientId?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  linkUrl?: string;
  created_at: string;
}

const PUBLIC_PROFILE_PII_FIELDS = [
  'email',
  'phone',
  'whatsappNumber',
  'workshopAddress',
  'address',
  'pincode',
  'bankDetails',
  'bankAccount',
  'aadhaarNumber',
  'aadhaarFrontUrl',
  'aadhaarBackUrl',
  'panNumber'
] as const;

const REQUEST_PII_FIELDS = [
  'customerEmail',
  'customerPhone',
  'deliveryAddress',
  'customerPincode',
  'customerLocationAddress',
  'smsRecipientPhone'
] as const;

let adminAppInstance: App | null = null;
let dbInstance: Firestore | null = null;
let adminFirestoreDenied = false;
let hasLoggedAdminDeniedNotice = false;
let hasLoggedCustomTokenNotice = false;

// Thread-safe runtime collection store (automatically mirrors Firestore & handles Starter-Tier environments without Admin IAM)
const runtimeCollections = new Map<string, Map<string, any>>();

export function getRuntimeCollection(name: string): Map<string, any> {
  let col = runtimeCollections.get(name);
  if (!col) {
    col = new Map<string, any>();
    runtimeCollections.set(name, col);
  }
  return col;
}

export function isAdminPermissionError(err: any): boolean {
  const code = err?.code;
  const msg = String(err?.message || err || '');
  return (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Could not load the default credentials') ||
    msg.includes('Caller does not have required permission')
  );
}

export function handleAdminFirestoreFailure(err: any, context: string): void {
  if (isAdminPermissionError(err)) {
    adminFirestoreDenied = true;
    if (!hasLoggedAdminDeniedNotice) {
      hasLoggedAdminDeniedNotice = true;
      console.info(
        `ℹ️ [NVIEL Storage] Admin SDK Firestore unavailable (${context}); using live server memory store + Client SDK Firestore sync.`
      );
    }
    return;
  }
  console.warn(`[Firestore Admin Notice - ${context}]:`, err?.message || err);
}

export async function withAdminDb<T>(
  context: string,
  fn: (db: Firestore) => Promise<T>,
  fallbackValue: T
): Promise<T> {
  if (adminFirestoreDenied) return fallbackValue;
  try {
    const db = getServerFirestore();
    return await fn(db);
  } catch (err) {
    handleAdminFirestoreFailure(err, context);
    return fallbackValue;
  }
}

function readAppletFirebaseConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (err) {
    console.warn('[Firestore Admin Config Warning]:', err);
  }
  return {};
}

function resolveServiceAccountFromEnv(): ServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return null;

  try {
    if (raw.startsWith('{')) {
      return JSON.parse(raw) as ServiceAccount;
    }

    const resolvedPath = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
      return JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as ServiceAccount;
    }

    const decoded = Buffer.from(raw, 'base64').toString('utf8').trim();
    if (decoded.startsWith('{')) {
      return JSON.parse(decoded) as ServiceAccount;
    }
  } catch (err) {
    console.warn('[FIREBASE_SERVICE_ACCOUNT Parse Warning]: Falling back to Application Default Credentials.', err);
  }
  return null;
}

export function getAdminApp(): App {
  if (adminAppInstance) return adminAppInstance;

  const appName = 'nviel-admin-app';
  const existing = getApps().find((a) => a.name === appName);
  if (existing) {
    adminAppInstance = existing;
    return adminAppInstance;
  }

  const appletConfig = readAppletFirebaseConfig();
  const serviceAccount = resolveServiceAccountFromEnv();
  const projectId =
    (serviceAccount as any)?.project_id ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    appletConfig.projectId;

  const credential = serviceAccount ? cert(serviceAccount) : applicationDefault();

  adminAppInstance = initializeApp(
    {
      credential,
      ...(projectId ? { projectId } : {})
    },
    appName
  );

  return adminAppInstance;
}

export function getServerFirestore(): Firestore {
  if (dbInstance) return dbInstance;

  try {
    const app = getAdminApp();
    const appletConfig = readAppletFirebaseConfig();
    const databaseId = appletConfig.firestoreDatabaseId;

    dbInstance = databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);

    try {
      dbInstance.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if Firestore settings were already initialized on this instance
    }

    return dbInstance;
  } catch (err) {
    console.error('[Firestore Admin Service Init Error]:', err);
    throw err;
  }
}

/**
 * Mint a Firebase Custom Auth Token for the browser client if Service Account IAM signing is configured.
 * Returns null cleanly when using client-native Firebase Auth on Starter Tier.
 */
export async function mintFirebaseCustomToken(
  uid: string,
  claims?: Record<string, any>
): Promise<string | null> {
  if (!uid) return null;
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    return null;
  }
  try {
    const auth = getAuth(getAdminApp());
    return await auth.createCustomToken(uid, cleanFirestoreData(claims || {}));
  } catch (err: any) {
    if (!hasLoggedCustomTokenNotice) {
      hasLoggedCustomTokenNotice = true;
      console.warn(
        '[Firebase Custom Token Mint Notice]: Using client-native Firebase Auth tokens:',
        err?.message || err
      );
    }
    return null;
  }
}

/**
 * Verify a Firebase ID Token cryptographically via Firebase Admin Auth (works without Service Account IAM).
 */
export async function verifyFirebaseIdToken(idToken: string) {
  const auth = getAuth(getAdminApp());
  return await auth.verifyIdToken(idToken);
}

// ----------------------------------------------------------------------
// Password Cryptography (OWASP recommended scrypt with 16-byte random salt)
// ----------------------------------------------------------------------
export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  try {
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
  } catch {
    return false;
  }
}

export function sha256(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function cleanFirestoreData<T extends Record<string, any>>(data: T): T {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      if (value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
        result[key] = cleanFirestoreData(value);
      } else {
        result[key] = value;
      }
    }
  }
  return result as T;
}

export function stripPublicProfilePii<T extends Record<string, any>>(data: T): T {
  const sanitized: Record<string, any> = { ...data };
  for (const field of PUBLIC_PROFILE_PII_FIELDS) {
    delete sanitized[field];
  }
  return cleanFirestoreData(sanitized) as T;
}

export function sanitizeRequestForFirestore(req: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = { ...req };
  for (const field of REQUEST_PII_FIELDS) {
    delete sanitized[field];
  }
  if (Array.isArray(sanitized.bids)) {
    sanitized.bids = sanitized.bids.map((b: any) => {
      if (!b || typeof b !== 'object') return b;
      const { creatorEmail: _ce, creatorPhone: _cp, ...safeBid } = b;
      return safeBid;
    });
  }
  if (sanitized.deliveryLogistics && typeof sanitized.deliveryLogistics === 'object') {
    const {
      riderPhone: _rp,
      otpForDelivery: _otp,
      pickupOtp: _potp,
      senderAddress: _sa,
      recipientAddress: _ra,
      ...safeLogistics
    } = sanitized.deliveryLogistics;
    sanitized.deliveryLogistics = safeLogistics;
  }
  return cleanFirestoreData(sanitized);
}

// ----------------------------------------------------------------------
// Users Collection Operations
// ----------------------------------------------------------------------
export async function createUser(user: UserEntity): Promise<UserEntity> {
  const cleaned = cleanFirestoreData(user);
  getRuntimeCollection('users').set(user.id, cleaned);
  await withAdminDb('createUser', async (db) => {
    await db.collection('users').doc(user.id).set(cleaned, { merge: true });
  }, undefined);
  return user;
}

export async function getUserById(userId: string): Promise<UserEntity | null> {
  const cached = getRuntimeCollection('users').get(userId);
  const fromDb = await withAdminDb('getUserById', async (db) => {
    const snap = await db.collection('users').doc(userId).get();
    if (!snap.exists) return null;
    const data = snap.data() as UserEntity;
    getRuntimeCollection('users').set(userId, data);
    return data;
  }, null);
  return fromDb || cached || null;
}

export async function getUserByEmail(email: string): Promise<UserEntity | null> {
  const cleanEmail = email.trim().toLowerCase();
  for (const u of getRuntimeCollection('users').values()) {
    if ((u.email || '').trim().toLowerCase() === cleanEmail) {
      return u as UserEntity;
    }
  }
  return await withAdminDb('getUserByEmail', async (db) => {
    const snap = await db.collection('users').where('email', '==', cleanEmail).limit(1).get();
    if (snap.empty) return null;
    const data = snap.docs[0].data() as UserEntity;
    getRuntimeCollection('users').set(data.id, data);
    return data;
  }, null);
}

export async function getUserByPhone(phone: string): Promise<UserEntity | null> {
  const target = phone.trim();
  for (const u of getRuntimeCollection('users').values()) {
    if ((u.phone || '').trim() === target) {
      return u as UserEntity;
    }
  }
  return await withAdminDb('getUserByPhone', async (db) => {
    const snap = await db.collection('users').where('phone', '==', target).limit(1).get();
    if (snap.empty) return null;
    const data = snap.docs[0].data() as UserEntity;
    getRuntimeCollection('users').set(data.id, data);
    return data;
  }, null);
}

export async function updateUser(userId: string, updates: Partial<UserEntity>): Promise<void> {
  const patch = cleanFirestoreData({
    ...updates,
    updated_at: new Date().toISOString()
  });
  const col = getRuntimeCollection('users');
  const existing = col.get(userId) || {};
  col.set(userId, { ...existing, ...patch });

  await withAdminDb('updateUser', async (db) => {
    await db.collection('users').doc(userId).set(patch, { merge: true });
  }, undefined);
}

export async function recordLastLogin(userId: string): Promise<void> {
  const now = new Date().toISOString();
  const col = getRuntimeCollection('users');
  const existing = col.get(userId);
  if (existing) {
    col.set(userId, { ...existing, last_login_at: now, updated_at: now });
  }
  await withAdminDb('recordLastLogin', async (db) => {
    await db.collection('users').doc(userId).set({
      last_login_at: now,
      updated_at: now
    }, { merge: true });
  }, undefined);
}

export function listRuntimeUsers(): UserEntity[] {
  return Array.from(getRuntimeCollection('users').values()) as UserEntity[];
}

// ----------------------------------------------------------------------
// Auth Identities Collection Operations
// ----------------------------------------------------------------------
export async function createAuthIdentity(identity: AuthIdentityEntity): Promise<void> {
  const cleaned = cleanFirestoreData(identity);
  getRuntimeCollection('auth_identities').set(identity.id, cleaned);
  await withAdminDb('createAuthIdentity', async (db) => {
    await db.collection('auth_identities').doc(identity.id).set(cleaned, { merge: true });
  }, undefined);
}

export async function getAuthIdentity(id: string): Promise<AuthIdentityEntity | null> {
  const cached = getRuntimeCollection('auth_identities').get(id);
  if (cached) return cached as AuthIdentityEntity;
  return await withAdminDb('getAuthIdentity', async (db) => {
    const snap = await db.collection('auth_identities').doc(id).get();
    if (!snap.exists) return null;
    const data = snap.data() as AuthIdentityEntity;
    getRuntimeCollection('auth_identities').set(id, data);
    return data;
  }, null);
}

export async function getAuthIdentityByEmail(email: string): Promise<AuthIdentityEntity | null> {
  const cleanEmail = email.trim().toLowerCase();
  for (const item of getRuntimeCollection('auth_identities').values()) {
    if (item.email === cleanEmail && item.provider === 'password') {
      return item as AuthIdentityEntity;
    }
  }
  return await withAdminDb('getAuthIdentityByEmail', async (db) => {
    const snap = await db
      .collection('auth_identities')
      .where('email', '==', cleanEmail)
      .where('provider', '==', 'password')
      .limit(1)
      .get();
    if (snap.empty) return null;
    const data = snap.docs[0].data() as AuthIdentityEntity;
    getRuntimeCollection('auth_identities').set(data.id, data);
    return data;
  }, null);
}

export async function updateAuthIdentityPassword(
  email: string,
  passwordSalt: string,
  passwordHash: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const id = `password_${cleanEmail}`;
  const now = new Date().toISOString();
  const col = getRuntimeCollection('auth_identities');
  const existing = col.get(id);
  if (existing) {
    col.set(id, {
      ...existing,
      password_salt: passwordSalt,
      password_hash: passwordHash,
      updated_at: now
    });
  }
  await withAdminDb('updateAuthIdentityPassword', async (db) => {
    await db.collection('auth_identities').doc(id).set(
      {
        password_salt: passwordSalt,
        password_hash: passwordHash,
        updated_at: now
      },
      { merge: true }
    );
  }, undefined);
}

// ----------------------------------------------------------------------
// Role-Specific Profile Operations (PII Stripped on Public Profiles)
// ----------------------------------------------------------------------
export async function upsertCustomerProfile(profile: CustomerProfileEntity): Promise<void> {
  const cleaned = cleanFirestoreData(profile);
  getRuntimeCollection('customer_profiles').set(profile.id, cleaned);
  await withAdminDb('upsertCustomerProfile', async (db) => {
    await db.collection('customer_profiles').doc(profile.id).set(cleaned, { merge: true });
  }, undefined);
}

export async function getCustomerProfile(userId: string): Promise<CustomerProfileEntity | null> {
  const cached = getRuntimeCollection('customer_profiles').get(userId);
  if (cached) return cached as CustomerProfileEntity;
  return await withAdminDb('getCustomerProfile', async (db) => {
    const snap = await db.collection('customer_profiles').doc(userId).get();
    if (!snap.exists) return null;
    const data = snap.data() as CustomerProfileEntity;
    getRuntimeCollection('customer_profiles').set(userId, data);
    return data;
  }, null);
}

export async function upsertCreatorProfile(profile: CreatorProfileEntity): Promise<void> {
  const sanitized = stripPublicProfilePii(profile);
  getRuntimeCollection('creator_profiles').set(profile.id, sanitized);
  await withAdminDb('upsertCreatorProfile', async (db) => {
    await db.collection('creator_profiles').doc(profile.id).set(sanitized, { merge: true });
  }, undefined);
}

export async function getCreatorProfile(userId: string): Promise<CreatorProfileEntity | null> {
  const cached = getRuntimeCollection('creator_profiles').get(userId);
  if (cached) return cached as CreatorProfileEntity;
  return await withAdminDb('getCreatorProfile', async (db) => {
    const snap = await db.collection('creator_profiles').doc(userId).get();
    if (!snap.exists) return null;
    const data = snap.data() as CreatorProfileEntity;
    getRuntimeCollection('creator_profiles').set(userId, data);
    return data;
  }, null);
}

export async function upsertBusinessProfile(profile: BusinessProfileEntity): Promise<void> {
  const sanitized = stripPublicProfilePii(profile);
  getRuntimeCollection('business_profiles').set(profile.id, sanitized);
  await withAdminDb('upsertBusinessProfile', async (db) => {
    await db.collection('business_profiles').doc(profile.id).set(sanitized, { merge: true });
  }, undefined);
}

export async function getBusinessProfile(userId: string): Promise<BusinessProfileEntity | null> {
  const cached = getRuntimeCollection('business_profiles').get(userId);
  if (cached) return cached as BusinessProfileEntity;
  return await withAdminDb('getBusinessProfile', async (db) => {
    const snap = await db.collection('business_profiles').doc(userId).get();
    if (!snap.exists) return null;
    const data = snap.data() as BusinessProfileEntity;
    getRuntimeCollection('business_profiles').set(userId, data);
    return data;
  }, null);
}

// ----------------------------------------------------------------------
// Persistent Horizontally Scalable Sessions
// ----------------------------------------------------------------------
export async function createSessionRecord(session: SessionEntity): Promise<void> {
  const cleaned = cleanFirestoreData(session);
  getRuntimeCollection('sessions').set(session.id, cleaned);
  await withAdminDb('createSessionRecord', async (db) => {
    await db.collection('sessions').doc(session.id).set(cleaned);
  }, undefined);
}

export async function getSessionRecord(sessionId: string): Promise<SessionEntity | null> {
  const cached = getRuntimeCollection('sessions').get(sessionId);
  if (cached) return cached as SessionEntity;
  return await withAdminDb('getSessionRecord', async (db) => {
    const snap = await db.collection('sessions').doc(sessionId).get();
    if (!snap.exists) return null;
    const data = snap.data() as SessionEntity;
    getRuntimeCollection('sessions').set(sessionId, data);
    return data;
  }, null);
}

export async function touchSessionRecord(sessionId: string): Promise<void> {
  const now = new Date().toISOString();
  const col = getRuntimeCollection('sessions');
  const existing = col.get(sessionId);
  if (existing) {
    col.set(sessionId, { ...existing, last_active_at: now });
  }
  await withAdminDb('touchSessionRecord', async (db) => {
    await db.collection('sessions').doc(sessionId).update({
      last_active_at: now
    });
  }, undefined);
}

export async function revokeSessionRecord(sessionId: string): Promise<void> {
  const now = new Date().toISOString();
  const col = getRuntimeCollection('sessions');
  const existing = col.get(sessionId);
  if (existing) {
    col.set(sessionId, { ...existing, revoked: true, last_active_at: now });
  }
  await withAdminDb('revokeSessionRecord', async (db) => {
    await db.collection('sessions').doc(sessionId).set({
      revoked: true,
      last_active_at: now
    }, { merge: true });
  }, undefined);
}

export async function getUserSessions(userId: string): Promise<SessionEntity[]> {
  const nowMs = Date.now();
  const merged = new Map<string, SessionEntity>();
  const col = getRuntimeCollection('sessions');
  for (const item of col.values()) {
    if (
      item &&
      item.userId === userId &&
      !item.revoked &&
      Date.parse(item.expires_at || '') > nowMs
    ) {
      merged.set(item.id, item as SessionEntity);
    }
  }

  await withAdminDb('getUserSessions', async (db) => {
    const snap = await db.collection('sessions').where('userId', '==', userId).limit(30).get();
    for (const d of snap.docs) {
      const data = d.data() as SessionEntity;
      if (data && !data.revoked && Date.parse(data.expires_at || '') > nowMs) {
        merged.set(data.id || d.id, { ...data, id: data.id || d.id });
        col.set(data.id || d.id, { ...data, id: data.id || d.id });
      }
    }
  }, undefined);

  return Array.from(merged.values()).sort(
    (a, b) => (Date.parse(b.last_active_at || b.created_at || '') || 0) - (Date.parse(a.last_active_at || a.created_at || '') || 0)
  );
}

export async function revokeAllSessionsForUser(userId: string, exceptSessionId?: string): Promise<number> {
  const now = new Date().toISOString();
  const col = getRuntimeCollection('sessions');
  let count = 0;

  for (const [sid, item] of col.entries()) {
    if (item && item.userId === userId && !item.revoked && sid !== exceptSessionId) {
      col.set(sid, { ...item, revoked: true, last_active_at: now });
      count += 1;
    }
  }

  await withAdminDb('revokeAllSessionsForUser', async (db) => {
    const snap = await db.collection('sessions').where('userId', '==', userId).limit(100).get();
    if (!snap.empty) {
      const batch = db.batch();
      let dbOps = 0;
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as SessionEntity;
        if (!data.revoked && docSnap.id !== exceptSessionId) {
          batch.set(docSnap.ref, { revoked: true, last_active_at: now }, { merge: true });
          col.set(docSnap.id, { ...data, id: docSnap.id, revoked: true, last_active_at: now });
          dbOps += 1;
        }
      }
      if (dbOps > 0) {
        await batch.commit();
        if (dbOps > count) count = dbOps;
      }
    }
  }, undefined);

  return count;
}

export interface PasswordResetRecord {
  email: string;
  userId: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  consumed: boolean;
  createdAt: string;
}

export async function createPasswordResetRecord(record: PasswordResetRecord): Promise<void> {
  const key = record.email.trim().toLowerCase();
  const cleaned = cleanFirestoreData(record);
  getRuntimeCollection('password_resets').set(key, cleaned);
  await withAdminDb('createPasswordResetRecord', async (db) => {
    await db.collection('password_resets').doc(key).set(cleaned);
  }, undefined);
}

export async function getPasswordResetRecord(email: string): Promise<PasswordResetRecord | null> {
  const key = email.trim().toLowerCase();
  const cached = getRuntimeCollection('password_resets').get(key);
  if (cached) return cached as PasswordResetRecord;
  return await withAdminDb('getPasswordResetRecord', async (db) => {
    const snap = await db.collection('password_resets').doc(key).get();
    if (!snap.exists) return null;
    const data = snap.data() as PasswordResetRecord;
    getRuntimeCollection('password_resets').set(key, data);
    return data;
  }, null);
}

export async function incrementPasswordResetAttempt(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  const col = getRuntimeCollection('password_resets');
  const existing = col.get(key);
  const nextAttempts = Number(existing?.attempts || 0) + 1;
  if (existing) {
    col.set(key, { ...existing, attempts: nextAttempts });
  }
  await withAdminDb('incrementPasswordResetAttempt', async (db) => {
    await db.collection('password_resets').doc(key).set({ attempts: nextAttempts }, { merge: true });
  }, undefined);
}

export async function consumePasswordResetRecord(email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  const col = getRuntimeCollection('password_resets');
  const existing = col.get(key);
  if (existing) {
    col.set(key, { ...existing, consumed: true });
  }
  await withAdminDb('consumePasswordResetRecord', async (db) => {
    await db.collection('password_resets').doc(key).set({ consumed: true }, { merge: true });
  }, undefined);
}

// ----------------------------------------------------------------------
// OAuth Accounts Link Collection
// ----------------------------------------------------------------------
export async function linkOAuthAccount(account: OAuthAccountEntity): Promise<void> {
  const cleaned = cleanFirestoreData(account);
  getRuntimeCollection('oauth_accounts').set(account.id, cleaned);
  await withAdminDb('linkOAuthAccount', async (db) => {
    await db.collection('oauth_accounts').doc(account.id).set(cleaned, { merge: true });
  }, undefined);
}

export async function getOAuthAccount(id: string): Promise<OAuthAccountEntity | null> {
  const cached = getRuntimeCollection('oauth_accounts').get(id);
  if (cached) return cached as OAuthAccountEntity;
  return await withAdminDb('getOAuthAccount', async (db) => {
    const snap = await db.collection('oauth_accounts').doc(id).get();
    if (!snap.exists) return null;
    const data = snap.data() as OAuthAccountEntity;
    getRuntimeCollection('oauth_accounts').set(id, data);
    return data;
  }, null);
}

// ----------------------------------------------------------------------
// Addresses Collection
// ----------------------------------------------------------------------
export async function saveAddress(addr: AddressEntity): Promise<void> {
  const cleaned = cleanFirestoreData(addr);
  getRuntimeCollection('addresses').set(addr.id, cleaned);
  await withAdminDb('saveAddress', async (db) => {
    await db.collection('addresses').doc(addr.id).set(cleaned, { merge: true });
  }, undefined);
}

export async function getUserAddresses(userId: string): Promise<AddressEntity[]> {
  const fromDb = await withAdminDb('getUserAddresses', async (db) => {
    const snap = await db.collection('addresses').where('userId', '==', userId).limit(20).get();
    return snap.docs.map((d) => d.data() as AddressEntity);
  }, null as AddressEntity[] | null);
  if (fromDb) return fromDb;
  return Array.from(getRuntimeCollection('addresses').values()).filter((a: any) => a.userId === userId);
}

// ----------------------------------------------------------------------
// Notifications Collection (Strict User Isolation)
// ----------------------------------------------------------------------
export interface NotificationPreferencesEntity {
  userId: string;
  pushEnabled: boolean;
  soundEnabled: boolean;
  emailEnabled: boolean;
  newOrderAlerts: boolean;
  chatOffers: boolean;
  escrowUpdates: boolean;
  orderTracking: boolean;
  targetEmail?: string;
  updatedAt: string;
}

function notificationBelongsToUser(
  n: any,
  userId: string,
  email?: string,
  role?: string
): boolean {
  if (!n) return false;
  const cleanEmail = email?.trim().toLowerCase();
  const notifRole = String(n.recipientRole || '').trim().toLowerCase();

  if (role === 'CUSTOMER' && notifRole === 'creator') return false;
  if ((role === 'INDIVIDUAL_CREATOR' || role === 'SMALL_BUSINESS') && notifRole === 'customer') {
    return false;
  }

  const creatorKey = `creator-${userId}`;
  const matchesId =
    n.userId === userId ||
    n.recipientId === userId ||
    n.recipientId === creatorKey;
  const matchesEmail =
    Boolean(cleanEmail) &&
    (String(n.recipientEmail || '').trim().toLowerCase() === cleanEmail ||
      String(n.recipientId || '').trim().toLowerCase() === cleanEmail);

  return matchesId || matchesEmail;
}

export async function createNotification(notif: NotificationEntity): Promise<void> {
  const cleaned = cleanFirestoreData(notif);
  getRuntimeCollection('notifications').set(notif.id, cleaned);
  await withAdminDb('createNotification', async (db) => {
    await db.collection('notifications').doc(notif.id).set(cleaned);
  }, undefined);
}

export async function getUserNotifications(
  userId: string,
  email?: string,
  role?: string,
  maxLimit: number = 50
): Promise<NotificationEntity[]> {
  const merged = new Map<string, any>();

  // 1. Always merge from runtime store
  for (const item of getRuntimeCollection('notifications').values()) {
    if (notificationBelongsToUser(item, userId, email, role)) {
      merged.set(item.id, item);
    }
  }

  // 2. Also query Admin Firestore when available
  await withAdminDb('getUserNotifications', async (db) => {
    const queries = [
      db.collection('notifications').where('userId', '==', userId).limit(maxLimit).get(),
      db.collection('notifications').where('recipientId', 'in', [userId, `creator-${userId}`]).limit(maxLimit).get()
    ];
    if (email?.trim()) {
      queries.push(
        db.collection('notifications').where('recipientEmail', '==', email.trim().toLowerCase()).limit(maxLimit).get()
      );
    }
    const snaps = await Promise.all(queries);
    for (const snap of snaps) {
      snap.docs.forEach((d) => {
        const data = { ...d.data(), id: d.id };
        if (notificationBelongsToUser(data, userId, email, role)) {
          merged.set(d.id, data);
        }
      });
    }
  }, undefined);

  return Array.from(merged.values())
    .sort((a, b) => {
      const tA = Date.parse(a.createdAt || a.created_at || '') || 0;
      const tB = Date.parse(b.createdAt || b.created_at || '') || 0;
      return tB - tA;
    })
    .slice(0, maxLimit);
}

export async function markNotificationRead(
  notifId: string,
  userId: string,
  email?: string,
  role?: string
): Promise<boolean> {
  const col = getRuntimeCollection('notifications');
  const existing = col.get(notifId);
  let matched = false;
  if (existing && notificationBelongsToUser(existing, userId, email, role)) {
    col.set(notifId, { ...existing, read: true, updatedAt: new Date().toISOString() });
    matched = true;
  }

  const dbResult = await withAdminDb('markNotificationRead', async (db) => {
    const ref = db.collection('notifications').doc(notifId);
    const snap = await ref.get();
    if (!snap.exists) return matched;
    const data = snap.data();
    if (!notificationBelongsToUser(data, userId, email, role)) {
      return false;
    }
    await ref.update({ read: true, updatedAt: new Date().toISOString() });
    return true;
  }, matched);

  return dbResult || matched;
}

export async function markAllNotificationsRead(
  userId: string,
  email?: string,
  role?: string
): Promise<number> {
  const now = new Date().toISOString();
  const col = getRuntimeCollection('notifications');
  let updatedCount = 0;

  for (const [id, item] of col.entries()) {
    if (notificationBelongsToUser(item, userId, email, role) && !item.read) {
      col.set(id, { ...item, read: true, updatedAt: now });
      updatedCount += 1;
    }
  }

  const items = await getUserNotifications(userId, email, role, 100);
  await withAdminDb('markAllNotificationsRead', async (db) => {
    const batch = db.batch();
    let batchOps = 0;
    for (const n of items) {
      if (!n.read && n.id) {
        batch.set(db.collection('notifications').doc(n.id), { read: true, updatedAt: now }, { merge: true });
        batchOps += 1;
      }
    }
    if (batchOps > 0) {
      await batch.commit();
      if (batchOps > updatedCount) updatedCount = batchOps;
    }
  }, undefined);

  return updatedCount;
}

export async function deleteNotificationForUser(
  notifId: string,
  userId: string,
  email?: string,
  role?: string
): Promise<boolean> {
  const col = getRuntimeCollection('notifications');
  const existing = col.get(notifId);
  let deleted = false;
  if (existing && notificationBelongsToUser(existing, userId, email, role)) {
    col.delete(notifId);
    deleted = true;
  }

  const dbResult = await withAdminDb('deleteNotificationForUser', async (db) => {
    const ref = db.collection('notifications').doc(notifId);
    const snap = await ref.get();
    if (!snap.exists) return deleted;
    if (!notificationBelongsToUser(snap.data(), userId, email, role)) {
      return false;
    }
    await ref.delete();
    return true;
  }, deleted);

  return dbResult || deleted;
}

export async function getNotificationPreferencesAdmin(
  userId: string,
  defaultEmail?: string
): Promise<NotificationPreferencesEntity> {
  const col = getRuntimeCollection('notification_preferences');
  const cached = col.get(userId);
  if (cached) return cached;

  const fromDb = await withAdminDb('getNotificationPreferencesAdmin', async (db) => {
    const snap = await db.collection('notification_preferences').doc(userId).get();
    return snap.exists ? (snap.data() as NotificationPreferencesEntity) : null;
  }, null as NotificationPreferencesEntity | null);

  if (fromDb) {
    col.set(userId, fromDb);
    return fromDb;
  }

  return {
    userId,
    pushEnabled: true,
    soundEnabled: true,
    emailEnabled: true,
    newOrderAlerts: true,
    chatOffers: true,
    escrowUpdates: true,
    orderTracking: true,
    targetEmail: defaultEmail || '',
    updatedAt: new Date().toISOString()
  };
}

export async function saveNotificationPreferencesAdmin(
  userId: string,
  prefs: Partial<NotificationPreferencesEntity>
): Promise<NotificationPreferencesEntity> {
  const existing = await getNotificationPreferencesAdmin(userId, prefs.targetEmail);
  const merged: NotificationPreferencesEntity = cleanFirestoreData({
    ...existing,
    ...prefs,
    userId,
    updatedAt: new Date().toISOString()
  });
  getRuntimeCollection('notification_preferences').set(userId, merged);
  await withAdminDb('saveNotificationPreferencesAdmin', async (db) => {
    await db.collection('notification_preferences').doc(userId).set(merged, { merge: true });
  }, undefined);
  return merged;
}

// ----------------------------------------------------------------------
// Server-Authoritative Helpers for Restricted Client Collections
// ----------------------------------------------------------------------
export async function saveFounderPhotoAdmin(photoUrl: string): Promise<void> {
  getRuntimeCollection('global_config').set('founder_profile', {
    photoUrl,
    updatedAt: new Date().toISOString()
  });
  await withAdminDb('saveFounderPhotoAdmin', async (db) => {
    await db.collection('global_config').doc('founder_profile').set(
      {
        photoUrl,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  }, undefined);
}

export async function dispatchNotificationAdmin(notif: Record<string, any>): Promise<Record<string, any>> {
  const notifId = String(notif.id || `notif_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
  const recipientId = String(notif.recipientId || notif.userId || '');
  const nowIso = new Date().toISOString();
  const payload = cleanFirestoreData({
    ...notif,
    id: notifId,
    recipientId,
    recipientEmail: notif.recipientEmail ? String(notif.recipientEmail).trim().toLowerCase() : undefined,
    userId: String(notif.userId || recipientId),
    read: Boolean(notif.read),
    createdAt: notif.createdAt || nowIso,
    created_at: notif.created_at || notif.createdAt || nowIso,
    updatedAt: nowIso
  });
  getRuntimeCollection('notifications').set(notifId, payload);
  await withAdminDb('dispatchNotificationAdmin', async (db) => {
    await db.collection('notifications').doc(notifId).set(payload, { merge: true });
  }, undefined);
  return payload;
}

export async function updateRequestAsCreatorAdmin(
  requestId: string,
  updateData: Record<string, any>
): Promise<void> {
  const cleanPayload = sanitizeRequestForFirestore({
    ...updateData,
    updatedAt: new Date().toISOString()
  });
  const col = getRuntimeCollection('requests');
  col.set(requestId, { ...(col.get(requestId) || {}), ...cleanPayload });
  await withAdminDb('updateRequestAsCreatorAdmin', async (db) => {
    await db.collection('requests').doc(requestId).set(cleanPayload, { merge: true });
  }, undefined);
}

export async function incrementCreatorCompletedOrdersAdmin(creatorId: string): Promise<void> {
  const col = getRuntimeCollection('creators');
  const existing = col.get(creatorId);
  if (existing) {
    col.set(creatorId, {
      ...existing,
      completedOrders: Number(existing.completedOrders || 0) + 1,
      updatedAt: new Date().toISOString()
    });
  }
  await withAdminDb('incrementCreatorCompletedOrdersAdmin', async (db) => {
    const docRef = db.collection('creators').doc(creatorId);
    const snap = await docRef.get();
    if (!snap.exists) return;
    await docRef.update({
      completedOrders: FieldValue.increment(1),
      updatedAt: new Date().toISOString()
    });
  }, undefined);
}

/**
 * Non-blocking startup cleanup to scrub legacy PII fields from public collections.
 * Gracefully skips when Admin SDK Firestore lacks IAM permissions on Starter Tier.
 */
export async function scrubLegacyPublicPiiAdmin(): Promise<void> {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    return;
  }
  try {
    const db = getServerFirestore();
    const deleteProfileFields: Record<string, any> = {};
    for (const field of PUBLIC_PROFILE_PII_FIELDS) {
      deleteProfileFields[field] = FieldValue.delete();
    }

    const publicCols = ['creators', 'creator_profiles', 'business_profiles'] as const;
    for (const colName of publicCols) {
      const snap = await db.collection(colName).get();
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const hasForbidden = PUBLIC_PROFILE_PII_FIELDS.some((k) => k in data);
        if (hasForbidden) {
          await docSnap.ref.update(deleteProfileFields);
        }
      }
    }

    const reqSnap = await db.collection('requests').get();
    for (const docSnap of reqSnap.docs) {
      const data = docSnap.data();
      const updates: Record<string, any> = {};
      let needsUpdate = false;

      for (const field of REQUEST_PII_FIELDS) {
        if (field in data) {
          updates[field] = FieldValue.delete();
          needsUpdate = true;
        }
      }

      if (Array.isArray(data.bids) && data.bids.some((b: any) => b && ('creatorEmail' in b || 'creatorPhone' in b))) {
        updates.bids = data.bids.map((b: any) => {
          if (!b || typeof b !== 'object') return b;
          const { creatorEmail: _ce, creatorPhone: _cp, ...rest } = b;
          return rest;
        });
        needsUpdate = true;
      }

      if (
        data.deliveryLogistics &&
        typeof data.deliveryLogistics === 'object' &&
        (
          'riderPhone' in data.deliveryLogistics ||
          'otpForDelivery' in data.deliveryLogistics ||
          'pickupOtp' in data.deliveryLogistics ||
          'senderAddress' in data.deliveryLogistics ||
          'recipientAddress' in data.deliveryLogistics
        )
      ) {
        const {
          riderPhone: _rp,
          otpForDelivery: _otp,
          pickupOtp: _potp,
          senderAddress: _sa,
          recipientAddress: _ra,
          ...restLogistics
        } = data.deliveryLogistics;
        updates.deliveryLogistics = restLogistics;
        needsUpdate = true;
      }

      if (needsUpdate) {
        await docSnap.ref.update(updates);
      }
    }
  } catch (err: any) {
    handleAdminFirestoreFailure(err, 'scrubLegacyPublicPiiAdmin');
  }
}
