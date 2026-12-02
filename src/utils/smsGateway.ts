import { SmsMessageLog, UserRole } from '../types';
import { syncFirebaseCustomAuth } from '../lib/authService';

/**
 * NVIEL Production Real SMS OTP Client Gateway (Twilio Verify)
 * 
 * Frontend NEVER generates or verifies OTP.
 * All requests are routed securely to the server-side Twilio Verify API.
 */

export interface PhoneOtpRequestResult {
  success: boolean;
  maskedPhone?: string;
  deliveryStatus?: string;
  message: string;
  code?: string;
  retryAfterSeconds?: number;
}

export interface PhoneOtpVerifyResult {
  success: boolean;
  code?: string;
  message: string;
  token?: string;
  session?: any;
  firebaseCustomToken?: string | null;
  user?: any;
}

const SMS_STORAGE_KEY = 'nviel_sms_inbox_logs';

/**
 * Retrieve saved SMS message logs from local storage for audit view.
 */
export function getSavedSmsLogs(): SmsMessageLog[] {
  try {
    const raw = localStorage.getItem(SMS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Error reading saved SMS logs:', e);
  }
  return [];
}

/**
 * Save an SMS entry to local inbox log for user activity reference.
 */
export function saveSmsToLog(sms: SmsMessageLog) {
  try {
    const current = getSavedSmsLogs();
    const updated = [sms, ...current.slice(0, 49)]; // keep latest 50
    localStorage.setItem(SMS_STORAGE_KEY, JSON.stringify(updated));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nviel_sms_received', { detail: sms }));
    }
  } catch (e) {
    console.warn('Error saving SMS log:', e);
  }
}

/**
 * Clear all local SMS logs.
 */
export function clearSmsLogs() {
  try {
    localStorage.removeItem(SMS_STORAGE_KEY);
  } catch (e) {}
}

/**
 * 1. Request Server-Dispatched Real SMS OTP (Twilio Verify)
 */
export async function requestPhoneOtpServer(params: {
  phoneNumber: string;
  name?: string;
  role?: 'customer' | 'creator';
  creatorType?: 'individual_artist' | 'small_business';
}): Promise<PhoneOtpRequestResult> {
  try {
    const endpoints = [
      '/api/auth/phone/send-otp',
      '/api/auth/phone/request-otp',
      '/auth/phone/send-otp',
      '/auth/phone/request-otp'
    ];
    let lastError = 'Phone verification is temporarily unavailable. Please try again later.';
    let lastCode = 'SERVER_ERROR';

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneNumber: params.phoneNumber,
            phone: params.phoneNumber,
            name: params.name,
            role: params.role,
            creatorType: params.creatorType
          })
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          continue;
        }

        const data = await response.json();
        return data;
      } catch (e: any) {
        lastError = e?.message || lastError;
      }
    }

    return {
      success: false,
      code: lastCode,
      message: lastError
    };
  } catch (err: any) {
    console.error('Request Phone OTP Error:', err);
    return {
      success: false,
      code: 'NETWORK_ERROR',
      message: 'Failed to connect to authentication server. Please check your network connection.'
    };
  }
}

/**
 * 2. Verify Phone OTP via Server (Twilio Verify Check)
 */
export async function verifyPhoneOtpServer(params: {
  phoneNumber: string;
  otp: string;
  name?: string;
  role?: 'customer' | 'creator';
  creatorType?: 'individual_artist' | 'small_business';
}): Promise<PhoneOtpVerifyResult> {
  try {
    const endpoints = [
      '/api/auth/phone/verify-otp',
      '/auth/phone/verify-otp'
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneNumber: params.phoneNumber,
            phone: params.phoneNumber,
            otp: params.otp,
            code: params.otp,
            name: params.name,
            role: params.role,
            creatorType: params.creatorType
          })
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          continue;
        }

        const data = await response.json();
        if (data?.success && data?.firebaseCustomToken) {
          await syncFirebaseCustomAuth(data.firebaseCustomToken);
        }
        return data;
      } catch (e) {}
    }

    return {
      success: false,
      code: 'NETWORK_ERROR',
      message: 'Failed to communicate with verification server.'
    };
  } catch (err: any) {
    console.error('Verify Phone OTP Error:', err);
    return {
      success: false,
      code: 'NETWORK_ERROR',
      message: 'Network error during verification. Please try again.'
    };
  }
}

/**
 * 3. Resend Phone OTP via Server (Twilio Verify)
 */
export async function resendPhoneOtpServer(params: {
  phoneNumber: string;
}): Promise<PhoneOtpRequestResult> {
  try {
    const endpoints = [
      '/api/auth/phone/resend-otp',
      '/auth/phone/resend-otp'
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneNumber: params.phoneNumber,
            phone: params.phoneNumber
          })
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          continue;
        }

        return await response.json();
      } catch (e) {}
    }

    return {
      success: false,
      code: 'NETWORK_ERROR',
      message: 'Failed to resend OTP code.'
    };
  } catch (err: any) {
    console.error('Resend Phone OTP Error:', err);
    return {
      success: false,
      code: 'NETWORK_ERROR',
      message: 'Failed to resend OTP code.'
    };
  }
}

/**
 * 4. Dismiss First-Time Welcome Modal (Persists to Backend)
 */
export async function dismissWelcomeServer(userIdOrPhone: string): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/welcome/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: userIdOrPhone, phone: userIdOrPhone })
    });
    const data = await response.json();
    return data.success;
  } catch (err) {
    console.warn('Error dismissing welcome on server:', err);
    return false;
  }
}

/**
 * Dispatch real-time SMS Notification for Custom Request events
 */
export async function sendDirectSmsNotification(params: {
  recipientPhone: string;
  recipientName: string;
  recipientRole: UserRole;
  text: string;
  category: 'order_alert' | 'auto_forward' | 'escrow' | 'otp' | 'general';
  requestId?: string;
  senderHeader?: string;
}) {
  const digits = (params.recipientPhone || '').replace(/\D/g, '');
  if (digits.length < 10) {
    return {
      success: false,
      provider: 'twilio_messaging',
      message: 'Recipient phone number not provided or invalid.',
      error: 'MISSING_PHONE'
    };
  }

  const fullE164 = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  const senderHeader = params.senderHeader || 'VD-NVIEL';
  const fullSmsBody = `[${senderHeader}] ${params.text} - Nviel India`;

  let sessionToken: string | null = null;
  try {
    sessionToken = localStorage.getItem('nviel_session_token');
  } catch {}

  try {
    const res = await fetch('/api/notifications/send-sms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}`, 'x-nviel-session-token': sessionToken } : {})
      },
      body: JSON.stringify({
        recipientPhone: fullE164,
        recipientName: params.recipientName,
        recipientRole: params.recipientRole,
        text: fullSmsBody,
        category: params.category,
        requestId: params.requestId
      })
    });

    const data = await res.json().catch(() => ({}));
    const smsEntry: SmsMessageLog = {
      id: data?.messageSid || `sms-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      senderHeader,
      recipientPhone: fullE164,
      recipientName: params.recipientName,
      recipientRole: params.recipientRole,
      text: fullSmsBody,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: res.ok && data?.success ? 'sent' : 'failed',
      category: params.category,
      requestId: params.requestId
    };
    saveSmsToLog(smsEntry);

    if (!res.ok || !data?.success) {
      return {
        success: false,
        provider: 'twilio_messaging',
        message: data?.error || `SMS delivery failed (${res.status}).`,
        deliveredTo: fullE164,
        timestamp: new Date().toISOString(),
        smsLog: smsEntry
      };
    }

    return {
      success: true,
      provider: 'twilio_messaging',
      message: `SMS dispatched to ${fullE164}`,
      deliveredTo: fullE164,
      timestamp: new Date().toISOString(),
      smsLog: smsEntry
    };
  } catch (err: any) {
    return {
      success: false,
      provider: 'twilio_messaging',
      message: err?.message || 'Network error dispatching SMS.',
      deliveredTo: fullE164
    };
  }
}
