import React, { useState } from 'react';
import {
  Crown,
  Briefcase,
  ShieldCheck,
  X,
  Check,
  AlertCircle,
  Loader2,
  Copy,
  ExternalLink
} from 'lucide-react';
import { AdminAuthProfile } from '../../types';
import { launchGoogleOAuthPopup, loginRoleSession, logoutSession, PRIMARY_FOUNDER_EMAIL } from '../../lib/sessionManager';
import { copyToClipboard } from '../../utils/clipboard';
import firebaseConfig from '../../../firebase-applet-config.json';

interface AdminRoleSwitcherModalProps {
  currentProfile: AdminAuthProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectAccount: (email: string) => Promise<void>;
}

export const AdminRoleSwitcherModal: React.FC<AdminRoleSwitcherModalProps> = ({
  currentProfile,
  isOpen,
  onClose,
  onSelectAccount
}) => {
  const [customEmail, setCustomEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  if (!isOpen) return null;

  const handleFounderGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    try {
      const result = await launchGoogleOAuthPopup('FOUNDER');
      if (!result.success || !result.user?.email) {
        if (result.code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setUnauthorizedDomain(host || 'this domain');
          return;
        }
        throw new Error(result.error || 'Google Founder authentication failed.');
      }
      const verifiedEmail = result.user.email.trim().toLowerCase();
      if (verifiedEmail !== PRIMARY_FOUNDER_EMAIL || result.session?.role !== 'FOUNDER') {
        await logoutSession().catch(() => {});
        throw new Error(`Account "${verifiedEmail}" is blocked instantly. Founder login is restricted strictly to ${PRIMARY_FOUNDER_EMAIL}.`);
      }
      await onSelectAccount(verifiedEmail);
      onClose();
    } catch (err: any) {
      if (err?.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host || 'this domain');
      } else {
        setError(err.message || 'Failed to authenticate Founder session.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmployeeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = customEmail.trim().toLowerCase();
    if (!cleanEmail || !passcode.trim()) {
      setError('Both corporate email / employee ID and passcode are required.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await loginRoleSession({
        email: cleanEmail,
        employeeCode: cleanEmail,
        passcode: passcode.trim(),
        targetRole: 'EMPLOYEE'
      });
      if (
        !res.success ||
        !res.session?.email ||
        res.session.role !== 'EMPLOYEE' ||
        !Array.isArray(res.session.permissions) ||
        res.session.permissions.length === 0
      ) {
        throw new Error(res.error || 'Staff credential or permission verification failed.');
      }
      await onSelectAccount(res.session.email);
      setCustomEmail('');
      setPasscode('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate staff account.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmployeeGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    setUnauthorizedDomain(null);
    setCopiedDomain(false);
    try {
      const result = await launchGoogleOAuthPopup('EMPLOYEE');
      if (!result.success || !result.session?.email) {
        if (result.code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          setUnauthorizedDomain(host || 'this domain');
          return;
        }
        throw new Error(result.error || 'Authorized staff permission verification failed.');
      }
      if (
        result.session.role !== 'EMPLOYEE' ||
        !Array.isArray(result.session.permissions) ||
        result.session.permissions.length === 0
      ) {
        await logoutSession().catch(() => {});
        throw new Error('Access blocked: Your account lacks active Founder-granted staff permissions.');
      }
      await onSelectAccount(result.session.email);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to verify authorized staff Google account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-850 rounded-2xl max-w-lg w-full p-6 border border-stone-200 dark:border-stone-700 shadow-2xl space-y-5 animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-700 pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base">
                Switch Admin Clearance & Role
              </h3>
              <p className="text-xs text-stone-500">
                Authenticate with Founder Google OAuth or assigned Employee credentials
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
            <div className="flex items-center gap-2 bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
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

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 rounded-xl border border-red-200 dark:border-red-800 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {currentProfile?.isAuthenticated && (
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                {currentProfile.role === 'FOUNDER' ? <Crown className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  {currentProfile.name || currentProfile.email}
                </div>
                <div className="text-[10px] font-mono text-stone-500">
                  {currentProfile.email} • {currentProfile.role}
                </div>
              </div>
            </div>
            <div className="flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4 mr-1" />
              <span>Active</span>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Founder Access ({PRIMARY_FOUNDER_EMAIL} only)
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleFounderGoogleLogin}
            className="w-full py-2.5 px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 text-xs font-bold text-stone-900 dark:text-amber-200 flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4 text-amber-600" />}
            <span>Verify Founder via Google OAuth</span>
          </button>
        </div>

        <form onSubmit={handleEmployeeLogin} className="pt-2 border-t border-stone-100 dark:border-stone-700 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Sign In as Authorized Employee (Permission Required)
          </div>
          <input
            type="text"
            value={customEmail}
            onChange={e => setCustomEmail(e.target.value)}
            placeholder="Corporate Email or Employee ID (e.g. NVL-EMP-1001)"
            required
            className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          />
          <input
            type="password"
            value={passcode}
            onChange={e => setPasscode(e.target.value)}
            placeholder="Assigned staff passcode"
            required
            className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !customEmail.trim() || !passcode.trim()}
            className="w-full px-4 py-2 text-xs font-semibold text-white bg-stone-800 hover:bg-stone-900 dark:bg-stone-700 dark:hover:bg-stone-600 rounded-xl transition disabled:opacity-50 cursor-pointer"
          >
            Verify Employee Credentials
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleEmployeeGoogleLogin}
            className="w-full px-4 py-2 text-xs font-semibold text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 rounded-xl transition disabled:opacity-50 cursor-pointer"
          >
            Sign In with Authorized Staff Gmail
          </button>
        </form>
      </div>
    </div>
  );
};
