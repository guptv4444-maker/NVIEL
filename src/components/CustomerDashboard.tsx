import React, { useState, useEffect, useMemo } from 'react';
import { CustomRequest, CreatorBid, ProductIdeaItem, CreatorProfile, CustomerReviewSubmission, SavedDemandItem } from '../types';
import { RequestProgressBar } from './RequestProgressBar';
import { ProductDemandCatalog } from './ProductDemandCatalog';
import { OrderTrackingModal } from './OrderTrackingModal';
import { LogisticsTrackerCard } from './LogisticsTrackerCard';
import { DirectChatModal } from './DirectChatModal';
import { CreatorPortfolioModal } from './CreatorPortfolioModal';
import { CustomerAddressManager } from './CustomerAddressManager';
import { PriceBreakdownCard } from './PriceBreakdownCard';
import { ReviewRatingModal } from './ReviewRatingModal';
import { CustomerSupportCenter } from './CustomerSupportCenter';
import { CustomerAccountHub } from './CustomerAccountHub';
import { CreatorOnboardingInfoModal } from './CreatorOnboardingInfoModal';
import { GalleryExplorer } from './GalleryExplorer';
import { saveRequestToFirestore, advanceLogisticsShipment } from '../lib/firestoreRequests';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { useBackButton } from '../utils/useBackButton';
import { useFounderPhoto, DEFAULT_FOUNDER_IMAGE, PUBLIC_FOUNDER_IMAGE_URL, BACKUP_FOUNDER_IMAGE, DEFAULT_USER_AVATAR } from '../utils/founderPhotoManager';
import { estimateDeliveryByPincode, PincodeDeliveryEstimate } from '../utils/pincodeEstimator';
import { compressImageFile } from '../utils/imageCompressor';
import { nativeShare } from '../utils/deviceNativeFeatures';
import { appConfirm, appToast } from '../utils/appDialogs';
import { getActiveSession } from '../lib/sessionManager';
import {
  ShoppingBag,
  Sparkles,
  Clock,
  IndianRupee,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  ChevronRight,
  MessageSquare,
  Truck,
  Award,
  AlertCircle,
  Eye,
  PlusCircle,
  Layers,
  ArrowUpRight,
  UserCheck,
  Building,
  Lock,
  ArrowRightLeft,
  Package,
  Zap,
  Grid,
  Camera,
  Settings,
  FileText,
  Filter,
  SlidersHorizontal,
  ArrowUpDown,
  Search,
  X,
  RotateCcw,
  User,
  Users,
  CreditCard,
  FileCheck,
  Phone,
  Mail,
  Smartphone,
  Edit3,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Calendar,
  Share2,
  BookOpen,
  ArrowRight,
  Heart,
  Star,
  Copy,
  LifeBuoy,
  Gift,
  Palette,
  Shirt,
  Gem,
  Hammer,
  PenTool,
  Briefcase,
  Coffee,
  Scissors,
  Ruler,
  Navigation
} from 'lucide-react';

interface CustomerDashboardProps {
  requests: CustomRequest[];
  creators?: CreatorProfile[];
  currentUser?: any;
  activeNavTab?: 'home' | 'orders' | 'gallery' | 'create' | 'account';
  onNavTabChange?: (tab: 'home' | 'orders' | 'gallery' | 'create' | 'account') => void;
  onOpenPostModal: (prefillData?: any) => void;
  onInitiatePayment: (request: CustomRequest, bid: CreatorBid) => void;
  onCompleteOrder: (requestId: string) => void;
  onAddProgressUpdate?: (requestId: string, note: string, photoUrl?: string) => void;
  onOpenSettingsModal?: (tab?: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security') => void;
  onOpenInvoice?: (request: CustomRequest) => void;
  onOpenDispute?: (request: CustomRequest) => void;
  onOpenFounderStory?: () => void;
  onLogout?: () => void;
  onProceedToCreatorLogin?: (type: 'individual_artist' | 'small_business') => void;
  onDirectGigBook?: (newRequest: CustomRequest) => void;
  onCancelAndReRouteRequest?: (request: CustomRequest, reason?: string) => void;
  focusRequestId?: string | null;
  onEditRequest?: (request: CustomRequest) => void;
  onCancelOpenRequest?: (requestId: string) => void;
  onOpenBalancePayment?: (request: CustomRequest) => void;
  onOpenChatWithCreator?: (creatorId: string, creatorName: string, requestId?: string) => void;
  onConfirmPayment?: (
    requestId: string,
    bidId: string,
    amount: number,
    paymentPlan?: 'full' | 'partial_50_50',
    depositAmount?: number,
    remainingAmount?: number
  ) => void;
  onSettleBalanceSuccess?: (requestId: string, txnId: string) => void;
  onRequestUpdated?: (updatedReq: CustomRequest) => void;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  requests,
  creators = [],
  currentUser,
  activeNavTab: propActiveNavTab,
  onNavTabChange,
  onOpenPostModal,
  onInitiatePayment,
  onCompleteOrder,
  onAddProgressUpdate,
  onOpenSettingsModal,
  onOpenInvoice,
  onOpenDispute,
  onOpenFounderStory,
  onLogout,
  onProceedToCreatorLogin,
  onDirectGigBook,
  onCancelAndReRouteRequest,
  focusRequestId,
  onEditRequest,
  onCancelOpenRequest,
  onOpenBalancePayment,
  onOpenChatWithCreator,
  onConfirmPayment,
  onSettleBalanceSuccess,
  onRequestUpdated,
  onOpenAuthModal,
}) => {
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const { photo: founderPhoto } = useFounderPhoto();
  const [requestScope, setRequestScope] = useState<'my_orders' | 'community_demands'>('my_orders');
  const [showStarterGuide, setShowStarterGuide] = useState<boolean>(true);


  const [selectedRequest, setSelectedRequest] = useState<CustomRequest | null>(null);
  const [trackingModalRequest, setTrackingModalRequest] = useState<CustomRequest | null>(null);
  const [chatModalBid, setChatModalBid] = useState<CreatorBid | null>(null);
  const [portfolioModalCreator, setPortfolioModalCreator] = useState<CreatorProfile | CreatorBid | null>(null);
  const [reviewModalRequest, setReviewModalRequest] = useState<CustomRequest | null>(null);
  const [isCreatorInfoModalOpen, setIsCreatorInfoModalOpen] = useState(false);

  // Back button handling for overlays and modals in customer dashboard
  useBackButton(Boolean(trackingModalRequest), () => setTrackingModalRequest(null), 'customerTrackingModal');
  useBackButton(Boolean(chatModalBid), () => setChatModalBid(null), 'customerChatModal');
  useBackButton(Boolean(portfolioModalCreator), () => setPortfolioModalCreator(null), 'customerPortfolioModal');
  useBackButton(Boolean(reviewModalRequest), () => setReviewModalRequest(null), 'customerReviewModal');
  
  const [activeFilter, setActiveFilter] = useState<'all' | 'open' | 'in_production' | 'shipped' | 'completed'>('all');
  const [internalActiveNavTab, setInternalActiveNavTab] = useState<'home' | 'orders' | 'gallery' | 'create' | 'account'>(propActiveNavTab || 'home');

  useEffect(() => {
    if (propActiveNavTab && propActiveNavTab !== internalActiveNavTab) {
      setInternalActiveNavTab(propActiveNavTab);
    }
  }, [propActiveNavTab]);

  useEffect(() => {
    if (!selectedRequest?.id) return;
    const latest = requests.find((r) => r.id === selectedRequest.id);
    if (latest && latest !== selectedRequest) {
      setSelectedRequest(latest);
    }
  }, [requests, selectedRequest?.id]);

  useEffect(() => {
    if (focusRequestId) {
      const match = requests.find((r) => r.id === focusRequestId);
      if (match) {
        setSelectedRequest(match);
        setInternalActiveNavTab('orders');
        setRequestScope('my_orders');
      }
    }
  }, [focusRequestId, requests]);


  const activeNavTab = internalActiveNavTab;
  const setActiveNavTab = (tab: 'home' | 'orders' | 'gallery' | 'create' | 'account') => {
    setInternalActiveNavTab(tab);
    if (onNavTabChange) {
      onNavTabChange(tab);
    }
  };
  const [accountSubTab, setAccountSubTab] = useState<'overview' | 'orders_history' | 'payments' | 'wishlist' | 'addresses' | 'support' | 'settings' | 'security'>('overview');
  const [deliveryProofPhoto, setDeliveryProofPhoto] = useState<string>('');
  const [deliveryProofName, setDeliveryProofName] = useState<string>('');

  // Search & filter state for customer orders (Flipkart-style)
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>('');
  const [orderCategoryFilter, setOrderCategoryFilter] = useState<string>('all');

  // Helper to check if a request belongs strictly to the logged in currentUser
  const isMyRequest = (r: CustomRequest) => {
    const currentEmail = (
      currentUser?.email ||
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
        return null;
      })()
    )?.toLowerCase().trim();

    const currentId = currentUser?.id || (() => {
      try {
        const raw = localStorage.getItem('nviel_current_user');
        if (raw) return JSON.parse(raw)?.id;
      } catch {}
      try {
        const sess = localStorage.getItem('nviel_active_session');
        if (sess) return JSON.parse(sess)?.userId;
      } catch {}
      return null;
    })();

    const currentName = currentUser?.name?.toLowerCase().trim();

    if (!currentEmail && !currentId) return false;

    // 1. Direct Email match (case-insensitive & trimmed)
    if (r.customerEmail && currentEmail && r.customerEmail.toLowerCase().trim() === currentEmail) return true;

    // 2. Direct ID match
    if (r.customerId && currentId && r.customerId === currentId) return true;

    // 3. Email-derived ID match (e.g. user-guptvikash17_gmail_com)
    if (currentEmail && r.customerId && r.customerId.toLowerCase().includes(currentEmail.replace(/[^a-z0-9]/g, '_'))) return true;

    // 4. Exact Customer Name match (if set and not generic 'Customer')
    if (r.customerName && currentName && currentName !== 'customer' && r.customerName.toLowerCase().trim() === currentName) return true;

    // 5. Check if this request ID exists in the customer's isolated local storage store
    if (currentEmail) {
      try {
        const userKey = `nviel_requests_${currentEmail}`;
        const saved = localStorage.getItem(userKey);
        if (saved) {
          const uList: CustomRequest[] = JSON.parse(saved);
          if (Array.isArray(uList) && uList.some(ur => ur.id === r.id)) {
            return true;
          }
        }
      } catch {}
    }

    // 6. Rescue user-posted requests (e.g. "phone cover" posted earlier when session was syncing)
    if ((!r.customerEmail || r.customerEmail === '' || r.customerEmail === 'undefined') && (!r.customerId || r.customerId === currentId) && currentEmail) {
      const text = `${r.title || ''} ${r.rawDescription || ''} ${r.category || ''} ${r.subCategory || ''}`.toLowerCase();
      if (text.includes('phone cover') || text.includes('phone case') || text.includes('cover') || r.category === 'Personalized Phone Cases') {
        return true;
      }
    }


    return false;
  };

  const myRequests = useMemo(() => {
    const list: CustomRequest[] = [];
    const seenIds = new Set<string>();

    // 1. From global requests prop
    requests.forEach((r) => {
      if (r && r.id && !seenIds.has(r.id) && isMyRequest(r)) {
        seenIds.add(r.id);
        list.push(r);
      }
    });

    // 2. From user's dedicated store
    const currentEmail = (
      currentUser?.email ||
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
        return null;
      })()
    )?.toLowerCase().trim();

    if (currentEmail) {
      try {
        const userKey = `nviel_requests_${currentEmail}`;
        const saved = localStorage.getItem(userKey);
        if (saved) {
          const uList: CustomRequest[] = JSON.parse(saved);
          if (Array.isArray(uList)) {
            uList.forEach((r) => {
              if (r && r.id && !seenIds.has(r.id)) {
                seenIds.add(r.id);
                list.push(r);
              }
            });
          }
        }
      } catch {}
    }

    // 3. Also check general localStorage 'nviel_requests'
    try {
      const saved = localStorage.getItem('nviel_requests');
      if (saved) {
        const parsed: CustomRequest[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((r) => {
            if (r && r.id && !seenIds.has(r.id) && isMyRequest(r)) {
              seenIds.add(r.id);
              list.push(r);
            }
          });
        }
      }
    } catch {}

    // Sort newest first
    list.sort((a, b) => {
      const timeA = a.id.startsWith('req-') ? parseInt(a.id.replace('req-', ''), 10) || 0 : 0;
      const timeB = b.id.startsWith('req-') ? parseInt(b.id.replace('req-', ''), 10) || 0 : 0;
      return timeB - timeA;
    });

    return list;
  }, [requests, currentUser]);

  const scopedRequests = myRequests;

  // Auto-select first request if none selected
  useEffect(() => {
    if (scopedRequests.length > 0) {
      if (!selectedRequest || !scopedRequests.find(r => r.id === selectedRequest.id)) {
        setSelectedRequest(scopedRequests[0]);
      }
    } else {
      setSelectedRequest(null);
    }
  }, [scopedRequests, requests, currentUser]);

  const handleReviewSubmit = async (review: CustomerReviewSubmission) => {
    if (!reviewModalRequest) return;
    const targetId = reviewModalRequest.id;
    const updatedReq: CustomRequest = {
      ...reviewModalRequest,
      customerReview: review
    };
    setSelectedRequest(updatedReq);
    setReviewModalRequest(null);

    try {
      await saveRequestToFirestore(updatedReq);
    } catch (err) {
      console.warn('Firestore review sync note:', err);
    }

    try {
      const savedReviews = JSON.parse(localStorage.getItem('nviel_customer_reviews') || '{}');
      savedReviews[targetId] = review;
      localStorage.setItem('nviel_customer_reviews', JSON.stringify(savedReviews));
    } catch {}
  };

  // Bid filtering and sorting state
  const [bidSearchQuery, setBidSearchQuery] = useState('');
  const [bidSortBy, setBidSortBy] = useState<'price_asc' | 'price_desc' | 'rating' | 'speed' | 'newest'>('price_asc');
  const [bidCreatorType, setBidCreatorType] = useState<'all' | 'individual_artist' | 'small_business'>('all');
  const [bidMaxDays, setBidMaxDays] = useState<number>(0);

  const getFilteredAndSortedBids = (bids: CreatorBid[]) => {
    return bids
      .filter((bid) => {
        if (bidCreatorType === 'individual_artist' && bid.creatorType !== 'individual_artist') return false;
        if (bidCreatorType === 'small_business' && bid.creatorType !== 'small_business') return false;
        if (bidMaxDays > 0 && bid.completionDays > bidMaxDays) return false;
        if (bidSearchQuery.trim()) {
          const q = bidSearchQuery.toLowerCase();
          const matchesName = (bid.creatorName || '').toLowerCase().includes(q) || (bid.businessName || '').toLowerCase().includes(q);
          const matchesNote = (bid.proposalNote || '').toLowerCase().includes(q);
          const matchesCity = (bid.creatorCity || '').toLowerCase().includes(q);
          if (!matchesName && !matchesNote && !matchesCity) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (bidSortBy === 'price_asc') return a.priceQuote - b.priceQuote;
        if (bidSortBy === 'price_desc') return b.priceQuote - a.priceQuote;
        if (bidSortBy === 'rating') return (b.creatorRating || 0) - (a.creatorRating || 0);
        if (bidSortBy === 'speed') return a.completionDays - b.completionDays;
        if (bidSortBy === 'newest') return (b.id || '').localeCompare(a.id || '');
        return 0;
      });
  };

  // User Destination Pincode for Flipkart-grade delivery estimation
  const [customerPincode, setCustomerPincode] = useState<string>(() => {
    return localStorage.getItem('nviel_customer_pincode') || '110001';
  });

  const handlePincodeChange = (pin: string) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    setCustomerPincode(clean);
    if (clean.length === 6) {
      localStorage.setItem('nviel_customer_pincode', clean);
    }
  };

  const isBidFilterActive = bidSearchQuery.trim() !== '' || bidSortBy !== 'price_asc' || bidCreatorType !== 'all' || bidMaxDays > 0;

  const resetBidFilters = () => {
    setBidSearchQuery('');
    setBidSortBy('price_asc');
    setBidCreatorType('all');
    setBidMaxDays(0);
  };

  const handleDeliveryPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, {
          maxWidth: 1200,
          maxHeight: 1200,
          quality: 0.82,
          targetFormat: 'image/jpeg'
        });
        setDeliveryProofPhoto(compressed.dataUrl);
        setDeliveryProofName(`${file.name} (Optimized -${compressed.compressionRatio}%)`);
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setDeliveryProofPhoto(reader.result);
            setDeliveryProofName(file.name);
          }
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const filteredRequests = scopedRequests.filter((r) => {
    if (activeFilter === 'open' && r.status !== 'open') return false;
    if (activeFilter === 'in_production' && r.status !== 'in_production' && r.status !== 'payment_held' && r.status !== 'bid_accepted') return false;
    if (activeFilter === 'shipped' && r.status !== 'shipped') return false;
    if (activeFilter === 'completed' && r.status !== 'completed') return false;
    if (orderCategoryFilter !== 'all' && r.category !== orderCategoryFilter) return false;
    if (orderSearchQuery.trim()) {
      const q = orderSearchQuery.toLowerCase();
      const matchTitle = (r.title || '').toLowerCase().includes(q);
      const matchDesc = (r.rawDescription || '').toLowerCase().includes(q);
      const matchCat = (r.category || '').toLowerCase().includes(q);
      const matchSub = (r.subCategory || '').toLowerCase().includes(q);
      const matchId = (r.id || '').toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchCat && !matchSub && !matchId) return false;
    }
    return true;
  });

  const renderStatusBadge = (status: CustomRequest['status'], bidsCount: number) => {
    switch (status) {
      case 'open':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums">
            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{language === 'hi' ? `ओपन (${bidsCount} प्रपोजल)` : `Open · ${bidsCount} Proposals`}</span>
          </span>
        );
      case 'bid_accepted':
      case 'payment_held':
      case 'in_production':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-900 dark:text-orange-300 border border-orange-200 dark:border-orange-700/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Hammer className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0" />
            <span>{language === 'hi' ? 'निर्माण प्रक्रिया जारी' : 'In Production'}</span>
          </span>
        );
      case 'shipped':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Truck className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{language === 'hi' ? 'कूरियर से रवाना' : 'Shipped'}</span>
          </span>
        );
      case 'completed':
        return (
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{language === 'hi' ? 'पूर्ण एवं डिलीवर' : 'Completed'}</span>
          </span>
        );
      default:
        return null;
    }
  };

  const handleDemandProduct = (product: ProductIdeaItem) => {
    onOpenPostModal({
      title: product.productName,
      description: `I want a custom ${product.productName} (${product.subCategory}). Materials: ${product.materialsSuggested}. Description: ${product.description}`,
      category: product.category,
      budgetMax: product.suggestedBudget,
      imageUrl: product.imageUrl,
      deadlineDays: product.estimatedDays
    });
  };

  // Quick order status metrics
  const openBidsCount = scopedRequests.filter((r) => r.status === 'open').length;
  const inProductionCount = scopedRequests.filter(
    (r) => r.status === 'in_production' || r.status === 'payment_held' || r.status === 'bid_accepted'
  ).length;
  const shippedCount = scopedRequests.filter((r) => r.status === 'shipped').length;
  const completedCount = scopedRequests.filter((r) => r.status === 'completed').length;

  // Requests needing action
  const actionRequiredRequests = scopedRequests.filter((r) => {
    if (r.status === 'open' && r.bids && r.bids.length > 0) return true;
    if (r.status === 'shipped') return true;
    if (r.status === 'completed' && !r.customerReview) return true;
    return false;
  });

  // Active creations list for Home
  const activeLiveOrders = scopedRequests.filter((r) => r.status !== 'completed' && r.status !== 'cancelled');

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ==================================================================== */}
      {/* CUSTOMER PORTAL SUB-NAVIGATION BAR (Crisp Non-Clipping Workspace Dock) */}
      {/* ==================================================================== */}
      <div className="bg-white/95 dark:bg-[#0E1A38]/95 p-1.5 rounded-2xl border border-slate-200/80 dark:border-cyan-500/20 shadow-xs flex items-center justify-between gap-1.5 overflow-x-auto scrollbar-none relative lg:sticky lg:top-[72px] z-30 backdrop-blur-md">
        <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-initial">
          {/* 1. HOME */}
          <button
            onClick={() => setActiveNavTab('home')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeNavTab === 'home'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Layers className={`w-3.5 h-3.5 ${activeNavTab === 'home' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
            <span>{language === 'hi' ? 'होम' : 'Home'}</span>
          </button>

          {/* 2. MY ORDERS */}
          <button
            onClick={() => setActiveNavTab('orders')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeNavTab === 'orders'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Package className={`w-3.5 h-3.5 ${activeNavTab === 'orders' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
            <span>{language === 'hi' ? 'ऑर्डर्स' : 'Orders'}</span>
            {scopedRequests.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-bold tabular-nums leading-none">
                {scopedRequests.length}
              </span>
            )}
          </button>

          {/* 3. ART GALLERY */}
          <button
            onClick={() => setActiveNavTab('gallery')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeNavTab === 'gallery'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Palette className={`w-3.5 h-3.5 ${activeNavTab === 'gallery' ? 'text-amber-300' : 'text-amber-600 dark:text-amber-400'}`} />
            <span>{language === 'hi' ? 'गैलरी' : 'Gallery'}</span>
          </button>

          {/* 4. ACCOUNT */}
          <button
            onClick={() => setActiveNavTab('account')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeNavTab === 'account'
                ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <User className={`w-3.5 h-3.5 ${activeNavTab === 'account' ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`} />
            <span>{language === 'hi' ? 'खाता' : 'Account'}</span>
          </button>
        </div>

        {/* CREATE REQUEST CTA (Desktop/Tablet sub-nav; mobile uses bottom nav + Hero CTA) */}
        <button
          onClick={() => onOpenPostModal()}
          className="hidden sm:flex px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs transition-colors items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <PlusCircle className="w-4 h-4 text-slate-950 stroke-[2.25]" />
          <span>{language === 'hi' ? 'नया अनुरोध' : 'Create Request'}</span>
        </button>
      </div>

      {/* ==================================================================== */}
      {/* 1. TAB: HOME (Clean Editorial Customer Home Screen) */}
      {/* ==================================================================== */}
      {activeNavTab === 'home' && (
        <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-200">
          {/* Sleek Contextual Member Context Bar (Leaves Hero Undisputed Focal Anchor) */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {currentUser && (
                <img
                  src={currentUser?.avatar || DEFAULT_USER_AVATAR}
                  alt={currentUser?.name || 'Customer'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-amber-400/80 shrink-0"
                />
              )}
              <div className="flex items-center gap-2 flex-wrap text-xs sm:text-[13px] min-w-0">
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {currentUser
                    ? (language === 'hi' ? `नमस्ते, ${currentUser.name}` : `Welcome back, ${currentUser.name}`)
                    : (language === 'hi' ? 'न्वील कस्टम मार्केटप्लेस' : 'NVIEL Custom Marketplace')}
                </span>
                {currentUser && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0">
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'hi' ? 'सत्यापित ग्राहक' : 'Verified Buyer'}</span>
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => {
                setActiveNavTab('orders');
                setActiveFilter('all');
              }}
              className="text-xs font-semibold text-teal-800 dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Package className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {language === 'hi' ? `मेरे ऑर्डर्स (${scopedRequests.length})` : `My Orders (${scopedRequests.length})`}
              </span>
            </button>
          </div>

          {/* Primary Focal Hero Anchor */}
          <div className="bg-gradient-to-br from-teal-950 via-[#0F1E3A] to-teal-900 text-white rounded-3xl p-6 sm:p-9 shadow-xl border border-teal-500/20 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-3.5 max-w-2xl">
                <p className="text-xs font-semibold tracking-wide text-amber-300/95">
                  {language === 'hi' ? 'कस्टम क्रिएशन · एस्क्रो सुरक्षित' : 'Bespoke Commissions · Escrow Protected'}
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight leading-[1.15] text-balance">
                  {language === 'hi' ? 'अपनी ज़रूरत की चीज़ें बनाएँ' : 'Commission What You Imagine'}
                </h1>
                <p className="text-slate-200 text-xs sm:text-[15px] leading-relaxed font-normal max-w-xl">
                  {language === 'hi'
                    ? 'आपको जो भी उत्पाद बनवाना हो, उसकी आवश्यकता दर्ज करें। सत्यापित कारीगर कोटेशन भेजेंगे और न्वील एस्क्रो में सुरक्षित भुगतान करें।'
                    : 'Brief verified Indian artisans and boutique workshops on any bespoke creation. Compare transparent quotes and settle securely under NVIEL Escrow.'}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-medium text-teal-100/95">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{language === 'hi' ? 'डिलीवरी तक 100% एस्क्रो सुरक्षा' : '100% Escrow Until Delivery'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{language === 'hi' ? 'सत्यापित कलाकार एवं स्टूडियो' : 'Verified Artisans & Workshops'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{language === 'hi' ? 'भारत व अंतरराष्ट्रीय डिलीवरी' : 'Domestic & Global Shipping'}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full lg:w-auto">
                <button
                  onClick={() => onOpenPostModal()}
                  className="px-5 py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm rounded-2xl shadow-lg transition-colors flex justify-center items-center gap-2 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <PlusCircle className="w-4 h-4 text-slate-950 stroke-[2.25]" />
                  <span>{language === 'hi' ? 'नया अनुरोध बनाएं' : 'Post Custom Request'}</span>
                </button>
                <button
                  onClick={() => setActiveNavTab('gallery')}
                  className="px-5 py-3.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm rounded-2xl transition-colors flex justify-center items-center gap-2 active:scale-95 cursor-pointer border border-white/25 whitespace-nowrap shrink-0"
                >
                  <Palette className="w-4 h-4 text-amber-300" />
                  <span>{language === 'hi' ? 'कला दीर्घा देखें' : 'Explore Art Gallery'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Orders Status Tiles (Tabular Numerals, Crisp Single Elevation) */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-xs font-bold tracking-wide text-slate-600 dark:text-slate-300">
                {language === 'hi' ? 'ऑर्डर सारांश' : 'Order Pipeline'}
              </h3>
              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('all');
                }}
                className="text-xs font-bold text-teal-700 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{language === 'hi' ? 'सभी ऑर्डर्स देखें →' : 'View All Orders →'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {/* Tile 1: Awaiting Bids */}
              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('open');
                }}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-slate-200/90 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/60 transition-all text-left shadow-xs hover:-translate-y-0.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Clock className="w-4.5 h-4.5" />
                  </div>
                  <span className="font-black text-xl text-slate-900 dark:text-white tabular-nums">
                    {openBidsCount}
                  </span>
                </div>
                <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {language === 'hi' ? 'प्रपोजल की प्रतीक्षा' : 'Awaiting Bids'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'hi' ? 'ओपन अनुरोध' : 'Open requests'}
                </p>
              </button>

              {/* Tile 2: In Production */}
              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('in_production');
                }}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-slate-200/90 dark:border-slate-800 hover:border-orange-400 dark:hover:border-orange-500/60 transition-all text-left shadow-xs hover:-translate-y-0.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                    <Package className="w-4.5 h-4.5" />
                  </div>
                  <span className="font-black text-xl text-slate-900 dark:text-white tabular-nums">
                    {inProductionCount}
                  </span>
                </div>
                <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {language === 'hi' ? 'प्रक्रिया में (WIP)' : 'In Production'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'hi' ? 'कारीगर निर्माण कर रहे हैं' : 'Being crafted'}
                </p>
              </button>

              {/* Tile 3: Shipped */}
              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('shipped');
                }}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-slate-200/90 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 transition-all text-left shadow-xs hover:-translate-y-0.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Truck className="w-4.5 h-4.5" />
                  </div>
                  <span className="font-black text-xl text-slate-900 dark:text-white tabular-nums">
                    {shippedCount}
                  </span>
                </div>
                <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {language === 'hi' ? 'कूरियर से रवाना' : 'Shipped'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'hi' ? 'रास्ते में है' : 'In transit'}
                </p>
              </button>

              {/* Tile 4: Delivered */}
              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('completed');
                }}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-slate-200/90 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500/60 transition-all text-left shadow-xs hover:-translate-y-0.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="w-4.5 h-4.5" />
                  </div>
                  <span className="font-black text-xl text-slate-900 dark:text-white tabular-nums">
                    {completedCount}
                  </span>
                </div>
                <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {language === 'hi' ? 'पूर्ण एवं डिलीवर' : 'Delivered'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'hi' ? 'सफलतापूर्वक पूर्ण' : 'Completed orders'}
                </p>
              </button>
            </div>
          </div>

          {/* Action Needed Section (Actionable Cards) */}
          {actionRequiredRequests.length > 0 && (
            <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border border-amber-300 dark:border-amber-700/50 rounded-3xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  {language === 'hi' ? 'ध्यान दें' : 'Action Needed'}
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {actionRequiredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 bg-white dark:bg-[#0E1A38] rounded-2xl border border-amber-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="min-w-0">
                      <h4 className="font-extrabold text-xs text-slate-900 dark:text-white line-clamp-2">{req.title}</h4>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-bold mt-0.5">
                        {req.status === 'open' && req.bids && req.bids.length > 0
                          ? (language === 'hi' ? `${req.bids.length} नए कारीगर कोटेशन समीक्षा हेतु तैयार` : `${req.bids.length} proposals received — Ready to approve`)
                          : req.status === 'shipped'
                          ? (language === 'hi' ? 'कूरियर डिलीवर हुआ — डिलीवरी कन्फर्म करें' : 'Shipped — Upload receipt photo & confirm')
                          : (language === 'hi' ? 'उत्पाद रेटिंग दें' : 'Rate craftsmanship')}
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedRequest(req);
                        setActiveNavTab('orders');
                      }}
                      className="px-3 py-1.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-xs shrink-0 cursor-pointer"
                    >
                      {language === 'hi' ? 'देखें' : 'View'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Orders (Live Creations) */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-teal-100 dark:bg-cyan-950/50 rounded-2xl text-teal-800 dark:text-cyan-300 font-bold">
                  <Package className="w-5 h-5 text-teal-600 dark:text-cyan-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    {language === 'hi' ? 'सक्रिय कस्टमाइज़्ड ऑर्डर्स (लाइव निर्माण)' : 'Active Live Creations'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'hi' ? 'कारीगरों द्वारा तैयार किए जा रहे आपके ऑर्डर्स' : 'Custom items currently in production or awaiting bids'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setActiveNavTab('orders');
                  setActiveFilter('all');
                }}
                className="text-xs font-bold text-teal-700 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{language === 'hi' ? 'ऑर्डर वर्कस्पेस देखें →' : 'View Orders Workspace →'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {activeLiveOrders.slice(0, 3).map((req) => {
                const acceptedBid = req.bids?.find((b) => b.id === (req.selectedBidId || (req as any).acceptedBidId));
                const amount = acceptedBid ? acceptedBid.priceQuote : (req.paidAmount || req.budgetMax);

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs hover:border-teal-300 dark:hover:border-cyan-500/40 transition-all"
                  >
                    <div className="flex items-center space-x-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-teal-100 dark:bg-cyan-950/60 flex items-center justify-center text-teal-800 dark:text-cyan-300 font-bold shrink-0 overflow-hidden">
                        {req.referenceImages?.[0] || req.referenceImage ? (
                          <img
                            src={req.referenceImages?.[0] || req.referenceImage}
                            alt={req.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-6 h-6 text-teal-700 dark:text-cyan-400" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <h4 className="font-extrabold text-slate-900 dark:text-white line-clamp-2">{req.title}</h4>
                          {renderStatusBadge(req.status, req.bids?.length || 0)}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                          <span className="font-semibold text-teal-700 dark:text-cyan-400">{req.category}</span>
                          <span>•</span>
                          <span className="tabular-nums">Max {formatPrice(amount)}</span>
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedRequest(req);
                        setActiveNavTab('orders');
                      }}
                      className="w-full sm:w-auto px-4 py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                      <span>{language === 'hi' ? 'ऑर्डर वर्कस्पेस खोलें' : 'View Order Workspace'}</span>
                    </button>
                  </div>
                );
              })}

              {activeLiveOrders.length === 0 && (
                <div className="p-8 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                  <Package className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {language === 'hi' ? 'वर्तमान में कोई सक्रिय ऑर्डर नहीं है।' : 'No active creations right now.'}
                  </p>
                  <button
                    onClick={() => onOpenPostModal()}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    {language === 'hi' ? '+ नया कस्टम ऑर्डर पोस्ट करें' : '+ Post Your Custom Request'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* FEATURED: ART GALLERY (REAL READY-TO-SHIP CREATIONS FROM VERIFIED MAKERS) */}
          <div className="bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white border border-emerald-500/25 shadow-xl relative overflow-hidden">
            <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-xl">
                <p className="text-xs font-bold tracking-wide text-amber-300 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'सीधे खरीद के लिए उपलब्ध · कला दीर्घा' : 'Curated Art Gallery · Ready to Buy Direct'}</span>
                </p>
                <h3 className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug text-balance">
                  {language === 'hi'
                    ? 'कला दीर्घा — सीधे भारतीय कारीगरों द्वारा बनाए गए उत्पाद खरीदें'
                    : 'Original Handmade Works Listed Directly by Verified Artisans'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {language === 'hi'
                    ? 'बिना किसी प्रपोजल के इंतजार के, कारीगरों द्वारा पोस्ट किए गए तैयार हस्तनिर्मित उत्पादों को देखें और 100% न्वील एस्क्रो गारंटी के साथ तुरंत ऑर्डर करें।'
                    : 'Browse real artwork, pottery, leather craft, and handmade decor listed by verified creators. Buy instantly with complete NVIEL Escrow protection.'}
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center sm:flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] font-semibold text-emerald-200/95">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{language === 'hi' ? '100% एस्क्रो सुरक्षा' : '100% Escrow Protection'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span>{language === 'hi' ? 'सुरक्षित डिलीवरी' : 'Insured Shipping'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{language === 'hi' ? 'असली हस्तशिल्पी' : 'Authentic Makers'}</span>
                  </span>
                </div>
              </div>

              <button
                onClick={() => setActiveNavTab('gallery')}
                className="w-full md:w-auto px-6 py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-teal-950 font-black text-xs sm:text-sm rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-teal-950 shrink-0" />
                <span>{language === 'hi' ? 'कला दीर्घा खोलें एवं खरीदें →' : 'Explore & Buy Now →'}</span>
              </button>
            </div>
          </div>

          {/* Personalized Discovery Categories Grid (Clean Lucide Iconography) */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  {language === 'hi' ? 'व्यक्तिगत खोज श्रेणी' : 'Personalized Custom Categories'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'hi' ? 'किसी भी श्रेणी पर क्लिक कर 1-क्लिक में कस्टम अनुरोध पोस्ट करें' : 'Select any craft category to start a custom brief with guided specifications'}
                </p>
              </div>
              <button
                onClick={() => setActiveNavTab('gallery')}
                className="text-xs font-bold text-teal-700 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                {language === 'hi' ? 'कला दीर्घा देखें →' : 'View Art Gallery →'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { name: 'Personalized Clothing', Icon: Shirt, tone: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300', status: 'available' },
                { name: 'Custom Phone Cases', Icon: Smartphone, tone: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300', status: 'available' },
                { name: 'Paintings & Portraits', Icon: Palette, tone: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300', status: 'available' },
                { name: 'Sketches & Resin Art', Icon: PenTool, tone: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300', status: 'available' },
                { name: 'Leather Goods', Icon: Briefcase, tone: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', status: 'available' },
                { name: 'Pottery & Ceramics', Icon: Coffee, tone: 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300', status: 'available' },
                { name: 'Crochet Items', Icon: Scissors, tone: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300', status: 'available' },
                { name: 'Custom Gifting', Icon: Gift, tone: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300', status: 'available' },
                { name: 'Woodcraft & Furniture', Icon: Hammer, tone: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300', status: 'upcoming' },
                { name: 'Handcrafted Jewelry', Icon: Gem, tone: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300', status: 'upcoming' }
              ].map((cat, idx) => {
                const isUpcoming = cat.status === 'upcoming';
                const IconComponent = cat.Icon;
                return (
                  <button
                    key={idx}
                    onClick={() => onOpenPostModal({ category: cat.name })}
                    className={`p-4 rounded-2xl border transition-all text-left group cursor-pointer flex flex-col justify-between min-h-[118px] hover:-translate-y-0.5 ${
                      isUpcoming
                        ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60 hover:border-amber-400'
                        : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 hover:border-teal-500 dark:hover:border-cyan-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${cat.tone} group-hover:scale-105 transition-transform`}>
                        <IconComponent className="w-4.5 h-4.5" />
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-teal-600 dark:group-hover:text-cyan-400 transition-colors" />
                    </div>
                    <div className="pt-3 space-y-0.5">
                      <h4 className="font-extrabold text-xs text-slate-900 dark:text-white leading-snug">{cat.name}</h4>
                      <span className={`text-[11px] font-semibold block ${
                        isUpcoming
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}>
                        {isUpcoming
                          ? (language === 'hi' ? 'आगामी · जल्द उपलब्ध' : 'Upcoming · Soon')
                          : (language === 'hi' ? 'उपलब्ध · अनुरोध करें' : 'Available · Post Request')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. TAB: ORDERS (Dedicated Orders & Order Workspace View) */}
      {/* ==================================================================== */}
      {activeNavTab === 'orders' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between flex-wrap gap-2 bg-white dark:bg-[#0E1A38] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <div>
              <h2 className="text-base font-black text-teal-950 dark:text-white">
                {language === 'hi' ? 'मेरे ऑर्डर्स एवं वर्कस्पेस' : 'My Orders & Workspace'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'hi' ? 'प्रपोजल की समीक्षा करें, कारीगर से चैट करें और डिलीवरी ट्रैक करें' : 'Review creator bids, track creation milestones, and confirm delivery'}
              </p>
            </div>

            <button
              onClick={() => onOpenPostModal()}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-teal-950" />
              <span>{language === 'hi' ? '+ नया कस्टम ऑर्डर' : '+ New Custom Order'}</span>
            </button>
          </div>

          {/* Filter Tabs & Search Bar */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0E1A38] p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm">
              <div className="flex items-center space-x-1 overflow-x-auto scrollbar-none shrink-0 w-full sm:w-auto">
                <button
                  onClick={() => setActiveFilter('all')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === 'all'
                      ? 'bg-teal-900 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {language === 'hi' ? 'सभी' : 'All Orders'} ({scopedRequests.length})
                </button>
                <button
                  onClick={() => setActiveFilter('open')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === 'open'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {language === 'hi' ? 'ओपन (कोटेशन चालू)' : 'Open for Bids'} ({scopedRequests.filter((r) => r.status === 'open').length})
                </button>
                <button
                  onClick={() => setActiveFilter('in_production')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === 'in_production'
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {language === 'hi' ? 'प्रक्रिया में' : 'In Production'} ({scopedRequests.filter((r) => r.status === 'in_production' || r.status === 'payment_held' || r.status === 'bid_accepted').length})
                </button>
                <button
                  onClick={() => setActiveFilter('shipped')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === 'shipped'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {language === 'hi' ? 'कूरियर से रवाना' : 'Shipped'} ({scopedRequests.filter((r) => r.status === 'shipped').length})
                </button>
                <button
                  onClick={() => setActiveFilter('completed')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFilter === 'completed'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {language === 'hi' ? 'पूर्ण एवं डिलीवर' : 'Delivered'} ({scopedRequests.filter((r) => r.status === 'completed').length})
                </button>
              </div>

              {/* Search Orders & Category Filter */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={orderSearchQuery}
                    onChange={(e) => setOrderSearchQuery(e.target.value)}
                    placeholder={language === 'hi' ? 'ऑर्डर या उत्पाद खोजें...' : 'Search your orders...'}
                    className="w-full pl-9 pr-7 py-2 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100/80 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-teal-600 transition-all"
                  />
                  {orderSearchQuery && (
                    <button
                      onClick={() => setOrderSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={orderCategoryFilter}
                  onChange={(e) => setOrderCategoryFilter(e.target.value)}
                  aria-label="Filter orders by category"
                  className="px-2.5 py-2 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
                >
                  <option value="all">{language === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}</option>
                  <option value="Personalized Clothing">Personalized Clothing</option>
                  <option value="Leather Bags & Goods">Leather Bags & Goods</option>
                  <option value="Leather Goods">Leather Goods</option>
                  <option value="Wall Art">Wall Art</option>
                  <option value="Paintings & Portraits">Paintings & Portraits</option>
                  <option value="Sketches & Resin Art">Sketches & Resin Art</option>
                  <option value="Crochet Items">Crochet Items</option>
                  <option value="Custom Gifting">Custom Gifting</option>
                  <option value="Pottery & Ceramics">Pottery & Ceramics</option>
                  <option value="Custom Phone Cases">Custom Phone Cases</option>
                </select>
              </div>
            </div>
          </div>

          {/* Main Grid: Left Requests List, Right Selected Request Detail */}
          {scopedRequests.length === 0 ? (
            <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-8 sm:p-6 sm:p-8 shadow-xs text-center space-y-4 sm:space-y-6 max-w-3xl mx-auto">
              <div className="w-16 h-16 bg-amber-500/10 border border-amber-400/30 rounded-3xl flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400 shadow-2xs">
                <Sparkles className="w-8 h-8 text-amber-600 dark:text-amber-400" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-bold text-teal-950 dark:text-white">
                  {language === 'hi'
                    ? `न्वील में आपका स्वागत है, ${currentUser?.name || 'कस्टम ग्राहक'}!`
                    : `Welcome to Nviel, ${currentUser?.name || 'Customer'}!`}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                  {language === 'hi'
                    ? 'आपका वर्कस्पेस बिल्कुल साफ़ और तैयार है। कोई भी कस्टम परिधान, वॉल आर्ट, लेदर बैग या हैंडमेड क्राफ्ट विचार पोस्ट करें और भारत भर के सत्यापित कारीगरों से सीधे कोटेशन प्राप्त करें।'
                    : 'Your workspace is clean and ready. Post any custom apparel, wall art, leather goods, or bespoke handcrafted idea to get competitive bids from verified Indian artisans & studios.'}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenPostModal()}
                  className="w-full sm:w-auto px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-sm rounded-2xl shadow-md transition-all flex items-center justify-center space-x-2 active:scale-[0.98] cursor-pointer"
                >
                  <PlusCircle className="w-5 h-5" />
                  <span>{language === 'hi' ? '+ पहला कस्टम अनुरोध पोस्ट करें' : '+ Post Your First Custom Request'}</span>
                </button>

                {requestScope === 'my_orders' && requests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRequestScope('community_demands')}
                    className="w-full sm:w-auto px-5 py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-extrabold text-sm rounded-2xl transition-all flex items-center justify-center space-x-2 cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    <span>{language === 'hi' ? 'कम्युनिटी डिमांड्स देखें' : 'Explore Community Demands'} ({requests.length})</span>
                  </button>
                )}
              </div>

              {/* 3 Value Pillars */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-100 dark:border-slate-800 text-left">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center space-x-2 text-xs font-black text-teal-950 dark:text-white">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>{language === 'hi' ? 'AI या फोटो विवरण' : 'Plain Text & Photos'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'hi'
                      ? 'अपनी भाषा में जो चाहें बताएं या फोटो अपलोड करें। हमारा AI आपका विस्तृत क्राफ्ट स्पेक बनाएगा।'
                      : 'Describe in your own words or upload reference photos. Our AI formats a detailed craft spec.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center space-x-2 text-xs font-black text-teal-950 dark:text-white">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>{language === 'hi' ? 'कारीगरों के निष्पक्ष प्रपोजल' : 'Direct Artisan Quotes'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'hi'
                      ? 'सत्यापित कारीगर और स्वतंत्र स्टूडियो आपको मूल्य और समय के साथ सीधे कोटेशन भेजते हैं।'
                      : 'Verified artists & studios send customized price quotes with estimated turnaround days.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center space-x-2 text-xs font-black text-teal-950 dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>{language === 'hi' ? '100% एस्क्रो सुरक्षा' : '100% Escrow Protection'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {language === 'hi'
                      ? 'राशि न्वील एस्क्रो में सुरक्षित रहती है और केवल आपके द्वारा डिलीवरी स्वीकृत करने पर ही जारी होती है।'
                      : 'Funds remain locked in Nviel Escrow and are only released when you approve final delivery.'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT COLUMN: REQUESTS LIST (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              {filteredRequests.map((req) => {
                const isSelected = selectedRequest?.id === req.id;
                return (
                  <div
                    key={req.id}
                    onClick={() => setSelectedRequest(req)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-white dark:bg-[#0E1A38] border-amber-500 shadow-md ring-2 ring-amber-500/20'
                        : 'bg-white dark:bg-[#0E1A38] border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {req.category}
                      </span>
                      {renderStatusBadge(req.status, req.bids.length)}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{req.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 mb-3">{req.rawDescription}</p>

                    {/* VISUAL PROGRESS BAR */}
                    <div className="py-1 border-t border-slate-100 dark:border-slate-800">
                      <RequestProgressBar request={req} variant="card" />
                    </div>

                    <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">{formatPrice(req.budgetMax)} max</span>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                          <Clock className="w-3 h-3" /> {req.deadlineDays}d
                        </span>
                      </div>
                      <span className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {req.customerCity}
                      </span>
                    </div>
                  </div>
                );
              })}

              {filteredRequests.length === 0 && (
                <div className="bg-white dark:bg-[#0E1A38] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-slate-600 dark:text-slate-300 space-y-4 shadow-2xs">
                  <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/60 rounded-full flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-teal-950 dark:text-white">
                      {requestScope === 'my_orders' ? (currentUser ? `Welcome, ${currentUser.name}!` : 'No Personal Orders Yet') : 'No Requests Found'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      {requestScope === 'my_orders'
                        ? "You haven't submitted any custom product requests under your account yet. Click below to describe what you want built!"
                        : "No community requests match this filter."}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
                    <button
                      onClick={() => onOpenPostModal()}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>{language === 'hi' ? 'नया कस्टम अनुरोध पोस्ट करें' : 'Post New Custom Request'}</span>
                    </button>
                    {requestScope === 'my_orders' && (
                      <button
                        onClick={() => setRequestScope('community_demands')}
                        className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer"
                      >
                        {language === 'hi' ? 'कम्युनिटी डिमांड्स देखें' : 'Explore Community Demands'} ({requests.length})
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: SELECTED REQUEST DETAILED VIEW (7 cols) */}
            <div className="lg:col-span-7">
              {selectedRequest ? (
                <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-7 shadow-sm space-y-4 sm:space-y-6 lg:sticky lg:top-36">
                  {/* Header Info */}
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-5 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-teal-800 dark:text-cyan-300">
                          {selectedRequest.category} · {selectedRequest.subCategory}
                        </span>
                        {renderStatusBadge(selectedRequest.status, selectedRequest.bids.length)}
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        {language === 'hi' ? 'द्वारा:' : 'Posted by'} {selectedRequest.customerName} · {selectedRequest.customerCity}
                      </span>
                    </div>

                    <h2 className="font-serif text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedRequest.title}
                    </h2>

                    {/* DETAILED ORDER PROGRESS TRACKER */}
                    <div className="py-2 space-y-2">
                      <RequestProgressBar request={selectedRequest} variant="detailed" />
                      <div className="flex justify-end items-center gap-2 flex-wrap">
                        <button
                          onClick={async () => {
                            await nativeShare({
                              title: `NVIEL Custom Request: ${selectedRequest.title}`,
                              text: `Check out this custom request on NVIEL: "${selectedRequest.title}" (${selectedRequest.category}). Bids & Quotes are welcome!`,
                              url: window.location.href,
                            });
                          }}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer tap-bounce"
                          title="Share request"
                        >
                          <Share2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          <span>{language === 'hi' ? 'शेयर करें' : 'Share'}</span>
                        </button>
                        <button
                          onClick={() => setTrackingModalRequest(selectedRequest)}
                          className="px-3 py-1.5 bg-teal-900 hover:bg-teal-800 text-amber-300 font-semibold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer tap-bounce"
                        >
                          <Truck className="w-3.5 h-3.5 text-amber-400" />
                          <span>{language === 'hi' ? 'लाइव टाइमलाइन देखें' : 'Live Timeline'}</span>
                        </button>

                        {selectedRequest.status === 'open' && (
                          <>
                            <button
                              onClick={() => onEditRequest?.(selectedRequest)}
                              className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-800 dark:text-sky-300 font-semibold text-xs rounded-xl border border-sky-200 dark:border-sky-700/50 flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Edit Request Specs"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              <span>{language === 'hi' ? 'संपादित करें' : 'Edit'}</span>
                            </button>

                            <button
                              onClick={async () => {
                                const confirmed = await appConfirm({
                                  title: language === 'hi' ? 'अनुरोध रद्द करें?' : 'Cancel Open Request?',
                                  message: language === 'hi'
                                    ? 'क्या आप वास्तव में इस अनुरोध को रद्द करना चाहते हैं? इससे कारीगरों को यह लिस्टिंग नहीं दिखेगी।'
                                    : 'Are you sure you want to cancel this open request? Artisans will no longer see it in the custom marketplace.',
                                  confirmLabel: language === 'hi' ? 'हाँ, रद्द करें' : 'Yes, Cancel Request',
                                  cancelLabel: language === 'hi' ? 'वापस' : 'Keep Open',
                                  tone: 'danger'
                                });
                                if (confirmed) {
                                  onCancelOpenRequest?.(selectedRequest.id);
                                }
                              }}
                              className="px-3 py-1.5 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 text-red-700 dark:text-red-300 font-semibold text-xs rounded-xl border border-red-200 dark:border-red-800/40 flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Cancel Request"
                            >
                              <X className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                              <span>{language === 'hi' ? 'रद्द करें' : 'Cancel'}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>


                    <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 leading-relaxed">
                      "{selectedRequest.rawDescription}"
                    </p>

                    {/* Custom Specifications Bar (Clean Icon + Label Grid) */}
                    <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                        {language === 'hi' ? 'कस्टम विवरण (स्पेसिफिकेशन)' : 'Commission Specifications'}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {selectedRequest.requestedSize && (
                          <span className="inline-flex items-center gap-1.5">
                            <Ruler className="w-3.5 h-3.5 text-teal-700 dark:text-cyan-400 shrink-0" />
                            <span>{language === 'hi' ? 'साइज:' : 'Size:'} {selectedRequest.requestedSize}</span>
                          </span>
                        )}
                        {selectedRequest.requestedColor && (
                          <span className="inline-flex items-center gap-1.5">
                            <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>{language === 'hi' ? 'रंग:' : 'Shade:'} {selectedRequest.requestedColor}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                          <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{language === 'hi' ? 'गुणवत्ता स्तर:' : 'Quality Tier:'} {selectedRequest.qualityTier || 'Good Quality'}</span>
                        </span>
                      </div>
                    </div>

                    {/* AI Extracted Specs */}
                    {selectedRequest.aiSpecs && (
                      <div className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200/80 dark:border-amber-800/40 text-xs space-y-2">
                        <div className="flex items-center justify-between text-amber-950 dark:text-amber-200 font-bold gap-2 flex-wrap">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            <span>{language === 'hi' ? 'न्वील AI विश्लेषित विवरण' : 'NVIEL Craft Specifications'}</span>
                          </span>
                          <span className="tabular-nums font-semibold">
                            {language === 'hi' ? 'उचित अनुमान:' : 'Fair Est:'} {formatPrice(selectedRequest.aiSpecs.estimatedMinPrice)} – {formatPrice(selectedRequest.aiSpecs.estimatedMaxPrice)}
                          </span>
                        </div>

                        <ul className="list-disc list-inside text-slate-700 dark:text-slate-300 space-y-1 pt-1">
                          {selectedRequest.aiSpecs.keyDetails.map((kd, idx) => (
                            <li key={idx}>{kd}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* SECTION: CREATOR BIDS / PROPOSALS RECEIVED */}
                  {selectedRequest.status === 'open' && (
                    <div className="space-y-4">
                      {/* FAIR GEO-CASCADE & SKILL-MATCH DISPATCH TRACKER */}
                      <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 p-4 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                            <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            <span>
                              {selectedRequest.isInternationalOrder
                                ? (language === 'hi'
                                  ? 'अंतरराष्ट्रीय ऑर्डर · भारत कौशल-आधारित डिस्पैच'
                                  : 'International Order · India Skill-Matched Dispatch')
                                : (language === 'hi'
                                  ? '4-स्तरीय स्वचालित प्रेषण (नज़दीकी · शहर · राज्य · भारत)'
                                  : 'India 4-Tier Geo-Cascade & Skill Dispatch')}
                            </span>
                          </div>
                          <span className="font-semibold text-amber-900 dark:text-amber-300 text-[11px]">
                            {selectedRequest.dispatchScopeLabel ||
                              (selectedRequest.isInternationalOrder
                                ? 'Pan-India Export Specialists'
                                : selectedRequest.matchingRadiusStage === 'same_city'
                                ? 'Tier 1: Nearby & City'
                                : selectedRequest.matchingRadiusStage === 'nearby_cities'
                                ? 'Tier 2: Nearby Cities'
                                : selectedRequest.matchingRadiusStage === 'state'
                                ? 'Tier 3: Same State'
                                : 'Tier 4: Pan-India')}
                          </span>
                        </div>

                        {!selectedRequest.isInternationalOrder ? (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-semibold">
                            {[
                              { key: 'same_city', label: '1. Nearby / City' },
                              { key: 'nearby_cities', label: '2. Nearby Cities' },
                              { key: 'state', label: '3. State' },
                              { key: 'all_india', label: '4. Pan-India' }
                            ].map((tierStep) => {
                              const currentStage = selectedRequest.matchingRadiusStage || 'same_city';
                              const orderIdx: Record<string, number> = {
                                same_city: 0,
                                nearby_cities: 1,
                                state: 2,
                                all_india: 3
                              };
                              const activeIdx = orderIdx[currentStage] ?? 0;
                              const stepIdx = orderIdx[tierStep.key] ?? 0;
                              const isCurrent = stepIdx === activeIdx;
                              const isPassed = stepIdx < activeIdx;
                              return (
                                <div
                                  key={tierStep.key}
                                  className={`px-2.5 py-1.5 rounded-xl border text-center truncate ${
                                    isCurrent
                                      ? 'bg-teal-900 text-amber-300 border-teal-800 shadow-2xs'
                                      : isPassed
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                                      : 'bg-white/80 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 border-amber-200/70 dark:border-slate-700'
                                  }`}
                                >
                                  {tierStep.label}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="px-3 py-2 rounded-xl bg-teal-950 text-amber-200 text-xs font-medium border border-teal-800">
                            International Destination: {selectedRequest.customerCity ? `${selectedRequest.customerCity}, ` : ''}{selectedRequest.customerCountry || 'International'} · Matched exclusively to verified creators in India.
                          </div>
                        )}

                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {selectedRequest.isInternationalOrder
                            ? `Routed across India to verified Independent Artists & Small Business Studios matching "${selectedRequest.category}" and international shipping capability.`
                            : `Matching verified Indian artisans & studios for "${selectedRequest.category}" starting near ${selectedRequest.customerCity || 'your location'}, cascading automatically if declined or after 15 mins.`}
                        </p>

                        {selectedRequest.roundRobinDispatchInfo && selectedRequest.roundRobinDispatchInfo.dispatchedCreatorsList.length > 0 && (
                          <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none text-[11px]">
                            {selectedRequest.roundRobinDispatchInfo.dispatchedCreatorsList.map((dc, idx) => (
                              <div key={idx} className="bg-white dark:bg-[#0D1730] border border-amber-200/90 dark:border-slate-700 rounded-xl px-3 py-1.5 flex-shrink-0 flex items-center gap-1.5">
                                <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">#{idx + 1}</span>
                                <span className="font-semibold text-slate-900 dark:text-white">{dc.businessName || dc.creatorName}</span>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className={`font-semibold ${dc.creatorType === 'small_business' ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                                  {dc.creatorType === 'small_business' ? (language === 'hi' ? 'स्टूडियो' : 'Studio') : (language === 'hi' ? 'कलाकार' : 'Solo')}
                                </span>
                                {typeof dc.skillMatchScore === 'number' && (
                                  <>
                                    <span className="text-slate-400" aria-hidden="true">·</span>
                                    <span className="text-teal-800 dark:text-cyan-300 font-semibold tabular-nums">
                                      {dc.skillMatchScore}% match
                                    </span>
                                  </>
                                )}
                                {dc.city && (
                                  <>
                                    <span className="text-slate-400" aria-hidden="true">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                                      {dc.city}{typeof dc.distanceKm === 'number' ? ` (${dc.distanceKm} km)` : ''}
                                    </span>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* ACTIVE ASSIGNED ARTISAN & RE-ROUTE OPTION */}
                        {selectedRequest.currentAssignedCreatorId && (
                          <div className="mt-2 pt-2.5 border-t border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between flex-wrap gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <Navigation className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-slate-700 dark:text-slate-300 font-medium">
                                {language === 'hi' ? 'वर्तमान में असाइन किया गया क्रिएटर:' : 'Active SLA Dispatch:'}{' '}
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {selectedRequest.currentAssignedCreatorName || selectedRequest.category}
                                </span>
                              </span>
                            </div>

                            {onCancelAndReRouteRequest && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const confirmed = await appConfirm({
                                    title: language === 'hi' ? 'अगले क्रिएटर को भेजें?' : 'Forward to Next Indian Creator?',
                                    message: language === 'hi'
                                      ? 'क्या आप इस अनुरोध को अगले योग्य भारतीय कारीगर या स्टूडियो को आगे भेजना चाहते हैं?'
                                      : 'Would you like to pass this lead to the next highest skill-matched Indian creator in the geo-cascade?',
                                    confirmLabel: language === 'hi' ? 'हाँ, भेजें' : 'Yes, Forward',
                                    cancelLabel: language === 'hi' ? 'रद्द करें' : 'Cancel',
                                    tone: 'warning'
                                  });
                                  if (confirmed) {
                                    onCancelAndReRouteRequest(selectedRequest, 'Customer requested escalation to next skill-matched Indian creator');
                                  }
                                }}
                                className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-900 dark:text-amber-300 font-semibold text-xs rounded-xl border border-amber-300 dark:border-amber-700/60 transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                <span>{language === 'hi' ? 'अगले क्रिएटर को भेजें' : 'Forward to Next Match'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* PROPOSALS HEADER & ADVANCED BID FILTERING */}
                      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div>
                            <h3 className="text-base font-extrabold text-teal-950 flex items-center gap-2">
                              <Award className="w-5 h-5 text-amber-600" />
                              <span>
                                {language === 'hi' ? 'प्राप्त पेशेवर प्रपोजल/कोटेशन' : 'Matched Professional Proposals'} ({selectedRequest.bids.length})
                              </span>
                            </h3>
                            <p className="text-xs text-slate-500">
                              {language === 'hi' ? 'ऑर्डर कन्फर्म करने से पहले दरों की तुलना करें और कारीगरों से सीधे चैट करें' : 'Filter, compare quotes, and chat with creators before confirming order'}
                            </p>
                          </div>

                          {isBidFilterActive && (
                            <button
                              type="button"
                              onClick={resetBidFilters}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3 text-slate-500" />
                              <span>{language === 'hi' ? 'फ़िल्टर रिसेट करें' : 'Reset Filters'}</span>
                            </button>
                          )}
                        </div>

                        {/* FILTER CONTROLS GRID */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-slate-100 text-xs">
                          {/* Search Input */}
                          <div className="sm:col-span-5 relative flex items-center">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                            <input
                              type="text"
                              value={bidSearchQuery}
                              onChange={(e) => setBidSearchQuery(e.target.value)}
                              placeholder="Search proposal text, creator name..."
                              className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-amber-500"
                            />
                            {bidSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setBidSearchQuery('')}
                                className="absolute right-2.5 text-slate-400 hover:text-slate-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Sort Dropdown */}
                          <div className="sm:col-span-4 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                            <ArrowUpDown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <select
                              value={bidSortBy}
                              onChange={(e: any) => setBidSortBy(e.target.value)}
                              className="w-full bg-transparent font-bold text-slate-800 text-xs outline-none cursor-pointer"
                            >
                              <option value="price_asc">Price: Lowest First</option>
                              <option value="price_desc">Price: Highest First</option>
                              <option value="rating">Highest Creator Rating</option>
                              <option value="speed">Fastest Delivery Time</option>
                              <option value="newest">Newest Proposals</option>
                            </select>
                          </div>

                          {/* Creator Type Filter Pills */}
                          <div className="sm:col-span-3 flex items-center bg-slate-100 p-0.5 rounded-xl text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => setBidCreatorType('all')}
                              className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
                                bidCreatorType === 'all'
                                  ? 'bg-teal-900 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-teal-950'
                              }`}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={() => setBidCreatorType('individual_artist')}
                              className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
                                bidCreatorType === 'individual_artist'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-teal-950'
                              }`}
                              title="Solo Individual Artists"
                            >
                              Solo
                            </button>
                            <button
                              type="button"
                              onClick={() => setBidCreatorType('small_business')}
                              className={`flex-1 py-1.5 rounded-lg text-center transition-all ${
                                bidCreatorType === 'small_business'
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-teal-950'
                              }`}
                              title="Small Business Studios"
                            >
                              Studio
                            </button>
                          </div>
                        </div>

                        {/* PINCODE DELIVERY TIME ESTIMATOR (Flipkart-Grade Experience) */}
                        <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent border border-amber-300/80 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-amber-500 text-teal-950 flex items-center justify-center font-black shadow-xs">
                              <MapPin className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="text-xs font-black text-teal-950 flex items-center gap-1.5">
                                <span>{language === 'hi' ? 'डिलीवरी पिन कोड चेक करें:' : 'Deliver to PIN Code:'}</span>
                                <span className="text-[10px] text-amber-900 font-extrabold bg-amber-200/80 px-1.5 py-0.2 rounded">
                                  TAT Estimator
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-600 font-medium">
                                {language === 'hi'
                                  ? 'पिन कोड के अनुसार सटीक डिलीवरी तिथि और कोरियर समय देखें'
                                  : 'Calculates exact transit time & date by destination zone'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="relative">
                              <input
                                type="text"
                                maxLength={6}
                                value={customerPincode}
                                onChange={(e) => handlePincodeChange(e.target.value)}
                                placeholder="e.g. 110001"
                                className="w-28 px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs font-black tracking-wider text-teal-950 focus:ring-2 focus:ring-amber-500 outline-none text-center shadow-xs"
                              />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {['110001', '400001', '560001', '700001'].map((quickPin) => (
                                <button
                                  key={quickPin}
                                  type="button"
                                  onClick={() => handlePincodeChange(quickPin)}
                                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                    customerPincode === quickPin
                                      ? 'bg-teal-900 text-amber-300 border-slate-900'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {quickPin === '110001' ? 'Delhi' : quickPin === '400001' ? 'Mumbai' : quickPin === '560001' ? 'Blr' : 'Kol'}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* SPEED FILTER BUTTONS */}
                        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1 text-[11px] shrink-0">
                          <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>Delivery:</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setBidMaxDays(0)}
                            className={`px-3 py-1 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              bidMaxDays === 0
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {language === 'hi' ? 'सभी समय' : 'Any Time'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBidMaxDays(2)}
                            className={`px-3 py-1 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              bidMaxDays === 2
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            <span>{language === 'hi' ? 'अर्जेंट (≤ 2 दिन)' : 'Rush (≤ 2 Days)'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBidMaxDays(5)}
                            className={`px-3 py-1 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              bidMaxDays === 5
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {language === 'hi' ? '5 दिनों के भीतर' : 'Within 5 Days'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBidMaxDays(10)}
                            className={`px-3 py-1 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              bidMaxDays === 10
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {language === 'hi' ? '10 दिनों के भीतर' : 'Within 10 Days'}
                          </button>
                        </div>
                      </div>

                      {/* BIDS LIST */}
                      {(() => {
                        const displayedBids = getFilteredAndSortedBids(selectedRequest.bids);
                        return (
                          <div className="space-y-3">
                            {displayedBids.map((bid) => {
                              const deliveryTat: PincodeDeliveryEstimate = estimateDeliveryByPincode(
                                customerPincode,
                                bid.creatorCity || 'Patna',
                                bid.creatorState || 'Bihar',
                                bid.completionDays
                              );

                              return (
                              <div
                                key={bid.id}
                                className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl p-5 border border-slate-200/90 dark:border-slate-800 space-y-3 hover:border-amber-300 transition-colors"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center space-x-3 min-w-0">
                                    <img
                                      src={bid.creatorAvatar}
                                      alt={bid.creatorName}
                                      className="w-11 h-11 rounded-full object-cover border border-amber-300 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                                          {bid.businessName || bid.creatorName}
                                        </h4>
                                        {bid.creatorType === 'small_business' ? (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 shrink-0 whitespace-nowrap">
                                            <Building className="w-3 h-3" /> {language === 'hi' ? 'स्मॉल बिज़नेस' : 'Small Business'}
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 whitespace-nowrap">
                                            <UserCheck className="w-3 h-3" /> {language === 'hi' ? 'इंडिपेंडेंट कलाकार' : 'Individual Artist'}
                                          </span>
                                        )}
                                        {bid.bookedHourSlotLabel && (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 shrink-0 whitespace-nowrap">
                                            <Clock className="w-3 h-3" /> {bid.bookedHourSlotLabel}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5 tabular-nums">
                                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                          <span>{bid.creatorRating}</span>
                                        </span>
                                        <span>({bid.creatorReviewsCount} {language === 'hi' ? 'समीक्षाएं' : 'reviews'})</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{bid.creatorCity}, {bid.creatorState}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 whitespace-nowrap pl-2">
                                    <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">{formatPrice(bid.priceQuote)}</div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap tabular-nums">
                                      {language === 'hi' ? `${bid.completionDays} दिनों में तैयार` : `In ${bid.completionDays} Days`}
                                    </div>
                                  </div>
                                </div>

                                {/* Delivery TAT Estimator Row */}
                                <div className="p-2.5 bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl flex items-center justify-between gap-2 text-xs flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <Truck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                    <div>
                                      <span className="font-semibold text-emerald-950 dark:text-emerald-200">
                                        {language === 'hi' ? 'अनुमानित डिलीवरी:' : 'Expected Delivery:'} {deliveryTat.estimatedDeliveryDate} ({deliveryTat.estimatedDeliveryDayName})
                                      </span>
                                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400 block sm:inline sm:ml-1.5 font-medium">
                                        ({bid.completionDays}d crafting + {deliveryTat.transitDays}d courier to {deliveryTat.destinationCity}, {deliveryTat.destinationState})
                                      </span>
                                    </div>
                                  </div>
                                  <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    {deliveryTat.expressAvailable ? 'Express Partner' : 'Standard 3PL'}
                                  </span>
                                </div>

                                {/* Proposal Note */}
                                <p className="text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0D1730] p-3 rounded-xl border border-slate-200/80 dark:border-slate-700 leading-relaxed">
                                  "{bid.proposalNote}"
                                </p>

                                {/* Attached Sample Image if available */}
                                {bid.sampleWorkImage && (
                                  <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400">
                                    <img
                                      src={bid.sampleWorkImage}
                                      alt="Sample work"
                                      className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                                    />
                                    <span className="text-[11px] italic">
                                      {language === 'hi' ? 'कलाकार द्वारा संलग्न पोर्टफोलियो सैंपल' : 'Creator attached portfolio work sample'}
                                    </span>
                                  </div>
                                )}

                                {/* Action Buttons: Pre-Order Chat & Accept/Pay */}
                                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
                                  <div className="flex flex-col">
                                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> {language === 'hi' ? 'सुरक्षित भुगतान (न्वील ऐप एस्क्रो में सुरक्षित)' : 'Payment held safely in NVIEL Escrow'}
                                    </span>
                                    <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                                      {language === 'hi' ? 'ऑर्डर कन्फर्म करने से पहले चैट करें · 5% प्लेटफॉर्म शुल्क' : 'Chat & lock final price before paying · 5% platform fee'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => setPortfolioModalCreator(bid)}
                                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 active:scale-[0.98] cursor-pointer"
                                      title="View Creator's portfolio gallery, bio & past reviews"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-slate-950" />
                                      <span>{language === 'hi' ? 'पोर्टफोलियो' : 'Portfolio'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setChatModalBid(bid)}
                                      className="px-3.5 py-2 bg-teal-900 hover:bg-teal-800 text-amber-300 font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 active:scale-[0.98] cursor-pointer"
                                      title="Chat with creator before order confirmation"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                                      <span>{language === 'hi' ? 'चैट करें' : 'Chat'}</span>
                                    </button>
                                    <button
                                      onClick={() => onInitiatePayment(selectedRequest, bid)}
                                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5 active:scale-[0.98] cursor-pointer"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                      <span className="tabular-nums">{language === 'hi' ? `भुगतान करें ${formatPrice(bid.priceQuote)}` : `Pay ${formatPrice(bid.priceQuote)}`}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                            {selectedRequest.bids.length > 0 && displayedBids.length === 0 && (
                              <div className="bg-slate-50 rounded-2xl p-6 text-center text-slate-500 space-y-2 border border-slate-200">
                                <Filter className="w-6 h-6 text-amber-600 mx-auto" />
                                <p className="text-xs font-semibold text-slate-800">
                                  {language === 'hi' ? 'आपकी फ़िल्टर सेटिंग्स से कोई प्रपोजल मेल नहीं खाता।' : 'No proposals match your filter settings.'}
                                </p>
                                <button
                                  type="button"
                                  onClick={resetBidFilters}
                                  className="text-xs text-amber-700 font-extrabold underline hover:text-amber-800 cursor-pointer"
                                >
                                  {language === 'hi' ? `फ़िल्टर हटाएं और सभी ${selectedRequest.bids.length} प्रपोजल देखें` : `Clear filters & show all ${selectedRequest.bids.length} proposals`}
                                </button>
                              </div>
                            )}

                            {selectedRequest.bids.length === 0 && (
                              <div className="bg-slate-50 rounded-2xl p-6 text-center text-slate-500 space-y-2">
                                <Clock className="w-6 h-6 text-amber-600 mx-auto animate-spin" />
                                <p className="text-xs font-semibold text-slate-800">
                                  {language === 'hi' ? `${selectedRequest.customerCity} में कलाकारों को सूचित किया जा रहा है...` : `Alerting creators in ${selectedRequest.customerCity}...`}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {language === 'hi' ? 'कारीगरों के कोटेशन 5-15 मिनट में यहाँ दिखाई देंगे।' : 'Creator bids will appear here within 5-15 minutes.'}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* SECTION: ORDER UNDERWAY (ESCROW HELD & PROGRESS UPDATES) */}
                  {(selectedRequest.status === 'in_production' || selectedRequest.status === 'shipped' || selectedRequest.status === 'completed') && (
                    <div className="space-y-4">
                      <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center space-x-3">
                          <ShieldCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                          <div>
                            <span className="font-extrabold text-emerald-950 text-xs uppercase block tabular-nums">
                              {selectedRequest.paymentPlan === 'partial_50_50'
                                ? `${language === 'hi' ? '50% न्वील एस्क्रो सुरक्षित' : '50% Nviel Escrow Secured'} (${formatPrice(selectedRequest.depositAmount || selectedRequest.paidAmount || 0)}) • 50% ${language === 'hi' ? 'डिलीवरी पर देय' : 'Due at Delivery'} (${formatPrice(selectedRequest.remainingAmount || 0)})`
                                : `${language === 'hi' ? 'न्वील 100% सुरक्षित एस्क्रो' : 'Nviel 100% Payment Protected'} (${formatPrice(selectedRequest.paidAmount || selectedRequest.budgetMax)})`}
                            </span>
                            <p className="text-xs text-emerald-800">
                              {selectedRequest.paymentPlan === 'partial_50_50'
                                ? (language === 'hi'
                                    ? `आपकी 50% अग्रिम टोकन राशि (${formatPrice(selectedRequest.depositAmount || selectedRequest.paidAmount || 0)}) न्वील ऐप के सुरक्षित एस्क्रो में जमा है। शेष 50% (${formatPrice(selectedRequest.remainingAmount || 0)}) डिलीवरी के समय देय है।`
                                    : `Your 50% advance deposit of ${formatPrice(selectedRequest.depositAmount || selectedRequest.paidAmount || 0)} is safely locked in Nviel Escrow. Artisan is crafting your order. Remaining 50% (${formatPrice(selectedRequest.remainingAmount || 0)}) is payable at your doorstep upon delivery.`)
                                : (language === 'hi'
                                    ? 'आपके पैसे न्वील ऐप के सुरक्षित एस्क्रो खाते में जमा हैं। आपके द्वारा डिलीवरी की पुष्टि करने के बाद ही भुगतान कारीगर को जारी किया जाएगा।'
                                    : 'Your money is safely held inside the Nviel app. Creator is crafting your product. Payment will be processed to creator only after you confirm receipt.')}
                            </p>
                          </div>
                        </div>

                        {onOpenInvoice && (
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(selectedRequest)}
                            className="px-3.5 py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 font-semibold text-xs rounded-xl shadow-xs transition-all shrink-0 flex items-center gap-1.5 cursor-pointer active:scale-95"
                          >
                            <FileText className="w-4 h-4 text-amber-400" />
                            <span>{language === 'hi' ? 'इनवॉइस (PDF)' : 'Download PDF Invoice'}</span>
                          </button>
                        )}
                      </div>

                      {/* ASSIGNED ACCEPTED CREATOR STUDIO CARD */}
                      {(() => {
                        const acceptedBid = selectedRequest.bids.find((b) => b.id === selectedRequest.selectedBidId) || selectedRequest.bids[0];
                        if (!acceptedBid) return null;

                        return (
                          <div className="bg-teal-900 text-white rounded-2xl p-4 border border-amber-400/30 flex items-center justify-between flex-wrap gap-3 shadow-md">
                            <div className="flex items-center space-x-3">
                              {acceptedBid.creatorAvatar ? (
                                <img
                                  src={acceptedBid.creatorAvatar}
                                  alt={acceptedBid.creatorName}
                                  className="w-12 h-12 rounded-2xl object-cover border border-amber-400 shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-2xl border border-amber-400 bg-amber-500/20 text-amber-300 font-bold text-base flex items-center justify-center shrink-0">
                                  {(acceptedBid.businessName || acceptedBid.creatorName || 'A').charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-bold text-sm text-white">{acceptedBid.businessName || acceptedBid.creatorName}</h4>
                                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold text-[11px]">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>{language === 'hi' ? 'स्वीकृत कारीगर स्टूडियो' : 'Accepted Studio'}</span>
                                  </span>
                                </div>
                                <div className="text-xs text-amber-200/90 font-medium flex items-center gap-1.5 flex-wrap tabular-nums">
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                                  <span>{acceptedBid.creatorRating} ({acceptedBid.creatorReviewsCount} {language === 'hi' ? 'समीक्षाएं' : 'reviews'})</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{acceptedBid.creatorCity}, {acceptedBid.creatorState}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => setPortfolioModalCreator(acceptedBid)}
                                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                              >
                                <Eye className="w-4 h-4 text-slate-950" />
                                <span>{language === 'hi' ? 'पोर्टफोलियो' : 'Portfolio'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setChatModalBid(acceptedBid)}
                                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5 active:scale-95 cursor-pointer"
                              >
                                <MessageSquare className="w-4 h-4 text-amber-400" />
                                <span>{language === 'hi' ? 'सीधा चैट' : 'Direct Chat'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Live Pickup-to-Delivery Partner Tracker */}
                      <LogisticsTrackerCard
                        request={selectedRequest}
                        userRole="customer"
                        onConfirmDelivery={onCompleteOrder}
                        onRequestUpdated={(updated) => setSelectedRequest(updated)}
                      />

                      {/* Production Updates Timeline */}
                      <div className="space-y-3">
                        <h3 className="text-sm font-extrabold text-teal-950">
                          {language === 'hi' ? 'निर्माण की प्रगति लॉग' : 'Creation Progress Log'}
                        </h3>
                        {selectedRequest.progressUpdates && selectedRequest.progressUpdates.length > 0 ? (
                          selectedRequest.progressUpdates.map((prog, idx) => (
                            <div key={idx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
                              <div className="flex items-center justify-between font-bold text-slate-800">
                                <span>{prog.date}</span>
                                <span className="text-emerald-700 text-[11px]">{language === 'hi' ? 'फ़ोटो प्रमाण अपलोड किया गया' : 'Photo Proof Uploaded'}</span>
                              </div>
                              <p className="text-slate-700">{prog.note}</p>
                              {prog.photoUrl && (
                                <img
                                  src={prog.photoUrl}
                                  alt="Progress proof"
                                  className="w-full h-40 object-cover rounded-lg border border-slate-200"
                                />
                              )}
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-slate-500 italic">
                            {language === 'hi' ? 'कारीगर जल्द ही निर्माण की प्रगति की तस्वीरें साझा करेगा।' : 'Creator will post photo progress updates shortly.'}
                          </p>
                        )}
                      </div>

                      {/* Delivery Confirmation Card with Phone Gallery & Camera Upload */}
                      <div className="bg-gradient-to-br from-amber-50 via-amber-100 to-orange-50 border border-amber-300 p-5 rounded-2xl space-y-4 shadow-sm">
                        <div className="flex items-center space-x-3">
                          <div className="p-2.5 bg-amber-500 rounded-xl text-teal-950 shrink-0">
                            <CheckCircle2 className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-sm text-teal-950">
                              {language === 'hi' ? 'सामान मिल गया? डिलीवरी की पुष्टि करें' : 'Received Your Product? Confirm Delivery'}
                            </h4>
                            <p className="text-[11px] text-amber-900 leading-snug">
                              {selectedRequest.paymentPlan === 'partial_50_50'
                                ? (language === 'hi'
                                    ? `कृपया डिलीवरी के समय शेष 50% राशि (${formatPrice(selectedRequest.remainingAmount || 0)}) का ऑनलाइन (Nviel द्वारा) भुगतान करें। प्राप्त उत्पाद की फोटो अपलोड कर पुष्टि करें ताकि ऑनलाइन भुगतान कटकर 95% क्रिएटर पेआउट जारी हो सके।`
                                    : `Please pay the remaining 50% balance (${formatPrice(selectedRequest.remainingAmount || 0)}) online via Nviel at delivery. Upload received photo proof to process payment and release final payout to creator.`)
                                : (language === 'hi'
                                    ? `डिलीवरी सत्यापित करने एवं कारीगर को ${formatPrice(selectedRequest.paidAmount || selectedRequest.budgetMax)} का भुगतान जारी करने के लिए प्राप्त उत्पाद की फोटो अपलोड करें।`
                                    : `Upload a photo of the received item (using phone gallery or camera) to verify delivery & release ${formatPrice(selectedRequest.paidAmount || selectedRequest.budgetMax)} escrow payment to the creator.`)}
                            </p>
                            {selectedRequest.paymentPlan === 'partial_50_50' && (
                              <div className="mt-1.5 inline-flex items-center gap-2 bg-amber-200/80 px-2.5 py-1 rounded-lg text-amber-950 font-semibold text-[11px]">
                                <Package className="w-3.5 h-3.5 shrink-0" />
                                <span className="tabular-nums">{language === 'hi' ? `शेष राशि: ${formatPrice(selectedRequest.remainingAmount || 0)}` : `Online Balance Due: ${formatPrice(selectedRequest.remainingAmount || 0)}`}</span>
                                <span className="text-[10px] text-amber-900 font-bold">· Pay Online via NVIEL</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-3 bg-white p-4 rounded-xl border border-amber-200">
                          <label className="block text-xs font-bold text-slate-800">
                            {language === 'hi' ? 'प्राप्त उत्पाद का फोटो प्रमाण जोड़ें *' : 'Attach Received Product Photo Proof *'}
                          </label>

                          <div className="grid grid-cols-2 gap-2">
                            <label className="cursor-pointer p-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 transition-all active:scale-[0.98]">
                              <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                              <span>{language === 'hi' ? 'कैमरा खोलें' : 'Open Camera'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={handleDeliveryPhotoUpload}
                                className="hidden"
                              />
                            </label>

                            <label className="cursor-pointer p-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 rounded-xl font-black text-xs flex items-center justify-center space-x-2 transition-all active:scale-[0.98]">
                              <Sparkles className="w-4 h-4 text-teal-950 shrink-0" />
                              <span>{language === 'hi' ? 'फोन गैलरी' : 'Phone Gallery'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleDeliveryPhotoUpload}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <input
                            type="url"
                            value={deliveryProofPhoto.startsWith('data:') ? '' : deliveryProofPhoto}
                            onChange={(e) => {
                              setDeliveryProofPhoto(e.target.value);
                              setDeliveryProofName('');
                            }}
                            placeholder={language === 'hi' ? 'या फोटो का URL पेस्ट करें (वैकल्पिक)...' : 'Or paste photo URL (optional)...'}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-[11px] outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50"
                          />

                          {deliveryProofPhoto && (
                            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2 animate-in fade-in duration-150">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {language === 'hi' ? 'फोटो संलग्न' : 'Photo Attached'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeliveryProofPhoto('');
                                    setDeliveryProofName('');
                                  }}
                                  className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                                >
                                  {language === 'hi' ? 'हटाएं' : 'Remove'}
                                </button>
                              </div>
                              {deliveryProofName && (
                                <p className="text-[10px] text-emerald-700 font-medium">{language === 'hi' ? 'फ़ाइल:' : 'File:'} {deliveryProofName}</p>
                              )}
                              <img
                                src={deliveryProofPhoto}
                                alt="Delivery proof"
                                className="w-full h-36 object-cover rounded-lg border border-emerald-200"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          {selectedRequest.paymentPlan === 'partial_50_50' && !selectedRequest.remainingPaid ? (
                            <button
                              type="button"
                              onClick={() => onOpenBalancePayment?.(selectedRequest)}
                              className="flex-1 py-3 px-4 font-black text-xs sm:text-sm rounded-xl transition-all shadow-md flex items-center justify-center space-x-2 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 hover:to-orange-700 text-white cursor-pointer active:scale-[0.98]"
                            >
                              <CreditCard className="w-5 h-5 text-amber-200" />
                              <span>
                                {language === 'hi'
                                  ? `शेष 50% राशि (${formatPrice(selectedRequest.remainingAmount || Math.round((selectedRequest.bids.find((b) => b.id === selectedRequest.selectedBidId)?.priceQuote || selectedRequest.budgetMax) * 0.5))}) ऑनलाइन भुगतान करें`
                                  : `Pay Remaining 50% Balance (${formatPrice(selectedRequest.remainingAmount || Math.round((selectedRequest.bids.find((b) => b.id === selectedRequest.selectedBidId)?.priceQuote || selectedRequest.budgetMax) * 0.5))})`}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!deliveryProofPhoto}
                              onClick={async () => {
                                if (selectedRequest.deliveryLogistics && selectedRequest.deliveryLogistics.currentStatus !== 'delivered') {
                                  await advanceLogisticsShipment(selectedRequest.id, {
                                    status: 'delivered',
                                    otp: selectedRequest.deliveryLogistics.otpForDelivery,
                                    podReceiverName: selectedRequest.customerName,
                                    proofOfDeliveryPhoto: deliveryProofPhoto
                                  });
                                }
                                if (onAddProgressUpdate && deliveryProofPhoto) {
                                  onAddProgressUpdate(selectedRequest.id, 'Customer uploaded delivery photo proof & confirmed order completion.', deliveryProofPhoto);
                                }
                                onCompleteOrder(selectedRequest.id);
                                setDeliveryProofPhoto('');
                                setDeliveryProofName('');
                              }}
                              className={`flex-1 py-3 px-4 font-black text-xs sm:text-sm rounded-xl transition-all shadow-md flex items-center justify-center space-x-2 ${
                                !deliveryProofPhoto
                                  ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed shadow-none'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98] cursor-pointer'
                              }`}
                            >
                              <CheckCircle2 className="w-5 h-5" />
                              <span>
                                {language === 'hi' ? 'डिलीवरी कन्फर्म करें एवं एस्क्रो रिलीज़ करें' : 'Confirm Delivery & Release Escrow'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setTrackingModalRequest(selectedRequest)}
                            className="px-3 py-3 bg-teal-900 hover:bg-slate-800 text-amber-300 font-bold text-xs rounded-xl shadow-xs shrink-0 flex items-center space-x-1 cursor-pointer"
                          >
                            <Truck className="w-4 h-4 text-amber-400" />
                            <span className="hidden sm:inline">{language === 'hi' ? 'मील का पत्थर' : 'Milestones'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Transparent Price Breakdown Card (Flipkart / Myntra standard itemized billing) */}
                  <PriceBreakdownCard
                    totalAmount={
                      selectedRequest.paymentPlan === 'partial_50_50' && selectedRequest.depositAmount && selectedRequest.remainingAmount
                        ? (selectedRequest.depositAmount + selectedRequest.remainingAmount)
                        : (selectedRequest.paidAmount || selectedRequest.budgetMax)
                    }
                    itemTitle={selectedRequest.title}
                    paymentPlan={selectedRequest.paymentPlan}
                    depositAmount={selectedRequest.depositAmount}
                    remainingAmount={selectedRequest.remainingAmount}
                    remainingPaid={selectedRequest.remainingPaid || selectedRequest.status === 'completed'}
                  />

                  {/* SECTION: ORDER COMPLETED & PAYOUT PROCESSED */}
                  {selectedRequest.status === 'completed' && (
                    <div className="bg-gradient-to-br from-blue-50 via-sky-50 to-indigo-50 dark:from-blue-950/40 dark:via-slate-900 dark:to-indigo-950/40 border border-blue-200 dark:border-blue-800/60 p-6 rounded-3xl text-center space-y-4 shadow-sm">
                      <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 rounded-full flex items-center justify-center mx-auto text-emerald-700 dark:text-emerald-300 shadow-2xs">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-extrabold text-blue-950 dark:text-white text-base">
                          {language === 'hi' ? 'ऑर्डर सफलतापूर्वक डिलीवर एवं पूर्ण हुआ' : 'Order Successfully Delivered & Completed'}
                        </h3>
                        <p className="text-xs text-blue-800 dark:text-blue-200 max-w-md mx-auto tabular-nums">
                          {selectedRequest.paymentPlan === 'partial_50_50'
                            ? (language === 'hi'
                                ? `50% अग्रिम एस्क्रो (${formatPrice(selectedRequest.depositAmount || 0)}) और 50% डिलीवरी भुगतान (${formatPrice(selectedRequest.remainingAmount || 0)}) का निपटान हो गया है। 95% क्रिएटर पेआउट प्रोसेस कर दिया गया है। न्वील पर कारीगरों का समर्थन करने के लिए धन्यवाद!`
                                : `50% advance escrow (${formatPrice(selectedRequest.depositAmount || 0)}) and 50% delivery payment (${formatPrice(selectedRequest.remainingAmount || 0)}) are fully settled. 95% creator payout was processed to the artisan's bank account.`)
                            : (language === 'hi'
                                ? `${formatPrice(selectedRequest.paidAmount || selectedRequest.budgetMax)} का एस्क्रो भुगतान न्वील से कारीगर के बैंक खाते में भेज दिया गया है। न्वील पर कलाकारों का समर्थन करने के लिए धन्यवाद!`
                                : `Escrow payment of ${formatPrice(selectedRequest.paidAmount || selectedRequest.budgetMax)} was released from NVIEL to the creator's bank account. Thank you for supporting independent artisans!`)}
                        </p>
                      </div>

                      {/* Customer Review Summary if exists */}
                      {selectedRequest.customerReview ? (
                        <div className="bg-white p-4 rounded-2xl border border-blue-200 text-left space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <div className="flex text-amber-400">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-4 h-4 ${
                                      i < (selectedRequest.customerReview?.rating || 5)
                                        ? 'text-amber-400 fill-amber-400'
                                        : 'text-slate-200'
                                    }`}
                                  />
                                ))}
                              </div>
                              <span className="font-black text-xs text-slate-800">
                                {selectedRequest.customerReview.rating}.0 / 5
                              </span>
                            </div>
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md text-[10px] font-black flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Verified Customer Review
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 italic">"{selectedRequest.customerReview.comment}"</p>
                          {selectedRequest.customerReview.photoUrls && selectedRequest.customerReview.photoUrls.length > 0 && (
                            <div className="flex items-center gap-2 pt-1">
                              {selectedRequest.customerReview.photoUrls.map((pUrl, pIdx) => (
                                <img
                                  key={pIdx}
                                  src={pUrl}
                                  alt="Review proof"
                                  className="w-16 h-16 object-cover rounded-xl border border-slate-200"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewModalRequest(selectedRequest)}
                          className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-teal-950 font-black text-xs sm:text-sm rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
                        >
                          <Star className="w-4 h-4 fill-teal-950 text-teal-950" />
                          <span>{language === 'hi' ? '⭐ कारीगरी की समीक्षा एवं 5-स्टार रेटिंग दें' : '⭐ Rate & Review Craftsmanship (Post Feedback)'}</span>
                        </button>
                      )}

                      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                        {/* 1-Click Re-order */}
                        <button
                          type="button"
                          onClick={() => {
                            onOpenPostModal({
                              title: selectedRequest.title,
                              category: selectedRequest.category,
                              subCategory: selectedRequest.subCategory,
                              description: selectedRequest.rawDescription,
                              budgetMax: selectedRequest.budgetMax,
                              deadlineDays: selectedRequest.deadlineDays,
                              imageUrl: selectedRequest.referenceImages?.[0] || selectedRequest.referenceImage
                            });
                          }}
                          className="w-full sm:w-auto px-4 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                          <span>{language === 'hi' ? '1-क्लिक में दोबारा ऑर्डर करें' : '1-Click Re-Order / Duplicate'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenInvoice && onOpenInvoice(selectedRequest)}
                          className="w-full sm:w-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{language === 'hi' ? 'जीएसटी टैक्स रसीद / इनवॉइस' : 'Download GST Tax Invoice'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center text-slate-400">
                  {language === 'hi' ? 'कारीगरों के प्रपोजल देखने के लिए बाईं ओर की सूची से एक अनुरोध चुनें।' : 'Select a request from the left list to view creator proposals.'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    )}

      {/* ==================================================================== */}
      {/* 2.5 TAB: ART GALLERY (Real Listed Products - Buy Direct With Escrow) */}
      {/* ==================================================================== */}
      {activeNavTab === 'gallery' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <GalleryExplorer
            creators={creators}
            currentUser={currentUser}
            isCustomerPortal={true}
            onOpenPostWithPreset={(title, category, desc) =>
              onOpenPostModal({ title, category, description: desc })
            }
            onDirectGigBook={onDirectGigBook}
            onNavigateToOrders={(createdRequestId) => {
              setActiveNavTab('orders');
              if (createdRequestId) {
                const found = requests.find((r) => r.id === createdRequestId);
                if (found) setSelectedRequest(found);
              }
            }}
            onOpenChatWithCreator={(creatorId, creatorName, product) => {
              const activeSession = getActiveSession();
              const activeCustomerId = currentUser?.id || activeSession?.userId;
              const existingMatching = requests.find(
                (r) =>
                  (!activeCustomerId || r.customerId === activeCustomerId) &&
                  (r.currentAssignedCreatorId === creatorId ||
                    (r.bids && r.bids.some((b) => b.creatorId === creatorId)))
              );
              if (existingMatching) {
                const targetBid =
                  existingMatching.bids?.find((b) => b.id === existingMatching.selectedBidId) ||
                  existingMatching.bids?.[0] || {
                    id: `bid-inq-${Date.now()}`,
                    requestId: existingMatching.id,
                    creatorId,
                    creatorType: 'individual_artist',
                    creatorName: creatorName || 'Verified Creator',
                    creatorCity: existingMatching.customerCity || 'India',
                    creatorState: '',
                    creatorRating: 5.0,
                    creatorReviewsCount: 0,
                    creatorBadge: 'Verified Artisan',
                    creatorAvatar: '',
                    priceQuote: product?.price || existingMatching.budgetMax || 1500,
                    completionDays: product?.completionDays || existingMatching.deadlineDays || 5,
                    proposalNote: `Direct inquiry regarding ${existingMatching.title}`,
                    createdAt: 'Just now',
                    matchedRadius: 'same_city' as const
                  };
                setSelectedRequest(existingMatching);
                setChatModalBid(targetBid);
                return;
              }

              if (!activeCustomerId) {
                appToast(
                  language === 'hi'
                    ? 'कारीगर से सीधे चैट करने और ऑर्डर लॉक करने के लिए कृपया अपने ग्राहक खाते में लॉगिन करें।'
                    : 'Please sign in to your customer account to start a direct chat and escrow checkout.'
                );
                onOpenAuthModal?.('login');
                return;
              }

              const matchedCreator = creators.find((c) => c.id === creatorId);
              const nowMs = Date.now();
              const newReqId = `req-chat-${nowMs}`;
              const starterPrice = product?.price || matchedCreator?.startingPrice || 1500;
              const starterDays = product?.completionDays || 5;
              const starterBid: CreatorBid = {
                id: `bid-chat-${nowMs}`,
                requestId: newReqId,
                creatorId,
                creatorType: matchedCreator?.creatorType || 'individual_artist',
                businessName: matchedCreator?.businessName || creatorName || 'Verified Studio',
                creatorName: matchedCreator?.name || creatorName || 'Verified Creator',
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
                  ? `Direct chat inquiry about "${product.title}"`
                  : `Direct custom commission inquiry with ${matchedCreator?.businessName || creatorName}`,
                createdAt: new Date(nowMs).toISOString(),
                matchedRadius: 'same_city'
              };
              const inquiryReq: CustomRequest = {
                id: newReqId,
                customerId: activeCustomerId,
                customerName: currentUser?.name || activeSession?.name || 'Valued Customer',
                customerEmail: currentUser?.email || activeSession?.email,
                customerCity: currentUser?.city || 'India',
                customerState: currentUser?.state || '',
                title: product ? `Custom Inquiry: ${product.title}` : `Custom Inquiry for ${creatorName}`,
                category: (product?.category as any) || matchedCreator?.categories?.[0] || 'Handmade Crafts',
                subCategory: 'Direct Studio Inquiry',
                matchingRadiusStage: 'same_city',
                escrowStatus: 'unfunded',
                rawDescription: product
                  ? `Custom commission inquiry inspired by "${product.title}" (${product.description || ''}).`
                  : `Direct inquiry with ${creatorName} regarding custom specifications and final quote.`,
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
              onRequestUpdated?.(inquiryReq);
              setSelectedRequest(inquiryReq);
              setChatModalBid(starterBid);
            }}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. TAB: ACCOUNT (Refactored Customer Account Center) */}
      {/* ==================================================================== */}
      {activeNavTab === 'account' && (
        <div className="animate-in fade-in duration-200">
          <CustomerAccountHub
            currentUser={currentUser}
            requests={requests}
            activeSubTab={accountSubTab}
            onSubTabChange={setAccountSubTab}
            onOpenSettingsModal={onOpenSettingsModal}
            onNavigateToSection={(sec) => {
              if (sec === 'requests') {
                setActiveNavTab('orders');
                setActiveFilter('open');
              } else if (sec === 'orders') {
                setActiveNavTab('orders');
                setActiveFilter('all');
              } else if (sec === 'bids') {
                setActiveNavTab('orders');
                setActiveFilter('open');
              } else if (sec === 'saved_demands') {
                setActiveNavTab('account');
                setAccountSubTab('wishlist');
              } else if (sec === 'addresses') {
                setActiveNavTab('account');
                setAccountSubTab('addresses');
              } else if (sec === 'support_center') {
                setActiveNavTab('account');
                setAccountSubTab('support');
              }
            }}
            onOpenPostModal={() => onOpenPostModal()}
            onOpenJoinCreatorInfo={() => setIsCreatorInfoModalOpen(true)}
            onOpenFounderStory={onOpenFounderStory}
            onLogout={onLogout || (() => onOpenSettingsModal?.('profile'))}
            onOpenInvoice={onOpenInvoice}
            onOpenDispute={onOpenDispute}
            onOpenChatWithCreator={(bid) => {
              const req = requests.find((r) => r.id === bid.requestId) || selectedRequest;
              if (req) {
                setSelectedRequest(req);
                setChatModalBid(bid);
              }
            }}
            onTrackOrder={(req) => setTrackingModalRequest(req)}
          />
        </div>
      )}

      {/* Post-Delivery Star Rating & Review Modal */}
      <ReviewRatingModal
        isOpen={Boolean(reviewModalRequest)}
        request={reviewModalRequest}
        onClose={() => setReviewModalRequest(null)}
        onSubmitReview={handleReviewSubmit}
      />

      {/* Live Order Tracking Modal */}
      {trackingModalRequest && (
        <OrderTrackingModal
          request={requests.find((r) => r.id === trackingModalRequest.id) || trackingModalRequest}
          userRole="customer"
          onClose={() => setTrackingModalRequest(null)}
          onAddProgressUpdate={onAddProgressUpdate}
          onOpenInvoice={onOpenInvoice}
          onOpenDispute={onOpenDispute}
          onConfirmDelivery={(reqId) => {
            onCompleteOrder(reqId);
            setTrackingModalRequest(null);
          }}
        />
      )}
      {/* Direct Pre-Order Chat Modal */}
      {selectedRequest && chatModalBid && (
        <DirectChatModal
          isOpen={!!chatModalBid}
          onClose={() => setChatModalBid(null)}
          request={requests.find((r) => r.id === selectedRequest.id) || selectedRequest}
          bid={chatModalBid}
          currentUserRole="customer"
          currentUserName={currentUser?.name || selectedRequest.customerName || 'Customer'}
          currentUserAvatar={currentUser?.avatar}
          onInitiatePayment={onInitiatePayment}
          onPaymentCompleted={(reqId, bidId, amount, plan, depAmt, remAmt) => {
            onConfirmPayment?.(reqId, bidId, amount, plan, depAmt, remAmt);
          }}
          onBalanceSettled={onSettleBalanceSuccess}
          onRequestUpdated={(updated) => {
            setSelectedRequest(updated);
            onRequestUpdated?.(updated);
          }}
        />
      )}

      {/* Creator Portfolio View Modal */}
      <CreatorPortfolioModal
        isOpen={Boolean(portfolioModalCreator)}
        onClose={() => setPortfolioModalCreator(null)}
        creatorData={portfolioModalCreator}
        allCreators={creators}
        customerUser={currentUser}
        onDirectGigBook={onDirectGigBook}
        onOpenPostModal={onOpenPostModal}
        onChat={(creatorId, creatorName) => {
          if (selectedRequest && portfolioModalCreator && 'id' in portfolioModalCreator && 'requestId' in portfolioModalCreator) {
            setChatModalBid(portfolioModalCreator as CreatorBid);
            setPortfolioModalCreator(null);
            return;
          }
          const matchingReq = requests.find(
            (r) => r.currentAssignedCreatorId === creatorId || r.bids?.some((b) => b.creatorId === creatorId)
          );
          if (matchingReq) {
            const bidMatch =
              matchingReq.bids?.find((b) => b.creatorId === creatorId) ||
              matchingReq.bids?.[0] || {
                id: `bid-port-${Date.now()}`,
                requestId: matchingReq.id,
                creatorId,
                creatorType: 'individual_artist',
                creatorName: creatorName || 'Verified Creator',
                creatorCity: matchingReq.customerCity || 'India',
                creatorState: '',
                creatorRating: 5.0,
                creatorReviewsCount: 0,
                creatorBadge: 'Verified Artisan',
                creatorAvatar: '',
                priceQuote: matchingReq.budgetMax || 1500,
                completionDays: matchingReq.deadlineDays || 5,
                proposalNote: 'Direct studio discussion',
                createdAt: 'Just now',
                matchedRadius: 'same_city' as const
              };
            setSelectedRequest(matchingReq);
            setChatModalBid(bidMatch);
          } else {
            const activeSession = getActiveSession();
            const activeCustomerId = currentUser?.id || activeSession?.userId;
            if (!activeCustomerId) {
              setPortfolioModalCreator(null);
              onOpenAuthModal?.('login');
              return;
            }
            const matchedCreator = creators.find((c) => c.id === creatorId);
            const nowMs = Date.now();
            const reqId = `req-chat-${nowMs}`;
            const starterPrice = matchedCreator?.startingPrice || 1500;
            const starterBid: CreatorBid = {
              id: `bid-chat-${nowMs}`,
              requestId: reqId,
              creatorId,
              creatorType: matchedCreator?.creatorType || 'individual_artist',
              businessName: matchedCreator?.businessName || creatorName || 'Verified Studio',
              creatorName: matchedCreator?.name || creatorName || 'Verified Creator',
              creatorEmail: matchedCreator?.email,
              creatorCity: matchedCreator?.city || 'India',
              creatorState: matchedCreator?.state || '',
              creatorRating: matchedCreator?.rating || 5.0,
              creatorReviewsCount: matchedCreator?.reviewsCount || 0,
              creatorBadge: matchedCreator?.badge || 'Verified Creator',
              creatorAvatar: matchedCreator?.avatar || '',
              priceQuote: starterPrice,
              completionDays: 5,
              proposalNote: `Direct inquiry with ${matchedCreator?.businessName || creatorName}`,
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
              title: `Custom Inquiry for ${matchedCreator?.businessName || creatorName}`,
              category: matchedCreator?.categories?.[0] || 'Handmade Crafts',
              subCategory: 'Direct Studio Inquiry',
              matchingRadiusStage: 'same_city',
              escrowStatus: 'unfunded',
              rawDescription: `Direct inquiry with ${matchedCreator?.businessName || creatorName} regarding custom commission.`,
              budgetMax: starterPrice,
              deadlineDays: 5,
              status: 'open',
              currentAssignedCreatorId: creatorId,
              currentAssignedCreatorName: matchedCreator?.businessName || creatorName,
              currentAssignedCreatorType: matchedCreator?.creatorType || 'individual_artist',
              bids: [starterBid],
              createdAt: new Date(nowMs).toISOString()
            };
            void saveRequestToFirestore(inquiryReq);
            onRequestUpdated?.(inquiryReq);
            setSelectedRequest(inquiryReq);
            setChatModalBid(starterBid);
          }
          setPortfolioModalCreator(null);
        }}
        onAcceptProposal={(bidId) => {
          if (selectedRequest && portfolioModalCreator && 'requestId' in portfolioModalCreator) {
            onInitiatePayment(selectedRequest, portfolioModalCreator as CreatorBid);
          }
          setPortfolioModalCreator(null);
        }}
      />

      {/* Creator Onboarding & Role Separation Info Modal */}
      <CreatorOnboardingInfoModal
        isOpen={isCreatorInfoModalOpen}
        onClose={() => setIsCreatorInfoModalOpen(false)}
        onProceedToCreatorLogin={(type) => {
          setIsCreatorInfoModalOpen(false);
          if (onProceedToCreatorLogin) {
            onProceedToCreatorLogin(type);
          }
        }}
      />
    </div>
  );
};


