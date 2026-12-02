import React from 'react';
import { UserRole, CreatorType } from '../types';
import { NvielLogo } from './NvielLogo';
import { Sparkles, ArrowRight, Palette, Building2, ShoppingBag, ShieldCheck } from 'lucide-react';
import { dismissWelcomeServer } from '../utils/smsGateway';

interface WelcomeModalProps {
  isOpen: boolean;
  role: UserRole;
  creatorType?: CreatorType;
  userName?: string;
  userId?: string;
  userPhone?: string;
  onProceed: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  role,
  creatorType = 'individual_artist',
  userName,
  userId,
  userPhone,
  onProceed
}) => {
  if (!isOpen) return null;

  const isSmallBusiness = role === 'creator' && creatorType === 'small_business';
  const isIndividualCreator = role === 'creator' && !isSmallBusiness;
  const isCustomer = role === 'customer';

  const handleAction = async () => {
    const targetId = userId || userPhone || '';
    if (targetId) {
      await dismissWelcomeServer(targetId);
      try {
        localStorage.setItem(`nviel_welcome_dismissed_${targetId}`, 'true');
        const rawUser = localStorage.getItem('nviel_current_user');
        if (rawUser) {
          const parsed = JSON.parse(rawUser);
          parsed.welcomeShown = true;
          localStorage.setItem('nviel_current_user', JSON.stringify(parsed));
        }
      } catch {}
    }
    onProceed();
  };

  // Content configuration based on role
  let title = 'Welcome to NVIEL 👋';
  let tagline = 'Your custom need starts here.';
  let supportingText =
    'Tell us what you need, discover creators who can make it, and bring your custom product to life.';
  let buttonLabel = 'Explore NVIEL';
  let IconComponent = ShoppingBag;
  let accentColor = 'teal';

  if (isIndividualCreator) {
    title = 'Welcome to NVIEL, Creator 👋';
    tagline = "Your skills can become someone's custom creation.";
    supportingText =
      'Showcase what you can make, connect with customers, receive custom requests, and grow through NVIEL.';
    buttonLabel = 'Enter Creator Studio';
    IconComponent = Palette;
    accentColor = 'teal';
  } else if (isSmallBusiness) {
    title = 'Welcome to NVIEL 👋';
    tagline = 'Your business is now part of the personalization ecosystem.';
    supportingText =
      'Connect with customers looking for custom products, manage requests, and grow your business through NVIEL.';
    buttonLabel = 'Enter Business Studio';
    IconComponent = Building2;
    accentColor = 'teal';
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#0c1425] border border-teal-100 dark:border-teal-900/60 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden text-center space-y-4 sm:space-y-6">
        {/* Decorative ambient background */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-teal-500/10 dark:bg-cyan-500/10 blur-3xl pointer-events-none rounded-full" />

        {/* NVIEL Logo */}
        <div className="flex justify-center pt-2">
          <NvielLogo size="lg" variant="full" />
        </div>

        {/* Role Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800 text-teal-900 dark:text-teal-300 text-xs font-bold">
          <IconComponent className="w-3.5 h-3.5 text-teal-600 dark:text-cyan-400" />
          <span>
            {isSmallBusiness
              ? 'Small Business Account'
              : isIndividualCreator
              ? 'Individual Creator Account'
              : 'Customer Account'}
          </span>
        </div>

        {/* Welcome Typography */}
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {title}
          </h2>
          {userName && (
            <p className="text-sm font-semibold text-teal-700 dark:text-cyan-400">
              Hello, {userName}!
            </p>
          )}
          <p className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200 pt-1">
            "{tagline}"
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mx-auto pt-2">
            {supportingText}
          </p>
        </div>

        {/* Security / Quality Assurance Note */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Escrow Protected &amp; Verified Physical Personalization Ecosystem</span>
        </div>

        {/* Action Button */}
        <div className="pt-2">
          <button
            id="btn-welcome-proceed"
            onClick={handleAction}
            className="w-full py-3.5 px-6 rounded-2xl bg-teal-950 hover:bg-slate-900 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-teal-950/20 transition-all active:scale-[0.98] cursor-pointer"
          >
            <span>{buttonLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
