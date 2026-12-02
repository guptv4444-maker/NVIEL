import express from 'express';
import {
  requestPhoneOtp,
  verifyPhoneOtp,
  resendPhoneOtp,
  logoutPhoneSession,
  dismissUserWelcome,
  getUserProfile,
  normalizeIndianPhoneNumber
} from './phoneOtpService';
import { buildSessionCookie, clearSessionCookie } from './cookieHelper';

export const phoneAuthRouter = express.Router();

/**
 * Sanitize text input to prevent XSS and command injection
 */
function sanitizeInput(str: any): string {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>?/gm, '').trim();
}

/**
 * 1. POST /api/auth/phone/send-otp (and aliases /request-otp, /send-sms-otp)
 * Sends real SMS OTP via Twilio Verify
 */
phoneAuthRouter.post(['/send-otp', '/request-otp', '/send-sms-otp', '/phone/send-otp', '/phone/request-otp'], async (req: express.Request, res: express.Response) => {
  try {
    const rawPhone = sanitizeInput(req.body?.phoneNumber || req.body?.phone);
    const rawName = sanitizeInput(req.body?.name);
    const role = (req.body?.role === 'creator' ? 'creator' : 'customer') as 'customer' | 'creator';
    const creatorType = req.body?.creatorType === 'small_business' ? 'small_business' : 'individual_artist';
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

    if (!rawPhone) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_PHONE_NUMBER',
        message: 'Please provide a valid Indian mobile phone number.'
      });
    }

    const result = await requestPhoneOtp({
      phoneNumber: rawPhone,
      name: rawName,
      role,
      creatorType,
      ipAddress
    });

    if (!result.success) {
      const statusCode =
        result.code === 'TWILIO_NOT_CONFIGURED'
          ? 503
          : result.code === 'RATE_LIMIT_EXCEEDED'
          ? 429
          : 400;
      return res.status(statusCode).json(result);
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Error in request-otp handler:', err);
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Phone verification is temporarily unavailable. Please try again later.'
    });
  }
});

/**
 * 2. POST /api/auth/phone/verify-otp (and aliases /verify-sms-otp)
 * Verifies 6-digit OTP code with Twilio Verify Check API
 */
phoneAuthRouter.post(['/verify-otp', '/verify-sms-otp', '/phone/verify-otp'], async (req: express.Request, res: express.Response) => {
  try {
    const rawPhone = sanitizeInput(req.body?.phoneNumber || req.body?.phone);
    const otp = sanitizeInput(req.body?.otp || req.body?.code);
    const rawName = sanitizeInput(req.body?.name);
    const role = (req.body?.role === 'creator' ? 'creator' : 'customer') as 'customer' | 'creator';
    const creatorType = req.body?.creatorType === 'small_business' ? 'small_business' : 'individual_artist';
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

    if (!rawPhone || !otp) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_PARAMETERS',
        message: 'Please enter both your mobile number and the 6-digit verification code.'
      });
    }

    const result = await verifyPhoneOtp({
      phoneNumber: rawPhone,
      otp,
      name: rawName,
      role,
      creatorType,
      ipAddress
    });

    if (!result.success) {
      const statusCode = result.code === 'RATE_LIMIT_EXCEEDED' ? 429 : 400;
      return res.status(statusCode).json(result);
    }

    // Set secure HttpOnly cookie for session persistence
    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Error in verify-otp handler:', err);
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Failed to verify OTP due to an internal server error.'
    });
  }
});

/**
 * 3. POST /api/auth/phone/resend-otp (and aliases)
 * Resends OTP with Twilio Verify
 */
phoneAuthRouter.post(['/resend-otp', '/phone/resend-otp'], async (req: express.Request, res: express.Response) => {
  try {
    const rawPhone = sanitizeInput(req.body?.phoneNumber || req.body?.phone);
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';

    if (!rawPhone) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_PHONE_NUMBER',
        message: 'Mobile phone number is required.'
      });
    }

    const result = await resendPhoneOtp({
      phoneNumber: rawPhone,
      ipAddress
    });

    if (!result.success) {
      const statusCode =
        result.code === 'TWILIO_NOT_CONFIGURED'
          ? 503
          : result.code === 'RATE_LIMIT_EXCEEDED'
          ? 429
          : 400;
      return res.status(statusCode).json(result);
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Error in resend-otp handler:', err);
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Failed to resend OTP.'
    });
  }
});

/**
 * 4. POST /api/auth/welcome/dismiss or /api/auth/user/dismiss-welcome
 * Saves welcomeShown = true in backend
 */
phoneAuthRouter.post(['/welcome/dismiss', '/user/dismiss-welcome', '/dismiss-welcome'], (req: express.Request, res: express.Response) => {
  try {
    const userIdOrPhone = sanitizeInput(req.body?.userId || req.body?.phone || req.body?.phoneNumber);
    if (!userIdOrPhone) {
      return res.status(400).json({ success: false, error: 'User ID or phone number is required.' });
    }

    const updatedUser = dismissUserWelcome(userIdOrPhone);
    return res.json({
      success: true,
      message: 'Welcome screen dismissed.',
      user: updatedUser
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 5. POST /auth/phone/logout & /api/auth/phone/logout
 */
phoneAuthRouter.post(['/logout', '/phone/logout'], async (req: express.Request, res: express.Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    let token = '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    } else if (req.headers.cookie && req.headers.cookie.includes('nviel_session=')) {
      const match = req.headers.cookie.match(/nviel_session=([^;]+)/);
      if (match) token = match[1];
    }

    await logoutPhoneSession(token);

    // Clear HttpOnly session cookie
    res.setHeader('Set-Cookie', clearSessionCookie(req));

    return res.json({
      success: true,
      message: 'Logged out successfully.'
    });
  } catch (err: any) {
    console.error('Error in phone logout handler:', err);
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Failed to logout session.'
    });
  }
});
