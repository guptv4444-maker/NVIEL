import {
  signInWithCredential,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  getAuth,
  signInWithCustomToken,
  User
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, googleProvider, db, app } from './firebase';
import { UserAccount, UserRole, CreatorType } from '../types';

/**
 * Exchange a server-minted Firebase custom token for a real Firebase Auth identity
 * (request.auth.uid + verified role claims). Non-fatal if custom token is null or unavailable.
 */
export async function syncFirebaseCustomAuth(customToken?: string | null): Promise<void> {
  if (!customToken || !auth) return;
  try {
    await signInWithCustomToken(auth, customToken);
  } catch (err) {
    console.warn('Firebase custom token sign-in notice:', err);
  }
}

/**
 * Maps Firebase Auth error codes to clear, professional, human-readable messages.
 */
export function getFriendlyAuthErrorMessage(error: any): string {
  if (!error) return 'An unexpected error occurred. Please try again.';
  const code = error.code || '';
  const message = error.message || '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This Nviel account has been disabled. Please contact support@nviel.com.';
    case 'auth/user-not-found':
      return 'No account found with this email address. Please sign up first.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Incorrect email or password. Please verify your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email address. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long with letters and numbers.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled. Please click again to authenticate.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups or use Phone / Email login.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with the same email under a different sign-in method. Please sign in with your original method.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid phone number including country code (e.g. +91 followed by your 10-digit number).';
    case 'auth/invalid-verification-code':
      return 'Incorrect verification code. Please check the 6-digit OTP and try again.';
    case 'auth/code-expired':
      return 'The verification code has expired. Please click Resend OTP for a fresh code.';
    case 'auth/too-many-requests':
      return 'Too many attempts. For security reasons, please wait a minute before trying again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled or SMS service is initializing. Please configure your SMS gateway keys or sign in with Google / Email.';
    case 'auth/network-request-failed':
      if (typeof window !== 'undefined' && window.self !== window.top) {
        return 'Browser security blocks authentication in this preview frame. Please open the app in a New Tab (using the top right icon) to sign in securely.';
      }
      return 'Network connection error. Please check your internet connection and try again.';
    case 'auth/requires-recent-login':
      return 'Please log in again to confirm this sensitive action.';
    case 'auth/credential-already-in-use':
      return 'This credential is already linked to another Nviel account.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Please try again.';
    case 'auth/missing-phone-number':
      return 'Please enter your mobile phone number.';
    case 'auth/argument-error':
      return 'Authentication request could not be completed. Please try again or use Email & Password.';
    case 'auth/unauthorized-domain': {
      const currentHost = typeof window !== 'undefined' && window.location?.hostname ? ` (${window.location.hostname})` : '';
      return `Google Sign-In blocked: This domain${currentHost} is not added under Firebase Console → Authentication → Settings → Authorized domains. Add it there or sign in with Email & Password below.`;
    }
    case 'auth/operation-not-supported-in-this-environment':
      return 'Google authentication requires full browser redirect. Please click Continue with Google.';
    case 'auth/internal-error':
      return 'Authentication service is temporarily busy. Please retry or use Mobile Phone OTP.';
    default:
      if (message.toLowerCase().includes('database is closing') || message.toLowerCase().includes('indexeddb') || message.toLowerCase().includes('hidden')) {
        return 'Browser database access blocked by the preview environment. Please open the app in a new tab (using the button in the top right) to sign in.';
      }
      if (message.toLowerCase().includes('argument') || code.includes('argument-error')) {
        return 'Sign-in was interrupted. Please try again or use Email sign-in.';
      }
      if (message.includes('auth/')) {
        const rawKey = message.split('auth/')[1].replace(/[-_]/g, ' ').replace(/[.)\]].*$/, '').trim();
        return `Sign-in notice: ${rawKey}. Please try Email or Phone login.`;
      }
      return message || 'Authentication failed. Please verify your details and retry.';
  }
}

/**
 * Synchronize or update the user document in Firestore `/users/{uid}`.
 * Preserves existing role, verified fields, and merges new data securely.
 */
export async function syncUserToFirestore(
  firebaseUser: User,
  fallbackData?: {
    name?: string;
    role?: UserRole;
    creatorType?: CreatorType;
    phone?: string;
    authProvider?: string;
  }
): Promise<UserAccount> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const canAccessFirestoreUser = Boolean(db && auth?.currentUser?.uid === uid);

  let existingData: any = null;
  if (canAccessFirestoreUser) {
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        existingData = snap.data();
      }
    } catch (err) {
      console.warn('Firestore user fetch notice (offline/initial):', err);
    }
  }

  // Derive initial values
  const name =
    firebaseUser.displayName ||
    existingData?.name ||
    fallbackData?.name ||
    (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Nviel Member');

  const email = firebaseUser.email || existingData?.email || '';
  const phone = firebaseUser.phoneNumber || fallbackData?.phone || existingData?.phone || '';
  
  // Explicitly respect current portal role if defined (never downgrade admin/founder sessions)
  let activeRole: UserRole = 'customer';
  try {
    const savedSessRaw = typeof window !== 'undefined' ? localStorage.getItem('nviel_active_session') : null;
    const savedSessRole = savedSessRaw ? JSON.parse(savedSessRaw)?.role : null;
    const savedActiveRole = typeof window !== 'undefined' ? (localStorage.getItem('nviel_user_role') as UserRole) : null;
    if (fallbackData?.role) {
      activeRole = fallbackData.role;
    } else if (savedSessRole === 'FOUNDER' || savedSessRole === 'EMPLOYEE') {
      activeRole = 'admin';
    } else if (savedSessRole === 'INDIVIDUAL_CREATOR' || savedSessRole === 'SMALL_BUSINESS') {
      activeRole = 'creator';
    } else if (savedActiveRole === 'creator' || savedActiveRole === 'customer' || savedActiveRole === 'admin') {
      activeRole = savedActiveRole;
    } else if (existingData?.role) {
      activeRole = existingData.role;
    }
  } catch {}
  const role: UserRole = activeRole;
  const creatorType: CreatorType | undefined =
    role === 'creator'
      ? (fallbackData?.creatorType || (typeof window !== 'undefined' && localStorage.getItem('nviel_creator_type') as CreatorType) || existingData?.creatorType || 'individual_artist')
      : undefined;

  const city = existingData?.city || '';
  const businessName =
    existingData?.businessName ||
    (role === 'creator'
      ? creatorType === 'small_business'
        ? `${name.split(' ')[0]}'s Workshop & Studio`
        : `${name.split(' ')[0]}'s Atelier`
      : undefined);

  const avatar =
    firebaseUser.photoURL ||
    existingData?.avatar ||
    (typeof window !== 'undefined' && localStorage.getItem('nviel_user_avatar')) ||
    '';

  const authProvider =
    firebaseUser.providerData?.[0]?.providerId ||
    fallbackData?.authProvider ||
    existingData?.authProvider ||
    'custom';

  let existingOnboardingFee = existingData?.onboardingFee;
  try {
    const localOnboardStr = localStorage.getItem(`nviel_onboarding_${uid}`);
    if (localOnboardStr) {
      const localOnboard = JSON.parse(localOnboardStr);
      if (!existingOnboardingFee || (localOnboard?.recoveredAmount ?? 0) >= (existingOnboardingFee?.recoveredAmount ?? 0)) {
        existingOnboardingFee = { ...existingOnboardingFee, ...localOnboard };
      }
    }
  } catch {}

  let existingBank = existingData?.bankDetails;
  if (!existingBank) {
    try {
      const localBank = localStorage.getItem('nviel_user_bank_details');
      if (localBank) {
        existingBank = JSON.parse(localBank);
      }
    } catch {}
  }

  let existingMaintenance = existingData?.monthlyMaintenance;
  if (!existingMaintenance) {
    try {
      const localMaint = localStorage.getItem(`nviel_maintenance_${uid}`);
      if (localMaint) {
        existingMaintenance = JSON.parse(localMaint);
      }
    } catch {}
  }

  const hasCompletedFirstTime = existingData?.hasCompletedFirstTimeOnboarding || 
    (typeof window !== 'undefined' && localStorage.getItem(`nviel_onboarded_${uid}`) === 'true') ||
    (typeof window !== 'undefined' && localStorage.getItem('nviel_onboarded_any') === 'true') ||
    !!(existingOnboardingFee?.hasCompletedFirstTimeOnboarding) ||
    existingOnboardingFee?.paymentPlan === 'EARN_AND_PAY' ||
    existingOnboardingFee?.status === 'PAID' ||
    existingOnboardingFee?.status === 'COMPLETED';

  const userAccount: UserAccount = {
    id: uid,
    name,
    email,
    phone,
    role,
    creatorType,
    city,
    businessName,
    avatar,
    bio: existingData?.bio || (role === 'creator' ? `Custom artisan & bespoke creator on Nviel.` : 'Nviel custom buyer'),
    aadhaarStatus: existingData?.aadhaarStatus || 'not_submitted',
    bankDetails: existingBank || undefined,
    whatsappAlerts: existingData?.whatsappAlerts ?? true,
    bidAlerts: existingData?.bidAlerts ?? true,
    onboardingFee: existingOnboardingFee || undefined,
    hasCompletedFirstTimeOnboarding: hasCompletedFirstTime,
    monthlyMaintenance: existingMaintenance || undefined
  };

  // Write/merge back to Firestore only when authenticated as the owner UID
  if (canAccessFirestoreUser) {
    try {
      const firestorePayload: any = {
        id: uid,
        name,
        email,
        phone,
        role,
        creatorType: creatorType || null,
        city,
        businessName: businessName || null,
        avatar,
        authProvider,
        hasCompletedFirstTimeOnboarding: hasCompletedFirstTime,
        updatedAt: new Date().toISOString(),
        createdAt: existingData?.createdAt || new Date().toISOString()
      };

      if (existingBank) {
        firestorePayload.bankDetails = existingBank;
      }
      if (existingOnboardingFee) {
        firestorePayload.onboardingFee = existingOnboardingFee;
      }
      if (existingMaintenance) {
        firestorePayload.monthlyMaintenance = existingMaintenance;
      }

      await setDoc(userRef, firestorePayload, { merge: true });
    } catch (err) {
      console.warn('Firestore user profile sync warning (proceeding with local state):', err);
    }
  }

  // Backup in local storage for instant offline boot
  try {
    localStorage.setItem('nviel_current_user', JSON.stringify(userAccount));
    localStorage.setItem('nviel_user_role', role);
  } catch {}

  return userAccount;
}

export async function syncFirebaseSessionWithServer(
  firebaseUser: User,
  selectedRole: UserRole = 'customer',
  creatorType?: CreatorType,
  explicitName?: string
): Promise<void> {
  const targetRole =
    selectedRole === 'creator'
      ? creatorType === 'small_business'
        ? 'SMALL_BUSINESS'
        : 'INDIVIDUAL_CREATOR'
      : 'CUSTOMER';

  try {
    const idToken = await firebaseUser.getIdToken(true);
    const res = await fetch('/api/auth/session/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        idToken,
        targetRole,
        creatorType: selectedRole === 'creator' ? creatorType : undefined,
        name: explicitName || firebaseUser.displayName || undefined
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.token && data?.session && typeof window !== 'undefined') {
        const clientSession = { ...data.session, token: data.token };
        localStorage.setItem('nviel_session_token', data.token);
        localStorage.setItem('nviel_active_session', JSON.stringify(clientSession));
        window.dispatchEvent(new CustomEvent('nviel_session_changed', { detail: clientSession }));
      }
    }
  } catch (err) {
    console.warn('Backend Firebase session sync notice:', err);
  }
}

/**
 * 1. Real Google Sign-In with popup flow
 * Directly invokes Google OAuth 2.0 Authorization screen via authorized Firebase Provider
 */
export async function signInWithGoogle(
  selectedRole: UserRole = 'customer',
  creatorType: CreatorType = 'individual_artist'
): Promise<UserAccount> {
  const targetRole = selectedRole === 'creator'
    ? (creatorType === 'small_business' ? 'SMALL_BUSINESS' : 'INDIVIDUAL_CREATOR')
    : 'CUSTOMER';

  const authClient = auth || getAuth(app);
  const provider = googleProvider || new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(authClient, provider);
  if (!credential.user) {
    throw new Error('Google authentication cancelled.');
  }

  const idToken = await credential.user.getIdToken(true);
  try {
    const res = await fetch('/api/auth/session/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        idToken,
        selectedRole: targetRole,
        creatorType: selectedRole === 'creator' ? creatorType : undefined
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.token && data?.session && typeof window !== 'undefined') {
        const clientSession = { ...data.session, token: data.token };
        localStorage.setItem('nviel_session_token', data.token);
        localStorage.setItem('nviel_active_session', JSON.stringify(clientSession));
        window.dispatchEvent(new CustomEvent('nviel_session_changed', { detail: clientSession }));
      }
    }
  } catch (e) {
    console.warn('Backend session registration warning:', e);
  }

  const userAccount = await syncUserToFirestore(credential.user, {
    name: credential.user.displayName || undefined,
    role: selectedRole,
    creatorType: selectedRole === 'creator' ? creatorType : undefined,
    authProvider: 'google.com'
  });

  return userAccount;
}

/**
 * 2. Real Email & Password Signup
 */
export async function signUpWithEmailPassword(
  name: string,
  email: string,
  pass: string,
  selectedRole: UserRole = 'customer',
  creatorType: CreatorType = 'individual_artist'
): Promise<UserAccount> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
  
  if (name.trim()) {
    try {
      await updateProfile(cred.user, { displayName: name.trim() });
    } catch {}
  }

  await syncFirebaseSessionWithServer(cred.user, selectedRole, creatorType, name.trim());

  return await syncUserToFirestore(cred.user, {
    name: name.trim(),
    role: selectedRole,
    creatorType: selectedRole === 'creator' ? creatorType : undefined,
    authProvider: 'password'
  });
}

/**
 * 4. Real Email & Password Login
 */
export async function signInWithEmailPassword(
  email: string,
  pass: string,
  selectedRole?: UserRole,
  creatorType?: CreatorType
): Promise<UserAccount> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
  const effectiveRole: UserRole = selectedRole || 'customer';
  await syncFirebaseSessionWithServer(cred.user, effectiveRole, creatorType);

  return await syncUserToFirestore(cred.user, {
    role: selectedRole,
    creatorType: selectedRole === 'creator' ? creatorType : undefined,
    authProvider: 'password'
  });
}

/**
 * 5. Real Password Reset Email
 */
export async function sendPasswordReset(email: string): Promise<void> {
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Initialize Invisible / Visible reCAPTCHA verifier for Phone Auth
 */
export function createRecaptchaVerifier(containerId: string = 'recaptcha-verifier-container'): RecaptchaVerifier {
  let container = document.getElementById(containerId);
  if (!container) {
    container = document.createElement('div');
    container.id = containerId;
    document.body.appendChild(container);
  }

  // Clear previous recaptcha verifier if attached
  if (typeof window !== 'undefined' && (window as any)._nvielRecaptchaVerifier) {
    try {
      (window as any)._nvielRecaptchaVerifier.clear();
    } catch {}
    (window as any)._nvielRecaptchaVerifier = null;
  }

  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {
      // reCAPTCHA solved
    },
    'expired-callback': () => {
      console.warn('reCAPTCHA expired, refresh required.');
    }
  });

  if (typeof window !== 'undefined') {
    (window as any)._nvielRecaptchaVerifier = verifier;
  }

  return verifier;
}

/**
 * 6. Send Real Phone SMS OTP
 */
export async function sendPhoneOtp(
  phoneNumber: string,
  recaptchaVerifier: RecaptchaVerifier
): Promise<ConfirmationResult> {
  return await signInWithPhoneNumber(auth, phoneNumber, recaptchaVerifier);
}

/**
 * 7. Verify Phone SMS OTP
 */
export async function confirmPhoneOtp(
  confirmationResult: ConfirmationResult,
  otpCode: string,
  selectedRole: UserRole = 'customer',
  creatorType: CreatorType = 'individual_artist',
  userName?: string
): Promise<UserAccount> {
  const cred = await confirmationResult.confirm(otpCode);
  await syncFirebaseSessionWithServer(cred.user, selectedRole, creatorType, userName);
  return await syncUserToFirestore(cred.user, {
    name: userName || (cred.user.phoneNumber ? `User ${cred.user.phoneNumber.slice(-4)}` : 'Nviel Member'),
    phone: cred.user.phoneNumber || undefined,
    role: selectedRole,
    creatorType: selectedRole === 'creator' ? creatorType : undefined,
    authProvider: 'phone'
  });
}

/**
 * 8. Real Logout / Sign Out
 */
export async function signOutCurrentUser(): Promise<void> {
  try {
    if (auth) await signOut(auth);
  } catch (err) {
    console.warn('Firebase signOut error:', err);
  }
  try {
    localStorage.removeItem('nviel_current_user');
    localStorage.removeItem('nviel_user_role');
    localStorage.removeItem('nviel_creator_type');
    localStorage.removeItem('nviel_current_creator');
    localStorage.removeItem('nviel_notifications');
    localStorage.removeItem('nviel_session_token');
    localStorage.removeItem('nviel_active_session');
    localStorage.removeItem('nviel_portal_sessions_map');
    sessionStorage.removeItem('nviel_founder_auth');
    window.dispatchEvent(new CustomEvent('nviel_session_changed', { detail: null }));
  } catch (err) {
    console.warn('Error clearing storage on logout:', err);
  }
}

/**
 * 9. Real-Time Auth State Listener & Session Restoration (Handles cross-platform popup/redirects)
 */
export function onAuthStateSubscription(callback: (userAccount: UserAccount | null) => void) {
  // Check redirect result for mobile browsers where popups were blocked (non-blocking)
  try {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result && result.user) {
          try {
            const userAccount = await syncUserToFirestore(result.user);
            callback(userAccount);
          } catch (e) {
            console.warn('Error syncing redirected user to Firestore:', e);
          }
        }
      })
      .catch((err) => {
        console.warn('Auth redirect notice (expected in iframes):', err?.message || err);
      });
  } catch (e) {
    console.warn('Redirect check skipped:', e);
  }

  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser) {
      try {
        const userAccount = await syncUserToFirestore(firebaseUser);
        callback(userAccount);
      } catch (e) {
        console.warn('Error reading user profile on auth change:', e);
        // Fallback to basic Firebase user state
        callback({
          id: firebaseUser.uid,
          name: firebaseUser.displayName || 'Member',
          email: firebaseUser.email || '',
          phone: firebaseUser.phoneNumber || '',
          role: 'customer',
          city: '',
          avatar: firebaseUser.photoURL || ''
        });
      }
    } else {
      callback(null);
    }
  }, (authErr) => {
    console.warn('Auth state subscription error notice:', authErr);
    callback(null);
  });
}

/**
 * 10. Update & Persist Real Bank Details to Firestore & Local Storage
 */
export async function updateUserBankDetails(
  userId: string,
  bankDetails: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
    isVerified?: boolean;
  }
): Promise<void> {
  // 1. Local Storage persistence
  try {
    localStorage.setItem('nviel_user_bank_details', JSON.stringify(bankDetails));
    const rawUser = localStorage.getItem('nviel_current_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      parsed.bankDetails = bankDetails;
      localStorage.setItem('nviel_current_user', JSON.stringify(parsed));
    }
  } catch (e) {
    console.warn('LocalStorage bank save error:', e);
  }

  // 2. Firestore persistent sync (owner only)
  try {
    if (db && userId && auth?.currentUser?.uid === userId) {
      const userRef = doc(db, 'users', userId);
      await setDoc(
        userRef,
        {
          bankDetails,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    }
  } catch (fsErr) {
    console.warn('Firestore bank details sync warning:', fsErr);
  }
}

/**
 * 11. Update User Maintenance & Onboarding Record
 */
export async function updateUserMaintenanceAndOnboarding(
  userId: string,
  data: {
    hasCompletedFirstTimeOnboarding?: boolean;
    onboardingFee?: any;
    monthlyMaintenance?: any;
  }
): Promise<void> {
  try {
    const rawUser = localStorage.getItem('nviel_current_user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (data.hasCompletedFirstTimeOnboarding !== undefined) {
        parsed.hasCompletedFirstTimeOnboarding = data.hasCompletedFirstTimeOnboarding;
      }
      if (data.onboardingFee) parsed.onboardingFee = data.onboardingFee;
      if (data.monthlyMaintenance) parsed.monthlyMaintenance = data.monthlyMaintenance;
      localStorage.setItem('nviel_current_user', JSON.stringify(parsed));
    }
  } catch {}

  try {
    if (db && userId && auth?.currentUser?.uid === userId) {
      const userRef = doc(db, 'users', userId);
      await setDoc(userRef, { ...data, updatedAt: new Date().toISOString() }, { merge: true });
    }
  } catch (fsErr) {
    console.warn('Firestore maintenance sync warning:', fsErr);
  }
}

