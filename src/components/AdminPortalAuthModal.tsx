import React, { useState } from 'react';
import {
  Crown,
  Briefcase,
  ShieldCheck,
  X,
  ArrowRight,
  Mail,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';
import { signInWithGoogle, getFriendlyAuthErrorMessage } from '../lib/authService';
import { loginRoleSession, launchGoogleOAuthPopup, logoutSession, PRIMARY_FOUNDER_EMAIL } from '../lib/sessionManager';
import { copyToClipboard } from '../utils/clipboard';
import firebaseConfig from '../../firebase-applet-config.json';

interface AdminPortalAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRoleLogin: (role: 'FOUNDER' | 'EMPLOYEE', email?: string) => void;
}

const AUTHORIZED_FOUNDER_EMAIL = PRIMARY_FOUNDER_EMAIL;

export const AdminPortalAuthModal: React.FC<AdminPortalAuthModalProps> = ({
  isOpen,
  onClose,
  onSelectRoleLogin
}) => {
  const [activeTab, setActiveTab] = useState<'options' | 'employee_custom'>('options');
  
  // Founder Auth State (Real-time Gmail verification, no passkeys or security keys)
  const [isVerifyingGoogle, setIsVerifyingGoogle] = useState(false);
  const [founderError, setFounderError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Employee Auth State
  const [employeeIdentifier, setEmployeeIdentifier] = useState('');
  const [employeePasscode, setEmployeePasscode] = useState('');
  const [employeeError, setEmployeeError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Real-time Gmail / Google Sign-in Verification for Founder (Strict Founder email check)
  const handleFounderGoogleSignIn = async () => {
    setFounderError(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    setIsVerifyingGoogle(true);

    try {
      const result = await launchGoogleOAuthPopup('FOUNDER');

      if (!result.success) {
        if (result.error === 'POPUP_BLOCKED' && result.authUrl) {
          window.location.href = result.authUrl;
          return;
        }
        if (result.code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setUnauthorizedDomain(host || 'this domain');
          return;
        }
        setFounderError(result.error || 'Google authentication was cancelled or could not be completed.');
        return;
      }

      const authenticatedEmail = (result.user?.email || '').trim().toLowerCase();

      if (authenticatedEmail === AUTHORIZED_FOUNDER_EMAIL && result.session?.role === 'FOUNDER') {
        onSelectRoleLogin('FOUNDER', authenticatedEmail);
        onClose();
      } else {
        await logoutSession().catch(() => {});
        setFounderError(
          `Blocked: Account "${authenticatedEmail || 'unknown'}" is not authorized. Founder login is strictly restricted to ${AUTHORIZED_FOUNDER_EMAIL} only.`
        );
      }
    } catch (err: any) {
      console.error('Founder Google Verification Error:', err);
      if (err?.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host || 'this domain');
      } else {
        const friendlyMessage = getFriendlyAuthErrorMessage(err);
        setFounderError(friendlyMessage || 'Google Verification failed. Please try again.');
      }
    } finally {
      setIsVerifyingGoogle(false);
    }
  };

  const handleEmployeeGoogleSignIn = async () => {
    setEmployeeError(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    setIsVerifyingGoogle(true);
    try {
      const result = await launchGoogleOAuthPopup('EMPLOYEE');
      if (!result.success) {
        if (result.code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setUnauthorizedDomain(host || 'this domain');
          return;
        }
        setEmployeeError(result.error || 'Authorized staff permission verification failed.');
        return;
      }
      if (
        result.session?.role === 'EMPLOYEE' &&
        Array.isArray(result.session.permissions) &&
        result.session.permissions.length > 0
      ) {
        onSelectRoleLogin('EMPLOYEE', result.user?.email || result.session.email);
        onClose();
      } else {
        await logoutSession().catch(() => {});
        setEmployeeError('Access blocked: Your account lacks active Founder-granted staff permissions.');
      }
    } catch (err: any) {
      setEmployeeError(err?.message || 'Google staff verification failed.');
    } finally {
      setIsVerifyingGoogle(false);
    }
  };

  const handleCustomEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmployeeError(null);
    const cleanIdOrEmail = employeeIdentifier.trim().toLowerCase();
    if (!cleanIdOrEmail) {
      setEmployeeError('Please enter your Employee ID (e.g. NVL-EMP-1001) or Corporate Email.');
      return;
    }
    if (!employeePasscode.trim()) {
      setEmployeeError('Please enter your assigned staff passcode.');
      return;
    }

    const sessionRes = await loginRoleSession({
      email: cleanIdOrEmail,
      employeeCode: cleanIdOrEmail,
      passcode: employeePasscode.trim(),
      targetRole: 'EMPLOYEE'
    });

    if (!sessionRes.success) {
      setEmployeeError(sessionRes.error || 'Unauthorized employee credentials or missing permissions.');
      return;
    }

    if (
      sessionRes.session?.role !== 'EMPLOYEE' ||
      !Array.isArray(sessionRes.session.permissions) ||
      sessionRes.session.permissions.length === 0
    ) {
      await logoutSession().catch(() => {});
      setEmployeeError('Access blocked: Employee account does not have active authorized permissions.');
      return;
    }

    onSelectRoleLogin('EMPLOYEE', sessionRes.session?.email || cleanIdOrEmail);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-6 border border-stone-200 dark:border-stone-800 shadow-2xl space-y-4 sm:space-y-6 relative overflow-hidden">
        
        {/* Top Accent Glow */}
        <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-stone-100 dark:border-stone-800 pb-4 relative z-10">
          <div className="space-y-0.5">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
              <h2 className="font-serif font-black text-stone-900 dark:text-stone-100 text-lg tracking-tight">
                NVIEL Administrative Portal
              </h2>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Select access level to proceed
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 p-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* FRONT OPTIONS */}
        {activeTab === 'options' && (
          <div className="space-y-3.5">
            
            {unauthorizedDomain && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/70 rounded-xl text-xs space-y-2.5">
                <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200 font-bold">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>Authorize this domain in Firebase Auth first</p>
                    <p className="text-[11px] font-medium text-amber-800/90 dark:text-amber-300/90">
                      Add this hostname to Firebase Console (<span className="font-mono font-bold">{firebaseConfig.projectId}</span>) → Authentication → Settings → Authorized domains:
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-white dark:bg-stone-950 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
                  <code className="flex-1 text-[11px] font-mono text-stone-800 dark:text-stone-100 truncate select-all">
                    {unauthorizedDomain}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(unauthorizedDomain);
                      if (ok) {
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 2000);
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-[10px] cursor-pointer"
                  >
                    {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 rounded-lg bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                >
                  <span>Open Firebase Auth Settings</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {founderError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{founderError}</span>
              </div>
            )}

            {/* OPTION 1: FOUNDER PORTAL (Direct Google Login) */}
            <button
              onClick={handleFounderGoogleSignIn}
              disabled={isVerifyingGoogle}
              className="w-full text-left group p-4.5 rounded-2xl border-2 border-amber-300 dark:border-amber-700/70 bg-gradient-to-br from-amber-50/60 via-white to-amber-100/30 dark:from-amber-950/40 dark:via-stone-900 dark:to-amber-950/20 hover:border-amber-500 dark:hover:border-amber-500 transition-all cursor-pointer shadow-xs hover:shadow-md active:scale-[0.99] disabled:opacity-50"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3.5">
                  <div className="w-11 h-11 bg-white rounded-2xl flex items-center justify-center shadow-xs border border-stone-200 dark:border-stone-700 group-hover:scale-105 transition-transform shrink-0 p-2.5">
                    {isVerifyingGoogle ? (
                      <div className="w-5 h-5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <svg viewBox="0 0 24 24" className="w-full h-full">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
                      {isVerifyingGoogle ? 'Verifying Founder...' : 'Login as Founder'}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Restricted exclusively to {AUTHORIZED_FOUNDER_EMAIL}
                    </p>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 flex items-center justify-center group-hover:translate-x-1 transition-transform shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </button>

            {/* OPTION 2: ADMIN / STAFF PORTAL */}
            <div
              onClick={() => setActiveTab('employee_custom')}
              className="group p-4.5 rounded-2xl border-2 border-stone-200 dark:border-stone-800 bg-stone-50/70 hover:bg-stone-100/80 dark:bg-stone-850/60 dark:hover:bg-stone-800 transition-all cursor-pointer shadow-xs hover:border-teal-500 active:scale-[0.99]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center font-bold shadow-xs group-hover:scale-105 transition-transform shrink-0">
                    <Briefcase className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
                      Login as Admin / Staff
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Founder-Authorized Staff Permission Required
                    </p>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-full bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center group-hover:translate-x-1 transition-transform shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </div>

          </div>
        )}

        {/* TAB: STAFF CUSTOM AUTH */}
        {activeTab === 'employee_custom' && (
          <form onSubmit={handleCustomEmployeeSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Briefcase className="w-4 h-4 text-teal-600" />
                <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100">
                  Staff Credentials
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmployeeError(null);
                  setActiveTab('options');
                }}
                className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-semibold flex items-center space-x-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>

            {employeeError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300">
                {employeeError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Staff Corporate Email or Employee ID
              </label>
              <input
                type="text"
                value={employeeIdentifier}
                onChange={e => setEmployeeIdentifier(e.target.value)}
                placeholder="NVL-EMP-1001 or name@nviel.com"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Staff Passcode
              </label>
              <input
                type="password"
                value={employeePasscode}
                onChange={e => setEmployeePasscode(e.target.value)}
                placeholder="Enter assigned staff passcode"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer"
            >
              Sign In to Operations Portal
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-stone-200 dark:border-stone-700" />
              <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-stone-400">Or Authorized Staff Google</span>
              <div className="flex-grow border-t border-stone-200 dark:border-stone-700" />
            </div>

            <button
              type="button"
              onClick={handleEmployeeGoogleSignIn}
              disabled={isVerifyingGoogle}
              className="w-full py-2.5 px-4 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-100 font-semibold text-xs flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
            >
              <Mail className="w-4 h-4 text-teal-600" />
              <span>{isVerifyingGoogle ? 'Checking Authorization...' : 'Sign In with Authorized Staff Gmail'}</span>
            </button>
          </form>
        )}

        {/* Footer */}
        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
          <div className="flex items-center space-x-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Secure Encryption Enabled</span>
          </div>
          <span className="font-mono text-[10px] bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded text-stone-600 dark:text-stone-400">
            NVIEL v2.6.0
          </span>
        </div>

      </div>
    </div>
  );
};
