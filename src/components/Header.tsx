import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  ShoppingBag,
  Wrench,
  Compass,
  BookOpen,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Building2,
  UserCheck,
  ChevronDown,
  ArrowRightLeft,
  UserPlus,
  Crown,
  KeyRound
} from 'lucide-react';
import { NvielLogo } from './NvielLogo';
import { UserRole, CreatorType, AppNotification, CustomRequest } from '../types';
import { NotificationCenter } from './NotificationCenter';
import { ThemeToggle } from './ThemeToggle';
import { useLanguage } from '../utils/LanguageContext';
import { DEFAULT_USER_AVATAR, getStoredUserAvatar } from '../utils/founderPhotoManager';
import { PWAInstallButton } from './PWAInstallButton';

export type SettingsTabKey = 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security';

interface HeaderProps {
  activeTab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin';
  setActiveTab: (tab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin') => void;
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  notifications?: AppNotification[];
  requests?: CustomRequest[];
  currentCreatorId?: string;
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  onDismissNotification?: (id: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
  onOpenUpdateModal?: () => void;
  onOpenSmsPushDrawer?: () => void;
  currentUser?: { id?: string; name: string; email: string; avatar?: string; role?: UserRole; creatorType?: CreatorType } | null;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onOpenAdminFinancials?: () => void;
  onOpenAdminPortal?: () => void;
  onOpenSwitchPortal?: () => void;
  onOpenReceivePaymentModal?: () => void;
  onOpenSettings?: (tab?: SettingsTabKey) => void;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  userRole,
  setUserRole,
  notifications = [],
  requests = [],
  currentCreatorId,
  onMarkAsRead = () => {},
  onMarkAllAsRead = () => {},
  onDismissNotification = () => {},
  onSelectNotification = () => {},
  onOpenUpdateModal,
  onOpenSmsPushDrawer,
  currentUser,
  onOpenAuthModal,
  onOpenAdminPortal = () => {},
  onOpenSwitchPortal,
  onOpenSettings,
  onLogout,
}) => {
  const { language, setLanguage } = useLanguage();
  const isHi = language === 'hi';
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAccountMenuOpen(false);
    };
    if (isAccountMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isAccountMenuOpen]);

  const isAdmin = currentUser && currentUser.role === 'admin';
  const isCustomer = currentUser && currentUser.role === 'customer';
  const isCreator = currentUser && currentUser.role === 'creator';
  const isSmallBusiness = isCreator && currentUser.creatorType === 'small_business';
  const isAuthorizedFounderEmail = Boolean(
    currentUser?.email && currentUser.email.trim().toLowerCase() === 'guptvikash17@gmail.com'
  );

  return (
    <header className="border-b border-teal-100/80 dark:border-cyan-500/20 bg-white/95 dark:bg-[#0A1227]/95 backdrop-blur-md sticky top-0 z-40 shadow-xs transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-6 h-16 sm:h-[72px]">
          {/* Logo & Brand Name */}
          <div
            className="flex items-center cursor-pointer group select-none shrink-0"
            onClick={() => {
              if (isAdmin) setActiveTab('admin');
              else if (isCreator) setActiveTab('creator');
              else setActiveTab('customer');
            }}
          >
            <NvielLogo size="sm" variant="full" />
          </div>

          {/* Desktop Navigation Links — Clean International Single-Row Editorial Nav */}
          <nav className="hidden lg:flex items-center gap-1.5 transition-colors shrink-0" aria-label="Primary Navigation">
            {/* 1. GUEST MODE (Not Logged In): Shows Public Explore & Story */}
            {!currentUser && (
              <>
                <button
                  onClick={() => setActiveTab('philosophy')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'philosophy'
                      ? 'bg-slate-100 dark:bg-slate-800/90 text-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{isHi ? 'संस्थापक कहानी' : "Founder's Story"}</span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab('customer');
                    setUserRole('customer');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'customer'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <ShoppingBag className={`w-4 h-4 shrink-0 ${activeTab === 'customer' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'मार्केटप्लेस' : 'Marketplace'}</span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab('creator');
                    setUserRole('creator');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'creator'
                      ? 'bg-amber-500 text-slate-950 shadow-xs font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Wrench className={`w-4 h-4 shrink-0 ${activeTab === 'creator' ? 'text-slate-950' : 'text-orange-600 dark:text-amber-400'}`} />
                  <span>{isHi ? 'क्रिएटर हब' : 'Creators'}</span>
                </button>

                <button
                  onClick={() => setActiveTab('gallery')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'gallery'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Compass className={`w-4 h-4 shrink-0 ${activeTab === 'gallery' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'कला दीर्घा' : 'Gallery'}</span>
                </button>
              </>
            )}

            {/* 2. CUSTOMER ACCOUNT LOGGED IN */}
            {isCustomer && (
              <>
                <button
                  onClick={() => {
                    setActiveTab('customer');
                    setUserRole('customer');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'customer'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <ShoppingBag className={`w-4 h-4 shrink-0 ${activeTab === 'customer' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'मेरा पोर्टल' : 'My Portal'}</span>
                </button>

                <button
                  onClick={() => setActiveTab('gallery')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'gallery'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Compass className={`w-4 h-4 shrink-0 ${activeTab === 'gallery' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'कला दीर्घा' : 'Gallery'}</span>
                </button>

                <button
                  onClick={() => setActiveTab('philosophy')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'philosophy'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <BookOpen className={`w-4 h-4 shrink-0 ${activeTab === 'philosophy' ? 'text-slate-950' : 'text-amber-600 dark:text-amber-400'}`} />
                  <span>{isHi ? 'संस्थापक कहानी' : "Founder's Story"}</span>
                </button>
              </>
            )}

            {/* 3. CREATOR / SMALL BUSINESS ACCOUNT LOGGED IN */}
            {isCreator && (
              <>
                <button
                  onClick={() => {
                    setActiveTab('creator');
                    setUserRole('creator');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'creator'
                      ? isSmallBusiness
                        ? 'bg-indigo-700 text-white shadow-xs'
                        : 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {isSmallBusiness ? (
                    <Building2 className={`w-4 h-4 shrink-0 ${activeTab === 'creator' ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'}`} />
                  ) : (
                    <Wrench className={`w-4 h-4 shrink-0 ${activeTab === 'creator' ? 'text-slate-950' : 'text-orange-500'}`} />
                  )}
                  <span>
                    {isSmallBusiness
                      ? isHi ? 'बिजनेस स्टूडियो' : 'Business Studio'
                      : isHi ? 'क्रिएटर स्टूडियो' : 'Creator Studio'}
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab('gallery')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'gallery'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Compass className={`w-4 h-4 shrink-0 ${activeTab === 'gallery' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'कला दीर्घा' : 'Gallery'}</span>
                </button>

                <button
                  onClick={() => setActiveTab('philosophy')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'philosophy'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <BookOpen className={`w-4 h-4 shrink-0 ${activeTab === 'philosophy' ? 'text-slate-950' : 'text-amber-600 dark:text-amber-400'}`} />
                  <span>{isHi ? 'संस्थापक कहानी' : "Founder's Story"}</span>
                </button>
              </>
            )}

            {/* 4. FOUNDER / STAFF ADMIN LOGGED IN */}
            {isAdmin && (
              <>
                <button
                  onClick={() => setActiveTab('admin')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'admin'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>{isHi ? 'एडमिन कंसोल' : 'Admin Operations'}</span>
                </button>

                <button
                  onClick={() => setActiveTab('gallery')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'gallery'
                      ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Compass className={`w-4 h-4 shrink-0 ${activeTab === 'gallery' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
                  <span>{isHi ? 'कला दीर्घा' : 'Gallery'}</span>
                </button>
              </>
            )}
          </nav>

          {/* Clean Right Actions: Notifications + Theme Switcher + Language Toggle + Auth / Account Menu */}
          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            {/* Notification Center */}
            <NotificationCenter
              notifications={notifications}
              requests={requests}
              userRole={userRole}
              currentCreatorId={currentCreatorId}
              userEmail={currentUser?.email}
              userName={currentUser?.name}
              currentUser={currentUser}
              onOpenAuthModal={onOpenAuthModal ? () => onOpenAuthModal('login') : undefined}
              onMarkAsRead={onMarkAsRead}
              onMarkAllAsRead={onMarkAllAsRead}
              onDismissNotification={onDismissNotification}
              onSelectNotification={onSelectNotification}
              onOpenUpdateModal={onOpenUpdateModal}
              onOpenSmsPushDrawer={onOpenSmsPushDrawer}
            />

            {/* Theme Switcher */}
            <ThemeToggle />

            {/* PWA Install Button */}
            <div className="hidden xl:block">
              <PWAInstallButton />
            </div>

            {/* Multilingual Switcher */}
            <div className="flex items-center bg-[#FAF8F5] dark:bg-[#0E1A38] p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-cyan-500/30 shrink-0">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center cursor-pointer whitespace-nowrap shrink-0 ${
                  language === 'en'
                    ? 'bg-teal-800 dark:bg-cyan-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
                title="Switch language to English"
              >
                <span>EN</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center cursor-pointer whitespace-nowrap shrink-0 ${
                  language === 'hi'
                    ? 'bg-teal-800 dark:bg-cyan-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
                title="भाषा हिंदी में बदलें (Switch to Hindi)"
              >
                <span>हिंदी</span>
              </button>
            </div>

            {/* Login & Sign Up Buttons when Logged Out */}
            {!currentUser && onOpenAuthModal && (
              <div className="flex items-center space-x-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('login')}
                  className="px-3 sm:px-3.5 py-1.5 sm:py-2 bg-teal-900 hover:bg-teal-800 dark:bg-teal-700 dark:hover:bg-teal-600 text-white rounded-xl font-semibold text-xs flex items-center space-x-1.5 transition-all shadow-xs cursor-pointer active:scale-95 tap-bounce whitespace-nowrap shrink-0"
                  title={isHi ? 'साइन इन करें' : 'Sign in to NVIEL'}
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{isHi ? 'लॉगिन' : 'Log In'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuthModal('signup')}
                  className="hidden sm:flex px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-bold text-xs items-center space-x-1.5 transition-all shadow-xs cursor-pointer active:scale-95 tap-bounce whitespace-nowrap shrink-0"
                  title={isHi ? 'नया खाता बनाएं' : 'Create a new NVIEL account'}
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>{isHi ? 'साइन अप' : 'Sign Up'}</span>
                </button>
              </div>
            )}

            {/* Authenticated User Account Menu Dropdown */}
            {currentUser && (
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                  aria-expanded={isAccountMenuOpen}
                  aria-haspopup="menu"
                  className={`flex items-center space-x-2 py-1 px-2 sm:px-2.5 rounded-xl border cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-800/70 active:scale-95 tap-bounce ${
                    isAdmin
                      ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-[#0E1A38] border-slate-200 dark:border-slate-700'
                  }`}
                  title={`${currentUser.name} (${isAdmin ? 'Admin / Founder' : isCustomer ? 'Customer Account' : isSmallBusiness ? 'Small Business Studio' : 'Individual Creator'})`}
                >
                  <img
                    src={currentUser.avatar || getStoredUserAvatar() || DEFAULT_USER_AVATAR}
                    alt={currentUser.name}
                    className="w-7 h-7 rounded-full object-cover border border-teal-500/60"
                  />
                  <div className="hidden md:flex flex-col text-left">
                    <span className="font-semibold text-xs text-slate-900 dark:text-white leading-tight">
                      {(currentUser.name || 'Member').split(' ')[0]}
                    </span>
                    <span className={`text-[10.5px] font-medium leading-tight ${
                      isAdmin
                        ? 'text-amber-700 dark:text-amber-400'
                        : isCustomer
                        ? 'text-teal-700 dark:text-cyan-400'
                        : isSmallBusiness
                        ? 'text-indigo-700 dark:text-indigo-400'
                        : 'text-orange-700 dark:text-orange-400'
                    }`}>
                      {isAdmin
                        ? isHi ? 'एडमिन' : 'Admin'
                        : isCustomer
                        ? isHi ? 'ग्राहक' : 'Customer'
                        : isSmallBusiness
                        ? isHi ? 'बिजनेस' : 'Business'
                        : isHi ? 'कारीगर' : 'Creator'}
                    </span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-300 transition-transform duration-150 ${isAccountMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isAccountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#0D1730] border border-slate-200 dark:border-cyan-500/30 shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150"
                  >
                    {/* User Identity Header */}
                    <div className="p-3.5 bg-slate-50 dark:bg-[#091124] border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
                      <img
                        src={currentUser.avatar || getStoredUserAvatar() || DEFAULT_USER_AVATAR}
                        alt={currentUser.name}
                        className="w-9 h-9 rounded-full object-cover border border-teal-400 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {currentUser.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {currentUser.email || 'Signed-in NVIEL Account'}
                        </p>
                      </div>
                    </div>

                    {/* Menu Actions */}
                    <div className="p-1.5 space-y-0.5 text-xs">
                      {onOpenSettings && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsAccountMenuOpen(false);
                              onOpenSettings('profile');
                            }}
                            className="w-full px-3 py-2.5 rounded-xl text-left font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <Settings className="w-4 h-4 text-teal-600 dark:text-cyan-400" />
                            <span>{isHi ? 'प्रोफाइल एवं सेटिंग्स' : 'Account & Profile Settings'}</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsAccountMenuOpen(false);
                              onOpenSettings('security');
                            }}
                            className="w-full px-3 py-2.5 rounded-xl text-left font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4 text-amber-500" />
                            <span>{isHi ? 'सुरक्षा और सक्रिय सत्र' : 'Security & Active Sessions'}</span>
                          </button>
                        </>
                      )}

                      {onOpenSwitchPortal && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenSwitchPortal();
                          }}
                          className="w-full px-3 py-2.5 rounded-xl text-left font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <ArrowRightLeft className="w-4 h-4 text-indigo-500" />
                          <span>{isHi ? 'पोर्टल / भूमिका बदलें' : 'Switch Portal / Role'}</span>
                        </button>
                      )}

                      {(isAdmin || isAuthorizedFounderEmail) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenAdminPortal();
                          }}
                          className="w-full px-3 py-2.5 rounded-xl text-left font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-amber-500" />
                          <span>{isHi ? 'एडमिन पोर्टल' : 'Admin Operations Portal'}</span>
                        </button>
                      )}
                    </div>

                    {onLogout && (
                      <div className="p-1.5 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full px-3 py-2.5 rounded-xl text-left font-black text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>{isHi ? 'साइन आउट करें' : 'Sign Out'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
