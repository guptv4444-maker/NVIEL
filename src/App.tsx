import React, { useState, useEffect } from 'react';
import { CustomRequest, CreatorProfile, CreatorBid, UserRole, Version1Category, CreatorType, AppNotification, UserAccount, CreatorGig } from './types';
import { syncPlatformCommissionRate } from './utils/commission';
import { sanitizeLocationPair } from './utils/geolocation';
import { generateAutomatedRoundRobinBids, dispatchNewRequestWithSmsAndPush, acceptDirectIncomingRequest, declineAndAutoForwardRequest, cancelAndAutoForwardRequest, createDirectGigBookingRequest } from './utils/dispatcher';
import { sendEmailNotification } from './utils/emailNotifier';
import { sendPhoneSystemNotification } from './utils/phoneNotifier';
import { useBackButton } from './utils/useBackButton';
import { Header } from './components/Header';
import { CustomerDashboard } from './components/CustomerDashboard';
import { CreatorHub } from './components/CreatorHub';
import { GalleryExplorer } from './components/GalleryExplorer';
import { BrandPhilosophy } from './components/BrandPhilosophy';
import { PostRequestModal, InitialDemandProductData } from './components/PostRequestModal';
import { PaymentModal } from './components/PaymentModal';
import { AuthModal } from './components/AuthModal';
import { WelcomeModal } from './components/WelcomeModal';
import { SettingsModal } from './components/SettingsModal';
import { InvoiceModal } from './components/InvoiceModal';
import { DisputeModal } from './components/DisputeModal';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { SecurityShieldModal } from './components/SecurityShieldModal';
import { ExitConfirmationModal } from './components/ExitConfirmationModal';
import { UpdateManagerModal } from './components/UpdateManagerModal';
import { SmsPushDrawer } from './components/SmsPushDrawer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DeviceCompatibilityBanner } from './components/DeviceCompatibilityBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineStatusModal } from './components/OfflineStatusModal';
import { AdminFinancialLedgerModal } from './components/AdminFinancialLedgerModal';
import { ReceivePaymentModal, ReceivingAccountData } from './components/ReceivePaymentModal';
import { InternalAdminDashboard } from './components/admin/InternalAdminDashboard';
import { AdminPortalAuthModal } from './components/AdminPortalAuthModal';
import { PortalAccessBoundary } from './components/PortalAccessBoundary';
import { LegalPoliciesView } from './components/LegalPoliciesView';
import { SwitchPortalModal } from './components/SwitchPortalModal';
import {
  getActiveSession,
  getActiveSessionRole,
  getActiveSessionToken,
  logoutSession,
  fetchCurrentServerSession,
  subscribeToCrossTabAuth,
  AuthRole
} from './lib/sessionManager';
import { checkRemoteAppVersion, CURRENT_APP_VERSION } from './utils/updateManager';
import { onAuthStateSubscription, signOutCurrentUser, updateUserBankDetails, syncFirebaseCustomAuth } from './lib/authService';
import { NvielLogo } from './components/NvielLogo';
import { useLanguage } from './utils/LanguageContext';
import { useScreenFit } from './utils/useScreenFit';
import {
  subscribeToLiveRequests,
  saveRequestToFirestore,
  subscribeToLiveNotifications,
  pushNotificationToFirestore,
  markNotificationReadSync,
  markAllNotificationsReadSync,
  dismissNotificationSync,
  subscribeToLiveCreators,
  saveCreatorToFirestore,
  submitRequestBidSync,
  patchCustomerRequestSync,
  respondToDispatchedRequestSync,
  rerouteDispatchedRequestSync
} from './lib/firestoreRequests';
import { getStageHumanLabel } from '../shared/dispatcherEngine';
import { AppDialogHost } from './components/AppDialogHost';
import { appToast } from './utils/appDialogs';
import { Sparkles, MessageCircle, ShieldCheck, Heart, X, Bell, BookOpen, ArrowRight } from 'lucide-react';

const INITIAL_NOTIFICATIONS: AppNotification[] = [];

export default function App() {
  // Check if this is a direct deep-link to the legal policies (required for Play Store)
  if (typeof window !== 'undefined' && window.location.search.includes('policy=')) {
    return <LegalPoliciesView />;
  }

  const [activeTab, setActiveTab] = useState<'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin'>(() => {
    // If user is already logged in, show their specific dashboard
    try {
      const savedUser = localStorage.getItem('nviel_current_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed.role === 'admin') return 'admin';
        if (parsed.role === 'creator') return 'creator';
        return 'customer';
      }
    } catch {
      // Fallback
    }
    // Default front page is Customer Marketplace
    return 'customer';
  });
  
  const { language } = useLanguage();
  const screenFit = useScreenFit();

  // Persistent User Role
  const [userRole, setUserRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem('nviel_user_role');
    return (saved as UserRole) || 'customer';
  });

  // Persistent Creators with strict ID deduplication
  const [creators, setCreators] = useState<CreatorProfile[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_creators');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {}
    return [];
  });

  // Persistent Requests synced with Firestore
  const [requests, setRequests] = useState<CustomRequest[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_requests');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {}
    return [];
  });

  // Persistent Logged in User with custom avatar fallback
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    try {
      const saved = localStorage.getItem('nviel_current_user');
      const savedAvatar = localStorage.getItem('nviel_user_avatar');
      const savedBank = localStorage.getItem('nviel_user_bank_details');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (savedAvatar && (!parsed.avatar || parsed.avatar.startsWith('https://images.unsplash'))) {
          parsed.avatar = savedAvatar;
        }
        if (savedBank && !parsed.bankDetails) {
          try {
            parsed.bankDetails = JSON.parse(savedBank);
          } catch {}
        }
        try {
          const savedOnboard = localStorage.getItem(`nviel_onboarding_${parsed.id || 'default'}`);
          if (savedOnboard) {
            parsed.onboardingFee = JSON.parse(savedOnboard);
          }
        } catch {}
        try {
          const savedMaint = localStorage.getItem(`nviel_maintenance_${parsed.id || 'default'}`);
          if (savedMaint) {
            parsed.monthlyMaintenance = JSON.parse(savedMaint);
          }
        } catch {}
        return parsed;
      }
    } catch (e) {
      console.error('Error loading user from storage:', e);
    }
    return null;
  });

  // Isolated Blank Creator Profile for Unauthenticated State
  const createEmptyCreatorProfile = (): CreatorProfile => ({
    id: '',
    name: '',
    email: '',
    businessName: '',
    creatorType: 'individual_artist',
    city: '',
    state: '',
    skillCategory: 'Custom Handcrafts & Fine Art',
    categories: ['Personalized Clothing', 'Wall Art', 'Handmade Crafts'],
    skills: ['Handcrafts', 'Custom Art', 'Personalized Design'],
    avatar: '',
    estMonthlyEarning: '₹0 (New Studio)',
    rating: 5.0,
    reviewsCount: 0,
    completedOrders: 0,
    badge: 'Verified Artisan',
    verified: false,
    bio: '',
    turnaroundDays: '3 - 7 Days',
    startingPrice: 499,
    shippingScope: 'Pan-India Express',
    portfolio: [],
    reviews: []
  });

  // Persistent Current Creator Profile (Strict Privacy: Only populated when an authenticated Creator is logged in)
  const [currentCreator, setCurrentCreator] = useState<CreatorProfile>(() => {
    const savedBankRaw = typeof window !== 'undefined' ? localStorage.getItem('nviel_user_bank_details') : null;
    let savedBankObj: any = null;
    if (savedBankRaw) {
      try { savedBankObj = JSON.parse(savedBankRaw); } catch {}
    }

    try {
      const savedUser = localStorage.getItem('nviel_current_user');
      const saved = localStorage.getItem('nviel_current_creator');
      const savedAvatar = localStorage.getItem('nviel_user_avatar');
      // Only restore creator profile if an authenticated user with creator role exists
      if (savedUser && saved) {
        const parsedUser = JSON.parse(savedUser);
        const parsed = JSON.parse(saved);
        if (parsedUser && parsedUser.role === 'creator' && parsed && parsed.id && parsed.id.trim() !== '') {
          if (savedAvatar && (!parsed.avatar || parsed.avatar.startsWith('https://images.unsplash'))) {
            parsed.avatar = savedAvatar;
          }
          if (savedBankObj && !parsed.bankDetails) {
            parsed.bankDetails = savedBankObj;
            parsed.bankAccount = savedBankObj;
          }
          const sanitizedLoc = sanitizeLocationPair(parsed.city, parsed.state, parsed.latitude, parsed.longitude);
          parsed.city = sanitizedLoc.city;
          parsed.state = sanitizedLoc.state;
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading current creator from storage:', e);
    }
    return createEmptyCreatorProfile();
  });

  const [authInitialCreatorType, setAuthInitialCreatorType] = useState<CreatorType>('individual_artist');
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'login' | 'signup'>('signup');

  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postModalPrefillData, setPostModalPrefillData] = useState<InitialDemandProductData | null>(null);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isSecurityShieldOpen, setIsSecurityShieldOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isSmsDrawerOpen, setIsSmsDrawerOpen] = useState(false);
  const [isAdminFinancialsOpen, setIsAdminFinancialsOpen] = useState(false);
  const [isReceivePaymentModalOpen, setIsReceivePaymentModalOpen] = useState(false);
  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState(false);
  const [welcomeModalUser, setWelcomeModalUser] = useState<UserAccount | null>(null);
  const [isSwitchPortalOpen, setIsSwitchPortalOpen] = useState(false);
  const [adminSessionEmail, setAdminSessionEmail] = useState<string>('');
  const [settingsModalTab, setSettingsModalTab] = useState<'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security'>('profile');
  const [customerSubNavTab, setCustomerSubNavTab] = useState<'home' | 'orders' | 'gallery' | 'create' | 'account'>('home');
  const [creatorSubNavTab, setCreatorSubNavTab] = useState<'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account'>('studio');

  // Application Startup & Splash Screen Logic
  const [isAppReady, setIsAppReady] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [loadingMessage] = useState('ALMOST READY...');
  const [authResolved, setAuthResolved] = useState(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);

  // Sync centrally configured NVIEL Platform Commission Rate from backend on boot
  useEffect(() => {
    syncPlatformCommissionRate();
  }, []);

  // Fast, Smooth Splash Screen Timing & Animation Sequencing
  useEffect(() => {
    const minTimer = setTimeout(() => setMinTimeElapsed(true), 350);
    
    // Fast failsafe: Guarantee app opens cleanly under any network condition
    const hardFailsafeTimer = setTimeout(() => {
      setAuthResolved(true);
      setMinTimeElapsed(true);
      setIsFadingOut(true);
      setTimeout(() => setIsAppReady(true), 300);
    }, 1100);

    return () => {
      clearTimeout(minTimer);
      clearTimeout(hardFailsafeTimer);
    };
  }, []);

  // Coordinate smooth transition to main app
  useEffect(() => {
    if (minTimeElapsed && authResolved && !isFadingOut) {
      setIsFadingOut(true);
      const timer = setTimeout(() => setIsAppReady(true), 300);
      return () => clearTimeout(timer);
    }
  }, [minTimeElapsed, authResolved, isFadingOut]);

  // Google OAuth Full-Page Redirect Handler & Server Session Synchronizer
  const [oauthNotice, setOauthNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const urlParams = new URLSearchParams(window.location.search);
    const authError = urlParams.get('authError');
    const authSuccess = urlParams.get('authSuccess');
    const portal = urlParams.get('portal');
    const token = urlParams.get('token');
    const requestedTab = urlParams.get('tab');
    const requestedAction = urlParams.get('action');

    if (requestedTab === 'philosophy' || requestedTab === 'customer' || requestedTab === 'creator' || requestedTab === 'gallery') {
      setActiveTab(requestedTab);
      if (requestedTab === 'creator') setUserRole('creator');
      if (requestedTab === 'customer') setUserRole('customer');
    }
    if (requestedAction === 'post') {
      setActiveTab('customer');
      setUserRole('customer');
      setTimeout(() => handleOpenPostModal(), 250);
    }

    if (authError) {
      const decodedErr = decodeURIComponent(authError);
      setOauthNotice({
        type: 'error',
        message: decodedErr
      });
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (authSuccess) {
      setOauthNotice({
        type: 'success',
        message: 'Signed in with Google successfully.'
      });

      if (portal === 'creator' || portal?.startsWith('creator')) {
        setActiveTab('creator');
        setUserRole('creator');
      } else if (portal === 'admin') {
        setActiveTab('admin');
      } else {
        setActiveTab('customer');
        setUserRole('customer');
      }

      fetchCurrentServerSession().then((res) => {
        if (res.authenticated && res.user) {
          const activeRole = res.session?.role || res.user.role;
          const isAdmin = activeRole === 'FOUNDER' || activeRole === 'EMPLOYEE';
          const isCreator = activeRole === 'INDIVIDUAL_CREATOR' || activeRole === 'SMALL_BUSINESS';
          const normalizedUser: UserAccount = {
            ...res.user,
            role: isAdmin ? 'admin' : isCreator ? 'creator' : 'customer',
            creatorType: isCreator ? (activeRole === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist') : res.user.creatorType
          };
          setCurrentUser(normalizedUser);
          setUserRole(isAdmin ? 'admin' : isCreator ? 'creator' : 'customer');
          if (isAdmin) {
            setAdminSessionEmail(normalizedUser.email || '');
            setActiveTab('admin');
          } else if (isCreator) {
            setActiveTab('creator');
          }
        }
      });

      window.history.replaceState({}, document.title, window.location.pathname);
      setTimeout(() => setOauthNotice(null), 6000);
    } else {
      // Restore active server session if present
      fetchCurrentServerSession().then((res) => {
        if (res.authenticated && res.user) {
          const activeRole = res.session?.role || res.user.role;
          const isAdmin = activeRole === 'FOUNDER' || activeRole === 'EMPLOYEE';
          const isCreator = activeRole === 'INDIVIDUAL_CREATOR' || activeRole === 'SMALL_BUSINESS';
          const normalizedUser: UserAccount = {
            ...res.user,
            role: isAdmin ? 'admin' : isCreator ? 'creator' : 'customer',
            creatorType: isCreator ? (activeRole === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist') : res.user.creatorType
          };
          setCurrentUser((prev) => prev || normalizedUser);
          setUserRole(isAdmin ? 'admin' : isCreator ? 'creator' : 'customer');
          if (isAdmin) {
            setAdminSessionEmail((prev) => prev || normalizedUser.email || '');
          }
        }
      });
    }

    // Global window message listener for OAuth Popup completion
    const handleGlobalAuthMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NVIEL_GOOGLE_AUTH_SUCCESS') {
        const { user, role, firebaseCustomToken } = event.data;
        if (firebaseCustomToken) {
          syncFirebaseCustomAuth(firebaseCustomToken).catch(() => {});
        }
        if (user) {
          setCurrentUser(user);
          const activeSess = getActiveSession();
          const effectiveRole = role || activeSess?.role;
          const isCreator = effectiveRole === 'INDIVIDUAL_CREATOR' || effectiveRole === 'SMALL_BUSINESS';
          
          setUserRole(isCreator ? 'creator' : 'customer');
          
          if (effectiveRole === 'FOUNDER') {
            setActiveTab('admin');
          } else if (isCreator) {
            setActiveTab('creator');
          } else {
            setActiveTab('customer');
          }
          
          setOauthNotice({
            type: 'success',
            message: `Welcome ${user.name || 'Member'}! Signed in with Google successfully.`
          });
          setTimeout(() => setOauthNotice(null), 6000);
        }
      }
    };

    window.addEventListener('message', handleGlobalAuthMessage);

    return () => {
      window.removeEventListener('message', handleGlobalAuthMessage);
    };
  }, []);

  // Sync currentCreator to LocalStorage
  useEffect(() => {
    try {
      if (currentCreator) {
        localStorage.setItem('nviel_current_creator', JSON.stringify(currentCreator));
      }
    } catch (e) {}
  }, [currentCreator]);

  const creatorsRef = React.useRef(creators);
  useEffect(() => {
    creatorsRef.current = creators;
  }, [creators]);

  // Real-Time Firebase Auth Session Listener with Strict Portal Role Isolation
  useEffect(() => {
    const unsubscribe = onAuthStateSubscription((authenticatedAccount) => {
      if (authenticatedAccount) {
        // Retrieve active session from sessionManager to prevent cross-portal role override
        const activeSess = getActiveSession();
        let effectiveRole: UserRole = authenticatedAccount.role;
        let effectiveCreatorType = authenticatedAccount.creatorType;
        if (activeSess?.role) {
          if (activeSess.role === 'FOUNDER' || activeSess.role === 'EMPLOYEE') {
            effectiveRole = 'admin';
          } else if (activeSess.role === 'CUSTOMER') {
            effectiveRole = 'customer';
          } else if (activeSess.role === 'INDIVIDUAL_CREATOR' || activeSess.role === 'SMALL_BUSINESS') {
            effectiveRole = 'creator';
            effectiveCreatorType = activeSess.role === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist';
          }
        }
        
        const mergedAccount = {
          ...authenticatedAccount,
          role: effectiveRole,
          creatorType: effectiveCreatorType
        };

        setCurrentUser(mergedAccount);
        setUserRole(effectiveRole);
        if (effectiveRole === 'admin') {
          setAdminSessionEmail(mergedAccount.email || '');
        }
        if (effectiveRole === 'creator') {
          const targetCreatorId = `creator-${authenticatedAccount.id}`;
          const isSmallBiz = effectiveCreatorType === 'small_business';
          // Sync current creator profile safely
          setCurrentCreator((prev) => ({
            ...prev,
            id: targetCreatorId,
            name: authenticatedAccount.name || prev.name || 'Verified Creator',
            email: authenticatedAccount.email || prev.email || '',
            businessName: authenticatedAccount.businessName || prev.businessName || (isSmallBiz ? `${(authenticatedAccount.name || 'Studio').split(' ')[0]}'s Workshop & Studio` : `${(authenticatedAccount.name || 'Creator').split(' ')[0]}'s Atelier`),
            creatorType: effectiveCreatorType || prev.creatorType || 'individual_artist',
            city: authenticatedAccount.city || prev.city || '',
            avatar: authenticatedAccount.avatar || prev.avatar
          }));

          const matchedCreator = creatorsRef.current.find(
            c => c.id === targetCreatorId ||
                 c.id === authenticatedAccount.id ||
                 (c.email && authenticatedAccount.email && c.email.toLowerCase() === authenticatedAccount.email.toLowerCase())
          );
          if (matchedCreator) {
            const newName = authenticatedAccount.name || matchedCreator.name;
            const newEmail = authenticatedAccount.email || matchedCreator.email;
            const newBizName = authenticatedAccount.businessName || matchedCreator.businessName;
            const newCreatorType = effectiveCreatorType || matchedCreator.creatorType;
            const newCity = authenticatedAccount.city || matchedCreator.city;
            const newAvatar = authenticatedAccount.avatar || matchedCreator.avatar;

            if (
              matchedCreator.id !== targetCreatorId ||
              matchedCreator.name !== newName ||
              matchedCreator.email !== newEmail ||
              matchedCreator.businessName !== newBizName ||
              matchedCreator.creatorType !== newCreatorType ||
              matchedCreator.city !== newCity ||
              matchedCreator.avatar !== newAvatar
            ) {
              saveCreatorToFirestore({
                ...matchedCreator,
                id: targetCreatorId,
                name: newName,
                email: newEmail,
                businessName: newBizName,
                creatorType: newCreatorType,
                city: newCity,
                avatar: newAvatar
              });
            }
          }
        } else {
          // If logged in as customer/admin, ensure creator state is clean
          setCurrentCreator(createEmptyCreatorProfile());
        }
      } else {
        // Only clear creator/user state if no active backend server session exists (preserves email-password & staff cookie sessions)
        const hasBackendSession = Boolean(getActiveSession() || getActiveSessionToken());
        if (!hasBackendSession) {
          setCurrentCreator(createEmptyCreatorProfile());
        }
      }
      setAuthResolved(true);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Multi-tab real-time sign-in / sign-out synchronization
  useEffect(() => {
    const unsubscribeCrossTab = subscribeToCrossTabAuth((event) => {
      if (event.type === 'LOGOUT') {
        setIsExitModalOpen(false);
        setIsSettingsModalOpen(false);
        setIsSwitchPortalOpen(false);
        setWelcomeModalUser(null);
        setActiveToast(null);
        setNotifications([]);
        dismissedNotifIdsRef.current.clear();
        setAdminSessionEmail('');
        setCurrentUser(null);
        setCurrentCreator(createEmptyCreatorProfile());
        setUserRole('customer');
        setCustomerSubNavTab('home');
        setCreatorSubNavTab('studio');
        setActiveTab('customer');
      } else if (event.type === 'LOGIN' && event.session) {
        const s = event.session;
        const isAdmin = s.role === 'FOUNDER' || s.role === 'EMPLOYEE';
        const isCreator = s.role === 'INDIVIDUAL_CREATOR' || s.role === 'SMALL_BUSINESS';
        const nextRole: UserRole = isAdmin ? 'admin' : isCreator ? 'creator' : 'customer';
        const nextCreatorType: CreatorType | undefined = isCreator
          ? s.role === 'SMALL_BUSINESS'
            ? 'small_business'
            : 'individual_artist'
          : undefined;
        setCurrentUser({
          id: s.userId,
          name: s.name,
          email: s.email,
          role: nextRole,
          creatorType: nextCreatorType,
          city: ''
        });
        setUserRole(nextRole);
        if (isAdmin) {
          setAdminSessionEmail(s.email || '');
          setActiveTab('admin');
        } else if (isCreator) {
          setActiveTab('creator');
        } else {
          setActiveTab('customer');
        }
      }
    });
    return () => {
      unsubscribeCrossTab();
    };
  }, []);

  // Check for real Service Worker updates on mount (only notify signed-in users when an actual build is waiting)
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!currentUser) return;
      try {
        const status = await checkRemoteAppVersion();
        if (!status.serviceWorkerWaiting) return;
        const updateId = `notif-update-v${status.remoteVersion}`;
        setNotifications((prev) => {
          const alreadyExists = prev.some(
            (n) => n.id === updateId || (n.type === 'system' && n.title.includes(status.remoteVersion))
          );
          if (alreadyExists) return prev;

          const newNotif: AppNotification = {
            id: updateId,
            title: `Nviel v${status.remoteVersion} Ready`,
            message: 'A new build is downloaded and ready to activate.',
            timestamp: 'Just now',
            createdAt: new Date().toISOString(),
            read: false,
            recipientRole: 'all',
            type: 'system'
          };
          pushNotificationToFirestore(newNotif);
          return [newNotif, ...prev];
        });
      } catch {}
    }, 2500);
    return () => clearTimeout(timer);
  }, [currentUser?.id]);

  // Payment Modal State
  const [paymentTarget, setPaymentTarget] = useState<{ request: CustomRequest; bid: CreatorBid | null; mode?: 'initial' | 'balance' } | null>(null);
  const [focusRequestId, setFocusRequestId] = useState<string | null>(null);
  const [editingRequest, setEditingRequest] = useState<CustomRequest | null>(null);

  // Invoice & Dispute Modal States
  const [invoiceTarget, setInvoiceTarget] = useState<CustomRequest | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<CustomRequest | null>(null);

  const performUnifiedLogout = async (allDevices = false) => {
    setIsExitModalOpen(false);
    setIsSettingsModalOpen(false);
    setIsSwitchPortalOpen(false);
    setWelcomeModalUser(null);
    await logoutSession({ allDevices });
    setActiveToast(null);
    setNotifications([]);
    dismissedNotifIdsRef.current.clear();
    setAdminSessionEmail('');
    setCurrentUser(null);
    setCurrentCreator(createEmptyCreatorProfile());
    setUserRole('customer');
    setCustomerSubNavTab('home');
    setCreatorSubNavTab('studio');
    setActiveTab('customer');
  };

  const handleOpenSettingsModal = (tab: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security' = 'profile') => {
    setSettingsModalTab(tab);
    setIsSettingsModalOpen(true);
  };

  // Real-Time Cloud Firestore Sync for Requests and Creators
  useEffect(() => {
    const unsubscribeRequests = subscribeToLiveRequests((liveRequests) => {
      if (liveRequests && liveRequests.length > 0) {
        setRequests(liveRequests);
      }
    });
    const unsubscribeCreators = subscribeToLiveCreators((liveCreators) => {
      if (liveCreators && liveCreators.length > 0) {
        setCreators(liveCreators);
      }
    });
    return () => {
      unsubscribeRequests();
      unsubscribeCreators();
    };
  }, []);

  // Real-Time Cloud Firestore + SSE Sync for Notifications (Privacy Enforced per user)
  const activeUserRole = currentUser?.role || userRole;
  const activeUserId = currentUser?.id || currentUser?.email;
  const activeCreatorId = currentCreator?.id || (currentUser?.role === 'creator' ? currentUser?.id : undefined);
  const targetId = activeUserRole === 'creator' ? activeCreatorId : activeUserId;
  const dismissedNotifIdsRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    const unsubscribe = subscribeToLiveNotifications(
      activeUserRole,
      targetId,
      currentUser?.email,
      (liveNotifs) => {
        if (liveNotifs) {
          setNotifications((prev) => {
            const prevById = new Map<string, AppNotification>();
            prev.forEach((p) => {
              if (p && p.id) prevById.set(p.id, p);
            });

            const mergedMap = new Map<string, AppNotification>();
            liveNotifs.forEach((n) => {
              if (!n || !n.id || dismissedNotifIdsRef.current.has(n.id)) return;
              const existing = prevById.get(n.id);
              mergedMap.set(n.id, {
                ...n,
                read: Boolean(n.read || existing?.read)
              });
            });

            // Keep freshly triggered local optimistic notifications (< 15s old) until echoed back
            const nowMs = Date.now();
            prev.forEach((p) => {
              if (!p || !p.id || mergedMap.has(p.id) || dismissedNotifIdsRef.current.has(p.id)) return;
              const ts = Date.parse(p.createdAt || p.created_at || '');
              if (!Number.isNaN(ts) && nowMs - ts < 15000) {
                mergedMap.set(p.id, p);
              }
            });

            return Array.from(mergedMap.values());
          });
        }
      }
    );
    return () => unsubscribe();
  }, [activeUserRole, targetId, currentUser?.email]);

  const navigateToNotificationTarget = React.useCallback(
    (notif: Partial<AppNotification>) => {
      if (notif.type === 'system') {
        setIsUpdateModalOpen(true);
        return;
      }

      const targetRole =
        notif.recipientRole === 'creator' || notif.recipientRole === 'customer'
          ? notif.recipientRole
          : currentUser?.role || userRole;

      if (targetRole === 'creator') {
        setActiveTab('creator');
        setUserRole('creator');
        if (notif.type === 'direct_message') {
          setCreatorSubNavTab('messages');
        } else if (notif.type === 'slot_booked') {
          setCreatorSubNavTab('bookings');
        } else {
          setCreatorSubNavTab('studio');
        }
      } else {
        setActiveTab('customer');
        setUserRole('customer');
        if (notif.requestId) {
          setCustomerSubNavTab('orders');
        } else {
          setCustomerSubNavTab('home');
        }
      }
    },
    [currentUser?.role, userRole]
  );

  // Listen for live remote SSE notifications & OS notification clicks (Service Worker + Desktop)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleRemoteToast = (evt: Event) => {
      const detail = (evt as CustomEvent<AppNotification>).detail;
      if (!detail || !detail.id) return;
      setActiveToast(detail);
      setTimeout(() => {
        setActiveToast((curr) => (curr?.id === detail.id ? null : curr));
      }, 6000);
    };

    const handleNotificationOpen = (evt: Event) => {
      const detail = (evt as CustomEvent<{ requestId?: string; notificationId?: string; recipientRole?: UserRole | 'all' }>).detail;
      if (!detail) return;
      if (detail.notificationId) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === detail.notificationId ? { ...n, read: true } : n))
        );
      }
      navigateToNotificationTarget({
        requestId: detail.requestId,
        recipientRole: detail.recipientRole
      });
    };

    const handleSwMessage = (evt: MessageEvent) => {
      if (evt.data?.type === 'NVIEL_NOTIFICATION_CLICK') {
        navigateToNotificationTarget({
          requestId: evt.data.requestId || undefined,
          recipientRole: evt.data.recipientRole || undefined
        });
      }
    };

    window.addEventListener('nviel_remote_notification', handleRemoteToast);
    window.addEventListener('nviel_notification_open', handleNotificationOpen);
    navigator.serviceWorker?.addEventListener('message', handleSwMessage);

    // Handle initial deep link when launched from a background push notification
    try {
      const params = new URLSearchParams(window.location.search);
      const reqId = params.get('requestId');
      if (reqId) {
        navigateToNotificationTarget({ requestId: reqId });
        params.delete('requestId');
        const nextUrl =
          window.location.pathname +
          (params.toString() ? `?${params.toString()}` : '') +
          window.location.hash;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {}

    return () => {
      window.removeEventListener('nviel_remote_notification', handleRemoteToast);
      window.removeEventListener('nviel_notification_open', handleNotificationOpen);
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
    };
  }, [navigateToNotificationTarget]);

  // Sync to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('nviel_user_role', userRole);
    } catch (e) {}
  }, [userRole]);

  useEffect(() => {
    try {
      if (requests && requests.length > 0) {
        localStorage.setItem('nviel_requests', JSON.stringify(requests));
      }
    } catch (e) {}
  }, [requests]);

  useEffect(() => {
    try {
      if (creators && creators.length > 0) {
        localStorage.setItem('nviel_creators', JSON.stringify(creators));
      }
    } catch (e) {}
  }, [creators]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem('nviel_current_user', JSON.stringify(currentUser));
      } else {
        localStorage.removeItem('nviel_current_user');
      }
    } catch (e) {}
  }, [currentUser]);

  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_notifications');
      if (saved) {
        const parsed: AppNotification[] = JSON.parse(saved);
        // Deduplicate notifications by id to ensure no key collisions
        const seen = new Set<string>();
        return parsed.filter((n) => {
          if (!n.id || seen.has(n.id)) return false;
          seen.add(n.id);
          return true;
        });
      }
    } catch (e) {
      console.error('Error loading notifications from storage:', e);
    }
    return INITIAL_NOTIFICATIONS;
  });

  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);

  const triggerNotification = (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
    const uniqueId = `notif-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const nowIso = new Date().toISOString();
    const newNotif: AppNotification = {
      ...notif,
      id: uniqueId,
      timestamp: 'Just now',
      createdAt: notif.createdAt || nowIso,
      created_at: notif.created_at || nowIso,
      read: false,
    };

    // Push notification to server + Cloud Firestore (delivers in real time via SSE to target recipient)
    pushNotificationToFirestore(newNotif).catch((err) =>
      console.warn('Firestore push notification trace:', err)
    );

    const currentRole = currentUser?.role || userRole;
    const isMatchingRole = notif.recipientRole === 'all' || notif.recipientRole === currentRole;
    const currentEmailLower = currentUser?.email?.trim().toLowerCase();
    const notifEmailLower = notif.recipientEmail?.trim().toLowerCase();
    const isMatchingUser =
      (!notif.recipientId && !notifEmailLower) ||
      Boolean(currentUser?.id && (notif.recipientId === currentUser.id || notif.recipientId === `creator-${currentUser.id}`)) ||
      Boolean(currentCreator?.id && notif.recipientId === currentCreator.id) ||
      Boolean(currentEmailLower && notifEmailLower && notifEmailLower === currentEmailLower);
    const isForCurrentUser = Boolean(isMatchingRole && isMatchingUser);

    if (isForCurrentUser) {
      setNotifications((prev) => [newNotif, ...prev]);
      setActiveToast(newNotif);

      // Trigger Phone/Browser System Notification with audio chime only for the active recipient
      sendPhoneSystemNotification(notif.title, notif.message, {
        requestId: notif.requestId,
        notificationId: uniqueId,
        recipientRole: notif.recipientRole
      });
    }

    // Dispatch real-time email notification only when a valid recipient email exists
    const recipientEmail =
      notif.recipientEmail ||
      (notif.recipientRole === 'creator' ? currentCreator?.email : currentUser?.email) ||
      '';

    const recipientName = notif.recipientRole === 'creator'
      ? (currentCreator?.name || 'Nviel Partner Studio')
      : (currentUser?.name || 'Nviel Customer');

    const roleType = notif.recipientRole === 'creator'
      ? (currentCreator?.creatorType === 'small_business' ? 'small_business' : 'creator')
      : 'customer';

    if (recipientEmail && recipientEmail.includes('@')) {
      sendEmailNotification({
        recipientEmail,
        recipientName,
        recipientRole: roleType,
        type: notif.type === 'proposal_accepted' ? 'offer_accepted' : notif.type === 'payment_escrow_secured' ? 'escrow_payment_locked' : 'new_request_alert',
        subject: `[NVIEL] ${notif.title}`,
        title: notif.title,
        bodyText: notif.message,
        keyDetails: [
          { label: 'Recipient Account', value: `${recipientName} (${recipientEmail})` },
          { label: 'Role Context', value: roleType === 'small_business' ? 'Small Business Studio' : roleType === 'creator' ? 'Individual Creator' : 'Customer' },
          { label: 'Security Gateway', value: 'Escrow Protection Active' },
        ],
        actionLabel: 'View Order in Nviel App',
        actionUrl: '#',
        requestId: notif.requestId
      }).catch((err) => console.warn('Email dispatch notification background trace:', err));
    }

    setTimeout(() => {
      setActiveToast((curr) => (curr?.id === newNotif.id ? null : curr));
    }, 6000);
  };

  useEffect(() => {
    try {
      localStorage.setItem('nviel_notifications', JSON.stringify(notifications));
    } catch (e) {}
  }, [notifications]);

  // Automatic Hardware/Browser Back Button Navigation for All Overlay Modals & Drawers
  useBackButton(isPostModalOpen, () => setIsPostModalOpen(false), 'appPostModal');
  useBackButton(isAiAssistantOpen, () => setIsAiAssistantOpen(false), 'appAiDrawer');
  useBackButton(isAuthModalOpen, () => setIsAuthModalOpen(false), 'appAuthModal');
  useBackButton(isSettingsModalOpen, () => setIsSettingsModalOpen(false), 'appSettingsModal');
  useBackButton(isSecurityShieldOpen, () => setIsSecurityShieldOpen(false), 'appSecurityShieldModal');
  useBackButton(isUpdateModalOpen, () => setIsUpdateModalOpen(false), 'appUpdateModal');
  useBackButton(isSmsDrawerOpen, () => setIsSmsDrawerOpen(false), 'appSmsPushDrawer');
  useBackButton(Boolean(paymentTarget), () => setPaymentTarget(null), 'appPaymentModal');
  useBackButton(Boolean(invoiceTarget), () => setInvoiceTarget(null), 'appInvoiceModal');
  useBackButton(Boolean(disputeTarget), () => setDisputeTarget(null), 'appDisputeModal');

  const handleFileDispute = (requestId: string, reason: string, description: string, photoUrl?: string) => {
    let disputeReq: CustomRequest | null = null;
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const disputeNote = {
            date: 'Just now',
            note: `⚠️ DISPUTE FILED: Customer reported "${reason}". Escrow release held pending review. Reason: ${description}`
          };
          const updated: CustomRequest = {
            ...r,
            dispute: {
              reason,
              description,
              photoUrl,
              filedAt: 'Just now',
              status: 'under_review' as const
            },
            progressUpdates: [disputeNote, ...(r.progressUpdates || [])]
          };
          disputeReq = updated;
          return updated;
        }
        return r;
      })
    );
    if (disputeReq) {
      saveRequestToFirestore(disputeReq);
    }
  };

  const handleOpenPostModal = (prefillData?: InitialDemandProductData) => {
    setEditingRequest(null);
    setPostModalPrefillData(prefillData || null);
    setIsPostModalOpen(true);
  };

  const handleEditRequest = (reqToEdit: CustomRequest) => {
    setEditingRequest(reqToEdit);
    setPostModalPrefillData(null);
    setIsPostModalOpen(true);
  };

  const handleUpdateRequest = async (requestId: string, updates: Partial<CustomRequest>) => {
    const res = await patchCustomerRequestSync(requestId, updates);
    if (res.success && res.request) {
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request! : r)));
      setFocusRequestId(requestId);
      appToast.success('Custom request updated successfully.', { title: 'Request Updated' });
    } else {
      appToast.error(res.error || 'Failed to update custom request.', { title: 'Update Request' });
    }
  };

  const handleCancelOpenRequest = async (requestId: string) => {
    const res = await patchCustomerRequestSync(requestId, { status: 'cancelled' });
    if (res.success && res.request) {
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request! : r)));
      appToast.info('Open request has been cancelled.', { title: 'Request Cancelled' });
    } else {
      appToast.error(res.error || 'Could not cancel request.', { title: 'Cancel Request' });
    }
  };

  // 1. Post New Custom Request (Automated Round-Robin Dispatch & Multi-Artisan SMS/Push Route)
  const handleCreateRequest = (
    newReqData: Omit<CustomRequest, 'id' | 'createdAt' | 'bids' | 'status'>
  ) => {
    const storedUserRaw = typeof window !== 'undefined' ? localStorage.getItem('nviel_current_user') : null;
    let storedUser: any = null;
    if (storedUserRaw) {
      try { storedUser = JSON.parse(storedUserRaw); } catch {}
    }
    const activeSession = getActiveSession();

    const effectiveEmail =
      newReqData.customerEmail ||
      currentUser?.email ||
      storedUser?.email ||
      activeSession?.email ||
      (typeof window !== 'undefined' ? localStorage.getItem('nviel_user_email') : null) ||
      undefined;

    const effectiveId =
      newReqData.customerId ||
      currentUser?.id ||
      storedUser?.id ||
      activeSession?.userId ||
      (effectiveEmail ? `user-${effectiveEmail.toLowerCase().replace(/[^a-z0-9]/g, '_')}` : `user-${Date.now()}`);

    const effectiveName =
      newReqData.customerName ||
      currentUser?.name ||
      storedUser?.name ||
      activeSession?.name ||
      (effectiveEmail ? effectiveEmail.split('@')[0] : 'Customer');

    const rawRequest: CustomRequest = {
      ...newReqData,
      id: `req-${Date.now()}`,
      status: 'open',
      createdAt: new Date().toISOString(),
      customerName: effectiveName,
      customerEmail: effectiveEmail,
      customerId: effectiveId,
      bids: []
    };

    // Run automated round-robin proposal routing + Direct SMS/Push assignment with 15-minute SLA
    const { updatedRequest, assignedCreator } = dispatchNewRequestWithSmsAndPush(rawRequest, creators);

    // Save to user-specific cache immediately so order is never lost across navigation
    if (effectiveEmail) {
      try {
        const userKey = `nviel_requests_${effectiveEmail.toLowerCase().trim()}`;
        const existing = localStorage.getItem(userKey);
        const list: CustomRequest[] = existing ? JSON.parse(existing) : [];
        const filtered = list.filter((r) => r.id !== updatedRequest.id);
        localStorage.setItem(userKey, JSON.stringify([updatedRequest, ...filtered]));
      } catch {}
    }

    setRequests((prev) => [updatedRequest, ...prev.filter((r) => r.id !== updatedRequest.id)]);
    saveRequestToFirestore(updatedRequest)
      .then((serverReq) => {
        if (serverReq && serverReq.id === updatedRequest.id) {
          setRequests((prev) => prev.map((r) => (r.id === serverReq.id ? serverReq : r)));
        }
      })
      .catch(() => {});
    setActiveTab('customer');
    setCustomerSubNavTab('orders');
    setFocusRequestId(updatedRequest.id);
    setPostModalPrefillData(null);

    const cityTarget = rawRequest.customerCity || currentUser?.city || 'India';
    const countryTarget = rawRequest.customerCountry || 'India';
    const stageLabel = getStageHumanLabel(
      updatedRequest.matchingRadiusStage || 'same_city',
      Boolean(updatedRequest.isInternationalOrder)
    );
    const assignedName = assignedCreator ? (assignedCreator.businessName || assignedCreator.name) : 'verified Indian creators';

    triggerNotification({
      recipientRole: 'customer',
      recipientId: effectiveId,
      recipientEmail: effectiveEmail,
      type: 'new_automated_request',
      title: updatedRequest.isInternationalOrder
        ? 'International Order Routed to Top Indian Creator'
        : `Request Dispatched (${stageLabel})`,
      message: updatedRequest.isInternationalOrder
        ? `Your order "${rawRequest.title}" from ${cityTarget}, ${countryTarget} was matched to Indian ${assignedCreator?.creatorType === 'small_business' ? 'studio' : 'artisan'} ${assignedName} (15-min SLA).`
        : `Your request "${rawRequest.title}" was assigned to ${assignedName} (${assignedCreator?.city || cityTarget}) under ${stageLabel} with a 15-minute SLA timer.`,
      requestId: updatedRequest.id
    });

    if (assignedCreator) {
      triggerNotification({
        recipientRole: 'creator',
        recipientId: assignedCreator.id,
        recipientEmail: assignedCreator.email,
        type: 'slot_booked',
        title: updatedRequest.isInternationalOrder
          ? `New International Order (${countryTarget})`
          : `New Skill-Matched Lead (${stageLabel})`,
        message: `New request "${rawRequest.title}" from ${cityTarget}, ${countryTarget} matched your craft profile. Accept or Decline within 15 mins!`,
        requestId: updatedRequest.id,
        bookedSlot: updatedRequest.targetHourSlot
      });
    }
  };

  // 1.1 Accept Direct Request from Incoming Assignment Modal
  const handleAcceptDirectRequest = (updatedRequest: CustomRequest, newBid: CreatorBid) => {
    setRequests((prev) => prev.map((r) => (r.id === updatedRequest.id ? updatedRequest : r)));
    if (getActiveSessionToken()) {
      respondToDispatchedRequestSync(updatedRequest.id, {
        action: 'accept',
        creatorId: newBid.creatorId,
        quoteDetails: {
          priceQuote: newBid.priceQuote,
          completionDays: newBid.completionDays,
          proposalNote: newBid.proposalNote
        }
      })
        .then((res) => {
          if (res.success && res.request) {
            setRequests((prev) => prev.map((r) => (r.id === res.request!.id ? res.request! : r)));
          } else {
            saveRequestToFirestore(updatedRequest);
          }
        })
        .catch(() => saveRequestToFirestore(updatedRequest));
    } else {
      saveRequestToFirestore(updatedRequest);
    }

    // Persist accepted request ID in creator-specific and global storage
    try {
      const creatorEmail = (newBid.creatorEmail || currentCreator.email || currentUser?.email || '').toLowerCase().trim();
      if (creatorEmail) {
        const raw = localStorage.getItem(`nviel_creator_accepted_req_ids_${creatorEmail}`);
        const set = new Set(raw ? JSON.parse(raw) : []);
        set.add(updatedRequest.id);
        localStorage.setItem(`nviel_creator_accepted_req_ids_${creatorEmail}`, JSON.stringify(Array.from(set)));
      }
      const rawGlobal = localStorage.getItem('nviel_creator_accepted_req_ids');
      const setGlobal = new Set(rawGlobal ? JSON.parse(rawGlobal) : []);
      setGlobal.add(updatedRequest.id);
      localStorage.setItem('nviel_creator_accepted_req_ids', JSON.stringify(Array.from(setGlobal)));
    } catch {}

    triggerNotification({
      recipientRole: 'customer',
      recipientId: updatedRequest.customerId,
      recipientEmail: updatedRequest.customerEmail,
      type: 'bid_received',
      title: 'Indian Creator Accepted Your Request',
      message: `${newBid.creatorName} (${newBid.creatorCity}) accepted your request "${updatedRequest.title}" with quote ₹${newBid.priceQuote}!`,
      requestId: updatedRequest.id
    });
  };

  // 1.2 Decline Direct Request & Auto-Forward to Next Creator across Nearby -> City -> State -> India
  const handleDeclineDirectRequest = (updatedRequest: CustomRequest, nextCreator?: CreatorProfile) => {
    setRequests((prev) => prev.map((r) => (r.id === updatedRequest.id ? updatedRequest : r)));
    if (getActiveSessionToken()) {
      respondToDispatchedRequestSync(updatedRequest.id, {
        action: 'decline',
        reason: updatedRequest.dispatchHistory?.[0]?.reason || 'Declined or SLA expired; escalating to next Indian creator.'
      })
        .then((res) => {
          if (res.success && res.request) {
            setRequests((prev) => prev.map((r) => (r.id === res.request!.id ? res.request! : r)));
          } else {
            saveRequestToFirestore(updatedRequest);
          }
        })
        .catch(() => saveRequestToFirestore(updatedRequest));
    } else {
      saveRequestToFirestore(updatedRequest);
    }

    const stageLabel = getStageHumanLabel(
      updatedRequest.matchingRadiusStage || 'same_city',
      Boolean(updatedRequest.isInternationalOrder)
    );

    if (nextCreator) {
      triggerNotification({
        recipientRole: 'customer',
        recipientId: updatedRequest.customerId,
        recipientEmail: updatedRequest.customerEmail,
        type: 'new_automated_request',
        title: `Request Forwarded (${stageLabel})`,
        message: `Your request "${updatedRequest.title}" was automatically forwarded to ${nextCreator.businessName || nextCreator.name} in ${nextCreator.city}, ${nextCreator.state}.`,
        requestId: updatedRequest.id
      });
      triggerNotification({
        recipientRole: 'creator',
        recipientId: nextCreator.id,
        recipientEmail: nextCreator.email,
        type: 'new_automated_request',
        title: `Priority Forwarded Lead (${stageLabel})`,
        message: `Request "${updatedRequest.title}" from ${updatedRequest.customerCity}, ${updatedRequest.customerCountry || 'India'} was forwarded to your workshop. Accept or Decline in 15 mins!`,
        requestId: updatedRequest.id
      });
    }
  };

  // 1.3 Direct Gig Booking from Creator Portfolio
  const handleDirectGigBooking = (newRequest: CustomRequest) => {
    setRequests((prev) => [newRequest, ...prev]);
    saveRequestToFirestore(newRequest);

    const assignedCreator = creators.find((c) => c.id === newRequest.currentAssignedCreatorId);
    const creatorName = assignedCreator?.businessName || assignedCreator?.name || 'Assigned Artisan';

    triggerNotification({
      recipientRole: 'customer',
      recipientId: newRequest.customerId,
      recipientEmail: newRequest.customerEmail,
      type: 'new_automated_request',
      title: 'Direct Gig Dispatched',
      message: `Your gig order "${newRequest.title}" was dispatched in real-time to ${creatorName} in ${assignedCreator?.city || 'India'}.`,
      requestId: newRequest.id
    });

    if (assignedCreator) {
      triggerNotification({
        recipientRole: 'creator',
        recipientId: assignedCreator.id,
        recipientEmail: assignedCreator.email,
        type: 'slot_booked',
        title: 'Direct Gig Request Received',
        message: `New real-time booking for "${newRequest.title}" (${newRequest.targetHourSlot || 'Booked Slot'}) from ${newRequest.customerName}. Accept or Decline within 15 mins!`,
        requestId: newRequest.id,
        bookedSlot: newRequest.targetHourSlot
      });
    }
  };

  // 1.4 Cancel & Auto-Forward Order to Next Skill-Matched Indian Creator Across Geo-Cascade
  const handleCancelAndReRouteRequest = (request: CustomRequest, reason?: string) => {
    const result = cancelAndAutoForwardRequest(request, request.currentAssignedCreatorId, creators, reason);
    setRequests((prev) => prev.map((r) => (r.id === result.updatedRequest.id ? result.updatedRequest : r)));

    if (getActiveSessionToken()) {
      rerouteDispatchedRequestSync(request.id, reason)
        .then((res) => {
          if (res.success && res.request) {
            setRequests((prev) => prev.map((r) => (r.id === res.request!.id ? res.request! : r)));
          } else {
            saveRequestToFirestore(result.updatedRequest);
          }
        })
        .catch(() => saveRequestToFirestore(result.updatedRequest));
    } else {
      saveRequestToFirestore(result.updatedRequest);
    }

    if (result.nextCreator) {
      const nextStageLabel = getStageHumanLabel(
        result.updatedRequest.matchingRadiusStage || 'same_city',
        Boolean(result.updatedRequest.isInternationalOrder)
      );
      triggerNotification({
        recipientRole: 'customer',
        recipientId: request.customerId,
        recipientEmail: request.customerEmail,
        type: 'new_automated_request',
        title: `Order Forwarded (${nextStageLabel})`,
        message: `Order "${request.title}" was forwarded to ${result.nextCreator.businessName || result.nextCreator.name} (${request.category} specialist in ${result.nextCreator.city}, ${result.nextCreator.state}).`,
        requestId: request.id
      });
      triggerNotification({
        recipientRole: 'creator',
        recipientId: result.nextCreator.id,
        recipientEmail: result.nextCreator.email,
        recipientType: result.nextCreator.creatorType,
        type: 'new_automated_request',
        title: `Escalated Work Order (${nextStageLabel})`,
        message: `Direct work order forwarded to your studio for ${request.category}.`,
        requestId: request.id
      });
    } else {
      triggerNotification({
        recipientRole: 'customer',
        recipientId: request.customerId,
        recipientEmail: request.customerEmail,
        type: 'order_status_update',
        title: 'Order Reverted to Open Pan-India Pool',
        message: `Order "${request.title}" is now open to all verified Indian creators matching ${request.category}.`,
        requestId: request.id
      });
    }
  };

  // 2. Open Payment Modal for Bid or Remaining Balance
  const handleInitiatePayment = (request: CustomRequest, bid: CreatorBid) => {
    setPaymentTarget({ request, bid, mode: 'initial' });
  };

  const handleOpenBalancePayment = (request: CustomRequest) => {
    const matchedBid =
      (request.selectedBidId ? request.bids.find((b) => b.id === request.selectedBidId) : undefined) ||
      request.bids[0] ||
      null;
    setPaymentTarget({ request, bid: matchedBid, mode: 'balance' });
  };

  const handleSettleBalanceSuccess = (requestId: string, txnId: string) => {
    const nowIso = new Date().toISOString();
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id !== requestId) return r;
        const total =
          r.bids.find((b) => b.id === r.selectedBidId)?.priceQuote ||
          ((r.depositAmount || 0) + (r.remainingAmount || 0)) ||
          r.budgetMax;
        return {
          ...r,
          remainingPaid: true,
          paidAmount: total,
          progressUpdates: [
            {
              date: nowIso,
              note: `Final 50% balance settled online via Nviel Escrow (Ref: ${txnId}). You can now upload delivery photo proof and confirm completion.`
            },
            ...(r.progressUpdates || [])
          ]
        };
      })
    );
    setPaymentTarget(null);
  };

  // 3. Confirm In-App Payment (Money held in Nviel Escrow with 30/70 trust-builder support)
  const handleConfirmPayment = (
    requestId: string,
    bidId: string,
    amount: number,
    paymentPlan: 'full' | 'partial_50_50' = 'partial_50_50',
    depositAmount?: number,
    remainingAmount?: number
  ) => {
    let acceptedBidName = 'Artisan Studio';
    let updatedReqObj: CustomRequest | null = null;
    const isPartial = paymentPlan === 'partial_50_50';
    const depAmt = depositAmount ?? amount;
    const remAmt = remainingAmount ?? 0;

    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const acceptedBid = r.bids.find((b) => b.id === bidId);
          if (acceptedBid) {
            acceptedBidName = acceptedBid.businessName || acceptedBid.creatorName;
          }
          const updated: CustomRequest = {
            ...r,
            status: 'in_production',
            selectedBidId: bidId,
            escrowStatus: 'paid_held_in_nviel',
            paymentPlan,
            depositAmount: isPartial ? depAmt : amount,
            remainingAmount: isPartial ? remAmt : 0,
            remainingPaid: !isPartial,
            paidAmount: amount,
            paidAt: new Date().toISOString(),
            progressUpdates: [
              {
                date: new Date().toISOString(),
                note: isPartial
                  ? `Paid 50% advance deposit of ₹${depAmt} into Nviel Escrow (Remaining 50% ₹${remAmt} due at delivery). Proposal accepted from ${acceptedBidName}. Creator notified to start production.`
                  : `Paid ₹${amount} into Nviel Escrow (100% Full Escrow). Proposal accepted from ${acceptedBidName}. Creator notified to start production.`
              },
              ...(r.progressUpdates || [])
            ]
          };
          updatedReqObj = updated;
          return updated;
        }
        return r;
      })
    );
    if (updatedReqObj) {
      saveRequestToFirestore(updatedReqObj);
    }

    const currentReq = requests.find((r) => r.id === requestId) || updatedReqObj;
    const currentBid = currentReq?.bids?.find((b) => b.id === bidId);

    triggerNotification({
      recipientRole: 'customer',
      recipientId: currentReq?.customerId || currentUser?.id,
      recipientEmail: currentReq?.customerEmail || currentUser?.email,
      type: 'proposal_accepted',
      title: isPartial ? '🎉 50% Advance Secured in Escrow!' : '🎉 Proposal Accepted & Escrow Secured!',
      message: isPartial
        ? `₹${depAmt} (50%) safely locked in Nviel Escrow for ${acceptedBidName}. Remaining ₹${remAmt} due at delivery. Production started!`
        : `₹${amount} safely locked in Nviel Escrow for ${acceptedBidName}. Production started!`,
      requestId
    });

    triggerNotification({
      recipientRole: 'creator',
      recipientId: currentBid?.creatorId || currentReq?.currentAssignedCreatorId,
      recipientEmail: currentBid?.creatorEmail,
      recipientType: currentBid?.creatorType,
      type: 'proposal_accepted',
      title: '🎉 Proposal Accepted by Customer!',
      message: isPartial
        ? `Customer funded 50% advance (₹${depAmt}) in Nviel Escrow. Remaining 50% (₹${remAmt}) will be paid on delivery. You may now commence production!`
        : `Customer funded ₹${amount} in Nviel Escrow. You may now commence production.`,
      requestId
    });

    setPaymentTarget(null);
  };

  // 4. Customer Completes Order & Releases Nviel Payout to Creator (Server-side 95% creator payout, 5% Nviel commission settlement)
  const handleCompleteOrder = async (requestId: string) => {
    let payoutServerData: any = null;

    try {
      const payoutToken = getActiveSessionToken();
      const res = await fetch('/api/payments/payouts/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(payoutToken ? { 'Authorization': `Bearer ${payoutToken}`, 'x-nviel-session-token': payoutToken } : {})
        },
        body: JSON.stringify({
          requestId,
          actor: currentUser ? `Customer (${currentUser.name})` : 'Customer Delivery Confirmation'
        })
      });
      const data = await res.json();
      if (data.success) {
        payoutServerData = data.entry;
      }
    } catch (err) {
      console.warn('Payout execution server notice:', err);
    }

    let completedReqObj: CustomRequest | null = null;
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const isPartial = r.paymentPlan === 'partial_50_50';
          const totalPaid = isPartial && r.depositAmount && r.remainingAmount
            ? (r.depositAmount + r.remainingAmount)
            : (r.paidAmount || r.budgetMax || 1000);
          const commissionFee = payoutServerData?.platformFeeRupees || Math.round(totalPaid * 0.05);
          const creatorPayout = payoutServerData?.creatorPayoutRupees || Math.round(totalPaid * 0.95);
          const settlementTargetName = payoutServerData?.settlementAccount?.holderName || 'Founder Designated Account';
          const payoutTxnRef = payoutServerData?.payoutGatewayTxnId || 'Pending Server Settlement';
          
          const payoutNote = {
            date: new Date().toISOString(),
            note: isPartial
              ? `🎉 Customer confirmed delivery receipt & settled remaining 50% balance (₹${r.remainingAmount})! Full Payout Executed: ₹${creatorPayout} (95%) transferred to creator's bank account. Nviel platform commission (5% = ₹${commissionFee}) settled to ${settlementTargetName}. Reference: ${payoutTxnRef}.`
              : `🎉 Customer confirmed delivery receipt! Server Split Payout Executed: ₹${creatorPayout} (95%) transferred to creator's bank account. Nviel platform commission (5% = ₹${commissionFee}) settled to ${settlementTargetName}. Reference: ${payoutTxnRef}.`
          };

          const updated: CustomRequest = {
            ...r,
            status: 'completed',
            escrowStatus: 'payout_processed',
            remainingPaid: true,
            payoutProcessedAt: new Date().toISOString(),
            progressUpdates: [payoutNote, ...(r.progressUpdates || [])]
          };
          completedReqObj = updated;
          return updated;
        }
        return r;
      })
    );
    if (completedReqObj) {
      saveRequestToFirestore(completedReqObj);
      
      const creatorToUpdate = creators.find(c => c.id === completedReqObj?.currentAssignedCreatorId);
      if (creatorToUpdate) {
        const sessionToken = getActiveSessionToken();
        if (sessionToken) {
          fetch(`/api/creators/${encodeURIComponent(creatorToUpdate.id)}/complete-order`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${sessionToken}`,
              'x-nviel-session-token': sessionToken
            }
          }).catch(() => {});
        }
        setCreators(prev =>
          prev.map(c =>
            c.id === creatorToUpdate.id
              ? { ...c, completedOrders: (c.completedOrders || 0) + 1 }
              : c
          )
        );
      }
    }

    const reqCompleted = requests.find((r) => r.id === requestId) || completedReqObj;
    const assignedCreator = creators.find((c) => c.id === reqCompleted?.currentAssignedCreatorId);

    triggerNotification({
      recipientRole: 'customer',
      recipientId: reqCompleted?.customerId || currentUser?.id,
      recipientEmail: reqCompleted?.customerEmail || currentUser?.email,
      type: 'payment_escrow_secured',
      title: '✅ Order Completed!',
      message: `Order verified! Remaining 50% balance processed online via Nviel. Server executed 95% payout to artisan studio and 5% NVIEL platform settlement.`,
      requestId
    });

    if (assignedCreator) {
      triggerNotification({
        recipientRole: 'creator',
        recipientId: assignedCreator.id,
        recipientEmail: assignedCreator.email,
        recipientType: assignedCreator.creatorType,
        type: 'payment_escrow_secured',
        title: '💰 Payout Released to Your Bank Account!',
        message: `Order #${requestId} marked complete! ₹${Math.round((reqCompleted?.paidAmount || 1000) * 0.95)} released to your verified bank account.`,
        requestId
      });
    }
  };

  // 5. Creator Submits Bid / Accepts Customer Request
  const handleSubmitBid = (
    requestId: string,
    bidData: {
      priceQuote: number;
      completionDays: number;
      proposalNote: string;
      sampleWorkImage?: string;
    }
  ) => {
    const newBid: CreatorBid = {
      id: `bid-${Date.now()}`,
      requestId,
      creatorId: currentCreator.id,
      creatorType: currentCreator.creatorType,
      businessName: currentCreator.businessName || `${currentCreator.name || currentUser?.name || 'Artisan'}'s Studio`,
      creatorName: currentCreator.name || currentUser?.name || 'Artisan Studio',
      creatorEmail: currentCreator.email || currentUser?.email,
      creatorCity: currentCreator.city,
      creatorState: currentCreator.state,
      creatorRating: currentCreator.rating,
      creatorReviewsCount: currentCreator.reviewsCount,
      creatorBadge: currentCreator.badge,
      creatorAvatar: currentUser?.avatar || currentCreator.avatar,
      priceQuote: bidData.priceQuote,
      completionDays: bidData.completionDays,
      proposalNote: bidData.proposalNote,
      sampleWorkImage: bidData.sampleWorkImage,
      createdAt: 'Just now',
      matchedRadius: 'same_city' as const
    };

    let bidUpdatedReq: CustomRequest | null = null;
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const updated: CustomRequest = {
            ...r,
            bids: [newBid, ...r.bids.filter((b) => b.creatorId !== currentCreator.id)]
          };
          bidUpdatedReq = updated;
          return updated;
        }
        return r;
      })
    );
    if (bidUpdatedReq) {
      saveRequestToFirestore(bidUpdatedReq);
      void submitRequestBidSync(requestId, newBid);
    }

    // Persist accepted request ID in creator-specific and global storage
    try {
      const creatorEmail = (newBid.creatorEmail || currentCreator.email || currentUser?.email || '').toLowerCase().trim();
      if (creatorEmail) {
        const raw = localStorage.getItem(`nviel_creator_accepted_req_ids_${creatorEmail}`);
        const set = new Set(raw ? JSON.parse(raw) : []);
        set.add(requestId);
        localStorage.setItem(`nviel_creator_accepted_req_ids_${creatorEmail}`, JSON.stringify(Array.from(set)));
      }
      const rawGlobal = localStorage.getItem('nviel_creator_accepted_req_ids');
      const setGlobal = new Set(rawGlobal ? JSON.parse(rawGlobal) : []);
      setGlobal.add(requestId);
      localStorage.setItem('nviel_creator_accepted_req_ids', JSON.stringify(Array.from(setGlobal)));
    } catch {}

    const currentReq = requests.find((r) => r.id === requestId) || bidUpdatedReq;

    triggerNotification({
      recipientRole: 'customer',
      recipientId: currentReq?.customerId,
      recipientEmail: currentReq?.customerEmail,
      type: 'bid_received',
      title: '⚡ Creator Accepted Your Request!',
      message: `${newBid.businessName || newBid.creatorName} has accepted your request with quote ₹${bidData.priceQuote}. Chat is now open!`,
      requestId
    });
  };

  // 6. Creator Posts Progress Update
  const handlePostProgressUpdate = (
    requestId: string,
    note: string,
    photoUrl?: string,
    newStatus?: 'in_production' | 'shipped' | 'completed'
  ) => {
    let progressUpdatedReq: CustomRequest | null = null;
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const newUpdate = {
            date: 'Today',
            note,
            photoUrl
          };
          const updated: CustomRequest = {
            ...r,
            status: newStatus || r.status,
            progressUpdates: [newUpdate, ...(r.progressUpdates || [])]
          };
          progressUpdatedReq = updated;
          return updated;
        }
        return r;
      })
    );
    if (progressUpdatedReq) {
      saveRequestToFirestore(progressUpdatedReq);
    }

    const currentReq = requests.find((r) => r.id === requestId) || progressUpdatedReq;

    triggerNotification({
      recipientRole: 'customer',
      recipientId: currentReq?.customerId,
      recipientEmail: currentReq?.customerEmail,
      type: 'order_status_update',
      title: '📷 Creation Progress Photo Uploaded!',
      message: `Artisan uploaded new photo proof: "${note.slice(0, 50)}..."`,
      requestId
    });
  };

  // 6.1 Dispatch Logistics (Instant Same-Day Hyperlocal vs Pan-India / International Courier)
  const handleDispatchOrder = (
    requestId: string,
    logisticsData: NonNullable<CustomRequest['deliveryLogistics']>
  ) => {
    let dispatchedReq: CustomRequest | null = null;
    const isServerBooked = Boolean(logisticsData.shipmentId);
    setRequests((prev) =>
      prev.map((r) => {
        if (r.id === requestId) {
          const dispatchNote = {
            date: 'Just now',
            note: logisticsData.isSameCity
              ? `Pickup booked via ${logisticsData.partner} Same-Day Hyperlocal (${logisticsData.trackingNumber}).`
              : `Pickup booked via ${logisticsData.partner} Courier (AWB: ${logisticsData.trackingNumber}).`
          };
          const updated: CustomRequest = {
            ...r,
            status: 'shipped',
            deliveryLogistics: logisticsData,
            progressUpdates: isServerBooked
              ? (r.progressUpdates || [])
              : [dispatchNote, ...(r.progressUpdates || [])]
          };
          dispatchedReq = updated;
          return updated;
        }
        return r;
      })
    );
    if (dispatchedReq) {
      saveRequestToFirestore(dispatchedReq);
    }

    if (!isServerBooked) {
      const currentReq = requests.find((r) => r.id === requestId) || dispatchedReq;
      triggerNotification({
        recipientRole: 'customer',
        recipientId: currentReq?.customerId,
        recipientEmail: currentReq?.customerEmail,
        type: 'order_status_update',
        title: logisticsData.isSameCity ? 'Order Dispatched for Same-Day Delivery' : 'Courier Pickup Booked for Your Order',
        message: `${logisticsData.partner} is assigned to your order (AWB: ${logisticsData.trackingNumber}).`,
        requestId
      });
    }
  };

  // 7. Register New Creator / Small Business (India-only dispatch pool)
  const handleRegisterCreator = (
    newCreatorData: Omit<CreatorProfile, 'id' | 'completedOrders' | 'rating' | 'reviewsCount'>
  ) => {
    const created: CreatorProfile = {
      ...newCreatorData,
      country: 'India',
      internationalShipping: newCreatorData.internationalShipping ?? true,
      id: `creator-${Date.now()}`,
      completedOrders: 0,
      rating: 5.0,
      reviewsCount: 1
    };

    saveCreatorToFirestore(created);
    setCurrentCreator(created);
    setUserRole('creator');
    setActiveTab('creator');
  };

  const handleOpenPostWithPreset = (title: string, category: Version1Category, description: string) => {
    handleOpenPostModal({ title, category, description });
  };

  const handleSaveProfile = (updated: {
    name: string;
    email: string;
    phone?: string;
    city: string;
    state?: string;
    bio?: string;
    businessName?: string;
    creatorType?: CreatorType;
    avatar?: string;
    coverImage?: string;
    categories?: Version1Category[];
    skills?: string[];
    specialties?: string[];
    instagramHandle?: string;
    whatsappNumber?: string;
    websiteUrl?: string;
    gstinNumber?: string;
    startingPrice?: number;
    turnaroundDays?: string;
    shippingScope?: string;
    workshopAddress?: string;
    latitude?: number;
    longitude?: number;
    isLiveGpsVerified?: boolean;
    gpsAccuracy?: number;
    pincode?: string;
    locationUpdatedAt?: number;
    recipientName?: string;
    deliveryPhone?: string;
    altPhone?: string;
    addressLine1?: string;
    addressLine2?: string;
    landmark?: string;
    deliveryNotes?: string;
    whatsappAlerts?: boolean;
    bidAlerts?: boolean;
  }) => {
    if (updated.avatar) {
      try {
        localStorage.setItem('nviel_user_avatar', updated.avatar);
      } catch (e) {}
    }

    setCurrentUser((prev) => {
      const next: UserAccount = prev
        ? {
            ...prev,
            ...updated,
            role: userRole
          }
        : {
            id: 'usr-custom-' + Date.now(),
            name: updated.name || 'User',
            email: updated.email || '',
            role: userRole,
            city: updated.city || '',
            avatar: updated.avatar,
            phone: updated.phone,
            state: updated.state,
            bio: updated.bio,
            businessName: updated.businessName,
            creatorType: updated.creatorType,
            recipientName: updated.recipientName,
            deliveryPhone: updated.deliveryPhone,
            altPhone: updated.altPhone,
            addressLine1: updated.addressLine1,
            addressLine2: updated.addressLine2,
            pincode: updated.pincode,
            landmark: updated.landmark,
            deliveryNotes: updated.deliveryNotes,
            whatsappAlerts: updated.whatsappAlerts,
            bidAlerts: updated.bidAlerts,
          };

      try {
        localStorage.setItem('nviel_current_user', JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    if (userRole === 'creator' || currentCreator) {
      setCurrentCreator((prev) => {
        const next = {
          ...prev,
          name: updated.name,
          city: updated.city,
          state: updated.state || prev.state,
          bio: updated.bio || prev.bio,
          businessName: updated.businessName || prev.businessName,
          creatorType: updated.creatorType || prev.creatorType,
          avatar: updated.avatar || prev.avatar,
          coverImage: updated.coverImage ?? prev.coverImage,
          categories: updated.categories || prev.categories,
          skills: updated.skills || prev.skills,
          specialties: updated.specialties || prev.specialties,
          instagramHandle: updated.instagramHandle ?? prev.instagramHandle,
          whatsappNumber: updated.whatsappNumber ?? prev.whatsappNumber,
          websiteUrl: updated.websiteUrl ?? prev.websiteUrl,
          gstinNumber: updated.gstinNumber ?? prev.gstinNumber,
          startingPrice: updated.startingPrice ?? prev.startingPrice,
          turnaroundDays: updated.turnaroundDays ?? prev.turnaroundDays,
          shippingScope: updated.shippingScope ?? prev.shippingScope,
          workshopAddress: updated.workshopAddress ?? prev.workshopAddress,
          latitude: updated.latitude ?? prev.latitude,
          longitude: updated.longitude ?? prev.longitude,
          isLiveGpsVerified: updated.isLiveGpsVerified ?? prev.isLiveGpsVerified,
          gpsAccuracy: updated.gpsAccuracy ?? prev.gpsAccuracy,
          pincode: updated.pincode ?? prev.pincode,
          locationUpdatedAt: updated.locationUpdatedAt ?? prev.locationUpdatedAt
        };

        saveCreatorToFirestore(next);
        try {
          localStorage.setItem('nviel_current_creator', JSON.stringify(next));
        } catch (e) {}
        return next;
      });
    }
  };

  const handleUpdateCreator = (updated: CreatorProfile) => {
    setCurrentCreator(updated);
    setCreators((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    saveCreatorToFirestore(updated);
    try {
      localStorage.setItem('nviel_current_creator', JSON.stringify(updated));
    } catch {}
    if (currentUser) {
      const nextUser: UserAccount = {
        ...currentUser,
        gigs: updated.gigs ?? currentUser.gigs,
        isAcceptingRequests: updated.isAcceptingRequests ?? currentUser.isAcceptingRequests,
        city: updated.city || currentUser.city,
        state: updated.state || currentUser.state,
        latitude: updated.latitude ?? currentUser.latitude,
        longitude: updated.longitude ?? currentUser.longitude,
        isLiveGpsVerified: updated.isLiveGpsVerified ?? currentUser.isLiveGpsVerified,
        gpsAccuracy: updated.gpsAccuracy ?? currentUser.gpsAccuracy,
        locationUpdatedAt: updated.locationUpdatedAt ?? currentUser.locationUpdatedAt
      };
      setCurrentUser(nextUser);
      try {
        localStorage.setItem('nviel_current_user', JSON.stringify(nextUser));
      } catch {}
    }
  };

  const handleSaveBankDetails = (bankDetails: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
    isVerified?: boolean;
  }) => {
    // 1. Update currentUser
    setCurrentUser((prev) => {
      const next = prev ? { ...prev, bankDetails } : null;
      if (next) {
        try {
          localStorage.setItem('nviel_current_user', JSON.stringify(next));
        } catch (e) {}
      }
      return next;
    });

    // 2. Update currentCreator
    setCurrentCreator((prev) => {
      const next = { ...prev, bankDetails, bankAccount: bankDetails };
      try {
        localStorage.setItem('nviel_current_creator', JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    // 3. Update creators array
    if (currentCreator) {
      saveCreatorToFirestore({ ...currentCreator, bankDetails, bankAccount: bankDetails });
    }

    // 4. Save to explicit storage keys for maximum resilience
    try {
      localStorage.setItem('nviel_user_bank_details', JSON.stringify(bankDetails));
    } catch (e) {}

    // 5. Asynchronously persist to Firestore
    if (currentUser?.id) {
      updateUserBankDetails(currentUser.id, bankDetails).catch((err) =>
        console.warn('Error syncing bank details to Firestore:', err)
      );
    }
  };

  const handleVerifyAadhaar = (aadhaarNumber: string, frontUrl?: string, backUrl?: string) => {
    setCurrentUser((prev) => ({
      ...prev,
      aadhaarNumber,
      aadhaarStatus: 'verified'
    }));

    setCurrentCreator((prev) => ({
      ...prev,
      verified: true,
      aadhaarNumber,
      aadhaarStatus: 'verified',
      aadhaarFrontUrl: frontUrl,
      aadhaarBackUrl: backUrl,
      badge: 'Verified Genuine Master Artisan'
    }));
  };

  const handleSwitchRole = (newRole: UserRole) => {
    setUserRole(newRole);
    if (currentUser) {
      setCurrentUser((prev) => (prev ? { ...prev, role: newRole } : null));
    }
    if (newRole === 'creator') {
      setActiveTab('creator');
    } else {
      setActiveTab('customer');
    }
  };

  if (!isAppReady) {
    return (
      <div 
        className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#FAF5EE] transition-all duration-700 ease-out ${isFadingOut ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'}`}
      >
        {/* WARM SOFT CREAM AMBIENT BACKGROUND MATCHING USER SCREENSHOT */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none bg-gradient-to-b from-[#FAF5EE] via-[#F8EFE4] to-[#FAF5EE]">
           <div className="absolute top-[20%] left-[25%] w-[45vw] h-[45vw] max-w-[450px] max-h-[450px] bg-[#FBE7D7]/40 rounded-full blur-[90px] animate-ambient-glow" style={{ animationDelay: '0s' }}></div>
           <div className="absolute bottom-[15%] right-[20%] w-[50vw] h-[50vw] max-w-[500px] max-h-[500px] bg-[#F6DFC9]/35 rounded-full blur-[110px] animate-ambient-glow" style={{ animationDelay: '-3s' }}></div>
        </div>

        <div className="flex flex-col items-center justify-center w-full px-6 text-center relative z-10 select-none max-w-md mx-auto">
          
          {/* NVIEL GOLDEN 3D SUN/MOON LOGO CARD MATCHING REFERENCE SCREENSHOT */}
          <div className="relative flex items-center justify-center mb-10 transform hover:scale-[1.02] transition-transform duration-500">
            <div className="absolute inset-0 bg-[#FCD8B0]/20 blur-[50px] rounded-full animate-pulse w-72 h-72 -z-10"></div>
            <img 
              src="/nviel_official_logo.png?v=4" 
              alt="NVIEL - World's Personalization Platform" 
              className="w-64 sm:w-80 h-auto max-h-[260px] object-contain relative z-10 animate-premium-splash-logo rounded-2xl shadow-sm"
            />
          </div>
          
          {/* 2x2 BRAND PILLARS GRID */}
          <div className="grid grid-cols-2 gap-x-6 sm:gap-x-10 gap-y-3.5 mb-8 w-full max-w-[320px] mx-auto text-center">
            <div className="opacity-0 animate-brand-message-fade text-center" style={{ animationDelay: '0.05s' }}>
              <span className="text-[13px] sm:text-sm font-medium tracking-wide text-[#8C6D4F]">
                Custom Products
              </span>
            </div>
            <div className="opacity-0 animate-brand-message-fade text-center" style={{ animationDelay: '0.1s' }}>
              <span className="text-[13px] sm:text-sm font-medium tracking-wide text-[#8C6D4F]">
                Verified Creators
              </span>
            </div>
            <div className="opacity-0 animate-brand-message-fade text-center" style={{ animationDelay: '0.15s' }}>
              <span className="text-[13px] sm:text-sm font-medium tracking-wide text-[#8C6D4F]">
                Secure Payments
              </span>
            </div>
            <div className="opacity-0 animate-brand-message-fade text-center" style={{ animationDelay: '0.2s' }}>
              <span className="text-[13px] sm:text-sm font-medium tracking-wide text-[#8C6D4F]">
                Global Delivery
              </span>
            </div>
          </div>

          {/* LOADING SHIMMER & STATUS MESSAGE */}
          <div className="flex flex-col items-center space-y-3 opacity-0 animate-premium-splash-text" style={{ animationDelay: '0.22s' }}>
            <div className="w-36 h-[2.5px] bg-[#E8DCCB]/70 rounded-full overflow-hidden relative shadow-xs">
              <div className="absolute top-0 left-0 h-full w-2/5 bg-gradient-to-r from-transparent via-[#C48C58] to-transparent rounded-full animate-premium-shimmer"></div>
            </div>
            <p className="text-[10px] sm:text-[11px] font-semibold text-[#8B6E57]/80 tracking-[0.2em] uppercase">
              {loadingMessage}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="min-h-dvh w-full max-w-full overflow-x-clip bg-[#FAF8F5] dark:bg-[#070D1E] text-slate-900 dark:text-slate-100 font-sans flex flex-col justify-between pb-mobile-nav selection:bg-teal-100 dark:selection:bg-cyan-900 selection:text-teal-900 dark:selection:text-cyan-200 transition-colors duration-200"
      data-device-category={screenFit.category}
      data-orientation={screenFit.orientation}
    >
      <div className="w-full max-w-full overflow-x-clip">
        {/* Universal Cross-Platform & Device Compatibility Indicator */}
        <DeviceCompatibilityBanner />

        {/* PWA Mobile Install Banner */}
        <div className="sm:hidden w-full max-w-7xl mx-auto px-4 mt-2 mb-1">
          <PWAInstallButton variant="banner" />
        </div>

        {/* Main Header */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          userRole={userRole}
          setUserRole={setUserRole}
          notifications={notifications}
          requests={requests}
          currentCreatorId={currentCreator?.id}
          onMarkAsRead={(id) => {
            const notif = notifications.find((n) => n.id === id);
            setNotifications((prev) =>
              prev.map((n) => (n.id === id ? { ...n, read: true } : n))
            );
            if (notif) {
              markNotificationReadSync(notif);
            }
          }}
          onMarkAllAsRead={() => {
            const unreadSnapshot = notifications.filter((n) => !n.read);
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            if (unreadSnapshot.length > 0) {
              markAllNotificationsReadSync(unreadSnapshot);
            }
          }}
          onDismissNotification={(id) => {
            dismissedNotifIdsRef.current.add(id);
            setNotifications((prev) => prev.filter((n) => n.id !== id));
            setActiveToast((curr) => (curr?.id === id ? null : curr));
            dismissNotificationSync(id);
          }}
          onSelectNotification={(notif) => {
            if (!notif.read) {
              setNotifications((prev) =>
                prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
              );
              markNotificationReadSync(notif);
            }
            navigateToNotificationTarget(notif);
          }}
          onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
          onOpenSmsPushDrawer={() => setIsSmsDrawerOpen(true)}
          currentUser={currentUser}
          onOpenAuthModal={(mode) => {
            setAuthModalInitialMode(mode || 'signup');
            setIsAuthModalOpen(true);
          }}
          onOpenAdminFinancials={() => setIsAdminFinancialsOpen(true)}
          onOpenAdminPortal={() => setIsAdminAuthModalOpen(true)}
          onOpenSwitchPortal={() => setIsSwitchPortalOpen(true)}
          onOpenReceivePaymentModal={() => setIsReceivePaymentModalOpen(true)}
          onOpenSettings={(tab) => {
            setSettingsModalTab(tab || 'profile');
            setIsSettingsModalOpen(true);
          }}
          onLogout={() => setIsExitModalOpen(true)}
        />

        {/* Real Google OAuth Callback Status Notification Banner */}
        {oauthNotice && (
          <div className={`w-full max-w-7xl mx-auto px-4 mt-3 mb-2 animate-in slide-in-from-top-3 duration-300`}>
            <div className={`rounded-xl p-4 flex items-start justify-between gap-3 shadow-md border ${
              oauthNotice.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            }`}>
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-lg font-bold shrink-0 mt-0.5 ${
                  oauthNotice.type === 'error' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">
                    {oauthNotice.type === 'error' ? 'Authentication Notice' : 'Sign-In Verified'}
                  </h4>
                  <p className="text-xs mt-0.5 opacity-90 leading-relaxed font-medium">
                    {oauthNotice.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOauthNotice(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Live Toast Alert Banner */}
        {activeToast && (
          <div
            role="status"
            aria-live="polite"
            onClick={() => {
              const target = activeToast;
              setActiveToast(null);
              if (!target.read) {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === target.id ? { ...n, read: true } : n))
                );
                markNotificationReadSync(target);
              }
              navigateToNotificationTarget(target);
            }}
            className="fixed top-20 right-3 sm:right-4 z-50 max-w-sm w-[calc(100vw-1.5rem)] sm:w-full bg-white dark:bg-[#0E1A38] text-slate-900 dark:text-white rounded-2xl p-3.5 shadow-2xl border border-teal-200 dark:border-cyan-500/40 flex items-start justify-between gap-3 animate-in slide-in-from-top-4 duration-300 cursor-pointer hover:border-teal-400 transition-colors"
          >
            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2 rounded-xl bg-teal-600 dark:bg-cyan-600 text-white shrink-0 mt-0.5 shadow-xs">
                <Bell className="w-4 h-4 text-white" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <h4 className="font-bold text-xs text-teal-950 dark:text-white truncate">{activeToast.title}</h4>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug line-clamp-2">{activeToast.message}</p>
                {activeToast.requestId && (
                  <span className="inline-block text-[10px] font-bold text-teal-700 dark:text-cyan-400 pt-0.5">
                    Tap to view order →
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveToast(null);
              }}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body Content depending on Active Tab */}
        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-12">
          {activeTab === 'philosophy' && (
            <BrandPhilosophy
              onOpenPostRequestModal={() => handleOpenPostModal()}
              onOpenSettingsModal={handleOpenSettingsModal}
            />
          )}

          {activeTab === 'customer' && (
            <PortalAccessBoundary
              requiredRole="CUSTOMER"
              portalName="Customer Demand & Orders Portal"
              currentSession={getActiveSession()}
              currentUser={currentUser}
              allowGuestBrowse={true}
              onOpenLogin={(role) => {
                setUserRole('customer');
                setIsAuthModalOpen(true);
              }}
              onRedirectToAuthorizedPortal={(tab) => {
                setActiveTab(tab);
              }}
              onLogout={() => performUnifiedLogout(false)}
            >
              <CustomerDashboard
                requests={requests}
                creators={creators}
                currentUser={currentUser}
                activeNavTab={customerSubNavTab}
                onNavTabChange={setCustomerSubNavTab}
                onOpenPostModal={handleOpenPostModal}
                onInitiatePayment={handleInitiatePayment}
                onCompleteOrder={handleCompleteOrder}
                onAddProgressUpdate={handlePostProgressUpdate}
                onOpenSettingsModal={handleOpenSettingsModal}
                onOpenInvoice={(req) => setInvoiceTarget(req)}
                onOpenDispute={(req) => setDisputeTarget(req)}
                onOpenFounderStory={() => setActiveTab('philosophy')}
                onLogout={() => setIsExitModalOpen(true)}
                onDirectGigBook={handleDirectGigBooking}
                onCancelAndReRouteRequest={handleCancelAndReRouteRequest}
                focusRequestId={focusRequestId}
                onEditRequest={handleEditRequest}
                onCancelOpenRequest={handleCancelOpenRequest}
                onOpenBalancePayment={handleOpenBalancePayment}
                onConfirmPayment={handleConfirmPayment}
                onSettleBalanceSuccess={handleSettleBalanceSuccess}
                onRequestUpdated={(updatedReq) => {
                  setRequests((prev) =>
                    prev.some((r) => r.id === updatedReq.id)
                      ? prev.map((r) => (r.id === updatedReq.id ? { ...r, ...updatedReq } : r))
                      : [updatedReq, ...prev]
                  );
                }}
                onOpenAuthModal={(mode) => {
                  setAuthModalInitialMode(mode || 'login');
                  setIsAuthModalOpen(true);
                }}
                onProceedToCreatorLogin={async (type) => {
                  await performUnifiedLogout(false);
                  setUserRole('creator');
                  setAuthInitialCreatorType(type || 'individual_artist');
                  setAuthModalInitialMode('signup');
                  setIsAuthModalOpen(true);
                }}
              />
            </PortalAccessBoundary>
          )}

          {activeTab === 'creator' && (
            <PortalAccessBoundary
              requiredRole={['INDIVIDUAL_CREATOR', 'SMALL_BUSINESS']}
              portalName="Creator Studio & Workshop Hub"
              currentSession={getActiveSession()}
              currentUser={currentUser}
              allowGuestBrowse={true}
              onOpenLogin={(role) => {
                setUserRole('creator');
                if (role === 'SMALL_BUSINESS') {
                  setAuthInitialCreatorType('small_business');
                } else {
                  setAuthInitialCreatorType('individual_artist');
                }
                setIsAuthModalOpen(true);
              }}
              onRedirectToAuthorizedPortal={(tab) => {
                setActiveTab(tab);
              }}
              onLogout={() => performUnifiedLogout(false)}
            >
              <CreatorHub
                requests={requests}
                creators={creators}
                currentCreator={currentCreator}
                currentUser={currentUser}
                activeHubTab={creatorSubNavTab}
                onSelectHubTab={setCreatorSubNavTab}
                onOpenLogin={(role) => {
                  setUserRole('creator');
                  if (role === 'SMALL_BUSINESS') {
                    setAuthInitialCreatorType('small_business');
                  } else {
                    setAuthInitialCreatorType('individual_artist');
                  }
                  setAuthModalInitialMode('login');
                  setIsAuthModalOpen(true);
                }}
                onLogout={() => performUnifiedLogout(false)}
                onUpdateUser={(updatedUser) => {
                  setCurrentUser(updatedUser);
                  try {
                    localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
                  } catch {}
                }}
                onUpdateCreator={handleUpdateCreator}
                onSubmitBid={handleSubmitBid}
                onPostProgressUpdate={handlePostProgressUpdate}
                onDispatchOrder={handleDispatchOrder}
                onRegisterCreator={handleRegisterCreator}
                onOpenSettingsModal={handleOpenSettingsModal}
                onAcceptDirectRequest={handleAcceptDirectRequest}
                onDeclineDirectRequest={handleDeclineDirectRequest}
                onOpenSmsPushDrawer={() => setIsSmsDrawerOpen(true)}
                onOpenFounderStory={() => setActiveTab('philosophy')}
                onOpenReceivePaymentModal={() => setIsReceivePaymentModalOpen(true)}
                onUpdateRequest={(updatedReq) => {
                  setRequests((prev) =>
                    prev.some((r) => r.id === updatedReq.id)
                      ? prev.map((r) => (r.id === updatedReq.id ? { ...r, ...updatedReq } : r))
                      : [updatedReq, ...prev]
                  );
                }}
              />
            </PortalAccessBoundary>
          )}

          {activeTab === 'gallery' && (
            <GalleryExplorer
              creators={creators}
              currentUser={currentUser}
              isCustomerPortal={userRole !== 'creator'}
              onOpenAuthModal={() => setIsAuthModalOpen(true)}
              onOpenPostWithPreset={(title, category, desc) =>
                handleOpenPostModal({ title, category, description: desc })
              }
              onDirectGigBook={handleDirectGigBooking}
              onNavigateToOrders={(createdRequestId) => {
                setActiveTab('customer');
                setCustomerSubNavTab('orders');
                if (createdRequestId) setFocusRequestId(createdRequestId);
              }}
              onOpenChatWithCreator={(creatorId, creatorName, product) => {
                const activeSession = getActiveSession();
                const activeCustomerId = currentUser?.id || activeSession?.userId;
                if (!activeCustomerId) {
                  setAuthModalInitialMode('login');
                  setIsAuthModalOpen(true);
                  return;
                }
                const existingMatching = requests.find(
                  (r) =>
                    r.customerId === activeCustomerId &&
                    (r.currentAssignedCreatorId === creatorId ||
                      r.bids?.some((b) => b.creatorId === creatorId))
                );
                if (existingMatching) {
                  setFocusRequestId(existingMatching.id);
                  setActiveTab('customer');
                  setCustomerSubNavTab('orders');
                  return;
                }
                const matchedCreator = creators.find((c) => c.id === creatorId);
                const nowMs = Date.now();
                const reqId = `req-chat-${nowMs}`;
                const starterPrice = product?.price || matchedCreator?.startingPrice || 1500;
                const starterDays = product?.completionDays || 5;
                const starterBid: CreatorBid = {
                  id: `bid-chat-${nowMs}`,
                  requestId: reqId,
                  creatorId,
                  creatorType: matchedCreator?.creatorType || 'individual_artist',
                  businessName: matchedCreator?.businessName || creatorName,
                  creatorName: matchedCreator?.name || creatorName,
                  creatorEmail: matchedCreator?.email,
                  creatorCity: matchedCreator?.city || product?.creatorCity || 'India',
                  creatorState: matchedCreator?.state || product?.creatorState || '',
                  creatorRating: matchedCreator?.rating || product?.creatorRating || 5.0,
                  creatorReviewsCount: matchedCreator?.reviewsCount || product?.creatorReviewsCount || 0,
                  creatorBadge: matchedCreator?.badge || 'Verified Creator',
                  creatorAvatar: matchedCreator?.avatar || product?.creatorAvatar || '',
                  priceQuote: starterPrice,
                  completionDays: starterDays,
                  proposalNote: product
                    ? `Direct inquiry about "${product.title}"`
                    : `Direct inquiry with ${creatorName}`,
                  createdAt: new Date(nowMs).toISOString(),
                  matchedRadius: 'same_city'
                };
                const inquiryReq: CustomRequest = {
                  id: reqId,
                  customerId: activeCustomerId,
                  customerName: currentUser?.name || activeSession?.name || 'Valued Customer',
                  customerEmail: currentUser?.email || activeSession?.email,
                  customerCity: currentUser?.city || 'India',
                  customerState: currentUser?.state || '',
                  title: product ? `Custom Inquiry: ${product.title}` : `Custom Inquiry for ${creatorName}`,
                  category: (product?.category as Version1Category) || matchedCreator?.categories?.[0] || 'Handmade Crafts',
                  subCategory: 'Direct Studio Inquiry',
                  matchingRadiusStage: 'same_city',
                  escrowStatus: 'unfunded',
                  rawDescription: product
                    ? `Custom commission inquiry inspired by "${product.title}".`
                    : `Direct inquiry with ${creatorName}.`,
                  budgetMax: starterPrice,
                  deadlineDays: starterDays,
                  status: 'open',
                  currentAssignedCreatorId: creatorId,
                  currentAssignedCreatorName: matchedCreator?.businessName || creatorName,
                  currentAssignedCreatorType: matchedCreator?.creatorType || 'individual_artist',
                  bids: [starterBid],
                  createdAt: new Date(nowMs).toISOString()
                };
                void saveRequestToFirestore(inquiryReq);
                setRequests((prev) => [inquiryReq, ...prev]);
                setFocusRequestId(reqId);
                setActiveTab('customer');
                setCustomerSubNavTab('orders');
              }}
            />
          )}

          {activeTab === 'admin' && (
            <PortalAccessBoundary
              requiredRole={['FOUNDER', 'EMPLOYEE']}
              portalName="Staff Administration & Operations Dashboard"
              currentSession={getActiveSession()}
              currentUser={currentUser}
              allowGuestBrowse={false}
              onOpenLogin={() => {
                setIsAdminAuthModalOpen(true);
              }}
              onRedirectToAuthorizedPortal={(tab) => {
                setActiveTab(tab);
              }}
              onLogout={() => performUnifiedLogout(false)}
            >
              <InternalAdminDashboard
                onExitPortal={() => performUnifiedLogout(false)}
                initialUserEmail={adminSessionEmail || currentUser?.email || ''}
              />
            </PortalAccessBoundary>
          )}
        </main>
      </div>

      {/* Floating AI Matchmaker Trigger (Positioned cleanly above Mobile Bottom Nav without covering CTAs) */}
      <button
        onClick={() => setIsAiAssistantOpen(true)}
        className="fixed bottom-[76px] lg:bottom-6 right-3 sm:right-6 z-40 bg-teal-900 dark:bg-cyan-700 hover:bg-teal-800 dark:hover:bg-cyan-600 text-white p-2.5 sm:px-4 sm:py-2.5 rounded-full shadow-lg border border-white/20 flex items-center gap-2 transition-transform duration-150 hover:scale-105 active:scale-95 group cursor-pointer"
        title="NVIEL AI Matchmaker"
        aria-label="Open NVIEL AI Matchmaker"
      >
        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
        <span className="text-xs font-semibold hidden sm:inline text-white pr-0.5 whitespace-nowrap">
          NVIEL Assistant
        </span>
      </button>

      {/* Post Request Modal Wizard */}
      <PostRequestModal
        isOpen={isPostModalOpen}
        onClose={() => {
          setIsPostModalOpen(false);
          setPostModalPrefillData(null);
          setEditingRequest(null);
        }}
        onSubmitRequest={handleCreateRequest}
        editingRequest={editingRequest}
        onUpdateRequest={handleUpdateRequest}
        initialData={postModalPrefillData}
        currentUser={currentUser}
        onNavigateToRequest={(reqId) => {
          setIsPostModalOpen(false);
          setPostModalPrefillData(null);
          setEditingRequest(null);
          setActiveTab('customer');
          setCustomerSubNavTab('orders');
          setFocusRequestId(reqId || requests[0]?.id || null);
        }}
        onNavigateToGallery={() => {
          setIsPostModalOpen(false);
          setPostModalPrefillData(null);
          setEditingRequest(null);
          setActiveTab('customer');
          setCustomerSubNavTab('gallery');
        }}
      />

      {/* In-App Payment Checkout Modal */}
      <PaymentModal
        isOpen={Boolean(paymentTarget)}
        request={paymentTarget?.request || null}
        bid={paymentTarget?.bid || null}
        mode={paymentTarget?.mode || 'initial'}
        onClose={() => setPaymentTarget(null)}
        onConfirmPayment={handleConfirmPayment}
        onSettleBalanceSuccess={handleSettleBalanceSuccess}
      />

      {/* AI Assistant Drawer */}
      <AiAssistantDrawer
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        requests={requests}
        creators={creators}
        currentUser={currentUser}
        onRequestCreated={handleCreateRequest}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onOpenPostModal={(initialData) => {
          handleOpenPostModal(initialData);
        }}
        onOpenPaymentModal={(target) => setPaymentTarget(target)}
      />

      {/* Auth Modal (Login / Signup) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialRole={userRole === 'admin' ? 'customer' : userRole}
        initialCreatorType={authInitialCreatorType || currentCreator?.creatorType || 'individual_artist'}
        initialMode={authModalInitialMode}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={(user) => {
          const userWithId = {
            ...user,
            id: user.id || (user.email ? `user-${user.email.replace(/[^a-zA-Z0-9]/g, '')}` : `user-${Date.now()}`),
            city: user.city || 'Mumbai',
            creatorType: user.creatorType || authInitialCreatorType || 'individual_artist',
            businessName: user.businessName || (user.role === 'creator' && (user.creatorType || authInitialCreatorType) === 'small_business' ? `${user.name.split(' ')[0]}'s Workshop & Studio` : `${user.name.split(' ')[0]}'s Atelier`)
          };
          setCurrentUser(userWithId);
          setUserRole(user.role);
          if (user.role === 'creator') {
            setActiveTab('creator');
            
            const targetCreatorId = `creator-${userWithId.id}`;
            // Sync or create a distinct, isolated currentCreator matching this specific user
            const existingIndex = creators.findIndex(
              c => c.id === targetCreatorId ||
                   c.id === userWithId.id ||
                   (c.email && user.email && c.email.toLowerCase() === user.email.toLowerCase())
            );
            const userEmailKey = (user.email || '').toLowerCase().trim();
            let savedGigsForUser: CreatorGig[] = [];
            let savedAcceptingForUser: boolean | undefined = undefined;
            if (userEmailKey) {
              try {
                const rawG = localStorage.getItem(`nviel_creator_gigs_${userEmailKey}`);
                if (rawG) {
                  const parsedG = JSON.parse(rawG);
                  if (Array.isArray(parsedG) && parsedG.length > 0) savedGigsForUser = parsedG;
                }
                const rawAcc = localStorage.getItem(`nviel_creator_accepting_${userEmailKey}`);
                if (rawAcc !== null) savedAcceptingForUser = rawAcc === 'true';
              } catch {}
            }
            if (savedGigsForUser.length === 0) {
              try {
                const rawGId = localStorage.getItem(`nviel_creator_gigs_${targetCreatorId}`);
                if (rawGId) {
                  const parsedG = JSON.parse(rawGId);
                  if (Array.isArray(parsedG) && parsedG.length > 0) savedGigsForUser = parsedG;
                }
              } catch {}
            }

            if (existingIndex >= 0) {
              const existing = creators[existingIndex];
              const updatedExisting: CreatorProfile = {
                ...existing,
                id: targetCreatorId,
                email: user.email || existing.email,
                name: user.name || existing.name,
                creatorType: user.creatorType || authInitialCreatorType || existing.creatorType || 'individual_artist',
                businessName: userWithId.businessName || existing.businessName,
                avatar: user.avatar || existing.avatar,
                gigs: savedGigsForUser.length > 0 ? savedGigsForUser : (existing.gigs || []),
                isAcceptingRequests: savedAcceptingForUser !== undefined ? savedAcceptingForUser : (existing.isAcceptingRequests ?? true)
              };
              setCurrentCreator(updatedExisting);
              try {
                localStorage.setItem('nviel_current_creator', JSON.stringify(updatedExisting));
              } catch {}
              saveCreatorToFirestore(updatedExisting);
            } else {
              // Create a brand new, strictly isolated Creator Profile for this newly authenticated creator
              const isSmallBiz = (user.creatorType || authInitialCreatorType) === 'small_business';
              const freshCreator: CreatorProfile = {
                id: targetCreatorId,
                name: user.name,
                email: user.email,
                businessName: isSmallBiz ? `${user.name.split(' ')[0]}'s Custom Works Ltd` : `${user.name.split(' ')[0]}'s Handcrafted Studio`,
                creatorType: user.creatorType || authInitialCreatorType || 'individual_artist',
                city: userWithId.city,
                state: '',
                country: 'India',
                internationalShipping: true,
                skillCategory: isSmallBiz ? 'Bespoke Small Business Manufacturing & Apparel' : 'Custom Handcrafts & Fine Art',
                categories: ['Personalized Clothing', 'Wall Art', 'Handmade Crafts'],
                rating: 5.0,
                reviewsCount: 0,
                completedOrders: 0,
                badge: isSmallBiz ? 'Verified Small Business Workshop' : 'Verified Individual Artisan',
                verified: true,
                bio: isSmallBiz 
                  ? `Registered boutique workshop & custom design studio${userWithId.city ? ` in ${userWithId.city}` : ''}. Equipped for bespoke single units and small batches.`
                  : `Passionate independent artisan specializing in personalized creations and handcrafted physical goods${userWithId.city ? ` in ${userWithId.city}` : ''}.`,
                avatar: user.avatar || '',
                skills: ['Custom Clothing', 'Resin & Art', 'Bespoke Goods'],
                estMonthlyEarning: '₹0 (New Studio)',
                gigs: savedGigsForUser,
                isAcceptingRequests: savedAcceptingForUser !== undefined ? savedAcceptingForUser : true,
                portfolio: [],
                reviews: []
              };
              setCurrentCreator(freshCreator);
              try {
                localStorage.setItem('nviel_current_creator', JSON.stringify(freshCreator));
              } catch {}
              saveCreatorToFirestore(freshCreator);
            }
          } else {
            setActiveTab('customer');
          }

          // Trigger one-time persistent welcome experience for genuinely new / unwelcomed users
          const storageKey = `nviel_welcome_dismissed_${userWithId.id || userWithId.phone || ''}`;
          const isDismissed = localStorage.getItem(storageKey);
          if ((user.isNewUser || !user.welcomeShown) && !isDismissed) {
            setWelcomeModalUser(userWithId);
          }
        }}
      />

      {/* One-Time New Account Welcome Modal */}
      <WelcomeModal
        isOpen={!!welcomeModalUser}
        role={welcomeModalUser?.role || 'customer'}
        creatorType={welcomeModalUser?.creatorType || 'individual_artist'}
        userName={welcomeModalUser?.name}
        userId={welcomeModalUser?.id}
        userPhone={welcomeModalUser?.phone}
        onProceed={() => {
          if (welcomeModalUser) {
            if (welcomeModalUser.role === 'creator') {
              setActiveTab('creator');
            } else {
              setActiveTab('customer');
            }
          }
          setWelcomeModalUser(null);
        }}
      />

      {/* Profile Settings, Bank Account Options & Aadhaar Verification Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        userRole={userRole}
        currentUser={currentUser}
        currentCreator={currentCreator}
        initialTab={settingsModalTab}
        onClose={() => setIsSettingsModalOpen(false)}
        onLogout={performUnifiedLogout}
        onSaveProfile={handleSaveProfile}
        onSaveBankDetails={handleSaveBankDetails}
        onVerifyAadhaar={handleVerifyAadhaar}
      />

      {/* Security & Data Encryption Shield Modal */}
      <SecurityShieldModal
        isOpen={isSecurityShieldOpen}
        onClose={() => setIsSecurityShieldOpen(false)}
      />

      {/* Play Store, App Store & PWA Update Manager Modal */}
      <UpdateManagerModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        onNotificationAdded={(notif) => {
          const newNotif = {
            id: `notif-${Date.now()}`,
            title: notif.title,
            message: notif.message,
            timestamp: new Date().toISOString(),
            read: false,
            recipientRole: 'all' as const,
            type: notif.type
          };
          pushNotificationToFirestore(newNotif as AppNotification);
        }}
      />

      {/* Exit & Logout Confirmation Modal */}
      <ExitConfirmationModal
        isOpen={isExitModalOpen}
        onClose={() => setIsExitModalOpen(false)}
        onConfirmExit={performUnifiedLogout}
        userRole={userRole}
        creatorType={currentCreator?.creatorType}
        userName={currentUser?.name || currentCreator?.name || 'Member'}
        businessName={currentCreator?.businessName}
      />

      {/* Real-time SMS & Push Dispatch Notification Console */}
      <SmsPushDrawer
        isOpen={isSmsDrawerOpen}
        onClose={() => setIsSmsDrawerOpen(false)}
        language={language}
        userRole={userRole}
        currentUserName={currentUser?.name || currentCreator?.name || 'Member'}
      />

      {/* Admin Financial Ledger, 5% Platform Fee & Settlement Portal */}
      <AdminFinancialLedgerModal
        isOpen={isAdminFinancialsOpen}
        onClose={() => setIsAdminFinancialsOpen(false)}
      />

      {/* Admin Authentication & Role Selection Portal (Founder vs Admin/Employee) */}
      <AdminPortalAuthModal
        isOpen={isAdminAuthModalOpen}
        onClose={() => setIsAdminAuthModalOpen(false)}
        onSelectRoleLogin={(role, email) => {
          const sess = getActiveSession();
          const resolvedEmail = email || sess?.email || '';
          setAdminSessionEmail(resolvedEmail);
          if (sess) {
            setCurrentUser({
              id: sess.userId,
              name: sess.name || (role === 'FOUNDER' ? 'Vikash Gupt' : 'Staff Member'),
              email: resolvedEmail,
              role: 'admin',
              city: ''
            });
            setUserRole('admin');
          }
          setActiveTab('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Cross-Role Isolated Portal Switcher Modal */}
      <SwitchPortalModal
        isOpen={isSwitchPortalOpen}
        onClose={() => setIsSwitchPortalOpen(false)}
        currentSession={getActiveSession()}
        onLogout={performUnifiedLogout}
        onOpenLoginModal={(targetRole) => {
          setIsSwitchPortalOpen(false);
          if (targetRole === 'FOUNDER' || targetRole === 'EMPLOYEE') {
            setIsAdminAuthModalOpen(true);
          } else {
            if (targetRole === 'CUSTOMER') setUserRole('customer');
            if (targetRole === 'INDIVIDUAL_CREATOR' || targetRole === 'SMALL_BUSINESS') {
              setUserRole('creator');
              setAuthInitialCreatorType(targetRole === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist');
            }
            setAuthModalInitialMode('login');
            setIsAuthModalOpen(true);
          }
        }}
        onNavigateToTab={(tab) => {
          setIsSwitchPortalOpen(false);
          setActiveTab(tab);
          if (tab === 'customer') setUserRole('customer');
          if (tab === 'creator') setUserRole('creator');
          if (tab === 'admin') {
            const sess = getActiveSession();
            setAdminSessionEmail(sess?.email || '');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Real Account Setup & Payment Reception Portal */}
      <ReceivePaymentModal
        isOpen={isReceivePaymentModalOpen}
        onClose={() => setIsReceivePaymentModalOpen(false)}
        userRole={userRole}
        isFounder={Boolean(
          (currentUser?.email && currentUser.email.trim().toLowerCase() === 'guptvikash17@gmail.com' && getActiveSessionRole() === 'FOUNDER') ||
          (getActiveSessionRole() === 'FOUNDER' && (getActiveSession()?.email || '').trim().toLowerCase() === 'guptvikash17@gmail.com')
        )}
        onAccountSaved={(accountData: ReceivingAccountData) => {
          // Sync saved account data with state
          if (currentCreator) {
            setCurrentCreator({
              ...currentCreator,
              bankAccount: {
                accountHolder: accountData.accountHolder,
                bankName: accountData.bankName,
                accountNumber: accountData.accountNumber,
                ifscCode: accountData.ifscCode,
                upiId: accountData.upiId,
                accountType: accountData.accountType,
                isVerified: true
              }
            });
          }
        }}
      />

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-cyan-500/20 bg-white dark:bg-[#070D1E] py-10 mt-14 text-slate-500 dark:text-slate-400 text-xs transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-4">
          <div className="flex items-center justify-center">
            <NvielLogo size="md" variant="full" />
          </div>
          <p className="font-serif italic text-sm text-slate-700 dark:text-slate-200 max-w-md mx-auto">
            "If you can imagine it, someone on NVIEL can craft it."
          </p>
          
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-xs">
            <button
              onClick={() => {
                setActiveTab('philosophy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'संस्थापक कहानी' : "Founder's Story & Philosophy"}</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <button
              onClick={() => {
                setActiveTab('gallery');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-semibold text-teal-800 dark:text-cyan-400 hover:underline cursor-pointer"
            >
              {language === 'hi' ? 'कला दीर्घा' : 'Creations Gallery'}
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <a
              href="/?policy=privacy"
              className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:underline"
            >
              {language === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
            </a>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <a
              href="/?policy=terms"
              className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:underline"
            >
              {language === 'hi' ? 'सेवा की शर्तें' : 'Terms of Service'}
            </a>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <button
              onClick={() => {
                setIsAdminAuthModalOpen(true);
              }}
              className="font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-300 hover:underline cursor-pointer"
            >
              {language === 'hi' ? 'एडमिन पोर्टल' : 'Admin Portal'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <span>Personalized Clothing</span>
            <span aria-hidden="true">·</span>
            <span>Phone Cases</span>
            <span aria-hidden="true">·</span>
            <span>Wall Art</span>
            <span aria-hidden="true">·</span>
            <span>Sketches &amp; Portraits</span>
            <span aria-hidden="true">·</span>
            <span>Resin Art</span>
            <span aria-hidden="true">·</span>
            <span>Handmade Crafts</span>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 pt-1">
            © {new Date().getFullYear()} NVIEL Inc. Global Custom Commerce &amp; Escrow Platform.
          </p>
        </div>
      </footer>

      {/* Dedicated iOS & Android Native-Style Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        customerNavTab={customerSubNavTab}
        onSelectCustomerNavTab={setCustomerSubNavTab}
        creatorNavTab={creatorSubNavTab}
        onSelectCreatorNavTab={setCreatorSubNavTab}
        userRole={userRole}
        setUserRole={setUserRole}
        onOpenPostRequestModal={() => handleOpenPostModal()}
        onOpenAiAssistant={() => setIsAiAssistantOpen(true)}
        openRequestsCount={currentUser ? requests.filter((r) => r.status === 'open' && ((r.customerId && r.customerId === currentUser.id) || (r.customerEmail && currentUser.email && r.customerEmail.toLowerCase() === currentUser.email.toLowerCase()))).length : 0}
        currentUser={currentUser}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onOpenSettingsModal={handleOpenSettingsModal}
      />

      {/* Global Real-Time Offline Detection Popup */}
      <OfflineStatusModal />
      <AppDialogHost />
    </div>
  );
}

