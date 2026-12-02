import crypto from 'crypto';
import twilio from 'twilio';
import {
  getUserByPhone,
  createUser,
  updateUser,
  recordLastLogin,
  upsertCustomerProfile,
  upsertCreatorProfile,
  upsertBusinessProfile
} from '../db/firestoreService';
import { createRoleSession, AuthRole } from './sessionService';

/**
 * NVIEL Production Phone OTP Authentication Service with Real Twilio Verify
 * 
 * Flow:
 * REAL PHONE NUMBER (+91)
 * → TWILIO VERIFY REAL SMS OTP DISPATCH
 * → USER RECEIVES OTP ON REAL SIM
 * → USER ENTERS 6-DIGIT CODE
 * → TWILIO VERIFY SERVER VALIDATION
 * → USER AUTHENTICATED
 * → PERSISTENT WELCOME EXPERIENCE & PORTAL ROUTING
 */

export interface NormalizedPhone {
  isValid: boolean;
  raw: string;
  cleanDigits: string; // 10 digits
  e164: string;        // +91XXXXXXXXXX
  masked: string;      // +91 98****3210
  error?: string;
}

export interface UserAuthSession {
  sessionId: string;
  userId: string;
  phoneNumber: string;
  role: 'customer' | 'creator' | 'admin';
  creatorType?: 'individual_artist' | 'small_business';
  name: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  ipAddress?: string;
}

export interface NvielUserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  phoneVerified: boolean;
  role: 'customer' | 'creator' | 'admin';
  creatorType?: 'individual_artist' | 'small_business';
  city: string;
  businessName?: string;
  avatar?: string;
  authProvider: 'phone' | 'google' | 'password';
  welcomeShown: boolean;
  isNewUser?: boolean;
  firstLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

// In-Memory Persistent Data Stores
const phoneRequestHistory = new Map<string, number[]>(); // +91XXXXXXXXXX -> timestamps [ms]
const phoneLastRequestTime = new Map<string, number>();  // +91XXXXXXXXXX -> timestamp [ms]
const activeSessions = new Map<string, UserAuthSession>(); // sessionId / token -> session
const userProfileVault = new Map<string, NvielUserRecord>(); // userId or phone -> user record

// In-Memory OTP Store for Direct SMS Gateways (Twilio Messages / Fast2SMS / Indian Gateways)
interface StoredOtpRecord {
  hashedOtp: string;
  expiresAt: number;
  attempts: number;
  channel: 'twilio_verify' | 'direct_sms';
}
const otpVault = new Map<string, StoredOtpRecord>(); // e164 -> StoredOtpRecord

// Prune expired sessions & OTPs every 5 minutes
setInterval(() => {
  const nowMs = Date.now();
  for (const [sessId, session] of activeSessions.entries()) {
    if (new Date(session.expiresAt).getTime() < nowMs) {
      activeSessions.delete(sessId);
    }
  }
  for (const [phone, record] of otpVault.entries()) {
    if (record.expiresAt < nowMs) {
      otpVault.delete(phone);
    }
  }
}, 5 * 60 * 1000);

/**
 * Lazy Twilio Verify Client Initializer
 */
export function getTwilioVerifyConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const serviceSid = (process.env.TWILIO_VERIFY_SERVICE_SID || '').trim();

  if (
    !accountSid ||
    !authToken ||
    !serviceSid ||
    !accountSid.startsWith('AC') ||
    accountSid.includes('your_') ||
    serviceSid.includes('your_')
  ) {
    return null;
  }

  try {
    const client = twilio(accountSid, authToken);
    return { client, serviceSid, accountSid };
  } catch (err) {
    console.error('[Twilio Verify Init Error]:', err);
    return null;
  }
}

/**
 * Lazy Twilio Messages Client Initializer (Direct SMS)
 */
export function getTwilioMessagesConfig() {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const fromNumber = (process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_SENDER_ID || '').trim();

  if (
    !accountSid ||
    !authToken ||
    !fromNumber ||
    !accountSid.startsWith('AC') ||
    accountSid.includes('your_')
  ) {
    return null;
  }

  try {
    const client = twilio(accountSid, authToken);
    return { client, fromNumber };
  } catch (err) {
    console.error('[Twilio Messages Init Error]:', err);
    return null;
  }
}

/**
 * Fast2SMS / Indian Gateway Configuration
 */
export function getFast2SmsApiKey(): string | null {
  const key = (process.env.FAST2SMS_API_KEY || process.env.SMS_API_KEY || '').trim();
  if (!key || key.includes('your_')) return null;
  return key;
}

/**
 * Hash an OTP for secure storage
 */
function hashOtp(otp: string): string {
  const secret = process.env.OTP_HASH_SALT || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('OTP_HASH_SALT / JWT_SECRET environment variable is missing or shorter than 32 characters.');
  }
  return crypto.createHmac('sha256', secret).update(otp).digest('hex');
}

/**
 * 1. Normalize & Validate Indian Phone Number (+91)
 */
export function normalizeIndianPhoneNumber(input: string): NormalizedPhone {
  if (!input || typeof input !== 'string') {
    return { isValid: false, raw: '', cleanDigits: '', e164: '', masked: '', error: 'Phone number is required.' };
  }

  let digits = input.replace(/\D/g, '');

  // Handle +91 or 0 prefix
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10) {
    return {
      isValid: false,
      raw: input,
      cleanDigits: digits,
      e164: '',
      masked: '',
      error: 'Please enter a valid 10-digit Indian mobile number.'
    };
  }

  // Validate Indian mobile operator starting digit (6, 7, 8, 9)
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      isValid: false,
      raw: input,
      cleanDigits: digits,
      e164: '',
      masked: '',
      error: 'Indian mobile numbers must start with digit 6, 7, 8, or 9.'
    };
  }

  const e164 = `+91${digits}`;
  const masked = `+91 ${digits.slice(0, 2)}****${digits.slice(6)}`;

  return { isValid: true, raw: input, cleanDigits: digits, e164, masked };
}

const ipRequestHistory = new Map<string, number[]>();
const verifyAttemptHistory = new Map<string, { count: number; resetAt: number }>();

/**
 * 2. Rate Limiting & Cooldown Protection (Per Phone & Per IP)
 * - Max 3 requests per 15 minutes per phone number
 * - Cooldown: 60 seconds between requests per phone
 * - Max 10 requests per 15 minutes per IP
 */
export function checkPhoneRateLimit(e164: string, ipAddress?: string): { allowed: boolean; reason?: string; retryAfterSeconds?: number } {
  const now = Date.now();
  const COOLDOWN_MS = 60 * 1000;      // 60 seconds
  const WINDOW_MS = 15 * 60 * 1000;   // 15 minutes
  const MAX_REQUESTS = 3;
  const MAX_IP_REQUESTS = 10;

  // Check 60-second cooldown per phone
  const lastTime = phoneLastRequestTime.get(e164) || 0;
  if (now - lastTime < COOLDOWN_MS) {
    const remainingSec = Math.ceil((COOLDOWN_MS - (now - lastTime)) / 1000);
    return {
      allowed: false,
      reason: `Please wait ${remainingSec} seconds before requesting another SMS OTP.`,
      retryAfterSeconds: remainingSec
    };
  }

  // Check 15-minute sliding window rate limit per phone
  const history = (phoneRequestHistory.get(e164) || []).filter(ts => now - ts < WINDOW_MS);
  if (history.length >= MAX_REQUESTS) {
    const oldest = history[0];
    const remainingSec = Math.ceil((WINDOW_MS - (now - oldest)) / 1000);
    return {
      allowed: false,
      reason: `Maximum OTP request limit reached (3 per 15 minutes). Please try again in ${Math.ceil(remainingSec / 60)} minutes.`,
      retryAfterSeconds: remainingSec
    };
  }

  // Check IP rate limit if provided
  if (ipAddress) {
    const ipHistory = (ipRequestHistory.get(ipAddress) || []).filter(ts => now - ts < WINDOW_MS);
    if (ipHistory.length >= MAX_IP_REQUESTS) {
      const oldestIp = ipHistory[0];
      const remainingSec = Math.ceil((WINDOW_MS - (now - oldestIp)) / 1000);
      return {
        allowed: false,
        reason: `Maximum OTP request limit reached from your network. Please try again in ${Math.ceil(remainingSec / 60)} minutes.`,
        retryAfterSeconds: remainingSec
      };
    }
  }

  return { allowed: true };
}

/**
 * Record a phone OTP request event for rate limiting
 */
function recordPhoneRequestEvent(e164: string, ipAddress?: string) {
  const now = Date.now();
  phoneLastRequestTime.set(e164, now);
  const WINDOW_MS = 15 * 60 * 1000;
  const history = (phoneRequestHistory.get(e164) || []).filter(ts => now - ts < WINDOW_MS);
  history.push(now);
  phoneRequestHistory.set(e164, history);

  if (ipAddress) {
    const ipHistory = (ipRequestHistory.get(ipAddress) || []).filter(ts => now - ts < WINDOW_MS);
    ipHistory.push(now);
    ipRequestHistory.set(ipAddress, ipHistory);
  }
}

/**
 * 3. Send Real SMS OTP via Multi-Provider SMS Gateway
 */
export async function requestPhoneOtp(params: {
  phoneNumber: string;
  name?: string;
  role?: 'customer' | 'creator';
  creatorType?: 'individual_artist' | 'small_business';
  ipAddress?: string;
}): Promise<{
  success: boolean;
  message: string;
  maskedPhone?: string;
  code?: string;
  retryAfterSeconds?: number;
}> {
  const norm = normalizeIndianPhoneNumber(params.phoneNumber);
  if (!norm.isValid) {
    return {
      success: false,
      code: 'INVALID_PHONE_NUMBER',
      message: norm.error || 'Please enter a valid 10-digit Indian mobile number.'
    };
  }

  // Check Rate Limits & Cooldowns (per Phone and per IP)
  const limitCheck = checkPhoneRateLimit(norm.e164, params.ipAddress);
  if (!limitCheck.allowed) {
    return {
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: limitCheck.reason || 'Rate limit exceeded.',
      retryAfterSeconds: limitCheck.retryAfterSeconds
    };
  }

  // Provider 1: Twilio Verify Service
  const twilioVerify = getTwilioVerifyConfig();
  if (twilioVerify) {
    try {
      const { client, serviceSid } = twilioVerify;
      await client.verify.v2.services(serviceSid)
        .verifications
        .create({
          to: norm.e164,
          channel: 'sms'
        });

      recordPhoneRequestEvent(norm.e164, params.ipAddress);
      otpVault.set(norm.e164, {
        hashedOtp: '',
        expiresAt: Date.now() + 5 * 60 * 1000,
        attempts: 0,
        channel: 'twilio_verify'
      });

      return {
        success: true,
        message: `Real verification code sent to ${norm.masked} via SMS.`,
        maskedPhone: norm.masked
      };
    } catch (err: any) {
      console.error('[Twilio Verify Dispatch Error]:', err?.message || err);
      if (err?.status === 429 || err?.code === 60203) {
        return {
          success: false,
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many verification attempts. Please try again later.'
        };
      }
    }
  }

  // Provider 2: Direct SMS (Twilio Messages / Fast2SMS / SMS Gateway)
  const twilioMsg = getTwilioMessagesConfig();
  const fast2smsKey = getFast2SmsApiKey();

  if (twilioMsg || fast2smsKey) {
    // Generate secure 6-digit OTP
    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const hashed = hashOtp(rawOtp);
    let smsSent = false;

    // Try Twilio Programmable SMS
    if (twilioMsg) {
      try {
        const { client, fromNumber } = twilioMsg;
        await client.messages.create({
          to: norm.e164,
          from: fromNumber,
          body: `Your NVIEL verification code is ${rawOtp}. Valid for 5 minutes. Do not share this code with anyone.`
        });
        smsSent = true;
      } catch (twErr: any) {
        console.error('[Twilio Message Send Error]:', twErr?.message || twErr);
      }
    }

    // Try Fast2SMS Indian SMS Gateway (Quick SMS Route)
    if (!smsSent && fast2smsKey) {
      try {
        const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            'authorization': fast2smsKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            route: 'otp',
            variables_values: rawOtp,
            numbers: norm.cleanDigits
          })
        });
        const resJson: any = await response.json();
        if (resJson.return) {
          smsSent = true;
        } else {
          console.warn('[Fast2SMS Warning]:', resJson.message);
        }
      } catch (f2sErr) {
        console.error('[Fast2SMS Error]:', f2sErr);
      }
    }

    if (smsSent) {
      recordPhoneRequestEvent(norm.e164, params.ipAddress);
      otpVault.set(norm.e164, {
        hashedOtp: hashed,
        expiresAt: Date.now() + 5 * 60 * 1000, // 5 minutes
        attempts: 0,
        channel: 'direct_sms'
      });

      return {
        success: true,
        message: `Real verification code sent to ${norm.masked} via SMS.`,
        maskedPhone: norm.masked
      };
    }
  }

  // If no SMS provider configured or credentials failed
  return {
    success: false,
    code: 'SMS_GATEWAY_NOT_CONFIGURED',
    message: 'Phone verification is currently unavailable. Please use Google or email sign-in.'
  };
}

/**
 * 4. Verify OTP Code
 */
export async function verifyPhoneOtp(params: {
  phoneNumber: string;
  otp: string;
  name?: string;
  role?: 'customer' | 'creator';
  creatorType?: 'individual_artist' | 'small_business';
  ipAddress?: string;
}): Promise<{
  success: boolean;
  message: string;
  token?: string;
  firebaseCustomToken?: string | null;
  user?: NvielUserRecord;
  code?: string;
}> {
  const norm = normalizeIndianPhoneNumber(params.phoneNumber);
  if (!norm.isValid) {
    return {
      success: false,
      code: 'INVALID_PHONE_NUMBER',
      message: norm.error || 'Please enter a valid 10-digit Indian mobile number.'
    };
  }

  // Rate Limiting: Max 5 verification attempts per 10 minutes per phone/IP
  const VERIFY_WINDOW_MS = 10 * 60 * 1000;
  const MAX_VERIFY_ATTEMPTS = 5;
  const verifyKey = `${norm.e164}_${params.ipAddress || 'no_ip'}`;
  const now = Date.now();
  const attempt = verifyAttemptHistory.get(verifyKey) || { count: 0, resetAt: now + VERIFY_WINDOW_MS };
  if (now > attempt.resetAt) {
    attempt.count = 1;
    attempt.resetAt = now + VERIFY_WINDOW_MS;
  } else {
    attempt.count++;
  }
  verifyAttemptHistory.set(verifyKey, attempt);

  if (attempt.count > MAX_VERIFY_ATTEMPTS) {
    const remainingSec = Math.ceil((attempt.resetAt - now) / 1000);
    return {
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      message: `Too many verification attempts. Please wait ${Math.ceil(remainingSec / 60)} minutes before trying again.`
    };
  }

  const cleanOtp = (params.otp || '').trim();
  if (!cleanOtp || cleanOtp.length !== 6 || !/^\d{6}$/.test(cleanOtp)) {
    return {
      success: false,
      code: 'INVALID_OTP_FORMAT',
      message: 'Please enter the 6-digit code sent to your phone.'
    };
  }

  const storedRecord = otpVault.get(norm.e164);

  // Check Twilio Verify if that was the dispatch channel
  const twilioConfig = getTwilioVerifyConfig();
  if (storedRecord?.channel === 'twilio_verify' && twilioConfig) {
    try {
      const { client, serviceSid } = twilioConfig;
      const verificationCheck = await client.verify.v2.services(serviceSid)
        .verificationChecks
        .create({
          to: norm.e164,
          code: cleanOtp
        });

      if (verificationCheck.status !== 'approved') {
        return {
          success: false,
          code: 'INVALID_OTP',
          message: 'Incorrect OTP. Please check the code sent to your phone and try again.'
        };
      }
    } catch (err: any) {
      console.error('[Twilio Verify Check Error]:', err?.message || err);
      if (err?.code === 20404) {
        return {
          success: false,
          code: 'OTP_EXPIRED',
          message: 'This OTP has expired. Please request a new code.'
        };
      }
      return {
        success: false,
        code: 'VERIFICATION_FAILED',
        message: 'Incorrect OTP. Please try again.'
      };
    }
  } else if (storedRecord?.channel === 'direct_sms') {
    // Check direct SMS hashed OTP
    if (Date.now() > storedRecord.expiresAt) {
      otpVault.delete(norm.e164);
      return {
        success: false,
        code: 'OTP_EXPIRED',
        message: 'This OTP has expired. Please request a new code.'
      };
    }

    if (storedRecord.attempts >= 3) {
      otpVault.delete(norm.e164);
      return {
        success: false,
        code: 'MAX_ATTEMPTS_EXCEEDED',
        message: 'Maximum verification attempts exceeded. Please request a new OTP.'
      };
    }

    storedRecord.attempts++;
    const providedHash = hashOtp(cleanOtp);
    if (providedHash !== storedRecord.hashedOtp) {
      return {
        success: false,
        code: 'INVALID_OTP',
        message: 'Incorrect OTP code. Please try again.'
      };
    }

    // Clear used OTP
    otpVault.delete(norm.e164);
  } else {
    // Fallback verification check with Twilio Verify directly if active
    if (twilioConfig) {
      try {
        const { client, serviceSid } = twilioConfig;
        const verificationCheck = await client.verify.v2.services(serviceSid)
          .verificationChecks
          .create({
            to: norm.e164,
            code: cleanOtp
          });

        if (verificationCheck.status !== 'approved') {
          return {
            success: false,
            code: 'INVALID_OTP',
            message: 'Incorrect OTP. Please try again.'
          };
        }
      } catch (err: any) {
        return {
          success: false,
          code: 'INVALID_OTP',
          message: 'Incorrect or expired OTP. Please request a new code.'
        };
      }
    } else {
      return {
        success: false,
        code: 'OTP_NOT_FOUND',
        message: 'No active OTP request found. Please request a new code.'
      };
    }
  }

  // Verification Approved: Find or Create User Record in Firestore
  let existingUser = await getUserByPhone(norm.e164);
  const isNewUser = !existingUser;

  const userRole: 'customer' | 'creator' | 'admin' = existingUser
    ? (existingUser.role === 'CUSTOMER' ? 'customer' : 'creator')
    : (params.role === 'creator' ? 'creator' : 'customer');

  const creatorType: 'individual_artist' | 'small_business' | undefined = userRole === 'creator'
    ? (existingUser?.creatorType || (params.creatorType === 'small_business' ? 'small_business' : 'individual_artist'))
    : undefined;

  const userName = existingUser?.name || params.name?.trim() || `Member ${norm.cleanDigits.slice(-4)}`;
  const welcomeShown = existingUser ? Boolean(existingUser.welcomeShown) : false;
  const userId = existingUser?.id || `user_ph_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const nowIso = new Date().toISOString();

  if (!existingUser) {
    const roleForDb: AuthRole = userRole === 'customer'
      ? 'CUSTOMER'
      : (creatorType === 'small_business' ? 'SMALL_BUSINESS' : 'INDIVIDUAL_CREATOR');

    await createUser({
      id: userId,
      auth_provider: 'phone',
      provider_user_id: norm.e164,
      email: '',
      email_verified: false,
      phone: norm.e164,
      phone_verified: true,
      role: roleForDb,
      creatorType,
      status: 'active',
      name: userName,
      city: '',
      welcomeShown: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso
    });

    if (roleForDb === 'CUSTOMER') {
      await upsertCustomerProfile({
        id: userId,
        userId,
        name: userName,
        email: '',
        phone: norm.e164,
        created_at: nowIso,
        updated_at: nowIso
      });
    } else if (roleForDb === 'INDIVIDUAL_CREATOR') {
      await upsertCreatorProfile({
        id: userId,
        userId,
        artisanName: userName,
        city: '',
        created_at: nowIso,
        updated_at: nowIso
      });
    } else {
      await upsertBusinessProfile({
        id: userId,
        userId,
        businessName: `${userName}'s Studio`,
        city: '',
        created_at: nowIso,
        updated_at: nowIso
      });
    }
  } else {
    await recordLastLogin(existingUser.id);
  }

  // Issue Cryptographically Signed Session Token in Firestore
  const targetRole: AuthRole = userRole === 'customer'
    ? 'CUSTOMER'
    : (creatorType === 'small_business' ? 'SMALL_BUSINESS' : 'INDIVIDUAL_CREATOR');

  const sessionResult = await createRoleSession({
    userId,
    email: existingUser?.email || '',
    name: userName,
    phone: norm.e164,
    targetRole,
    creatorType,
    ipAddress: params.ipAddress
  });

  const userRecord: NvielUserRecord = {
    id: userId,
    name: userName,
    email: existingUser?.email || '',
    phone: norm.e164,
    phoneVerified: true,
    role: userRole,
    creatorType,
    city: existingUser?.city || '',
    businessName: existingUser?.businessName || (userRole === 'creator' && creatorType === 'small_business' ? `${userName.split(' ')[0]}'s Workshop & Studio` : `${userName.split(' ')[0]}'s Atelier`),
    avatar: existingUser?.avatar || '',
    authProvider: 'phone',
    welcomeShown,
    isNewUser,
    firstLoginAt: existingUser?.created_at || nowIso,
    createdAt: existingUser?.created_at || nowIso,
    updatedAt: nowIso
  };

  userProfileVault.set(norm.e164, userRecord);
  userProfileVault.set(userId, userRecord);

  return {
    success: true,
    message: 'Mobile OTP verified successfully.',
    token: sessionResult.token,
    firebaseCustomToken: sessionResult.firebaseCustomToken,
    user: userRecord
  };
}

/**
 * 5. Resend OTP Action
 */
export async function resendPhoneOtp(params: {
  phoneNumber: string;
  ipAddress?: string;
}) {
  return await requestPhoneOtp({
    phoneNumber: params.phoneNumber,
    ipAddress: params.ipAddress
  });
}

/**
 * 6. Dismiss Welcome Screen (Persistent)
 */
export function dismissUserWelcome(userIdOrPhone: string): NvielUserRecord | null {
  if (!userIdOrPhone) return null;
  const user = userProfileVault.get(userIdOrPhone);
  if (user) {
    user.welcomeShown = true;
    user.updatedAt = new Date().toISOString();
    userProfileVault.set(user.id, user);
    if (user.phone) userProfileVault.set(user.phone, user);
    return user;
  }
  return null;
}

/**
 * 7. Get User Profile by ID or Phone
 */
export function getUserProfile(userIdOrPhone: string): NvielUserRecord | null {
  return userProfileVault.get(userIdOrPhone) || null;
}

/**
 * 8. Session Revocation / Logout Action
 */
export async function logoutPhoneSession(tokenOrSessionId?: string): Promise<{ success: boolean; message: string }> {
  if (tokenOrSessionId) {
    activeSessions.delete(tokenOrSessionId);
    for (const [key, sess] of activeSessions.entries()) {
      if (sess.token === tokenOrSessionId || sess.sessionId === tokenOrSessionId) {
        activeSessions.delete(key);
      }
    }
  }
  return { success: true, message: 'Logged out successfully.' };
}
