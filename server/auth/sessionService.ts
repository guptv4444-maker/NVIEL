import express from 'express';
import crypto from 'crypto';
import { logAuditEvent } from '../admin/auditService';
import {
  resolveAdminAuth,
  AdminPermission,
  isFounderEmail,
  verifyEmployeePassword,
  PRIMARY_FOUNDER_EMAIL,
  FOUNDER_EMAILS
} from '../admin/adminAuthService';
import {
  getServerFirestore,
  createUser,
  getUserById,
  getUserByEmail,
  getUserByPhone,
  updateUser,
  recordLastLogin,
  createAuthIdentity,
  getAuthIdentity,
  getAuthIdentityByEmail,
  hashPassword,
  verifyPasswordHash,
  sha256,
  upsertCustomerProfile,
  upsertCreatorProfile,
  upsertBusinessProfile,
  createSessionRecord,
  getSessionRecord,
  touchSessionRecord,
  revokeSessionRecord,
  getUserSessions,
  revokeAllSessionsForUser,
  updateAuthIdentityPassword,
  createPasswordResetRecord,
  getPasswordResetRecord,
  incrementPasswordResetAttempt,
  consumePasswordResetRecord,
  linkOAuthAccount,
  getOAuthAccount,
  mintFirebaseCustomToken,
  verifyFirebaseIdToken,
  UserEntity,
  SessionEntity,
  AuthRole
} from '../db/firestoreService';
import { isEmailConfigured, sendTransactionalEmail } from '../services/emailService';
import fs from 'fs';
import path from 'path';

export type { AuthRole };

export interface UserSession {
  sessionId: string;
  token: string;
  userId: string;
  email: string;
  name: string;
  phone?: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  permissions: string[];
  department?: string;
  employeeId?: string;
  createdAt: string;
  expiresAt: string;
  ipAddress?: string;
  userAgent?: string;
  isActive: boolean;
}

export interface SessionVerificationResult {
  valid: boolean;
  code?:
    | 'EXPIRED'
    | 'REVOKED'
    | 'INVALID_TOKEN'
    | 'ROLE_MISMATCH'
    | 'USER_NOT_FOUND'
    | 'DATABASE_ERROR'
    | 'UNAUTHORIZED_FOUNDER'
    | 'PERMISSION_REVOKED';
  error?: string;
  session?: UserSession;
  user?: UserEntity;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Cryptographic token secret
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET environment variable is missing or shorter than 32 characters.');
  }
  return secret;
}

/**
 * Retrieve Google OAuth Client ID from env or firebase-applet-config.json
 * Strictly validates that the client ID follows Google's format: *.apps.googleusercontent.com
 */
export function getGoogleOAuthClientId(): string {
  const envVal = (process.env.GOOGLE_CLIENT_ID || '').trim();
  if (envVal.endsWith('.apps.googleusercontent.com') && !envVal.includes('MY_')) {
    return envVal;
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (config.oAuthClientId && config.oAuthClientId.endsWith('.apps.googleusercontent.com')) {
        return config.oAuthClientId.trim();
      }
    }
  } catch (err) {
    console.warn('Error reading oAuthClientId from config:', err);
  }

  return '';
}

/**
 * Generate a cryptographically signed session token:
 * format: nviel_sess.<base64Payload>.<hmacSha256Signature>
 */
function createSignedToken(payload: {
  sid: string;
  uid: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  email: string;
  exp: number;
}): string {
  const secret = getJwtSecret();
  const payloadStr = JSON.stringify(payload);
  const payloadBase64 = Buffer.from(payloadStr).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payloadBase64).digest('base64url');
  return `nviel_sess.${payloadBase64}.${signature}`;
}

/**
 * Verify cryptographic signature and extract payload
 * Supports both nviel_sess. and legacy nviel_sess_ prefixes
 */
function decodeSignedToken(token: string): {
  valid: boolean;
  payload?: {
    sid: string;
    uid: string;
    role: AuthRole;
    creatorType?: 'individual_artist' | 'small_business';
    email: string;
    exp: number;
  };
} {
  try {
    if (!token || (!token.startsWith('nviel_sess.') && !token.startsWith('nviel_sess_'))) {
      return { valid: false };
    }

    const normalizedToken = token.startsWith('nviel_sess_') ? token.replace(/^nviel_sess_/, 'nviel_sess.') : token;
    const parts = normalizedToken.split('.');
    if (parts.length !== 3) {
      return { valid: false };
    }

    const [, payloadBase64, signature] = parts;
    const secret = getJwtSecret();
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadBase64).digest('base64url');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false };
    }

    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64url').toString('utf8'));
    if (!payload.sid || !payload.uid || !payload.exp) {
      return { valid: false };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false };
  }
}

/**
 * Create an isolated authenticated session and store durably in Firestore
 */
export async function createRoleSession(params: {
  email?: string;
  name?: string;
  phone?: string;
  userId?: string;
  targetRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  employeeCode?: string;
  founderSecret?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ success: boolean; token: string; session: UserSession; firebaseCustomToken?: string | null }> {
  const {
    email = '',
    name = '',
    phone = '',
    userId,
    targetRole,
    creatorType,
    employeeCode,
    founderSecret,
    ipAddress = '127.0.0.1',
    userAgent = ''
  } = params;

  const cleanEmail = email.trim().toLowerCase();
  const envSecret = process.env.NVIEL_ADMIN_SECRET || '';

  let resolvedUserId = userId || `user_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  let resolvedName = name.trim() || 'Nviel Member';
  let permissions: string[] = [];
  let department: string | undefined;
  let employeeId: string | undefined;

  // 1. FOUNDER AUTHORIZATION VERIFICATION (Strictly single Gmail: guptvikash17@gmail.com)
  if (targetRole === 'FOUNDER') {
    const founderEmailAuthorized = isFounderEmail(cleanEmail);
    let isFounderSecret = false;
    if (founderSecret && envSecret && envSecret.length >= 32) {
      const providedBuf = Buffer.from(founderSecret, 'utf8');
      const expectedBuf = Buffer.from(envSecret, 'utf8');
      isFounderSecret = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
    }

    // If an explicit email was provided that is NOT guptvikash17@gmail.com, block immediately even with a secret
    const explicitNonFounderEmail = Boolean(cleanEmail && !founderEmailAuthorized);

    if (explicitNonFounderEmail || (!founderEmailAuthorized && !isFounderSecret)) {
      logAuditEvent({
        userId: resolvedUserId,
        userEmail: cleanEmail || 'unknown',
        userName: resolvedName,
        userRole: 'UNAUTHENTICATED',
        action: 'FOUNDER_LOGIN_REJECTED',
        category: 'SECURITY_VIOLATION',
        endpoint: '/api/auth/session/login',
        ipAddress,
        userAgent,
        status: 'UNAUTHORIZED',
        isSecurityAlert: true,
        details: `Blocked unauthorized attempt to create Founder session with email: ${cleanEmail || 'None'}`
      });

      throw new Error(
        `UNAUTHORIZED_FOUNDER_ACCESS: Account "${cleanEmail || 'Unknown'}" is blocked. Founder login is strictly restricted to ${PRIMARY_FOUNDER_EMAIL} only.`
      );
    }

    const adminAuth = resolveAdminAuth(PRIMARY_FOUNDER_EMAIL, undefined, founderSecret);
    if (!adminAuth.isAuthenticated || adminAuth.role !== 'FOUNDER') {
      throw new Error(`UNAUTHORIZED_FOUNDER_ACCESS: Founder authorization could not be verified.`);
    }
    resolvedUserId = userId || adminAuth.userId;
    resolvedName = adminAuth.name || 'Vikash Gupta';
    permissions = adminAuth.permissions;
    department = 'Executive / Platform Leadership';
    employeeId = adminAuth.employeeId || 'NVL-FND-0001';
  }

  // 2. EMPLOYEE / ADMIN AUTHORIZATION VERIFICATION (Authorized permission required)
  else if (targetRole === 'EMPLOYEE') {
    const adminAuth = resolveAdminAuth(cleanEmail || employeeCode, undefined);

    if (
      !adminAuth.isAuthenticated ||
      adminAuth.role !== 'EMPLOYEE' ||
      !Array.isArray(adminAuth.permissions) ||
      adminAuth.permissions.length === 0
    ) {
      logAuditEvent({
        userId: resolvedUserId,
        userEmail: cleanEmail || employeeCode || 'unknown',
        userName: resolvedName,
        userRole: 'UNAUTHENTICATED',
        action: 'EMPLOYEE_LOGIN_REJECTED',
        category: 'SECURITY_VIOLATION',
        endpoint: '/api/auth/session/login',
        ipAddress,
        userAgent,
        status: 'UNAUTHORIZED',
        isSecurityAlert: true,
        details: `Blocked unauthorized staff login attempt for identifier: ${cleanEmail || employeeCode || 'None'}`
      });

      throw new Error(
        `UNAUTHORIZED_EMPLOYEE_ACCESS: Account lacks active authorization or assigned staff permissions.`
      );
    }

    resolvedUserId = userId || adminAuth.userId;
    resolvedName = adminAuth.name || resolvedName;
    permissions = adminAuth.permissions;
    department = (adminAuth as any).department || 'Operations';
    employeeId = (adminAuth as any).employeeId;
  }

  // 3. MARKETPLACE ROLES: CUSTOMER, INDIVIDUAL_CREATOR, SMALL_BUSINESS
  else {
    permissions = [
      targetRole === 'CUSTOMER' ? 'customer:orders' : 'creator:manage_gigs',
      targetRole === 'CUSTOMER' ? 'customer:custom_requests' : 'creator:payouts',
      'chat:send',
      'profile:edit'
    ];
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const sessionId = `sess_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;

  const token = createSignedToken({
    sid: sessionId,
    uid: resolvedUserId,
    role: targetRole,
    creatorType: targetRole === 'CUSTOMER' ? undefined : creatorType,
    email: cleanEmail,
    exp: Math.floor((now.getTime() + SESSION_TTL_MS) / 1000)
  });

  const sessionEntity: SessionEntity = {
    id: sessionId,
    token_hash: sha256(token),
    userId: resolvedUserId,
    role: targetRole,
    creatorType: targetRole === 'CUSTOMER' ? undefined : creatorType,
    email: cleanEmail,
    name: resolvedName,
    expires_at: expiresAt,
    created_at: now.toISOString(),
    last_active_at: now.toISOString(),
    ip_address: ipAddress,
    user_agent: userAgent,
    revoked: false
  };

  // Persist session to Firestore
  await createSessionRecord(sessionEntity);

  // Ensure user entity exists in Firestore
  try {
    const existingUser = await getUserById(resolvedUserId);
    if (!existingUser) {
      await createUser({
        id: resolvedUserId,
        auth_provider: targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE' ? 'admin' : 'password',
        provider_user_id: cleanEmail || resolvedUserId,
        email: cleanEmail,
        email_verified: !!cleanEmail,
        phone: phone || undefined,
        role: targetRole,
        creatorType: targetRole === 'CUSTOMER' ? undefined : creatorType,
        status: 'active',
        name: resolvedName,
        city: '',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
        last_login_at: now.toISOString()
      });
    } else {
      await recordLastLogin(resolvedUserId);
    }
  } catch (dbErr) {
    console.warn('Firestore user record sync warning:', dbErr);
  }

  const session: UserSession = {
    sessionId,
    token,
    userId: resolvedUserId,
    email: cleanEmail,
    name: resolvedName,
    phone,
    role: targetRole,
    creatorType: targetRole === 'CUSTOMER' ? undefined : creatorType,
    permissions,
    department,
    employeeId,
    createdAt: now.toISOString(),
    expiresAt,
    ipAddress,
    userAgent,
    isActive: true
  };

  const firebaseCustomToken = await mintFirebaseCustomToken(resolvedUserId, {
    nvielRole: targetRole,
    verifiedCreator: targetRole === 'INDIVIDUAL_CREATOR' || targetRole === 'SMALL_BUSINESS'
  });

  return { success: true, token, session, firebaseCustomToken };
}

/**
 * Verify session token against Firestore database with strict role enforcement
 */
export async function verifySessionToken(
  token: string,
  requiredRoles?: AuthRole[]
): Promise<SessionVerificationResult> {
  if (!token) {
    return {
      valid: false,
      code: 'INVALID_TOKEN',
      error: 'Missing session authentication token.'
    };
  }

  // 1. Decode and verify cryptographic signature
  const decoded = decodeSignedToken(token);
  if (!decoded.valid || !decoded.payload) {
    return {
      valid: false,
      code: 'INVALID_TOKEN',
      error: 'Session token is invalid or has been tampered with.'
    };
  }

  const { sid, exp, role: tokenRole } = decoded.payload;

  // 2. Check token expiration
  const nowSec = Math.floor(Date.now() / 1000);
  if (exp < nowSec) {
    return {
      valid: false,
      code: 'EXPIRED',
      error: 'Session has expired. Please log in again.'
    };
  }

  // 3. Check persistent session record in Firestore
  try {
    const sessionRecord = await getSessionRecord(sid);
    if (!sessionRecord) {
      return {
        valid: false,
        code: 'INVALID_TOKEN',
        error: 'Session does not exist or has been terminated.'
      };
    }

    if (sessionRecord.revoked) {
      return {
        valid: false,
        code: 'REVOKED',
        error: 'This session has been revoked. Please sign in again.'
      };
    }

    if (new Date(sessionRecord.expires_at).getTime() < Date.now()) {
      return {
        valid: false,
        code: 'EXPIRED',
        error: 'Session has expired.'
      };
    }

    // 4. Role Authorization Boundary Check
    if (requiredRoles && requiredRoles.length > 0) {
      if (!requiredRoles.includes(sessionRecord.role)) {
        return {
          valid: false,
          code: 'ROLE_MISMATCH',
          error: `Access denied. Portal requires one of roles [${requiredRoles.join(', ')}], but current active session role is "${sessionRecord.role}".`
        };
      }
    }

    // Touch session activity asynchronously
    touchSessionRecord(sid);

    // 5. Retrieve authoritative user record
    const user = await getUserById(sessionRecord.userId);

    let permissions: string[] = ['read', 'write'];
    let employeeId: string | undefined;
    let department: string | undefined;

    if (sessionRecord.role === 'FOUNDER') {
      if (!isFounderEmail(sessionRecord.email)) {
        await revokeSessionRecord(sid).catch(() => {});
        return {
          valid: false,
          code: 'UNAUTHORIZED_FOUNDER',
          error: `Founder access is strictly restricted to ${PRIMARY_FOUNDER_EMAIL}.`
        };
      }
    }

    if (sessionRecord.role === 'FOUNDER' || sessionRecord.role === 'EMPLOYEE') {
      const adminAuth = resolveAdminAuth(sessionRecord.email, sessionRecord.userId);
      if (
        !adminAuth.isAuthenticated ||
        adminAuth.role !== sessionRecord.role ||
        !Array.isArray(adminAuth.permissions) ||
        adminAuth.permissions.length === 0
      ) {
        return {
          valid: false,
          code: 'PERMISSION_REVOKED',
          error: 'Administrative authorization or assigned permissions are inactive or revoked.'
        };
      }
      permissions = adminAuth.permissions;
      employeeId = adminAuth.employeeId;
    }

    const userSession: UserSession = {
      sessionId: sessionRecord.id,
      token,
      userId: sessionRecord.userId,
      email: sessionRecord.email,
      name: sessionRecord.name,
      role: sessionRecord.role,
      creatorType: sessionRecord.creatorType,
      permissions,
      employeeId,
      department,
      createdAt: sessionRecord.created_at,
      expiresAt: sessionRecord.expires_at,
      ipAddress: sessionRecord.ip_address,
      userAgent: sessionRecord.user_agent,
      isActive: true
    };

    return {
      valid: true,
      session: userSession,
      user: user || undefined
    };
  } catch (err: any) {
    console.error('Session DB verification error:', err);
    return {
      valid: false,
      code: 'DATABASE_ERROR',
      error: 'Internal error verifying session in database.'
    };
  }
}

/**
 * Revoke an active session in Firestore
 */
export async function revokeSession(token: string): Promise<boolean> {
  const decoded = decodeSignedToken(token);
  if (!decoded.valid || !decoded.payload) return false;

  try {
    await revokeSessionRecord(decoded.payload.sid);
    return true;
  } catch (err) {
    console.error('Error revoking session:', err);
    return false;
  }
}

export interface ActiveSessionSummary {
  sessionId: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

function summarizeUserAgent(ua: string): string {
  const raw = (ua || '').trim();
  if (!raw) return 'Web Browser Session';
  let os = 'Desktop';
  if (/iPhone|iPad|iOS/i.test(raw)) os = 'iOS';
  else if (/Android/i.test(raw)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(raw)) os = 'macOS';
  else if (/Windows/i.test(raw)) os = 'Windows';
  else if (/Linux/i.test(raw)) os = 'Linux';
  else if (/node|undici|curl/i.test(raw)) os = 'API Client';

  let browser = 'Browser';
  if (/Edg\//i.test(raw)) browser = 'Edge';
  else if (/Chrome\//i.test(raw) && !/Chromium/i.test(raw)) browser = 'Chrome';
  else if (/Firefox\//i.test(raw)) browser = 'Firefox';
  else if (/Safari\//i.test(raw) && !/Chrome/i.test(raw)) browser = 'Safari';

  return `${browser} on ${os}`;
}

export async function listUserActiveSessions(
  userId: string,
  currentSessionId?: string
): Promise<ActiveSessionSummary[]> {
  const records = await getUserSessions(userId);
  return records.map((s) => ({
    sessionId: s.id,
    role: s.role,
    creatorType: s.creatorType,
    deviceLabel: summarizeUserAgent(s.user_agent || ''),
    ipAddress: (s.ip_address || '').split(',')[0].trim() || 'Unknown',
    createdAt: s.created_at,
    lastActiveAt: s.last_active_at || s.created_at,
    expiresAt: s.expires_at,
    isCurrent: s.id === currentSessionId
  }));
}

export async function revokeSpecificUserSession(
  userId: string,
  targetSessionId: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  if (!targetSessionId) {
    return { success: false, error: 'Session ID is required.', code: 'MISSING_SESSION_ID' };
  }
  const existing = await getSessionRecord(targetSessionId);
  if (!existing) {
    return { success: false, error: 'Session not found.', code: 'SESSION_NOT_FOUND' };
  }
  if (existing.userId !== userId) {
    return { success: false, error: 'Forbidden: Cannot revoke another user’s session.', code: 'FORBIDDEN' };
  }
  await revokeSessionRecord(targetSessionId);
  return { success: true };
}

export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string
): Promise<number> {
  return await revokeAllSessionsForUser(userId, exceptSessionId);
}

/**
 * Authentication middleware using the existing session service.
 * Applies session validation and role authorization to Express routes.
 */
export function sessionAuthMiddleware(requiredRoles?: AuthRole[]) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const authHeader = req.headers.authorization || '';
      const rawCookieToken = req.headers.cookie?.match(/(?:^|;\s*)nviel_session=([^;]+)/)?.[1] || '';
      let cookieToken = rawCookieToken;
      if (rawCookieToken) {
        try {
          cookieToken = decodeURIComponent(rawCookieToken);
        } catch {
          cookieToken = rawCookieToken;
        }
      }
      const token =
        (req.headers['x-nviel-session-token'] as string) ||
        cookieToken ||
        (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '');

      if (!token) {
        return res.status(401).json({
          error: 'Authentication required. Please log in.',
          code: 'UNAUTHENTICATED'
        });
      }

      const verification = await verifySessionToken(token, requiredRoles);
      if (!verification.valid || !verification.session) {
        const isForbidden = verification.code === 'ROLE_MISMATCH';
        return res.status(isForbidden ? 403 : 401).json({
          error: verification.error || 'Invalid or expired session.',
          code: verification.code || 'UNAUTHENTICATED'
        });
      }

      (req as any).userSession = verification.session;
      (req as any).user = verification.session;
      next();
    } catch (err: any) {
      console.error('Session auth middleware error:', err);
      return res.status(500).json({ error: 'Internal server authentication error.' });
    }
  };
}

function getFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return cfg.apiKey || '';
    }
  } catch {}
  return '';
}

/**
 * Real Google OAuth Token Verification & Session Creation
 */
export async function authenticateGoogleUser(params: {
  idToken: string;
  selectedRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  success: boolean;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: UserEntity;
  session?: UserSession;
  isNewUser?: boolean;
  error?: string;
  code?: string;
}> {
  const { idToken, selectedRole, creatorType, ipAddress, userAgent } = params;

  if (!idToken || typeof idToken !== 'string') {
    return { success: false, error: 'Google ID token or credential is required.', code: 'MISSING_GOOGLE_TOKEN' };
  }

  let googleSub = '';
  let googleEmail = '';
  let emailVerified = false;
  let name = '';
  let avatar = '';

  // 1. Verify token directly with Google OAuth tokeninfo / userinfo / Firebase
  try {
    // Strategy A: Google OAuth tokeninfo (ID Token)
    const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (googleRes.ok) {
      const payload: any = await googleRes.json();
      googleSub = payload.sub || '';
      googleEmail = (payload.email || '').trim().toLowerCase();
      emailVerified = payload.email_verified === 'true' || payload.email_verified === true;
      name = payload.name || googleEmail.split('@')[0] || 'Nviel Member';
      avatar = payload.picture || '';
    } else {
      // Strategy B: Google OAuth tokeninfo (Access Token)
      const accessRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(idToken)}`);
      if (accessRes.ok) {
        const payload: any = await accessRes.json();
        googleSub = payload.sub || payload.user_id || '';
        googleEmail = (payload.email || '').trim().toLowerCase();
        emailVerified = payload.email_verified === 'true' || payload.email_verified === true || Boolean(googleEmail);

        try {
          const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${idToken}` }
          });
          if (userinfoRes.ok) {
            const uPayload: any = await userinfoRes.json();
            googleSub = uPayload.sub || googleSub;
            name = uPayload.name || googleEmail.split('@')[0] || 'Nviel Member';
            avatar = uPayload.picture || '';
            if (uPayload.email) googleEmail = uPayload.email.trim().toLowerCase();
          }
        } catch {}
      } else {
        // Strategy C: Firebase Identity Toolkit (for Firebase Auth tokens)
        const fbApiKey = getFirebaseApiKey();
        if (fbApiKey) {
          const fbRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${fbApiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken })
          });
          if (fbRes.ok) {
            const fbPayload: any = await fbRes.json();
            const u = fbPayload.users?.[0];
            if (u) {
              googleEmail = (u.email || '').trim().toLowerCase();
              emailVerified = Boolean(u.emailVerified);
              name = u.displayName || googleEmail.split('@')[0] || 'Nviel Member';
              avatar = u.photoUrl || '';
              const providerInfo = u.providerUserInfo?.find((p: any) => p.providerId === 'google.com');
              googleSub = providerInfo?.rawId || u.localId || '';
            }
          }
        }
      }
    }

    // Strategy D: Cryptographically verify Firebase Auth ID Token via Admin SDK
    if (!googleSub || !googleEmail) {
      try {
        const decodedFirebaseToken = await verifyFirebaseIdToken(idToken);
        if (decodedFirebaseToken && (decodedFirebaseToken.uid || decodedFirebaseToken.sub)) {
          googleSub = decodedFirebaseToken.firebase?.identities?.['google.com']?.[0] || decodedFirebaseToken.uid || decodedFirebaseToken.sub;
          googleEmail = (decodedFirebaseToken.email || '').trim().toLowerCase();
          emailVerified = Boolean(decodedFirebaseToken.email_verified);
          name = decodedFirebaseToken.name || (googleEmail ? googleEmail.split('@')[0] : 'Nviel Member');
          avatar = decodedFirebaseToken.picture || '';
        }
      } catch (jwtErr) {
        console.warn('Firebase Admin verifyIdToken fallback warning:', jwtErr);
      }
    }

    if (!googleSub || !googleEmail) {
      return {
        success: false,
        error: 'Google authentication could not be verified by Google OAuth authority.',
        code: 'INVALID_GOOGLE_TOKEN'
      };
    }

    if (!emailVerified) {
      return {
        success: false,
        error: 'Your Google email address is not verified by Google. Please verify your email with Google first.',
        code: 'UNVERIFIED_GOOGLE_EMAIL'
      };
    }

    // Strict Founder Authorization Check (Single Gmail: guptvikash17@gmail.com only)
    if (selectedRole === 'FOUNDER') {
      if (!isFounderEmail(googleEmail)) {
        logAuditEvent({
          userId: googleSub,
          userEmail: googleEmail || 'unknown',
          userName: name,
          userRole: 'UNAUTHENTICATED',
          action: 'FOUNDER_GOOGLE_LOGIN_REJECTED',
          category: 'SECURITY_VIOLATION',
          endpoint: '/api/auth/session/google',
          ipAddress: ipAddress || '127.0.0.1',
          userAgent,
          status: 'UNAUTHORIZED',
          isSecurityAlert: true,
          details: `Blocked unauthorized Founder Google sign-in attempt by ${googleEmail || 'unknown'}`
        });
        return {
          success: false,
          error: `UNAUTHORIZED_FOUNDER_ACCESS: Account "${googleEmail}" is blocked instantly. Founder login is strictly restricted to ${PRIMARY_FOUNDER_EMAIL} only.`,
          code: 'UNAUTHORIZED_FOUNDER'
        };
      }
    } else if (selectedRole === 'EMPLOYEE') {
      const adminAuth = resolveAdminAuth(googleEmail);
      if (
        !adminAuth.isAuthenticated ||
        adminAuth.role !== 'EMPLOYEE' ||
        !Array.isArray(adminAuth.permissions) ||
        adminAuth.permissions.length === 0
      ) {
        logAuditEvent({
          userId: googleSub,
          userEmail: googleEmail || 'unknown',
          userName: name,
          userRole: 'UNAUTHENTICATED',
          action: 'EMPLOYEE_GOOGLE_LOGIN_REJECTED',
          category: 'SECURITY_VIOLATION',
          endpoint: '/api/auth/session/google',
          ipAddress: ipAddress || '127.0.0.1',
          userAgent,
          status: 'UNAUTHORIZED',
          isSecurityAlert: true,
          details: `Blocked unauthorized Employee Google sign-in attempt by ${googleEmail || 'unknown'}`
        });
        return {
          success: false,
          error: `UNAUTHORIZED_EMPLOYEE_ACCESS: Account "${googleEmail}" does not have active Founder-assigned employee permissions.`,
          code: 'UNAUTHORIZED_EMPLOYEE'
        };
      }
    }

    // 2. Find or Create User Record in Firestore
    let existingUser: UserEntity | null = null;

    // Check by OAuth Account link first
    const oauthLink = await getOAuthAccount(`google_${googleSub}`);
    if (oauthLink) {
      existingUser = await getUserById(oauthLink.userId);
    }

    // Check by email
    if (!existingUser) {
      existingUser = await getUserByEmail(googleEmail);
    }

    const now = new Date().toISOString();
    let finalUser: UserEntity;
    const isNew = !existingUser;

    if (existingUser) {
      // User exists: Update provider link and profile
      finalUser = existingUser;
      await linkOAuthAccount({
        id: `google_${googleSub}`,
        userId: existingUser.id,
        provider: 'google',
        provider_user_id: googleSub,
        email: googleEmail,
        email_verified: true,
        name,
        avatar,
        created_at: now
      });

      // Update avatar, name, and active portal role for this session
      const updates: Partial<UserEntity> = {};
      if (!finalUser.avatar && avatar) updates.avatar = avatar;
      if (!finalUser.name && name) updates.name = name;
      updates.role = selectedRole;
      if (selectedRole === 'CUSTOMER') {
        updates.creatorType = undefined;
      } else if (creatorType) {
        updates.creatorType = creatorType;
      }

      await updateUser(finalUser.id, updates);
      finalUser = { ...finalUser, ...updates };

      // Ensure corresponding portal profile exists
      if (selectedRole === 'CUSTOMER') {
        await upsertCustomerProfile({
          id: finalUser.id,
          userId: finalUser.id,
          name: finalUser.name,
          email: finalUser.email,
          created_at: now,
          updated_at: now
        });
      } else if (selectedRole === 'INDIVIDUAL_CREATOR') {
        await upsertCreatorProfile({
          id: finalUser.id,
          userId: finalUser.id,
          artisanName: finalUser.name,
          city: finalUser.city || 'Mumbai',
          created_at: now,
          updated_at: now
        });
      } else if (selectedRole === 'SMALL_BUSINESS') {
        await upsertBusinessProfile({
          id: finalUser.id,
          userId: finalUser.id,
          businessName: `${finalUser.name}'s Workshop & Studio`,
          city: finalUser.city || 'Mumbai',
          created_at: now,
          updated_at: now
        });
      }

      await recordLastLogin(finalUser.id);
    } else {
      // New User: Create internal ID
      const newUserId = `usr_g_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      finalUser = {
        id: newUserId,
        auth_provider: 'google',
        provider_user_id: googleSub,
        email: googleEmail,
        email_verified: true,
        role: selectedRole,
        creatorType: selectedRole === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
        status: 'active',
        name,
        avatar,
        city: 'Mumbai',
        welcomeShown: false,
        created_at: now,
        updated_at: now,
        last_login_at: now
      };

      await createUser(finalUser);

      // Save identity
      await createAuthIdentity({
        id: `google_${googleSub}`,
        userId: newUserId,
        provider: 'google',
        provider_user_id: googleSub,
        email: googleEmail,
        created_at: now,
        updated_at: now
      });

      // Save oauth account
      await linkOAuthAccount({
        id: `google_${googleSub}`,
        userId: newUserId,
        provider: 'google',
        provider_user_id: googleSub,
        email: googleEmail,
        email_verified: true,
        name,
        avatar,
        created_at: now
      });

      // Create role-specific profile document
      if (selectedRole === 'CUSTOMER') {
        await upsertCustomerProfile({
          id: newUserId,
          userId: newUserId,
          name,
          email: googleEmail,
          created_at: now,
          updated_at: now
        });
      } else if (selectedRole === 'INDIVIDUAL_CREATOR') {
        await upsertCreatorProfile({
          id: newUserId,
          userId: newUserId,
          artisanName: name,
          city: 'Mumbai',
          created_at: now,
          updated_at: now
        });
      } else if (selectedRole === 'SMALL_BUSINESS') {
        await upsertBusinessProfile({
          id: newUserId,
          userId: newUserId,
          businessName: `${name}'s Workshop & Studio`,
          city: 'Mumbai',
          created_at: now,
          updated_at: now
        });
      }
    }

    // 3. Issue Horizontally Scalable Session
    const roleForSession = selectedRole || finalUser.role || 'CUSTOMER';
    const sessionRes = await createRoleSession({
      userId: finalUser.id,
      email: finalUser.email,
      name: finalUser.name,
      phone: finalUser.phone,
      targetRole: roleForSession,
      creatorType: selectedRole === 'CUSTOMER' ? undefined : (creatorType || finalUser.creatorType),
      ipAddress,
      userAgent
    });

    return {
      success: true,
      token: sessionRes.token,
      firebaseCustomToken: sessionRes.firebaseCustomToken,
      user: finalUser,
      session: sessionRes.session,
      isNewUser: isNew
    };
  } catch (err: any) {
    console.error('[Google Auth Error]:', err);
    return {
      success: false,
      error: 'Internal error communicating with Google OAuth verification service.',
      code: 'GOOGLE_VERIFY_ERROR'
    };
  }
}

/**
 * Generate Google OAuth authorization URL for real full-page redirect flow
 */
export function generateGoogleOAuthRedirectUrl(params: {
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  origin: string;
  returnUrl?: string;
  loginHint?: string;
}): {
  authUrl: string;
  state: string;
  codeVerifier: string;
  redirectUri: string;
} {
  const { role, creatorType, origin, returnUrl = '/', loginHint } = params;
  const clientId = getGoogleOAuthClientId();
  const redirectUri = `${origin}/api/auth/google/callback`;

  // 1. Generate cryptographically strong PKCE code verifier (64 chars) and challenge (S256)
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  // 2. Generate cryptographically signed state token with role context and security nonce
  const statePayload = {
    id: crypto.randomBytes(16).toString('hex'),
    role,
    creatorType: role === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
    returnUrl,
    origin,
    codeVerifier,
    iat: Date.now()
  };
  const secret = getJwtSecret();
  const payloadBase64 = Buffer.from(JSON.stringify(statePayload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payloadBase64).digest('base64url');
  const state = `nviel_oauth_st.${payloadBase64}.${signature}`;

  // 3. Construct Google OAuth Authorization URL
  const googleParams = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
    access_type: 'offline'
  });

  if (loginHint) {
    googleParams.set('login_hint', loginHint);
  }

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${googleParams.toString()}`;

  return {
    authUrl,
    state,
    codeVerifier,
    redirectUri
  };
}

/**
 * Handle Google OAuth callback from full-page redirect:
 * 1. Validate signed state and expiration
 * 2. Securely exchange authorization code with Google token endpoint using PKCE
 * 3. Retrieve verified user identity (sub, email, email_verified, name, avatar)
 * 4. Enforce unique constraint on (provider, provider_subject)
 * 5. Create or load user in Firestore
 * 6. Issue secure session and HttpOnly cookie
 */
export async function exchangeGoogleOAuthCode(params: {
  code: string;
  state: string;
  origin: string;
  ipAddress?: string;
  userAgent?: string;
  cookieState?: string;
}): Promise<{
  success: boolean;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: UserEntity;
  session?: UserSession;
  isNewUser?: boolean;
  redirectUrl?: string;
  role?: AuthRole;
  error?: string;
  code?: string;
}> {
  const { code, state, origin, ipAddress, userAgent, cookieState } = params;

  if (!code) {
    return { success: false, error: 'Google authorization code is missing from callback.', code: 'MISSING_CODE' };
  }

  // 1. Verify and decode state token
  let statePayload: any = null;
  const stateToValidate = state || cookieState;
  if (!stateToValidate || !stateToValidate.startsWith('nviel_oauth_st.')) {
    return {
      success: false,
      error: 'Invalid or expired OAuth state parameter. Please restart Google Sign-In.',
      code: 'INVALID_OAUTH_STATE'
    };
  }

  const parts = stateToValidate.split('.');
  if (parts.length !== 3) {
    return { success: false, error: 'Malformed OAuth state parameter.', code: 'MALFORMED_OAUTH_STATE' };
  }

  const secret = getJwtSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(parts[1]).digest('base64url');
  const providedSigBuf = Buffer.from(parts[2], 'utf8');
  const expectedSigBuf = Buffer.from(expectedSig, 'utf8');
  if (providedSigBuf.length !== expectedSigBuf.length || !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)) {
    return { success: false, error: 'OAuth state signature verification failed.', code: 'TAMPERED_OAUTH_STATE' };
  }

  try {
    statePayload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return { success: false, error: 'Failed to parse OAuth state payload.', code: 'INVALID_STATE_PAYLOAD' };
  }

  // Verify timestamp within 15 minutes
  if (!statePayload.iat || Date.now() - statePayload.iat > 15 * 60 * 1000) {
    return { success: false, error: 'Google sign-in session expired. Please try again.', code: 'EXPIRED_OAUTH_STATE' };
  }

  const clientId = getGoogleOAuthClientId();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const codeVerifier = statePayload.codeVerifier;
  const targetRole: AuthRole = statePayload.role || 'CUSTOMER';
  const targetCreatorType = statePayload.creatorType;
  const returnUrl = statePayload.returnUrl || '/';
  const redirectUri = `${origin}/api/auth/google/callback`;

  // 2. Exchange authorization code with Google Token Endpoint (with PKCE)
  const tokenRequestBody: Record<string, string> = {
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  };

  if (codeVerifier) {
    tokenRequestBody.code_verifier = codeVerifier;
  }
  if (clientSecret) {
    tokenRequestBody.client_secret = clientSecret;
  }

  let tokenData: any = null;
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
      body: new URLSearchParams(tokenRequestBody).toString()
    });

    tokenData = await tokenRes.json();
    if (!tokenRes.ok || (!tokenData.id_token && !tokenData.access_token)) {
      console.error('[Google Token Exchange Error]:', tokenData);
      const errMsg = tokenData.error_description || tokenData.error || 'Failed to exchange authorization code with Google.';
      return {
        success: false,
        error: errMsg,
        code: tokenData.error || 'TOKEN_EXCHANGE_FAILED'
      };
    }
  } catch (err: any) {
    console.error('[Google Token Request Network Error]:', err);
    return {
      success: false,
      error: 'Network failure communicating with Google OAuth token server.',
      code: 'GOOGLE_NETWORK_ERROR'
    };
  }

  // 3. Verify user identity with Google
  let googleSub = '';
  let googleEmail = '';
  let emailVerified = false;
  let name = '';
  let avatar = '';

  if (tokenData.id_token) {
    try {
      const idTokenRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`);
      if (idTokenRes.ok) {
        const payload: any = await idTokenRes.json();
        googleSub = payload.sub || '';
        googleEmail = (payload.email || '').trim().toLowerCase();
        emailVerified = payload.email_verified === 'true' || payload.email_verified === true;
        name = payload.name || googleEmail.split('@')[0] || 'Nviel Member';
        avatar = payload.picture || '';
      }
    } catch (e) {
      console.warn('[Google ID Token Info Check Warn]:', e);
    }
  }

  if ((!googleSub || !googleEmail) && tokenData.access_token) {
    try {
      const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      if (userinfoRes.ok) {
        const uPayload: any = await userinfoRes.json();
        googleSub = uPayload.sub || googleSub;
        if (uPayload.email) googleEmail = uPayload.email.trim().toLowerCase();
        emailVerified = uPayload.email_verified === true || emailVerified;
        name = uPayload.name || name || googleEmail.split('@')[0] || 'Nviel Member';
        avatar = uPayload.picture || avatar || '';
      }
    } catch (e) {
      console.warn('[Google UserInfo Check Warn]:', e);
    }
  }

  if (!googleSub || !googleEmail) {
    return {
      success: false,
      error: 'Could not extract verified identity from Google authentication servers.',
      code: 'UNVERIFIED_GOOGLE_IDENTITY'
    };
  }

  if (!emailVerified) {
    return {
      success: false,
      error: 'Your Google email address is not verified by Google. Please verify your email first.',
      code: 'UNVERIFIED_GOOGLE_EMAIL'
    };
  }

  if (targetRole === 'FOUNDER' && !isFounderEmail(googleEmail)) {
    logAuditEvent({
      userId: googleSub,
      userEmail: googleEmail,
      userName: name,
      userRole: 'UNAUTHENTICATED',
      action: 'FOUNDER_GOOGLE_CALLBACK_REJECTED',
      category: 'SECURITY_VIOLATION',
      endpoint: '/api/auth/google/callback',
      ipAddress: ipAddress || '127.0.0.1',
      userAgent,
      status: 'UNAUTHORIZED',
      isSecurityAlert: true,
      details: `Blocked unauthorized Founder Google callback sign-in by ${googleEmail}`
    });
    return {
      success: false,
      error: `UNAUTHORIZED_FOUNDER_ACCESS: Account "${googleEmail}" is blocked instantly. Founder login is strictly restricted to ${PRIMARY_FOUNDER_EMAIL} only.`,
      code: 'UNAUTHORIZED_FOUNDER'
    };
  }

  if (targetRole === 'EMPLOYEE') {
    const adminAuth = resolveAdminAuth(googleEmail);
    if (
      !adminAuth.isAuthenticated ||
      adminAuth.role !== 'EMPLOYEE' ||
      !Array.isArray(adminAuth.permissions) ||
      adminAuth.permissions.length === 0
    ) {
      logAuditEvent({
        userId: googleSub,
        userEmail: googleEmail,
        userName: name,
        userRole: 'UNAUTHENTICATED',
        action: 'EMPLOYEE_GOOGLE_CALLBACK_REJECTED',
        category: 'SECURITY_VIOLATION',
        endpoint: '/api/auth/google/callback',
        ipAddress: ipAddress || '127.0.0.1',
        userAgent,
        status: 'UNAUTHORIZED',
        isSecurityAlert: true,
        details: `Blocked unauthorized Employee Google callback sign-in by ${googleEmail}`
      });
      return {
        success: false,
        error: `UNAUTHORIZED_EMPLOYEE_ACCESS: Account "${googleEmail}" is not authorized with active staff permissions.`,
        code: 'UNAUTHORIZED_EMPLOYEE'
      };
    }
  }

  // 4. Enforce UNIQUE (provider, provider_subject) identity in Firestore
  let existingUser: UserEntity | null = null;
  const oauthLink = await getOAuthAccount(`google_${googleSub}`);
  if (oauthLink) {
    existingUser = await getUserById(oauthLink.userId);
  }

  if (!existingUser) {
    const authId = await getAuthIdentity(`google_${googleSub}`);
    if (authId) {
      existingUser = await getUserById(authId.userId);
    }
  }

  if (!existingUser) {
    existingUser = await getUserByEmail(googleEmail);
  }

  const now = new Date().toISOString();
  let finalUser: UserEntity;
  const isNew = !existingUser;

  if (existingUser) {
    finalUser = existingUser;
    await linkOAuthAccount({
      id: `google_${googleSub}`,
      userId: existingUser.id,
      provider: 'google',
      provider_user_id: googleSub,
      email: googleEmail,
      email_verified: true,
      name,
      avatar,
      created_at: now
    });

    await createAuthIdentity({
      id: `google_${googleSub}`,
      userId: existingUser.id,
      provider: 'google',
      provider_user_id: googleSub,
      email: googleEmail,
      created_at: now,
      updated_at: now
    });

    const updates: Partial<UserEntity> = {};
    if (!finalUser.avatar && avatar) updates.avatar = avatar;
    if (Object.keys(updates).length > 0) {
      await updateUser(finalUser.id, updates);
    }
    await recordLastLogin(finalUser.id);
  } else {
    // Brand new NVIEL identity
    const newUserId = `usr_g_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    finalUser = {
      id: newUserId,
      auth_provider: 'google',
      provider_user_id: googleSub,
      email: googleEmail,
      email_verified: true,
      role: targetRole,
      creatorType: targetRole === 'CUSTOMER' ? undefined : (targetCreatorType || 'individual_artist'),
      status: 'active',
      name,
      avatar,
      city: 'Mumbai',
      welcomeShown: false,
      created_at: now,
      updated_at: now,
      last_login_at: now
    };

    await createUser(finalUser);

    await createAuthIdentity({
      id: `google_${googleSub}`,
      userId: newUserId,
      provider: 'google',
      provider_user_id: googleSub,
      email: googleEmail,
      created_at: now,
      updated_at: now
    });

    await linkOAuthAccount({
      id: `google_${googleSub}`,
      userId: newUserId,
      provider: 'google',
      provider_user_id: googleSub,
      email: googleEmail,
      email_verified: true,
      name,
      avatar,
      created_at: now
    });

    // Create role profile
    if (targetRole === 'CUSTOMER') {
      await upsertCustomerProfile({
        id: newUserId,
        userId: newUserId,
        name,
        email: googleEmail,
        created_at: now,
        updated_at: now
      });
    } else if (targetRole === 'INDIVIDUAL_CREATOR') {
      await upsertCreatorProfile({
        id: newUserId,
        userId: newUserId,
        artisanName: name,
        city: 'Mumbai',
        created_at: now,
        updated_at: now
      });
    } else if (targetRole === 'SMALL_BUSINESS') {
      await upsertBusinessProfile({
        id: newUserId,
        userId: newUserId,
        businessName: `${name.split(' ')[0]}'s Workshop & Studio`,
        city: 'Mumbai',
        created_at: now,
        updated_at: now
      });
    }
  }

  // 5. Issue authenticated session
  const roleForSession: AuthRole =
    targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE'
      ? targetRole
      : finalUser.role === 'FOUNDER' && !isFounderEmail(googleEmail)
        ? 'CUSTOMER'
        : (finalUser.role || targetRole);
  const sessionRes = await createRoleSession({
    userId: finalUser.id,
    email: finalUser.email,
    name: finalUser.name,
    phone: finalUser.phone,
    targetRole: roleForSession,
    creatorType: finalUser.creatorType || targetCreatorType,
    ipAddress,
    userAgent
  });

  return {
    success: true,
    token: sessionRes.token,
    firebaseCustomToken: sessionRes.firebaseCustomToken,
    user: finalUser,
    session: sessionRes.session,
    isNewUser: isNew,
    role: roleForSession,
    redirectUrl: returnUrl
  };
}

/**
 * Real Manual Email & Password Registration with Secure scrypt Hashing
 */
export async function registerEmailUser(params: {
  name: string;
  email: string;
  password: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  phone?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  success: boolean;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: UserEntity;
  session?: UserSession;
  error?: string;
}> {
  const { name, email, password, role, creatorType, phone, ipAddress, userAgent } = params;

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Please enter a valid email address.' };
  }

  if (!password || password.length < 8) {
    return { success: false, error: 'Password must be at least 8 characters long.' };
  }

  // Check if email already registered
  const existing = await getUserByEmail(cleanEmail);
  if (existing) {
    return { success: false, error: 'An account with this email address already exists. Please sign in.' };
  }

  const now = new Date().toISOString();
  const userId = `user_e_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const { salt, hash } = hashPassword(password);

  const newUser: UserEntity = {
    id: userId,
    auth_provider: 'password',
    provider_user_id: cleanEmail,
    email: cleanEmail,
    email_verified: false,
    phone: phone?.trim() || undefined,
    role,
    creatorType: role === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
    status: 'active',
    name: cleanName || cleanEmail.split('@')[0],
    city: 'Mumbai',
    welcomeShown: false,
    created_at: now,
    updated_at: now,
    last_login_at: now
  };

  await createUser(newUser);

  // Save secure identity record with salted password hash
  await createAuthIdentity({
    id: `password_${cleanEmail}`,
    userId,
    provider: 'password',
    provider_user_id: cleanEmail,
    email: cleanEmail,
    password_hash: hash,
    password_salt: salt,
    created_at: now,
    updated_at: now
  });

  // Create role profile
  if (role === 'CUSTOMER') {
    await upsertCustomerProfile({
      id: userId,
      userId,
      name: cleanName,
      email: cleanEmail,
      phone,
      created_at: now,
      updated_at: now
    });
  } else if (role === 'INDIVIDUAL_CREATOR') {
    await upsertCreatorProfile({
      id: userId,
      userId,
      artisanName: cleanName,
      city: 'Mumbai',
      created_at: now,
      updated_at: now
    });
  } else if (role === 'SMALL_BUSINESS') {
    await upsertBusinessProfile({
      id: userId,
      userId,
      businessName: `${cleanName}'s Studio`,
      city: 'Mumbai',
      created_at: now,
      updated_at: now
    });
  }

  // Issue session
  const sessionRes = await createRoleSession({
    userId,
    email: cleanEmail,
    name: cleanName,
    phone,
    targetRole: role,
    creatorType,
    ipAddress,
    userAgent
  });

  return {
    success: true,
    token: sessionRes.token,
    firebaseCustomToken: sessionRes.firebaseCustomToken,
    user: newUser,
    session: sessionRes.session
  };
}

/**
 * Real Manual Email & Password Authentication
 */
export async function loginEmailUser(params: {
  email: string;
  password: string;
  targetRole?: AuthRole;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  success: boolean;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: UserEntity;
  session?: UserSession;
  error?: string;
  code?: string;
}> {
  const { email, password, targetRole, ipAddress, userAgent } = params;
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanEmail || !password) {
    return { success: false, error: 'Email and password are required.', code: 'MISSING_CREDENTIALS' };
  }

  // Strictly block admin/staff privilege escalation on standard email login endpoint
  if (targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE') {
    return {
      success: false,
      error: 'Administrative portals require verified Founder Google OAuth or Staff Credentials.',
      code: 'UNAUTHORIZED_PORTAL'
    };
  }

  const allowedMarketplaceRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS'];
  const sanitizedTargetRole: AuthRole | undefined =
    targetRole && allowedMarketplaceRoles.includes(targetRole) ? targetRole : undefined;

  // 1. Fetch user by email
  const user = await getUserByEmail(cleanEmail);
  if (!user) {
    return { success: false, error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' };
  }

  // 2. Fetch identity record to verify scrypt hash
  const identity = await getAuthIdentity(`password_${cleanEmail}`);
  if (!identity || !identity.password_hash || !identity.password_salt) {
    // If account was created via Google, prompt to use Google
    if (user.auth_provider === 'google') {
      return {
        success: false,
        error: 'This email is linked to Google sign-in. Please use "Continue with Google".',
        code: 'GOOGLE_ACCOUNT_ONLY'
      };
    }
    return { success: false, error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' };
  }

  // 3. Verify hash with timing-safe check
  const isValid = verifyPasswordHash(password, identity.password_salt, identity.password_hash);
  if (!isValid) {
    return { success: false, error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' };
  }

  // 4. Determine effective marketplace role safely
  const effectiveRole: AuthRole = sanitizedTargetRole || user.role || 'CUSTOMER';
  const effectiveCreatorType =
    effectiveRole === 'CUSTOMER'
      ? undefined
      : effectiveRole === 'SMALL_BUSINESS'
      ? 'small_business'
      : user.creatorType || 'individual_artist';

  if (sanitizedTargetRole && sanitizedTargetRole !== user.role) {
    await updateUser(user.id, {
      role: sanitizedTargetRole,
      creatorType: effectiveCreatorType
    });
    user.role = sanitizedTargetRole;
    user.creatorType = effectiveCreatorType;
  }

  await recordLastLogin(user.id);

  // 5. Create durable session
  const sessionRes = await createRoleSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    targetRole: effectiveRole,
    creatorType: effectiveCreatorType,
    ipAddress,
    userAgent
  });

  return {
    success: true,
    token: sessionRes.token,
    firebaseCustomToken: sessionRes.firebaseCustomToken,
    user,
    session: sessionRes.session
  };
}

/**
 * Change password for authenticated password-based user and revoke other sessions
 */
export async function changeEmailUserPassword(params: {
  userId: string;
  email: string;
  currentPassword: string;
  newPassword: string;
  currentSessionId?: string;
}): Promise<{ success: boolean; error?: string; code?: string; revokedOtherSessions?: number }> {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { success: false, error: 'User email is missing from session.', code: 'MISSING_EMAIL' };
  }
  if (!params.currentPassword || !params.newPassword) {
    return { success: false, error: 'Current password and new password are required.', code: 'MISSING_FIELDS' };
  }
  if (params.newPassword.length < 8) {
    return { success: false, error: 'New password must be at least 8 characters long.', code: 'WEAK_PASSWORD' };
  }
  if (params.currentPassword === params.newPassword) {
    return { success: false, error: 'New password must differ from your current password.', code: 'SAME_PASSWORD' };
  }

  const identity = await getAuthIdentity(`password_${cleanEmail}`);
  if (!identity || !identity.password_hash || !identity.password_salt) {
    return {
      success: false,
      error: 'Password changes are only available for email & password accounts. Google Sign-In accounts manage passwords via Google.',
      code: 'OAUTH_MANAGED_ACCOUNT'
    };
  }

  const isCurrentValid = verifyPasswordHash(params.currentPassword, identity.password_salt, identity.password_hash);
  if (!isCurrentValid) {
    return { success: false, error: 'Current password is incorrect.', code: 'INVALID_CURRENT_PASSWORD' };
  }

  const { salt, hash } = hashPassword(params.newPassword);
  await updateAuthIdentityPassword(cleanEmail, salt, hash);
  const revokedOtherSessions = await revokeAllSessionsForUser(params.userId, params.currentSessionId);

  return { success: true, revokedOtherSessions };
}

/**
 * Request email password reset code (only when real SMTP delivery is configured)
 */
export async function requestPasswordResetCode(email: string): Promise<{
  success: boolean;
  configured: boolean;
  providerHint?: 'google' | 'firebase' | 'password' | 'unknown';
  error?: string;
  message?: string;
}> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, configured: isEmailConfigured(), error: 'Please enter a valid email address.' };
  }

  const user = await getUserByEmail(cleanEmail);
  const identity = await getAuthIdentity(`password_${cleanEmail}`);

  if (user && user.auth_provider === 'google' && !identity?.password_hash) {
    return {
      success: false,
      configured: isEmailConfigured(),
      providerHint: 'google',
      error: 'This account uses Google Sign-In. Please click "Continue with Google" to access your account.'
    };
  }

  if (!identity?.password_hash) {
    return {
      success: false,
      configured: isEmailConfigured(),
      providerHint: 'firebase',
      error: 'No backend password record found for this email.'
    };
  }

  if (!isEmailConfigured()) {
    return {
      success: false,
      configured: false,
      providerHint: 'password',
      error: 'Email reset delivery is not configured on this server. Please sign in or contact support@nviel.com.'
    };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  await createPasswordResetRecord({
    email: cleanEmail,
    userId: user?.id || identity.userId,
    codeHash: sha256(`${cleanEmail}:${code}:${getJwtSecret()}`),
    expiresAt,
    attempts: 0,
    consumed: false,
    createdAt: now.toISOString()
  });

  const emailRes = await sendTransactionalEmail(
    cleanEmail,
    'NVIEL Password Reset Verification Code',
    `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;">
      <h2 style="color:#0f172a;margin:0 0 12px;">Reset Your NVIEL Password</h2>
      <p style="color:#334155;font-size:14px;">Enter the 6-digit verification code below within 15 minutes to set a new password:</p>
      <div style="margin:20px 0;padding:16px;background:#0f172a;color:#fbbf24;font-size:28px;font-weight:bold;letter-spacing:6px;text-align:center;border-radius:10px;">${code}</div>
      <p style="color:#64748b;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
    </div>`
  );

  if (!emailRes.sent) {
    return {
      success: false,
      configured: true,
      providerHint: 'password',
      error: emailRes.error || 'Failed to deliver password reset email.'
    };
  }

  return {
    success: true,
    configured: true,
    providerHint: 'password',
    message: `A 6-digit password reset code has been sent to ${cleanEmail}.`
  };
}

export async function confirmPasswordResetCode(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanCode = (params.code || '').trim();
  const newPassword = params.newPassword || '';

  if (!cleanEmail || !cleanCode || !newPassword) {
    return { success: false, error: 'Email, verification code, and new password are required.' };
  }
  if (newPassword.length < 8) {
    return { success: false, error: 'New password must be at least 8 characters long.' };
  }

  const record = await getPasswordResetRecord(cleanEmail);
  if (!record || record.consumed) {
    return { success: false, error: 'No active password reset request found. Please request a new code.' };
  }
  if (Date.parse(record.expiresAt) < Date.now()) {
    return { success: false, error: 'Verification code has expired. Please request a new code.' };
  }
  if (record.attempts >= 5) {
    return { success: false, error: 'Too many invalid attempts. Please request a new code.' };
  }

  const expectedHash = sha256(`${cleanEmail}:${cleanCode}:${getJwtSecret()}`);
  const a = Buffer.from(expectedHash, 'utf8');
  const b = Buffer.from(record.codeHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await incrementPasswordResetAttempt(cleanEmail);
    return { success: false, error: 'Incorrect verification code. Please check your email and try again.' };
  }

  const { salt, hash } = hashPassword(newPassword);
  await updateAuthIdentityPassword(cleanEmail, salt, hash);
  await consumePasswordResetRecord(cleanEmail);
  await revokeAllSessionsForUser(record.userId);

  return { success: true };
}

/**
 * Cryptographically Verify Firebase Auth ID Token and Issue Backend Role Session
 * Works on all tiers (Starter & Enterprise) using verifyFirebaseIdToken() with zero IAM dependency.
 */
export async function authenticateWithFirebaseIdToken(params: {
  idToken: string;
  targetRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  nameOverride?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  success: boolean;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: UserEntity;
  session?: UserSession;
  isNewUser?: boolean;
  error?: string;
  code?: string;
}> {
  const { idToken, targetRole, creatorType, nameOverride, ipAddress, userAgent } = params;
  if (!idToken || typeof idToken !== 'string') {
    return { success: false, error: 'Firebase ID token is required.', code: 'MISSING_ID_TOKEN' };
  }

  let decoded: any = null;
  try {
    decoded = await verifyFirebaseIdToken(idToken);
  } catch (err: any) {
    return {
      success: false,
      error: 'Invalid or expired Firebase authentication token. Please sign in again.',
      code: 'INVALID_FIREBASE_TOKEN'
    };
  }

  const uid = String(decoded?.uid || decoded?.sub || '').trim();
  if (!uid) {
    return {
      success: false,
      error: 'Firebase token does not contain a valid user identifier.',
      code: 'INVALID_FIREBASE_UID'
    };
  }

  const email = String(decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const phone = String(decoded.phone_number || '').trim();
  const displayName = (nameOverride || decoded.name || (email ? email.split('@')[0] : '') || 'NVIEL Member').trim();
  const avatar = String(decoded.picture || '').trim();

  if (targetRole === 'FOUNDER') {
    if (!email || !emailVerified || !isFounderEmail(email)) {
      logAuditEvent({
        userId: uid,
        userEmail: email || 'unknown',
        userName: displayName,
        userRole: 'UNAUTHENTICATED',
        action: 'FOUNDER_FIREBASE_LOGIN_REJECTED',
        category: 'SECURITY_VIOLATION',
        endpoint: '/api/auth/session/firebase',
        ipAddress: ipAddress || '127.0.0.1',
        userAgent,
        status: 'UNAUTHORIZED',
        isSecurityAlert: true,
        details: `Blocked unauthorized Founder login attempt via Firebase token: ${email || uid} (verified=${emailVerified})`
      });
      return {
        success: false,
        error: `UNAUTHORIZED_FOUNDER_ACCESS: Account "${email || uid}" is blocked instantly. Founder login is strictly restricted to verified Gmail ${PRIMARY_FOUNDER_EMAIL} only.`,
        code: 'UNAUTHORIZED_FOUNDER'
      };
    }
  } else if (targetRole === 'EMPLOYEE') {
    const adminAuth = resolveAdminAuth(email || uid, uid);
    if (
      !email ||
      !emailVerified ||
      !adminAuth.isAuthenticated ||
      adminAuth.role !== 'EMPLOYEE' ||
      !Array.isArray(adminAuth.permissions) ||
      adminAuth.permissions.length === 0
    ) {
      logAuditEvent({
        userId: uid,
        userEmail: email || 'unknown',
        userName: displayName,
        userRole: 'UNAUTHENTICATED',
        action: 'EMPLOYEE_FIREBASE_LOGIN_REJECTED',
        category: 'SECURITY_VIOLATION',
        endpoint: '/api/auth/session/firebase',
        ipAddress: ipAddress || '127.0.0.1',
        userAgent,
        status: 'UNAUTHORIZED',
        isSecurityAlert: true,
        details: `Blocked unauthorized Employee login attempt via Firebase token: ${email || uid} (verified=${emailVerified})`
      });
      return {
        success: false,
        error: 'UNAUTHORIZED_EMPLOYEE_ACCESS: Your verified account lacks active Founder-assigned employee permissions.',
        code: 'UNAUTHORIZED_EMPLOYEE'
      };
    }
  }

  let existingUser = await getUserById(uid);
  if (!existingUser && email) {
    existingUser = await getUserByEmail(email);
  }

  const now = new Date().toISOString();
  const resolvedCreatorType = targetRole === 'CUSTOMER' || targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE'
    ? undefined
    : (creatorType || existingUser?.creatorType || (targetRole === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist'));

  let finalUser: UserEntity;
  const isNewUser = !existingUser;

  if (existingUser) {
    const updates: Partial<UserEntity> = {
      role: targetRole,
      creatorType: resolvedCreatorType,
      email_verified: existingUser.email_verified || emailVerified,
      updated_at: now,
      last_login_at: now
    };
    if (!existingUser.name && displayName) updates.name = displayName;
    if (!existingUser.avatar && avatar) updates.avatar = avatar;
    if (!existingUser.phone && phone) updates.phone = phone;
    await updateUser(existingUser.id, updates);
    finalUser = { ...existingUser, ...updates };
  } else {
    finalUser = {
      id: uid,
      auth_provider: decoded.firebase?.sign_in_provider === 'google.com' ? 'google' : phone ? 'phone' : 'password',
      provider_user_id: email || phone || uid,
      email,
      email_verified: emailVerified,
      phone: phone || undefined,
      phone_verified: Boolean(phone),
      role: targetRole,
      creatorType: resolvedCreatorType,
      status: 'active',
      name: displayName,
      avatar: avatar || undefined,
      city: '',
      welcomeShown: false,
      created_at: now,
      updated_at: now,
      last_login_at: now
    };
    await createUser(finalUser);
  }

  const targetUserId = finalUser.id;
  if (targetRole === 'CUSTOMER') {
    await upsertCustomerProfile({
      id: targetUserId,
      userId: targetUserId,
      name: finalUser.name,
      email: finalUser.email,
      phone: finalUser.phone,
      created_at: now,
      updated_at: now
    });
  } else if (targetRole === 'INDIVIDUAL_CREATOR') {
    await upsertCreatorProfile({
      id: targetUserId,
      userId: targetUserId,
      artisanName: finalUser.name,
      city: finalUser.city || '',
      created_at: now,
      updated_at: now
    });
  } else if (targetRole === 'SMALL_BUSINESS') {
    await upsertBusinessProfile({
      id: targetUserId,
      userId: targetUserId,
      businessName: `${finalUser.name.split(' ')[0]}'s Workshop & Studio`,
      city: finalUser.city || '',
      created_at: now,
      updated_at: now
    });
  }

  const sessionRes = await createRoleSession({
    userId: targetUserId,
    email: finalUser.email,
    name: finalUser.name,
    phone: finalUser.phone,
    targetRole,
    creatorType: resolvedCreatorType,
    ipAddress,
    userAgent
  });

  return {
    success: true,
    token: sessionRes.token,
    firebaseCustomToken: sessionRes.firebaseCustomToken,
    user: finalUser,
    session: sessionRes.session,
    isNewUser
  };
}

export { verifyEmployeePassword };
