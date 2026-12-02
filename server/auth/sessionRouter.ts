import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  createRoleSession,
  verifySessionToken,
  revokeSession,
  authenticateGoogleUser,
  authenticateWithFirebaseIdToken,
  generateGoogleOAuthRedirectUrl,
  exchangeGoogleOAuthCode,
  registerEmailUser,
  loginEmailUser,
  getGoogleOAuthClientId,
  verifyEmployeePassword,
  listUserActiveSessions,
  revokeSpecificUserSession,
  revokeAllUserSessions,
  changeEmailUserPassword,
  requestPasswordResetCode,
  confirmPasswordResetCode,
  AuthRole
} from './sessionService';
import { logAuditEvent } from '../admin/auditService';
import { resolveAdminAuth, isFounderEmail, PRIMARY_FOUNDER_EMAIL } from '../admin/adminAuthService';
import {
  updateUser,
  getUserById,
  upsertCustomerProfile,
  upsertCreatorProfile,
  upsertBusinessProfile,
  mintFirebaseCustomToken
} from '../db/firestoreService';
import { buildSessionCookie, clearSessionCookie, isHttpsRequest } from './cookieHelper';

export const sessionRouter = express.Router();

/**
 * Helper to detect current preview / server origin
 */
export function getOrigin(req: express.Request): string {
  if (process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${forwardedProto}://${host}`;
}

function extractSessionToken(req: express.Request): string {
  const authHeader = req.headers.authorization || '';
  const headerToken = (req.headers['x-nviel-session-token'] as string) || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';
  const rawCookieMatch = req.headers.cookie?.match(/(?:^|;\s*)nviel_session=([^;]+)/);
  let cookieToken = '';
  if (rawCookieMatch?.[1]) {
    try {
      cookieToken = decodeURIComponent(rawCookieMatch[1]);
    } catch {
      cookieToken = rawCookieMatch[1];
    }
  }
  const bodyToken = typeof (req.body as any)?.token === 'string' ? (req.body as any).token : '';
  return (headerToken || bearerToken || cookieToken || bodyToken || '').trim();
}

function clearAllAuthCookies(req: express.Request, res: express.Response): void {
  const clearStateCookie = isHttpsRequest(req)
    ? 'nviel_oauth_state=; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=0'
    : 'nviel_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  res.setHeader('Set-Cookie', [clearSessionCookie(req), clearStateCookie]);
}

/**
 * 0. GET /api/auth/session/google/config
 * Returns real Google OAuth configuration status and required Google Cloud settings
 */
sessionRouter.get(['/google/config', '/google-config'], (req: express.Request, res: express.Response) => {
  const origin = getOrigin(req);
  const clientId = getGoogleOAuthClientId();
  const isConfigured = Boolean(clientId && clientId.includes('.apps.googleusercontent.com'));

  let firebaseAuthOrigin: string | null = null;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (cfg?.authDomain) {
        firebaseAuthOrigin = `https://${String(cfg.authDomain).trim()}`;
      }
    }
  } catch {}

  const authorizedOrigins = [origin, 'http://localhost:3000', ...(firebaseAuthOrigin ? [firebaseAuthOrigin] : [])];
  const authorizedRedirectUris = [
    `${origin}/api/auth/google/callback`,
    `${origin}/auth/callback`,
    ...(firebaseAuthOrigin ? [`${firebaseAuthOrigin}/__/auth/handler`] : []),
    'http://localhost:3000/api/auth/google/callback'
  ];

  return res.json({
    success: true,
    configured: isConfigured,
    clientId: isConfigured ? clientId : null,
    origin,
    authorizedOrigins,
    authorizedRedirectUris,
    notice: isConfigured
      ? 'Google OAuth is configured with active Google Client ID.'
      : 'Google OAuth requires GOOGLE_CLIENT_ID to be configured. Set your Google Cloud OAuth Client ID to enable seamless one-click Google login.'
  });
});

/**
 * 0a. GET /api/auth/session/google/start (or /api/auth/google/start)
 * Initiates full-page redirect to Google OAuth 2.0 Authorization screen
 */
sessionRouter.get(['/google/start', '/google-start', '/google/redirect', '/google/url'], (req: express.Request, res: express.Response) => {
  const origin = getOrigin(req);
  const rawRole = (req.query.role as string) || (req.query.selectedRole as string) || 'CUSTOMER';
  const rawCreatorType = (req.query.creatorType as string) || (req.query.type === 'studio' ? 'small_business' : 'individual_artist');
  const returnUrl = (req.query.returnUrl as string) || '/';
  const format = req.query.format as string;

  const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE'];
  const role: AuthRole = validRoles.includes(rawRole as AuthRole) ? (rawRole as AuthRole) : 'CUSTOMER';
  const creatorType = role === 'CUSTOMER' ? undefined : (rawCreatorType === 'small_business' ? 'small_business' : 'individual_artist');

  const { authUrl, state, redirectUri } = generateGoogleOAuthRedirectUrl({
    role,
    creatorType,
    origin,
    returnUrl
  });

  // Store state in secure HttpOnly cookie for extra resilience
  const stateCookieAttrs = isHttpsRequest(req)
    ? 'Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=900'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=900';
  res.setHeader('Set-Cookie', `nviel_oauth_state=${state}; ${stateCookieAttrs}`);

  // If client requested JSON response (AJAX/Fetch)
  if (format === 'json' || req.headers.accept?.includes('application/json')) {
    return res.json({
      success: true,
      url: authUrl,
      state,
      redirectUri
    });
  }

  // Direct 302 Full-Page Browser Redirect to Google
  return res.redirect(authUrl);
});

/**
 * 0b. GET /api/auth/session/google/callback (or /auth/callback)
 * Full-Page Redirect OAuth 2.0 Callback handler from Google
 */
sessionRouter.get(['/google/callback', '/callback', '/google-callback'], async (req: express.Request, res: express.Response) => {
  const origin = getOrigin(req);
  const code = req.query.code as string;
  const state = req.query.state as string;
  const googleError = req.query.error as string;
  const googleErrorDesc = req.query.error_description as string;

  // 1. Handle errors returned by Google
  if (googleError) {
    console.warn(`[Google OAuth Callback Error]: ${googleError} - ${googleErrorDesc || 'No details'}`);

    let userFriendlyError = 'Google sign-in could not be completed.';
    if (googleError === 'access_denied') {
      userFriendlyError = 'Google sign-in was cancelled. Please click Continue with Google to try again.';
    } else if (googleError === 'redirect_uri_mismatch') {
      userFriendlyError = `Google OAuth configuration notice: The redirect URI "${origin}/api/auth/google/callback" is not yet listed in Authorized Redirect URIs in Google Cloud Console.`;
    } else if (googleError === 'unauthorized_client') {
      userFriendlyError = 'Google OAuth Client ID is unauthorized or disabled in Google Cloud Console.';
    } else if (googleErrorDesc) {
      userFriendlyError = `Google sign-in error: ${googleErrorDesc}`;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>NVIEL Authentication</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; }
    .card { background: #1e293b; padding: 24px; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); text-align: center; max-width: 380px; border: 1px solid #ef4444; }
  </style>
</head>
<body>
  <div class="card">
    <h3 style="margin: 0 0 8px 0; font-size: 17px; color: #ef4444;">Sign-in Interrupted</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 13px; line-height: 1.5;">${userFriendlyError}</p>
  </div>
  <script>
    (function() {
      if (window.opener) {
        window.opener.postMessage({
          type: 'NVIEL_GOOGLE_AUTH_ERROR',
          error: ${JSON.stringify(userFriendlyError)},
          code: ${JSON.stringify(googleError || 'AUTH_ERROR')}
        }, '*');
        setTimeout(function() { window.close(); }, 1800);
      } else {
        setTimeout(function() { window.location.href = '/?authError=' + encodeURIComponent(${JSON.stringify(userFriendlyError)}); }, 1500);
      }
    })();
  </script>
</body>
</html>`);
  }

  // 2. Read state from query or cookie
  const cookieHeader = req.headers.cookie || '';
  const cookieMatch = cookieHeader.match(/nviel_oauth_state=([^;]+)/);
  const cookieState = cookieMatch ? cookieMatch[1] : undefined;

  const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || '';

  try {
    const exchangeResult = await exchangeGoogleOAuthCode({
      code,
      state: state || cookieState || '',
      origin,
      ipAddress,
      userAgent,
      cookieState
    });

    if (!exchangeResult.success || !exchangeResult.token || !exchangeResult.user) {
      const errMsg = exchangeResult.error || 'Failed to authenticate Google credentials on NVIEL server.';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>NVIEL Authentication</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; }
    .card { background: #1e293b; padding: 24px; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); text-align: center; max-width: 380px; border: 1px solid #ef4444; }
  </style>
</head>
<body>
  <div class="card">
    <h3 style="margin: 0 0 8px 0; font-size: 17px; color: #ef4444;">Authentication Error</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 13px; line-height: 1.5;">${errMsg}</p>
  </div>
  <script>
    (function() {
      if (window.opener) {
        window.opener.postMessage({
          type: 'NVIEL_GOOGLE_AUTH_ERROR',
          error: ${JSON.stringify(errMsg)},
          code: ${JSON.stringify(exchangeResult.code || 'AUTH_FAILED')}
        }, '*');
        setTimeout(function() { window.close(); }, 2000);
      } else {
        setTimeout(function() { window.location.href = '/?authError=' + encodeURIComponent(${JSON.stringify(errMsg)}); }, 1800);
      }
    })();
  </script>
</body>
</html>`);
    }

    // Set secure HttpOnly session cookie (SameSite=None; Secure for iframe preview compatibility)
    const clearStateCookie = isHttpsRequest(req)
      ? 'nviel_oauth_state=; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=0'
      : 'nviel_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
    res.setHeader('Set-Cookie', [
      buildSessionCookie(req, exchangeResult.token),
      clearStateCookie
    ]);

    // Determine target portal path
    const resolvedRole = exchangeResult.role || exchangeResult.user.role;
    let portalParam = 'customer';
    if (resolvedRole === 'INDIVIDUAL_CREATOR') {
      portalParam = 'creator&type=individual';
    } else if (resolvedRole === 'SMALL_BUSINESS') {
      portalParam = 'creator&type=studio';
    } else if (resolvedRole === 'FOUNDER') {
      portalParam = 'admin';
    }

    const isNewParam = exchangeResult.isNewUser ? '&isNewUser=1' : '';
    const successRedirect = `/?authSuccess=1&portal=${portalParam}&token=${encodeURIComponent(exchangeResult.token)}${isNewParam}`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>NVIEL Authentication</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; }
    .card { background: #1e293b; padding: 28px; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); text-align: center; max-width: 380px; border: 1px solid #334155; }
    .spinner { width: 36px; height: 36px; border: 3px solid #334155; border-top-color: #14b8a6; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h3 style="margin: 0 0 8px 0; font-size: 18px; color: #14b8a6;">Authentication Successful</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 14px;">Redirecting back to NVIEL...</p>
  </div>
  <script>
    (function() {
      var authData = {
        type: 'NVIEL_GOOGLE_AUTH_SUCCESS',
        token: ${JSON.stringify(exchangeResult.token)},
        firebaseCustomToken: ${JSON.stringify(exchangeResult.firebaseCustomToken || null)},
        user: ${JSON.stringify(exchangeResult.user)},
        session: ${JSON.stringify(exchangeResult.session)},
        role: ${JSON.stringify(resolvedRole)},
        isNewUser: ${Boolean(exchangeResult.isNewUser)}
      };
      if (window.opener) {
        try {
          window.opener.postMessage(authData, '*');
        } catch (e) {
          console.warn('postMessage to opener failed:', e);
        }
        setTimeout(function() { window.close(); }, 400);
      } else {
        window.location.href = ${JSON.stringify(successRedirect)};
      }
    })();
  </script>
</body>
</html>`);
  } catch (err: any) {
    console.error('[Google Callback Exception]:', err);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>NVIEL Authentication</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; }
    .card { background: #1e293b; padding: 24px; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); text-align: center; max-width: 380px; border: 1px solid #ef4444; }
  </style>
</head>
<body>
  <div class="card">
    <h3 style="margin: 0 0 8px 0; font-size: 17px; color: #ef4444;">Server Error</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 13px;">An unexpected error occurred during Google sign-in. Please try again.</p>
  </div>
  <script>
    (function() {
      if (window.opener) {
        window.opener.postMessage({
          type: 'NVIEL_GOOGLE_AUTH_ERROR',
          error: 'An unexpected error occurred during Google sign-in. Please try again.'
        }, '*');
        setTimeout(function() { window.close(); }, 1500);
      } else {
        setTimeout(function() { window.location.href = '/?authError=' + encodeURIComponent('An unexpected error occurred.'); }, 1500);
      }
    })();
  </script>
</body>
</html>`);
  }
});

/**
 * 0c. GET /api/auth/session/me (or /api/auth/session/current)
 * Restores active session directly from secure HttpOnly cookie or Authorization header
 */
sessionRouter.get(['/me', '/current', '/user/me'], async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        authenticated: false,
        error: 'No active session token found.',
        code: 'NO_SESSION'
      });
    }

    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session || !verification.user) {
      if (verification.code === 'REVOKED' || verification.code === 'EXPIRED' || verification.code === 'INVALID_TOKEN') {
        clearAllAuthCookies(req, res);
      }
      return res.status(401).json({
        success: false,
        authenticated: false,
        error: verification.error || 'Session is invalid or expired.',
        code: verification.code || 'INVALID_SESSION'
      });
    }

    const firebaseCustomToken = await mintFirebaseCustomToken(verification.session.userId, {
      nvielRole: verification.session.role,
      verifiedCreator:
        verification.session.role === 'INDIVIDUAL_CREATOR' ||
        verification.session.role === 'SMALL_BUSINESS'
    });

    return res.json({
      success: true,
      authenticated: true,
      user: verification.user,
      session: verification.session,
      token,
      firebaseCustomToken
    });
  } catch (err: any) {
    console.error('Session Me Route Error:', err);
    return res.status(500).json({
      success: false,
      authenticated: false,
      error: 'Internal server error while resolving session.'
    });
  }
});

/**
 * 1. POST /api/auth/session/google
 * Real Google OAuth Token Verification & Session Creation
 */
sessionRouter.post(['/google', '/google-auth', '/verify-google'], async (req: express.Request, res: express.Response) => {
  try {
    const { idToken, selectedRole = 'CUSTOMER', creatorType } = req.body || {};

    if (!idToken) {
      return res.status(400).json({
        success: false,
        error: 'Google ID token is required.',
        code: 'MISSING_GOOGLE_TOKEN'
      });
    }

    const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE'];
    const normalizedRole = validRoles.includes(selectedRole) ? selectedRole : 'CUSTOMER';

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    const authResult = await authenticateGoogleUser({
      idToken,
      selectedRole: normalizedRole,
      creatorType: normalizedRole === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
      ipAddress,
      userAgent
    });

    if (!authResult.success) {
      const status = authResult.code?.startsWith('UNAUTHORIZED') ? 403 : 401;
      return res.status(status).json(authResult);
    }

    // Set secure HttpOnly session cookie
    if (authResult.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, authResult.token));
    }

    return res.json({
      success: true,
      token: authResult.token,
      firebaseCustomToken: authResult.firebaseCustomToken,
      user: authResult.user,
      session: authResult.session,
      isNewUser: authResult.isNewUser
    });
  } catch (err: any) {
    console.error('Google Auth Route Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Google authentication service encountered an error. Please try again.',
      code: 'GOOGLE_AUTH_ERROR'
    });
  }
});

/**
 * 1b. POST /api/auth/session/role/select
 * Authoritative role selection for newly registered Google users
 */
sessionRouter.post(['/role/select', '/select-role'], async (req: express.Request, res: express.Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieHeader = req.headers.cookie || '';
    let cookieToken = '';
    if (cookieHeader) {
      const match = cookieHeader.match(/nviel_session=([^;]+)/);
      if (match) cookieToken = match[1];
    }
    const sessionToken =
      (req.headers['x-nviel-session-token'] as string) ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '') ||
      (req.body?.token as string) ||
      cookieToken;
    const { selectedRole, creatorType, idToken } = req.body || {};

    let targetUserId: string | undefined;
    if (sessionToken && (sessionToken.startsWith('nviel_sess.') || sessionToken.startsWith('nviel_sess_'))) {
      const v = await verifySessionToken(sessionToken);
      if (v.valid && v.session) {
        targetUserId = v.session.userId;
      }
    } else if (idToken) {
      const allowedSelectRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS'];
      if (!allowedSelectRoles.includes(selectedRole)) {
        return res.status(403).json({
          success: false,
          code: 'UNAUTHORIZED_PORTAL',
          error: 'Role selection is restricted to marketplace roles. Founder and Employee accounts require direct authorized authentication.'
        });
      }
      const fbRes = await authenticateWithFirebaseIdToken({
        idToken,
        targetRole: selectedRole,
        creatorType,
        ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'] || ''
      });
      if (fbRes.success && fbRes.token) {
        res.setHeader('Set-Cookie', buildSessionCookie(req, fbRes.token));
        return res.json(fbRes);
      }
    }

    if (!targetUserId) {
      return res.status(401).json({ success: false, error: 'Verified session authentication is required to assign a role.' });
    }

    const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS'];
    if (!validRoles.includes(selectedRole)) {
      return res.status(400).json({ success: false, error: 'Invalid role selected.' });
    }

    const user = await getUserById(targetUserId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    const now = new Date().toISOString();
    await updateUser(targetUserId, {
      role: selectedRole,
      creatorType: selectedRole === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
      updated_at: now
    });

    // Create role-specific profile document
    if (selectedRole === 'CUSTOMER') {
      await upsertCustomerProfile({
        id: targetUserId,
        userId: targetUserId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        created_at: now,
        updated_at: now
      });
    } else if (selectedRole === 'INDIVIDUAL_CREATOR') {
      await upsertCreatorProfile({
        id: targetUserId,
        userId: targetUserId,
        artisanName: user.name,
        city: user.city || 'Mumbai',
        created_at: now,
        updated_at: now
      });
    } else if (selectedRole === 'SMALL_BUSINESS') {
      await upsertBusinessProfile({
        id: targetUserId,
        userId: targetUserId,
        businessName: `${user.name.split(' ')[0]}'s Workshop & Studio`,
        city: user.city || 'Mumbai',
        created_at: now,
        updated_at: now
      });
    }

    // Issue updated session with new role
    const sessionRes = await createRoleSession({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      targetRole: selectedRole,
      creatorType: selectedRole === 'CUSTOMER' ? undefined : creatorType,
      ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1',
      userAgent: req.headers['user-agent'] || ''
    });

    const updatedUser = await getUserById(targetUserId);

    if (sessionRes.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, sessionRes.token));
    }

    return res.json({
      success: true,
      user: updatedUser,
      token: sessionRes.token,
      firebaseCustomToken: sessionRes.firebaseCustomToken,
      session: sessionRes.session
    });
  } catch (err: any) {
    console.error('Role select error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to assign role.' });
  }
});

/**
 * 2. POST /api/auth/session/signup/email
 * Real Manual Email/Password Registration with scrypt hashing
 */
sessionRouter.post(['/signup/email', '/email/signup'], async (req: express.Request, res: express.Response) => {
  try {
    const { name, email, password, role = 'CUSTOMER', creatorType, phone } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Name, email, and password are required.'
      });
    }

    const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS'];
    const normalizedRole = validRoles.includes(role) ? role : 'CUSTOMER';

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    const result = await registerEmailUser({
      name,
      email,
      password,
      role: normalizedRole,
      creatorType: normalizedRole === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist'),
      phone,
      ipAddress,
      userAgent
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Email Signup Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to create user account.'
    });
  }
});

/**
 * 3. POST /api/auth/session/login/email
 * Real Manual Email/Password Login with scrypt hash verification
 */
sessionRouter.post(['/login/email', '/email/login'], async (req: express.Request, res: express.Response) => {
  try {
    const { email, password, targetRole } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password are required.'
      });
    }

    if (targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE') {
      return res.status(403).json({
        success: false,
        code: 'UNAUTHORIZED_PORTAL',
        error: 'Executive and staff portals require verified Founder Google OAuth or Staff Credentials.'
      });
    }

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    const result = await loginEmailUser({
      email,
      password,
      targetRole,
      ipAddress,
      userAgent
    });

    if (!result.success) {
      const status = result.code === 'UNAUTHORIZED_PORTAL' ? 403 : 401;
      return res.status(status).json(result);
    }

    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Email Login Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to authenticate user credentials.'
    });
  }
});

/**
 * 3b. POST /api/auth/session/firebase
 * Cryptographically verifies Firebase Auth ID Token and establishes server session
 */
sessionRouter.post('/firebase', async (req: express.Request, res: express.Response) => {
  try {
    const { idToken, targetRole = 'CUSTOMER', creatorType, name } = req.body || {};
    if (!idToken) {
      return res.status(400).json({ success: false, error: 'Firebase idToken is required.' });
    }

    const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'EMPLOYEE', 'FOUNDER'];
    const normalizedRole: AuthRole = validRoles.includes(targetRole) ? targetRole : 'CUSTOMER';
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    const result = await authenticateWithFirebaseIdToken({
      idToken,
      targetRole: normalizedRole,
      creatorType: normalizedRole === 'CUSTOMER' ? undefined : creatorType,
      nameOverride: name,
      ipAddress,
      userAgent
    });

    if (!result.success) {
      const status = result.code?.startsWith('UNAUTHORIZED') ? 403 : 401;
      return res.status(status).json(result);
    }

    if (result.token) {
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
    }

    return res.json(result);
  } catch (err: any) {
    console.error('Firebase Session Sync Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to verify Firebase authentication token.' });
  }
});

/**
 * 4. POST /api/auth/session/login
 * Strict credential-verified role authentication (Firebase ID Token, Password, Employee Passcode, or Admin Secret)
 */
sessionRouter.post('/login', async (req: express.Request, res: express.Response) => {
  try {
    const {
      email,
      password,
      passcode,
      name,
      phone,
      targetRole,
      creatorType,
      employeeCode,
      founderSecret,
      idToken
    } = req.body || {};

    if (!targetRole) {
      return res.status(400).json({
        success: false,
        error: 'targetRole is required (CUSTOMER, INDIVIDUAL_CREATOR, SMALL_BUSINESS, EMPLOYEE, or FOUNDER).'
      });
    }

    const validRoles: AuthRole[] = [
      'CUSTOMER',
      'INDIVIDUAL_CREATOR',
      'SMALL_BUSINESS',
      'EMPLOYEE',
      'FOUNDER'
    ];

    if (!validRoles.includes(targetRole)) {
      return res.status(400).json({
        success: false,
        error: `Invalid targetRole. Must be one of: ${validRoles.join(', ')}`
      });
    }

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    // Path A: Verified Firebase ID token supplied
    if (idToken && typeof idToken === 'string') {
      const fbResult = await authenticateWithFirebaseIdToken({
        idToken,
        targetRole,
        creatorType,
        nameOverride: name,
        ipAddress,
        userAgent
      });
      if (!fbResult.success) {
        return res.status(fbResult.code?.startsWith('UNAUTHORIZED') ? 403 : 401).json(fbResult);
      }
      if (fbResult.token) {
        res.setHeader('Set-Cookie', buildSessionCookie(req, fbResult.token));
      }
      return res.json(fbResult);
    }

    // Path B: FOUNDER requires verified guptvikash17@gmail.com (Google/Firebase) or NVIEL_ADMIN_SECRET bound strictly to guptvikash17@gmail.com
    if (targetRole === 'FOUNDER') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (cleanEmail && !isFounderEmail(cleanEmail)) {
        logAuditEvent({
          userId: 'unauthenticated',
          userEmail: cleanEmail,
          userName: name || 'Unknown',
          userRole: 'UNAUTHENTICATED',
          action: 'FOUNDER_LOGIN_BLOCKED',
          category: 'SECURITY_VIOLATION',
          endpoint: '/api/auth/session/login',
          ipAddress,
          userAgent,
          status: 'UNAUTHORIZED',
          isSecurityAlert: true,
          details: `Instantly blocked unauthorized Founder login attempt with email: ${cleanEmail}`
        });
        return res.status(403).json({
          success: false,
          code: 'UNAUTHORIZED_FOUNDER',
          error: `UNAUTHORIZED_FOUNDER_ACCESS: Account "${cleanEmail}" is blocked instantly. Founder login is strictly restricted to ${PRIMARY_FOUNDER_EMAIL} only.`
        });
      }

      const envSecret = (process.env.NVIEL_ADMIN_SECRET || '').trim();
      const provided = (founderSecret || passcode || password || '').trim();
      let validSecret = false;
      if (provided && envSecret && envSecret.length >= 32) {
        const a = Buffer.from(provided, 'utf8');
        const b = Buffer.from(envSecret, 'utf8');
        validSecret = a.length === b.length && crypto.timingSafeEqual(a, b);
      }
      if (!validSecret) {
        return res.status(401).json({
          success: false,
          code: 'UNAUTHORIZED_FOUNDER',
          error: `Founder sign-in requires verified Google authentication as ${PRIMARY_FOUNDER_EMAIL}.`
        });
      }
      const result = await createRoleSession({
        email: PRIMARY_FOUNDER_EMAIL,
        name,
        targetRole: 'FOUNDER',
        founderSecret: provided,
        ipAddress,
        userAgent
      });
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
      return res.json({ success: true, token: result.token, firebaseCustomToken: result.firebaseCustomToken, session: result.session });
    }

    // Path C: EMPLOYEE strictly requires active authorized permissions + verified staff passcode or founderSecret
    if (targetRole === 'EMPLOYEE') {
      const staffIdentifier = String(email || employeeCode || '').trim().toLowerCase();
      const staffAuth = staffIdentifier ? resolveAdminAuth(staffIdentifier) : null;

      if (
        !staffAuth ||
        !staffAuth.isAuthenticated ||
        staffAuth.role !== 'EMPLOYEE' ||
        !Array.isArray(staffAuth.permissions) ||
        staffAuth.permissions.length === 0
      ) {
        logAuditEvent({
          userId: 'unauthenticated',
          userEmail: staffIdentifier || 'unknown',
          userName: name || 'Unknown',
          userRole: 'UNAUTHENTICATED',
          action: 'EMPLOYEE_LOGIN_BLOCKED',
          category: 'SECURITY_VIOLATION',
          endpoint: '/api/auth/session/login',
          ipAddress,
          userAgent,
          status: 'UNAUTHORIZED',
          isSecurityAlert: true,
          details: `Blocked unauthorized Employee login attempt without active permission: ${staffIdentifier || 'None'}`
        });
        return res.status(403).json({
          success: false,
          code: 'UNAUTHORIZED_EMPLOYEE',
          error: 'UNAUTHORIZED_EMPLOYEE_ACCESS: Your account is not authorized or lacks active Founder-granted staff permissions.'
        });
      }

      const staffSecret = (passcode || password || '').trim();
      const hasValidStaffPass = Boolean(staffIdentifier && staffSecret && verifyEmployeePassword(staffIdentifier, staffSecret));
      const envSecret = (process.env.NVIEL_ADMIN_SECRET || '').trim();
      let validAdminSecret = false;
      if (founderSecret && envSecret && envSecret.length >= 32) {
        const a = Buffer.from(founderSecret, 'utf8');
        const b = Buffer.from(envSecret, 'utf8');
        validAdminSecret = a.length === b.length && crypto.timingSafeEqual(a, b);
      }

      if (!hasValidStaffPass && !validAdminSecret) {
        return res.status(401).json({
          success: false,
          error: 'Staff authentication failed. Use your assigned staff passcode or sign in via authorized corporate Google OAuth.'
        });
      }

      const result = await createRoleSession({
        email: staffAuth.email,
        name,
        phone,
        targetRole: 'EMPLOYEE',
        employeeCode: staffAuth.employeeId,
        ipAddress,
        userAgent
      });
      res.setHeader('Set-Cookie', buildSessionCookie(req, result.token));
      return res.json({ success: true, token: result.token, firebaseCustomToken: result.firebaseCustomToken, session: result.session });
    }

    // Path D: CUSTOMER / CREATOR / SMALL_BUSINESS without idToken requires verified email + password
    if (!email || !password) {
      return res.status(401).json({
        success: false,
        error: 'Verified Firebase ID token or valid email and password is required.'
      });
    }

    const emailLogin = await loginEmailUser({
      email,
      password,
      targetRole,
      ipAddress,
      userAgent
    });

    if (!emailLogin.success || !emailLogin.token) {
      return res.status(401).json(emailLogin);
    }

    res.setHeader('Set-Cookie', buildSessionCookie(req, emailLogin.token));
    return res.json(emailLogin);
  } catch (err: any) {
    console.error('Session Login Error:', err.message);
    const statusCode = err.message.includes('UNAUTHORIZED_FOUNDER') || err.message.includes('UNAUTHORIZED_EMPLOYEE') ? 403 : 400;
    return res.status(statusCode).json({
      success: false,
      error: err.message || 'Failed to initialize authenticated session.'
    });
  }
});

/**
 * 5. ALL /api/auth/session/verify
 * Real-time verification of session token against Firestore
 */
sessionRouter.all('/verify', async (req: express.Request, res: express.Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const tokenHeader = req.headers['x-nviel-session-token'] as string | undefined;
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const targetRole = (req.headers['x-nviel-target-role'] as AuthRole) || (req.query?.targetRole as AuthRole) || req.body?.targetRole;

    const token = tokenHeader || cookieToken || req.body?.token || (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : authHeader);

    if (!token) {
      return res.status(401).json({
        success: false,
        authenticated: false,
        error: 'No active session token provided. Please sign in to the requested portal.',
        code: 'MISSING_SESSION_TOKEN'
      });
    }

    const requiredRoles = targetRole ? [targetRole] : undefined;
    const verification = await verifySessionToken(token, requiredRoles);

    if (!verification.valid) {
      const isRoleMismatch = verification.code === 'ROLE_MISMATCH';
      return res.status(isRoleMismatch ? 403 : 401).json({
        success: false,
        authenticated: false,
        code: verification.code,
        currentRole: verification.session?.role,
        requiredRole: targetRole,
        error: verification.error
      });
    }

    const firebaseCustomToken = await mintFirebaseCustomToken(verification.session!.userId, {
      nvielRole: verification.session!.role,
      verifiedCreator:
        verification.session!.role === 'INDIVIDUAL_CREATOR' ||
        verification.session!.role === 'SMALL_BUSINESS'
    });

    return res.json({
      success: true,
      authenticated: true,
      firebaseCustomToken,
      session: {
        sessionId: verification.session!.sessionId,
        userId: verification.session!.userId,
        email: verification.session!.email,
        name: verification.session!.name,
        role: verification.session!.role,
        creatorType: verification.session!.creatorType,
        permissions: verification.session!.permissions,
        department: verification.session!.department,
        employeeId: verification.session!.employeeId,
        expiresAt: verification.session!.expiresAt
      },
      user: verification.user
    });
  } catch (err: any) {
    console.error('Session Verification Server Error:', err);
    return res.status(500).json({
      success: false,
      authenticated: false,
      error: 'Internal server error while verifying session.'
    });
  }
});

/**
 * 6. POST /api/auth/session/switch-role
 * Secure role establishment/transition across portals for authenticated user
 */
sessionRouter.post('/switch-role', async (req: express.Request, res: express.Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const token = cookieToken || (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : authHeader);

    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required to switch roles.' });
    }

    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: 'Invalid or expired session.' });
    }

    const { targetRole, creatorType } = req.body || {};
    const validRoles: AuthRole[] = ['CUSTOMER', 'INDIVIDUAL_CREATOR', 'SMALL_BUSINESS'];

    if (!validRoles.includes(targetRole)) {
      return res.status(400).json({ success: false, error: 'Invalid target role.' });
    }

    const userId = verification.session.userId;
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    // Update role on backend
    await updateUser(userId, {
      role: targetRole,
      creatorType: targetRole === 'CUSTOMER' ? undefined : (creatorType || 'individual_artist')
    });

    // Ensure corresponding role profile exists
    if (targetRole === 'CUSTOMER') {
      await upsertCustomerProfile({
        id: userId,
        userId,
        name: verification.session.name,
        email: verification.session.email,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    } else if (targetRole === 'INDIVIDUAL_CREATOR') {
      await upsertCreatorProfile({
        id: userId,
        userId,
        artisanName: verification.session.name,
        city: 'Mumbai',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    } else if (targetRole === 'SMALL_BUSINESS') {
      await upsertBusinessProfile({
        id: userId,
        userId,
        businessName: `${verification.session.name}'s Studio`,
        city: 'Mumbai',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }

    // Issue new role-scoped session
    const newSession = await createRoleSession({
      userId,
      email: verification.session.email,
      name: verification.session.name,
      targetRole,
      creatorType: targetRole === 'CUSTOMER' ? undefined : creatorType,
      ipAddress,
      userAgent
    });

    // Invalidate old session
    await revokeSession(token);

    res.setHeader('Set-Cookie', buildSessionCookie(req, newSession.token));

    return res.json({
      success: true,
      token: newSession.token,
      firebaseCustomToken: newSession.firebaseCustomToken,
      session: newSession.session
    });
  } catch (err: any) {
    console.error('Role switch error:', err);
    return res.status(500).json({ success: false, error: 'Failed to switch role.' });
  }
});

/**
 * 7. POST /api/auth/session/logout
 * Revoke session in Firestore and clear cookie
 */
sessionRouter.post('/logout', async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);

    if (token) {
      await revokeSession(token);
    }

    clearAllAuthCookies(req, res);

    return res.json({
      success: true,
      message: 'Session successfully revoked.'
    });
  } catch (err: any) {
    console.error('Session Logout Error:', err);
    clearAllAuthCookies(req, res);
    return res.status(500).json({
      success: false,
      error: 'Internal error revoking session.'
    });
  }
});

/**
 * 8. GET /api/auth/session/sessions
 * List active non-revoked sessions for the currently authenticated account
 */
sessionRouter.get('/sessions', async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: verification.error || 'Invalid or expired session.' });
    }

    const sessions = await listUserActiveSessions(verification.session.userId, verification.session.sessionId);
    return res.json({
      success: true,
      sessions
    });
  } catch (err: any) {
    console.error('List Active Sessions Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to list active sessions.' });
  }
});

/**
 * 9. POST /api/auth/session/logout-all
 * Revoke all active sessions for the current user (optionally keeping current session)
 */
sessionRouter.post('/logout-all', async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      clearAllAuthCookies(req, res);
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      clearAllAuthCookies(req, res);
      return res.status(401).json({ success: false, error: verification.error || 'Invalid or expired session.' });
    }

    const keepCurrent = Boolean(req.body?.keepCurrent);
    const revokedCount = await revokeAllUserSessions(
      verification.session.userId,
      keepCurrent ? verification.session.sessionId : undefined
    );

    if (!keepCurrent) {
      clearAllAuthCookies(req, res);
    }

    return res.json({
      success: true,
      revokedCount,
      keepCurrent,
      message: keepCurrent
        ? `Signed out of ${revokedCount} other device(s).`
        : 'Signed out of all active devices.'
    });
  } catch (err: any) {
    console.error('Logout All Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to revoke all sessions.' });
  }
});

/**
 * 10. DELETE /api/auth/session/sessions/:sessionId
 * Revoke a specific session belonging to the authenticated user
 */
sessionRouter.delete('/sessions/:sessionId', async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: verification.error || 'Invalid or expired session.' });
    }

    const targetSessionId = String(req.params.sessionId || '').trim();
    const result = await revokeSpecificUserSession(verification.session.userId, targetSessionId);
    if (!result.success) {
      const status = result.code === 'FORBIDDEN' ? 403 : result.code === 'SESSION_NOT_FOUND' ? 404 : 400;
      return res.status(status).json(result);
    }

    const isCurrent = targetSessionId === verification.session.sessionId;
    if (isCurrent) {
      clearAllAuthCookies(req, res);
    }

    return res.json({
      success: true,
      revokedCurrent: isCurrent,
      message: 'Session revoked successfully.'
    });
  } catch (err: any) {
    console.error('Revoke Specific Session Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to revoke session.' });
  }
});

/**
 * 11. POST /api/auth/session/change-password
 * Verify current password and update password hash, revoking other active sessions
 */
sessionRouter.post('/change-password', async (req: express.Request, res: express.Response) => {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const verification = await verifySessionToken(token);
    if (!verification.valid || !verification.session) {
      return res.status(401).json({ success: false, error: verification.error || 'Invalid or expired session.' });
    }

    const { currentPassword, newPassword } = req.body || {};
    const result = await changeEmailUserPassword({
      userId: verification.session.userId,
      email: verification.session.email,
      currentPassword: String(currentPassword || ''),
      newPassword: String(newPassword || ''),
      currentSessionId: verification.session.sessionId
    });

    if (!result.success) {
      const status = result.code === 'INVALID_CURRENT_PASSWORD' ? 401 : 400;
      return res.status(status).json(result);
    }

    return res.json({
      success: true,
      revokedOtherSessions: result.revokedOtherSessions || 0,
      message: 'Password updated successfully. Other active sessions were signed out for security.'
    });
  } catch (err: any) {
    console.error('Change Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update password.' });
  }
});

/**
 * 12. POST /api/auth/session/forgot-password & /reset-password
 * Honest backend password reset code delivery via configured SMTP (never leaks tokens in JSON)
 */
sessionRouter.post('/forgot-password', async (req: express.Request, res: express.Response) => {
  try {
    const { email } = req.body || {};
    const result = await requestPasswordResetCode(String(email || ''));
    if (!result.success) {
      const status = result.configured ? 400 : 503;
      return res.status(status).json(result);
    }
    return res.json(result);
  } catch (err: any) {
    console.error('Forgot Password Error:', err);
    return res.status(500).json({ success: false, configured: false, error: 'Failed to process password reset request.' });
  }
});

sessionRouter.post('/reset-password', async (req: express.Request, res: express.Response) => {
  try {
    const { email, code, newPassword } = req.body || {};
    const result = await confirmPasswordResetCode({
      email: String(email || ''),
      code: String(code || ''),
      newPassword: String(newPassword || '')
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json({
      success: true,
      message: 'Password reset successfully. Please sign in with your new password.'
    });
  } catch (err: any) {
    console.error('Reset Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset password.' });
  }
});
