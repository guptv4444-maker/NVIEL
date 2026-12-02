import React, { useState, useEffect, useMemo } from 'react';
import { CustomRequest, CreatorBid, UserAccount, CustomerAddress, SavedDemandItem } from '../types';
import { saveRequestToFirestore, fetchSavedDemandsSync, deleteSavedDemandItemSync } from '../lib/firestoreRequests';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { CurrencySelectorInline } from './CurrencySelectorInline';
import { useFounderPhoto, DEFAULT_USER_AVATAR } from '../utils/founderPhotoManager';
import { formatDisplayDate } from '../utils/dateFormat';
import { CustomerAddressManager } from './CustomerAddressManager';
import { CustomerSupportCenter } from './CustomerSupportCenter';
import { NvielLogo } from './NvielLogo';
import { getDeliveryStatusMeta } from '../utils/logisticsDispatcher';
import {
  User,
  ShoppingBag,
  Package,
  Wrench,
  Heart,
  MessageSquare,
  LifeBuoy,
  CreditCard,
  MapPin,
  Bell,
  Globe,
  ShieldCheck,
  Smartphone,
  ChevronRight,
  LogOut,
  Sparkles,
  Gift,
  Copy,
  CheckCircle2,
  Clock,
  IndianRupee,
  FileText,
  AlertCircle,
  Edit3,
  HelpCircle,
  FileCheck,
  Truck,
  Building2,
  Lock,
  ArrowRight,
  Star,
  Search,
  ExternalLink,
  Shield,
  Layers,
  Award,
  Filter,
  Check,
  Calendar,
  X,
  RefreshCw,
  Eye,
  Trash2,
  Phone,
  Mail
} from 'lucide-react';

interface CustomerAccountHubProps {
  currentUser: UserAccount | null;
  requests: CustomRequest[];
  activeSubTab?: 'overview' | 'orders_history' | 'payments' | 'wishlist' | 'addresses' | 'support' | 'settings' | 'security';
  onSubTabChange?: (tab: 'overview' | 'orders_history' | 'payments' | 'wishlist' | 'addresses' | 'support' | 'settings' | 'security') => void;
  onOpenSettingsModal?: (tab?: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'security') => void;
  onNavigateToSection: (section: 'requests' | 'orders' | 'bids' | 'saved_demands' | 'addresses' | 'support_center' | 'demand_catalog') => void;
  onOpenPostModal: (initialData?: any) => void;
  onOpenJoinCreatorInfo: () => void;
  onOpenFounderStory?: () => void;
  onLogout: () => void;
  onOpenInvoice?: (request: CustomRequest) => void;
  onOpenDispute?: (request: CustomRequest) => void;
  onOpenChatWithCreator?: (bid: CreatorBid) => void;
  onTrackOrder?: (request: CustomRequest) => void;
}

export const CustomerAccountHub: React.FC<CustomerAccountHubProps> = ({
  currentUser,
  requests,
  activeSubTab,
  onSubTabChange,
  onOpenSettingsModal,
  onNavigateToSection,
  onOpenPostModal,
  onOpenJoinCreatorInfo,
  onOpenFounderStory,
  onLogout,
  onOpenInvoice,
  onOpenDispute,
  onOpenChatWithCreator,
  onTrackOrder
}) => {
  const { language, setLanguage } = useLanguage();
  const { formatPrice } = useCurrency();
  const isHi = language === 'hi';
  const { photo: founderPhoto } = useFounderPhoto();

  // Navigation tab state inside Account Hub
  const [internalActiveTab, setInternalActiveTab] = useState<'overview' | 'orders_history' | 'payments' | 'wishlist' | 'addresses' | 'support' | 'settings' | 'security'>(activeSubTab || 'overview');

  useEffect(() => {
    if (activeSubTab && activeSubTab !== internalActiveTab) {
      setInternalActiveTab(activeSubTab);
    }
  }, [activeSubTab]);

  const activeTab = internalActiveTab;
  const setActiveTab = (tab: 'overview' | 'orders_history' | 'payments' | 'wishlist' | 'addresses' | 'support' | 'settings' | 'security') => {
    setInternalActiveTab(tab);
    onSubTabChange?.(tab);
  };

  // Orders and Order History filter states
  const [orderFilter, setOrderFilter] = useState<'all' | 'in_production' | 'shipped' | 'completed' | 'cancelled' | 'escrow_held'>('all');
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<CustomRequest | null>(null);

  // Payments filter state
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'held' | 'settled' | 'refunded'>('all');

  // Wishlist state
  const [savedItems, setSavedItems] = useState<SavedDemandItem[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_saved_demands');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    fetchSavedDemandsSync().then((items) => {
      if (Array.isArray(items) && items.length > 0) {
        setSavedItems(items);
      }
    });
  }, []);


  // Filter requests strictly belonging to this authenticated customer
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

    // 3. Email-derived ID match
    if (currentEmail && r.customerId && r.customerId.toLowerCase().includes(currentEmail.replace(/[^a-z0-9]/g, '_'))) return true;

    // 4. Exact Customer Name match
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
        r.customerEmail = currentEmail;
        if (currentId) r.customerId = currentId;
        if (currentUser?.name) r.customerName = currentUser.name;
        saveRequestToFirestore(r).catch(() => {});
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
  const activeRequests = myRequests.filter((r) => r.status === 'open');
  const inProductionOrders = myRequests.filter((r) => r.status === 'in_production' || r.status === 'bid_accepted');
  const shippedOrders = myRequests.filter((r) => r.status === 'shipped');
  const completedOrders = myRequests.filter((r) => r.status === 'completed');
  const liveActiveOrders = myRequests.filter((r) => r.status === 'in_production' || r.status === 'payment_held' || r.status === 'bid_accepted' || r.status === 'shipped');

  // Total proposals received across all requests
  const totalProposalsReceived = myRequests.reduce((acc, r) => acc + (r.bids?.length || 0), 0);

  // Calculate total escrow protected funds
  const totalEscrowAmount = liveActiveOrders.reduce((sum, r) => {
    const acceptedBid = r.bids?.find((b) => b.id === (r.selectedBidId || (r as any).acceptedBidId));
    return sum + (acceptedBid ? acceptedBid.priceQuote : (r.paidAmount || r.budgetMax));
  }, 0);

  const totalSpent = completedOrders.reduce((sum, r) => {
    const acceptedBid = r.bids?.find((b) => b.id === (r.selectedBidId || (r as any).acceptedBidId));
    return sum + (acceptedBid ? acceptedBid.priceQuote : (r.paidAmount || r.budgetMax));
  }, 0);

  // Filtered orders for My Orders & History tab
  const getFilteredOrders = () => {
    return myRequests.filter((req) => {
      // Status filtering
      if (orderFilter === 'in_production') {
        if (req.status !== 'in_production' && req.status !== 'bid_accepted') return false;
      } else if (orderFilter === 'shipped') {
        if (req.status !== 'shipped') return false;
      } else if (orderFilter === 'completed') {
        if (req.status !== 'completed') return false;
      } else if (orderFilter === 'escrow_held') {
        const isHeld = req.status === 'in_production' || req.status === 'payment_held' || req.status === 'bid_accepted' || req.status === 'shipped';
        if (!isHeld) return false;
      } else if (orderFilter === 'cancelled') {
        if (req.status !== 'cancelled') return false;
      }

      // Search term
      if (orderSearchTerm.trim()) {
        const q = orderSearchTerm.toLowerCase();
        const matchesTitle = req.title.toLowerCase().includes(q);
        const matchesCat = req.category.toLowerCase().includes(q);
        const matchesId = req.id.toLowerCase().includes(q);
        const matchesCreator = req.bids?.some(b => (b.creatorName || '').toLowerCase().includes(q) || (b.businessName || '').toLowerCase().includes(q));
        if (!matchesTitle && !matchesCat && !matchesId && !matchesCreator) return false;
      }

      return true;
    });
  };

  const filteredOrders = getFilteredOrders();

  const handleRemoveSavedItem = async (id: string) => {
    const updated = savedItems.filter(item => item.id !== id);
    setSavedItems(updated);
    await deleteSavedDemandItemSync(id);
  };


  const handleConvertSavedToRequest = (item: SavedDemandItem) => {
    onOpenPostModal({
      title: item.title,
      category: item.category,
      subCategory: item.subCategory,
      description: item.description,
      budgetMax: item.estimatedPrice,
      referenceImage: item.imageUrl
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6 max-w-6xl mx-auto pb-10">
      {/* 1. NVIEL CUSTOMER PROFILE HEADER (Original NVIEL Brand Canvas) */}
      <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-teal-900 text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-teal-500/20 relative overflow-hidden">
        {/* Glow ambient background element */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center space-x-4">
            <div className="relative group shrink-0">
              <img
                src={currentUser?.avatar || (typeof window !== 'undefined' && localStorage.getItem('nviel_user_avatar')) || DEFAULT_USER_AVATAR}
                alt={currentUser?.name || 'Customer'}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-400/80 shadow-lg"
              />
              <button
                onClick={() => onOpenSettingsModal?.('profile')}
                className="absolute -bottom-1 -right-1 p-1.5 bg-amber-500 hover:bg-amber-400 text-teal-950 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                title={isHi ? 'फोटो बदलें' : 'Change Avatar'}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  {currentUser?.name || (isHi ? 'ग्राहक खाता' : 'Customer Account')}
                </h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                  currentUser?.aadhaarStatus === 'verified'
                    ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                    : 'bg-amber-500/20 border border-amber-400/40 text-amber-300'
                }`}>
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  <span>
                    {currentUser?.aadhaarStatus === 'verified'
                      ? (isHi ? 'सत्यापित ई-केवाईसी ग्राहक' : 'Verified Escrow Buyer')
                      : (isHi ? 'एस्क्रो सुरक्षित सदस्य' : 'Escrow Protected Buyer')}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                  {isHi ? 'गोल्ड टियर' : 'Gold Tier'}
                </span>
              </div>

              <div className="text-xs text-slate-300 flex items-center gap-3 flex-wrap">
                {currentUser?.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    <span>{currentUser.email}</span>
                  </span>
                )}
                {currentUser?.phone ? (
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-amber-400" />
                    <span>+91 {currentUser.phone}</span>
                  </span>
                ) : (
                  <button
                    onClick={() => onOpenSettingsModal?.('profile')}
                    className="text-amber-300 hover:underline text-[11px] font-bold"
                  >
                    {isHi ? '+ फोन नंबर जोड़ें' : '+ Add Phone'}
                  </button>
                )}
                <span className="flex items-center gap-1 text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>{currentUser?.city ? `${currentUser.city}${currentUser.state ? `, ${currentUser.state}` : ''}` : (isHi ? 'भारत' : 'India')}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 self-start md:self-auto shrink-0 flex-wrap">
            <button
              onClick={() => onOpenSettingsModal?.('profile')}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Edit3 className="w-4 h-4 text-teal-950" />
              <span>{isHi ? 'प्रोफ़ाइल संपादित करें' : 'Edit Profile'}</span>
            </button>

            <button
              onClick={() => onOpenPostModal()}
              className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl border border-white/20 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{isHi ? '+ नया अनुरोध' : '+ New Request'}</span>
            </button>
          </div>
        </div>

        {/* Quick Snapshot Metrics */}
        <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <button
            onClick={() => setActiveTab('orders_history')}
            className="bg-white/5 hover:bg-white/10 transition-colors p-3 rounded-2xl border border-white/10 text-left cursor-pointer"
          >
            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
              {isHi ? 'कुल ऑर्डर्स' : 'Total Orders'}
            </span>
            <span className="text-lg font-black text-white">{myRequests.length}</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('orders_history');
              setOrderFilter('in_production');
            }}
            className="bg-white/5 hover:bg-white/10 transition-colors p-3 rounded-2xl border border-white/10 text-left cursor-pointer"
          >
            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
              {isHi ? 'प्रक्रिया में ऑर्डर्स' : 'In Production'}
            </span>
            <span className="text-lg font-black text-amber-300">{liveActiveOrders.length}</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('orders_history');
              setOrderFilter('completed');
            }}
            className="bg-white/5 hover:bg-white/10 transition-colors p-3 rounded-2xl border border-white/10 text-left cursor-pointer"
          >
            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
              {isHi ? 'पूर्ण एवं डिलीवर' : 'Completed'}
            </span>
            <span className="text-lg font-black text-emerald-400">{completedOrders.length}</span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className="bg-white/5 hover:bg-white/10 transition-colors p-3 rounded-2xl border border-white/10 text-left cursor-pointer"
          >
            <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
              {isHi ? 'एस्क्रो सुरक्षित राशि' : 'Escrow Protected'}
            </span>
            <span className="text-lg font-black text-amber-300 tabular-nums">{formatPrice(totalEscrowAmount)}</span>
          </button>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION PILL BAR (Interactive Mobile Marketplace Tab Switcher) */}
      <div className="bg-white dark:bg-[#0E1A38] p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{isHi ? 'डैशबोर्ड' : 'Overview Hub'}</span>
        </button>

        <button
          onClick={() => setActiveTab('orders_history')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'orders_history'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Package className="w-3.5 h-3.5 text-amber-400" />
          <span>{isHi ? 'मेरे ऑर्डर्स एवं इतिहास' : 'My Orders & History'}</span>
          {liveActiveOrders.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-orange-500 text-white text-[9px] font-black">
              {liveActiveOrders.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'payments'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isHi ? 'भुगतान एवं एस्क्रो' : 'Payments & Escrow'}</span>
        </button>

        <button
          onClick={() => setActiveTab('wishlist')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'wishlist'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Heart className="w-3.5 h-3.5 text-rose-400" />
          <span>{isHi ? 'विशलिस्ट एवं सहेजे गए' : 'Wishlist & Saved'}</span>
          {savedItems.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[9px] font-bold">
              {savedItems.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('addresses')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'addresses'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 text-blue-400" />
          <span>{isHi ? 'डिलीवरी पते' : 'Addresses'}</span>
        </button>

        <button
          onClick={() => setActiveTab('support')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'support'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <LifeBuoy className="w-3.5 h-3.5 text-indigo-400" />
          <span>{isHi ? 'सहायता एवं समाधान' : 'Help & Support'}</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <User className="w-3.5 h-3.5 text-purple-400" />
          <span>{isHi ? 'सेटिंग्स एवं ई-केवाईसी' : 'Profile & Settings'}</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'security'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isHi ? 'खाता सुरक्षा' : 'Security & Privacy'}</span>
        </button>
      </div>

      {/* 3. TAB CONTENT RENDERING */}

      {/* ==================================================================== */}
      {/* TAB A: OVERVIEW HUB (Main Marketplace Dashboard) */}
      {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
          {/* Six Quick-Access Touch Tiles */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isHi ? 'त्वरित पहुंच एवं डैशबोर्ड' : 'Quick Access Hub'}
              </h2>
              <span className="text-[11px] text-teal-700 dark:text-cyan-400 font-bold">
                {isHi ? '1-टैप नेविगेशन' : '1-Tap Direct Actions'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. MY ORDERS */}
              <button
                onClick={() => setActiveTab('orders_history')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-teal-100 dark:border-cyan-500/20 hover:border-teal-400 dark:hover:border-cyan-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-cyan-950/40 text-teal-700 dark:text-cyan-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Package className="w-5 h-5 text-teal-600 dark:text-cyan-400" />
                  </div>
                  {liveActiveOrders.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black">
                      {liveActiveOrders.length} {isHi ? 'सक्रिय' : 'Live'}
                    </span>
                  )}
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? 'मेरे ऑर्डर्स' : 'MY ORDERS'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {myRequests.length} {isHi ? 'कुल ऑर्डर्स' : 'orders tracked'}
                </p>
              </button>

              {/* 2. MY REQUESTS */}
              <button
                onClick={() => onNavigateToSection('requests')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-amber-100 dark:border-amber-500/20 hover:border-amber-400 dark:hover:border-amber-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ShoppingBag className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10px] font-black">
                    {activeRequests.length} {isHi ? 'ओपन' : 'Open'}
                  </span>
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? 'मेरे अनुरोध' : 'MY REQUESTS'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi ? 'कस्टम डिज़ाइन मांग' : 'Bespoke ideas'}
                </p>
              </button>

              {/* 3. MY BIDS / OFFERS */}
              <button
                onClick={() => onNavigateToSection('bids')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-orange-100 dark:border-orange-500/20 hover:border-orange-400 dark:hover:border-orange-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Wrench className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/60 text-orange-900 dark:text-orange-200 text-[10px] font-black">
                    {totalProposalsReceived} {isHi ? 'प्रपोजल' : 'Offers'}
                  </span>
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? 'कारीगर प्रपोजल्स' : 'CREATOR BIDS'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi ? 'कीमत और समय तुलना' : 'Quotes received'}
                </p>
              </button>

              {/* 4. SAVED / WISHLIST */}
              <button
                onClick={() => setActiveTab('wishlist')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-rose-100 dark:border-rose-500/20 hover:border-rose-400 dark:hover:border-rose-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Heart className="w-5 h-5 text-rose-600 dark:text-rose-400 fill-rose-500/20" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 text-[10px] font-black">
                    {savedItems.length} {isHi ? 'सेव्ड' : 'Saved'}
                  </span>
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? 'विशलिस्ट एवं सेव्ड' : 'SAVED / WISHLIST'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi ? 'पसंदीदा क्राफ्ट विचार' : 'Blueprints & ideas'}
                </p>
              </button>

              {/* 5. MESSAGES / CHATS */}
              <button
                onClick={() => onNavigateToSection('requests')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-blue-100 dark:border-blue-500/20 hover:border-blue-400 dark:hover:border-blue-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <MessageSquare className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-200 text-[10px] font-black">
                    {isHi ? 'चैट' : 'Chat'}
                  </span>
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? 'कारीगर संदेश' : 'MESSAGES / CHATS'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi ? 'डिज़ाइन वार्तालाप' : 'Direct consultation'}
                </p>
              </button>

              {/* 6. HELP & RESOLUTION */}
              <button
                onClick={() => setActiveTab('support')}
                className="p-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-indigo-100 dark:border-indigo-500/20 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs hover:shadow-md transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <LifeBuoy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-900 dark:text-indigo-200 text-[10px] font-black">
                    24x7
                  </span>
                </div>
                <h3 className="font-extrabold text-xs text-slate-900 dark:text-white">
                  {isHi ? '24x7 सहायता' : 'HELP & SUPPORT'}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isHi ? 'एस्क्रो समाधान' : 'Resolution desk'}
                </p>
              </button>
            </div>
          </div>

          {/* Recent Orders & Escrow Financial Snapshot */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-teal-100 dark:bg-cyan-950/50 rounded-2xl text-teal-800 dark:text-cyan-300 font-bold">
                  <Package className="w-5 h-5 text-teal-600 dark:text-cyan-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    {isHi ? 'हाल के ऑर्डर्स एवं प्रगति' : 'RECENT ORDERS & ESCROW PROGRESS'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'आपके कस्टमाइज़्ड ऑर्डर्स की वास्तविक समय ट्रैकिंग' : 'Real-time production and milestone tracking'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setActiveTab('orders_history')}
                className="text-xs font-extrabold text-teal-700 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{isHi ? 'सभी ऑर्डर्स देखें' : 'View All Orders'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* List of 3 Recent Orders */}
            <div className="space-y-3">
              {myRequests.slice(0, 3).map((req) => {
                const acceptedBid = req.bids?.find((b) => b.id === (req.selectedBidId || (req as any).acceptedBidId));
                const amount = acceptedBid ? acceptedBid.priceQuote : (req.paidAmount || req.budgetMax);
                const isHeld = req.status === 'in_production' || req.status === 'payment_held' || req.status === 'bid_accepted' || req.status === 'shipped';
                const isCompleted = req.status === 'completed';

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
                          <h4 className="font-extrabold text-slate-900 dark:text-white line-clamp-2">
                            {req.title}
                          </h4>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            #{req.id.slice(0, 8).toUpperCase()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                          <span className="font-semibold text-teal-700 dark:text-cyan-400">{req.category}</span>
                          <span>•</span>
                          <span className="flex items-center gap-0.5">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {formatDisplayDate(req.createdAt, { day: 'numeric', month: 'short' })}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-3 shrink-0">
                      <div className="text-left sm:text-right">
                        <span className="text-sm font-black text-slate-900 dark:text-white block tabular-nums">
                          {formatPrice(amount)}
                        </span>
                        <div className="mt-0.5 text-[11px] font-semibold">
                          {req.deliveryLogistics ? (
                            <span className="text-teal-700 dark:text-amber-300">
                              {isHi
                                ? getDeliveryStatusMeta(req.deliveryLogistics.currentStatus).shortLabelHi
                                : getDeliveryStatusMeta(req.deliveryLogistics.currentStatus).shortLabelEn}{' '}
                              · {req.deliveryLogistics.partner}
                            </span>
                          ) : isHeld ? (
                            <span className="text-amber-800 dark:text-amber-300">
                              {isHi ? 'एस्क्रो में लॉक' : 'In Production'}
                            </span>
                          ) : isCompleted ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {isHi ? 'डिलीवर' : 'Delivered'}
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-400">
                              {isHi ? 'ओपन अनुरोध' : 'Open Request'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {onTrackOrder && (
                          <button
                            onClick={() => onTrackOrder(req)}
                            className="px-3 py-1.5 rounded-xl bg-teal-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Truck className="w-3 h-3" />
                            <span>{isHi ? 'ट्रैक करें' : 'Track'}</span>
                          </button>
                        )}

                        {onOpenInvoice && isCompleted && (
                          <button
                            onClick={() => onOpenInvoice(req)}
                            className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                            title={isHi ? 'इनवॉइस डाउनलोड करें' : 'Download Invoice'}
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {myRequests.length === 0 && (
                <div className="p-8 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isHi ? 'अभी तक कोई कस्टम ऑर्डर नहीं है।' : 'No custom orders placed yet.'}
                  </p>
                  <button
                    onClick={() => onOpenPostModal()}
                    className="mt-3 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    {isHi ? '+ पहला कस्टम ऑर्डर पोस्ट करें' : '+ Post Your First Custom Request'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Account Settings Menu Rows */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-3">
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-400 mb-2">
              {isHi ? 'खाता सेटिंग्स एवं प्राथमिकताएं' : 'ACCOUNT PREFERENCES'}
            </h3>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <button
                onClick={() => onOpenSettingsModal?.('profile')}
                className="w-full py-3 px-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-2xl transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center space-x-3.5">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-cyan-950/40 text-teal-700 dark:text-cyan-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <User className="w-4.5 h-4.5 text-teal-600 dark:text-cyan-400" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                      {isHi ? 'व्यक्तिगत प्रोफ़ाइल एवं संपर्क' : 'Personal Profile & Contact'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser?.name ? `${currentUser.name} • ${currentUser.email || 'Email'}` : (isHi ? 'नाम, फोन एवं विवरण' : 'Name, phone & bio')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-teal-600 dark:group-hover:text-cyan-400 transition-all" />
              </button>

              <button
                onClick={() => setActiveTab('addresses')}
                className="w-full py-3 px-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-2xl transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center space-x-3.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <MapPin className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                      {isHi ? 'डिलीवरी पते प्रबंधित करें' : 'Manage Delivery Addresses'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser?.addressLine1 ? `${currentUser.addressLine1}, ${currentUser.city || ''}` : (isHi ? 'कूरियर शिपमेंट हेतु डिलीवरी पता जोड़ें' : 'Add or edit shipping addresses for custom deliveries')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all" />
              </button>

              <button
                onClick={() => onOpenSettingsModal?.('bank')}
                className="w-full py-3 px-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-2xl transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center space-x-3.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <CreditCard className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                      {isHi ? 'बैंक खाता एवं UPI रिफंड' : 'Bank Account & UPI Refunds'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser?.bankDetails?.upiId ? `UPI: ${currentUser.bankDetails.upiId}` : (isHi ? '1-क्लिक एस्क्रो रिफंड हेतु UPI / बैंक लिंक करें' : 'Link UPI / Bank for instant 1-click escrow refunds')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-all" />
              </button>

              <button
                onClick={() => onOpenSettingsModal?.('aadhaar')}
                className="w-full py-3 px-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-2xl transition-all text-left cursor-pointer group"
              >
                <div className="flex items-center space-x-3.5">
                  <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-4.5 h-4.5 text-orange-600 dark:text-orange-400" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{isHi ? 'गोपनीयता एवं आधार ई-केवाईसी' : 'Privacy, Security & Aadhaar E-KYC'}</span>
                      {currentUser?.aadhaarStatus === 'verified' && (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black">
                          Verified
                        </span>
                      )}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser?.aadhaarStatus === 'verified' ? (isHi ? 'सत्यापित खरीदार पहचान' : 'UIDAI verified buyer badge active') : (isHi ? 'पहचान सत्यापित कर ट्रस्ट बैज पाएं' : 'Verify ID for high-trust escrow transactions')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-all" />
              </button>

              <div className="w-full py-3 px-2 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center space-x-3.5">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-cyan-950/40 text-teal-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <Globe className="w-4.5 h-4.5 text-teal-600 dark:text-cyan-400" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white">
                      {isHi ? 'प्रदर्शन एवं भुगतान मुद्रा' : 'Display & Checkout Currency'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isHi ? 'आपके क्षेत्र के अनुसार स्वतः सेट, या चेकआउट पर बदलें' : 'Automatically matched to your region, adjustable anytime for checkout'}
                    </p>
                  </div>
                </div>
                <CurrencySelectorInline compact />
              </div>
            </div>
          </div>

          {/* Secure Logout Button */}
          <div className="pt-2">
            <button
              onClick={() => onLogout()}
              className="w-full py-4 rounded-2xl bg-white dark:bg-[#0E1A38] border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-black text-sm transition-all flex items-center justify-center space-x-2 shadow-xs cursor-pointer active:scale-98"
            >
              <LogOut className="w-4.5 h-4.5" />
              <span>{isHi ? 'खाता लॉग आउट करें (Sign Out)' : 'LOG OUT OF NVIEL'}</span>
            </button>
            <p className="text-center text-[11px] text-slate-400 mt-2">
              {isHi ? 'NVIEL — विश्व का पर्सनलाइज़ेशन प्लेटफॉर्म • सुरक्षित सत्र' : 'NVIEL — World’s Personalization Platform • Protected Session'}
            </p>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB B: MY ORDERS & ORDER HISTORY (Dedicated Full Experience) */}
      {/* ==================================================================== */}
      {activeTab === 'orders_history' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Filter Chips & Search Bar */}
          <div className="bg-white dark:bg-[#0E1A38] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearchTerm}
                  onChange={(e) => setOrderSearchTerm(e.target.value)}
                  placeholder={isHi ? 'ऑर्डर ID, उत्पाद या कारीगर का नाम खोजें...' : 'Search by Order ID, product, or artisan...'}
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                {orderSearchTerm && (
                  <button
                    onClick={() => setOrderSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                {filteredOrders.length} {isHi ? 'ऑर्डर्स मिले' : 'Orders found'}
              </span>
            </div>

            {/* Status Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1">
              {[
                { key: 'all', label: isHi ? 'सभी ऑर्डर्स' : 'All Orders', count: myRequests.length },
                { key: 'in_production', label: isHi ? 'प्रक्रिया में हैं' : 'In Production', count: liveActiveOrders.length },
                { key: 'shipped', label: isHi ? 'डिस्पैच / मार्ग में' : 'Shipped', count: shippedOrders.length },
                { key: 'completed', label: isHi ? 'डिलीवर हुए' : 'Delivered', count: completedOrders.length },
                { key: 'escrow_held', label: isHi ? 'एस्क्रो फंड्स' : 'Escrow Vault', count: liveActiveOrders.length }
              ].map((chip) => (
                <button
                  key={chip.key}
                  onClick={() => setOrderFilter(chip.key as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    orderFilter === chip.key
                      ? 'bg-teal-900 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className="text-[10px] font-black opacity-80">({chip.count})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Orders Chronological List */}
          <div className="space-y-4">
            {filteredOrders.map((req) => {
              const acceptedBid = req.bids?.find((b) => b.id === (req.selectedBidId || (req as any).acceptedBidId));
              const amount = acceptedBid ? acceptedBid.priceQuote : (req.paidAmount || req.budgetMax);
              const isHeld = req.status === 'in_production' || req.status === 'payment_held' || req.status === 'bid_accepted' || req.status === 'shipped';
              const isCompleted = req.status === 'completed';
              const isShipped = req.status === 'shipped';

              return (
                <div
                  key={req.id}
                  className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4 hover:border-teal-300 dark:hover:border-cyan-500/40 transition-all"
                >
                  {/* Top Bar: Order ID, Date, Escrow Tag */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center space-x-2.5 flex-wrap">
                      <span className="font-mono font-black text-xs text-teal-800 dark:text-cyan-300 bg-teal-50 dark:bg-cyan-950/60 px-2.5 py-1 rounded-lg border border-teal-200/60 dark:border-cyan-800/40">
                        ORD-{req.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDisplayDate(req.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isHeld ? (
                        <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-black border border-amber-300 dark:border-amber-700/50 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>{isShipped ? (isHi ? 'कूरियर मार्ग में' : 'In Transit') : (isHi ? 'निर्माण प्रक्रिया में' : 'In Production')}</span>
                        </span>
                      ) : isCompleted ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 text-xs font-black border border-emerald-300 dark:border-emerald-700/50 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{isHi ? 'डिलीवर एवं पूर्ण' : 'Delivered & Completed'}</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
                          {isHi ? 'बोलियां आमंत्रित' : 'Open for Proposals'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Order Details Body: Image, Specs, Artisan info, Amount */}
                  <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                    <div className="flex items-start space-x-4">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                        {req.referenceImages?.[0] || req.referenceImage ? (
                          <img
                            src={req.referenceImages?.[0] || req.referenceImage}
                            alt={req.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-8 h-8" />
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-cyan-950/60 text-teal-800 dark:text-cyan-300 text-[10px] font-bold uppercase">
                          {req.category}
                        </span>
                        <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-1">
                          {req.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {req.rawDescription}
                        </p>
                        {acceptedBid && (
                          <p className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1 pt-1">
                            <Wrench className="w-3.5 h-3.5" />
                            <span>{isHi ? 'कारीगर:' : 'Artisan:'} {acceptedBid.businessName || acceptedBid.creatorName}</span>
                          </p>
                        )}
                        {req.deliveryLogistics && (
                          <p className="text-[11px] font-semibold text-teal-800 dark:text-cyan-300 flex flex-wrap items-center gap-1.5 pt-0.5">
                            <Truck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isHi
                                ? getDeliveryStatusMeta(req.deliveryLogistics.currentStatus).labelHi
                                : getDeliveryStatusMeta(req.deliveryLogistics.currentStatus).labelEn}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span>{req.deliveryLogistics.partner}</span>
                            {req.deliveryLogistics.riderName && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span>{req.deliveryLogistics.riderName}</span>
                              </>
                            )}
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums">{req.deliveryLogistics.trackingNumber}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <span className="text-[11px] text-slate-400 block font-semibold">{isHi ? 'ऑर्डर मूल्य' : 'Total Price Quote'}</span>
                      <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tabular-nums">
                        {formatPrice(amount)}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600 block flex items-center gap-0.5 sm:justify-end mt-0.5">
                        <ShieldCheck className="w-3 h-3" />
                        <span>{isHi ? '100% एस्क्रो गारंटी' : 'Escrow Secured'}</span>
                      </span>
                    </div>
                  </div>

                  {/* 4-Step Progress Stepper */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-bold">
                      <div className="space-y-1">
                        <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto text-xs shadow-2xs">✓</div>
                        <span className="text-emerald-700 dark:text-emerald-400">{isHi ? 'अनुरोध पोस्ट' : 'Placed'}</span>
                      </div>
                      <div className="space-y-1">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center mx-auto text-xs ${
                          isHeld || isCompleted ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}>
                          {isHeld || isCompleted ? '✓' : '2'}
                        </div>
                        <span className={isHeld || isCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                          {isHi ? 'निर्माण जारी' : 'In Production'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center mx-auto text-xs ${
                          isShipped || isCompleted ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}>
                          {isShipped || isCompleted ? '✓' : '3'}
                        </div>
                        <span className={isShipped || isCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                          {isHi ? 'डिस्पैच' : 'Shipped'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center mx-auto text-xs ${
                          isCompleted ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}>
                          {isCompleted ? '✓' : '4'}
                        </div>
                        <span className={isCompleted ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                          {isHi ? 'डिलीवर' : 'Delivered'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 flex-wrap">
                      {onTrackOrder && (
                        <button
                          onClick={() => onTrackOrder(req)}
                          className="px-4 py-2 rounded-xl bg-teal-900 hover:bg-slate-800 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                        >
                          <Truck className="w-3.5 h-3.5 text-amber-400" />
                          <span>{isHi ? 'लाइव ट्रैकिंग देखें' : 'Track Order'}</span>
                        </button>
                      )}

                      {acceptedBid && onOpenChatWithCreator && (
                        <button
                          onClick={() => onOpenChatWithCreator(acceptedBid)}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-teal-600" />
                          <span>{isHi ? 'कारीगर से बात करें' : 'Message Creator'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {onOpenInvoice && isCompleted && (
                        <button
                          onClick={() => onOpenInvoice(req)}
                          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{isHi ? 'टैक्स इनवॉइस' : 'Tax Invoice'}</span>
                        </button>
                      )}

                      {onOpenDispute && (
                        <button
                          onClick={() => onOpenDispute(req)}
                          className="px-3 py-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{isHi ? 'विवाद / सहायता' : 'Help / Dispute'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredOrders.length === 0 && (
              <div className="p-6 sm:p-8 text-center bg-white dark:bg-[#0E1A38] rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
                <Package className="w-12 h-12 text-slate-300 mx-auto" />
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {isHi ? 'कोई ऑर्डर नहीं मिला' : 'No Orders Matched'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  {isHi
                    ? 'आपके फ़िल्टर या खोज के अनुसार कोई ऑर्डर मौजूद नहीं है।'
                    : 'Try clearing the search query or switching the status filter.'}
                </p>
                <button
                  onClick={() => {
                    setOrderFilter('all');
                    setOrderSearchTerm('');
                  }}
                  className="px-4 py-2 bg-teal-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isHi ? 'फ़िल्टर हटाएं' : 'Reset Filters'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB C: PAYMENT & ESCROW HISTORY */}
      {/* ==================================================================== */}
      {activeTab === 'payments' && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Escrow Financial Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white dark:bg-[#0E1A38] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-1">
              <span className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider block">
                {isHi ? 'एस्क्रो में सुरक्षित फंड्स' : 'Escrow Vault Held'}
              </span>
              <span className="text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {formatPrice(totalEscrowAmount)}
              </span>
              <span className="text-[10px] text-slate-400 block tabular-nums">{liveActiveOrders.length} active orders</span>
            </div>

            <div className="bg-white dark:bg-[#0E1A38] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-1">
              <span className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider block">
                {isHi ? 'कारीगरों को सेटलमेंट' : 'Settled to Artisans'}
              </span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatPrice(totalSpent)}
              </span>
              <span className="text-[10px] text-slate-400 block tabular-nums">{completedOrders.length} completed</span>
            </div>

            <div className="bg-white dark:bg-[#0E1A38] p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-1">
              <span className="text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider block">
                {isHi ? 'सुरक्षा गारंटी' : 'Escrow Guarantee'}
              </span>
              <span className="text-xl font-black text-emerald-600 flex items-center gap-1">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <span>100% Safe</span>
              </span>
              <span className="text-[10px] text-slate-400 block">Bank-grade UPI escrow</span>
            </div>
          </div>

          {/* Payments Ledger Table */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  {isHi ? 'वित्तीय लेनदेन एवं इनवॉइस लेज़र' : 'FINANCIAL TRANSACTIONS & INVOICE LEDGER'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isHi ? 'प्रत्येक ऑर्डर का टैक्स इनवॉइस, रिफंड एवं एस्क्रो स्थिति' : 'Detailed breakdown of escrow deposits, payouts and tax invoices'}
                </p>
              </div>
              <CurrencySelectorInline />
            </div>

            <div className="space-y-3">
              {myRequests.map((req) => {
                const acceptedBid = req.bids?.find((b) => b.id === (req.selectedBidId || (req as any).acceptedBidId));
                const amount = acceptedBid ? acceptedBid.priceQuote : (req.paidAmount || req.budgetMax);
                const isHeld = req.status === 'in_production' || req.status === 'payment_held' || req.status === 'bid_accepted' || req.status === 'shipped';
                const isCompleted = req.status === 'completed';
                const txnId = `TXN-NV-${req.id.slice(0, 6).toUpperCase()}-98`;

                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          {txnId}
                        </span>
                        <span className="font-mono text-slate-400 text-[10px]">
                          Ref: ORD-{req.id.slice(0, 8).toUpperCase()}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 dark:text-white">
                        {req.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <span>{formatDisplayDate(req.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        <span>•</span>
                        <span>UPI / Escrow Deposit</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <span className="text-base font-black text-slate-900 dark:text-white block tabular-nums">
                          {formatPrice(amount)}
                        </span>
                        <div>
                          {isHeld ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-[10px] font-black border border-amber-300 dark:border-amber-700/60">
                              {isHi ? 'एस्क्रो में लॉक' : 'Locked in Escrow'}
                            </span>
                          ) : isCompleted ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 text-[10px] font-black border border-emerald-300 dark:border-emerald-700/60">
                              {isHi ? 'कारीगर को भुगतान' : 'Paid & Settled'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                              {isHi ? 'प्रतीक्षारत' : 'Pending Bid'}
                            </span>
                          )}
                        </div>
                      </div>

                      {onOpenInvoice && isCompleted && (
                        <button
                          onClick={() => onOpenInvoice(req)}
                          className="px-3 py-1.5 rounded-xl bg-teal-900 hover:bg-slate-800 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{isHi ? 'इनवॉइस' : 'Invoice'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {myRequests.length === 0 && (
                <div className="p-8 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-2xl">
                  {isHi ? 'कोई भुगतान इतिहास उपलब्ध नहीं है।' : 'No payment records found.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB D: WISHLIST & SAVED DEMANDS */}
      {/* ==================================================================== */}
      {activeTab === 'wishlist' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#0E1A38] p-5 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                  <span>{isHi ? 'मेरी विशलिस्ट एवं सहेजे गए क्राफ्ट विचार' : 'MY SAVED CRAFT BLUEPRINTS & WISHLIST'}</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isHi ? 'पसंदीदा कस्टमाइज़ेशन विचार — 1-क्लिक में कस्टम अनुरोध पोस्ट करें' : 'Saved custom design ideas — 1-click convert into live requests'}
                </p>
              </div>

              <span className="text-xs font-bold text-slate-400">
                {savedItems.length} {isHi ? 'आइटम' : 'Items'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start space-x-3.5">
                    <div className="w-20 h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold uppercase">
                        {item.category}
                      </span>
                      <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white line-clamp-1">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {item.description}
                      </p>
                      <span className="text-xs font-black text-slate-900 dark:text-white block pt-1 tabular-nums">
                        Est. {formatPrice(item.estimatedPrice)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <button
                      onClick={() => handleRemoveSavedItem(item.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors cursor-pointer"
                      title={isHi ? 'हटाएं' : 'Remove from wishlist'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleConvertSavedToRequest(item)}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 text-xs font-black rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isHi ? '+ कस्टम अनुरोध बनाएं' : '+ Create Request'}</span>
                    </button>
                  </div>
                </div>
              ))}

              {savedItems.length === 0 && (
                <div className="col-span-2 p-6 sm:p-8 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-2xl">
                  <Heart className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs font-bold">{isHi ? 'आपकी विशलिस्ट खाली है।' : 'Your wishlist is empty.'}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB E: DELIVERY ADDRESSES */}
      {/* ==================================================================== */}
      {activeTab === 'addresses' && (
        <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-8 shadow-xs animate-in fade-in duration-200">
          <CustomerAddressManager currentUser={currentUser} />
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB E.2: HELP & SUPPORT DESK */}
      {/* ==================================================================== */}
      {activeTab === 'support' && (
        <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-8 shadow-xs animate-in fade-in duration-200">
          <CustomerSupportCenter orders={requests} onOpenDispute={onOpenDispute} />
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB F: PROFILE, SETTINGS & E-KYC */}
      {/* ==================================================================== */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-200">
          {/* 1. Personal Profile */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-amber-100 dark:bg-amber-950/50 rounded-2xl text-amber-900 font-bold">
                  <User className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {isHi ? 'व्यक्तिगत प्रोफ़ाइल एवं संपर्क' : 'Personal Profile & Contact'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'नाम, फोन नंबर, शहर एवं विवरण' : 'Name, Phone Number, City & Bio'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => onOpenSettingsModal?.('profile')}
                className="px-3 py-1.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {isHi ? 'संपादित करें' : 'Edit'}
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'पूरा नाम:' : 'Full Name:'}</span>
                <span className="font-black text-slate-900 dark:text-white">{currentUser?.name || (isHi ? 'उपलब्ध नहीं' : 'Not set')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'ईमेल पता:' : 'Email Address:'}</span>
                <span className="font-black text-slate-900 dark:text-white">{currentUser?.email || (isHi ? 'उपलब्ध नहीं' : 'Not set')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'फोन नंबर:' : 'Phone Number:'}</span>
                <span className="font-black text-slate-900 dark:text-white">{currentUser?.phone ? `+91 ${currentUser.phone}` : (isHi ? 'जोड़ा नहीं गया' : 'Not added yet')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'शहर / राज्य:' : 'City / State:'}</span>
                <span className="font-black text-slate-900 dark:text-white">{currentUser?.city ? `${currentUser.city}${currentUser.state ? `, ${currentUser.state}` : ''}` : (isHi ? 'सेट नहीं है' : 'Not specified')}</span>
              </div>
            </div>
          </div>

          {/* 2. UIDAI Aadhaar E-KYC */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-100 dark:bg-emerald-950/50 rounded-2xl text-emerald-900 font-bold">
                  <FileCheck className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {isHi ? 'आधार ई-केवाईसी सत्यापन' : 'Aadhaar E-KYC Verification'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'सत्यापित ग्राहक ट्रस्ट बैज एवं पहचान प्रमाण' : 'Verified buyer trust badge & UIDAI identity proof'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => onOpenSettingsModal?.('aadhaar')}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-teal-950 rounded-xl text-xs font-extrabold transition-all cursor-pointer"
              >
                {currentUser?.aadhaarStatus === 'verified' ? (isHi ? 'देखें' : 'View') : (isHi ? 'सत्यापित करें' : 'Verify')}
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800 items-center">
                <span className="font-bold text-slate-500">{isHi ? 'केवाईसी स्थिति:' : 'UIDAI E-KYC Status:'}</span>
                {currentUser?.aadhaarStatus === 'verified' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[10px] flex items-center gap-1 border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {isHi ? 'सत्यापित ग्राहक' : 'Verified Customer'}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] flex items-center gap-1 border border-amber-300">
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                    {isHi ? 'लंबित सत्यापन' : 'Pending Verification'}
                  </span>
                )}
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'आधार नंबर:' : 'Aadhaar UID:'}</span>
                <span className="font-black text-slate-900 dark:text-white">
                  {currentUser?.aadhaarNumber ? `•••• •••• ${currentUser.aadhaarNumber.slice(-4)}` : (isHi ? 'सबमिट नहीं किया गया' : 'Not submitted yet')}
                </span>
              </div>
            </div>
          </div>

          {/* 3. Escrow Bank & UPI Refund Account */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-teal-100 dark:bg-cyan-950/50 rounded-2xl text-teal-900 font-bold">
                  <CreditCard className="w-5 h-5 text-teal-600 dark:text-cyan-400" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {isHi ? 'बैंक खाता एवं UPI रिफंड' : 'Bank Account & UPI Refunds'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'एस्क्रो रिफंड एवं दावा भुगतान' : 'Direct escrow refunds & payouts'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => onOpenSettingsModal?.('bank')}
                className="px-3 py-1.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {currentUser?.bankDetails ? (isHi ? 'प्रबंधित करें' : 'Manage') : (isHi ? '+ लिंक करें' : '+ Link')}
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'UPI आईडी:' : 'Direct UPI ID:'}</span>
                <span className="font-black text-emerald-600">{currentUser?.bankDetails?.upiId || (isHi ? 'लिंक नहीं है' : 'Not linked')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'बैंक नाम:' : 'Bank Name:'}</span>
                <span className="font-black text-slate-900 dark:text-white">{currentUser?.bankDetails?.bankName || (isHi ? 'उपलब्ध नहीं' : 'Not set')}</span>
              </div>
            </div>
          </div>

          {/* 4. Language & Notifications */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-purple-100 dark:bg-purple-950/50 rounded-2xl text-purple-900 font-bold">
                  <Globe className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {isHi ? 'भाषा एवं सूचनाएं' : 'Language & Notifications'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'ऐप भाषा और SMS/WhatsApp अलर्ट्स' : 'App language & instant dispatch alerts'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {isHi ? 'ऐप भाषा (Language):' : 'App Language:'}
              </span>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  onClick={() => setLanguage('en')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    language === 'en' ? 'bg-white dark:bg-slate-700 text-teal-900 dark:text-white shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  English
                </button>
                <button
                  onClick={() => setLanguage('hi')}
                  className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer ${
                    language === 'hi' ? 'bg-amber-500 text-teal-950 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  हिन्दी
                </button>
              </div>
            </div>
          </div>

          {/* 5. Primary Delivery Reach & Dispatch Contact */}
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-blue-100 dark:bg-blue-950/50 rounded-2xl text-blue-900 font-bold">
                  <Truck className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {isHi ? 'डिलीवरी संपर्क एवं पता' : 'Delivery Reach & Address'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isHi ? 'कूरियर डिलीवरी के समय संपर्क हेतु फोन नंबर' : 'Primary & alternate numbers for courier delivery'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('addresses')}
                className="px-3 py-1.5 bg-teal-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {isHi ? 'प्रबंधित करें' : 'Manage'}
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'प्राप्तकर्ता:' : 'Recipient Name:'}</span>
                <span className="font-black text-slate-900 dark:text-white">
                  {currentUser?.recipientName || currentUser?.name || (isHi ? 'उपलब्ध नहीं' : 'Not set')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'डिलीवरी फोन नंबर:' : 'Delivery Reach Phone:'}</span>
                <span className="font-black text-slate-900 dark:text-white">
                  {currentUser?.deliveryPhone || currentUser?.phone ? `+91 ${currentUser?.deliveryPhone || currentUser?.phone}` : (isHi ? 'सेट नहीं है' : 'Not set')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'वैकल्पिक फोन नंबर:' : 'Alternate Reach Phone:'}</span>
                <span className="font-black text-slate-900 dark:text-white">
                  {currentUser?.altPhone ? `+91 ${currentUser.altPhone}` : (isHi ? 'कोई नहीं (वैकल्पिक)' : 'None (Optional)')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800">
                <span className="font-bold text-slate-500">{isHi ? 'डिफ़ॉल्ट पता:' : 'Default Address:'}</span>
                <span className="font-medium text-slate-900 dark:text-white text-right max-w-[200px] truncate">
                  {currentUser?.addressLine1 ? `${currentUser.addressLine1}, ${currentUser.city || ''}` : (isHi ? 'कोई पता नहीं' : 'No address saved')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB G: ACCOUNT SECURITY & PRIVACY */}
      {/* ==================================================================== */}
      {activeTab === 'security' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Account Security & Protection Notice */}
          <div className="bg-teal-900 text-white rounded-3xl p-6 border border-teal-700 shadow-md space-y-3">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-500 text-teal-950 rounded-2xl font-black">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-amber-300">
                  {isHi ? 'खाता सुरक्षा एवं डेटा गोपनीयता सक्रिय' : 'Account Protection & Data Security Active'}
                </h3>
                <p className="text-xs text-slate-300">
                  {isHi
                    ? 'आपका खाता एक सुरक्षित ग्राहक खाता है। आपके ऑर्डर्स, पते एवं भुगतान विवरण पूरी तरह से निजी एवं एन्क्रिप्टेड हैं।'
                    : 'Your customer account is securely protected. Your orders, delivery addresses, and payment transactions are private and encrypted.'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
              {isHi ? 'सक्रिय सत्र एवं डिवाइस सुरक्षा' : 'Active Session & Device Security'}
            </h3>

            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
              <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="font-bold block text-slate-900 dark:text-white">Current Web Browser Session</span>
                  <span className="text-[11px] text-slate-400">TLS 1.3 256-Bit Bank-Grade Encryption • India</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenSettingsModal?.('security')}
                className="w-full py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-black text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
              >
                {isHi ? 'पासवर्ड और सक्रिय डिवाइस प्रबंधित करें' : 'Manage Password & Active Devices'}
              </button>
              <button
                type="button"
                onClick={() => onLogout()}
                className="w-full py-3 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 font-black text-xs rounded-xl border border-red-200 dark:border-red-800 transition-all cursor-pointer"
              >
                {isHi ? 'डिवाइस से लॉग आउट करें' : 'Sign Out from NVIEL'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
