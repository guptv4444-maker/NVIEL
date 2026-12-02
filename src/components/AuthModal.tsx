import React, { useState, useEffect, useRef } from 'react';
import { UserRole, CreatorType } from '../types';
import { NvielLogo } from './NvielLogo';
import { useBackButton } from '../utils/useBackButton';
import { useLanguage } from '../utils/LanguageContext';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { copyToClipboard } from '../utils/clipboard';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  signInWithGoogle,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  sendPasswordReset,
  getFriendlyAuthErrorMessage
} from '../lib/authService';
import { auth } from '../lib/firebase';
import {
  loginRoleSession,
  authenticateWithGoogleBackend,
  selectUserRoleBackend,
  registerEmailBackend,
  loginEmailBackend,
  fetchGoogleOAuthConfig,
  launchGoogleOAuthPopup,
  initiateGoogleRedirectAuth,
  requestPasswordResetBackend,
  confirmPasswordResetBackend,
  AuthRole
} from '../lib/sessionManager';
import { requestPhoneOtpServer, verifyPhoneOtpServer } from '../utils/smsGateway';
import {
  Mail,
  Lock,
  Phone,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  X,
  User,
  Building2,
  ShoppingBag,
  Smartphone,
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  KeyRound,
  RotateCcw,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: {
    id?: string;
    name: string;
    email: string;
    phone?: string;
    role: UserRole;
    creatorType?: 'individual_artist' | 'small_business';
    avatar?: string;
    city?: string;
    businessName?: string;
    welcomeShown?: boolean;
    isNewUser?: boolean;
    authProvider?: string;
  }) => void;
  initialRole?: UserRole;
  initialCreatorType?: 'individual_artist' | 'small_business';
  initialMode?: 'login' | 'signup';
}

const COUNTRY_CODES = [
  { code: '+91', country: 'IN', flag: '🇮🇳', label: 'India (+91)' },
  { code: '+1', country: 'US', flag: '🇺🇸', label: 'USA / Canada (+1)' },
  { code: '+44', country: 'GB', flag: '🇬🇧', label: 'UK (+44)' },
  { code: '+971', country: 'AE', flag: '🇦🇪', label: 'UAE (+971)' },
  { code: '+65', country: 'SG', flag: '🇸🇬', label: 'Singapore (+65)' },
  { code: '+61', country: 'AU', flag: '🇦🇺', label: 'Australia (+61)' },
  { code: '+49', country: 'DE', flag: '🇩🇪', label: 'Germany (+49)' }
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  initialRole,
  initialCreatorType,
  initialMode
}) => {
  const { language } = useLanguage();
  useBackButton(isOpen, onClose, 'authModal');

  // Auth Modes & Tabs
  const [authMethod, setAuthMethod] = useState<'phone' | 'email' | 'social'>('email');
  const [emailMode, setEmailMode] = useState<'login' | 'signup' | 'forgot'>(initialMode || 'signup');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole || 'customer');
  const [selectedCreatorType, setSelectedCreatorType] = useState<CreatorType>(
    initialCreatorType || 'individual_artist'
  );

  // States
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccessNotice, setAuthSuccessNotice] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Phone Auth Fields
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [otpRequestId, setOtpRequestId] = useState<string | null>(null);
  const [firebaseConfirmationResult, setFirebaseConfirmationResult] = useState<any>(null);
  const [backendConfigNotice, setBackendConfigNotice] = useState<{ message: string; missingEnvVars?: string[] } | null>(null);

  // New Google User Onboarding Role Selection state
  const [newGoogleUserPending, setNewGoogleUserPending] = useState<{
    user: any;
    token: string;
    session: any;
  } | null>(null);
  const [selectedOnboardingRole, setSelectedOnboardingRole] = useState<AuthRole>('CUSTOMER');
  const [isAssigningRole, setIsAssigningRole] = useState(false);

  // Reset states when opening/closing or when role changes
  useEffect(() => {
    if (isOpen) {
      setAuthError(null);
      setAuthSuccessNotice(null);
      setUnauthorizedDomain(null);
      setCopiedDomain(false);
      setBackendConfigNotice(null);
      setNewGoogleUserPending(null);
      setIsAuthenticating(false);
      setResetStep('request');
      setResetCode('');
      setResetNewPassword('');
      if (initialMode) {
        setAuthMethod('email');
        setEmailMode(initialMode);
      }
      if (initialRole) setSelectedRole(initialRole);
      if (initialCreatorType) setSelectedCreatorType(initialCreatorType);
    }
  }, [isOpen, initialRole, initialCreatorType, initialMode]);

  // Clear errors when active role, creator type, auth method, or email mode changes
  useEffect(() => {
    setAuthError(null);
    setAuthSuccessNotice(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    setBackendConfigNotice(null);
    if (emailMode !== 'forgot') {
      setResetStep('request');
      setResetCode('');
      setResetNewPassword('');
    }
  }, [selectedRole, selectedCreatorType, authMethod, emailMode]);

  // Resend Timer Countdown
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [resendTimer]);

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  if (!isOpen) return null;

  const resolveTargetAuthRole = (): AuthRole => {
    if (selectedRole === 'creator') {
      return selectedCreatorType === 'small_business' ? 'SMALL_BUSINESS' : 'INDIVIDUAL_CREATOR';
    }
    return 'CUSTOMER';
  };

  // 1. Google Authentication - Multi-platform Popup Flow with cross-origin iframe resilience
  const handleGoogleAuth = async () => {
    setAuthError(null);
    setAuthSuccessNotice(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    setBackendConfigNotice(null);
    setIsAuthenticating(true);
    triggerHaptic('medium');

    const targetRole = resolveTargetAuthRole();
    const targetCreatorType = selectedRole === 'creator' ? selectedCreatorType : undefined;

    try {
      const result = await launchGoogleOAuthPopup(targetRole, targetCreatorType);

      if (!result.success) {
        if (result.error === 'POPUP_BLOCKED' && result.authUrl) {
          // If popup is blocked by browser on mobile, use window.location.href or direct navigation
          window.location.href = result.authUrl;
          return;
        }
        if (result.code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setUnauthorizedDomain(host || 'this domain');
          setAuthError(null);
        } else {
          setAuthError(result.error || 'Google authentication was cancelled or could not be completed.');
        }
        triggerHaptic('warning');
        setIsAuthenticating(false);
        return;
      }

      // If new Google user: prompt with role selection
      if (result.isNewUser && result.user) {
        setNewGoogleUserPending({
          user: result.user,
          token: result.token || '',
          session: result.session
        });
        setSelectedOnboardingRole(targetRole);
        setIsAuthenticating(false);
        return;
      }

      // Finalize login using the verified session established by launchGoogleOAuthPopup
      if (result.user) {
        const portalCreatorType = selectedRole === 'creator' ? selectedCreatorType : undefined;

        triggerHaptic('success');
        onLoginSuccess({
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          phone: result.user.phone,
          role: selectedRole,
          creatorType: portalCreatorType,
          authProvider: 'google.com'
        });
        onClose();
      }
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      if (err?.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host || 'this domain');
        setAuthError(null);
      } else {
        setAuthError(getFriendlyAuthErrorMessage(err));
      }
      triggerHaptic('warning');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleConfirmNewUserRole = async () => {
    if (!newGoogleUserPending) return;
    setIsAssigningRole(true);
    triggerHaptic('medium');
    try {
      const creatorType = selectedOnboardingRole === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist';
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken(true).catch(() => undefined) : undefined;
      const res = await selectUserRoleBackend({
        userId: newGoogleUserPending.user.id,
        selectedRole: selectedOnboardingRole,
        creatorType: selectedOnboardingRole === 'CUSTOMER' ? undefined : creatorType,
        token: newGoogleUserPending.token,
        ...(idToken ? { idToken } : {})
      } as any);

      if (!res.success || !res.user) {
        throw new Error(res.error || 'Failed to assign role.');
      }

      triggerHaptic('success');
      onLoginSuccess({
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        phone: res.user.phone,
        role: selectedOnboardingRole === 'CUSTOMER' ? 'customer' : 'creator',
        creatorType: selectedOnboardingRole === 'CUSTOMER' ? undefined : creatorType,
        authProvider: 'google.com',
        isNewUser: true
      });
      setNewGoogleUserPending(null);
      onClose();
    } catch (err: any) {
      setAuthError(err.message || 'Failed to set up role portal.');
      triggerHaptic('warning');
    } finally {
      setIsAssigningRole(false);
    }
  };

  // 2. Send Phone SMS OTP (Real SMS Gateway to SIM)
  const handleSendPhoneOtp = async () => {
    setAuthError(null);
    setAuthSuccessNotice(null);
    setBackendConfigNotice(null);
    const cleanDigits = phone.replace(/\D/g, '');

    if (cleanDigits.length !== 10) {
      setAuthError('Please enter a valid 10-digit Indian mobile phone number.');
      triggerHaptic('warning');
      return;
    }

    const fullPhoneNumber = `${countryCode}${cleanDigits}`;
    setIsAuthenticating(true);
    triggerHaptic('medium');

    try {
      const { requestPhoneOtpServer } = await import('../utils/smsGateway');
      const res = await requestPhoneOtpServer({
        phoneNumber: fullPhoneNumber,
        name: name.trim() || undefined,
        role: selectedRole === 'creator' ? 'creator' : 'customer',
        creatorType: selectedCreatorType
      });

      if (res.success) {
        setFirebaseConfirmationResult(null);
        setOtpRequestId(null);
        setOtpSent(true);
        setOtpCode('');
        setResendTimer(60);
        setAuthSuccessNotice(
          res.message || `Real SMS verification code dispatched to ${res.maskedPhone || fullPhoneNumber}. Valid for 5 minutes.`
        );
        triggerHaptic('success');
      } else {
        setAuthError(res.message || 'SMS service is temporarily unavailable. Please try again or use Google / Email sign-in.');
        triggerHaptic('warning');
      }
    } catch (err: any) {
      console.error('Send Phone OTP Error:', err);
      const friendly = getFriendlyAuthErrorMessage(err);
      setAuthError(friendly || 'Failed to dispatch SMS to phone number. Please check the number and retry.');
      triggerHaptic('warning');
    } finally {
      setIsAuthenticating(false);
    }
  };

  // 4. Verify Phone SMS OTP (Real Verification Flow)
  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBackendConfigNotice(null);

    const cleanOtp = otpCode.trim();
    if (cleanOtp.length !== 6 || !/^\d{6}$/.test(cleanOtp)) {
      setAuthError('Please enter the complete 6-digit verification code sent to your SIM.');
      triggerHaptic('warning');
      return;
    }

    const cleanDigits = phone.replace(/\D/g, '');
    const fullPhoneNumber = `${countryCode}${cleanDigits}`;

    setIsAuthenticating(true);
    triggerHaptic('medium');

    try {
      const { verifyPhoneOtpServer } = await import('../utils/smsGateway');
      const res = await verifyPhoneOtpServer({
        phoneNumber: fullPhoneNumber,
        otp: cleanOtp,
        name: name.trim() || undefined,
        role: selectedRole === 'creator' ? 'creator' : 'customer',
        creatorType: selectedCreatorType
      });

      if (!res.success) {
        setAuthError(res.message);
        triggerHaptic('warning');
        return;
      }

      const verifiedUser = res.user;
      if (res.token && res.session) {
        const { saveActiveSession } = await import('../lib/sessionManager');
        saveActiveSession(res.token, { ...res.session, token: res.token });
      }

      triggerHaptic('success');
      onLoginSuccess(verifiedUser);
      onClose();
    } catch (err: any) {
      console.error('Verify OTP Error:', err);
      const friendly = getFriendlyAuthErrorMessage(err);
      setAuthError(friendly || 'Failed to verify OTP code. Please check the code received on your SIM and try again.');
      triggerHaptic('warning');
    } finally {
      setIsAuthenticating(false);
    }
  };

  // 5. Email & Password Login / Signup
  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccessNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      triggerHaptic('warning');
      return;
    }

    if (emailMode === 'forgot') {
      setIsAuthenticating(true);
      try {
        if (resetStep === 'verify') {
          const cleanCode = resetCode.trim();
          if (!/^\d{6}$/.test(cleanCode)) {
            setAuthError('Please enter the 6-digit verification code sent to your email.');
            triggerHaptic('warning');
            return;
          }
          if (!resetNewPassword || resetNewPassword.length < 8) {
            setAuthError('New password must be at least 8 characters long.');
            triggerHaptic('warning');
            return;
          }
          const confirmRes = await confirmPasswordResetBackend({
            email: cleanEmail,
            code: cleanCode,
            newPassword: resetNewPassword
          });
          if (!confirmRes.success) {
            setAuthError(confirmRes.error || 'Could not reset password. Please check the code and retry.');
            triggerHaptic('warning');
            return;
          }
          setEmailMode('login');
          setPassword('');
          setResetStep('request');
          setResetCode('');
          setResetNewPassword('');
          setAuthSuccessNotice(confirmRes.message || 'Password updated! Please sign in with your new password.');
          triggerHaptic('success');
          return;
        }

        const backendForgot = await requestPasswordResetBackend(cleanEmail);
        if (backendForgot.providerHint === 'google') {
          setAuthError('This email is registered with Google Sign-In. Please click "Continue with Google" above.');
          triggerHaptic('warning');
          return;
        }
        if (backendForgot.success && backendForgot.configured) {
          setResetStep('verify');
          setAuthSuccessNotice(
            backendForgot.message || `A 6-digit password reset code has been sent to ${cleanEmail}.`
          );
          triggerHaptic('success');
          return;
        }
        if (backendForgot.providerHint === 'password' && !backendForgot.configured && backendForgot.error) {
          setAuthError(backendForgot.error);
          triggerHaptic('warning');
          return;
        }

        await sendPasswordReset(cleanEmail);
        setAuthSuccessNotice(`Password reset instructions have been sent to ${cleanEmail}. Check your inbox or spam.`);
        triggerHaptic('success');
      } catch (err: any) {
        setAuthError(getFriendlyAuthErrorMessage(err));
        triggerHaptic('warning');
      } finally {
        setIsAuthenticating(false);
      }
      return;
    }

    if (emailMode === 'signup') {
      if (!name.trim()) {
        setAuthError('Please enter your full name.');
        triggerHaptic('warning');
        return;
      }
      if (!password || password.length < 8) {
        setAuthError('Password must be at least 8 characters long.');
        triggerHaptic('warning');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match. Please re-enter.');
        triggerHaptic('warning');
        return;
      }
    } else if (!password || password.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      triggerHaptic('warning');
      return;
    }

    setIsAuthenticating(true);
    triggerHaptic('medium');

    try {
      let userAccount: any;
      let firebaseAuthErr: any = null;
      const targetRole = resolveTargetAuthRole();

      if (emailMode === 'signup') {
        try {
          userAccount = await signUpWithEmailPassword(
            name.trim(),
            cleanEmail,
            password,
            selectedRole,
            selectedCreatorType
          );
        } catch (fbErr: any) {
          firebaseAuthErr = fbErr;
        }

        if (!userAccount) {
          const code = firebaseAuthErr?.code || '';
          if (
            code === 'auth/email-already-in-use' ||
            code === 'auth/weak-password' ||
            code === 'auth/invalid-email'
          ) {
            throw firebaseAuthErr;
          }

          const backendRes = await registerEmailBackend({
            name: name.trim(),
            email: cleanEmail,
            password,
            role: targetRole,
            creatorType: selectedCreatorType
          });

          if (!backendRes.success || !backendRes.user) {
            throw new Error(backendRes.error || getFriendlyAuthErrorMessage(firebaseAuthErr) || 'Failed to create user account.');
          }

          userAccount = {
            id: backendRes.user.id,
            name: backendRes.user.name,
            email: backendRes.user.email,
            role: selectedRole,
            creatorType: selectedCreatorType,
            avatar: backendRes.user.avatar,
            city: backendRes.user.city,
            businessName: backendRes.user.businessName,
            welcomeShown: false,
            isNewUser: true
          };
        }
      } else {
        try {
          userAccount = await signInWithEmailPassword(cleanEmail, password, selectedRole, selectedCreatorType);
        } catch (fbErr: any) {
          firebaseAuthErr = fbErr;
        }

        if (!userAccount) {
          const backendRes = await loginEmailBackend({
            email: cleanEmail,
            password,
            targetRole
          });

          if (!backendRes.success || !backendRes.user) {
            throw new Error(backendRes.error || getFriendlyAuthErrorMessage(firebaseAuthErr) || 'Incorrect email or password.');
          }

          userAccount = {
            id: backendRes.user.id,
            name: backendRes.user.name,
            email: backendRes.user.email,
            phone: backendRes.user.phone,
            role: selectedRole,
            creatorType: selectedCreatorType,
            avatar: backendRes.user.avatar,
            city: backendRes.user.city,
            businessName: backendRes.user.businessName,
            welcomeShown: backendRes.user.welcomeShown
          };
        }
      }

      triggerHaptic('success');
      onLoginSuccess(userAccount);
      onClose();
    } catch (err: any) {
      console.error('Email Auth Error:', err);
      setAuthError(getFriendlyAuthErrorMessage(err));
      triggerHaptic('warning');
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-teal-950/80 dark:bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto smooth-scroll">
      {/* Invisible container for Firebase Phone Auth Recaptcha */}
      <div id="recaptcha-verifier-container" className="hidden" />

      <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-cyan-500/30 overflow-hidden max-h-[94dvh] sm:max-h-[90dvh] h-[94dvh] sm:h-auto flex flex-col my-0 sm:my-6 animate-in slide-in-from-bottom-4 duration-300">
        
        {/* Mobile Pull Handle with Swipe-Down Gesture */}
        <div
          {...swipeHandlers}
          className="sm:hidden bg-teal-900 dark:bg-[#091224] pt-3 pb-2 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-teal-800/40 dark:border-slate-800"
        >
          <div className="w-10 h-1 bg-amber-400/80 rounded-full" />
        </div>

        {/* Modal Header */}
        <div
          {...swipeHandlers}
          className="bg-teal-900 dark:bg-[#091224] text-white p-4 sm:p-5 relative shrink-0 border-b border-teal-800/60 dark:border-slate-800"
        >
          <button
            onClick={onClose}
            className="absolute top-3.5 sm:top-4 right-3.5 sm:right-4 text-slate-400 hover:text-white p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="flex flex-col items-center text-center space-y-2 py-1">
            <NvielLogo size="lg" variant="full" />
            <p className="text-xs text-amber-300 font-medium pt-0.5">
              {emailMode === 'signup'
                ? language === 'hi'
                  ? 'अपना न्वील खाता बनाएं (सुरक्षित प्रमाणन)'
                  : 'Create Your NVIEL Account'
                : language === 'hi'
                ? 'न्वील में पुनः स्वागत है'
                : 'Welcome Back · Secure Sign-In'}
            </p>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="overflow-y-auto overscroll-contain flex-1 p-4 sm:p-5 space-y-4">
          
          {/* New Google User Onboarding: Role Selection Screen */}
          {newGoogleUserPending ? (
            <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="text-center space-y-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-amber-500/10 dark:bg-amber-400/15 text-amber-500 mb-1">
                  <CheckCircle2 className="w-6 h-6 text-amber-500 dark:text-amber-400" />
                </div>
                <h3 className="text-xl font-serif font-bold text-slate-900 dark:text-white">
                  Welcome to NVIEL
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Google account authenticated:{' '}
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {newGoogleUserPending.user.email}
                  </span>
                </p>
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 pt-1">
                  Please select your NVIEL account role:
                </p>
              </div>

              {/* 3 Dedicated Role Cards */}
              <div className="space-y-2.5">
                {/* 1. Customer */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOnboardingRole('CUSTOMER');
                    triggerHaptic('light');
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start space-x-3 ${
                    selectedOnboardingRole === 'CUSTOMER'
                      ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/15 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/50'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      selectedOnboardingRole === 'CUSTOMER'
                        ? 'bg-amber-500 text-teal-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-slate-900 dark:text-white">
                        Customer
                      </span>
                      {selectedOnboardingRole === 'CUSTOMER' && (
                        <span className="text-[10px] bg-amber-500 text-teal-950 px-2 py-0.5 rounded-full font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                      Commission bespoke crafts, request artisan bids, and track personalized handmade orders with 100% Escrow protection.
                    </p>
                  </div>
                </button>

                {/* 2. Individual Creator */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOnboardingRole('INDIVIDUAL_CREATOR');
                    triggerHaptic('light');
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start space-x-3 ${
                    selectedOnboardingRole === 'INDIVIDUAL_CREATOR'
                      ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/15 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/50'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      selectedOnboardingRole === 'INDIVIDUAL_CREATOR'
                        ? 'bg-amber-500 text-teal-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-slate-900 dark:text-white">
                        Individual Creator
                      </span>
                      {selectedOnboardingRole === 'INDIVIDUAL_CREATOR' && (
                        <span className="text-[10px] bg-amber-500 text-teal-950 px-2 py-0.5 rounded-full font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                      Solo artisan or master craftsman. Showcase handmade creations, submit bids on customer commissions, and receive 95% payout.
                    </p>
                  </div>
                </button>

                {/* 3. Small Business / Studio */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOnboardingRole('SMALL_BUSINESS');
                    triggerHaptic('light');
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start space-x-3 ${
                    selectedOnboardingRole === 'SMALL_BUSINESS'
                      ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/15 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/50'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      selectedOnboardingRole === 'SMALL_BUSINESS'
                        ? 'bg-amber-500 text-teal-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-slate-900 dark:text-white">
                        Small Business / Studio
                      </span>
                      {selectedOnboardingRole === 'SMALL_BUSINESS' && (
                        <span className="text-[10px] bg-amber-500 text-teal-950 px-2 py-0.5 rounded-full font-bold">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                      Workshop, studio collective, or registered craft boutique. Manage commercial orders, bulk commissions, and GST invoices.
                    </p>
                  </div>
                </button>
              </div>

              {/* Confirm & Activate Role Button */}
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  disabled={isAssigningRole}
                  onClick={handleConfirmNewUserRole}
                  className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {isAssigningRole ? (
                    <div className="flex items-center space-x-2">
                      <Loader2 className="w-4 h-4 animate-spin text-teal-950" />
                      <span>Activating your account...</span>
                    </div>
                  ) : (
                    <>
                      <span>
                        Continue to{' '}
                        {selectedOnboardingRole === 'CUSTOMER'
                          ? 'Customer Portal'
                          : selectedOnboardingRole === 'SMALL_BUSINESS'
                          ? 'Studio & Workshop Portal'
                          : 'Creator Studio'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setNewGoogleUserPending(null)}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 py-1 font-semibold cursor-pointer"
                >
                  Use a different sign-in method
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Role Toggle Selector */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 space-y-2">
                <span className="block text-center text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                  {language === 'hi' ? 'आप किस रूप में जुड़ रहे हैं?' : 'Choose your NVIEL experience:'}
                </span>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-200/80 dark:bg-slate-800/90 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('customer');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                      setBackendConfigNotice(null);
                      triggerHaptic('light');
                    }}
                    className={`py-2 px-1 rounded-lg text-[11px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      selectedRole === 'customer'
                        ? 'bg-amber-500 text-teal-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-teal-950 dark:hover:text-white'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>{language === 'hi' ? 'ग्राहक' : 'Customer'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('creator');
                      setSelectedCreatorType('individual_artist');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                      setBackendConfigNotice(null);
                      triggerHaptic('light');
                    }}
                    className={`py-2 px-1 rounded-lg text-[11px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      selectedRole === 'creator' && selectedCreatorType === 'individual_artist'
                        ? 'bg-teal-900 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-teal-950 dark:hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>{language === 'hi' ? 'कारीगर' : 'Individual'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('creator');
                      setSelectedCreatorType('small_business');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                      setBackendConfigNotice(null);
                      triggerHaptic('light');
                    }}
                    className={`py-2 px-1 rounded-lg text-[11px] font-black transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      selectedRole === 'creator' && selectedCreatorType === 'small_business'
                        ? 'bg-teal-900 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-teal-950 dark:hover:text-white'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-cyan-300" />
                    <span>{language === 'hi' ? 'व्यवसाय' : 'Studio / Biz'}</span>
                  </button>
                </div>

                {/* Creator Pioneer Slot Banner */}
                {selectedRole === 'creator' && (
                  <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 rounded-xl p-2.5 text-[11px] text-emerald-950 dark:text-emerald-300 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-400">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        {selectedCreatorType === 'small_business'
                          ? 'Small Business Studio'
                          : 'Individual Artisan Studio'}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums whitespace-nowrap">
                        Onboarding ₹{selectedCreatorType === 'small_business' ? '1,500' : '1,000'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 font-normal leading-snug">
                      Pay upfront, in installments, or deduct smoothly from your future Nviel earnings.
                    </p>
                  </div>
                )}
              </div>

              {/* 1. Continue with Google */}
              <div>
                <button
                  type="button"
                  disabled={isAuthenticating}
                  onClick={handleGoogleAuth}
                  className="w-full py-3 px-4 bg-white dark:bg-slate-900 hover:bg-amber-50/50 dark:hover:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-amber-500 rounded-xl font-bold text-slate-800 dark:text-slate-100 text-xs flex items-center justify-center gap-3 shadow-xs hover:shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
                >
                  {isAuthenticating ? (
                    <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  )}
                  <span className="font-semibold">Continue with Google</span>
                </button>
              </div>

          {/* Divider */}
          <div className="flex items-center space-x-3 my-1">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] uppercase font-semibold text-slate-400 dark:text-slate-500">
              {emailMode === 'login' ? 'or sign in with email' : 'or sign up with email'}
            </span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          {/* Method Selector Tabs: Gmail / Email vs Phone Number (Upcoming Soon) */}
          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMethod('email');
                setAuthError(null);
                triggerHaptic('light');
              }}
              className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                authMethod === 'email'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-amber-300 font-bold shadow-2xs'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{emailMode === 'login' ? 'Email Sign In' : 'Email Sign Up'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMethod('phone');
                setAuthError(null);
                triggerHaptic('light');
              }}
              className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                authMethod === 'phone'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-amber-300 font-bold shadow-2xs'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Phone · Soon</span>
            </button>
          </div>

          {/* Firebase Authorized Domain Helper Card (for auth/unauthorized-domain) */}
          {unauthorizedDomain && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 rounded-xl text-xs space-y-2.5 animate-in fade-in">
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="flex-1 space-y-1">
                  <p>Google Sign-In needs this domain authorized in Firebase</p>
                  <p className="text-[11px] font-medium text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    Add the hostname below to Firebase Console (<span className="font-mono font-bold">{firebaseConfig.projectId}</span>) under{' '}
                    <span className="font-bold">Authentication → Settings → Authorized domains</span>, or create an account with Email &amp; Password right below.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-lg px-2.5 py-2">
                <code className="flex-1 text-[11px] font-mono text-slate-800 dark:text-slate-100 truncate select-all">
                  {unauthorizedDomain}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(unauthorizedDomain);
                    if (ok) {
                      setCopiedDomain(true);
                      triggerHaptic('light');
                      setTimeout(() => setCopiedDomain(false), 2000);
                    }
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-[10px] transition cursor-pointer"
                >
                  {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                >
                  <span>Open Firebase Settings</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setUnauthorizedDomain(null);
                    setTimeout(() => {
                      (emailMode === 'signup' ? nameInputRef.current : emailInputRef.current)?.focus();
                    }, 50);
                  }}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Mail className="w-3 h-3" />
                  <span>Use Email Below</span>
                </button>
              </div>
            </div>
          )}

          {/* Real-time Error Banner */}
          {authError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-bold flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span className="flex-1">{authError}</span>
            </div>
          )}

          {/* Success Banner */}
          {authSuccessNotice && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-start gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span className="flex-1">{authSuccessNotice}</span>
            </div>
          )}

          {/* Method 1: Phone SMS OTP (Upcoming Soon Notice) */}
          {authMethod === 'phone' && (
            <div className="space-y-3.5 p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 text-center animate-in fade-in">
              <div className="w-10 h-10 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 rounded-full text-[10px] font-black uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  <span>Upcoming Feature</span>
                </div>
                <h4 className="text-xs font-black text-slate-900 dark:text-slate-100">
                  Phone SMS Verification Upcoming Soon
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                  Direct SMS OTP verification across Indian mobile networks is currently undergoing telecom regulatory setup and will be available soon.
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setEmailMode('signup');
                    setAuthError(null);
                    triggerHaptic('light');
                  }}
                  className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-[0.99]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Sign Up with Gmail Address Now</span>
                </button>
              </div>
            </div>
          )}

          {/* Method 2: Manual Sign Up / Sign In (Email & Password) */}
          {authMethod === 'email' && (
            <form onSubmit={handleEmailAuthSubmit} className="space-y-3 text-xs">
              
              {/* Toggle Sub-tabs: Create Account vs Sign In */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="flex space-x-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('signup');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                    }}
                    className={`font-black pb-1 cursor-pointer transition-all ${
                      emailMode === 'signup'
                        ? 'text-teal-950 dark:text-amber-400 border-b-2 border-amber-500'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('login');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                    }}
                    className={`font-black pb-1 cursor-pointer transition-all ${
                      emailMode === 'login'
                        ? 'text-teal-950 dark:text-amber-400 border-b-2 border-amber-500'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                </div>

                {emailMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('forgot');
                      setAuthError(null);
                      setAuthSuccessNotice(null);
                    }}
                    className="text-[11px] text-amber-600 dark:text-amber-400 font-bold hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>

              {/* Full Name for Signup */}
              {emailMode === 'signup' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Email / Gmail Field */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Gmail / Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    ref={emailInputRef}
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@gmail.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-semibold text-xs"
                  />
                </div>
              </div>

              {/* Password Field */}
              {emailMode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-slate-700 dark:text-slate-300">Password</label>
                    {emailMode === 'signup' && (
                      <span className="text-[10px] font-medium text-slate-400">Min. 8 characters</span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                      minLength={emailMode === 'signup' ? 8 : 6}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {emailMode === 'signup' && password.length > 0 && (() => {
                    const score =
                      (password.length >= 8 ? 1 : 0) +
                      (/[A-Z]/.test(password) && /[a-z]/.test(password) ? 1 : 0) +
                      (/\d/.test(password) ? 1 : 0) +
                      (/[^A-Za-z0-9]/.test(password) ? 1 : 0);
                    const labels = ['Weak', 'Fair', 'Good', 'Strong'];
                    const colors = ['bg-rose-500', 'bg-amber-500', 'bg-teal-500', 'bg-emerald-500'];
                    const idx = Math.max(0, Math.min(3, score - 1));
                    return (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 grid grid-cols-4 gap-1">
                          {[0, 1, 2, 3].map((bar) => (
                            <div
                              key={bar}
                              className={`h-1 rounded-full transition-colors ${
                                bar <= idx && score > 0 ? colors[idx] : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {score === 0 ? 'Too short' : labels[idx]}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Confirm Password for Signup */}
              {emailMode === 'signup' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Forgot Password Verification Code + New Password Step */}
              {emailMode === 'forgot' && resetStep === 'verify' && (
                <div className="space-y-3 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      6-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="Enter 6-digit code from email"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-black tracking-[0.25em] text-center outline-none focus:ring-2 focus:ring-amber-500 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      New Password (min. 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="••••••••"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 text-xs"
                    />
                  </div>
                </div>
              )}

              {emailMode === 'forgot' && (
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('request');
                      setEmailMode('login');
                    }}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 text-[11px] font-bold underline cursor-pointer"
                  >
                    ← Back to Sign In
                  </button>
                  {resetStep === 'verify' && (
                    <button
                      type="button"
                      onClick={() => {
                        setResetStep('request');
                        setAuthSuccessNotice(null);
                      }}
                      className="text-amber-600 dark:text-amber-400 text-[11px] font-bold hover:underline cursor-pointer"
                    >
                      Resend Code
                    </button>
                  )}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isAuthenticating}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-60"
              >
                {isAuthenticating ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-950" />
                ) : (
                  <span>
                    {emailMode === 'signup'
                      ? 'Create Real-Time Account'
                      : emailMode === 'forgot'
                      ? resetStep === 'verify'
                        ? 'Reset Password & Sign In'
                        : 'Send Password Reset Code / Link'
                      : 'Sign In with Email'}
                  </span>
                )}
              </button>
            </form>
          )}
          </>
          )}

        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-slate-900/80 p-3 text-[11px] text-slate-500 dark:text-slate-400 text-center font-medium border-t border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-center gap-1.5">
          <Lock className="w-3 h-3 shrink-0" />
          <span>256-Bit SSL Encrypted · Firebase Auth &amp; Nviel Escrow Protected</span>
        </div>
      </div>
    </div>
  );
};
