import { auth, googleProvider, app } from './firebase';
import { getAuth, signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth';
import { syncUserToFirestore, syncFirebaseCustomAuth, getFriendlyAuthErrorMessage } from './authService';

export type AuthRole = 'CUSTOMER' | 'INDIVIDUAL_CREATOR' | 'SMALL_BUSINESS' | 'EMPLOYEE' | 'FOUNDER';
export const PRIMARY_FOUNDER_EMAIL = 'guptvikash17@gmail.com';

export interface ClientUserSession {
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
  expiresAt: string;
}

const STORAGE_KEY_ACTIVE_TOKEN = 'nviel_session_token';
const STORAGE_KEY_ACTIVE_SESSION = 'nviel_active_session';
const AUTH_BROADCAST_CHANNEL = 'nviel_auth_channel';

export interface ActiveSessionDevice {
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

export type CrossTabAuthEvent =
  | { type: 'LOGIN'; session: ClientUserSession }
  | { type: 'LOGOUT' };

function postCrossTabAuthEvent(payload: CrossTabAuthEvent): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {}
}

export function subscribeToCrossTabAuth(
  callback: (event: CrossTabAuthEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      channel.onmessage = (ev: MessageEvent<CrossTabAuthEvent>) => {
        if (ev?.data?.type === 'LOGIN' || ev?.data?.type === 'LOGOUT') {
          callback(ev.data);
        }
      };
    }
  } catch {}

  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY_ACTIVE_TOKEN) {
      if (!e.newValue) {
        callback({ type: 'LOGOUT' });
      } else {
        const sess = getActiveSession();
        if (sess) callback({ type: 'LOGIN', session: sess });
      }
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    try {
      channel?.close();
    } catch {}
    window.removeEventListener('storage', handleStorage);
  };
}

/**
 * Get the currently active session token
 */
export function getActiveSessionToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY_ACTIVE_TOKEN);
  } catch {
    return null;
  }
}

/**
 * Get the currently active session object
 */
export function getActiveSession(): ClientUserSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_SESSION);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Get the currently active session role
 */
export function getActiveSessionRole(): AuthRole | null {
  const session = getActiveSession();
  return session ? session.role : null;
}

/**
 * Save active session strictly for the authenticated role.
 * Purges conflicting role data to ensure absolute session isolation.
 */
export function saveActiveSession(
  token: string,
  session: ClientUserSession,
  options?: { broadcast?: boolean }
): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_TOKEN, token);
    localStorage.setItem(STORAGE_KEY_ACTIVE_SESSION, JSON.stringify(session));

    // Clear legacy multi-session map to prevent unverified role switching
    localStorage.removeItem('nviel_portal_sessions_map');

    const uiRole =
      session.role === 'FOUNDER' || session.role === 'EMPLOYEE'
        ? 'admin'
        : session.role === 'CUSTOMER'
        ? 'customer'
        : 'creator';

    // Sync role state
    localStorage.setItem('nviel_user_role', uiRole === 'admin' ? 'customer' : uiRole);
    if (session.creatorType) {
      localStorage.setItem('nviel_creator_type', session.creatorType);
    } else {
      localStorage.removeItem('nviel_creator_type');
    }

    localStorage.setItem(
      'nviel_current_user',
      JSON.stringify({
        id: session.userId,
        name: session.name,
        email: session.email,
        phone: session.phone,
        role: uiRole,
        creatorType: session.creatorType,
        permissions: session.permissions
      })
    );

    window.dispatchEvent(new CustomEvent('nviel_session_changed', { detail: session }));
    if (options?.broadcast !== false) {
      postCrossTabAuthEvent({ type: 'LOGIN', session });
    }
  } catch (err) {
    console.error('Error saving session:', err);
  }
}

/**
 * Clear local session caches
 */
export function clearLocalSession(options?: { broadcast?: boolean }): void {
  try {
    localStorage.removeItem(STORAGE_KEY_ACTIVE_TOKEN);
    localStorage.removeItem(STORAGE_KEY_ACTIVE_SESSION);
    localStorage.removeItem('nviel_current_user');
    localStorage.removeItem('nviel_user_role');
    localStorage.removeItem('nviel_creator_type');
    localStorage.removeItem('nviel_current_creator');
    localStorage.removeItem('nviel_notifications');
    localStorage.removeItem('nviel_portal_sessions_map');
    sessionStorage.removeItem('nviel_founder_auth');
    sessionStorage.clear();
    window.dispatchEvent(new CustomEvent('nviel_session_changed', { detail: null }));
    if (options?.broadcast !== false) {
      postCrossTabAuthEvent({ type: 'LOGOUT' });
    }
  } catch (err) {
    console.error('Error clearing local session:', err);
  }
}

/**
 * Call server to create an isolated role session
 */
export async function loginRoleSession(params: {
  email?: string;
  name?: string;
  phone?: string;
  userId?: string;
  targetRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  employeeCode?: string;
  founderSecret?: string;
  passcode?: string;
  password?: string;
  idToken?: string;
}): Promise<{ success: boolean; session?: ClientUserSession; error?: string }> {
  try {
    const response = await fetch('/api/auth/session/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        error: data.error || `Failed to authenticate into ${params.targetRole} role.`
      };
    }

    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };

    saveActiveSession(data.token, clientSession);
    if (data.firebaseCustomToken) {
      await syncFirebaseCustomAuth(data.firebaseCustomToken);
    }

    return {
      success: true,
      session: clientSession
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error connecting to NVIEL authentication server.'
    };
  }
}

export async function loginWithFirebaseIdToken(params: {
  idToken: string;
  targetRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  name?: string;
}): Promise<{ success: boolean; session?: ClientUserSession; user?: any; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/session/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Firebase authentication failed.'
      };
    }

    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };

    saveActiveSession(data.token, clientSession);
    return {
      success: true,
      session: clientSession,
      user: data.user,
      token: data.token
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error verifying Firebase ID token.'
    };
  }
}

/**
 * Real Google OAuth authentication with backend verification and Firestore session
 */
export async function authenticateWithGoogleBackend(params: {
  idToken: string;
  selectedRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  }): Promise<{ success: boolean; session?: ClientUserSession; user?: any; token?: string; isNewUser?: boolean; error?: string; code?: string }> {
  try {
    const res = await fetch('/api/auth/session/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Google authentication failed.',
        code: data.code
      };
    }

    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };

    saveActiveSession(data.token, clientSession);
    if (data.firebaseCustomToken) {
      await syncFirebaseCustomAuth(data.firebaseCustomToken);
    }

    return {
      success: true,
      session: clientSession,
      user: data.user,
      token: data.token,
      isNewUser: data.isNewUser
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error communicating with NVIEL authentication service.'
    };
  }
}

/**
 * Authoritative role assignment for new Google users
 */
export async function selectUserRoleBackend(params: {
  userId: string;
  selectedRole: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  token?: string;
}): Promise<{ success: boolean; user?: any; session?: ClientUserSession; token?: string; error?: string }> {
  try {
    const activeToken = params.token || getActiveSessionToken();
    const res = await fetch('/api/auth/session/role/select', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(activeToken ? { 'x-nviel-session-token': activeToken, 'Authorization': `Bearer ${activeToken}` } : {})
      },
      credentials: 'include',
      body: JSON.stringify({
        ...params,
        token: activeToken
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Failed to assign role.' };
    }
    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };
    saveActiveSession(data.token, clientSession);
    if (data.firebaseCustomToken) {
      await syncFirebaseCustomAuth(data.firebaseCustomToken);
    }
    return {
      success: true,
      user: data.user,
      session: clientSession,
      token: data.token
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Error communicating with role service.' };
  }
}

/**
 * Retrieve authentic Google OAuth authorization URL from backend
 */
export async function fetchGoogleAuthUrl(): Promise<{ success: boolean; url?: string; clientId?: string; redirectUri?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/session/google/url');
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch Google OAuth URL' };
  }
}

/**
 * Real email/password registration with server-side scrypt hashing & Firestore storage
 */
export async function registerEmailBackend(params: {
  name: string;
  email: string;
  password: string;
  role: AuthRole;
  creatorType?: 'individual_artist' | 'small_business';
  phone?: string;
}): Promise<{ success: boolean; session?: ClientUserSession; user?: any; error?: string }> {
  try {
    const res = await fetch('/api/auth/session/signup/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Failed to create user account.'
      };
    }

    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };

    saveActiveSession(data.token, clientSession);
    if (data.firebaseCustomToken) {
      await syncFirebaseCustomAuth(data.firebaseCustomToken);
    }

    return {
      success: true,
      session: clientSession,
      user: data.user
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error connecting to authentication service.'
    };
  }
}

/**
 * Real email/password login with server-side verification
 */
export async function loginEmailBackend(params: {
  email: string;
  password: string;
  targetRole?: AuthRole;
}): Promise<{ success: boolean; session?: ClientUserSession; user?: any; error?: string }> {
  try {
    const res = await fetch('/api/auth/session/login/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || 'Incorrect email or password.'
      };
    }

    const clientSession: ClientUserSession = {
      ...data.session,
      token: data.token
    };

    saveActiveSession(data.token, clientSession);
    if (data.firebaseCustomToken) {
      await syncFirebaseCustomAuth(data.firebaseCustomToken);
    }

    return {
      success: true,
      session: clientSession,
      user: data.user
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Error connecting to authentication service.'
    };
  }
}

/**
 * Real Google OAuth Flow - 100% functional via authorized Firebase Google Auth
 * Securely launches the Google Account dialog, acquires verified ID token,
 * and creates persistent server and client session in Firestore.
 */
export async function launchGoogleOAuthPopup(
  targetRole: AuthRole = 'CUSTOMER',
  creatorType?: 'individual_artist' | 'small_business'
): Promise<{
  success: boolean;
  user?: any;
  session?: ClientUserSession;
  token?: string;
  role?: AuthRole;
  isNewUser?: boolean;
  error?: string;
  code?: string;
  authUrl?: string;
}> {
  try {
    // 1. Authenticate with official Google Provider via Firebase Auth popup
    const authClient = auth || getAuth(app);
    const provider = googleProvider || new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const credential = await signInWithPopup(authClient, provider);
    const firebaseUser = credential.user;

    if (!firebaseUser) {
      return {
        success: false,
        error: 'Google authentication was cancelled or returned no profile.'
      };
    }

    // 2. Fetch fresh verified Firebase ID token
    const idToken = await firebaseUser.getIdToken(true);

    // 3. Authenticate with NVIEL Backend to establish secure session & permissions
    const authRes = await authenticateWithGoogleBackend({
      idToken,
      selectedRole: targetRole,
      creatorType
    });

    if (!authRes.success || !authRes.session || !authRes.token) {
      try {
        await signOut(authClient);
      } catch {}
      clearLocalSession();
      return {
        success: false,
        error: authRes.error || 'Failed to initialize session on NVIEL server.',
        code: authRes.code
      };
    }

    // Double-enforce single Founder Gmail on client
    const verifiedEmail = (authRes.user?.email || firebaseUser.email || '').trim().toLowerCase();
    if (targetRole === 'FOUNDER' && verifiedEmail !== PRIMARY_FOUNDER_EMAIL) {
      try {
        await signOut(authClient);
      } catch {}
      clearLocalSession();
      return {
        success: false,
        error: `Account "${verifiedEmail || 'unknown'}" is blocked instantly. Founder login is strictly restricted to ${PRIMARY_FOUNDER_EMAIL} only.`,
        code: 'UNAUTHORIZED_FOUNDER'
      };
    }

    // 4. Sync profile with Firestore database for realtime data access
    try {
      const activeFirebaseUser = authClient.currentUser || firebaseUser;
      const mappedRole =
        targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE'
          ? 'admin'
          : targetRole === 'CUSTOMER'
            ? 'customer'
            : 'creator';
      await syncUserToFirestore(activeFirebaseUser, {
        name: firebaseUser.displayName || undefined,
        role: mappedRole,
        creatorType: mappedRole === 'creator' ? creatorType : undefined,
        authProvider: 'google.com'
      });
    } catch (syncErr) {
      console.warn('Firestore profile sync note:', syncErr);
    }

    return {
      success: true,
      user: authRes.user || {
        id: firebaseUser.uid,
        name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Nviel Member',
        email: firebaseUser.email || '',
        avatar: firebaseUser.photoURL || '',
        role: targetRole
      },
      session: authRes.session,
      token: authRes.token,
      role: targetRole,
      isNewUser: authRes.isNewUser
    };
  } catch (err: any) {
    const code = err?.code || '';
    const isExpectedAuthNotice =
      code === 'auth/unauthorized-domain' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/popup-blocked';
    if (isExpectedAuthNotice) {
      console.warn('Google OAuth Authentication Notice:', code, err?.message);
    } else {
      console.error('Google OAuth Authentication Error:', err);
    }
    const friendlyError = getFriendlyAuthErrorMessage(err);
    return {
      success: false,
      error: friendlyError,
      code: code || 'GOOGLE_AUTH_FAILED'
    };
  }
}

/**
 * Real Google OAuth full-page redirect flow initiation (for direct top-level navigation)
 */
export async function initiateGoogleRedirectAuth(
  targetRole: AuthRole = 'CUSTOMER',
  creatorType?: 'individual_artist' | 'small_business'
): Promise<void> {
  await launchGoogleOAuthPopup(targetRole, creatorType);
}

/**
 * Fetch and restore active authenticated session from server (via HttpOnly cookie or bearer token)
 */
export async function fetchCurrentServerSession(): Promise<{
  authenticated: boolean;
  user?: any;
  session?: ClientUserSession;
  token?: string;
  error?: string;
}> {
  try {
    const token = getActiveSessionToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }

    const res = await fetch('/api/auth/session/me', {
      headers,
      credentials: 'include'
    });

    const data = await res.json();
    if (res.ok && data.authenticated && data.session) {
      const clientSession: ClientUserSession = {
        ...data.session,
        token: data.token || token || ''
      };
      saveActiveSession(clientSession.token, clientSession);
      if (data.firebaseCustomToken) {
        await syncFirebaseCustomAuth(data.firebaseCustomToken);
      }
      return {
        authenticated: true,
        user: data.user,
        session: clientSession,
        token: clientSession.token
      };
    }
    return {
      authenticated: false,
      error: data.error || 'No active server session.'
    };
  } catch (err: any) {
    return {
      authenticated: false,
      error: err.message || 'Error fetching server session.'
    };
  }
}

/**
 * Check Google OAuth configuration status on server
 */
export async function fetchGoogleOAuthConfig(): Promise<{
  configured: boolean;
  clientId: string | null;
  origin: string;
  authorizedOrigins: string[];
  authorizedRedirectUris: string[];
  notice: string;
}> {
  try {
    const res = await fetch('/api/auth/session/google/config');
    return await res.json();
  } catch (err) {
    return {
      configured: false,
      clientId: null,
      origin: window.location.origin,
      authorizedOrigins: [window.location.origin],
      authorizedRedirectUris: [`${window.location.origin}/auth/callback`],
      notice: 'Unable to check Google OAuth configuration status.'
    };
  }
}

/**
 * Verify active session against server backend
 */
export async function verifyActiveSession(targetRole?: AuthRole): Promise<{
  authenticated: boolean;
  session?: ClientUserSession;
  error?: string;
  code?: string;
  currentRole?: AuthRole;
}> {
  const token = getActiveSessionToken();
  if (!token) {
    return { authenticated: false, error: 'No active session token found.', code: 'MISSING_TOKEN' };
  }

  try {
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'x-nviel-session-token': token
    };

    if (targetRole) {
      headers['x-nviel-target-role'] = targetRole;
    }

    const res = await fetch('/api/auth/session/verify', {
      method: 'POST',
      headers,
      credentials: 'include'
    });

    const data = await res.json();

    if (!res.ok || !data.authenticated) {
      // If server rejected the session (revoked, expired, invalid), clear local cache
      if (data.code === 'REVOKED' || data.code === 'EXPIRED' || data.code === 'INVALID_TOKEN') {
        clearLocalSession();
      }
      return {
        authenticated: false,
        code: data.code || 'UNAUTHENTICATED',
        currentRole: data.currentRole,
        error: data.error || 'Session verification failed.'
      };
    }

    const verifiedSession: ClientUserSession = {
      ...data.session,
      token
    };

    return {
      authenticated: true,
      session: verifiedSession
    };
  } catch (err: any) {
    return {
      authenticated: false,
      code: 'SERVER_UNREACHABLE',
      error: err?.message || 'Could not verify session with server.'
    };
  }
}

/**
 * Fetch active sessions for the currently authenticated user
 */
export async function fetchUserSessions(): Promise<{
  success: boolean;
  sessions: ActiveSessionDevice[];
  error?: string;
}> {
  try {
    const token = getActiveSessionToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }

    const res = await fetch('/api/auth/session/sessions', {
      headers,
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, sessions: [], error: data.error || 'Failed to load sessions.' };
    }
    return { success: true, sessions: Array.isArray(data.sessions) ? data.sessions : [] };
  } catch (err: any) {
    return { success: false, sessions: [], error: err?.message || 'Network error fetching sessions.' };
  }
}

/**
 * Revoke a specific session ID (current or remote device)
 */
export async function revokeSessionById(sessionId: string): Promise<{
  success: boolean;
  revokedCurrent?: boolean;
  error?: string;
}> {
  try {
    const token = getActiveSessionToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }
    const res = await fetch(`/api/auth/session/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers,
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Could not revoke session.' };
    }
    if (data.revokedCurrent) {
      try {
        if (auth) await signOut(auth);
      } catch {}
      clearLocalSession({ broadcast: true });
    }
    return { success: true, revokedCurrent: Boolean(data.revokedCurrent) };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error revoking session.' };
  }
}

/**
 * Change password for authenticated email/password user
 */
export async function changePasswordBackend(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string; message?: string; revokedOtherSessions?: number }> {
  try {
    const token = getActiveSessionToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }
    const res = await fetch('/api/auth/session/change-password', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Could not update password.' };
    }
    return {
      success: true,
      message: data.message,
      revokedOtherSessions: data.revokedOtherSessions
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating password.' };
  }
}

export async function requestPasswordResetBackend(email: string): Promise<{
  success: boolean;
  configured: boolean;
  providerHint?: 'google' | 'firebase' | 'password' | 'unknown';
  error?: string;
  message?: string;
}> {
  try {
    const res = await fetch('/api/auth/session/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    return {
      success: Boolean(res.ok && data.success),
      configured: Boolean(data.configured),
      providerHint: data.providerHint,
      error: data.error,
      message: data.message
    };
  } catch (err: any) {
    return { success: false, configured: false, error: err?.message || 'Network error.' };
  }
}

export async function confirmPasswordResetBackend(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const res = await fetch('/api/auth/session/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Failed to reset password.' };
    }
    return { success: true, message: data.message };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error.' };
  }
}

/**
 * Log out from current session (or all active devices) and purge all tokens & HttpOnly cookies
 * Always revokes on server BEFORE clearing local tokens so cookies and bearer tokens are invalidated cleanly.
 */
export async function logoutSession(options?: {
  allDevices?: boolean;
  keepCurrent?: boolean;
  broadcast?: boolean;
}): Promise<void> {
  const token = getActiveSessionToken();
  const endpoint = options?.allDevices ? '/api/auth/session/logout-all' : '/api/auth/session/logout';

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-nviel-session-token'] = token;
    }

    await fetch(endpoint, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        ...(token ? { token } : {}),
        ...(options?.allDevices ? { keepCurrent: Boolean(options?.keepCurrent) } : {})
      })
    });
  } catch {
    // Ignore network errors on logout so client still signs out cleanly
  }

  if (options?.allDevices && options?.keepCurrent) {
    return;
  }

  try {
    if (auth) await signOut(auth);
  } catch {
    // Ignore Firebase signOut errors on logout
  }

  clearLocalSession({ broadcast: options?.broadcast });
}
