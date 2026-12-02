import React from 'react';
import {
  Sparkles,
  ShoppingBag,
  Wrench,
  Compass,
  PlusCircle,
  BookOpen,
  Settings,
  Building2,
  Landmark,
  Layers,
  Package,
  User,
  Briefcase,
  Tag,
  MessageSquare,
  Calendar,
  Store
} from 'lucide-react';
import { UserRole } from '../types';
import { useLanguage } from '../utils/LanguageContext';

interface MobileBottomNavProps {
  activeTab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin';
  setActiveTab: (tab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin') => void;
  customerNavTab?: 'home' | 'orders' | 'gallery' | 'create' | 'account';
  onSelectCustomerNavTab?: (tab: 'home' | 'orders' | 'gallery' | 'create' | 'account') => void;
  creatorNavTab?: 'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account';
  onSelectCreatorNavTab?: (tab: 'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account') => void;
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  onOpenPostRequestModal: () => void;
  onOpenAiAssistant: () => void;
  openRequestsCount: number;
  currentUser?: { name: string; email: string; role?: UserRole; creatorType?: string } | null;
  onOpenAuthModal?: () => void;
  onOpenSettingsModal?: (tab?: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions') => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  customerNavTab = 'home',
  onSelectCustomerNavTab,
  creatorNavTab = 'studio',
  onSelectCreatorNavTab,
  userRole,
  setUserRole,
  onOpenPostRequestModal,
  onOpenAiAssistant,
  openRequestsCount,
  currentUser,
  onOpenAuthModal,
  onOpenSettingsModal
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const triggerHaptic = () => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(8);
      }
    } catch {
      // Ignore if not supported on device
    }
  };

  const handleTabClick = (tab: 'philosophy' | 'customer' | 'creator' | 'gallery') => {
    triggerHaptic();
    setActiveTab(tab);
  };

  const isCustomer = currentUser && currentUser.role === 'customer';
  const isCreator = currentUser && currentUser.role === 'creator';
  const isSmallBusiness = isCreator && currentUser.creatorType === 'small_business';

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden pointer-events-none">
      {/* Safe Area & Blur Backdrop Container */}
      <nav 
        className="pointer-events-auto bg-white/95 dark:bg-[#0A1227]/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-cyan-500/20 px-1.5 py-1.5 pb-safe text-slate-900 dark:text-slate-100 shadow-xl transition-all"
        aria-label="Mobile Navigation"
      >
        <div className="max-w-md mx-auto flex items-center justify-around relative gap-0.5">
          
          {/* 1. GUEST MODE: Shows Founder Story, + Post, Customer Portal, Creator Hub */}
          {!currentUser && (
            <>
              {/* Founder Story */}
              <button
                onClick={() => handleTabClick('philosophy')}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  activeTab === 'philosophy'
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 font-medium'
                }`}
              >
                <BookOpen className={`w-5 h-5 ${activeTab === 'philosophy' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'कहानी' : 'Story'}
                </span>
              </button>

              {/* CENTER COMPACT POST BUTTON */}
              <div className="flex-1 min-h-[44px] flex flex-col items-center justify-center py-0.5">
                <button
                  onClick={() => {
                    triggerHaptic();
                    onOpenPostRequestModal();
                  }}
                  className="w-10 h-10 -mt-1.5 rounded-full bg-teal-900 dark:bg-teal-600 text-amber-300 dark:text-white shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  title={isHi ? 'कस्टम ऑर्डर विचार पोस्ट करें' : 'Post Custom Request'}
                >
                  <PlusCircle className="w-5 h-5 stroke-[2.25]" />
                </button>
                <span className="text-[10.5px] font-bold text-teal-900 dark:text-cyan-300 leading-none mt-0.5 whitespace-nowrap">
                  {isHi ? 'पोस्ट करें' : 'Create'}
                </span>
              </div>

              {/* Customer Demand Portal */}
              <button
                onClick={() => {
                  setUserRole('customer');
                  handleTabClick('customer');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  activeTab === 'customer'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 dark:hover:text-cyan-300 font-medium'
                }`}
              >
                <ShoppingBag className={`w-5 h-5 ${activeTab === 'customer' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'मार्केट' : 'Market'}
                </span>
              </button>

              {/* Creator & Studio Hub */}
              <button
                onClick={() => {
                  setUserRole('creator');
                  handleTabClick('creator');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  activeTab === 'creator'
                    ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-orange-700 dark:hover:text-orange-300 font-medium'
                }`}
              >
                <Wrench className={`w-5 h-5 ${activeTab === 'creator' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'कारीगर' : 'Creators'}
                </span>
              </button>
            </>
          )}

          {/* 2. CUSTOMER ACCOUNT LOGGED IN */}
          {isCustomer && (
            <>
              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('customer');
                  if (onSelectCustomerNavTab) onSelectCustomerNavTab('home');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  activeTab === 'customer' && customerNavTab === 'home'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <Layers className={`w-5 h-5 ${activeTab === 'customer' && customerNavTab === 'home' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'होम' : 'Home'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('customer');
                  if (onSelectCustomerNavTab) onSelectCustomerNavTab('orders');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors relative ${
                  activeTab === 'customer' && customerNavTab === 'orders'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <div className="relative">
                  <Package className={`w-5 h-5 ${activeTab === 'customer' && customerNavTab === 'orders' ? 'stroke-[2.25]' : ''}`} />
                  {openRequestsCount > 0 && (
                    <span className="absolute -top-1 -right-2 bg-orange-600 text-white text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border border-white dark:border-[#0A1227] tabular-nums">
                      {openRequestsCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'ऑर्डर्स' : 'Orders'}
                </span>
              </button>

              <div className="flex-1 min-h-[44px] flex flex-col items-center justify-center py-0.5">
                <button
                  onClick={() => {
                    triggerHaptic();
                    onOpenPostRequestModal();
                  }}
                  className="w-10 h-10 -mt-1.5 rounded-full bg-teal-900 dark:bg-teal-600 text-amber-300 dark:text-white shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  title={isHi ? 'कस्टम ऑर्डर विचार पोस्ट करें' : 'Post Custom Request'}
                >
                  <PlusCircle className="w-5 h-5 stroke-[2.25]" />
                </button>
                <span className="text-[10.5px] font-bold text-teal-900 dark:text-cyan-300 leading-none mt-0.5 whitespace-nowrap">
                  {isHi ? 'नया ऑर्डर' : 'Create'}
                </span>
              </div>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('customer');
                  if (onSelectCustomerNavTab) onSelectCustomerNavTab('gallery');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  (activeTab === 'customer' && customerNavTab === 'gallery') || activeTab === 'gallery'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <Compass className={`w-5 h-5 ${(activeTab === 'customer' && customerNavTab === 'gallery') || activeTab === 'gallery' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'गैलरी' : 'Gallery'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('customer');
                  if (onSelectCustomerNavTab) onSelectCustomerNavTab('account');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-colors ${
                  activeTab === 'customer' && customerNavTab === 'account'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <User className={`w-5 h-5 ${activeTab === 'customer' && customerNavTab === 'account' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[11px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'खाता' : 'Account'}
                </span>
              </button>
            </>
          )}

          {/* 3. CREATOR / SMALL BUSINESS ACCOUNT LOGGED IN */}
          {isCreator && (
            <>
              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('studio');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && (creatorNavTab === 'studio' || !creatorNavTab)
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                {isSmallBusiness ? (
                  <Building2 className={`w-5 h-5 ${activeTab === 'creator' && (creatorNavTab === 'studio' || !creatorNavTab) ? 'stroke-[2.25]' : ''}`} />
                ) : (
                  <Briefcase className={`w-5 h-5 ${activeTab === 'creator' && (creatorNavTab === 'studio' || !creatorNavTab) ? 'stroke-[2.25]' : ''}`} />
                )}
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'स्टूडियो' : 'Studio'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('gallery');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && creatorNavTab === 'gallery'
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <Store className={`w-5 h-5 ${activeTab === 'creator' && creatorNavTab === 'gallery' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'गैलरी' : 'Gallery'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('gigs');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && creatorNavTab === 'gigs'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <Tag className={`w-5 h-5 ${activeTab === 'creator' && creatorNavTab === 'gigs' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'गिग्स' : 'Leads'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('bookings');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && creatorNavTab === 'bookings'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <Wrench className={`w-5 h-5 ${activeTab === 'creator' && creatorNavTab === 'bookings' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'ऑर्डर्स' : 'Orders'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('messages');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && creatorNavTab === 'messages'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <MessageSquare className={`w-5 h-5 ${activeTab === 'creator' && creatorNavTab === 'messages' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'संदेश' : 'Chat'}
                </span>
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setActiveTab('creator');
                  if (onSelectCreatorNavTab) onSelectCreatorNavTab('account');
                }}
                className={`flex-1 min-h-[44px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  activeTab === 'creator' && creatorNavTab === 'account'
                    ? 'bg-teal-50 dark:bg-cyan-500/15 text-teal-900 dark:text-cyan-300 font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-teal-900 font-medium'
                }`}
              >
                <User className={`w-5 h-5 ${activeTab === 'creator' && creatorNavTab === 'account' ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10.5px] mt-1 leading-none whitespace-nowrap">
                  {isHi ? 'खाता' : 'Account'}
                </span>
              </button>
            </>
          )}

        </div>
      </nav>
    </div>
  );
};
