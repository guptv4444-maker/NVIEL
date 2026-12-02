import React, { useState } from 'react';
import { AuthRole, ClientUserSession, logoutSession } from '../lib/sessionManager';
import { ShieldAlert, Lock, ArrowRight, LogIn, LogOut, ArrowLeft, Eye } from 'lucide-react';

interface PortalAccessBoundaryProps {
  requiredRole: AuthRole | AuthRole[];
  portalName: string;
  currentSession: ClientUserSession | null;
  currentUser?: { name?: string; email?: string; role?: string; creatorType?: string } | null;
  onOpenLogin: (role: AuthRole) => void;
  onRedirectToAuthorizedPortal: (targetTab: 'customer' | 'creator' | 'admin') => void;
  onLogout?: () => void;
  allowGuestBrowse?: boolean;
  children: React.ReactNode;
}

export const PortalAccessBoundary: React.FC<PortalAccessBoundaryProps> = ({
  requiredRole,
  portalName,
  currentSession,
  currentUser,
  onOpenLogin,
  onRedirectToAuthorizedPortal,
  onLogout,
  allowGuestBrowse = false,
  children
}) => {
  const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
  const [guestBypass, setGuestBypass] = useState(false);

  const requiresAdminPortal = allowedRoles.includes('FOUNDER') || allowedRoles.includes('EMPLOYEE');

  // Resolve active role from session (admin portals strictly require an authenticated session with permissions)
  let effectiveRole: AuthRole | null = null;
  if (currentSession) {
    if (currentSession.role === 'FOUNDER') {
      const sessEmail = (currentSession.email || '').trim().toLowerCase();
      if (sessEmail === 'guptvikash17@gmail.com' && Array.isArray(currentSession.permissions) && currentSession.permissions.length > 0) {
        effectiveRole = 'FOUNDER';
      }
    } else if (currentSession.role === 'EMPLOYEE') {
      if (Array.isArray(currentSession.permissions) && currentSession.permissions.length > 0) {
        effectiveRole = 'EMPLOYEE';
      }
    } else {
      effectiveRole = currentSession.role;
    }
  } else if (!requiresAdminPortal && currentUser) {
    if (currentUser.role === 'customer') effectiveRole = 'CUSTOMER';
    else if (currentUser.role === 'creator') {
      effectiveRole = currentUser.creatorType === 'small_business' ? 'SMALL_BUSINESS' : 'INDIVIDUAL_CREATOR';
    }
  }

  // If role matches, render children directly
  if (effectiveRole && allowedRoles.includes(effectiveRole)) {
    return <>{children}</>;
  }

  // If guest browsing is explicitly permitted for this portal, allow viewing without login (or via guest bypass)
  if (allowGuestBrowse && (!effectiveRole || guestBypass)) {
    return <>{children}</>;
  }

  const primaryRequiredRole = allowedRoles[0];

  const getRoleLabel = (role: AuthRole | null): string => {
    switch (role) {
      case 'CUSTOMER': return 'Customer';
      case 'INDIVIDUAL_CREATOR': return 'Individual Creator (Artist / Maker)';
      case 'SMALL_BUSINESS': return 'Small Business (Studio / Workshop)';
      case 'EMPLOYEE': return 'Employee';
      case 'FOUNDER': return 'Founder';
      default: return 'User';
    }
  };

  const getAuthorizedTab = (role: AuthRole | null): 'customer' | 'creator' | 'admin' => {
    switch (role) {
      case 'CUSTOMER': return 'customer';
      case 'INDIVIDUAL_CREATOR':
      case 'SMALL_BUSINESS': return 'creator';
      case 'EMPLOYEE':
      case 'FOUNDER': return 'admin';
      default: return 'customer';
    }
  };

  const handleLogoutAndSwitch = async () => {
    if (onLogout) {
      await onLogout();
    } else {
      await logoutSession();
      onRedirectToAuthorizedPortal('customer');
    }
  };

  // Case 1: Unauthenticated Guest User accessing a protected portal
  if (!effectiveRole) {
    const isCreatorPortal = allowedRoles.includes('INDIVIDUAL_CREATOR') || allowedRoles.includes('SMALL_BUSINESS');
    return (
      <div className="min-h-[65dvh] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#0E1A38] rounded-3xl border border-teal-100 dark:border-cyan-500/30 p-6 sm:p-8 shadow-xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-teal-500/10 dark:bg-cyan-500/10 border border-teal-500/20 dark:border-cyan-500/30 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8 text-teal-600 dark:text-cyan-400" />
          </div>

          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-slate-800 border border-teal-200 dark:border-slate-700 text-xs font-bold text-teal-800 dark:text-teal-300 mb-3">
            <Lock className="w-3.5 h-3.5 text-teal-600 dark:text-cyan-400" />
            <span>Strict Privacy & Role Protection</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mb-2">
            {portalName} Sign-In Required
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
            {isCreatorPortal
              ? 'All customer requests, active proposals, negotiations, and direct chats are strictly private. Please authenticate and select your work type to access your verified studio workspace.'
              : `Please authenticate into your verified ${getRoleLabel(primaryRequiredRole)} account to access this portal.`}
          </p>

          <div className="space-y-3">
            {allowedRoles.map((role) => (
              <button
                key={role}
                onClick={() => onOpenLogin(role)}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white font-black text-sm shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Log In as {getRoleLabel(role)}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ))}

            <button
              onClick={() => onRedirectToAuthorizedPortal('customer')}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-all cursor-pointer"
            >
              Return to Marketplace Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Authenticated user attempting to access an unauthorized portal role
  const currentRoleName = getRoleLabel(effectiveRole);
  const authorizedTab = getAuthorizedTab(effectiveRole);

  // Exact standard message according to user specification
  const accessDeniedMessage = effectiveRole === 'CUSTOMER'
    ? 'This account is registered as a Customer. Please use a separate Creator or Business account to access that portal.'
    : effectiveRole === 'INDIVIDUAL_CREATOR'
    ? 'This account is registered as an Individual Creator. Please use a separate account to access that portal.'
    : effectiveRole === 'SMALL_BUSINESS'
    ? 'This account is registered as a Small Business. Please use a separate account to access that portal.'
    : `This account is registered as ${currentRoleName}. Please use an authorized account to access that portal.`;

  return (
    <div className="min-h-[65dvh] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full bg-white dark:bg-[#0E1A38] rounded-3xl border border-rose-200 dark:border-rose-500/30 p-6 sm:p-8 shadow-2xl text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400" />
        </div>

        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-600/40 text-xs font-bold text-rose-900 dark:text-rose-300 mb-3">
          <Lock className="w-3.5 h-3.5 text-rose-600" />
          <span>Access Controlled • Dedicated Account Role</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mb-2">
          Unauthorized Portal Access
        </h2>

        <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-[#151730] border border-rose-200 dark:border-rose-500/20 text-left my-5 space-y-2 text-xs">
          <p className="text-sm font-semibold text-rose-900 dark:text-rose-200 leading-relaxed">
            {accessDeniedMessage}
          </p>
          <div className="pt-2 border-t border-rose-200/60 dark:border-rose-500/20 flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span>Current Signed-In Account:</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {currentUser?.name || currentSession?.name || 'Active User'} ({currentRoleName})
            </span>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <button
            onClick={() => onRedirectToAuthorizedPortal(authorizedTab)}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white font-black text-sm shadow-md transition-all flex items-center justify-center space-x-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to My Authorized {currentRoleName} Portal</span>
          </button>

          {(allowedRoles.includes('INDIVIDUAL_CREATOR') || allowedRoles.includes('SMALL_BUSINESS')) && (
            <button
              onClick={() => onOpenLogin(allowedRoles[0])}
              className="w-full py-3 px-4 rounded-xl bg-teal-900 hover:bg-teal-800 text-amber-300 font-extrabold text-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-amber-400" />
              <span>Log In as Creator or Small Business</span>
            </button>
          )}

          {allowGuestBrowse && (
            <button
              type="button"
              onClick={() => setGuestBypass(true)}
              className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-xs"
            >
              <Eye className="w-3.5 h-3.5 text-teal-950" />
              <span>Browse Creator Studio in Guest Mode</span>
            </button>
          )}

          <button
            onClick={handleLogoutAndSwitch}
            className="w-full py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-rose-600 dark:text-rose-400 font-black text-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out & Sign In with Another Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};
