import React, { useState, useEffect } from 'react';
import { CustomRequest, CreatorProfile, Version1Category, RadiusStage, CreatorType, PortfolioItem, CreatorReview, CreatorBid } from '../types';
import { CreatorGigManager } from './CreatorGigManager';
import { CreatorPerformanceDashboard } from './CreatorPerformanceDashboard';
import { CreatorPaymentsDashboard } from './CreatorPaymentsDashboard';
import { OrderTrackingModal } from './OrderTrackingModal';
import { DirectChatModal } from './DirectChatModal';
import { IncomingRequestModal } from './IncomingRequestModal';
import { InvoiceModal } from './InvoiceModal';
import { OnboardingFeePayment } from './OnboardingFeePayment';
import { RealtimeOnboardingPaymentModal } from './RealtimeOnboardingPaymentModal';
import { getCreatorOnboardingAndMaintenanceStatus, completeFirstTimeOnboarding } from '../utils/maintenanceManager';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { formatDisplayDate } from '../utils/dateFormat';
import { useBackButton } from '../utils/useBackButton';
import { useFounderPhoto, DEFAULT_FOUNDER_IMAGE, PUBLIC_FOUNDER_IMAGE_URL, BACKUP_FOUNDER_IMAGE, DEFAULT_USER_AVATAR } from '../utils/founderPhotoManager';
import { AadhaarPanVerifier } from './AadhaarPanVerifier';
import { getActiveSessionToken, changePasswordBackend } from '../lib/sessionManager';
import { getPlatformCommissionRate, calculateCommissionBreakdown } from '../utils/commission';
import { calculateGeodesicDistanceKm, evaluateCreatorForRequest, isIndiaCountry } from '../utils/dispatcher';
import { resolveRealHardwareLocation, sanitizeLocationPair } from '../utils/geolocation';
import { appToast, appConfirm } from '../utils/appDialogs';
import { fetchGalleryProductsSync, saveGalleryProductSync, deleteGalleryProductSync } from '../lib/firestoreRequests';
import { getDeliveryStatusMeta } from '../utils/logisticsDispatcher';
import {
  Wrench,
  DollarSign,
  MapPin,
  Clock,
  Send,
  PlusCircle,
  ShieldCheck,
  Award,
  Sparkles,
  CheckCircle2,
  Upload,
  UserCheck,
  Settings,
  TrendingUp,
  SlidersHorizontal,
  Building,
  User,
  ArrowRightLeft,
  Banknote,
  Star,
  Heart,
  MessageSquare,
  ThumbsUp,
  Briefcase,
  Layers,
  Check,
  Eye,
  Camera,
  Zap,
  Edit3,
  Instagram,
  Globe,
  PhoneCall,
  Truck,
  Tag,
  Building2,
  Smartphone,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  FileText,
  Calendar,
  AlertCircle,
  XCircle,
  Radio,
  Bell,
  BookOpen,
  ArrowRight,
  Search,
  CheckCircle,
  ChevronRight,
  LogOut,
  Lock,
  HelpCircle,
  Navigation,
  LogIn,
  Store,
  Palette
} from 'lucide-react';
import { GallerySellerPlanModal } from './GallerySellerPlanModal';
import {
  getGallerySubscription,
  checkPostingEligibility,
  recordProductListing,
  GALLERY_PASS_DAYS,
  GALLERY_FREE_TRIAL_MAX_PRODUCTS
} from '../utils/gallerySubscription';
import { GallerySellerSubscription, GalleryProduct } from '../types';

interface CreatorHubProps {
  requests: CustomRequest[];
  creators: CreatorProfile[];
  currentCreator: CreatorProfile;
  currentUser?: any;
  activeHubTab?: 'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account';
  onSelectHubTab?: (tab: 'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account') => void;
  onOpenLogin?: (role?: 'INDIVIDUAL_CREATOR' | 'SMALL_BUSINESS') => void;
  onLogout?: () => void;
  onUpdateUser?: (updatedUser: any) => void;
  onUpdateCreator?: (updatedCreator: CreatorProfile) => void;
  onSubmitBid: (requestId: string, bidData: { priceQuote: number; completionDays: number; proposalNote: string; sampleWorkImage?: string }) => void;
  onPostProgressUpdate: (requestId: string, note: string, photoUrl?: string, newStatus?: 'in_production' | 'shipped') => void;
  onDispatchOrder?: (requestId: string, logisticsData: NonNullable<CustomRequest['deliveryLogistics']>) => void;
  onRegisterCreator: (newCreator: Omit<CreatorProfile, 'id' | 'completedOrders' | 'rating' | 'reviewsCount'>) => void;
  onOpenSettingsModal?: (tab?: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security') => void;
  onAcceptDirectRequest?: (updatedRequest: CustomRequest, newBid: CreatorBid) => void;
  onDeclineDirectRequest?: (updatedRequest: CustomRequest, nextCreator?: CreatorProfile) => void;
  onOpenSmsPushDrawer?: () => void;
  onOpenFounderStory?: () => void;
  onOpenReceivePaymentModal?: () => void;
  onUpdateRequest?: (updatedReq: CustomRequest) => void;
}

export const CreatorHub: React.FC<CreatorHubProps> = ({
  requests,
  creators,
  currentCreator,
  currentUser,
  activeHubTab,
  onSelectHubTab,
  onOpenLogin,
  onLogout,
  onUpdateUser,
  onUpdateCreator,
  onSubmitBid,
  onPostProgressUpdate,
  onDispatchOrder,
  onRegisterCreator,
  onOpenSettingsModal,
  onAcceptDirectRequest,
  onDeclineDirectRequest,
  onOpenSmsPushDrawer,
  onOpenFounderStory,
  onOpenReceivePaymentModal,
  onUpdateRequest,
}) => {
  const { language, forceSetLanguage, t } = useLanguage();
  const isHi = language === 'hi';
  const [successMessage, setSuccessMessage] = useState('');
  const { photo: founderPhoto } = useFounderPhoto();

  // Primary Workspace Navigation Tabs
  // 1. studio (Overview, Greeting, Business Metrics, Action Feed)
  // 2. gallery (Art Gallery Seller Pass, 100-Day Listing / 10-Day Free Trial, My Ready-Made Artworks)
  // 3. gigs (Product & Service Capabilities Offerings, Create Gig 8-Step Wizard, Customer Preview)
  // 4. bookings (Confirmed & Upcoming Work Management, Booking Lifecycle Workspace Drawer)
  // 5. messages (Direct Customer Communications Workspace)
  // 6. account (Identity Banner, Log Out, ID Verification, Portfolio Showcase, Craftsmanship Story, Financials)
  const [internalHubTab, setInternalHubTab] = useState<'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account'>('studio');
  const hubTab = activeHubTab || internalHubTab;

  const setHubTab = (tab: 'studio' | 'gallery' | 'gigs' | 'bookings' | 'messages' | 'account') => {
    setInternalHubTab(tab);
    if (onSelectHubTab) onSelectHubTab(tab);
  };
  
  const isCreatorLoggedIn = Boolean(currentUser && currentUser.role === 'creator');
  const isGuest = !isCreatorLoggedIn;

  const [trackingRequest, setTrackingRequest] = useState<CustomRequest | null>(null);
  const [selectedInvoiceReq, setSelectedInvoiceReq] = useState<CustomRequest | null>(null);
  const [chatTarget, setChatTarget] = useState<{ request: CustomRequest; bid: CreatorBid } | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState<string>(currentCreator.id);
  const [workSubTab, setWorkSubTab] = useState<'all' | 'active' | 'proposals' | 'completed'>('all');
  const [portfolioSubTab, setPortfolioSubTab] = useState<'projects' | 'reviews' | 'tools'>('projects');
  
  // Gigs Wizard & Preview State
  const [showCreateGigModal, setShowCreateGigModal] = useState(false);
  const [createGigStep, setCreateGigStep] = useState<number>(1);
  const [gigTitle, setGigTitle] = useState('');
  const [gigCategory, setGigCategory] = useState<Version1Category>('Handmade Crafts');
  const [gigSubCategory, setGigSubCategory] = useState('');
  const [gigDescription, setGigDescription] = useState('');
  const [gigCoverImage, setGigCoverImage] = useState('');
  const [gigBasePrice, setGigBasePrice] = useState<number>(1500);
  const [gigRushPrice, setGigRushPrice] = useState<number>(500);
  const [gigDeliveryDays, setGigDeliveryDays] = useState<number>(7);
  const [gigCustomColors, setGigCustomColors] = useState('Tan Leather, Espresso, Black, Crimson');
  const [gigCustomSizes, setGigCustomSizes] = useState('Standard, Medium, Large, Custom Specs');
  const [gigCustomMaterials, setGigCustomMaterials] = useState('Full-grain Veg-tan Leather, Solid Brass Hardware');
  const [gigsFilter, setGigsFilter] = useState<'all' | 'published' | 'draft' | 'paused'>('all');

  // Customer-Facing Gig Preview Modal State
  const [previewGig, setPreviewGig] = useState<any | null>(null);

  // Booking Workspace Drawer / Modal State
  const [selectedBookingWorkspace, setSelectedBookingWorkspace] = useState<CustomRequest | null>(null);

  // Account Center Sub-Section State
  const [accountSubSection, setAccountSubSection] = useState<'profile' | 'identity' | 'portfolio' | 'story' | 'financials' | 'notifications'>('profile');

  // New production-grade Account/Settings Workspace states
  const [activeAccountSection, setActiveAccountSection] = useState<'profile' | 'business' | 'kyc' | 'finances' | 'history' | 'withdraw' | 'payouts' | 'security' | 'notifications' | 'language' | 'support'>('profile');
  
  // KYC State
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarVerified, setAadhaarVerified] = useState(false);
  const [panNumber, setPanNumber] = useState('');
  const [panVerified, setPanVerified] = useState(false);

  // Finances & Withdrawal State
  const [availableBalance, setAvailableBalance] = useState(0);
  const [withdrawnBalance, setWithdrawnBalance] = useState(0);
  const [showRealtimePaymentModal, setShowRealtimePaymentModal] = useState<boolean>(false);
  const [showGalleryPlanModal, setShowGalleryPlanModal] = useState<boolean>(false);
  const [gallerySub, setGallerySub] = useState<GallerySellerSubscription>(() =>
    getGallerySubscription(
      currentCreator?.id || currentUser?.id,
      currentCreator?.name || currentUser?.businessName || currentUser?.name,
      currentCreator?.creatorType === 'small_business' ? 'small_business_studio' : 'individual_artist'
    )
  );

  // Sync Gallery Subscription across updates
  useEffect(() => {
    const handleSubUpdated = (e: any) => {
      if (e?.detail) {
        setGallerySub(e.detail);
      } else {
        setGallerySub(
          getGallerySubscription(
            currentCreator?.id || currentUser?.id,
            currentCreator?.name || currentUser?.businessName || currentUser?.name,
            currentCreator?.creatorType === 'small_business' ? 'small_business_studio' : 'individual_artist'
          )
        );
      }
    };
    window.addEventListener('nviel_gallery_sub_updated', handleSubUpdated);
    return () => window.removeEventListener('nviel_gallery_sub_updated', handleSubUpdated);
  }, [currentCreator, currentUser]);

  // Creator Art Gallery Listing State & Handlers
  const [showPostArtModal, setShowPostArtModal] = useState<boolean>(false);
  const [newArtTitle, setNewArtTitle] = useState<string>('');
  const [newArtCategory, setNewArtCategory] = useState<Version1Category>('Wall Art');
  const [newArtPrice, setNewArtPrice] = useState<string>('1500');
  const [newArtDays, setNewArtDays] = useState<string>('4');
  const [newArtImageUrl, setNewArtImageUrl] = useState<string>('');
  const [newArtDescription, setNewArtDescription] = useState<string>('');
  const [newArtMaterials, setNewArtMaterials] = useState<string>('');
  const [newArtDimensions, setNewArtDimensions] = useState<string>('');

  const handleOpenPostArtwork = () => {
    const sub = getGallerySubscription(
      currentCreator?.id || currentUser?.id,
      currentCreator?.name || currentUser?.businessName || currentUser?.name,
      currentCreator?.creatorType === 'small_business' ? 'small_business_studio' : 'individual_artist'
    );
    setGallerySub(sub);
    const eligibility = checkPostingEligibility(sub);
    if (eligibility.canPost) {
      setShowPostArtModal(true);
    } else {
      setShowGalleryPlanModal(true);
    }
  };

  const handlePostArtworkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentSub = getGallerySubscription(
      currentCreator?.id || currentUser?.id,
      currentCreator?.name || currentUser?.businessName || currentUser?.name,
      currentCreator?.creatorType === 'small_business' ? 'small_business_studio' : 'individual_artist'
    );
    const eligibility = checkPostingEligibility(currentSub);
    if (!eligibility.canPost) {
      setShowPostArtModal(false);
      setShowGalleryPlanModal(true);
      return;
    }

    if (!newArtTitle.trim() || !newArtImageUrl.trim()) {
      appToast.error(isHi ? 'कृपया कलाकृति का नाम और फोटो जोड़ें।' : 'Please provide artwork title and photo URL.');
      return;
    }

    const priceNum = parseInt(newArtPrice, 10) || 1000;
    const daysNum = parseInt(newArtDays, 10) || 4;
    const activeCreatorName = currentCreator?.name || currentUser?.businessName || currentUser?.name || 'Verified Artisan';
    const activeCreatorCity = currentCreator?.city || currentUser?.city || '';
    const activeCreatorId = currentCreator?.id || currentUser?.id || `creator-${Date.now()}`;

    const newProduct: GalleryProduct = {
      id: `gallery-art-${Date.now()}`,
      title: newArtTitle.trim(),
      category: newArtCategory,
      creatorId: activeCreatorId,
      creatorName: activeCreatorName,
      creatorCity: activeCreatorCity,
      creatorState: currentCreator?.state || currentUser?.state || '',
      creatorAvatar: currentCreator?.avatar || currentUser?.avatar || '',
      creatorRating: 4.95,
      creatorReviewsCount: 18,
      description: newArtDescription.trim() || `Handcrafted original piece listed directly by ${activeCreatorName}.`,
      customerStory: `Created by ${activeCreatorName} with custom dimensions and premium finish. Available for immediate purchase with 100% Escrow Protection.`,
      imageUrl: newArtImageUrl.trim(),
      price: priceNum,
      likes: 1,
      completionDays: daysNum,
      materials: newArtMaterials ? newArtMaterials.split(',').map((s) => s.trim()).filter(Boolean) : ['Artisan Quality Materials'],
      dimensions: newArtDimensions.trim() || 'Custom Fit',
      inStock: true,
      isCreatorOriginal: true,
      postedAt: new Date().toISOString()
    };

    try {
      const stored = JSON.parse(localStorage.getItem('nviel_gallery_items') || '[]');
      localStorage.setItem('nviel_gallery_items', JSON.stringify([newProduct, ...stored]));
      window.dispatchEvent(new Event('nviel_gallery_updated'));
    } catch (err) {
      console.warn('Error saving new gallery item:', err);
    }
    void saveGalleryProductSync(newProduct);

    const updatedSub = recordProductListing(currentCreator?.id || currentUser?.id);
    setGallerySub(updatedSub);

    setNewArtTitle('');
    setNewArtImageUrl('');
    setNewArtDescription('');
    setNewArtMaterials('');
    setNewArtDimensions('');
    setShowPostArtModal(false);

    setSuccessMessage(
      isHi
        ? 'कलाकृति न्वील आर्ट गैलरी में प्रकाशित हो गई है! ग्राहक अब इसे 100% एस्क्रो सुरक्षा के साथ सीधे खरीद सकते हैं।'
        : 'Artwork published to Nviel Art Gallery! Customers can now purchase directly with 100% Escrow Protection.'
    );
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  // Creator Gallery Items (stored & synced)
  const [creatorGalleryItems, setCreatorGalleryItems] = useState<GalleryProduct[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('nviel_gallery_items') || '[]');
      const activeId = currentCreator?.id || currentUser?.id;
      const activeName = (currentCreator?.name || currentUser?.businessName || currentUser?.name || '').toLowerCase();
      if (Array.isArray(stored)) {
        return stored.filter((item: GalleryProduct) => 
          (activeId && item.creatorId === activeId) || 
          (activeName && item.creatorName && item.creatorName.toLowerCase().includes(activeName))
        );
      }
    } catch (e) {
      console.warn('Error loading creator gallery items:', e);
    }
    return [];
  });

  useEffect(() => {
    const filterMine = (list: GalleryProduct[]) => {
      const activeId = currentCreator?.id || currentUser?.id;
      const activeName = (currentCreator?.name || currentUser?.businessName || currentUser?.name || '').toLowerCase();
      return list.filter((item: GalleryProduct) =>
        (activeId && item.creatorId === activeId) ||
        (activeName && item.creatorName && item.creatorName.toLowerCase().includes(activeName))
      );
    };

    const handleGallerySync = () => {
      try {
        const stored = JSON.parse(localStorage.getItem('nviel_gallery_items') || '[]');
        if (Array.isArray(stored)) {
          setCreatorGalleryItems(filterMine(stored));
        }
      } catch (e) {
        console.warn('Error syncing creator gallery items:', e);
      }
    };

    void fetchGalleryProductsSync().then((serverItems) => {
      if (Array.isArray(serverItems) && serverItems.length > 0) {
        try {
          localStorage.setItem('nviel_gallery_items', JSON.stringify(serverItems));
        } catch {}
        setCreatorGalleryItems(filterMine(serverItems));
      }
    });

    window.addEventListener('nviel_gallery_updated', handleGallerySync);
    return () => window.removeEventListener('nviel_gallery_updated', handleGallerySync);
  }, [currentCreator, currentUser]);

  const handleDeleteGalleryItem = async (itemId: string) => {
    const confirmed = await appConfirm({
      title: isHi ? 'उत्पाद हटाएं?' : 'Remove Product?',
      message: isHi ? 'क्या आप वाकई इस उत्पाद को गैलरी से हटाना चाहते हैं?' : 'Are you sure you want to remove this product from the Art Gallery?',
      confirmLabel: isHi ? 'हटाएं' : 'Remove',
      cancelLabel: isHi ? 'रद्द करें' : 'Cancel',
      tone: 'danger'
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteGalleryProductSync(itemId);
      const stored = JSON.parse(localStorage.getItem('nviel_gallery_items') || '[]');
      const updated = stored.filter((item: GalleryProduct) => item.id !== itemId);
      localStorage.setItem('nviel_gallery_items', JSON.stringify(updated));
      window.dispatchEvent(new Event('nviel_gallery_updated'));
      setSuccessMessage(isHi ? 'उत्पाद गैलरी से हटा दिया गया है।' : 'Product removed from Art Gallery.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (e) {
      console.warn('Error deleting gallery item:', e);
    }
  };
  const [escrowBalance, setEscrowBalance] = useState(0);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'bank' | 'upi'>('upi');
  const [withdrawBankName, setWithdrawBankName] = useState('');
  const [withdrawAccountNum, setWithdrawAccountNum] = useState('');
  const [withdrawIfscCode, setWithdrawIfscCode] = useState('');
  const [withdrawUpiAddress, setWithdrawUpiAddress] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [withdrawSuccess, setWithdrawSuccess] = useState('');
  const [isWithdrawProcessing, setIsWithdrawProcessing] = useState(false);

  // Local ledger additions for withdrawals and order earnings
  const [customTransactions, setCustomTransactions] = useState<any[]>([]);

  // Payout configuration
  const [payoutBankHolder, setPayoutBankHolder] = useState('');
  const [payoutBankName, setPayoutBankName] = useState('');
  const [payoutAccountNum, setPayoutAccountNum] = useState('');
  const [payoutIfscCode, setPayoutIfscCode] = useState('');
  const [payoutUpiAddress, setPayoutUpiAddress] = useState('');
  const [payoutConfigSaved, setPayoutConfigSaved] = useState(false);

  // Profile update form state
  const [profileName, setProfileName] = useState(currentCreator.name || '');
  const [profileBio, setProfileBio] = useState(currentCreator.bio || '');
  const [profileCity, setProfileCity] = useState(currentCreator.city || '');
  const [profileState, setProfileState] = useState(currentCreator.state || '');
  const [profileStartingPrice, setProfileStartingPrice] = useState(currentCreator.startingPrice || 499);
  const [profileTurnaround, setProfileTurnaround] = useState(currentCreator.turnaroundDays || '3 - 7 Days');
  const [profileShipping, setProfileShipping] = useState(currentCreator.shippingScope || 'Pan-India Express');
  const [profileEmail, setProfileEmail] = useState(currentUser?.email || currentCreator.email || '');

  // 100% Geographically Coherent Real-World Location
  const effectiveLocation = React.useMemo(() => {
    return sanitizeLocationPair(
      currentCreator.city,
      currentCreator.state,
      currentCreator.latitude,
      currentCreator.longitude
    );
  }, [currentCreator.city, currentCreator.state, currentCreator.latitude, currentCreator.longitude]);

  // Automatically repair any legacy or conflicting city/state combinations (e.g. "Mumbai, Bihar")
  useEffect(() => {
    if (
      currentCreator.id &&
      (currentCreator.city !== effectiveLocation.city || currentCreator.state !== effectiveLocation.state)
    ) {
      const repairedCreator: CreatorProfile = {
        ...currentCreator,
        city: effectiveLocation.city,
        state: effectiveLocation.state,
        pincode: currentCreator.pincode || effectiveLocation.pincode || ''
      };
      if (onUpdateCreator) {
        onUpdateCreator(repairedCreator);
      }
      if (onUpdateUser && currentUser) {
        onUpdateUser({
          ...currentUser,
          city: effectiveLocation.city,
          state: effectiveLocation.state,
          pincode: currentUser.pincode || effectiveLocation.pincode || ''
        });
      }
      try {
        localStorage.setItem('nviel_current_creator', JSON.stringify(repairedCreator));
      } catch {}
    }
  }, [currentCreator, effectiveLocation, onUpdateCreator, onUpdateUser, currentUser]);

  // Business update form state
  const [businessName, setBusinessName] = useState(currentCreator.businessName || '');
  const [businessAddress, setBusinessAddress] = useState(currentCreator.workshopAddress || '');
  const [businessUdyam, setBusinessUdyam] = useState('');
  const [businessSaved, setBusinessSaved] = useState(false);

  // Real-Time Hardware GPS Location State
  const [isDetectingCreatorGps, setIsDetectingCreatorGps] = useState(false);
  const [creatorGpsMessage, setCreatorGpsMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    coords?: { lat: number; lng: number; accuracy?: number };
  } | null>(null);

  const handleSetRealtimeGpsLocation = () => {
    if (!navigator.geolocation) {
      setCreatorGpsMessage({
        type: 'error',
        text: 'Hardware GPS is not supported in this browser or device.'
      });
      return;
    }

    setIsDetectingCreatorGps(true);
    setCreatorGpsMessage({
      type: 'info',
      text: '🛰️ Connecting to device GPS satellites and triangulating workshop coordinates...'
    });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);

        try {
          const resolved = await resolveRealHardwareLocation(userLat, userLng, accuracy);
          const detectedCity = resolved.city;
          const detectedState = resolved.state;
          const detectedPincode = resolved.pincode;
          const workshopAddr = resolved.fullAddress || `${detectedCity}, ${detectedState} - ${detectedPincode}`;

          // Sync local input fields
          setProfileCity(detectedCity);
          setProfileState(detectedState);
          setBusinessAddress(workshopAddr);

          // Build updated creator profile with 100% verified authentic city and state
          const updatedCreator: CreatorProfile = {
            ...currentCreator,
            city: detectedCity,
            state: detectedState,
            pincode: detectedPincode,
            workshopAddress: workshopAddr,
            latitude: userLat,
            longitude: userLng,
            isLiveGpsVerified: true,
            gpsAccuracy: accuracy,
            locationUpdatedAt: Date.now()
          };

          // Notify parent state handlers
          if (onUpdateCreator) {
            onUpdateCreator(updatedCreator);
          }
          if (onUpdateUser && currentUser) {
            onUpdateUser({
              ...currentUser,
              city: detectedCity,
              state: detectedState,
              pincode: detectedPincode,
              latitude: userLat,
              longitude: userLng,
              isLiveGpsVerified: true,
              gpsAccuracy: accuracy,
              locationUpdatedAt: Date.now()
            });
          }

          try {
            localStorage.setItem('nviel_current_creator', JSON.stringify(updatedCreator));
            const savedCreators = localStorage.getItem('nviel_creators');
            if (savedCreators) {
              const parsed = JSON.parse(savedCreators);
              if (Array.isArray(parsed)) {
                const updatedList = parsed.map((c: any) =>
                  c.id === currentCreator.id ? updatedCreator : c
                );
                localStorage.setItem('nviel_creators', JSON.stringify(updatedList));
              }
            }
          } catch {}

          setIsDetectingCreatorGps(false);
          setCreatorGpsMessage({
            type: 'success',
            text: `✓ Live GPS Locked: ${detectedCity}, ${detectedState} (±${accuracy}m)`,
            coords: { lat: userLat, lng: userLng, accuracy }
          });
        } catch (resolveErr) {
          setIsDetectingCreatorGps(false);
          setCreatorGpsMessage({
            type: 'error',
            text: '⚠️ Unable to decode address from GPS coordinates. Please try again.'
          });
        }
      },
      (err) => {
        setIsDetectingCreatorGps(false);
        const errMsg =
          err.code === 1
            ? '⚠️ Location permission denied. Please allow location access in your browser.'
            : '⚠️ Could not acquire GPS lock. Please ensure your device location is turned on.';
        setCreatorGpsMessage({
          type: 'error',
          text: errMsg
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  // Security Form State
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdUpdating, setPwdUpdating] = useState(false);

  // Notifications Toggle States
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifPush, setNotifPush] = useState(true);
  const [notifSms, setNotifSms] = useState(true);
  const [notifMarketing, setNotifMarketing] = useState(false);

  // Help & Support ticketing state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportCategory, setSupportCategory] = useState<'payment' | 'gig' | 'verification' | 'other'>('payment');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportTicketSuccess, setSupportTicketSuccess] = useState('');
  const [supportTicketError, setSupportTicketError] = useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);
  const [supportTickets, setSupportTickets] = useState<any[]>([]);

  useEffect(() => {
    if (hubTab !== 'account' || activeAccountSection !== 'support') return;
    const token = getActiveSessionToken();
    if (!token) return;
    let cancelled = false;
    fetch('/api/support/tickets', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'x-nviel-session-token': token
      }
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.tickets)) {
          setSupportTickets(data.tickets);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hubTab, activeAccountSection]);

  useEffect(() => {
    if (currentCreator) {
      setProfileName(currentCreator.name || '');
      setProfileBio(currentCreator.bio || '');
      setProfileCity(currentCreator.city || '');
      setProfileState(currentCreator.state || '');
      setProfileStartingPrice(currentCreator.startingPrice || 499);
      setProfileTurnaround(currentCreator.turnaroundDays || '3 - 7 Days');
      setProfileShipping(currentCreator.shippingScope || 'Pan-India Express');
      setBusinessName(currentCreator.businessName || '');
    }
    if (currentUser) {
      setProfileEmail(currentUser.email || '');
    }
  }, [currentCreator, currentUser]);

  // Currency Formatter Helper
  const formatCurrency = (amount: number, currencyCode = 'INR') => {
    if (currencyCode === 'INR') {
      return `₹${amount.toLocaleString('en-IN')}`;
    }
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currencyCode }).format(amount);
  };

  // Sync selectedCreatorId when currentCreator changes
  useEffect(() => {
    if (currentCreator?.id) {
      setSelectedCreatorId(currentCreator.id);
    }
  }, [currentCreator]);

  // Location & Category Filters for Request Feed
  const [selectedRadius, setSelectedRadius] = useState<'all' | 'same_city' | 'nearby_cities' | 'state' | 'all_india'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Form State for Bid
  const [biddingRequest, setBiddingRequest] = useState<CustomRequest | null>(null);
  const [priceQuote, setPriceQuote] = useState<number>(1200);
  const [completionDays, setCompletionDays] = useState<number>(4);
  const [proposalNote, setProposalNote] = useState('');
  const [sampleWorkImage, setSampleWorkImage] = useState('');

  // Form State for Progress Update
  const [updatingRequest, setUpdatingRequest] = useState<CustomRequest | null>(null);
  const [progressNote, setProgressNote] = useState('');
  const [progressPhoto, setProgressPhoto] = useState('');
  const [progressStatus, setProgressStatus] = useState<'in_production' | 'shipped'>('in_production');

  // Incoming Direct Request Modal State (Accept / Decline / Auto-forward)
  const [incomingModalRequest, setIncomingModalRequest] = useState<CustomRequest | null>(null);

  // Back button hooks for Creator Hub modals
  useBackButton(Boolean(biddingRequest), () => setBiddingRequest(null), 'creatorBiddingModal');
  useBackButton(Boolean(updatingRequest), () => setUpdatingRequest(null), 'creatorUpdatingModal');
  useBackButton(Boolean(trackingRequest), () => setTrackingRequest(null), 'creatorTrackingModal');
  useBackButton(Boolean(chatTarget), () => setChatTarget(null), 'creatorChatModal');
  useBackButton(Boolean(incomingModalRequest), () => setIncomingModalRequest(null), 'creatorIncomingModal');
  useBackButton(showCreateGigModal, () => setShowCreateGigModal(false), 'creatorCreateGigModal');
  useBackButton(Boolean(previewGig), () => setPreviewGig(null), 'creatorPreviewGigModal');
  useBackButton(Boolean(selectedBookingWorkspace), () => setSelectedBookingWorkspace(null), 'creatorBookingWorkspaceModal');

  // Register Creator Modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  useBackButton(showRegisterModal, () => setShowRegisterModal(false), 'creatorRegisterModal');
  const [regType, setRegType] = useState<CreatorType>('individual_artist');
  const [regName, setRegName] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regState, setRegState] = useState('');
  const [regSkill, setRegSkill] = useState('');
  const [regBio, setRegBio] = useState('');
  const [regAvatar, setRegAvatar] = useState('');
  const [regAadhaar, setRegAadhaar] = useState('');
  const [regPan, setRegPan] = useState('');
  const [isVerifyingRegDocs, setIsVerifyingRegDocs] = useState(false);
  const [regDocsVerified, setRegDocsVerified] = useState(false);
  const [regDocError, setRegDocError] = useState('');

  // Gallery File Upload Handlers
  const handleBidSampleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setSampleWorkImage(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleProgressPhotoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setProgressPhoto(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleNewPortImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setNewPortImage(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRegAvatarFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setRegAvatar(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Add Portfolio Modal & State
  const [guestPreviewType, setGuestPreviewType] = useState<'individual_artist' | 'small_business'>('individual_artist');
  const { formatPrice } = useCurrency();
  const [showAddPortfolioModal, setShowAddPortfolioModal] = useState(false);
  const [newPortTitle, setNewPortTitle] = useState('');
  const [newPortCategory, setNewPortCategory] = useState<Version1Category>('Personalized Clothing');
  const [newPortImage, setNewPortImage] = useState('');
  const [newPortPrice, setNewPortPrice] = useState<number>(1500);
  const [newPortDays, setNewPortDays] = useState<number>(5);
  const [newPortClient, setNewPortClient] = useState('');
  const [newPortRating, setNewPortRating] = useState<number>(5);
  const [newPortReview, setNewPortReview] = useState('');

  // Local state for dynamically added portfolio items and likes
  const [localPortfolios, setLocalPortfolios] = useState<Record<string, PortfolioItem[]>>({});
  const [likedItemIds, setLikedItemIds] = useState<Record<string, boolean>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});

  // Get active selected creator (from dropdown or default current)
  const activeCreatorProfile = creators.find((c) => c.id === selectedCreatorId) || currentCreator;

  // Resolve active avatar with fallback to user's saved avatar
  const resolvedCreatorAvatar = (activeCreatorProfile.id === currentCreator.id && (currentUser?.avatar || currentCreator?.avatar))
    ? (currentUser?.avatar || currentCreator?.avatar)
    : (activeCreatorProfile.avatar || currentUser?.avatar || currentCreator?.avatar || (typeof window !== 'undefined' && localStorage.getItem('nviel_user_avatar')) || DEFAULT_USER_AVATAR);

  // Combine initial portfolio with local additions
  const creatorPortfolioItems: PortfolioItem[] = [
    ...(localPortfolios[activeCreatorProfile.id] || []),
    ...(activeCreatorProfile.portfolio || [])
  ];

  const creatorReviewsList: CreatorReview[] = activeCreatorProfile.reviews || [];

  const openRequests = requests.filter((r) => r.status === 'open');

  const filteredRequests = openRequests.filter((r) => {
    // PRIVACY & SECURITY:
    // If request is assigned exclusively to another creator, hide it from general marketplace leads!
    if (r.currentAssignedCreatorId) {
      if (isGuest || !currentCreator?.id || r.currentAssignedCreatorId !== currentCreator.id) {
        return false;
      }
    }
    // If request has a selectedBidId (awarded contract), hide it unless this creator holds the winning bid
    if (r.selectedBidId && (!currentCreator?.id || !r.bids.some(b => b.id === r.selectedBidId && isMyBid(b)))) {
      return false;
    }

    const matchesCategory = selectedCategory === 'All' || r.category === selectedCategory;
    const isIntlReq = Boolean(r.isInternationalOrder) || !isIndiaCountry(r.customerCountry);
    const evalRes = evaluateCreatorForRequest(r, activeCreatorProfile, isIntlReq);
    let matchesRadius = true;
    if (selectedRadius === 'same_city') {
      matchesRadius = !isIntlReq && evalRes.tier === 'same_city';
    } else if (selectedRadius === 'nearby_cities') {
      matchesRadius = !isIntlReq && (evalRes.tier === 'same_city' || evalRes.tier === 'nearby_cities');
    } else if (selectedRadius === 'state') {
      matchesRadius = !isIntlReq && Boolean(activeCreatorProfile?.state && r.customerState?.toLowerCase() === activeCreatorProfile.state.toLowerCase());
    } else if (selectedRadius === 'all_india') {
      matchesRadius = evalRes.tier === 'all_india' || isIntlReq;
    }
    const matchesSearch = !searchQuery.trim() || 
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
      r.rawDescription.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.customerCountry || '').toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCategory && matchesRadius && matchesSearch;
  });

  // Requests recommended specifically for this creator based on categories/skills
  const recommendedRequests = openRequests.filter((r) => {
    if (r.currentAssignedCreatorId) {
      if (isGuest || !currentCreator?.id || r.currentAssignedCreatorId !== currentCreator.id) {
        return false;
      }
    }
    if (r.selectedBidId && (!currentCreator?.id || !r.bids.some(b => b.id === r.selectedBidId && isMyBid(b)))) {
      return false;
    }
    const myCategories = activeCreatorProfile.categories || [];
    const mySkills = activeCreatorProfile.skills || [];
    return myCategories.some(c => c.toLowerCase() === r.category.toLowerCase()) ||
           mySkills.some(s => s.toLowerCase().includes(r.category.toLowerCase()));
  }).slice(0, 4);

  // Creator's authenticated email (strictly private to each creator/business login)
  const effectiveCreatorEmail = (
    currentUser?.email ||
    currentCreator?.email ||
    (typeof window !== 'undefined' ? localStorage.getItem('nviel_user_email') : null) ||
    (() => {
      try {
        const raw = localStorage.getItem('nviel_current_user');
        if (raw) return JSON.parse(raw)?.email;
      } catch {}
      try {
        const sess = localStorage.getItem('nviel_active_session');
        if (sess) return JSON.parse(sess)?.email;
      } catch {}
      return '';
    })()
  )?.toLowerCase().trim() || '';

  // Local/Persistent set of accepted requests by this creator session (isolated per Gmail login)
  const [acceptedRequestIds, setAcceptedRequestIds] = useState<Set<string>>(() => {
    try {
      if (effectiveCreatorEmail) {
        const userSaved = localStorage.getItem(`nviel_creator_accepted_req_ids_${effectiveCreatorEmail}`);
        if (userSaved) {
          const parsed = JSON.parse(userSaved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return new Set(parsed);
          }
        }
      }
      const saved = localStorage.getItem('nviel_creator_accepted_req_ids');
      if (saved) {
        return new Set(JSON.parse(saved));
      }
    } catch {}
    return new Set<string>();
  });

  // Keep state synced when switching user/creator or upon mount
  useEffect(() => {
    if (effectiveCreatorEmail) {
      try {
        const userSaved = localStorage.getItem(`nviel_creator_accepted_req_ids_${effectiveCreatorEmail}`);
        if (userSaved) {
          const parsed = JSON.parse(userSaved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setAcceptedRequestIds((prev) => new Set([...Array.from(prev), ...parsed]));
          }
        }
      } catch {}
    }
  }, [effectiveCreatorEmail]);

  // Persist whenever acceptedRequestIds changes
  useEffect(() => {
    try {
      const arr = Array.from(acceptedRequestIds);
      if (effectiveCreatorEmail) {
        localStorage.setItem(`nviel_creator_accepted_req_ids_${effectiveCreatorEmail}`, JSON.stringify(arr));
      }
      localStorage.setItem('nviel_creator_accepted_req_ids', JSON.stringify(arr));
    } catch {}
  }, [acceptedRequestIds, effectiveCreatorEmail]);

  // Helper to check if a bid belongs to the current creator or profile
  const isMyBid = (bid: CreatorBid) => {
    if (!bid) return false;
    if (bid.requestId && acceptedRequestIds.has(bid.requestId)) return true;

    // Check exact email match
    if (effectiveCreatorEmail && bid.creatorEmail && bid.creatorEmail.toLowerCase() === effectiveCreatorEmail) return true;
    if (currentUser?.email && bid.creatorEmail && bid.creatorEmail.toLowerCase() === currentUser.email.toLowerCase()) return true;
    if (currentCreator?.email && bid.creatorEmail && bid.creatorEmail.toLowerCase() === currentCreator.email.toLowerCase()) return true;

    // Check creator ID matches
    const curId = currentCreator?.id?.trim();
    const uId = currentUser?.id?.trim();
    if (curId && (bid.creatorId === curId || bid.creatorId === `creator-${curId}`)) return true;
    if (uId && (bid.creatorId === uId || bid.creatorId === `creator-${uId}`)) return true;
    if (effectiveCreatorEmail) {
      const cleanEmail = effectiveCreatorEmail.replace(/[^a-zA-Z0-9]/g, '');
      if (bid.creatorId === `creator-user-${cleanEmail}` || bid.creatorId === `user-${cleanEmail}`) return true;
    }

    // Check studio / business name match if creator is authenticated
    if (!isGuest) {
      const myName = (currentCreator.name || currentUser?.name || '').toLowerCase().trim();
      const myBiz = (currentCreator.businessName || currentUser?.businessName || '').toLowerCase().trim();
      if (myName && bid.creatorName && bid.creatorName.toLowerCase() === myName) return true;
      if (myBiz && bid.businessName && bid.businessName.toLowerCase() === myBiz) return true;
    }

    return false;
  };

  // Helper to check if an order/request belongs strictly to the current creator
  const isMyOrder = (r: CustomRequest) => {
    if (!r) return false;
    if (acceptedRequestIds.has(r.id)) return true;

    // Direct assignment to this creator
    const curId = currentCreator?.id?.trim();
    const uId = currentUser?.id?.trim();
    const assignedId = r.currentAssignedCreatorId || (r as any).assignedCreatorId;
    if (assignedId) {
      if (curId && (assignedId === curId || assignedId === `creator-${curId}`)) return true;
      if (uId && (assignedId === uId || assignedId === `creator-${uId}`)) return true;
      if (effectiveCreatorEmail) {
        const cleanEmail = effectiveCreatorEmail.replace(/[^a-zA-Z0-9]/g, '');
        if (assignedId === `creator-user-${cleanEmail}` || assignedId === `user-${cleanEmail}`) return true;
      }
    }

    // Direct creator email match on request
    if (effectiveCreatorEmail && (r as any).creatorEmail && (r as any).creatorEmail.toLowerCase() === effectiveCreatorEmail) return true;
    if (effectiveCreatorEmail && (r as any).acceptedCreatorEmail && (r as any).acceptedCreatorEmail.toLowerCase() === effectiveCreatorEmail) return true;

    // Any bid placed by this creator
    if (r.bids && r.bids.some((b) => isMyBid(b))) return true;

    // Selected winning bid
    if (r.selectedBidId && r.bids && r.bids.some((b) => b.id === r.selectedBidId && isMyBid(b))) return true;

    return false;
  };

  // Check if a request has already been accepted or bid on
  const hasAcceptedOrBid = (req: CustomRequest) => {
    if (acceptedRequestIds.has(req.id)) return true;
    if (isMyOrder(req)) return true;
    return false;
  };

  // Active orders: in production / payment held / shipped / bid accepted (and not completed)
  const myActiveOrders = React.useMemo(() => {
    return requests.filter((r) => {
      if (!isMyOrder(r)) return false;
      if (r.status === 'completed' || r.status === 'cancelled') return false;
      const isWinningBid = r.selectedBidId && r.bids.some((b) => b.id === r.selectedBidId && isMyBid(b));
      const isInProductionStage = r.status === 'in_production' || r.status === 'bid_accepted' || r.status === 'payment_held' || r.status === 'shipped';
      const isAcceptedByCreator = acceptedRequestIds.has(r.id) && r.status !== 'open';
      return isWinningBid || isInProductionStage || isAcceptedByCreator;
    });
  }, [requests, acceptedRequestIds, effectiveCreatorEmail, currentCreator, currentUser]);

  // Submitted proposals / open quotes
  const mySubmittedProposals = React.useMemo(() => {
    return requests.filter((r) => {
      if (!isMyOrder(r)) return false;
      return (hasAcceptedOrBid(r) || (r.bids && r.bids.some((b) => isMyBid(b)))) && r.status === 'open';
    });
  }, [requests, acceptedRequestIds, effectiveCreatorEmail, currentCreator, currentUser]);

  // Completed & settled deliveries history
  const myCompletedOrders = React.useMemo(() => {
    return requests.filter((r) => {
      if (!isMyOrder(r)) return false;
      return r.status === 'completed';
    });
  }, [requests, acceptedRequestIds, effectiveCreatorEmail, currentCreator, currentUser]);

  // All work history combined
  const myAllOrders = React.useMemo(() => {
    return requests.filter((r) => isMyOrder(r));
  }, [requests, acceptedRequestIds, effectiveCreatorEmail, currentCreator, currentUser]);

  const pendingDirectIncoming = requests.filter(
    (r) => r.status === 'open' && !isGuest && currentCreator?.id && currentCreator.id.trim() !== '' && r.currentAssignedCreatorId === currentCreator.id
  );

  const handleOpenBidModal = (req: CustomRequest) => {
    if (isGuest) {
      if (onOpenLogin) {
        onOpenLogin('INDIVIDUAL_CREATOR');
      } else {
        appToast.info(language === 'hi'
          ? 'कस्टमर अनुरोध स्वीकार करने के लिए कृपया क्रिएटर या स्मॉल बिज़नेस के रूप में लॉग इन करें।'
          : 'Please log in or register as an Individual Creator or Small Business to accept customer requests.');
      }
      return;
    }

    // SECURITY & BOOKED GIG SLA VALIDATION:
    if (req.currentAssignedCreatorId && req.currentAssignedCreatorId !== currentCreator.id) {
      if (req.assignmentExpiresAt && new Date(req.assignmentExpiresAt).getTime() > Date.now()) {
        appToast.warning(language === 'hi'
          ? 'यह आदेश वर्तमान में एक अन्य क्रिएटर को उनके बुक किए गए स्लॉट समय (15 मिनट SLA) के लिए सौंपा गया है। यदि वे इसे स्वीकार नहीं करते हैं तो आपको ऑटो-फॉरवर्ड किया जाएगा।'
          : 'This request is currently assigned exclusively to another creator for their booked slot window (15-min SLA). You will be notified if it is auto-forwarded to you.');
        return;
      }
    }

    setBiddingRequest(req);
    setPriceQuote(req.budgetMax > 0 ? req.budgetMax : 1000);
    setCompletionDays(req.deadlineDays > 0 ? req.deadlineDays : 3);
    const prefix = currentCreator.creatorType === 'small_business'
      ? `Greetings ${req.customerName}! Our studio at ${currentCreator.businessName || currentCreator.name} in ${effectiveLocation.city} is ready to create your custom ${req.category}.`
      : `Hi ${req.customerName}! I am ready to craft your custom ${req.category} in ${effectiveLocation.city}.`;
    setProposalNote(`${prefix} We can deliver high-quality artisan work to your exact specifications.`);
  };

  const handleAcceptRequest = (e?: React.FormEvent, isInstantAccept: boolean = false) => {
    if (e) e.preventDefault();
    if (!biddingRequest) return;

    const reqToAccept = biddingRequest;
    const finalPrice = isInstantAccept
      ? (reqToAccept.budgetMax || 1000)
      : (Number(priceQuote) || reqToAccept.budgetMax || 1000);
    const finalDays = isInstantAccept
      ? (reqToAccept.deadlineDays || 3)
      : (Number(completionDays) || reqToAccept.deadlineDays || 3);
    const finalNote = isInstantAccept
      ? `✓ Request Accepted! Ready to begin production immediately at your budget of ₹${finalPrice.toLocaleString('en-IN')}. Let's discuss specific details in chat!`
      : proposalNote;

    // Persist accepted state
    setAcceptedRequestIds((prev) => {
      const next = new Set(prev);
      next.add(reqToAccept.id);
      try {
        localStorage.setItem('nviel_creator_accepted_req_ids', JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });

    onSubmitBid(reqToAccept.id, {
      priceQuote: finalPrice,
      completionDays: finalDays,
      proposalNote: finalNote,
      sampleWorkImage: sampleWorkImage || undefined
    });

    setBiddingRequest(null);

    // Immediately launch next stage: Open Direct Chat with Customer
    const activeBid: CreatorBid = {
      id: `bid-${Date.now()}`,
      requestId: reqToAccept.id,
      creatorId: currentCreator.id || 'creator-1',
      creatorType: currentCreator.creatorType,
      businessName: currentCreator.businessName || currentCreator.name,
      creatorName: currentCreator.name,
      creatorEmail: currentCreator.email || currentUser?.email,
      creatorCity: effectiveLocation.city,
      creatorState: effectiveLocation.state,
      creatorRating: currentCreator.rating || 5.0,
      creatorReviewsCount: currentCreator.reviewsCount || 0,
      creatorBadge: currentCreator.badge,
      creatorAvatar: currentCreator.avatar,
      priceQuote: finalPrice,
      completionDays: finalDays,
      proposalNote: finalNote,
      createdAt: new Date().toISOString(),
      matchedRadius: 'same_city' as const
    };

    setChatTarget({ request: reqToAccept, bid: activeBid });
  };

  const handleSendProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!updatingRequest) return;

    onPostProgressUpdate(updatingRequest.id, progressNote, progressPhoto || undefined, progressStatus);
    setUpdatingRequest(null);
    setProgressNote('');
    setProgressPhoto('');
    setProgressStatus('in_production');
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName || !regCity) return;

    onRegisterCreator({
      name: regName,
      creatorType: regType,
      businessName: regType === 'small_business' ? (regBusinessName || `${regName} Studio`) : undefined,
      city: regCity,
      state: regState || '',
      skills: regSkill.split(',').map((s) => s.trim()),
      categories: ['Personalized Clothing'],
      avatar: regAvatar || '',
      bio: regBio || (regType === 'small_business' ? 'Boutique small business craft studio.' : 'Passionate independent freelance artist.'),
      badge: regType === 'small_business' ? 'Small Business Studio' : 'Individual Artist (Verified)',
      verified: true,
      estMonthlyEarning: '₹35,000/mo',
      portfolio: []
    });

    setShowRegisterModal(false);
  };

  const handleAddPortfolioItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortTitle || !newPortImage) return;

    const newItem: PortfolioItem = {
      id: `port-${Date.now()}`,
      title: newPortTitle,
      category: newPortCategory,
      imageUrl: newPortImage,
      deliveredPrice: newPortPrice,
      completionDays: newPortDays,
      clientName: newPortClient || 'Satisfied Customer',
      rating: newPortRating,
      reviewText: newPortReview || 'Excellent custom work delivered right on time.',
      likes: 12
    };

    setLocalPortfolios((prev) => ({
      ...prev,
      [activeCreatorProfile.id]: [newItem, ...(prev[activeCreatorProfile.id] || [])]
    }));

    setShowAddPortfolioModal(false);
    setNewPortTitle('');
    setNewPortImage('');
    setNewPortClient('');
    setNewPortReview('');
  };

  const handleToggleLike = (itemId: string, initialLikes: number) => {
    const isLiked = likedItemIds[itemId];
    const currentCount = likeCounts[itemId] ?? initialLikes;

    setLikedItemIds((prev) => ({ ...prev, [itemId]: !isLiked }));
    setLikeCounts((prev) => ({ ...prev, [itemId]: isLiked ? currentCount - 1 : currentCount + 1 }));
  };

  const [onboardingBypassed, setOnboardingBypassed] = useState(false);

  const feeStatus = getCreatorOnboardingAndMaintenanceStatus(currentUser);

  // Show full onboarding screen ONLY for first-time registration / creator login
  if (feeStatus.isFirstTimeOnboardingRequired && !onboardingBypassed) {
    return (
      <OnboardingFeePayment
        onBack={() => setOnboardingBypassed(true)}
        currentUser={currentUser || {
          id: currentCreator?.id || 'creator_artisan',
          name: currentCreator?.name || 'Artisan Creator',
          role: 'creator',
          creatorType: currentCreator?.businessName ? 'small_business' : 'individual_artist',
          email: currentCreator?.email || ''
        }}
        onComplete={async (updatedFee) => {
          // Immediately enter portal without any delay or reload
          setOnboardingBypassed(true);
          const safeUser = currentUser || {
            id: currentCreator?.id || 'creator_artisan',
            name: currentCreator?.name || 'Artisan Creator',
            role: 'creator',
            creatorType: currentCreator?.businessName ? 'small_business' : 'individual_artist',
            email: currentCreator?.email || ''
          };
          const updatedUser = await completeFirstTimeOnboarding(safeUser, updatedFee);
          if (onUpdateUser) {
            onUpdateUser(updatedUser);
          } else {
            try {
              localStorage.setItem('nviel_current_user', JSON.stringify(updatedUser));
            } catch {}
          }
        }}
      />
    );
  }

  // Time of day greeting helper
  const getGreetingTime = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const activeStudioType: CreatorType = isGuest
    ? guestPreviewType
    : (currentCreator.creatorType || 'individual_artist');
  const isSmallBusinessStudio = activeStudioType === 'small_business';

  const creatorDisplayName = isGuest
    ? (isSmallBusinessStudio ? 'Small Business Workshop Explorer' : 'Individual Artist Atelier Explorer')
    : (currentCreator.businessName || currentCreator.name);

  return (
    <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto pb-8 w-full min-w-0 px-2 sm:px-4 lg:px-6">
      {/* 1. CREATOR BUSINESS WORKSPACE TOP NAVIGATION BAR */}
      <div className="bg-white/95 dark:bg-[#0D1730]/95 backdrop-blur-md p-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none w-full min-w-0 shrink">
          {/* 1. Studio */}
          <button
            onClick={() => setHubTab('studio')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'studio'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Briefcase className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'studio' ? 'text-amber-300' : 'text-teal-600 dark:text-cyan-400'}`} />
            <span>{isSmallBusinessStudio ? 'Workshop' : 'Studio'}</span>
          </button>

          {/* 2. Gallery (Art Gallery Portal & Seller Pass) */}
          <button
            onClick={() => setHubTab('gallery')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'gallery'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-teal-950 font-black shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
            }`}
          >
            <Store className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'gallery' ? 'text-teal-950' : 'text-amber-500'}`} />
            <span>{isHi ? 'कला दीर्घा' : 'Art Gallery'}</span>
            <span className={`text-[10px] font-black tabular-nums ${
              hubTab === 'gallery'
                ? 'text-teal-950/80'
                : gallerySub.status === 'active'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}>
              · {gallerySub.status === 'active'
                ? (gallerySub.plan === 'pass_100_days' ? '100d' : '10d')
                : '10d Free'}
            </span>
          </button>

          {/* 3. Bookings & Production Orders */}
          <button
            onClick={() => setHubTab('bookings')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'bookings'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Clock className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'bookings' ? 'text-amber-300' : 'text-teal-600 dark:text-cyan-400'}`} />
            <span>Bookings & Orders</span>
            {myActiveOrders.length > 0 && (
              <span className="px-1.5 py-0.5 bg-emerald-500 text-white text-[10px] font-black rounded-md tabular-nums">
                {myActiveOrders.length}
              </span>
            )}
          </button>

          {/* 4. Gigs */}
          <button
            onClick={() => setHubTab('gigs')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'gigs'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Tag className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'gigs' ? 'text-amber-300' : 'text-teal-600 dark:text-cyan-400'}`} />
            <span>Gigs & Leads</span>
          </button>

          {/* 5. Messages */}
          <button
            onClick={() => setHubTab('messages')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'messages'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MessageSquare className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'messages' ? 'text-amber-300' : 'text-teal-600 dark:text-cyan-400'}`} />
            <span>Messages</span>
          </button>

          {/* 6. Account */}
          <button
            onClick={() => setHubTab('account')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              hubTab === 'account'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <User className={`w-3.5 h-3.5 shrink-0 ${hubTab === 'account' ? 'text-amber-300' : 'text-teal-600 dark:text-cyan-400'}`} />
            <span>Account & History</span>
          </button>
        </div>

        {/* Register New Studio CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="w-full sm:w-auto px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-teal-950 dark:text-slate-100 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{language === 'hi' ? 'नया स्टूडियो पंजीकरण' : 'Register Studio'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* VIEW 1: CREATOR STUDIO HOME / OVERVIEW (studio)                            */}
      {/* ========================================================================= */}
      {hubTab === 'studio' && (
        <div className="space-y-5 sm:space-y-6">
          {/* Editorial Hero Banner Tailored for Individual Artist vs Small Business */}
          <div
            className={`rounded-3xl p-6 sm:p-8 text-white shadow-xl border relative overflow-hidden transition-colors ${
              isSmallBusinessStudio
                ? 'bg-gradient-to-br from-slate-950 via-[#151E3F] to-indigo-950 border-indigo-400/25'
                : 'bg-gradient-to-br from-teal-950 via-[#0E2431] to-slate-950 border-teal-500/25'
            }`}
          >
            <div className={`absolute -top-20 -right-20 w-80 h-80 rounded-full blur-3xl pointer-events-none ${
              isSmallBusinessStudio ? 'bg-indigo-500/15' : 'bg-amber-500/10'
            }`} />

            <div className="relative z-10 space-y-5">
              {/* Guest Mode Preview Switcher: Showcase Individual Artist vs Small Business */}
              {isGuest && (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <span className="text-[11px] font-semibold text-slate-300">
                    {isHi ? 'प्रिव्यू मोड चुनें:' : 'Explore NVIEL Workspace Mode:'}
                  </span>
                  <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15">
                    <button
                      type="button"
                      onClick={() => setGuestPreviewType('individual_artist')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        guestPreviewType === 'individual_artist'
                          ? 'bg-amber-500 text-teal-950 shadow-xs'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>{isHi ? 'स्वतंत्र कलाकार' : 'Individual Artist'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestPreviewType('small_business')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        guestPreviewType === 'small_business'
                          ? 'bg-amber-500 text-teal-950 shadow-xs'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{isHi ? 'स्मॉल बिजनेस / वर्कशॉप' : 'Small Business Studio'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-2xl">
                  <p className="text-xs font-bold tracking-wide text-amber-300 flex items-center gap-2 flex-wrap">
                    {isSmallBusinessStudio ? (
                      <>
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isGuest ? 'Small Business Workshop · Preview' : 'Verified Small Business Studio'}</span>
                      </>
                    ) : (
                      <>
                        <Palette className="w-3.5 h-3.5 shrink-0" />
                        <span>{isGuest ? 'Individual Artist Atelier · Preview' : 'Verified Individual Artist Atelier'}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300">95% Creator Payout via Escrow</span>
                  </p>

                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight text-balance">
                    {getGreetingTime()}, {creatorDisplayName}
                  </h1>

                  <p className="text-slate-200 text-xs sm:text-sm leading-relaxed">
                    {isSmallBusinessStudio
                      ? 'Scale custom production batches, receive high-intent business & consumer commissions routed to your workshop, and settle GST-compliant invoices with escrow security.'
                      : 'Receive curated bespoke briefs tailored to your craft, showcase finished works in the Art Gallery, and keep 95% of every protected escrow payout.'}
                  </p>
                </div>

                {/* Primary Studio Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full lg:w-auto">
                  <button
                    type="button"
                    onClick={() => setHubTab('gigs')}
                    className="px-5 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-teal-950 font-black text-xs sm:text-sm rounded-2xl shadow-lg transition-all flex justify-center items-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 text-teal-950 shrink-0" />
                    <span className="tabular-nums">Customer Requests ({openRequests.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHubTab('bookings')}
                    className="px-5 py-3 bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm rounded-2xl border border-white/20 transition-all flex justify-center items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>My Proposals & Orders</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Greeting Header & Studio Identity + Performance KPIs */}
          <div className="bg-white dark:bg-[#0D1730] p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-5">
            {/* Compact Creator Profile Header Card */}
            <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center space-x-3.5 min-w-0">
                <img
                  src={resolvedCreatorAvatar}
                  alt={creatorDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover border border-amber-400/70 shadow-xs shrink-0"
                />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-teal-950 dark:text-white truncate">
                      {creatorDisplayName}
                    </h3>
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isGuest
                          ? 'Preview Mode'
                          : isSmallBusinessStudio
                          ? 'Verified Small Business'
                          : 'Verified Creator'}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>{effectiveLocation.city}, {effectiveLocation.state}</span>
                    </span>

                    <span aria-hidden="true">·</span>

                    {currentCreator.isLiveGpsVerified ? (
                      <span
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold"
                        title={`GPS Coordinates: ${currentCreator.latitude?.toFixed(4)}°, ${currentCreator.longitude?.toFixed(4)}° (±${currentCreator.gpsAccuracy || 10}m)`}
                      >
                        <Navigation className="w-3 h-3 shrink-0" />
                        <span>Live GPS Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>GPS Not Calibrated</span>
                      </span>
                    )}

                    <span aria-hidden="true">·</span>

                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 shrink-0" />
                      <span>{currentCreator.rating} ({currentCreator.reviewsCount || 12} Reviews)</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                <button
                  type="button"
                  onClick={handleSetRealtimeGpsLocation}
                  disabled={isDetectingCreatorGps}
                  className="px-3.5 py-2 bg-teal-900 hover:bg-teal-800 dark:bg-teal-700 dark:hover:bg-teal-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 active:scale-95 whitespace-nowrap"
                  title="Calibrate your studio's live GPS hardware location so nearby customer orders are automatically routed directly to you"
                >
                  <Navigation className={`w-3.5 h-3.5 text-amber-300 ${isDetectingCreatorGps ? 'animate-spin' : ''}`} />
                  <span>{isDetectingCreatorGps ? 'Locking GPS...' : currentCreator.isLiveGpsVerified ? 'Update Live GPS' : 'Set Live GPS'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHubTab('account')}
                  className="px-3.5 py-2 bg-white dark:bg-slate-800 text-teal-950 dark:text-slate-100 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-amber-500" />
                  <span>Full Profile</span>
                </button>
              </div>
            </div>

            {/* Performance Metrics Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">Active Jobs</span>
                <span className="text-2xl font-black text-teal-950 dark:text-white tabular-nums block">{myActiveOrders.length}</span>
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold block">In production / shipped</span>
              </div>

              <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">Open Proposals</span>
                <span className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums block">{mySubmittedProposals.length}</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Under customer review</span>
              </div>

              <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">Completed</span>
                <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums block">
                  {myCompletedOrders.length > 0 ? myCompletedOrders.length : (activeCreatorProfile.completedOrders ?? 0)}
                </span>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold block">100% Escrow Released</span>
              </div>

              <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                  {isSmallBusinessStudio ? 'Workshop Avg.' : 'Est. Earnings'}
                </span>
                <span className="text-2xl font-black text-teal-950 dark:text-white tabular-nums block">
                  {isSmallBusinessStudio ? formatPrice(68000) : (activeCreatorProfile.estMonthlyEarning || formatPrice(35000))}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {isSmallBusinessStudio ? 'Monthly batch benchmark' : 'Monthly studio benchmark'}
                </span>
              </div>
            </div>

            {/* Art Gallery Seller Pass & Ready-Made Product Listings */}
            <div className="bg-gradient-to-r from-amber-50/80 via-white to-teal-50/50 dark:from-amber-950/20 dark:via-slate-900/70 dark:to-teal-950/20 p-5 rounded-2xl border border-amber-300/80 dark:border-amber-500/40 shadow-xs space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center space-x-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm sm:text-base font-extrabold text-teal-950 dark:text-white">
                        {isHi ? 'आर्ट गैलरी विक्रेता पास' : 'Art Gallery Seller Pass'}
                      </h4>
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        · {formatPrice(1000)} / 100 Days or 10-Day Free Trial
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {isHi
                        ? 'तैयार हस्तनिर्मित कलाकृतियां व उत्पाद ग्राहकों को 100% एस्क्रो सुरक्षा के साथ सीधे बेचें।'
                        : 'List finished paintings, resin art, crafts & studio goods for direct customer checkout under NVIEL Escrow.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenPostArtwork}
                    className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    <PlusCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{isHi ? 'तैयार कलाकृति लिस्ट करें' : 'Post Artwork'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHubTab('gallery')}
                    className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-teal-950 dark:text-slate-100 font-bold text-xs rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5 text-amber-500" />
                    <span>{isHi ? 'गैलरी पोर्टल खोलें' : 'Open Gallery'}</span>
                  </button>
                </div>
              </div>

              {/* Status & Highlights Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                      {isHi ? 'योजना स्थिति' : 'Plan Status'}
                    </span>
                    <span className="text-[11px] text-teal-700 dark:text-cyan-400 font-semibold">
                      {checkPostingEligibility(gallerySub).message}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                      {isHi ? '100-दिन पास' : '100-Day Seller Pass'}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatPrice(1000)} per product · 100 days active
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
                      {isHi ? '10-दिन फ्री ट्रायल' : '10-Day Free Trial'}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      {gallerySub.hasUsedFreeTrial ? 'Trial utilized (1/1 item)' : '1 free listing for 10 days'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Real-Time Live Location & Automatic Routing Status Banner */}
            <div className="bg-slate-50/70 dark:bg-slate-900/70 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-950 text-amber-300 flex items-center justify-center shrink-0">
                    <Navigation className={`w-5 h-5 ${isDetectingCreatorGps ? 'animate-spin text-amber-300' : 'text-amber-400'}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-extrabold text-teal-950 dark:text-white">
                        Live Studio Location & Automated Request Dispatch
                      </h4>
                      <span className={`text-[11px] font-bold ${
                        currentCreator.isLiveGpsVerified
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}>
                        · {currentCreator.isLiveGpsVerified ? 'Live GPS Active' : 'Calibration Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Automated matching routes nearby customer briefs in your categories directly to your studio based on live distance.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSetRealtimeGpsLocation}
                    disabled={isDetectingCreatorGps}
                    className="px-4 py-2 bg-teal-950 hover:bg-slate-800 text-amber-300 font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 whitespace-nowrap"
                  >
                    <Navigation className={`w-3.5 h-3.5 ${isDetectingCreatorGps ? 'animate-spin' : ''}`} />
                    <span>{isDetectingCreatorGps ? 'Triangulating GPS...' : currentCreator.isLiveGpsVerified ? 'Update Live GPS' : 'Calibrate Live GPS'}</span>
                  </button>
                  {typeof currentCreator.latitude === 'number' && typeof currentCreator.longitude === 'number' && (
                    <a
                      href={`https://www.google.com/maps?q=${currentCreator.latitude},${currentCreator.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="w-3.5 h-3.5 text-amber-500" />
                      <span>Maps Pin</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Feedback Alert Message */}
              {creatorGpsMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                    creatorGpsMessage.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : creatorGpsMessage.type === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {creatorGpsMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : creatorGpsMessage.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : (
                      <Navigation className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
                    )}
                    <span>{creatorGpsMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatorGpsMessage(null)}
                    className="text-[10px] text-slate-400 hover:text-slate-600 uppercase font-black"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Location telemetry specs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                <div className="bg-white dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">City & State</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 line-clamp-1 block mt-0.5">
                    {effectiveLocation.city}, {effectiveLocation.state}
                  </span>
                </div>

                <div className="bg-white dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">GPS Coordinates</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 tabular-nums line-clamp-1 block mt-0.5">
                    {typeof currentCreator.latitude === 'number'
                      ? `${currentCreator.latitude.toFixed(4)}°, ${currentCreator.longitude?.toFixed(4)}°`
                      : 'Pending calibration'}
                  </span>
                </div>

                <div className="bg-white dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Precision</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 tabular-nums line-clamp-1 block mt-0.5">
                    {currentCreator.isLiveGpsVerified ? `±${currentCreator.gpsAccuracy || 12} meters` : 'Standard network'}
                  </span>
                </div>

                <div className="bg-white dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Dispatch Status</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 line-clamp-1 block mt-0.5">
                    Active & Listening
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Action Required SLA Requests Banner if any pending direct dispatch */}
          {pendingDirectIncoming.length > 0 && (
            <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 text-slate-950 p-5 rounded-3xl shadow-md space-y-3.5 border border-amber-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-slate-950 text-amber-300 flex items-center justify-center shrink-0 shadow-sm">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center flex-wrap gap-2 text-xs font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[11px]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Direct Assignment · 15-Min SLA</span>
                      </span>
                      <span className="text-slate-900/50">·</span>
                      <span>
                        {pendingDirectIncoming.length} awaiting response
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-serif font-bold text-slate-950 leading-snug mt-0.5">
                      Customer Request Dispatched to You
                    </h3>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {pendingDirectIncoming.map((directReq) => (
                  <div
                    key={directReq.id}
                    className="bg-white/95 p-4 rounded-2xl border border-amber-300 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 max-w-xl">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-semibold text-teal-800">
                          {directReq.category}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-medium text-slate-700">
                          {directReq.customerName} ({directReq.customerCity})
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          Budget {formatPrice(directReq.budgetMax)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{directReq.title}</h4>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIncomingModalRequest(directReq)}
                      className="px-5 py-2.5 bg-slate-950 hover:bg-slate-900 text-amber-300 font-semibold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Review &amp; Respond</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recommended for You Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Recommended for you</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Customer commissions matched to your studio categories and location.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setHubTab('gigs')}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>All requests ({openRequests.length})</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(recommendedRequests.length > 0 ? recommendedRequests : openRequests.slice(0, 4)).map((req) => {
                const isAccepted = hasAcceptedOrBid(req);
                const existingBid = req.bids.find((b) => isMyBid(b));
                const reqDistanceKm = (typeof currentCreator.latitude === 'number' && typeof currentCreator.longitude === 'number' && typeof req.customerLatitude === 'number' && typeof req.customerLongitude === 'number')
                  ? calculateGeodesicDistanceKm(currentCreator.latitude, currentCreator.longitude, req.customerLatitude, req.customerLongitude)
                  : null;
                return (
                  <div
                    key={req.id}
                    className={`bg-white dark:bg-[#0D1730] rounded-2xl p-5 border shadow-xs transition-all space-y-3.5 flex flex-col justify-between ${
                      isAccepted
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/20 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/60'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {req.category}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {req.customerCity}, {req.customerState}
                            {reqDistanceKm !== null ? ` · ${reqDistanceKm} km` : ''}
                          </span>
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">{req.title}</h3>
                      <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 line-clamp-2 bg-[#FAF8F5] dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 leading-relaxed">
                        &ldquo;{req.rawDescription}&rdquo;
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2.5">
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">Budget</span>
                        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatPrice(req.budgetMax)}
                        </span>
                      </div>

                      {isAccepted ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Accepted</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const bidToUse = existingBid || {
                                id: `bid-${req.id}`,
                                requestId: req.id,
                                creatorId: currentCreator.id,
                                creatorName: currentCreator.name,
                                creatorCity: effectiveLocation.city,
                                priceQuote: req.budgetMax,
                                completionDays: req.deadlineDays,
                                proposalNote: 'Accepted customer request'
                              } as CreatorBid;
                              setChatTarget({ request: req, bid: bidToUse });
                            }}
                            className="px-3.5 py-2 bg-teal-950 hover:bg-teal-900 text-amber-300 font-semibold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                            <span>Chat Customer</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenBidModal(req)}
                          className="px-4 py-2.5 bg-teal-950 hover:bg-amber-500 hover:text-slate-950 text-white font-semibold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>{isGuest ? 'Log In to Accept' : (language === 'hi' ? 'कस्टमर अनुरोध स्वीकार करें' : 'Accept Request')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Projects Summary Preview */}
          {myActiveOrders.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Active Work in Production ({myActiveOrders.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setHubTab('bookings')}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Manage Work</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myActiveOrders.map((ord) => (
                  <div key={ord.id} className="bg-white dark:bg-[#0D1730] p-5 rounded-2xl border border-amber-200 dark:border-amber-700/60 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          {ord.category}
                        </span>
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5 truncate">{ord.title}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Customer: {ord.customerName} ({ord.customerCity})</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">Nviel Escrow</span>
                        <span className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatPrice(ord.paidAmount || ord.budgetMax)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">Progress Photo Updates</span>
                      <button
                        onClick={() => setUpdatingRequest(ord)}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap"
                      >
                        + Add Progress Update
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW: ART GALLERY SELLER PORTAL & LISTINGS (gallery)                       */}
      {/* ========================================================================= */}
      {hubTab === 'gallery' && (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
          {/* Header Banner */}
          <div className="bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 text-white p-6 sm:p-7 rounded-3xl border border-teal-800/70 shadow-lg relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>{isHi ? 'कला दीर्घा विक्रेता केंद्र' : 'Art Gallery Seller Hub'}</span>
                <span className="text-white/40">·</span>
                <span className="text-teal-200">{currentCreator.creatorType === 'small_business' ? (isHi ? 'छोटा व्यवसाय' : 'Small Business') : (isHi ? 'व्यक्तिगत कारीगर' : 'Individual Creator')}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight text-white leading-tight text-balance">
                {isHi ? 'तैयार हस्तनिर्मित उत्पाद व कलाकृतियां सीधे बेचें' : 'Sell Ready-Made Handcrafted Creations'}
              </h1>
              <p className="text-xs sm:text-sm text-teal-100/85 leading-relaxed">
                {isHi
                  ? 'अपनी तैयार कलाकृतियों को सीधे न्वील आर्ट गैलरी में प्रदर्शित करें। ग्राहक ऑनलाइन ऑर्डर दे सकते हैं और आपका भुगतान 100% एस्क्रो में सुरक्षित रहता है।'
                  : 'List ready paintings, sculptures, crafts, and custom creations directly in the Art Gallery. Receive direct orders with 100% Escrow Protection.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={handleOpenPostArtwork}
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{isHi ? 'तैयार कलाकृति पोस्ट करें' : 'Post Ready Product'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGalleryPlanModal(true)}
                className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs backdrop-blur-xs transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>
                  {gallerySub.status === 'active'
                    ? (isHi ? 'पास प्रबंधित करें' : 'Manage Seller Pass')
                    : (isHi ? 'पास या 10-दिन फ्री ट्रायल लें' : 'Get Pass / 10-Day Trial')}
                </span>
              </button>
            </div>
          </div>

          {/* Pricing & Eligibility Status Bento Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1: Active Subscription Plan */}
            <div className="bg-white dark:bg-[#0D1730] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isHi ? 'वर्तमान प्लान स्थिति' : 'Active Plan Status'}
                  </span>
                  {gallerySub.status === 'active' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{gallerySub.plan === 'pass_100_days' ? '100-Day Pass' : '10-Day Trial'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{gallerySub.hasUsedFreeTrial ? 'Trial Expired' : 'No Active Pass'}</span>
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-serif font-bold text-slate-900 dark:text-white mt-2 leading-snug">
                  {gallerySub.plan === 'pass_100_days' && gallerySub.status === 'active'
                    ? (isHi ? '100 दिनों का असीमित पास' : '100-Day Unlimited Pass')
                    : gallerySub.plan === 'free_trial' && gallerySub.status === 'active'
                    ? (isHi ? '10 दिनों का निःशुल्क ट्रायल (1 उत्पाद)' : '10-Day Free Trial (1 Product)')
                    : (isHi ? '10-दिन फ्री ट्रायल या 100-दिन पास' : '10-Day Free Trial or 100-Day Pass')}
                </h3>

                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {checkPostingEligibility(gallerySub).message}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {isHi ? 'वैधता शेष:' : 'Validity Remaining:'}
                </span>
                <span className="font-bold text-teal-800 dark:text-cyan-300 tabular-nums">
                  {checkPostingEligibility(gallerySub).remainingDays} {isHi ? 'दिन' : 'Days'}
                </span>
              </div>
            </div>

            {/* Card 2: Pricing Options Snapshot */}
            <div className="bg-gradient-to-br from-amber-500/10 via-amber-50/50 to-orange-500/10 dark:from-amber-950/20 dark:via-slate-900/60 dark:to-orange-950/20 p-5 rounded-2xl border border-amber-300/80 dark:border-amber-500/40 shadow-xs space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 text-xs font-semibold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{isHi ? 'गैलरी मूल्य निर्धारण' : 'Gallery Pricing'}</span>
                </div>

                <div className="mt-2.5 space-y-2 text-xs">
                  <div className="flex items-baseline justify-between p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-amber-200/60 dark:border-slate-800">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {isHi ? '10-दिन फ्री ट्रायल (1 उत्पाद)' : '10-Day Free Trial (1 Product)'}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">{formatPrice(0)}</span>
                  </div>

                  <div className="flex items-baseline justify-between p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-amber-200/60 dark:border-slate-800">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                        {isHi ? '100-दिन पास (असीमित उत्पाद)' : '100-Day Unlimited Pass'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">~{formatPrice(10)}/day for 100 days</span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white text-sm tabular-nums">{formatPrice(1000)}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGalleryPlanModal(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>{isHi ? 'योजना चुनें या नवीनीकरण करें' : 'Select Plan / Upgrade'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 3: 100% Escrow & Founder Account Safety */}
            <div className="bg-white dark:bg-[#0D1730] p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-teal-800 dark:text-cyan-400 text-xs font-black uppercase">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>{isHi ? '100% एस्क्रो सुरक्षा गारंटी' : '100% Escrow & Payment Security'}</span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isHi
                    ? 'ग्राहक द्वारा गैलरी से खरीदे गए प्रत्येक उत्पाद का भुगतान संस्थापक एस्क्रो खाते में सुरक्षित रखा जाता है और डिलीवरी की पुष्टि के बाद सीधे आपके खाते में ट्रांसफर किया जाता है।'
                    : 'All customer payments for Art Gallery purchases are held in 100% Escrow via the Official Platform Escrow Account and released to your bank/UPI upon confirmed customer delivery.'}
                </p>

                <div className="p-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-900 text-[11px] text-teal-900 dark:text-teal-200 font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{isHi ? '0% अतिरिक्त कमीशन • कोई छिपी कटौती नहीं' : '0% extra commission • Direct payouts'}</span>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 font-medium text-center">
                {isHi ? 'ऑटोमैटिक डिलीवरी ट्रैकिंग एवं पता प्रबंधन' : 'Automatic Delivery Address Integration'}
              </div>
            </div>
          </div>

          {/* Section: My Published Art Gallery Items */}
          <div className="bg-white dark:bg-[#0D1730] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-cyan-300 flex items-center justify-center font-black">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-black text-teal-950 dark:text-white">
                      {isHi ? 'मेरे प्रकाशित गैलरी उत्पाद' : 'My Published Art Gallery Products'}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/80 text-teal-800 dark:text-cyan-300 text-xs font-black">
                      {creatorGalleryItems.length}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isHi
                      ? 'ये उत्पाद पूरे भारत के ग्राहकों के लिए न्वील आर्ट गैलरी में लाइव हैं।'
                      : 'These ready-made creations are currently live in the public Nviel Art Gallery.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenPostArtwork}
                className="px-4 py-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{isHi ? '+ नया उत्पाद पोस्ट करें' : '+ Post New Artwork'}</span>
              </button>
            </div>

            {/* List / Grid of Creator Artworks */}
            {creatorGalleryItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {creatorGalleryItems.map((item) => (
                  <div
                    key={item.id}
                    className="group bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Image Thumbnail with Overlay */}
                      <div className="relative aspect-4/3 overflow-hidden bg-slate-200 dark:bg-slate-800">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-slate-950/70 text-white text-[10px] font-black uppercase tracking-wider backdrop-blur-xs">
                          {item.category}
                        </div>
                        <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-emerald-500/90 text-white text-[10px] font-black backdrop-blur-xs flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          <span>Live</span>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-extrabold text-sm text-teal-950 dark:text-white line-clamp-1">
                            {item.title}
                          </h4>
                          <span className="font-black text-base text-teal-900 dark:text-cyan-400 shrink-0">
                            ₹{item.price.toLocaleString('en-IN')}
                          </span>
                        </div>

                        {item.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {item.description}
                          </p>
                        )}

                        <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.dimensions && (
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
                              📏 {item.dimensions}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium">
                            🚚 {item.completionDays || 3}-{((item.completionDays || 3) + 2)} {isHi ? 'दिन डिलीवरी' : 'Days Delivery'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-3 bg-white dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold text-[11px]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>100% Escrow</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryItem(item.id)}
                        className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-xs transition-colors cursor-pointer"
                        title={isHi ? 'गैलरी से हटाएं' : 'Remove from Gallery'}
                      >
                        {isHi ? 'हटाएं' : 'Remove'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Empty State */
              <div className="p-10 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4 max-w-md mx-auto">
                <div className="w-16 h-16 rounded-3xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto shadow-inner">
                  <Store className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-black text-teal-950 dark:text-white">
                    {isHi ? 'अभी तक कोई गैलरी उत्पाद पोस्ट नहीं किया गया' : 'No Art Gallery Products Listed Yet'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {isHi
                      ? 'तैयार हस्तनिर्मित कलाकृतियां व उत्पाद पूरे भारत के ग्राहकों को सीधे बेचें। 10-दिन निःशुल्क ट्रायल में 1 उत्पाद तुरंत पोस्ट करें।'
                      : 'Post ready-made creations to sell directly nationwide. Activate your 10-Day Free Trial (1 product for ₹0) or 100-Day Unlimited Pass (₹1,000).'}
                  </p>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenPostArtwork}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs shadow-md transition-all cursor-pointer"
                  >
                    {isHi ? '+ पहली कलाकृति पोस्ट करें (10-दिन ट्रायल)' : '+ Post First Product (10-Day Trial)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGalleryPlanModal(true)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer"
                  >
                    {isHi ? 'योजनाएं देखें' : 'View Pass Plans'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: GIGS & SERVICE CAPABILITIES (gigs)                                 */}
      {/* ========================================================================= */}
      {hubTab === 'gigs' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-[#0D1730] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase text-amber-600 tracking-wider block">
                Product & Service Capabilities
              </span>
              <h1 className="text-2xl font-black text-teal-950 dark:text-slate-100 mt-0.5">
                Gigs & Service Offerings
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Publish standard deliverables, starting prices, turnarounds, and custom options for buyers.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onOpenLogin?.('INDIVIDUAL_CREATOR');
                  return;
                }
                setCreateGigStep(1);
                setShowCreateGigModal(true);
              }}
              className="px-5 py-3 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer shrink-0"
            >
              <PlusCircle className="w-4 h-4 text-teal-950" />
              <span>{isGuest ? 'Log In to Create Gig' : '+ Create New Gig'}</span>
            </button>
          </div>

          <CreatorGigManager
            creator={{
              ...activeCreatorProfile,
              email: activeCreatorProfile.email || effectiveCreatorEmail || currentUser?.email
            }}
            onUpdateCreatorGigs={(updatedGigs) => {
              if (effectiveCreatorEmail) {
                try {
                  localStorage.setItem(`nviel_creator_gigs_${effectiveCreatorEmail}`, JSON.stringify(updatedGigs));
                } catch {}
              }
              if (activeCreatorProfile?.id) {
                try {
                  localStorage.setItem(`nviel_creator_gigs_${activeCreatorProfile.id}`, JSON.stringify(updatedGigs));
                } catch {}
              }
              if (activeCreatorProfile?.creatorType) {
                try {
                  localStorage.setItem(`nviel_creator_gigs_${activeCreatorProfile.creatorType}`, JSON.stringify(updatedGigs));
                } catch {}
              }
              try {
                localStorage.setItem('nviel_creator_gigs_last', JSON.stringify(updatedGigs));
              } catch {}
              if (onUpdateCreator) {
                onUpdateCreator({
                  ...activeCreatorProfile,
                  email: activeCreatorProfile.email || effectiveCreatorEmail || currentUser?.email,
                  gigs: updatedGigs
                });
              }
            }}
            onToggleAcceptingRequests={(isAccepting) => {
              if (effectiveCreatorEmail) {
                try {
                  localStorage.setItem(`nviel_creator_accepting_${effectiveCreatorEmail}`, String(isAccepting));
                } catch {}
              }
              if (onUpdateCreator) {
                onUpdateCreator({
                  ...activeCreatorProfile,
                  email: activeCreatorProfile.email || effectiveCreatorEmail || currentUser?.email,
                  isAcceptingRequests: isAccepting
                });
              }
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 3: BOOKINGS & PRODUCTION WORKSPACE (bookings)                        */}
      {/* ========================================================================= */}
      {hubTab === 'bookings' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-[#0D1730] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase text-amber-600 tracking-wider block">
                Confirmed Client Deliveries & Order History
              </span>
              <h1 className="text-2xl font-black text-teal-950 dark:text-slate-100 mt-0.5">
                Bookings & Production Orders
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Manage active client orders, update production milestones, inspect completed deliveries, and download verified tax invoices.
              </p>
            </div>
          </div>

          {isGuest ? (
            <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-8 sm:p-12 shadow-sm text-center max-w-xl mx-auto space-y-4 my-6">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-500">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 text-xs font-black text-amber-900 dark:text-amber-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Private Escrow & Client Orders</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-teal-950 dark:text-slate-100">
                  Client Bookings Are Confidential
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Confirmed client orders, escrow balances, and tracking milestones are strictly private and isolated to your registered creator account.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-3">
                <button
                  type="button"
                  onClick={() => onOpenLogin?.('INDIVIDUAL_CREATOR')}
                  className="px-5 py-3 bg-teal-950 hover:bg-teal-900 text-amber-300 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-amber-400" />
                  <span>Log In to View Bookings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="px-5 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-teal-950 dark:text-slate-100 font-extrabold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Register Studio</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 bg-white dark:bg-[#0D1730] p-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setWorkSubTab('all')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    workSubTab === 'all'
                      ? 'bg-teal-900 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <span>All Work ({myAllOrders.length})</span>
                </button>

                <button
                  onClick={() => setWorkSubTab('active')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    workSubTab === 'active'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Active Client Jobs ({myActiveOrders.length})</span>
                </button>

                <button
                  onClick={() => setWorkSubTab('proposals')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    workSubTab === 'proposals'
                      ? 'bg-amber-500 text-teal-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 text-teal-950" />
                  <span>Proposals & Quotes ({mySubmittedProposals.length})</span>
                </button>

                <button
                  onClick={() => setWorkSubTab('completed')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    workSubTab === 'completed'
                      ? 'bg-teal-900 text-amber-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Completed History ({myCompletedOrders.length})</span>
                </button>
              </div>

              {/* ACTIVE CLIENT JOBS */}
              {(workSubTab === 'all' || workSubTab === 'active') && (
                <div className="space-y-4">
                  {workSubTab === 'all' && (
                    <h3 className="text-sm font-black text-teal-950 dark:text-slate-100 flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-emerald-600" />
                      <span>Active Jobs in Production ({myActiveOrders.length})</span>
                    </h3>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myActiveOrders.map((ord) => (
                      <div key={ord.id} className="bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-amber-200 dark:border-amber-700/60 shadow-xs space-y-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-extrabold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-900/60 px-2 py-0.5 rounded">
                              {ord.category}
                            </span>
                            <h3 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm mt-1">{ord.title}</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Customer: {ord.customerName} ({ord.customerCity})</p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-400 block">Nviel Escrow</span>
                            <span className="text-base font-black text-emerald-700 dark:text-emerald-400">₹{ord.paidAmount || ord.budgetMax}</span>
                          </div>
                        </div>

                        <div className="bg-[#FAF8F5] dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                          <div className="flex justify-between text-slate-600 dark:text-slate-300 font-bold">
                            <span>Order & Delivery Stage:</span>
                            <span className="text-amber-700 dark:text-amber-400 font-bold">
                              {ord.deliveryLogistics
                                ? getDeliveryStatusMeta(ord.deliveryLogistics.currentStatus).labelEn
                                : (ord.status || 'In Production').replace(/_/g, ' ')}
                            </span>
                          </div>
                          {ord.deliveryLogistics ? (
                            <p className="text-[11px] font-medium text-teal-800 dark:text-cyan-300">
                              Partner: {ord.deliveryLogistics.partner}
                              {ord.deliveryLogistics.riderName ? ` · ${ord.deliveryLogistics.riderName}` : ''} ·{' '}
                              <span className="font-mono">{ord.deliveryLogistics.trackingNumber}</span>
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-500 italic">
                              Funds secured in Nviel Escrow. Book pickup partner when ready for dispatch.
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap text-xs">
                          <button
                            onClick={() => setTrackingRequest(ord)}
                            className="px-3.5 py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5"
                          >
                            <Truck className="w-3.5 h-3.5 text-amber-400" />
                            <span>{ord.deliveryLogistics ? 'Manage Pickup & Delivery' : 'Book Pickup & Logistics'}</span>
                          </button>
                          <button
                            onClick={() => setUpdatingRequest(ord)}
                            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black rounded-xl text-xs cursor-pointer shadow-xs"
                          >
                            + Add Progress Update
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {myActiveOrders.length === 0 && workSubTab === 'active' && (
                    <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 space-y-2">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No active client jobs in progress right now.</p>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">When customers place orders or accept your quotes, they will appear here live with escrow status.</p>
                    </div>
                  )}
                </div>
              )}

              {/* SUBMITTED PROPOSALS */}
              {(workSubTab === 'all' || workSubTab === 'proposals') && (
                <div className="space-y-4">
                  {workSubTab === 'all' && (
                    <h3 className="text-sm font-black text-teal-950 dark:text-slate-100 flex items-center gap-2 pt-2">
                      <Send className="w-4 h-4 text-amber-500" />
                      <span>Submitted Quotes & Proposals ({mySubmittedProposals.length})</span>
                    </h3>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {mySubmittedProposals.map((req) => {
                      const myBid = req.bids?.find((b) => isMyBid(b));
                      return (
                        <div key={req.id} className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-xs space-y-3 flex flex-col justify-between">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                                {req.category}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                Proposal Submitted
                              </span>
                            </div>
                            <h3 className="text-base font-extrabold text-teal-950 dark:text-slate-100">{req.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#FAF8F5] dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                              "{req.rawDescription}"
                            </p>
                          </div>

                          {myBid && (
                            <div className="bg-amber-50/60 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200/60 dark:border-amber-800/60 space-y-1 text-xs">
                              <div className="flex justify-between font-bold text-teal-950 dark:text-slate-100">
                                <span>Your Quote: <strong className="text-emerald-700 dark:text-emerald-400">₹{myBid.priceQuote}</strong></span>
                                <span>Turnaround: <strong>{myBid.completionDays} Days</strong></span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">"{myBid.proposalNote}"</p>
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-xs text-slate-500 dark:text-slate-400">Customer: <strong>{req.customerName}</strong> ({req.customerCity})</span>
                            {myBid && (
                              <button
                                type="button"
                                onClick={() => setChatTarget({ request: req, bid: myBid })}
                                className="px-3.5 py-1.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl transition-all flex items-center space-x-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                                <span>Chat Customer</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {mySubmittedProposals.length === 0 && workSubTab === 'proposals' && (
                    <div className="bg-white dark:bg-[#0D1730] p-6 sm:p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                      <Send className="w-8 h-8 text-amber-500 mx-auto opacity-70" />
                      <h4 className="text-sm font-extrabold text-teal-950 dark:text-slate-100">No proposals submitted yet</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Review customer requests in the Requests feed or Studio dashboard to submit your customized quotes. All your proposals and chats are strictly private.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* COMPLETED HISTORY */}
              {(workSubTab === 'all' || workSubTab === 'completed') && (
                <div className="space-y-4">
                  {workSubTab === 'all' && (
                    <h3 className="text-sm font-black text-teal-950 dark:text-slate-100 flex items-center gap-2 pt-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Completed Deliveries & Invoices ({myCompletedOrders.length})</span>
                    </h3>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myCompletedOrders.map((ord) => (
                      <div key={ord.id} className="bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 shadow-xs space-y-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-extrabold text-emerald-900 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded uppercase">
                              {ord.category}
                            </span>
                            <h3 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm mt-1">{ord.title}</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Customer: {ord.customerName} ({ord.customerCity})</p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-400 block">Payout Settled</span>
                            <span className="text-base font-black text-emerald-700 dark:text-emerald-400">₹{ord.paidAmount || ord.budgetMax}</span>
                          </div>
                        </div>

                        <div className="bg-emerald-50/50 dark:bg-emerald-950/30 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900/40 text-xs space-y-1">
                          <div className="flex justify-between font-bold text-emerald-900 dark:text-emerald-200">
                            <span>Status:</span>
                            <span className="uppercase font-black">Delivered & Settled</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Bank payout cleared. Customer confirmed receipt of custom order.
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap text-xs">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceReq(ord)}
                            className="px-3.5 py-2 bg-teal-950 hover:bg-teal-900 text-amber-300 font-extrabold rounded-xl text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"
                          >
                            <DollarSign className="w-3.5 h-3.5 text-amber-400" />
                            <span>View Tax Invoice</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrackingRequest(ord)}
                            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-teal-950 dark:text-slate-100 font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1"
                          >
                            <Truck className="w-3.5 h-3.5 text-amber-500" />
                            <span>Tracking History</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {myCompletedOrders.length === 0 && workSubTab === 'completed' && (
                    <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 space-y-2">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No completed orders yet.</p>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto">Delivered and fulfilled orders will be archived here permanently along with full tax invoice records.</p>
                    </div>
                  )}
                </div>
              )}

              {myAllOrders.length === 0 && workSubTab === 'all' && (
                <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 space-y-2">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No client orders or proposals in your ledger yet.</p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">Explore open customer requests or create your Gigs to start receiving client bookings.</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 4: MESSAGES & CLIENT INQUIRIES (messages)                            */}
      {/* ========================================================================= */}
      {hubTab === 'messages' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-[#0D1730] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2">
            <span className="text-xs font-extrabold uppercase text-amber-600 tracking-wider block">
              Direct Client Communications
            </span>
            <h1 className="text-2xl font-black text-teal-950 dark:text-slate-100">
              Messages
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Direct pre-order negotiations, specification confirmations, and customer support.
            </p>
          </div>

          {isGuest ? (
            <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-8 sm:p-12 shadow-sm text-center max-w-xl mx-auto space-y-4 my-6">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-500">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/50 text-xs font-black text-amber-900 dark:text-amber-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Encrypted Client Chats</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-teal-950 dark:text-slate-100">
                  Client Messages Are Confidential
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Direct client communications, custom specifications, and pre-order chats are encrypted and private to each verified creator account. Please log in as an Individual Creator or Small Business to access your inbox.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-3">
                <button
                  type="button"
                  onClick={() => onOpenLogin?.('INDIVIDUAL_CREATOR')}
                  className="px-5 py-3 bg-teal-950 hover:bg-teal-900 text-amber-300 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-amber-400" />
                  <span>Log In to View Messages</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="px-5 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-teal-950 dark:text-slate-100 font-extrabold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Register Studio</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-4 shadow-sm space-y-3">
              {requests.filter((r) => r.bids.some((b) => isMyBid(b)) || isMyOrder(r)).length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {requests
                    .filter((r) => r.bids.some((b) => isMyBid(b)) || isMyOrder(r))
                    .map((req) => {
                      const myBid: CreatorBid =
                        req.bids.find((b) => isMyBid(b)) || {
                          id: `bid-inq-${req.id}`,
                          requestId: req.id,
                          creatorId: currentCreator.id,
                          creatorType: currentCreator.creatorType,
                          businessName: currentCreator.businessName,
                          creatorName: currentCreator.name,
                          creatorEmail: currentCreator.email,
                          creatorCity: currentCreator.city,
                          creatorState: currentCreator.state,
                          creatorRating: currentCreator.rating,
                          creatorReviewsCount: currentCreator.reviewsCount,
                          creatorBadge: currentCreator.badge,
                          creatorAvatar: currentCreator.avatar,
                          priceQuote: req.budgetMax || 1500,
                          completionDays: req.deadlineDays || 5,
                          proposalNote: 'Direct customer inquiry',
                          createdAt: req.createdAt || 'Just now',
                          matchedRadius: 'same_city'
                        };
                      return (
                        <div
                          key={req.id}
                          onClick={() => setChatTarget({ request: req, bid: myBid })}
                          className="p-4 hover:bg-[#FAF8F5] dark:hover:bg-slate-900/60 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center space-x-3.5 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-teal-900 text-amber-400 font-black text-base flex items-center justify-center shrink-0">
                              {req.customerName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm line-clamp-2">{req.customerName}</h4>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  #{req.id.slice(0, 8)}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-300 line-clamp-2">{req.title}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 tabular-nums">
                                Quote: ₹{myBid.priceQuote.toLocaleString('en-IN')} · {myBid.completionDays} Days turnaround
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-3 py-1 bg-amber-500 text-teal-950 font-black text-xs rounded-xl flex items-center gap-1">
                              <MessageSquare className="w-3.5 h-3.5" /> Chat
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="p-6 sm:p-8 text-center text-slate-500 space-y-2">
                  <MessageSquare className="w-8 h-8 text-amber-500 mx-auto opacity-80" />
                  <p className="text-sm font-semibold text-teal-950 dark:text-slate-100">No active conversations yet.</p>
                  <p className="text-xs text-slate-500">Submit proposals on customer requests to start chatting directly with buyers.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 5: CUSTOMER REQUEST FEED (requests)                                   */}
      {/* ========================================================================= */}
      {(hubTab as any) === 'requests' && (
        <div className="space-y-5">
          {/* Search & Location Filter Bar */}
          <div className="bg-white dark:bg-[#0D1730] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-teal-950 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  <span>Customer Requests Marketplace Feed</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customers post custom craft orders. Submit your price quote & turnaround. Nviel secures payment in escrow upon acceptance.
                </p>
              </div>

              {/* Location Distance Filters (4-Tier India Geo-Cascade + International) */}
              <div className="flex items-center space-x-1 overflow-x-auto scrollbar-none shrink-0">
                <button
                  onClick={() => setSelectedRadius('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedRadius === 'all'
                      ? 'bg-teal-900 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  All Leads ({openRequests.length})
                </button>
                <button
                  onClick={() => setSelectedRadius('same_city')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedRadius === 'same_city'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  Nearby & City ({effectiveLocation.city})
                </button>
                <button
                  onClick={() => setSelectedRadius('nearby_cities')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedRadius === 'nearby_cities'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  Nearby Cities (&le;200km)
                </button>
                <button
                  onClick={() => setSelectedRadius('state')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedRadius === 'state'
                      ? 'bg-amber-500 text-teal-950 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  State ({effectiveLocation.state})
                </button>
                <button
                  onClick={() => setSelectedRadius('all_india')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedRadius === 'all_india'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  Pan-India & Intl
                </button>
              </div>
            </div>

            {/* Search Input Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer requests by title, materials, specifications, city, country..."
                className="w-full pl-10 pr-4 py-2.5 bg-[#FAF8F5] dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Requests Feed Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRequests.map((req) => {
              const isIntlReq = Boolean(req.isInternationalOrder) || !isIndiaCountry(req.customerCountry);
              const evalRes = evaluateCreatorForRequest(req, activeCreatorProfile, isIntlReq);
              const isSameCity = !isIntlReq && evalRes.tier === 'same_city';
              const reqDistanceKm = evalRes.distanceKm;
              const isAccepted = hasAcceptedOrBid(req);
              const isDirectlyAssignedToMe = req.currentAssignedCreatorId === currentCreator.id && req.status === 'open';

              return (
                <div
                  key={req.id}
                  className={`bg-white dark:bg-slate-800/80 rounded-2xl p-5 shadow-xs transition-all space-y-3 flex flex-col justify-between ${
                    isDirectlyAssignedToMe
                      ? 'border-2 border-amber-500 ring-2 ring-amber-400/20 bg-amber-50/10 dark:bg-amber-950/20'
                      : isAccepted
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/15 dark:bg-emerald-950/20'
                      : 'border border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                          {req.category}
                        </span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-cyan-300 border border-teal-200 dark:border-teal-800">
                          {evalRes.skillMatchScore}% Skill Fit
                        </span>
                        {isDirectlyAssignedToMe && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-amber-500 text-teal-950 flex items-center gap-1">
                            <Radio className="w-3 h-3" /> Direct 15m SLA
                          </span>
                        )}
                      </div>

                      {isIntlReq ? (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 flex items-center gap-1 border border-indigo-200/70 dark:border-indigo-800">
                          <Globe className="w-3 h-3" /> Intl: {req.customerCity ? `${req.customerCity}, ` : ''}{req.customerCountry}
                        </span>
                      ) : isSameCity ? (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center gap-1 border border-emerald-200/60 dark:border-emerald-800">
                          <MapPin className="w-3 h-3" /> {req.customerCity} {reqDistanceKm !== null ? `· ${reqDistanceKm} km` : ''}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {req.customerCity}, {req.customerState} {reqDistanceKm !== null ? `(${reqDistanceKm} km)` : ''}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-teal-950 dark:text-slate-100">{req.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-[#FAF8F5] dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                      "{req.rawDescription}"
                    </p>

                    {/* Customer Specs (Size, Color, Quality) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {req.requestedSize && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600">
                          📐 {req.requestedSize}
                        </span>
                      )}
                      {req.requestedColor && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600">
                          🎨 {req.requestedColor}
                        </span>
                      )}
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                        💎 {req.qualityTier || 'Good Quality'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-normal">Budget: </span>
                        <span className="text-emerald-700 dark:text-emerald-400 text-sm font-black">₹{req.budgetMax} Up to</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 font-normal flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> {req.deadlineDays} Days Limit
                      </div>
                    </div>

                    {isDirectlyAssignedToMe ? (
                      <button
                        type="button"
                        onClick={() => setIncomingModalRequest(req)}
                        className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Accept or Decline (15-Min SLA)</span>
                      </button>
                    ) : isAccepted ? (
                      <div className="flex gap-2">
                        <div className="flex-1 py-2.5 px-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-extrabold text-xs rounded-xl text-center flex items-center justify-center gap-1.5 border border-emerald-300 dark:border-emerald-800">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Request Accepted</span>
                        </div>
                        {(() => {
                          const existingBid = req.bids.find((b) => isMyBid(b)) || {
                            id: `bid-${req.id}`,
                            requestId: req.id,
                            creatorId: currentCreator.id,
                            creatorName: currentCreator.name,
                            creatorCity: effectiveLocation.city,
                            priceQuote: req.budgetMax,
                            completionDays: req.deadlineDays,
                            proposalNote: 'Accepted customer request'
                          } as CreatorBid;
                          return (
                            <button
                              type="button"
                              onClick={() => setChatTarget({ request: req, bid: existingBid })}
                              className="px-4 py-2.5 bg-teal-950 hover:bg-teal-900 text-amber-300 font-black text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5 shrink-0 cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4 text-amber-400" />
                              <span>Chat Customer</span>
                            </button>
                          );
                        })()}
                      </div>
                    ) : (
                      <button
                        onClick={() => handleOpenBidModal(req)}
                        className="w-full py-3 px-4 bg-gradient-to-r from-teal-900 to-teal-950 hover:from-amber-500 hover:to-amber-600 hover:text-teal-950 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2 group cursor-pointer active:scale-95"
                      >
                        <CheckCircle2 className="w-4 h-4 text-amber-400 group-hover:text-teal-950 transition-colors" />
                        <span>{isGuest ? 'Log In to Accept' : (language === 'hi' ? 'कस्टमर अनुरोध स्वीकार करें' : 'Accept Customer Request')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredRequests.length === 0 && (
              <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center text-slate-500 dark:text-slate-400 col-span-2 space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No open requests matching these filters right now.</p>
                <p className="text-xs text-slate-500">Try clearing search terms or changing location filters to All Requests.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 4: EARNINGS & PAYMENTS LEDGER (earnings)                              */}
      {/* ========================================================================= */}
      {(hubTab as any) === 'earnings' && currentUser && (
        <CreatorPaymentsDashboard 
          currentUser={currentUser} 
          onUpdateUser={(updated) => {
            if (onUpdateUser) {
              onUpdateUser(updated);
            }
          }} 
        />
      )}

      {/* ========================================================================= */}
      {/* VIEW 6: CREATOR PROFILE, PORTFOLIO & REVIEWS (account)                     */}
      {/* ========================================================================= */}
      {hubTab === 'account' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Header Identity Banner */}
          <div className="bg-white dark:bg-[#0D1730] p-4 sm:p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5">
              <img
                src={resolvedCreatorAvatar}
                alt={activeCreatorProfile.name}
                className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400 shadow-sm shrink-0"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-black text-teal-950 dark:text-slate-100">
                    {isGuest ? 'Creator & Small Business Portal' : (activeCreatorProfile.businessName || activeCreatorProfile.name)}
                  </h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    isGuest ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  }`}>
                    {isGuest ? 'Guest Preview Mode' : 'Verified Studio'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  {isGuest ? (
                    <span>Browsing in Guest Mode • <strong className="text-amber-700 dark:text-amber-400">Account login required for private studio settings</strong></span>
                  ) : (
                    <span>Logged in as <span className="font-bold text-teal-950 dark:text-slate-200">{currentUser?.email || activeCreatorProfile.email || 'Signed-in studio account'}</span></span>
                  )}
                </p>
              </div>
            </div>

            {isGuest ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenLogin?.('INDIVIDUAL_CREATOR')}
                  className="px-4 py-2.5 bg-teal-950 hover:bg-teal-900 text-amber-300 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogIn className="w-4 h-4 text-amber-400" />
                  <span>Log In as Creator</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Register Studio</span>
                </button>
              </div>
            ) : onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-extrabold text-xs rounded-xl border border-rose-200 dark:border-rose-800 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            ) : null}
          </div>

          {/* Dual-Pane Responsive Architecture */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Left Sidebar Menu Options */}
            <div className="lg:col-span-1 bg-white dark:bg-[#0D1730] p-3 rounded-3xl border border-slate-200/90 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 px-3 py-2 block tracking-wider">
                Settings Workspace
              </span>
              <div className="space-y-0.5">
                {[
                  { id: 'profile', label: isHi ? 'प्रोफाइल' : 'Profile', icon: User, desc: isHi ? 'व्यक्तिगत जानकारी' : 'Personal information' },
                  { id: 'business', label: isHi ? 'व्यापार / स्टूडियो' : 'Business / Studio', icon: Building2, desc: isHi ? 'स्टूडियो विवरण' : 'Studio configuration' },
                  { id: 'kyc', label: isHi ? 'सत्यापन / KYC' : 'Verification / KYC', icon: ShieldCheck, desc: isHi ? 'आधार और पैन सत्यापन' : 'Government ID checks' },
                  { id: 'finances', label: isHi ? 'वित्त और भुगतान' : 'Finances & Payouts', icon: DollarSign, desc: isHi ? 'बैलेंस और एस्क्रो' : 'Earnings & repayment' },
                  { id: 'history', label: isHi ? 'भुगतान इतिहास' : 'Payment History', icon: FileText, desc: isHi ? 'ऑडिट लॉग्स' : 'Transaction ledger' },
                  { id: 'withdraw', label: isHi ? 'पैसे निकालना' : 'Withdraw Money', icon: ArrowRightLeft, desc: isHi ? 'बैंक ट्रांसफर' : 'Withdraw earnings' },
                  { id: 'payouts', label: isHi ? 'भुगतान खाते' : 'Payout Accounts', icon: Briefcase, desc: isHi ? 'बैंक और यूपीआई गंतव्य' : 'UPI & bank credentials' },
                  { id: 'security', label: isHi ? 'सुरक्षा और 2FA' : 'Security & 2FA', icon: Lock, desc: isHi ? 'पासवर्ड और 2FA' : 'Account access controls' },
                  { id: 'notifications', label: isHi ? 'सूचनाएं' : 'Notifications', icon: Bell, desc: isHi ? 'अलर्ट प्राथमिकताएं' : 'System alerts & channels' },
                  { id: 'language', label: isHi ? 'भाषा / Language' : 'Language / भाषा', icon: Globe, desc: isHi ? 'भाषा बदलें' : 'Select app language' },
                  { id: 'support', label: isHi ? 'मदद और सहायता' : 'Help & Support', icon: HelpCircle, desc: isHi ? 'सामान्य प्रश्न और टिकट' : 'FAQs & ticketing logs' }
                ].map((item) => {
                  const IconComp = item.icon;
                  const isActive = activeAccountSection === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveAccountSection(item.id as any)}
                      className={`w-full text-left px-3.5 py-3 rounded-2xl flex items-center gap-3 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-teal-900 text-white shadow-md ring-1 ring-teal-800'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <IconComp className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400 dark:text-slate-500'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-black line-clamp-2 leading-none">{item.label}</p>
                        <p className={`text-[10px] line-clamp-2 mt-0.5 font-semibold ${isActive ? 'text-teal-200' : 'text-slate-400 dark:text-slate-500'}`}>
                          {item.desc}
                        </p>
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 ml-auto shrink-0 opacity-40 group-hover:opacity-100 ${isActive ? 'text-amber-400' : ''}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Pane Viewport */}
            <div className="lg:col-span-3 bg-white dark:bg-[#0D1730] p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm min-h-[300px] lg:min-h-[400px]">
              {/* ==================================== */}
              {/* SECTION 1: PROFILE UPDATES           */}
              {/* ==================================== */}
              {activeAccountSection === 'profile' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Profile Settings
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manage your personal artisan representation, delivery scopes, and rates visible to buyers.
                    </p>
                  </div>

                  <form onSubmit={(e) => {
                    e.preventDefault();
                    const updatedCreator: CreatorProfile = {
                      ...currentCreator,
                      name: profileName,
                      email: profileEmail,
                      city: profileCity,
                      state: profileState,
                      bio: profileBio,
                      startingPrice: profileStartingPrice,
                      turnaroundDays: profileTurnaround,
                      shippingScope: profileShipping
                    };
                    if (onUpdateCreator) onUpdateCreator(updatedCreator);
                    setSuccessMessage('Artisan Profile details updated successfully on NVIEL!');
                    setTimeout(() => setSuccessMessage(''), 4000);
                  }} className="space-y-4">
                    {successMessage && (
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500 text-emerald-900 dark:text-emerald-200 rounded-2xl flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold">{successMessage}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                          Full Name / Owner Name
                        </label>
                        <input
                          type="text"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                          Contact Email Address
                        </label>
                        <input
                          type="email"
                          value={profileEmail}
                          onChange={(e) => setProfileEmail(e.target.value)}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                          required
                        />
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase">
                            Studio Geolocation & City
                          </span>
                          <p className="text-[11px] text-slate-500">
                            Automatic request matching utilizes your live GPS coordinates to assign orders.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleSetRealtimeGpsLocation}
                          disabled={isDetectingCreatorGps}
                          className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold text-[11px] rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Navigation className={`w-3.5 h-3.5 ${isDetectingCreatorGps ? 'animate-spin text-amber-300' : 'text-amber-300'}`} />
                          <span>{isDetectingCreatorGps ? 'Detecting GPS...' : 'Use Real-Time GPS'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">City</label>
                          <input
                            type="text"
                            value={profileCity}
                            onChange={(e) => setProfileCity(e.target.value)}
                            className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">State</label>
                          <input
                            type="text"
                            value={profileState}
                            onChange={(e) => setProfileState(e.target.value)}
                            className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Bio / Story</label>
                      <textarea
                        rows={3}
                        value={profileBio}
                        onChange={(e) => setProfileBio(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Starting Price (₹)</label>
                        <input
                          type="number"
                          value={profileStartingPrice}
                          onChange={(e) => setProfileStartingPrice(Number(e.target.value))}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Standard Turnaround</label>
                        <input
                          type="text"
                          value={profileTurnaround}
                          onChange={(e) => setProfileTurnaround(e.target.value)}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Shipping Scope</label>
                        <input
                          type="text"
                          value={profileShipping}
                          onChange={(e) => setProfileShipping(e.target.value)}
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
                    >
                      Save Profile Updates
                    </button>
                  </form>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 2: BUSINESS CONFIGURATION    */}
              {/* ==================================== */}
              {activeAccountSection === 'business' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Creator/Business Information
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure your official business credentials, registered address, and MSME category.
                    </p>
                  </div>

                  <form onSubmit={(e) => {
                    e.preventDefault();
                    const updatedCreator: CreatorProfile = {
                      ...currentCreator,
                      businessName: businessName,
                      workshopAddress: businessAddress
                    };
                    if (onUpdateCreator) onUpdateCreator(updatedCreator);
                    setBusinessSaved(true);
                    setTimeout(() => setBusinessSaved(false), 4000);
                  }} className="space-y-4">
                    {businessSaved && (
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500 text-emerald-900 dark:text-emerald-200 rounded-2xl flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold">Business and MSME configuration saved successfully!</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1 font-serif">
                        Registered Business / Studio Name
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Das handwoven looms & textiles"
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                        required
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase font-serif">
                          Official Registered Address / Workshop Location
                        </label>
                        <button
                          type="button"
                          onClick={handleSetRealtimeGpsLocation}
                          disabled={isDetectingCreatorGps}
                          className="text-[11px] font-bold text-teal-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Navigation className={`w-3 h-3 ${isDetectingCreatorGps ? 'animate-spin' : ''}`} />
                          <span>{isDetectingCreatorGps ? 'Locking GPS...' : 'Auto-Fill with Live GPS'}</span>
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={businessAddress}
                        onChange={(e) => setBusinessAddress(e.target.value)}
                        placeholder="Complete postal address for billing, tax invoices & automated dispatch"
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1 font-serif flex items-center gap-1">
                        <span>MSME Udyam Registration Number</span>
                        <span className="text-[10px] text-slate-400 capitalize">(Optional but highly recommended)</span>
                      </label>
                      <input
                        type="text"
                        value={businessUdyam}
                        onChange={(e) => setBusinessUdyam(e.target.value)}
                        placeholder="e.g. UDYAM-MH-12-0012345"
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
                      />
                      <span className="text-[10px] text-slate-400 block mt-1 leading-snug">
                        Linking your official Udyam MSME number unlocks special escrow protection rates and direct support priority on NVIEL.
                      </span>
                    </div>

                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
                    >
                      Save Business Information
                    </button>
                  </form>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 3: KYC & DOCUMENT CHECKS     */}
              {/* ==================================== */}
              {activeAccountSection === 'kyc' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Verification & Government KYC
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Verify your identity via real-time government databases to unlock unlimited bank withdrawals and high-priority escrow releases.
                    </p>
                  </div>

                  <AadhaarPanVerifier
                    initialAadhaar={aadhaarNumber}
                    initialPan={panNumber}
                    initialName={profileName}
                    initialCity={profileCity}
                    initialState={profileState}
                    userType={currentCreator?.creatorType || 'individual_artist'}
                    onVerifiedDocs={(docs) => {
                      setAadhaarNumber(docs.aadhaarNumber);
                      setAadhaarVerified(docs.aadhaarVerified);
                      setPanNumber(docs.panNumber);
                      setPanVerified(docs.panVerified);
                      if (onUpdateCreator && currentCreator) {
                        onUpdateCreator({
                          ...currentCreator,
                          verified: docs.aadhaarVerified && docs.panVerified
                        });
                      }
                    }}
                  />
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 4: FINANCES & LEDGER DETAILS  */}
              {/* ==================================== */}
              {activeAccountSection === 'finances' && currentUser && (
                <div className="space-y-4 sm:space-y-6">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                        Finances & Payouts
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Real-time NVIEL Escrow holdings, available settlement balance, and onboarding repayment schedules.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setActiveAccountSection('withdraw')}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-lg shadow-xs"
                      >
                        Withdraw Now
                      </button>
                      <button
                        onClick={() => setActiveAccountSection('history')}
                        className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg"
                      >
                        Ledger History
                      </button>
                    </div>
                  </div>

                  {/* Financial Metrics Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/50">
                      <span className="text-[10px] font-black text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block">Available Balance</span>
                      <span className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400 mt-1 block">₹{availableBalance.toLocaleString('en-IN')}</span>
                      <span className="text-[9px] text-slate-400 mt-0.5 block">Cleared & ready for direct withdrawal</span>
                    </div>

                    <div className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-100 dark:border-amber-900/50">
                      <span className="text-[10px] font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider block">Pending Escrow Balance</span>
                      <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">₹{escrowBalance.toLocaleString('en-IN')}</span>
                      <span className="text-[9px] text-slate-400 mt-0.5 block">Held securely in customer escrow contracts</span>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">Lifetime Earnings</span>
                      <span className="text-2xl font-black font-mono text-slate-800 dark:text-slate-200 mt-1 block">₹{(availableBalance + withdrawnBalance).toLocaleString('en-IN')}</span>
                      <span className="text-[9px] text-slate-400 mt-0.5 block">Cleared: ₹{availableBalance} | Withdrawn: ₹{withdrawnBalance}</span>
                    </div>
                  </div>

                  {/* Onboarding Fee repayment tracker */}
                  {(() => {
                    const onb = currentUser?.onboardingFee;
                    const isBiz = currentUser?.creatorType === 'small_business' || Boolean(currentUser?.businessName);
                    const totalFeeAmt = onb?.amount || (isBiz ? 1500 : 1000);
                    const recAmt = onb?.recoveredAmount || 0;
                    const remAmt = onb?.remainingAmount ?? Math.max(0, totalFeeAmt - recAmt);
                    const isRealPaid = (onb?.status === 'PAID' || onb?.status === 'COMPLETED' || remAmt === 0) && recAmt >= totalFeeAmt;
                    const is6MonthPlan = onb?.paymentPlan === 'EARN_AND_PAY' || onb?.repaymentPlanStatus === 'ACTIVE' || (recAmt >= 0 && remAmt > 0);

                    return (
                      <div className="p-5 bg-[#FAF8F5] dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                          <div>
                            <span className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 block">Onboarding Fee Status</span>
                            <h4 className="font-extrabold text-sm text-teal-950 dark:text-teal-200 mt-0.5">₹{totalFeeAmt.toLocaleString('en-IN')} {isBiz ? 'Small Business' : 'Creator'} Onboarding Fee</h4>
                          </div>
                          <span className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-lg ${
                            isRealPaid 
                              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200' 
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                          }`}>
                            {isRealPaid ? 'PAID (100% Verified)' : is6MonthPlan ? `Earn & Pay Active (₹${recAmt} Verified)` : 'Payment Pending'}
                          </span>
                        </div>

                        {isRealPaid ? (
                          <div className="space-y-2">
                            <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                              ✓ Your one-time onboarding contribution of ₹{totalFeeAmt.toLocaleString('en-IN')} has been fully settled and confirmed into the platform financial ledger. No automatic escrow deductions active.
                            </p>
                            {(onb?.utr || onb?.transactionId) && (
                              <div className="text-[11px] font-mono text-slate-500">
                                Verified Reference / UTR: <strong className="text-slate-700 dark:text-slate-300">{onb.utr || onb.transactionId}</strong>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                            <div className="flex justify-between font-bold">
                              <span>Repayment Progress: ₹{recAmt} / ₹{totalFeeAmt.toLocaleString('en-IN')} Collected</span>
                              <span>{Math.min(100, Math.round((recAmt / totalFeeAmt) * 100))}% Repaid</span>
                            </div>
                            <div className="h-3 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full overflow-hidden p-0.5">
                              <div
                                className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all"
                                style={{ width: `${Math.min(100, (recAmt / totalFeeAmt) * 100)}%` }}
                              />
                            </div>
                            <div className="text-[11px] text-slate-500 leading-relaxed space-y-1">
                              <p>
                                Remaining balance: <strong className="text-amber-800 dark:text-amber-300 font-mono">₹{remAmt}</strong>. Under the Earn & Pay creator repayment schedule, deductions are collected from incoming order payouts, or you can pay in real-time via UPI/Bank anytime.
                              </p>
                              {onb?.utr && (
                                <p className="font-mono text-[10px] text-slate-400">
                                  Last Verified UTR: {onb.utr}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setShowRealtimePaymentModal(true)}
                                className="px-4 py-2.5 bg-teal-900 hover:bg-teal-950 text-white font-extrabold text-[11px] rounded-xl flex items-center gap-2 shadow-md transition-colors cursor-pointer"
                              >
                                <ShieldCheck className="w-4 h-4 text-amber-400" />
                                <span>Pay Real-Time Installment / Balance (₹{Math.min(remAmt, isBiz ? 250 : 167)} - ₹{remAmt})</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  </div>
                )}

              {/* ==================================== */}
              {/* SECTION 5: DETAILED PAYMENT & ORDER HISTORY */}
              {/* ==================================== */}
              {activeAccountSection === 'history' && (
                <div className="space-y-6">
                  {/* Order History Section */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                          Client Orders & Tax Invoices ({myAllOrders.length})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Permanent, private order ledger for your studio login. Orders remain permanently visible across sessions.
                        </p>
                      </div>
                      <span className="px-3 py-1 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 text-xs font-black rounded-xl">
                        {myCompletedOrders.length} Completed
                      </span>
                    </div>

                    {myAllOrders.length === 0 ? (
                      <div className="bg-slate-50 dark:bg-slate-900/40 p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-500 space-y-1">
                        <p className="text-sm font-semibold">No order records found for this account yet.</p>
                        <p className="text-xs text-slate-400">Accepted quotes and client orders will be permanently archived here.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {myAllOrders.map((ord) => (
                          <div key={ord.id} className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs space-y-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <span className="text-[9px] font-extrabold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-900/60 px-2 py-0.5 rounded uppercase">
                                  {ord.category}
                                </span>
                                <h4 className="font-extrabold text-teal-950 dark:text-slate-100 text-xs mt-1">{ord.title}</h4>
                                <p className="text-[11px] text-slate-500">Customer: {ord.customerName} ({ord.customerCity})</p>
                              </div>
                              <div className="text-right">
                                <span className="text-[10px] text-slate-400 block">Total Value</span>
                                <span className="text-sm font-black text-emerald-700 dark:text-emerald-400 font-mono">
                                  ₹{ord.paidAmount || ord.budgetMax}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                ord.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}>
                                {ord.status === 'completed' ? 'Delivered & Paid' : (ord.status || 'Active')}
                              </span>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedInvoiceReq(ord)}
                                  className="px-2.5 py-1 bg-teal-950 hover:bg-teal-900 text-amber-300 font-extrabold rounded-lg text-[10px] cursor-pointer flex items-center gap-1 shadow-xs"
                                >
                                  <DollarSign className="w-3 h-3 text-amber-400" />
                                  <span>Invoice</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTrackingRequest(ord)}
                                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-teal-950 dark:text-slate-100 font-bold rounded-lg text-[10px] cursor-pointer"
                                >
                                  <span>Tracking</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Financial Transactions Section */}
                  <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                        Ledger Transaction Log
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Unified list of all completed orders, onboarding contributions, repayment deductions, and bank withdrawals.
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase text-slate-400">
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Ref ID</th>
                            <th className="py-2.5 px-3">Method</th>
                            <th className="py-2.5 px-3">Amount</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                          {/* Dynamic list combining onboarding and custom transactions */}
                          {[
                            ...((currentUser?.onboardingFee?.recoveredAmount || 0) > 0 && (currentUser?.onboardingFee?.utr || currentUser?.onboardingFee?.transactionId) ? [{
                              id: currentUser.onboardingFee.utr || currentUser.onboardingFee.transactionId || 'TXN-ONB-LEDGER',
                              date: currentUser.onboardingFee.paymentDateTimestamp || Date.now(),
                              type: (currentUser.onboardingFee.recoveredAmount || 0) >= 1000 ? 'Onboarding Fee Full Settlement' : `Onboarding Fee Real-Time Installment (₹${currentUser.onboardingFee.recoveredAmount})`,
                              method: currentUser.onboardingFee.utr ? 'Verified UPI / Bank' : 'Online Gateway',
                              amount: currentUser.onboardingFee.recoveredAmount || 0,
                              status: 'SUCCESS'
                            }] : []),
                            ...customTransactions
                          ].map((tx) => (
                            <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-3 px-3 font-medium text-slate-600 dark:text-slate-400">
                                {formatDisplayDate(tx.date)}
                              </td>
                              <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100">
                                {tx.type}
                              </td>
                              <td className="py-3 px-3 font-mono text-[10px] text-slate-400">{tx.id}</td>
                              <td className="py-3 px-3 text-slate-500">{tx.method}</td>
                              <td className="py-3 px-3 font-black font-mono text-slate-800 dark:text-slate-200">
                                ₹{tx.amount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-3">
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded text-[10px] font-black uppercase">
                                  {tx.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 6: WITHDRAW MONEY            */}
              {/* ==================================== */}
              {activeAccountSection === 'withdraw' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Withdraw Earnings
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submit a direct settlement transfer request from your Available Balance to your connected bank account or UPI ID.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 bg-teal-50/60 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/50 rounded-2xl flex flex-col justify-center">
                      <span className="text-[10px] font-black uppercase text-teal-800 tracking-wider">Cleared Available Balance</span>
                      <span className="text-xl sm:text-2xl font-black font-mono text-teal-900 dark:text-teal-200 mt-1 block">₹{availableBalance.toLocaleString('en-IN')}</span>
                      <span className="text-[10px] text-slate-400 block mt-1">Cleared payouts, free from buyer escrow disputes.</span>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border rounded-2xl flex flex-col justify-center">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Settled Outflows</span>
                      <span className="text-xl sm:text-2xl font-black font-mono text-slate-500 mt-1 block">₹{withdrawnBalance.toLocaleString('en-IN')}</span>
                      <span className="text-[10px] text-slate-400 block mt-1">Total lifetime withdrawn earnings.</span>
                    </div>
                  </div>

                  <form onSubmit={(e) => {
                    e.preventDefault();
                    setWithdrawError('');
                    setWithdrawSuccess('');
                    const amt = Number(withdrawAmount);
                    if (isNaN(amt) || amt <= 0) {
                      setWithdrawError('Please specify a valid positive withdrawal amount.');
                      return;
                    }
                    if (amt > availableBalance) {
                      setWithdrawError(`Insufficient cleared balance. Available ledger balance for withdrawal: ₹${availableBalance.toLocaleString('en-IN')}.`);
                      return;
                    }
                    setWithdrawError(
                      'Payouts are released directly from completed server escrow orders after buyer delivery confirmation. No manual bank transfer gateway is enabled for self-service client withdrawals.'
                    );
                  }} className="space-y-4">
                    {withdrawError && <div className="p-3 bg-rose-50 text-rose-800 border rounded-xl text-xs font-bold">⚠️ {withdrawError}</div>}
                    {withdrawSuccess && <div className="p-4 bg-emerald-50 text-emerald-950 border border-emerald-500 rounded-2xl text-xs font-bold">✓ {withdrawSuccess}</div>}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setWithdrawMethod('upi')}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          withdrawMethod === 'upi'
                            ? 'border-teal-500 bg-teal-50/50 text-teal-950 font-bold'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className="text-xs font-black block">UPI / GPay Settlement</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWithdrawMethod('bank')}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          withdrawMethod === 'bank'
                            ? 'border-teal-500 bg-teal-50/50 text-teal-950 font-bold'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className="text-xs font-black block">Direct Bank Transfer</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                        Withdrawal Amount (₹ INR)
                      </label>
                      <input
                        type="number"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder="e.g. 5000"
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold outline-none"
                        required
                      />
                    </div>

                    {withdrawMethod === 'upi' ? (
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">
                          UPI VPA Address
                        </label>
                        <input
                          type="text"
                          value={withdrawUpiAddress}
                          onChange={(e) => setWithdrawUpiAddress(e.target.value)}
                          placeholder="e.g. ananya@okaxis"
                          className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold outline-none"
                          required
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Bank Name</label>
                          <input
                            type="text"
                            value={withdrawBankName}
                            onChange={(e) => setWithdrawBankName(e.target.value)}
                            placeholder="e.g. State Bank of India"
                            className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">Account Number</label>
                          <input
                            type="text"
                            value={withdrawAccountNum}
                            onChange={(e) => setWithdrawAccountNum(e.target.value.replace(/\D/g, ''))}
                            placeholder="e.g. 3012840102"
                            className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase mb-1">IFSC Code</label>
                          <input
                            type="text"
                            value={withdrawIfscCode}
                            onChange={(e) => setWithdrawIfscCode(e.target.value.toUpperCase())}
                            placeholder="e.g. SBIN0001048"
                            className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold outline-none"
                            required
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isWithdrawProcessing}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-1.5"
                    >
                      {isWithdrawProcessing ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Processing Withdrawal Ledger Entry...</span>
                        </>
                      ) : (
                        <>
                          <ArrowRightLeft className="w-4 h-4" />
                          <span>Transfer ₹{withdrawAmount || '0'} to Selected Payout Destination</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 7: PAYOUT ACCOUNTS           */}
              {/* ==================================== */}
              {activeAccountSection === 'payouts' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Payout Destinations & Accounts
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure your default receiving accounts for automated ledger settlements.
                    </p>
                  </div>

                  <form onSubmit={(e) => {
                    e.preventDefault();
                    setPayoutConfigSaved(true);
                    setTimeout(() => setPayoutConfigSaved(false), 4000);
                  }} className="space-y-4">
                    {payoutConfigSaved && (
                      <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500 text-emerald-900 dark:text-emerald-200 rounded-2xl flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold">Payout account configurations synced successfully!</span>
                      </div>
                    )}

                    <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <h4 className="text-xs font-black uppercase text-teal-900 tracking-wider">Settlement Bank Account</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Account Holder Name</label>
                          <input
                            type="text"
                            value={payoutBankHolder}
                            onChange={(e) => setPayoutBankHolder(e.target.value)}
                            placeholder="Must match Aadhaar/PAN name"
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Bank Name</label>
                          <input
                            type="text"
                            value={payoutBankName}
                            onChange={(e) => setPayoutBankName(e.target.value)}
                            placeholder="e.g. HDFC Bank"
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Account Number</label>
                          <input
                            type="text"
                            value={payoutAccountNum}
                            onChange={(e) => setPayoutAccountNum(e.target.value.replace(/\D/g, ''))}
                            placeholder="Enter bank account number"
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs font-mono outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">IFSC Code</label>
                          <input
                            type="text"
                            value={payoutIfscCode}
                            onChange={(e) => setPayoutIfscCode(e.target.value.toUpperCase())}
                            placeholder="e.g. HDFC0000102"
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs font-mono outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <h4 className="text-xs font-black uppercase text-teal-900 tracking-wider font-serif">Instant UPI settlement details</h4>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">UPI VPA Address</label>
                        <input
                          type="text"
                          value={payoutUpiAddress}
                          onChange={(e) => setPayoutUpiAddress(e.target.value)}
                          placeholder="e.g. ownername@okaxis"
                          className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs font-mono outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
                    >
                      Save Payout Credentials
                    </button>
                  </form>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 8: SECURITY & 2FA            */}
              {/* ==================================== */}
              {activeAccountSection === 'security' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Security & Account Protection
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure 2-Factor Authentication, biometric protection, and password keys to defend your settlement wallet.
                    </p>
                  </div>

                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    setPwdError('');
                    setPwdSuccess('');
                    if (!pwdCurrent || !pwdNew) {
                      setPwdError('Current and new password fields are required.');
                      return;
                    }
                    if (pwdNew.length < 8) {
                      setPwdError('New password must be at least 8 characters.');
                      return;
                    }
                    setPwdUpdating(true);
                    const res = await changePasswordBackend({
                      currentPassword: pwdCurrent,
                      newPassword: pwdNew
                    });
                    setPwdUpdating(false);
                    if (!res.success) {
                      setPwdError(res.error || 'Could not update password.');
                      return;
                    }
                    setPwdSuccess(res.message || 'Password updated successfully! All other sessions have been signed out.');
                    setPwdCurrent('');
                    setPwdNew('');
                  }} className="space-y-4">
                    {pwdError && <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold">⚠️ {pwdError}</div>}
                    {pwdSuccess && <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-500 rounded-xl text-xs font-bold">✓ {pwdSuccess}</div>}

                    {/* 2FA Toggle */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between">
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">2-Factor OTP Authentication</h4>
                        <p className="text-[10px] text-slate-500">Require mobile OTP confirmation before executing settlements.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTwoFactorEnabled(!twoFactorEnabled)}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                          twoFactorEnabled ? 'bg-teal-950 dark:bg-cyan-600' : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      >
                        <span className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${twoFactorEnabled ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>

                    {/* Biometric Toggle */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between">
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">Biometric TouchID / FaceID Login</h4>
                        <p className="text-[10px] text-slate-500">Enable face or thumbprint authentication on mobile devices.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBiometricsEnabled(!biometricsEnabled)}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                          biometricsEnabled ? 'bg-teal-950 dark:bg-cyan-600' : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      >
                        <span className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${biometricsEnabled ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>

                    {/* Password Fields */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <h4 className="text-xs font-black text-slate-700 dark:text-slate-300">Change Password</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Current Password</label>
                          <input
                            type="password"
                            autoComplete="current-password"
                            value={pwdCurrent}
                            onChange={(e) => setPwdCurrent(e.target.value)}
                            className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">New Password (min. 8 chars)</label>
                          <input
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={pwdNew}
                            onChange={(e) => setPwdNew(e.target.value)}
                            className="w-full p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={pwdUpdating}
                        className="px-5 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95 disabled:opacity-60"
                      >
                        {pwdUpdating ? 'Updating Password...' : 'Update Password Credentials'}
                      </button>

                      {onOpenSettingsModal && (
                        <button
                          type="button"
                          onClick={() => onOpenSettingsModal('security')}
                          className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-xs rounded-xl transition-all cursor-pointer"
                        >
                          Manage Active Devices &amp; Sessions
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 9: NOTIFICATIONS             */}
              {/* ==================================== */}
              {activeAccountSection === 'notifications' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Notification Preferences
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Toggle communication channels for new customer proposals, order dispatches, and payout alerts.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {[
                      { id: 'email', label: 'Email Order Summaries', state: notifEmail, setter: setNotifEmail, desc: 'Receive real-time transactional invoices on your contact email' },
                      { id: 'push', label: 'App Push Notifications', state: notifPush, setter: setNotifPush, desc: 'Receive sound alerts for direct customer pre-order chat messages' },
                      { id: 'sms', label: 'SMS & WhatsApp Delivery Alerts', state: notifSms, setter: setNotifSms, desc: 'Receive immediate tracking and shipment confirmation dispatches' },
                      { id: 'marketing', label: 'Marketing and NVIEL Newsletter', state: notifMarketing, setter: setNotifMarketing, desc: 'Receive monthly updates about artisan development courses' }
                    ].map((ch) => (
                      <div key={ch.id} className="p-4 bg-slate-50 dark:bg-slate-900/60 border rounded-2xl flex items-center justify-between">
                        <div className="space-y-0.5">
                          <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">{ch.label}</h4>
                          <p className="text-[10px] text-slate-500">{ch.desc}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => ch.setter(!ch.state)}
                          className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                            ch.state ? 'bg-teal-950' : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        >
                          <span className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${ch.state ? 'left-6' : 'left-1'}`} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 10: DYNAMIC LANGUAGE SWITCH   */}
              {/* ==================================== */}
              {activeAccountSection === 'language' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      App Language Selection
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure your preferred language. Displays, invoices, and tools will adjust instantly.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Option A: English */}
                    <button
                      type="button"
                      onClick={() => forceSetLanguage('en')}
                      className={`p-5 rounded-2xl border-2 text-left transition-all flex flex-col space-y-1 cursor-pointer ${
                        language === 'en'
                          ? 'border-teal-500 bg-teal-50/20 text-teal-950 font-black ring-2 ring-teal-500/10'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <span className="text-sm font-black">English (United States / India)</span>
                      <span className="text-[10px] text-slate-400">Default global business standard</span>
                    </button>

                    {/* Option B: Hindi */}
                    <button
                      type="button"
                      onClick={() => forceSetLanguage('hi')}
                      className={`p-5 rounded-2xl border-2 text-left transition-all flex flex-col space-y-1 cursor-pointer ${
                        language === 'hi'
                          ? 'border-teal-500 bg-teal-50/20 text-teal-950 font-black ring-2 ring-teal-500/10'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <span className="text-sm font-black">हिन्दी (India)</span>
                      <span className="text-[10px] text-slate-400">स्थानीय भाषा और राष्ट्रीय संवाद</span>
                    </button>
                  </div>
                </div>
              )}

              {/* ==================================== */}
              {/* SECTION 11: HELP, FAQS & TICKETING   */}
              {/* ==================================== */}
              {activeAccountSection === 'support' && (
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-teal-950 dark:text-slate-100 font-serif">
                      Artisan Support & FAQ Desk
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Explore detailed escrow FAQs or create an active ticket with our 24/7 financial mediation team.
                    </p>
                  </div>

                  {/* Escrow FAQs */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-black uppercase text-teal-800 tracking-wider">Frequently Asked Questions</h4>
                    <div className="space-y-2.5">
                      {[
                        { q: 'How does NVIEL Escrow protect my custom-order materials?', a: 'When a buyer places an order, the funds are instantly committed and locked in the NVIEL Escrow contract. You can proceed with custom manufacturing knowing that full payment is 100% secured.' },
                        { q: 'What is the "Earn & Pay" onboarding plan structure?', a: 'If you choose Earn & Pay, the one-time ₹1,000 onboarding fee is deferred. A choice of ₹100 is automatically recovered from your incoming cleared customer payouts, over a 6-month scheme if not paid within 3 months.' },
                        { q: 'How long do payout withdrawals take to clear in my bank?', a: 'Direct UPI settlements are resolved instantly (under 2 minutes). standard IMPS/NEFT bank withdrawals clear in 1 business day.' }
                      ].map((item, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-900/40 border rounded-xl text-xs space-y-1">
                          <p className="font-extrabold text-teal-950 dark:text-teal-200">Q: {item.q}</p>
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">A: {item.a}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Create Ticket */}
                  <div className="p-4 bg-[#FAF8F5] dark:bg-slate-900/60 border rounded-2xl space-y-4 pt-4">
                    <h4 className="text-xs font-black uppercase text-amber-800 tracking-wider font-serif">Open a new support ticket</h4>
                    
                    {supportTicketError && (
                      <div className="p-3 bg-rose-50 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold">
                        ⚠️ {supportTicketError}
                      </div>
                    )}
                    {supportTicketSuccess && (
                      <div className="p-3 bg-emerald-50 text-emerald-950 border border-emerald-500 rounded-xl text-xs font-bold">
                        ✓ {supportTicketSuccess}
                      </div>
                    )}

                    <form onSubmit={async (e) => {
                      e.preventDefault();
                      setSupportTicketSuccess('');
                      setSupportTicketError('');
                      if (!supportSubject.trim() || !supportDescription.trim()) return;

                      const token = getActiveSessionToken();
                      if (!token) {
                        setSupportTicketError('Please sign in to submit a verified support ticket.');
                        return;
                      }

                      setIsSubmittingTicket(true);
                      try {
                        const categoryMap: Record<string, string> = {
                          payment: 'payment_inquiry',
                          verification: 'kyc_verification',
                          gig: 'other',
                          other: 'other'
                        };
                        const res = await fetch('/api/support/tickets', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`,
                            'x-nviel-session-token': token
                          },
                          body: JSON.stringify({
                            subject: supportSubject.trim(),
                            category: categoryMap[supportCategory] || 'other',
                            notes: supportDescription.trim()
                          })
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data?.ticket) {
                          throw new Error(data?.error || 'Failed to submit support ticket.');
                        }
                        setSupportTickets((prev) => [data.ticket, ...prev]);
                        setSupportSubject('');
                        setSupportDescription('');
                        setSupportTicketSuccess(`Ticket ${data.ticket.ticketNumber || data.ticket.id} opened and recorded on server.`);
                        setTimeout(() => setSupportTicketSuccess(''), 6000);
                      } catch (err: any) {
                        setSupportTicketError(err?.message || 'Unable to submit support ticket right now.');
                      } finally {
                        setIsSubmittingTicket(false);
                      }
                    }} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Subject</label>
                          <input
                            type="text"
                            value={supportSubject}
                            onChange={(e) => setSupportSubject(e.target.value)}
                            placeholder="e.g. Ledger settlement question"
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Category</label>
                          <select
                            value={supportCategory}
                            onChange={(e) => setSupportCategory(e.target.value as any)}
                            className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs outline-none"
                          >
                            <option value="payment">Payment & Payouts</option>
                            <option value="gig">Gig Builder</option>
                            <option value="verification">Verification / KYC</option>
                            <option value="other">Other Inquiry</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Inquiry Explanation</label>
                        <textarea
                          rows={2}
                          value={supportDescription}
                          onChange={(e) => setSupportDescription(e.target.value)}
                          placeholder="Please provide order reference IDs or transaction details..."
                          className="w-full p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs outline-none"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingTicket}
                        className="px-4 py-2 bg-teal-900 text-white text-xs font-extrabold rounded-lg hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isSubmittingTicket ? 'Submitting...' : 'Submit Support Request'}
                      </button>
                    </form>

                    {/* Support Tickets Log */}
                    <div className="pt-3 border-t border-slate-200/85 dark:border-slate-800/85">
                      <h5 className="text-[11px] font-black uppercase text-slate-400 mb-2">Active Support Log ({supportTickets.length})</h5>
                      {supportTickets.length === 0 ? (
                        <p className="text-xs text-slate-500">No support tickets submitted on this account.</p>
                      ) : (
                        <div className="space-y-2">
                          {supportTickets.map((tkt) => (
                            <div key={tkt.id} className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-slate-500 font-bold">{tkt.ticketNumber || tkt.id}</span>
                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                  String(tkt.status).toUpperCase() === 'RESOLVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                                }`}>
                                  {tkt.status}
                                </span>
                              </div>
                              <p className="font-extrabold text-slate-800 dark:text-slate-200">{tkt.subject}</p>
                              <p className="text-[11px] text-slate-500 italic">"{tkt.notes || tkt.description}"</p>
                              {tkt.resolution && (
                                <p className="text-[11px] text-teal-800 font-medium">Resolution: {tkt.resolution}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS & OVERLAYS                                                         */}
      {/* ========================================================================= */}

      {/* ACCEPT CUSTOMER REQUEST MODAL */}
      {biddingRequest && (
        <div className="fixed inset-0 z-50 bg-teal-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            <div className="bg-teal-950 text-white p-5 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                  Accept Customer Request • {currentCreator.creatorType === 'small_business' ? 'Small Business Studio' : 'Individual Creator'}
                </span>
                <h3 className="text-base font-extrabold text-white">{biddingRequest.title}</h3>
                <p className="text-xs text-teal-200 mt-0.5">
                  Customer: <span className="font-bold text-white">{biddingRequest.customerName}</span> ({biddingRequest.customerCity}, {biddingRequest.customerState})
                </p>
              </div>
              <button
                onClick={() => setBiddingRequest(null)}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Order Specs */}
              <div className="bg-amber-50/90 border border-amber-200/90 p-3.5 rounded-2xl space-y-1.5 text-xs">
                <span className="font-extrabold text-amber-950 block text-[11px] uppercase tracking-wider">Customer Order Specifications</span>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-teal-950 font-bold">
                  {biddingRequest.requestedSize && (
                    <span className="px-2.5 py-0.5 bg-white border border-amber-200 rounded-lg text-[11px]">
                      📐 Size: {biddingRequest.requestedSize}
                    </span>
                  )}
                  {biddingRequest.requestedColor && (
                    <span className="px-2.5 py-0.5 bg-white border border-amber-200 rounded-lg text-[11px]">
                      🎨 Color: {biddingRequest.requestedColor}
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 bg-amber-500 text-teal-950 font-black rounded-lg text-[11px]">
                    💎 Quality Tier: {biddingRequest.qualityTier || 'Good Quality'}
                  </span>
                  <span className="px-2.5 py-0.5 bg-teal-100 text-teal-950 font-bold rounded-lg text-[11px]">
                    ⏱️ Target: {biddingRequest.deadlineDays} Days
                  </span>
                </div>
              </div>

              {/* Instant 1-Click Accept Banner */}
              <div className="p-4 bg-gradient-to-r from-emerald-500 to-teal-700 rounded-2xl text-white space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-black text-sm">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Instant 1-Click Acceptance</span>
                  </div>
                  <span className="text-base font-black text-amber-300">₹{biddingRequest.budgetMax.toLocaleString('en-IN')}</span>
                </div>
                <p className="text-[11px] text-emerald-100 leading-snug">
                  Accept at the customer's stated budget (₹{biddingRequest.budgetMax}) and target turnaround ({biddingRequest.deadlineDays} days) to immediately start customer coordination in chat.
                </p>
                <button
                  type="button"
                  onClick={() => handleAcceptRequest(undefined, true)}
                  className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4 text-teal-950" />
                  <span>Instant Accept (₹{biddingRequest.budgetMax.toLocaleString('en-IN')}) & Start Chat</span>
                </button>
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-200"></div>
                <span className="flex-shrink mx-3 text-[10px] uppercase font-bold text-slate-400">or customize quote & timeline</span>
                <div className="flex-grow border-t border-slate-200"></div>
              </div>

              <form onSubmit={(e) => handleAcceptRequest(e, false)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Your Price Quote (₹ INR)</label>
                    <input
                      type="number"
                      value={priceQuote}
                      onChange={(e) => setPriceQuote(Number(e.target.value))}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-extrabold text-emerald-700 outline-none"
                      required
                    />
                    <span className="text-[10px] text-slate-500 block">Customer Max: ₹{biddingRequest.budgetMax}</span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Turnaround (Days)</label>
                    <input
                      type="number"
                      value={completionDays}
                      onChange={(e) => setCompletionDays(Number(e.target.value))}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
                      required
                    />
                    <span className="text-[10px] text-slate-500 block">Customer Limit: {biddingRequest.deadlineDays}d</span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Customer Amount:</span>
                    <span className="font-bold text-teal-950">₹{(priceQuote || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Nviel Platform Commission ({getPlatformCommissionRate()}%):</span>
                    <span className="font-bold text-amber-800">-₹{calculateCommissionBreakdown(priceQuote || 0).commissionAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-emerald-800 font-extrabold pt-1 border-t border-slate-200 text-[11px]">
                    <span>Net Bank Release on Delivery ({100 - getPlatformCommissionRate()}%):</span>
                    <span>₹{calculateCommissionBreakdown(priceQuote || 0).creatorShare.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Acceptance Note & Production Plan</label>
                  <textarea
                    rows={3}
                    value={proposalNote}
                    onChange={(e) => setProposalNote(e.target.value)}
                    placeholder="Confirm details with customer, materials to be used, delivery specifics..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                    required
                  />
                </div>

                <div className="flex items-center space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBiddingRequest(null)}
                    className="px-4 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 bg-teal-950 hover:bg-slate-900 text-amber-300 font-black text-xs rounded-xl shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-amber-400" />
                    <span>Accept & Start Chat (₹{(priceQuote || 0).toLocaleString('en-IN')})</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* POST PROGRESS UPDATE MODAL */}
      {updatingRequest && (
        <div className="fixed inset-0 z-50 bg-teal-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-extrabold text-teal-950">Post Production Progress Update</h3>
            <p className="text-xs text-slate-500">
              Keep customer {updatingRequest.customerName} updated on their custom order.
            </p>

            <form onSubmit={handleSendProgress} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Update Type / Order Stage</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setProgressStatus('in_production')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      progressStatus === 'in_production'
                        ? 'bg-amber-500 text-teal-950 border-amber-400 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    🔨 In Production
                  </button>
                  <button
                    type="button"
                    onClick={() => setProgressStatus('shipped')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      progressStatus === 'shipped'
                        ? 'bg-teal-900 text-white border-slate-800 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    🚚 Mark as Shipped
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Progress Update Note</label>
                <textarea
                  rows={3}
                  value={progressNote}
                  onChange={(e) => setProgressNote(e.target.value)}
                  placeholder="e.g. Completed initial sketch / 1st coat of resin. Nviel payment held safely in app."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                  required
                />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUpdatingRequest(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 bg-emerald-600 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer"
                >
                  Publish Update To Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD PORTFOLIO ITEM MODAL */}
      {showAddPortfolioModal && (
        <div className="fixed inset-0 z-50 bg-teal-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-amber-600">Creator Showcase</span>
                <h3 className="text-base font-extrabold text-teal-950">Add Completed Project to Portfolio</h3>
              </div>
              <button onClick={() => setShowAddPortfolioModal(false)} className="text-slate-400 font-bold cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleAddPortfolioItem} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Project Title</label>
                <input
                  type="text"
                  value={newPortTitle}
                  onChange={(e) => setNewPortTitle(e.target.value)}
                  placeholder="e.g. Custom Hand-painted Denim Jacket with Mandala Art"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={newPortCategory}
                    onChange={(e) => setNewPortCategory(e.target.value as Version1Category)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none"
                  >
                    <option value="Personalized Clothing">Personalized Clothing</option>
                    <option value="Personalized Phone Cases">Personalized Phone Cases</option>
                    <option value="Wall Art">Wall Art</option>
                    <option value="Sketches">Sketches</option>
                    <option value="Resin Art">Resin Art</option>
                    <option value="Handmade Crafts">Handmade Crafts</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Delivered Price (₹)</label>
                  <input
                    type="number"
                    value={newPortPrice}
                    onChange={(e) => setNewPortPrice(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-emerald-700 outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl">
                <label className="block text-xs font-bold text-slate-800">
                  Project Showcase Photo * (Phone Gallery, Camera or URL)
                </label>

                {newPortImage && (
                  <div className="h-28 w-full rounded-xl overflow-hidden border border-slate-200 relative group">
                    <img src={newPortImage} alt="Project Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setNewPortImage('')}
                      className="absolute top-2 right-2 p-1 bg-teal-900/80 text-white rounded-md text-[10px] font-bold hover:bg-red-600 transition-colors cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="cursor-pointer p-2.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 transition-all active:scale-[0.98]">
                    <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Upload from Phone Gallery</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleNewPortImageFileUpload}
                      className="hidden"
                    />
                  </label>

                  <label className="cursor-pointer p-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 rounded-xl font-black text-xs flex items-center justify-center space-x-1.5 transition-all active:scale-[0.98]">
                    <Camera className="w-4 h-4 text-teal-950 shrink-0" />
                    <span>Take Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleNewPortImageFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="pt-1 flex items-center gap-2">
                  <span className="text-[10px] text-slate-400 shrink-0 font-medium">Or enter Web URL:</span>
                  <input
                    type="text"
                    value={newPortImage}
                    onChange={(e) => setNewPortImage(e.target.value)}
                    placeholder="https://..."
                    className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPortfolioModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer"
                >
                  Publish to Portfolio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER CREATOR MODAL */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-teal-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-teal-950">
                Register Nviel Creator Account
              </h3>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 font-bold cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleCreateProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Choose Account Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegType('individual_artist')}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col space-y-1 cursor-pointer ${
                      regType === 'individual_artist'
                        ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950 font-bold ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 text-xs font-extrabold">
                      <User className="w-4 h-4 text-emerald-600" />
                      <span>Individual Artist</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRegType('small_business')}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col space-y-1 cursor-pointer ${
                      regType === 'small_business'
                        ? 'border-blue-500 bg-blue-50/60 text-blue-950 font-bold ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 text-xs font-extrabold">
                      <Building className="w-4 h-4 text-blue-600" />
                      <span>Small Business</span>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Owner / Artist Full Name
                </label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Ananya Das"
                  className="w-full p-2.5 bg-slate-50 border rounded-xl text-xs outline-none"
                  required
                />
              </div>

              {regType === 'small_business' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Small Business Name
                  </label>
                  <input
                    type="text"
                    value={regBusinessName}
                    onChange={(e) => setRegBusinessName(e.target.value)}
                    placeholder="e.g. Ananya Design Workshop"
                    className="w-full p-2.5 bg-slate-50 border rounded-xl text-xs outline-none"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    placeholder="e.g. Mumbai"
                    className="w-full p-2.5 bg-slate-50 border rounded-xl text-xs outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    value={regState}
                    onChange={(e) => setRegState(e.target.value)}
                    placeholder="e.g. Maharashtra"
                    className="w-full p-2.5 bg-slate-50 border rounded-xl text-xs outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Skills (comma separated)
                </label>
                <input
                  type="text"
                  value={regSkill}
                  onChange={(e) => setRegSkill(e.target.value)}
                  placeholder="Hand painting, Tailoring, Resin casting"
                  className="w-full p-2.5 bg-slate-50 border rounded-xl text-xs outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-amber-500 text-teal-950 font-extrabold text-xs rounded-xl shadow-md hover:bg-amber-400 transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Create Studio & Continue</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Live Order Tracking Modal */}
      {trackingRequest && (
        <OrderTrackingModal
          request={requests.find((r) => r.id === trackingRequest.id) || trackingRequest}
          userRole="creator"
          onClose={() => setTrackingRequest(null)}
          onAddProgressUpdate={onPostProgressUpdate}
          onDispatchOrder={(reqId, logisticsData) => {
            if (onDispatchOrder) {
              onDispatchOrder(reqId, logisticsData);
            }
          }}
        />
      )}

      {/* Direct Pre-Order Chat Modal */}
      {chatTarget && (
        <DirectChatModal
          isOpen={!!chatTarget}
          onClose={() => setChatTarget(null)}
          request={requests.find((r) => r.id === chatTarget.request.id) || chatTarget.request}
          bid={chatTarget.bid}
          currentUserRole="creator"
          currentUserName={currentCreator.businessName || currentCreator.name}
          currentUserAvatar={currentCreator.avatar}
          onRequestUpdated={(updatedReq) => {
            setChatTarget((curr) => (curr ? { ...curr, request: updatedReq } : null));
            onUpdateRequest?.(updatedReq);
          }}
        />
      )}

      {/* Direct Incoming Request Modal */}
      {incomingModalRequest && (
        <IncomingRequestModal
          request={incomingModalRequest}
          currentCreator={currentCreator}
          allCreators={creators}
          language={language}
          onClose={() => setIncomingModalRequest(null)}
          onAccept={(updatedReq, newBid) => {
            if (onAcceptDirectRequest) {
              onAcceptDirectRequest(updatedReq, newBid);
            } else {
              onSubmitBid(updatedReq.id, {
                priceQuote: newBid.priceQuote,
                completionDays: newBid.completionDays,
                proposalNote: newBid.proposalNote
              });
            }
            setIncomingModalRequest(null);
          }}
          onDecline={(updatedReq, nextCreator) => {
            if (onDeclineDirectRequest) {
              onDeclineDirectRequest(updatedReq, nextCreator);
            }
            setIncomingModalRequest(null);
          }}
        />
      )}

      {/* Verified Tax Invoice Modal */}
      {selectedInvoiceReq && (
        <InvoiceModal
          request={selectedInvoiceReq}
          onClose={() => setSelectedInvoiceReq(null)}
        />
      )}

      {/* Real-time Verified Onboarding Payment Modal */}
      {showRealtimePaymentModal && currentUser && (
        <RealtimeOnboardingPaymentModal
          isOpen={showRealtimePaymentModal}
          onClose={() => setShowRealtimePaymentModal(false)}
          currentUser={currentUser}
          onPaymentSuccess={(updatedFee) => {
            const updatedUser = { ...currentUser, onboardingFee: updatedFee };
            if (onUpdateUser) onUpdateUser(updatedUser);
            setSuccessMessage('Real-time payment verified and confirmed into financial ledger!');
            setTimeout(() => setSuccessMessage(''), 4000);
          }}
        />
      )}

      {/* Creator Modal: Post Artwork / Ready-Made Product to Art Gallery */}
      {showPostArtModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-teal-200/80 dark:border-slate-800 max-w-lg w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-amber-500 to-orange-500 text-teal-950 shrink-0">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 stroke-[2.5]" />
                <div>
                  <h3 className="text-sm sm:text-base font-black">
                    {isHi ? 'गैलरी में अपनी कलाकृति लिस्ट करें' : 'List Artwork for Sale in Gallery'}
                  </h3>
                  <span className="text-[10px] text-teal-950/80 font-bold">
                    {isHi ? 'सीधे भारतीय ग्राहकों को 100% एस्क्रो सुरक्षा के साथ बेचें' : 'Sell directly to buyers across India with 100% Escrow'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowPostArtModal(false)}
                className="w-8 h-8 rounded-full bg-teal-950/10 hover:bg-teal-950/20 text-teal-950 flex items-center justify-center font-black cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            {/* Posting Status & Active Pass Notice */}
            <div className="px-5 py-2.5 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-900/50 flex items-center justify-between text-xs">
              <span className="font-bold text-amber-950 dark:text-amber-200">
                {gallerySub.plan === 'pass_100_days'
                  ? (isHi ? '✨ 100-दिन असीमित पास सक्रिय' : '✨ 100-Day Unlimited Pass Active')
                  : (isHi ? `🎁 5-दिन फ्री ट्रायल सक्रिय (${gallerySub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} उत्पाद)` : `🎁 5-Day Free Trial Active (${gallerySub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} Item)`)}
              </span>
              <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                {checkPostingEligibility(gallerySub).remainingDays} {isHi ? 'दिन शेष' : 'Days Remaining'}
              </span>
            </div>

            {/* Form */}
            <form onSubmit={handlePostArtworkSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isHi ? 'कलाकृति का शीर्षक / नाम *' : 'Artwork Title / Product Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={newArtTitle}
                  onChange={(e) => setNewArtTitle(e.target.value)}
                  placeholder={isHi ? 'उदा. भगवान गणेश हैंडमेड ऐक्रेलिक कैनवास' : 'e.g., Handcrafted Lord Ganesha Acrylic Canvas'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isHi ? 'श्रेणी (Category)' : 'Category'}
                  </label>
                  <select
                    value={newArtCategory}
                    onChange={(e) => setNewArtCategory(e.target.value as Version1Category)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  >
                    <option value="Wall Art">Wall Art & Canvas</option>
                    <option value="Handmade Decor">Home Decor & Lamps</option>
                    <option value="Jewelry">Custom Jewelry</option>
                    <option value="Pottery">Pottery & Ceramics</option>
                    <option value="Clothing">Artisanal Fashion & Embroidery</option>
                    <option value="Digital Art">Digital Art & Portrait</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isHi ? 'मूल्य (₹ INR) *' : 'Selling Price (₹ INR) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    value={newArtPrice}
                    onChange={(e) => setNewArtPrice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-bold text-amber-600 focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isHi ? 'कलाकृति की वास्तविक फोटो *' : 'Artwork Photo *'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label className="px-3.5 py-2.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isHi ? 'फोटो अपलोड करें' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          if (typeof reader.result === 'string') setNewArtImageUrl(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    required
                    value={newArtImageUrl}
                    onChange={(e) => setNewArtImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {newArtImageUrl && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 max-h-36 relative">
                  <img
                    src={newArtImageUrl}
                    alt="Preview"
                    className="w-full h-36 object-cover"
                  />
                  <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                    Preview
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isHi ? 'डिस्पैच / डिलीवरी दिन' : 'Dispatch / Delivery Days'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newArtDays}
                    onChange={(e) => setNewArtDays(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isHi ? 'आकार (Dimensions)' : 'Dimensions (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={newArtDimensions}
                    onChange={(e) => setNewArtDimensions(e.target.value)}
                    placeholder="e.g. 24 x 18 inches"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isHi ? 'सामग्री (Materials - कॉमा से अलग करें)' : 'Materials Used (Comma separated)'}
                </label>
                <input
                  type="text"
                  value={newArtMaterials}
                  onChange={(e) => setNewArtMaterials(e.target.value)}
                  placeholder="e.g. Stretched Linen Canvas, Acrylic Paints, Varnish Coating"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isHi ? 'विवरण (Description)' : 'Artwork Description'}
                </label>
                <textarea
                  rows={2}
                  value={newArtDescription}
                  onChange={(e) => setNewArtDescription(e.target.value)}
                  placeholder={isHi ? 'उत्पाद की खासियत, निर्माण विधि और प्रामाणिकता का विवरण...' : 'Highlights of the craft, technique and authenticity...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-teal-950 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 focus:outline-hidden resize-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-900/40 text-[11px] text-teal-900 dark:text-teal-200 leading-relaxed">
                <span className="font-black">🛡️ Nviel Escrow Guarantee:</span>{' '}
                {isHi
                  ? 'ग्राहक का भुगतान पहले न्वील एस्क्रो में सुरक्षित जमा होता है। आपके द्वारा उत्पाद डिस्पैच करने और ग्राहक द्वारा स्वीकार किए जाने के बाद तुरंत आपके बैंक खाते में 100% राशि ट्रांसफर की जाती है।'
                  : 'Customer funds are securely deposited in Escrow upfront. Once you dispatch and customer accepts the delivery, payment is instantly released to your verified bank account.'}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPostArtModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs rounded-xl shadow-nviel-xs hover:scale-102 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 stroke-[2.5]" />
                  <span>{isHi ? 'कलाकृति तुरंत प्रकाशित करें' : 'Publish Artwork Live'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Art Gallery Seller Pass Modal (₹1,000 / 100 Days / 5-Day Free Trial) */}
      <GallerySellerPlanModal
        isOpen={showGalleryPlanModal}
        onClose={() => setShowGalleryPlanModal(false)}
        currentCreator={currentCreator}
        currentUser={currentUser}
        onPlanActivated={(updatedSub) => {
          setGallerySub(updatedSub);
          setSuccessMessage(isHi ? 'आर्ट गैलरी विक्रेता पास सक्रिय हुआ!' : 'Art Gallery Seller Pass successfully updated!');
          setTimeout(() => setSuccessMessage(''), 4000);
        }}
      />
    </div>
  );
};
