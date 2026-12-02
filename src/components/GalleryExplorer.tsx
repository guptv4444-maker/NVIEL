import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Version1Category, CreatorProfile, CustomRequest, GalleryProduct, GallerySellerSubscription, CustomerAddress } from '../types';
import { getActiveSession, getActiveSessionToken } from '../lib/sessionManager';
import { appToast, appConfirm } from '../utils/appDialogs';
import { compressImageFile } from '../utils/imageCompressor';
import { auth } from '../lib/firebase';
import {
  Sparkles,
  Compass,
  PlusCircle,
  Star,
  MapPin,
  Heart,
  ShoppingBag,
  ShieldCheck,
  CheckCircle2,
  Truck,
  ArrowRight,
  ArrowLeft,
  Search,
  Filter,
  X,
  Clock,
  CreditCard,
  Lock,
  User,
  Phone,
  Tag,
  ChevronRight,
  Eye,
  Trash2,
  Camera,
  Upload,
  AlertCircle,
  AlertTriangle,
  Package,
  MessageSquare,
  QrCode,
  Check,
  Zap,
  Store,
  Copy,
  ExternalLink,
  Building2,
  Smartphone,
  Banknote,
  Home,
  Briefcase,
  Edit2,
  Navigation,
  Loader2,
  Plus
} from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { CurrencySelectorInline } from './CurrencySelectorInline';
import { copyToClipboard } from '../utils/clipboard';
import { validateUPIId } from '../utils/security';
import { loadRazorpayScript, isMobileDevice, buildUpiIntentUri, validateUtrFormat } from '../utils/razorpayLoader';
import { resolveRealHardwareLocation } from '../utils/geolocation';
import {
  subscribeToCustomerAddresses,
  saveCustomerAddressToFirestore,
  fetchGalleryProductsSync,
  saveGalleryProductSync,
  deleteGalleryProductSync,
  saveRequestToFirestore
} from '../lib/firestoreRequests';
import {
  getGallerySubscription,
  checkPostingEligibility,
  recordProductListing,
  GALLERY_PASS_DAYS,
  GALLERY_FREE_TRIAL_MAX_PRODUCTS
} from '../utils/gallerySubscription';
import { GallerySellerPlanModal } from './GallerySellerPlanModal';

export interface GalleryExplorerProps {
  creators?: CreatorProfile[];
  currentUser?: any;
  onOpenPostWithPreset: (title: string, category: Version1Category, description: string) => void;
  onDirectGigBook?: (newRequest: CustomRequest) => void;
  onNavigateToOrders?: (createdRequestId?: string) => void;
  onOpenChatWithCreator?: (creatorId: string, creatorName: string, product?: GalleryProduct) => void;
  onOpenAuthModal?: () => void;
  isCustomerPortal?: boolean;
}

const INITIAL_GALLERY_PRODUCTS: GalleryProduct[] = [];

export const GalleryExplorer: React.FC<GalleryExplorerProps> = ({
  creators = [],
  currentUser,
  onOpenPostWithPreset,
  onDirectGigBook,
  onNavigateToOrders,
  onOpenChatWithCreator,
  onOpenAuthModal,
  isCustomerPortal = false
}) => {
  const { language } = useLanguage();
  const { formatPrice, isConverted } = useCurrency();
  const isHi = language === 'hi';

  // Strictly determine if this is viewed from the customer portal or by a customer
  // Customers MUST NOT see creator/small business seller passes, trial counters, or posting actions
  const isCustomer = isCustomerPortal || !currentUser || currentUser.role === 'customer' || currentUser.role !== 'creator';

  // Load dynamically stored creator gallery items from localStorage
  const [galleryItems, setGalleryItems] = useState<GalleryProduct[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_gallery_items');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge custom items with initial defaults, avoiding duplicates
          const customIds = new Set(parsed.map((p: any) => p.id));
          const filteredDefaults = INITIAL_GALLERY_PRODUCTS.filter((d) => !customIds.has(d.id));
          return [...parsed, ...filteredDefaults];
        }
      }
    } catch (e) {
      console.warn('Error loading custom gallery items:', e);
    }
    return INITIAL_GALLERY_PRODUCTS;
  });

  // Keep gallery items synced with server SSE and creator portal
  useEffect(() => {
    const handleGalleryUpdated = () => {
      try {
        const saved = localStorage.getItem('nviel_gallery_items');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            const customIds = new Set(parsed.map((p: any) => p.id));
            const filteredDefaults = INITIAL_GALLERY_PRODUCTS.filter((d) => !customIds.has(d.id));
            setGalleryItems([...parsed, ...filteredDefaults]);
          }
        }
      } catch (e) {
        console.warn('Error refreshing gallery items:', e);
      }
    };
    window.addEventListener('nviel_gallery_updated', handleGalleryUpdated);
    fetchGalleryProductsSync().then((synced) => {
      if (Array.isArray(synced) && synced.length > 0) {
        setGalleryItems(synced);
      }
    });
    return () => window.removeEventListener('nviel_gallery_updated', handleGalleryUpdated);
  }, []);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'featured' | 'price_low' | 'price_high' | 'likes'>('featured');

  // Modals state
  const [selectedProduct, setSelectedProduct] = useState<GalleryProduct | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<GalleryProduct | null>(null);
  const [showPostArtModal, setShowPostArtModal] = useState<boolean>(false);
  const [showSellerPlanModal, setShowSellerPlanModal] = useState<boolean>(false);
  const [planNoticeMessage, setPlanNoticeMessage] = useState<string>('');
  const [sellerSub, setSellerSub] = useState<GallerySellerSubscription>(() =>
    getGallerySubscription(
      currentUser?.id,
      currentUser?.businessName || currentUser?.name,
      currentUser?.businessName ? 'small_business_studio' : 'individual_artist'
    )
  );

  // Sync subscription updates across events
  useEffect(() => {
    const handleSubUpdate = (e: any) => {
      if (e?.detail) {
        setSellerSub(e.detail);
      } else {
        setSellerSub(
          getGallerySubscription(
            currentUser?.id,
            currentUser?.businessName || currentUser?.name,
            currentUser?.businessName ? 'small_business_studio' : 'individual_artist'
          )
        );
      }
    };
    window.addEventListener('nviel_gallery_sub_updated', handleSubUpdate);
    return () => window.removeEventListener('nviel_gallery_sub_updated', handleSubUpdate);
  }, [currentUser]);

  // Open Post Artwork with real subscription & trial validation (Only accessible to creators in Creator Portal)
  const handleOpenPostArtwork = () => {
    if (isCustomer) return;

    const sub = getGallerySubscription(
      currentUser?.id,
      currentUser?.businessName || currentUser?.name,
      currentUser?.businessName ? 'small_business_studio' : 'individual_artist'
    );
    setSellerSub(sub);
    const eligibility = checkPostingEligibility(sub);

    if (eligibility.canPost) {
      setShowPostArtModal(true);
    } else {
      if (eligibility.reason === 'trial_limit_reached') {
        setPlanNoticeMessage(
          isHi
            ? `निःशुल्क परीक्षण सीमा पूर्ण! (${sub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} उत्पाद पोस्टेड)। असीमित उत्पाद पोस्ट करने के लिए ₹1,000 का 100-दिन पास लें।`
            : `Free Trial Limit Reached (${sub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} products posted). Activate the 100-Day Unlimited Pass for ₹1,000 to post unlimited products!`
        );
      } else if (eligibility.reason === 'trial_expired') {
        setPlanNoticeMessage(
          isHi
            ? '5 दिनों का निःशुल्क ट्रायल समाप्त हो चुका है। असीमित उत्पाद पोस्ट करने के लिए ₹1,000 का 100-दिन पास सक्रिय करें।'
            : 'Your 5-Day Free Trial has expired. Activate the 100-Day Unlimited Pass for ₹1,000 to continue posting.'
        );
      } else if (eligibility.reason === 'pass_expired') {
        setPlanNoticeMessage(
          isHi
            ? 'आपका 100-दिवसीय असीमित पास समाप्त हो चुका है। असीमित पोस्टिंग जारी रखने के लिए ₹1,000 का नवीनीकरण करें।'
            : 'Your 100-Day Unlimited Pass has expired. Renew for ₹1,000 to resume unlimited postings.'
        );
      } else {
        setPlanNoticeMessage(
          isHi
            ? 'आर्ट गैलरी में उत्पाद बेचने के लिए 5-दिन का निःशुल्क ट्रायल (1 उत्पाद) शुरू करें या ₹1,000 में 100 दिनों का असीमित पास लें।'
            : 'To list ready-made products for sale in the Art Gallery, activate your 5-Day Free Trial (1 free product) or get the 100-Day Unlimited Pass for ₹1,000.'
        );
      }
      setShowSellerPlanModal(true);
    }
  };

  // Likes state
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('nviel_gallery_likes') || '{}');
    } catch {
      return {};
    }
  });

  // Customer Saved Addresses State - strictly only for authenticated logged-in accounts
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>(() => {
    if (!currentUser?.id) return [];
    try {
      const userKey = `nviel_customer_addresses_${currentUser.id}`;
      const saved = localStorage.getItem(userKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      if (currentUser && (currentUser.addressLine1 || currentUser.city || currentUser.recipientName)) {
        return [
          {
            id: 'addr-primary',
            userId: currentUser.id,
            type: 'home' as const,
            fullName: currentUser.recipientName || currentUser.name || 'Customer',
            phone: currentUser.deliveryPhone || currentUser.phone || '',
            alternatePhone: currentUser.altPhone || '',
            streetAddress: currentUser.addressLine1 || '',
            localityLandmark: currentUser.landmark ? `${currentUser.addressLine2 || ''} (Landmark: ${currentUser.landmark})` : (currentUser.addressLine2 || ''),
            city: currentUser.city || '',
            state: currentUser.state || '',
            pincode: currentUser.pincode || '',
            isDefault: true,
          }
        ];
      }
    } catch {}
    return [];
  });
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [isAddressFormOpen, setIsAddressFormOpen] = useState<boolean>(() => !currentUser?.id);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressType, setAddressType] = useState<'home' | 'work' | 'other'>('home');

  // Checkout Form State
  const [deliveryName, setDeliveryName] = useState<string>(currentUser?.recipientName || currentUser?.name || '');
  const [deliveryPhone, setDeliveryPhone] = useState<string>(currentUser?.deliveryPhone || currentUser?.phone || '');
  const [deliveryStreet, setDeliveryStreet] = useState<string>(currentUser?.addressLine1 || '');
  const [deliveryLocality, setDeliveryLocality] = useState<string>('');
  const [deliveryCity, setDeliveryCity] = useState<string>(currentUser?.city || '');
  const [deliveryState, setDeliveryState] = useState<string>(currentUser?.state || '');
  const [deliveryPin, setDeliveryPin] = useState<string>(currentUser?.pincode || '');
  const [deliveryCountry, setDeliveryCountry] = useState<string>('India');
  const [isDefaultAddress, setIsDefaultAddress] = useState<boolean>(Boolean(currentUser?.id));
  const [isDetectingGPS, setIsDetectingGPS] = useState<boolean>(false);
  const [gpsStatusText, setGpsStatusText] = useState<string>('');
  const [personalizationNote, setPersonalizationNote] = useState<string>('');
  
  // Real Checkout & Payment Options State
  const [checkoutStep, setCheckoutStep] = useState<'details' | 'payment' | 'upi_confirm' | 'otp_verify' | 'netbanking_confirm'>('details');
  const [paymentPlan, setPaymentPlan] = useState<'full' | 'partial_50_50'>('partial_50_50');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [selectedUpiApp, setSelectedUpiApp] = useState<'phonepe' | 'gpay' | 'paytm' | 'bhim' | 'custom'>('phonepe');
  const [customUpiId, setCustomUpiId] = useState<string>('');
  const [upiUtr, setUpiUtr] = useState<string>('');
  const [isUpiAppLaunched, setIsUpiAppLaunched] = useState<boolean>(false);

  // Subscribe to real-time Customer Addresses for the logged in user
  useEffect(() => {
    if (!currentUser?.id) {
      setSavedAddresses([]);
      setSelectedAddressId('');
      setIsAddressFormOpen(true);
      return;
    }
    const unsubscribe = subscribeToCustomerAddresses((liveAddresses) => {
      if (Array.isArray(liveAddresses)) {
        setSavedAddresses(liveAddresses);
      }
    }, currentUser.id);
    return () => unsubscribe();
  }, [currentUser?.id]);

  // Sync selected address fields
  useEffect(() => {
    if (currentUser?.id && savedAddresses.length > 0) {
      const active = savedAddresses.find((a) => a.id === selectedAddressId) ||
        savedAddresses.find((a) => a.isDefault) ||
        savedAddresses[0];

      if (active) {
        if (!selectedAddressId || selectedAddressId !== active.id) {
          setSelectedAddressId(active.id);
        }
        if (!isAddressFormOpen) {
          setDeliveryName(active.fullName || currentUser?.recipientName || currentUser?.name || '');
          setDeliveryPhone(active.phone || currentUser?.deliveryPhone || currentUser?.phone || '');
          setDeliveryStreet(active.streetAddress || '');
          setDeliveryLocality(active.localityLandmark || '');
          setDeliveryCity(active.city || '');
          setDeliveryState(active.state || '');
          setDeliveryPin(active.pincode || '');
          setDeliveryCountry(active.country || 'India');
          setAddressType(active.type || 'home');
          setIsDefaultAddress(Boolean(active.isDefault));
        }
      }
    } else if (!currentUser?.id) {
      setIsAddressFormOpen(true);
      setSelectedAddressId('');
    }
  }, [savedAddresses, selectedAddressId, isAddressFormOpen, currentUser]);
  
  // Card Payment Fields
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvv, setCardCvv] = useState<string>('');
  const [cardName, setCardName] = useState<string>('');
  
  // Netbanking State
  const [selectedBank, setSelectedBank] = useState<string>('HDFC Bank');
  
  // OTP Verification State
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpTimer, setOtpTimer] = useState<number>(30);
  
  // Validation & Gateway Status
  const [checkoutValidationError, setCheckoutValidationError] = useState<string>('');
  const [gatewayError, setGatewayError] = useState<string>('');
  const [razorpayConfigured, setRazorpayConfigured] = useState<boolean>(false);
  const [razorpayKeyId, setRazorpayKeyId] = useState<string | null>(null);
  const [officialVpa, setOfficialVpa] = useState<string>('');
  const [officialPayeeName, setOfficialPayeeName] = useState<string>('NVIEL Creator Platform');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [copiedVpa, setCopiedVpa] = useState<boolean>(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);

  // Check server payment gateway availability when checkout opens
  useEffect(() => {
    if (!checkoutProduct) return;
    const token = getActiveSessionToken();
    if (!token) {
      setRazorpayConfigured(false);
      setRazorpayKeyId(null);
      return;
    }
    let cancelled = false;
    fetch('/api/payments/public-methods', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'x-nviel-session-token': token
      }
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          if (data.razorpay) {
            setRazorpayConfigured(Boolean(data.razorpay.isConfigured));
            setRazorpayKeyId(data.razorpay.keyId || null);
          }
          if (data.upi) {
            setOfficialVpa(data.upi.upiId || '');
            setOfficialPayeeName(data.upi.payeeName || 'NVIEL Creator Platform');
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [checkoutProduct]);
  const [paymentSuccessOrder, setPaymentSuccessOrder] = useState<{
    id: string;
    txnId: string;
    amount: number;
    totalAmount: number;
    remaining: number;
    paymentPlan: 'full' | 'partial_50_50';
    title: string;
    creatorName: string;
  } | null>(null);

  // New Creator Artwork Post Form State
  const [newArtTitle, setNewArtTitle] = useState<string>('');
  const [newArtCategory, setNewArtCategory] = useState<Version1Category>('Wall Art');
  const [newArtPrice, setNewArtPrice] = useState<string>('1500');
  const [newArtImageUrl, setNewArtImageUrl] = useState<string>('');
  const [newArtDescription, setNewArtDescription] = useState<string>('');
  const [newArtMaterials, setNewArtMaterials] = useState<string>('');
  const [newArtDays, setNewArtDays] = useState<string>('4');
  const [newArtDimensions, setNewArtDimensions] = useState<string>('Standard Custom Size');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);

  // Save likes
  const handleToggleLike = (productId: string) => {
    const isCurrentlyLiked = Boolean(likedIds[productId]);
    const updatedLikes = { ...likedIds, [productId]: !isCurrentlyLiked };
    setLikedIds(updatedLikes);
    try {
      localStorage.setItem('nviel_gallery_likes', JSON.stringify(updatedLikes));
    } catch {}

    setGalleryItems((prev) =>
      prev.map((item) => {
        if (item.id === productId) {
          return {
            ...item,
            likes: isCurrentlyLiked ? Math.max(0, item.likes - 1) : item.likes + 1
          };
        }
        return item;
      })
    );
  };

  // Pre-fill buyer details when modal opens or user changes
  useEffect(() => {
    if (currentUser) {
      if (!deliveryName && currentUser.name) setDeliveryName(currentUser.recipientName || currentUser.name);
      if (!deliveryPhone && currentUser.phone) setDeliveryPhone(currentUser.deliveryPhone || currentUser.phone);
      if (!deliveryStreet && currentUser.addressLine1) setDeliveryStreet(currentUser.addressLine1);
      if (currentUser.city) setDeliveryCity(currentUser.city);
      if (currentUser.state) setDeliveryState(currentUser.state);
      if (currentUser.pincode) setDeliveryPin(currentUser.pincode);
    }
  }, [currentUser]);

  // Categories list
  const categories = [
    'All',
    'Personalized Clothing',
    'Resin Art',
    'Wall Art',
    'Sketches',
    'Personalized Phone Cases',
    'Leather Bags & Goods',
    'Handmade Crafts'
  ];

  // Filtering and Sorting
  const filteredProducts = galleryItems
    .filter((item) => {
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.creatorName.toLowerCase().includes(q) ||
        item.creatorCity.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.customerStory?.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'price_low') return a.price - b.price;
      if (sortBy === 'price_high') return b.price - a.price;
      if (sortBy === 'likes') return b.likes - a.likes;
      return 0; // featured default
    });

  // Handle Creator posting new art product to the gallery
  const handlePostArtworkSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Re-verify eligibility before publishing
    const currentSub = getGallerySubscription(
      currentUser?.id,
      currentUser?.businessName || currentUser?.name,
      currentUser?.businessName ? 'small_business_studio' : 'individual_artist'
    );
    const eligibility = checkPostingEligibility(currentSub);
    if (!eligibility.canPost) {
      setShowPostArtModal(false);
      handleOpenPostArtwork();
      return;
    }

    if (!newArtTitle.trim() || !newArtImageUrl.trim()) {
      appToast(isHi ? 'कृपया कलाकृति का नाम और फोटो जोड़ें।' : 'Please provide artwork title and photo URL.', 'warning');
      return;
    }

    const priceNum = parseInt(newArtPrice, 10) || 1000;
    const daysNum = parseInt(newArtDays, 10) || 4;

    const activeCreatorName = currentUser?.businessName || currentUser?.name || 'Verified Artisan';
    const activeCreatorCity = currentUser?.city || '';
    const activeCreatorId = currentUser?.id || `creator-${Date.now()}`;

    const newProduct: GalleryProduct = {
      id: `gallery-art-${Date.now()}`,
      title: newArtTitle.trim(),
      category: newArtCategory,
      creatorId: activeCreatorId,
      creatorName: activeCreatorName,
      creatorCity: activeCreatorCity,
      creatorState: currentUser?.state || '',
      creatorAvatar: currentUser?.avatar || '',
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

    const updated = [newProduct, ...galleryItems];
    setGalleryItems(updated);

    saveGalleryProductSync(newProduct);

    // Record product listing in subscription tracker
    const updatedSub = recordProductListing(currentUser?.id);
    setSellerSub(updatedSub);

    // Reset form
    setNewArtTitle('');
    setNewArtImageUrl('');
    setNewArtDescription('');
    setNewArtMaterials('');
    setShowPostArtModal(false);

    appToast(
      isHi
        ? 'कलाकृति सफलतापूर्वक प्रकाशित हुई! अब ग्राहक इसे 100% एस्क्रो सुरक्षा के साथ खरीद सकते हैं।'
        : 'Artwork published live in the Art Gallery! Customers can now buy it directly with 100% Escrow Protection.',
      'success'
    );
  };

  // Handle Delete creator-owned listing
  const handleDeleteArtwork = async (productId: string) => {
    const confirmed = await appConfirm({
      title: isHi ? 'उत्पाद हटाएं?' : 'Remove Artwork Listing?',
      message: isHi ? 'क्या आप इस उत्पाद को गैलरी से हटाना चाहते हैं?' : 'Remove this artwork listing from the Art Gallery?',
      confirmLabel: isHi ? 'हटाएं' : 'Remove',
      variant: 'danger'
    });
    if (!confirmed) return;
    const updated = galleryItems.filter((i) => i.id !== productId);
    setGalleryItems(updated);
    deleteGalleryProductSync(productId);
    if (selectedProduct?.id === productId) setSelectedProduct(null);
  };

  // Accurate Pricing Engine (Includes ₹10 platform fee, ₹50 delivery charge, and 5% GST)
  const baseArtworkPrice = checkoutProduct ? checkoutProduct.price : 0;
  const deliveryFee = 50; // ₹50 delivery charge as specified
  const platformFee = 10; // ₹10 platform fee as specified
  const gstFee = Math.round(baseArtworkPrice * 0.05); // 5% GST as specified
  const totalOrderAmount = baseArtworkPrice + deliveryFee + platformFee + gstFee;
  const advance50Amount = Math.round(totalOrderAmount * 0.5);
  const remaining50Amount = totalOrderAmount - advance50Amount;
  const payableNowAmount = paymentPlan === 'partial_50_50' ? advance50Amount : totalOrderAmount;
  const remainingPayable = paymentPlan === 'partial_50_50' ? remaining50Amount : 0;

  // OTP Timer Countdown Effect
  useEffect(() => {
    let interval: any;
    if (checkoutStep === 'otp_verify' && otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [checkoutStep, otpTimer]);

  // Card input formatting
  const handleCardNumberChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 16);
    const parts = raw.match(/.{1,4}/g);
    setCardNumber(parts ? parts.join(' ') : raw);
  };

  const handleExpiryChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) {
      setCardExpiry(`${raw.slice(0, 2)}/${raw.slice(2)}`);
    } else {
      setCardExpiry(raw);
    }
  };

  // Open Checkout for a product
  const handleOpenCheckout = (product: GalleryProduct) => {
    setCheckoutProduct(product);
    setSelectedProduct(null);
    setPaymentSuccessOrder(null);
    setCheckoutStep('details');
    setPaymentPlan('partial_50_50');
    setPaymentMethod('upi');
    setSelectedUpiApp('phonepe');
    setCustomUpiId('');
    setUpiUtr('');
    setIsUpiAppLaunched(false);
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setCardName(currentUser?.name || '');
    setCheckoutValidationError('');
    setGatewayError('');
    setOtpCode('');

    // Pre-select default address if user is logged in and has saved addresses
    if (currentUser?.id && savedAddresses.length > 0) {
      const active = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
      setSelectedAddressId(active.id);
      setDeliveryName(active.fullName || currentUser?.recipientName || currentUser?.name || '');
      setDeliveryPhone(active.phone || currentUser?.deliveryPhone || currentUser?.phone || '');
      setDeliveryStreet(active.streetAddress || '');
      setDeliveryLocality(active.localityLandmark || '');
      setDeliveryCity(active.city || '');
      setDeliveryState(active.state || '');
      setDeliveryPin(active.pincode || '');
      setDeliveryCountry(active.country || 'India');
      setAddressType(active.type || 'home');
      setIsDefaultAddress(Boolean(active.isDefault));
      setIsAddressFormOpen(false);
      setEditingAddressId(null);
    } else {
      // Guest or no saved addresses: clean blank form
      setSelectedAddressId('');
      setDeliveryName(currentUser?.recipientName || currentUser?.name || '');
      setDeliveryPhone(currentUser?.deliveryPhone || currentUser?.phone || '');
      setDeliveryStreet(currentUser?.addressLine1 || '');
      setDeliveryLocality('');
      setDeliveryCity(currentUser?.city || '');
      setDeliveryState(currentUser?.state || '');
      setDeliveryPin(currentUser?.pincode || '');
      setDeliveryCountry('India');
      setAddressType('home');
      setIsDefaultAddress(false);
      setIsAddressFormOpen(true);
      setEditingAddressId(null);
    }
  };

  // Select a saved address
  const handleSelectSavedAddress = (addr: CustomerAddress) => {
    setSelectedAddressId(addr.id);
    setDeliveryName(addr.fullName);
    setDeliveryPhone(addr.phone);
    setDeliveryStreet(addr.streetAddress);
    setDeliveryLocality(addr.localityLandmark || '');
    setDeliveryCity(addr.city);
    setDeliveryState(addr.state);
    setDeliveryPin(addr.pincode);
    setDeliveryCountry(addr.country || 'India');
    setAddressType(addr.type || 'home');
    setIsDefaultAddress(Boolean(addr.isDefault));
    setIsAddressFormOpen(false);
    setEditingAddressId(null);
    setCheckoutValidationError('');
  };

  // Start adding a new address
  const handleOpenAddAddressForm = () => {
    setEditingAddressId(null);
    setDeliveryName(currentUser?.recipientName || currentUser?.name || '');
    setDeliveryPhone(currentUser?.deliveryPhone || currentUser?.phone || '');
    setDeliveryStreet('');
    setDeliveryLocality('');
    setDeliveryCity(currentUser?.city || '');
    setDeliveryState(currentUser?.state || '');
    setDeliveryPin(currentUser?.pincode || '');
    setDeliveryCountry('India');
    setAddressType('home');
    setIsDefaultAddress(savedAddresses.length === 0);
    setIsAddressFormOpen(true);
    setCheckoutValidationError('');
  };

  // Start editing an existing address
  const handleEditSavedAddress = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setSelectedAddressId(addr.id);
    setDeliveryName(addr.fullName);
    setDeliveryPhone(addr.phone);
    setDeliveryStreet(addr.streetAddress);
    setDeliveryLocality(addr.localityLandmark || '');
    setDeliveryCity(addr.city);
    setDeliveryState(addr.state);
    setDeliveryPin(addr.pincode);
    setDeliveryCountry(addr.country || 'India');
    setAddressType(addr.type || 'home');
    setIsDefaultAddress(Boolean(addr.isDefault));
    setIsAddressFormOpen(true);
    setCheckoutValidationError('');
  };

  // Real-time live hardware GPS detection and auto-fill
  const handleDetectLiveLocation = () => {
    if (!navigator.geolocation) {
      setCheckoutValidationError(isHi ? 'आपके ब्राउज़र में जीपीएस लाइव लोकेशन समर्थित नहीं है।' : 'GPS geolocation is not supported by your browser.');
      return;
    }
    setIsDetectingGPS(true);
    setGpsStatusText(isHi ? '🛰️ उपग्रह जीपीएस से स्थान प्राप्त किया जा रहा है...' : '🛰️ Detecting real-time GPS coordinates...');
    
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);
        try {
          const resolved = await resolveRealHardwareLocation(userLat, userLng, accuracy);
          if (resolved.road || resolved.fullAddress) {
            setDeliveryStreet(resolved.road || resolved.fullAddress.split(',')[0]);
          }
          if (resolved.city) setDeliveryCity(resolved.city);
          if (resolved.state) setDeliveryState(resolved.state);
          if (resolved.pincode && resolved.pincode.length === 6) {
            setDeliveryPin(resolved.pincode);
          }
          setGpsStatusText(isHi ? `✓ लाइव स्थान प्राप्त: ${resolved.city}, ${resolved.state}` : `✓ Live GPS locked: ${resolved.city}, ${resolved.state}`);
        } catch {
          setGpsStatusText(isHi ? `✓ जीपीएस निर्देशांक लॉक: ${userLat.toFixed(4)}°, ${userLng.toFixed(4)}°` : `✓ Live GPS locked: ${userLat.toFixed(4)}°, ${userLng.toFixed(4)}°`);
        }
        setIsDetectingGPS(false);
        setTimeout(() => setGpsStatusText(''), 4000);
      },
      (error) => {
        setIsDetectingGPS(false);
        setGpsStatusText('');
        if (error.code === error.PERMISSION_DENIED) {
          setCheckoutValidationError(isHi ? 'लोकेशन अनुमति अस्वीकृत की गई। कृपया ब्राउज़र में जीपीएस अनुमति दें या पता स्वयं भरें।' : 'Location access denied. Please allow browser location or type address manually.');
        } else {
          setCheckoutValidationError(isHi ? 'जीपीएस स्थान प्राप्त नहीं हो सका। कृपया पता स्वयं भरें।' : 'Unable to acquire GPS signal. Please enter address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Step 1 -> Step 2 validation & Auto-Save Address to unified customer address book
  const handleProceedToPayment = () => {
    setCheckoutValidationError('');
    if (!deliveryName.trim()) {
      setCheckoutValidationError(isHi ? 'कृपया प्राप्तकर्ता का नाम दर्ज करें।' : 'Please enter recipient full name.');
      return;
    }
    const isIndiaAddress = !deliveryCountry || deliveryCountry === 'India';
    const cleanPhone = deliveryPhone.replace(/\D/g, '');
    if (isIndiaAddress ? cleanPhone.length < 10 : cleanPhone.length < 7 || cleanPhone.length > 15) {
      setCheckoutValidationError(
        isHi
          ? (isIndiaAddress ? 'कृपया 10 अंकों का वैध मोबाइल नंबर दर्ज करें।' : 'कृपया देश कोड सहित 7 से 15 अंकों का वैध फ़ोन नंबर दर्ज करें।')
          : (isIndiaAddress ? 'Please enter a valid 10-digit mobile number for courier dispatch.' : 'Please enter a valid international phone number (7–15 digits with country code).')
      );
      return;
    }
    if (!deliveryStreet.trim()) {
      setCheckoutValidationError(isHi ? 'कृपया मकान/सड़क/इलाके का पूरा पता भरें।' : 'Please enter complete house/street delivery address.');
      return;
    }
    if (!deliveryCity.trim()) {
      setCheckoutValidationError(isHi ? 'कृपया शहर का नाम भरें।' : 'Please enter delivery city.');
      return;
    }
    if (isIndiaAddress) {
      const cleanPin = deliveryPin.replace(/\D/g, '');
      if (cleanPin.length !== 6) {
        setCheckoutValidationError(isHi ? 'कृपया 6 अंकों का मान्य पिन कोड दर्ज करें।' : 'Please enter a valid 6-digit PIN code.');
        return;
      }
    } else {
      const cleanPostal = deliveryPin.trim();
      if (cleanPostal.length < 3 || cleanPostal.length > 12 || !/^[A-Za-z0-9\s-]+$/.test(cleanPostal)) {
        setCheckoutValidationError(isHi ? 'कृपया मान्य अंतर्राष्ट्रीय पोस्टल / ZIP कोड दर्ज करें।' : 'Please enter a valid international ZIP / postal code (3–12 characters).');
        return;
      }
    }

    // If user is authenticated, persist to user's saved addresses
    if (currentUser?.id) {
      const addrId = editingAddressId || (selectedAddressId && !selectedAddressId.startsWith('addr-temp') ? selectedAddressId : `addr-${Date.now()}`);
      const addressToPersist: CustomerAddress = {
        id: addrId,
        userId: currentUser.id,
        type: addressType,
        fullName: deliveryName.trim(),
        phone: deliveryPhone.trim(),
        streetAddress: deliveryStreet.trim(),
        localityLandmark: deliveryLocality.trim(),
        city: deliveryCity.trim(),
        state: deliveryState.trim(),
        pincode: deliveryPin.trim(),
        country: deliveryCountry || 'India',
        isDefault: isDefaultAddress || savedAddresses.length === 0,
      };

      saveCustomerAddressToFirestore(addressToPersist, currentUser.id);

      setSavedAddresses((prev) => {
        let list = [...prev];
        if (addressToPersist.isDefault) {
          list = list.map((a) => ({ ...a, isDefault: a.id === addressToPersist.id }));
        }
        const existingIdx = list.findIndex((a) => a.id === addressToPersist.id);
        if (existingIdx >= 0) {
          list[existingIdx] = addressToPersist;
        } else {
          list.unshift(addressToPersist);
        }
        try {
          const userKey = `nviel_customer_addresses_${currentUser.id}`;
          localStorage.setItem(userKey, JSON.stringify(list));
        } catch {}
        return list;
      });

      setSelectedAddressId(addrId);
    }

    setIsAddressFormOpen(false);
    setEditingAddressId(null);
    setCheckoutStep('payment');
  };

  const getUpiDeepLink = (_app?: 'phonepe' | 'gpay' | 'paytm' | 'bhim' | 'custom') => {
    if (!officialVpa) return '';
    return buildUpiIntentUri({
      upiId: officialVpa,
      payeeName: officialPayeeName || 'NVIEL Marketplace Escrow',
      amount: payableNowAmount,
      note: `Nviel_Gallery_${checkoutProduct?.id ? checkoutProduct.id.slice(0, 8) : 'Order'}`,
    });
  };

  useEffect(() => {
    if (!checkoutProduct || !officialVpa || payableNowAmount <= 0) {
      setUpiQrDataUrl('');
      return;
    }
    const link = getUpiDeepLink(selectedUpiApp);
    if (!link) {
      setUpiQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(link, { width: 200, margin: 1 })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [checkoutProduct, officialVpa, officialPayeeName, payableNowAmount, selectedUpiApp]);

  const handleLaunchUpi = (app?: 'phonepe' | 'gpay' | 'paytm' | 'bhim' | 'custom') => {
    if (app) setSelectedUpiApp(app);
    setGatewayError('');
    const deepLink = getUpiDeepLink(app || selectedUpiApp);
    if (!deepLink) {
      setGatewayError(
        isHi
          ? 'एस्क्रो UPI VPA अभी कॉन्फ़िगर नहीं है। कृपया एडमिन सेटिंग्स जाँचें।'
          : 'Escrow UPI VPA is not configured yet on the server.'
      );
      return;
    }
    setIsUpiAppLaunched(true);

    if (isMobileDevice()) {
      try {
        window.location.href = deepLink;
      } catch (e) {
        console.warn('UPI app launch trigger:', e);
      }
    }

    setCheckoutStep('upi_confirm');
  };

  const buildPlacedOrder = (orderId: string, bidId: string, fullAddress: string, serverTxnId: string): CustomRequest => ({
    id: orderId,
    title: `Art Purchase: ${checkoutProduct!.title}`,
    category: checkoutProduct!.category as any,
    subCategory: 'Direct Gallery Purchase',
    rawDescription: `Direct purchase from Nviel Art Gallery: "${checkoutProduct!.title}" created by ${checkoutProduct!.creatorName}. Pricing: ₹${baseArtworkPrice} artwork + ₹50 delivery charge + ₹10 platform fee + 5% GST (₹${gstFee}) = Total ₹${totalOrderAmount}. Payment Plan: ${paymentPlan === 'partial_50_50' ? 'Digital COD (50% Advance Online + 50% Online on Delivery - NO CASH TO DELIVERY BOY)' : '100% Full Online Escrow'}. ${personalizationNote ? `Personalization: ${personalizationNote.trim()}` : ''}`,
    budgetMax: totalOrderAmount,
    deadlineDays: checkoutProduct!.completionDays || 4,
    matchingRadiusStage: 'same_city',
    status: 'in_production',
    escrowStatus: 'paid_held_in_nviel',
    paymentPlan,
    depositAmount: payableNowAmount,
    remainingAmount: remainingPayable,
    remainingPaid: paymentPlan === 'full',
    paidAmount: payableNowAmount,
    customerId: currentUser?.id || auth?.currentUser?.uid || getActiveSession()?.userId || '',
    customerName: deliveryName.trim(),
    customerEmail: currentUser?.email || auth?.currentUser?.email || getActiveSession()?.email || '',
    customerPhone: deliveryPhone.trim(),
    customerCity: deliveryCity.trim(),
    customerState: deliveryState.trim(),
    deliveryAddress: fullAddress,
    createdAt: new Date().toISOString(),
    selectedBidId: bidId,
    currentAssignedCreatorId: checkoutProduct!.creatorId,
    referenceImage: checkoutProduct!.imageUrl,
    isDirectToCreator: true,
    isEscrowPaid: true,
    bids: [
      {
        id: bidId,
        requestId: orderId,
        creatorId: checkoutProduct!.creatorId,
        creatorName: checkoutProduct!.creatorName,
        creatorType: 'individual_artist',
        creatorCity: checkoutProduct!.creatorCity,
        creatorState: checkoutProduct!.creatorState || '',
        creatorRating: checkoutProduct!.creatorRating || 4.9,
        creatorReviewsCount: checkoutProduct!.creatorReviewsCount || 45,
        creatorBadge: 'Verified Maker',
        creatorAvatar: checkoutProduct!.creatorAvatar || '',
        priceQuote: totalOrderAmount,
        completionDays: checkoutProduct!.completionDays || 4,
        proposalNote: `Art Gallery order for "${checkoutProduct!.title}". Total: ₹${totalOrderAmount} (Includes ₹50 Courier & ₹10 Platform Fee & 5% GST). ${paymentPlan === 'partial_50_50' ? `50% Advance (₹${payableNowAmount}) locked in Escrow. Remaining 50% (₹${remainingPayable}) to be paid strictly online via digital link at delivery (NO cash).` : `Full ₹${totalOrderAmount} locked in 100% Escrow.`}`,
        sampleWorkImage: checkoutProduct!.imageUrl,
        createdAt: new Date().toISOString(),
        matchedRadius: 'same_city'
      }
    ],
    progressUpdates: [
      {
        date: new Date().toISOString(),
        note: paymentPlan === 'partial_50_50'
          ? `50% Advance Token (₹${payableNowAmount}) locked securely in Nviel Escrow (Txn: ${serverTxnId}). Maker ${checkoutProduct!.creatorName} notified to pack & dispatch with ₹50 insured courier. Note: Remaining 50% (₹${remainingPayable}) must be paid strictly online upon arrival - delivery boy cannot accept cash.`
          : `100% Full Payment of ₹${totalOrderAmount} locked securely in Nviel Escrow (Txn: ${serverTxnId}). Includes ₹50 delivery, ₹10 platform fee, and 5% GST (₹${gstFee}). Artisan ${checkoutProduct!.creatorName} has received dispatch instructions.`
      }
    ]
  });

  const finalizeConfirmedOrder = (newOrder: CustomRequest, serverTxnId: string) => {
    if (onDirectGigBook) {
      onDirectGigBook(newOrder);
    }
    saveRequestToFirestore(newOrder).catch(() => {});
    setPaymentSuccessOrder({
      id: newOrder.id,
      txnId: serverTxnId,
      amount: payableNowAmount,
      totalAmount: totalOrderAmount,
      remaining: remainingPayable,
      paymentPlan,
      title: checkoutProduct!.title,
      creatorName: checkoutProduct!.creatorName
    });
  };

  // Trigger live Razorpay checkout when gateway is configured (Card / NetBanking)
  const handleInitiateGatewayPayment = async () => {
    if (!checkoutProduct) return;
    setGatewayError('');

    if (!razorpayConfigured || !razorpayKeyId) {
      setGatewayError(
        isHi
          ? 'कार्ड और नेटबैंकिंग गेटवे सक्रिय नहीं हैं। कृपया सुरक्षित UPI / QR विकल्प का उपयोग करें।'
          : 'Card and NetBanking require live Razorpay merchant credentials. Please pay via UPI / QR with your UTR reference.'
      );
      return;
    }

    const sessionToken = getActiveSessionToken();
    if (!sessionToken) {
      setGatewayError(isHi ? 'ऑर्डर भुगतान सुरक्षित करने के लिए कृपया साइन इन करें।' : 'Please sign in to confirm an escrow-protected order.');
      onOpenAuthModal?.();
      return;
    }

    setIsProcessingPayment(true);
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !(window as any).Razorpay) {
        throw new Error('Unable to load Razorpay Checkout SDK. Please verify your internet connection or use UPI / QR.');
      }

      const orderId = `req-art-${Date.now()}`;
      const bidId = `bid-art-${Date.now()}`;
      const fullAddress = `${deliveryStreet.trim()}${deliveryLocality.trim() ? `, ${deliveryLocality.trim()}` : ''}, ${deliveryCity.trim()}, ${deliveryState.trim()} - ${deliveryPin.trim()}${deliveryCountry && deliveryCountry !== 'India' ? `, ${deliveryCountry}` : ''}`;
      const paymentHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'x-nviel-session-token': sessionToken
      };

      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: paymentHeaders,
        body: JSON.stringify({
          amount: payableNowAmount,
          currency: 'INR',
          requestId: orderId,
          bidId,
          orderTitle: `Art Purchase: ${checkoutProduct.title}`,
          customerId: currentUser?.id || auth?.currentUser?.uid || getActiveSession()?.userId || '',
          customerName: deliveryName.trim(),
          customerEmail: currentUser?.email || auth?.currentUser?.email || getActiveSession()?.email || '',
          creatorId: checkoutProduct.creatorId,
          creatorName: checkoutProduct.creatorName,
          creatorType: 'individual_artist',
          receipt: `rcpt_${orderId.slice(-8)}`
        })
      });

      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData?.error || 'Could not initialize payment order on the server.');
      }

      const rzp = new (window as any).Razorpay({
        key: orderData.keyId || razorpayKeyId,
        amount: orderData.amountPaise || orderData.amount || payableNowAmount * 100,
        currency: orderData.currency || 'INR',
        name: 'Nviel Marketplace',
        description: `Escrow Order: ${checkoutProduct.title}`,
        order_id: orderData.orderId,
        prefill: {
          name: deliveryName.trim(),
          email: currentUser?.email || '',
          contact: deliveryPhone.trim()
        },
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch('/api/payments/verify-payment', {
              method: 'POST',
              headers: paymentHeaders,
              body: JSON.stringify({
                transaction_id: orderData.transactionId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                amount: payableNowAmount
              })
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(verifyData?.error || 'Server payment verification failed.');
            }
            const verifiedTxnId = verifyData.transactionId || orderData.transactionId;
            const newOrder = buildPlacedOrder(orderId, bidId, fullAddress, verifiedTxnId);
            finalizeConfirmedOrder(newOrder, verifiedTxnId);
          } catch (verErr: any) {
            setGatewayError(verErr?.message || 'Payment verification failed on server.');
          } finally {
            setIsProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessingPayment(false);
          }
        }
      });
      rzp.on('payment.failed', (resp: any) => {
        setGatewayError(resp?.error?.description || 'Payment authorization failed.');
        setIsProcessingPayment(false);
      });
      rzp.open();
    } catch (err: any) {
      setGatewayError(err?.message || 'Payment initialization failed. Please try again.');
      setIsProcessingPayment(false);
    }
  };

  // Execute Real UPI Escrow Purchase with Server Handshake
  const handleExecuteRealPayment = async (authProof?: string) => {
    if (!checkoutProduct) return;
    setGatewayError('');

    const sessionToken = getActiveSessionToken();
    if (!sessionToken) {
      setGatewayError(isHi ? 'ऑर्डर भुगतान सुरक्षित करने के लिए कृपया साइन इन करें।' : 'Please sign in to confirm an escrow-protected order.');
      onOpenAuthModal?.();
      return;
    }

    const effectiveUtr = upiUtr.trim() || (typeof authProof === 'string' && authProof !== 'UPI_APP_VERIFIED' ? authProof.trim() : '');
    const utrCheck = validateUtrFormat(effectiveUtr);
    if (!utrCheck.valid) {
      setGatewayError(
        isHi
          ? 'कृपया अपने UPI भुगतान रसीद से 10–24 अक्षरों का मान्य UTR / रेफरेंस नंबर दर्ज करें (UPI ID नहीं)।'
          : (utrCheck.error || 'Please enter a valid 10–24 character UPI UTR reference number from your payment receipt.')
      );
      return;
    }

    setIsProcessingPayment(true);

    try {
      const orderId = `req-art-${Date.now()}`;
      const bidId = `bid-art-${Date.now()}`;
      const fullAddress = `${deliveryStreet.trim()}${deliveryLocality.trim() ? `, ${deliveryLocality.trim()}` : ''}, ${deliveryCity.trim()}, ${deliveryState.trim()} - ${deliveryPin.trim()}`;

      const paymentHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'x-nviel-session-token': sessionToken
      };

      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: paymentHeaders,
        body: JSON.stringify({
          amount: payableNowAmount,
          currency: 'INR',
          requestId: orderId,
          bidId,
          orderTitle: `Art Purchase: ${checkoutProduct.title}`,
          customerId: currentUser?.id || auth?.currentUser?.uid || getActiveSession()?.userId || '',
          customerName: deliveryName.trim(),
          customerEmail: currentUser?.email || auth?.currentUser?.email || getActiveSession()?.email || '',
          creatorId: checkoutProduct.creatorId,
          creatorName: checkoutProduct.creatorName,
          creatorType: 'individual_artist',
          receipt: `rcpt_${orderId.slice(-8)}`,
          notes: {
            paymentPlan,
            paymentMethod: 'upi',
            upiUtr: effectiveUtr,
            baseArtworkPrice: String(baseArtworkPrice),
            deliveryFee: '50',
            platformFee: '10',
            gstFee: String(gstFee),
            totalOrderAmount: String(totalOrderAmount),
            paidNow: String(payableNowAmount),
            remainingOnDelivery: String(remainingPayable),
            noCashPolicy: 'Strictly online payment on delivery - no cash to delivery boy'
          }
        })
      });

      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData?.error || 'Could not create order in the payment ledger.');
      }

      const confirmRes = await fetch('/api/payments/confirm-order-upi', {
        method: 'POST',
        headers: paymentHeaders,
        body: JSON.stringify({
          orderId: orderData.orderId,
          transactionId: orderData.transactionId,
          utr: effectiveUtr
        })
      });

      const confirmData = await confirmRes.json().catch(() => ({}));
      if (!confirmRes.ok || !confirmData.verified) {
        throw new Error(confirmData?.error || 'UPI UTR confirmation failed. Please check your UTR reference.');
      }

      const verifiedTxnId = confirmData.transactionId || orderData.transactionId;
      const newOrder = buildPlacedOrder(orderId, bidId, fullAddress, verifiedTxnId);
      finalizeConfirmedOrder(newOrder, verifiedTxnId);
    } catch (err: any) {
      setGatewayError(err?.message || 'Payment verification failed. Please check your UTR and try again.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Handle local artwork photo upload with compression
  const handleArtPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
      setNewArtImageUrl(compressed.dataUrl);
      setIsUploadingPhoto(false);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setNewArtImageUrl(reader.result);
        }
        setIsUploadingPhoto(false);
      };
      reader.onerror = () => setIsUploadingPhoto(false);
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ==================================================================== */}
      {/* HEADER BANNER WITH TRUST BADGES & CREATOR POST BUTTON */}
      {/* ==================================================================== */}
      <div className="bg-gradient-to-br from-white via-teal-50/40 to-amber-50/30 dark:from-[#0E1A38] dark:via-[#0E1A38] dark:to-slate-900 rounded-3xl border border-teal-200/80 dark:border-slate-800 p-5 sm:p-8 shadow-nviel-sm transition-colors relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-teal-500/5 dark:bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-[11px] font-bold tracking-wide text-teal-700 dark:text-amber-300 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{isHi ? 'न्वील कला दीर्घा · प्रमाणित कारीगर बाज़ार' : 'NVIEL Curated Gallery · Original Creator Works'}</span>
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isHi ? '100% एस्क्रो सुरक्षित' : '100% Escrow Protected'}</span>
              </span>
            </p>

            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-teal-950 dark:text-white tracking-tight leading-tight text-balance">
              {isHi
                ? 'स्वतंत्र कारीगरों द्वारा बनाए गए प्रामाणिक उत्पाद - सीधे खरीदें'
                : 'Buy Original Handmade Works Directly From Verified Creators'}
            </h2>
            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
              {isHi
                ? 'गैलरी में प्रदर्शित किसी भी उत्पाद को 100% एस्क्रो सुरक्षा के साथ सीधे ऑनलाइन खरीदें या अपनी आवश्यकतानुसार कस्टमाइज़ करवाएं। डिलीवरी देखने के बाद ही कारीगर को भुगतान जारी होता है।'
                : 'Acquire one-of-a-kind paintings, pottery, textiles, and handcrafted decor straight from independent workshops—protected by NVIEL Escrow until you inspect delivery.'}
            </p>
          </div>

          {/* Action Buttons: Strictly separated between Customer and Creator portals */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {/* ONLY show Creator & Small Business Seller Pass and Posting buttons if NOT in customer portal */}
            {!isCustomer && (
              <>
                {/* Seller Plan Status & Subscription Button */}
                <button
                  onClick={() => {
                    setPlanNoticeMessage('');
                    setShowSellerPlanModal(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/80 text-amber-950 dark:text-amber-200 text-xs font-black shadow-2xs hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    {sellerSub.plan === 'pass_100_days' && sellerSub.status === 'active'
                      ? (isHi ? `100-दिन पास: सक्रिय (${checkPostingEligibility(sellerSub).remainingDays} दिन)` : `100-Day Pass: Active (${checkPostingEligibility(sellerSub).remainingDays}d)`)
                      : sellerSub.plan === 'free_trial' && sellerSub.status === 'active'
                      ? (isHi ? `फ्री ट्रायल: ${sellerSub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} उत्पाद (${checkPostingEligibility(sellerSub).remainingDays} दिन)` : `Free Trial: ${sellerSub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} Item (${checkPostingEligibility(sellerSub).remainingDays}d)`)
                      : (isHi ? 'विक्रेता पास: ₹1,000/100 दिन या फ्री ट्रायल' : 'Seller Plan: ₹1000/100 Days or Free Trial')}
                  </span>
                </button>

                {/* List Artwork Button for Creators / Makers */}
                <button
                  onClick={handleOpenPostArtwork}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs shadow-nviel-xs hover:scale-102 active:scale-98 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 stroke-[2.5]" />
                  <span>{isHi ? '+ गैलरी में अपनी कला लिस्ट करें' : '+ Post Artwork for Sale'}</span>
                </button>
              </>
            )}

            {/* View Orders Quick Link (Customer Purchases) */}
            {onNavigateToOrders && (
              <button
                onClick={() => onNavigateToOrders()}
                className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-teal-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-teal-950 dark:text-slate-200 font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Package className="w-4 h-4 text-teal-600 dark:text-cyan-400" />
                <span>{isHi ? 'मेरे खरीदे गए ऑर्डर्स' : 'My Orders'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="pt-5 mt-4 border-t border-teal-100/80 dark:border-slate-800/80 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isHi ? 'कलाकृति, कलाकार, शहर या सामग्री खोजें...' : 'Search artworks, creators, city, or materials...'}
                className="w-full pl-9.5 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {isHi ? 'क्रमबद्ध:' : 'Sort:'}
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                <option value="featured">{isHi ? 'विशेष रुप से प्रदर्शित (Featured)' : 'Featured'}</option>
                <option value="price_low">{isHi ? 'कीमत: कम से अधिक' : 'Price: Low to High'}</option>
                <option value="price_high">{isHi ? 'कीमत: अधिक से कम' : 'Price: High to Low'}</option>
                <option value="likes">{isHi ? 'सर्वाधिक पसंद (Most Liked)' : 'Most Liked'}</option>
              </select>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-teal-900 dark:bg-teal-700 text-white shadow-nviel-xs'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* ARTWORK PRODUCTS GRID */}
      {/* ==================================================================== */}
      {filteredProducts.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
          <Sparkles className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-base font-black text-slate-800 dark:text-slate-100">
            {isHi ? 'कोई उत्पाद नहीं मिला' : 'No Artworks Found'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isHi
              ? 'आपके खोज मानदंडों से मेल खाने वाली कोई कलाकृति नहीं है। कृपया फ़िल्टर बदलें या नया कस्टम अनुरोध पोस्ट करें!'
              : 'No listed items match your search filter. Try clearing filters or post a custom request.'}
          </p>
          <button
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
            }}
            className="px-4 py-2 bg-teal-900 text-white font-bold text-xs rounded-xl hover:bg-teal-800 cursor-pointer"
          >
            {isHi ? 'सभी उत्पाद दिखाएं' : 'Reset All Filters'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filteredProducts.map((item) => {
            const isLiked = Boolean(likedIds[item.id]);
            const isOwnListing = currentUser && currentUser.id === item.creatorId;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-nviel-xs hover:shadow-nviel-md transition-all flex flex-col justify-between group relative"
              >
                {/* Image & Minimal Scrim */}
                <div>
                  <div
                    className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-900 cursor-pointer"
                    onClick={() => setSelectedProduct(item)}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent pointer-events-none" />

                    {/* Single Like button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleLike(item.id);
                      }}
                      aria-label={isLiked ? 'Remove favorite' : 'Add to favorites'}
                      className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-center text-slate-500 hover:text-rose-500 shadow-xs transition-colors cursor-pointer"
                      title={isLiked ? 'Unlike' : 'Like'}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>

                    {/* Clean Bottom Caption Over Scrim */}
                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-semibold text-white/95 pointer-events-none">
                      <span className="truncate">{item.category}</span>
                      <span className="inline-flex items-center gap-1 shrink-0 text-teal-100">
                        <Clock className="w-3 h-3" />
                        <span>{item.completionDays ? `${item.completionDays}d Dispatch` : 'Ready to Ship'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 space-y-2.5">
                    {/* Artwork Title + Prominent Price */}
                    <div className="flex items-start justify-between gap-3">
                      <h3
                        onClick={() => setSelectedProduct(item)}
                        className="font-bold text-teal-950 dark:text-white text-sm sm:text-base leading-snug cursor-pointer hover:text-teal-700 dark:hover:text-cyan-300 transition-colors line-clamp-2 flex-1"
                      >
                        {item.title}
                      </h3>
                      <span className="text-base font-black text-teal-950 dark:text-amber-400 tabular-nums shrink-0">
                        {formatPrice(item.price)}
                      </span>
                    </div>

                    {/* Creator Identity Bar */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        {item.creatorAvatar ? (
                          <img
                            src={item.creatorAvatar}
                            alt={item.creatorName}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-full object-cover border border-amber-400/80 shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900 text-teal-900 dark:text-teal-100 font-black text-[10px] flex items-center justify-center shrink-0">
                            {item.creatorName.charAt(0)}
                          </div>
                        )}
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {item.creatorName}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-0.5 shrink-0">
                          <MapPin className="w-3 h-3" /> {item.creatorCity}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{item.creatorRating || '4.9'}</span>
                      </div>
                    </div>

                    {/* Customer Story / Craftsmanship Quote */}
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 pt-0.5">
                      "{item.customerStory || item.description}"
                    </p>

                    {/* Clean Unboxed Materials Metadata */}
                    {item.materials && item.materials.length > 0 && (
                      <p className="text-[11px] font-medium text-teal-700 dark:text-cyan-300/90 truncate pt-0.5">
                        {item.materials.slice(0, 3).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Actions Footer: 100% REAL BUY NOW + CUSTOMIZE BUTTONS */}
                <div className="px-5 pb-5 pt-3 space-y-2.5 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isHi ? '100% एस्क्रो सुरक्षित' : '100% Escrow Protected'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                      <Heart className="w-3 h-3 fill-rose-500 text-rose-500" /> {item.likes}
                    </span>
                  </div>

                  {/* TWO PRIMARY REAL BUTTONS: BUY NOW & CUSTOMIZE */}
                  <div className="grid grid-cols-2 gap-2">
                    {/* 1. DIRECT BUY NOW WITH ESCROW CHECKOUT */}
                    <button
                      onClick={() => handleOpenCheckout(item)}
                      className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black text-xs rounded-xl shadow-nviel-xs hover:scale-[1.01] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>{isHi ? `सीधे खरीदें` : `Buy Now`}</span>
                    </button>

                    {/* 2. CUSTOMIZE & REQUEST SIMILAR */}
                    <button
                      onClick={() =>
                        onOpenPostWithPreset(
                          `Custom ${item.title}`,
                          item.category as Version1Category,
                          `I want a personalized piece inspired by: "${item.title}". Made by ${item.creatorName}. Preferred notes: `
                        )
                      }
                      className="w-full py-2.5 px-3 bg-white hover:bg-slate-50 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-teal-950 dark:text-slate-100 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="truncate">{isHi ? 'कस्टमाइज़ कराएं' : 'Customize'}</span>
                    </button>
                  </div>

                  {/* Owner Controls if posted by logged in creator */}
                  {isOwnListing && (
                    <div className="flex items-center justify-between pt-1 text-[10px]">
                      <span className="text-amber-600 dark:text-amber-400 font-black">
                        {isHi ? '★ आपका सूचीबद्ध उत्पाद' : '★ Your Listed Artwork'}
                      </span>
                      <button
                        onClick={() => handleDeleteArtwork(item.id)}
                        className="text-rose-600 hover:text-rose-800 flex items-center gap-1 font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isHi ? 'हटाएं' : 'Delete'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 1. ARTWORK QUICK VIEW & DETAILS MODAL */}
      {/* ==================================================================== */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-teal-200/80 dark:border-slate-800 max-w-2xl w-full shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/60 shrink-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-teal-800 dark:text-cyan-300">
                  {selectedProduct.category}
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  {selectedProduct.creatorCity}
                </span>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                aria-label="Close quick view"
                className="w-8 h-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content Scrollable */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900">
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-3 right-3 bg-slate-950/85 text-amber-300 text-lg font-bold tabular-nums px-4 py-1.5 rounded-xl backdrop-blur-md shadow-md border border-amber-400/30">
                  {formatPrice(selectedProduct.price)}
                </div>
              </div>

              <div>
                <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white leading-snug">
                  {selectedProduct.title}
                </h3>
                <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-teal-800 dark:text-cyan-400">
                    {isHi ? 'कारीगर:' : 'Crafted by'} {selectedProduct.creatorName}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {selectedProduct.creatorRating} ({selectedProduct.creatorReviewsCount} {isHi ? 'समीक्षाएं' : 'reviews'})
                  </span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {selectedProduct.completionDays} {isHi ? 'दिन निर्माण/डिलीवरी' : 'Days Delivery'}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2">
                <h4 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {isHi ? 'शिल्पकला विवरण व सामग्री' : 'Craftsmanship & Materials'}
                </h4>
                <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedProduct.description || selectedProduct.customerStory}
                </p>
                {selectedProduct.materials && (
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {selectedProduct.materials.map((m, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Escrow Shield Info */}
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h5 className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                    {isHi ? '100% न्वील एस्क्रो गारंटी' : '100% Nviel Escrow Guarantee'}
                  </h5>
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                    {isHi
                      ? 'आपका भुगतान न्वील एस्क्रो खाते में सुरक्षित रहता है। पार्सल प्राप्त करने और गुणवत्ता की जांच के बाद ही राशि कारीगर को हस्तांतरित की जाती है।'
                      : 'Your payment stays protected in Nviel Escrow and is released to the artisan only after you receive and approve delivery.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Bottom CTA */}
            <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0E1A38] flex items-center justify-between gap-3 shrink-0">
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">{isHi ? 'कुल मूल्य' : 'Total Price'}</span>
                <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-amber-400">
                  {formatPrice(selectedProduct.price)}
                </div>
                {isConverted && (
                  <span className="text-[11px] text-slate-400 tabular-nums block">
                    INR Settlement: ₹{selectedProduct.price.toLocaleString('en-IN')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                {onOpenChatWithCreator && (
                  <button
                    type="button"
                    onClick={() => {
                      const prod = selectedProduct;
                      setSelectedProduct(null);
                      onOpenChatWithCreator(prod.creatorId, prod.creatorName, prod);
                    }}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-teal-700 dark:text-cyan-400" />
                    <span>{isHi ? 'चैट करें' : 'Chat'}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    const prod = selectedProduct;
                    setSelectedProduct(null);
                    onOpenPostWithPreset(
                      `Customized: ${prod.title}`,
                      prod.category as Version1Category,
                      `I want a customized variation of "${prod.title}". Specifications:`
                    );
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  {isHi ? 'कस्टमाइज़ कराएं' : 'Customize'}
                </button>

                <button
                  onClick={() => handleOpenCheckout(selectedProduct)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{isHi ? 'सीधे खरीदें' : 'Buy with Escrow'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. REAL INSTANT ESCROW CHECKOUT MODAL (BUY LISTED ARTWORK) */}
      {/* ==================================================================== */}
      {checkoutProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl border border-teal-200/80 dark:border-slate-800 max-w-xl w-full shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Top Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-teal-900 to-teal-950 text-white shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {paymentSuccessOrder
                      ? (isHi ? 'ऑर्डर सफलतापूर्वक दर्ज!' : 'Order Placed & Escrow Locked!')
                      : checkoutStep === 'details'
                      ? (isHi ? 'चरण 1: डिलीवरी विवरण व मूल्य' : 'Step 1: Delivery Details & Pricing')
                      : checkoutStep === 'payment'
                      ? (isHi ? 'चरण 2: भुगतान विकल्प व माध्यम' : 'Step 2: Payment Plan & Method')
                      : checkoutStep === 'upi_confirm'
                      ? (isHi ? 'चरण 3: UPI ऐप व भुगतान सत्यापन' : 'Step 3: UPI App & Payment Verification')
                      : checkoutStep === 'otp_verify'
                      ? (isHi ? 'चरण 3: बैंक OTP सत्यापन' : 'Step 3: Bank 3D Secure OTP')
                      : (isHi ? 'चरण 3: नेटबैंकिंग एस्क्रो पोर्टल' : 'Step 3: NetBanking Escrow Portal')}
                  </h3>
                  <span className="text-[10px] text-teal-200">
                    {paymentSuccessOrder
                      ? (isHi ? 'न्वील एस्क्रो रसीद और ट्रैकिंग उपलब्ध' : 'Nviel Escrow Receipt & Ledger Generated')
                      : (isHi ? '100% न्वील एस्क्रो सुरक्षा • डिलीवरी जांच के बाद ही भुगतान' : '100% Nviel Escrow Protection • Payout only after delivery verification')}
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  setCheckoutProduct(null);
                  setPaymentSuccessOrder(null);
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            {paymentSuccessOrder ? (
              /* SUCCESS CONFIRMATION STATE */
              <div className="p-6 sm:p-8 text-center space-y-5 overflow-y-auto">
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border-2 border-emerald-500 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-lg">
                  <CheckCircle2 className="w-9 h-9" />
                </div>

                <div className="space-y-1.5">
                  <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-300 text-xs font-black tabular-nums">
                    {isHi ? `${formatPrice(paymentSuccessOrder.amount)} एस्क्रो में सुरक्षित लॉक` : `${formatPrice(paymentSuccessOrder.amount)} Locked in Nviel Escrow`}
                  </span>
                  <h3 className="text-xl font-black text-teal-950 dark:text-white pt-2">
                    {isHi ? 'बधाई! आपकी कलाकृति का ऑर्डर बुक हो गया है' : 'Order Confirmed & Payment Secured!'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                    {isHi
                      ? `कारीगर ${paymentSuccessOrder.creatorName} को आपके पते पर पार्सल भेजने का निर्देश दे दिया गया है। पार्सल मिलने व जांचने तक आपका पैसा न्वील एस्क्रो में सुरक्षित है।`
                      : `Artisan ${paymentSuccessOrder.creatorName} has received your order and insured delivery dispatch instructions.`}
                  </p>
                </div>

                {/* Detailed Receipt Breakdown Box */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 text-left space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isHi ? 'ऑर्डर संदर्भ संख्या:' : 'Order Ref ID:'}</span>
                    <strong className="text-teal-950 dark:text-white font-mono font-black">
                      #NV-ART-{paymentSuccessOrder.id.slice(-6).toUpperCase()}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isHi ? 'लेन-देन आईडी:' : 'Payment Txn ID:'}</span>
                    <strong className="text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                      {paymentSuccessOrder.txnId}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isHi ? 'कलाकृति:' : 'Artwork:'}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-right truncate max-w-[220px]">
                      {paymentSuccessOrder.title}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isHi ? 'कारीगर:' : 'Artisan:'}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{paymentSuccessOrder.creatorName}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>{isHi ? 'कलाकृति मूल्य:' : 'Artwork Price:'}</span>
                      <span className="tabular-nums">{formatPrice(baseArtworkPrice)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>{isHi ? 'डिलीवरी चार्ज:' : 'Delivery Charge:'}</span>
                      <span className="tabular-nums">{formatPrice(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>{isHi ? 'प्लेटफ़ॉर्म फीस:' : 'Platform Fee:'}</span>
                      <span className="tabular-nums">{formatPrice(platformFee)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>{isHi ? 'जीएसटी (5% GST):' : 'GST (5%):'}</span>
                      <span className="tabular-nums">{formatPrice(gstFee)}</span>
                    </div>
                    <div className="flex justify-between font-black text-slate-800 dark:text-slate-200 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700">
                      <span>{isHi ? 'कुल ऑर्डर मूल्य:' : 'Total Order Amount:'}</span>
                      <span className="tabular-nums">{formatPrice(paymentSuccessOrder.totalAmount)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-600 font-bold">
                      <span>{isHi ? 'अभी ऑनलाइन भुगतान किया:' : 'Paid Online Now (Escrow):'}</span>
                      <span className="tabular-nums">{formatPrice(paymentSuccessOrder.amount)}</span>
                    </div>

                    {paymentSuccessOrder.paymentPlan === 'partial_50_50' && (
                      <div className="mt-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl space-y-1">
                        <div className="flex justify-between text-amber-900 dark:text-amber-200 font-black">
                          <span>{isHi ? 'डिलीवरी के समय शेष 50% देय:' : 'Remaining 50% on Delivery:'}</span>
                          <span className="tabular-nums">{formatPrice(paymentSuccessOrder.remaining)}</span>
                        </div>
                        <p className="text-[10.5px] text-amber-800 dark:text-amber-300 font-semibold leading-relaxed">
                          ⚠️ <strong>{isHi ? 'महत्वपूर्ण नियम: ' : 'Strict Digital COD Rule: '}</strong>
                          {isHi
                            ? 'डिलीवरी बॉय को कोई नकद (Cash) नहीं देना है। डिलीवरी के समय शेष 50% राशि का भुगतान केवल ऑनलाइन लिंक/क्यूआर द्वारा ही करना होगा।'
                            : 'No cash giving to delivery boy. You will pay the remaining 50% strictly online via payment link/UPI when the package arrives.'}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 font-black">
                    <span>{isHi ? 'एस्क्रो सुरक्षित स्थिति:' : 'Escrow Security Status:'}</span>
                    <span>✓ {isHi ? 'पूर्णतः सुरक्षित (Paid & Held)' : 'Active Escrow (Paid & Held)'}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-2">
                  {onNavigateToOrders && (
                    <button
                      onClick={() => {
                        const targetId = paymentSuccessOrder.id;
                        setCheckoutProduct(null);
                        setPaymentSuccessOrder(null);
                        onNavigateToOrders(targetId);
                      }}
                      className="w-full py-3 bg-gradient-to-r from-teal-700 to-teal-900 text-white font-black text-xs rounded-xl shadow-nviel-sm hover:scale-[1.01] transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Package className="w-4 h-4 text-amber-400" />
                      <span>{isHi ? 'माई ऑर्डर्स में ट्रैक करें (Track in My Orders)' : 'Track Order in My Orders'}</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setCheckoutProduct(null);
                      setPaymentSuccessOrder(null);
                    }}
                    className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl hover:bg-slate-200 cursor-pointer"
                  >
                    {isHi ? 'गैलरी में वापस जाएं' : 'Continue Exploring Gallery'}
                  </button>
                </div>
              </div>
            ) : checkoutStep === 'details' ? (
              /* STEP 1: UNIFIED SAVED DELIVERY ADDRESS & TRANSPARENT PRICING */
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
                {/* Product Summary Header */}
                <div className="flex items-center gap-3 p-3 bg-teal-50/70 dark:bg-slate-900/60 rounded-2xl border border-teal-100 dark:border-slate-800">
                  <img
                    src={checkoutProduct.imageUrl}
                    alt={checkoutProduct.title}
                    className="w-16 h-16 rounded-xl object-cover border border-teal-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <span className="text-[10px] font-black uppercase text-teal-700 dark:text-cyan-400">
                      {checkoutProduct.category}
                    </span>
                    <h4 className="font-black text-teal-950 dark:text-white text-xs sm:text-sm truncate">
                      {checkoutProduct.title}
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {isHi ? 'निर्माता:' : 'Maker:'} <strong>{checkoutProduct.creatorName}</strong> ({checkoutProduct.creatorCity})
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm sm:text-base font-black tabular-nums text-teal-950 dark:text-amber-400">
                      {formatPrice(checkoutProduct.price)}
                    </span>
                    <span className="block text-[9px] text-slate-500 font-bold">
                      {isHi ? '+ डिलीवरी, शुल्क व GST' : '+ Fees, Courier & GST'}
                    </span>
                  </div>
                </div>

                {/* Delivery Information Section (Unified Saved Addresses) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="text-xs font-black text-teal-950 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-amber-500" />
                        <span>
                          {isHi ? '1. डिलीवरी पता और संपर्क जानकारी' : '1. Delivery Address & Contact'}
                        </span>
                        {!currentUser?.id && (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 normal-case">
                            {isHi ? 'गेस्ट चेकआउट' : 'Guest Checkout'}
                          </span>
                        )}
                      </h4>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {currentUser?.id
                          ? (isHi ? 'सुरक्षित कूरियर डिलीवरी • कस्टम ऑर्डर्स व गैलरी का एकीकृत पता' : 'Saved address book shared across Bespoke & Gallery')
                          : (isHi ? 'सीधे ऑर्डर करें या पहले से सहेजे गए पते का उपयोग करने के लिए लॉगिन करें' : 'Order directly as guest, or sign in to load your saved address book')}
                      </span>
                    </div>

                    {!currentUser?.id && onOpenAuthModal && (
                      <button
                        type="button"
                        onClick={onOpenAuthModal}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>{isHi ? 'लॉगिन करें' : 'Sign In'}</span>
                      </button>
                    )}

                    {!isAddressFormOpen && savedAddresses.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDetectLiveLocation}
                          disabled={isDetectingGPS}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {isDetectingGPS ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Navigation className="w-3.5 h-3.5 text-teal-600" />
                          )}
                          <span>{isHi ? 'जीपीएस से नया पता' : 'GPS Location'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleOpenAddAddressForm}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-teal-700 text-white hover:bg-teal-800 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isHi ? 'नया पता जोड़ें' : 'Add New'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* GPS Detection Status Banner */}
                  {gpsStatusText && (
                    <div className="p-2.5 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-xl flex items-center gap-2 text-xs text-teal-800 dark:text-teal-200 font-semibold animate-in fade-in">
                      <Navigation className="w-3.5 h-3.5 text-teal-600" />
                      <span>{gpsStatusText}</span>
                    </div>
                  )}

                  {/* VIEW 1: Saved Addresses List */}
                  {!isAddressFormOpen && savedAddresses.length > 0 ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2">
                        {savedAddresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id;
                          return (
                            <div
                              key={addr.id}
                              onClick={() => handleSelectSavedAddress(addr)}
                              className={`p-3.5 rounded-2xl border transition-all cursor-pointer text-left relative ${
                                isSelected
                                  ? 'border-teal-600 dark:border-teal-400 bg-teal-50/60 dark:bg-teal-950/30 ring-2 ring-teal-500/20 shadow-sm'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                      isSelected
                                        ? 'border-teal-600 bg-teal-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                  </div>

                                  <div className="flex items-center gap-1.5">
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                      {addr.type === 'work' ? (
                                        <Briefcase className="w-2.5 h-2.5" />
                                      ) : (
                                        <Home className="w-2.5 h-2.5" />
                                      )}
                                      {addr.type || 'Home'}
                                    </span>
                                    {addr.isDefault && (
                                      <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                        {isHi ? 'मुख्य पता' : 'Default'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEditSavedAddress(addr);
                                  }}
                                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-700 transition-colors"
                                  title="Edit address"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="mt-2 pl-6 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {addr.fullName}
                                  </span>
                                  <span className="text-[11px] text-slate-500 font-medium">
                                    • {addr.phone}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {addr.streetAddress}
                                  {addr.localityLandmark ? `, ${addr.localityLandmark}` : ''}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                                  {addr.city}, {addr.state} - <strong className="text-slate-800 dark:text-slate-200">{addr.pincode}</strong>
                                  {addr.country && addr.country !== 'India' ? ` • ${addr.country}` : ''}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Add new address banner */}
                      <button
                        type="button"
                        onClick={handleOpenAddAddressForm}
                        className="w-full py-2.5 px-3 border border-dashed border-teal-300 dark:border-teal-800/80 rounded-xl text-xs font-bold text-teal-800 dark:text-teal-300 hover:bg-teal-50/50 dark:hover:bg-teal-950/30 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-teal-600" />
                        <span>{isHi ? '+ नया डिलीवरी पता दर्ज करें' : '+ Deliver to a Different Address'}</span>
                      </button>
                    </div>
                  ) : (
                    /* VIEW 2: Address Add / Edit Form */
                    <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-teal-950 dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-teal-600" />
                          {editingAddressId
                            ? (isHi ? 'डिलीवरी पता संपादित करें' : 'Edit Delivery Address')
                            : (isHi ? 'नया डिलीवरी पता जोड़ें' : 'Add New Delivery Address')}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDetectLiveLocation}
                            disabled={isDetectingGPS}
                            className="px-2 py-1 text-[10px] font-bold rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {isDetectingGPS ? (
                              <Loader2 className="w-3 h-3 animate-spin text-teal-600" />
                            ) : (
                              <Navigation className="w-3 h-3 text-teal-600" />
                            )}
                            <span>{isHi ? 'लाइव GPS' : 'Auto GPS'}</span>
                          </button>

                          {savedAddresses.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddressFormOpen(false);
                                setEditingAddressId(null);
                              }}
                              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {isHi ? 'रद्द करें' : 'Cancel'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Address Type Selector */}
                      <div className="flex items-center gap-2">
                        {(['home', 'work', 'other'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setAddressType(t)}
                            className={`px-3 py-1 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer flex items-center gap-1 ${
                              addressType === t
                                ? 'bg-teal-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-slate-300'
                            }`}
                          >
                            {t === 'work' ? <Briefcase className="w-3 h-3" /> : <Home className="w-3 h-3" />}
                            <span>{t}</span>
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                            {isHi ? 'प्राप्तकर्ता का नाम *' : 'Recipient Full Name *'}
                          </label>
                          <input
                            type="text"
                            value={deliveryName}
                            onChange={(e) => setDeliveryName(e.target.value)}
                            placeholder="e.g. Rahul Sharma"
                            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                            {isHi
                              ? (deliveryCountry === 'India' ? 'मोबाइल नंबर (कूरियर SMS) *' : 'अंतर्राष्ट्रीय फ़ोन नंबर *')
                              : (deliveryCountry === 'India' ? 'Mobile Number (Courier SMS) *' : 'Phone Number (with country code) *')}
                          </label>
                          <input
                            type="tel"
                            value={deliveryPhone}
                            onChange={(e) => setDeliveryPhone(e.target.value)}
                            placeholder={deliveryCountry === 'India' ? '10-digit mobile number' : '+1 555 234 5678'}
                            maxLength={deliveryCountry === 'India' ? 14 : 20}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          {isHi ? 'देश / क्षेत्र (Country / Region) *' : 'Country / Region *'}
                        </label>
                        <select
                          value={deliveryCountry}
                          onChange={(e) => setDeliveryCountry(e.target.value)}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                        >
                          <option value="India">India</option>
                          <option value="United States">United States</option>
                          <option value="United Kingdom">United Kingdom</option>
                          <option value="United Arab Emirates">United Arab Emirates</option>
                          <option value="Singapore">Singapore</option>
                          <option value="Canada">Canada</option>
                          <option value="Australia">Australia</option>
                          <option value="Germany">Germany</option>
                          <option value="France">France</option>
                          <option value="Japan">Japan</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          {isHi ? 'मकान/फ्लैट/सड़क/इलाका *' : 'Flat / House No. / Building / Street *'}
                        </label>
                        <input
                          type="text"
                          value={deliveryStreet}
                          onChange={(e) => setDeliveryStreet(e.target.value)}
                          placeholder="e.g. Flat 402, Shanti Heights, Station Road"
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          {isHi ? 'लैंडमार्क / क्षेत्र (वैकल्पिक)' : 'Locality / Landmark (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={deliveryLocality}
                          onChange={(e) => setDeliveryLocality(e.target.value)}
                          placeholder="e.g. Near City Mall or Opposite Post Office"
                          className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                            {isHi ? 'शहर *' : 'City *'}
                          </label>
                          <input
                            type="text"
                            value={deliveryCity}
                            onChange={(e) => setDeliveryCity(e.target.value)}
                            placeholder="City"
                            className="w-full px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                            {isHi ? (deliveryCountry === 'India' ? 'राज्य *' : 'राज्य / प्रांत *') : (deliveryCountry === 'India' ? 'State *' : 'State / Region *')}
                          </label>
                          <input
                            type="text"
                            value={deliveryState}
                            onChange={(e) => setDeliveryState(e.target.value)}
                            placeholder={deliveryCountry === 'India' ? 'State' : 'State / Province'}
                            className="w-full px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                            {isHi ? (deliveryCountry === 'India' ? 'पिन कोड *' : 'पोस्टल / ZIP कोड *') : (deliveryCountry === 'India' ? 'PIN Code *' : 'Postal / ZIP *')}
                          </label>
                          <input
                            type="text"
                            value={deliveryPin}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (deliveryCountry === 'India') {
                                setDeliveryPin(val.replace(/\D/g, '').slice(0, 6));
                              } else {
                                setDeliveryPin(val.replace(/[^A-Za-z0-9\s-]/g, '').slice(0, 12));
                              }
                            }}
                            placeholder={deliveryCountry === 'India' ? '6-digit PIN' : 'SW1A 1AA / 10001'}
                            maxLength={deliveryCountry === 'India' ? 6 : 12}
                            className="w-full px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40 font-mono"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={isDefaultAddress}
                          onChange={(e) => setIsDefaultAddress(e.target.checked)}
                          className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                          {isHi ? 'इस पते को मुख्य डिलीवरी पते के रूप में सुरक्षित करें' : 'Save as default delivery address'}
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Optional Note / Personalization */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      {isHi ? 'कारीगर के लिए विशेष निर्देश (वैकल्पिक - साइज, कस्टम नाम, गिफ्ट नोट)' : 'Personalization or Note to Maker (Optional - Size, Custom Initials, Gift Wrap)'}
                    </label>
                    <input
                      type="text"
                      value={personalizationNote}
                      onChange={(e) => setPersonalizationNote(e.target.value)}
                      placeholder={isHi ? 'उदा: साइज XL, गिफ्ट पैकिंग करें, या नाम "VG" लिखें' : 'e.g. Size Large, please gift wrap, or write initials "VG"'}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </div>
                </div>

                {/* Accurate Transparent Pricing Breakdown Card */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider block">
                      {isHi ? 'मूल्य विवरण (पारदर्शी बिलिंग)' : 'Transparent Price Breakdown'}
                    </span>
                    <CurrencySelectorInline compact />
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{isHi ? 'कलाकृति मूल्य:' : 'Artwork Base Price:'}</span>
                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatPrice(baseArtworkPrice)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{isHi ? 'डिलीवरी चार्ज (सुरक्षित कूरियर):' : 'Insured Delivery Charge:'}</span>
                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatPrice(deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{isHi ? 'प्लेटफ़ॉर्म फीस:' : 'Platform Fee:'}</span>
                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatPrice(platformFee)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{isHi ? 'जीएसटी (5% GST):' : 'GST (5%):'}</span>
                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{formatPrice(gstFee)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-black text-sm text-teal-950 dark:text-white">
                    <span>{isHi ? 'कुल देय राशि (Total Amount):' : 'Total Order Amount:'}</span>
                    <span className="text-teal-800 dark:text-amber-400 text-base tabular-nums">
                      {formatPrice(totalOrderAmount)}
                    </span>
                  </div>
                  {isConverted && (
                    <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1">
                      <span>{isHi ? 'आधिकारिक INR भुगतान राशि:' : 'Official INR Settlement:'}</span>
                      <span className="font-mono font-bold tabular-nums">₹{totalOrderAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                </div>

                {/* Validation Error Banner */}
                {checkoutValidationError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-medium animate-in fade-in">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{checkoutValidationError}</span>
                  </div>
                )}

                {/* Escrow Guarantee Lock Note */}
                <div className="p-3 bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl flex items-center gap-2 text-xs text-amber-900 dark:text-amber-300">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-[11px] font-medium leading-tight">
                    {isHi
                      ? 'आपका पैसा न्वील एस्क्रो में सुरक्षित रहता है। पार्सल प्राप्त कर संतुष्ट होने तक राशि कारीगर को हस्तांतरित नहीं की जाती।'
                      : '100% Nviel Escrow Protection. Your money remains safe and is only released after you inspect and accept the parcel.'}
                  </span>
                </div>
              </div>
            ) : checkoutStep === 'payment' ? (
              /* STEP 2: PAYMENT PLAN & PAYMENT METHOD SELECTION */
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
                {/* Back to Step 1 & Order Summary header */}
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('details')}
                    className="flex items-center gap-1.5 text-xs font-black text-teal-800 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isHi ? 'डिलीवरी पता बदलें' : 'Edit Delivery Address'}</span>
                  </button>
                  <span className="text-[11px] text-slate-500">
                    {deliveryCity}, {deliveryPin}
                  </span>
                </div>

                {/* PAYMENT PLAN SELECTION: TWO OPTIONS */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="block text-xs font-black text-teal-950 dark:text-white uppercase tracking-wider">
                      {isHi ? '1. भुगतान योजना चुनें (Payment Option)' : '1. Choose Payment Option'}
                    </label>
                    <CurrencySelectorInline />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* OPTION 1: PAY FULL ONLINE */}
                    <button
                      type="button"
                      onClick={() => setPaymentPlan('full')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                        paymentPlan === 'full'
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-2 ring-teal-500/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-black text-teal-950 dark:text-white flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-500" />
                          <span>{isHi ? 'पूर्ण भुगतान ऑनलाइन' : 'Pay Full Online'}</span>
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold">
                          100% Escrow
                        </span>
                      </div>
                      <div className="text-base font-black tabular-nums text-teal-900 dark:text-amber-400">
                        {formatPrice(totalOrderAmount)}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {isHi
                          ? '100% राशि अभी ऑनलाइन जमा करें। डिलीवरी और आपकी संतुष्टि के बाद ही कारीगर को भुगतान।'
                          : 'Pay 100% online now. Fully held in Nviel Escrow until delivery is confirmed.'}
                      </p>
                    </button>

                    {/* OPTION 2: 50% ADVANCE ONLINE + 50% ONLINE ON DELIVERY */}
                    <button
                      type="button"
                      onClick={() => setPaymentPlan('partial_50_50')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                        paymentPlan === 'partial_50_50'
                          ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/30 ring-2 ring-amber-500/30'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                          <Lock className="w-4 h-4 text-amber-600" />
                          <span>{isHi ? '50% अग्रिम + 50% डिलीवरी पर' : '50% Adv + 50% on Delivery'}</span>
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-black">
                          Digital COD
                        </span>
                      </div>
                      <div className="text-base font-black tabular-nums text-amber-900 dark:text-amber-400">
                        {formatPrice(advance50Amount)}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          (+ {formatPrice(remaining50Amount)} on delivery)
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80 mt-1 leading-snug font-medium">
                        {isHi
                          ? '50% ऑनलाइन टोकन अभी दें। शेष 50% डिलीवरी के समय ऑनलाइन भरें।'
                          : 'Pay 50% advance online now. Pay remaining 50% strictly online upon arrival.'}
                      </p>
                    </button>
                  </div>

                  {/* Strictly No Cash Policy Callout */}
                  {paymentPlan === 'partial_50_50' && (
                    <div className="p-3 bg-amber-100/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <strong className="font-black">
                          {isHi ? 'कूरियर बॉय को नकद (Cash) नहीं देना है' : 'Strict Policy: No Cash to Delivery Boy'}
                        </strong>
                        <p className="text-[11px] text-amber-900 dark:text-amber-300 leading-relaxed">
                          {isHi
                            ? `पार्सल मिलने पर शेष ${formatPrice(remaining50Amount)} का भुगतान केवल ऑनलाइन (UPI / QR / लिंक) द्वारा ही करना होगा। डिलीवरी एजेंट नकद स्वीकार नहीं कर सकता।`
                            : `When your parcel arrives, you will pay the remaining ${formatPrice(remaining50Amount)} strictly online via digital link/UPI. Delivery couriers are not authorized to collect physical cash.`}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* PAYMENT METHOD SELECTION */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="block text-xs font-black text-teal-950 dark:text-white uppercase tracking-wider">
                    {isHi ? '2. ऑनलाइन भुगतान का माध्यम चुनें' : '2. Select Online Payment Mode'}
                  </label>

                  {/* Mode Tabs */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`py-2 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        paymentMethod === 'upi'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 text-purple-600" />
                      <span>UPI / QR</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`py-2 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        paymentMethod === 'card'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      <span>Debit / Credit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('netbanking')}
                      className={`py-2 px-3 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        paymentMethod === 'netbanking'
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-amber-600" />
                      <span>Netbanking</span>
                    </button>
                  </div>

                  {/* METHOD 1: UPI */}
                  {paymentMethod === 'upi' && (
                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-slate-400">
                          {isHi ? '1-टैप UPI ऐप चुनें' : '1-Tap UPI Payment Apps'}
                        </span>
                        <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold flex items-center gap-1">
                          <Smartphone className="w-3 h-3" />
                          {isHi ? 'ऐप सीधे खुलेगा' : 'Auto-opens UPI App'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { id: 'phonepe', label: 'PhonePe', color: 'text-purple-600', bg: 'hover:border-purple-400' },
                          { id: 'gpay', label: 'Google Pay', color: 'text-blue-600', bg: 'hover:border-blue-400' },
                          { id: 'paytm', label: 'Paytm', color: 'text-sky-600', bg: 'hover:border-sky-400' },
                          { id: 'bhim', label: 'BHIM UPI', color: 'text-emerald-600', bg: 'hover:border-emerald-400' }
                        ].map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={() => handleLaunchUpi(app.id as any)}
                            className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                              selectedUpiApp === app.id
                                ? 'border-teal-600 bg-white dark:bg-slate-800 font-black text-teal-950 dark:text-white shadow-xs ring-1 ring-teal-500/30'
                                : `border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 ${app.bg}`
                            }`}
                          >
                            <span className={`block font-bold text-sm ${app.color}`}>{app.label}</span>
                            <span className="text-[9.5px] text-slate-400 flex items-center gap-1 mt-0.5 font-medium tabular-nums">
                              <span>Pay ₹{payableNowAmount.toLocaleString('en-IN')}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </span>
                          </button>
                        ))}
                      </div>

                      {/* Custom UPI ID Option */}
                      <div className="pt-1">
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          {isHi ? 'या अपनी UPI आईडी दर्ज करें (VPA)' : 'Or Enter Custom UPI ID (VPA)'}
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={customUpiId}
                            onChange={(e) => setCustomUpiId(e.target.value)}
                            placeholder="yourname@okhdfcbank / mobile@upi"
                            className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (customUpiId.trim() && validateUPIId(customUpiId.trim())) {
                                setSelectedUpiApp('custom');
                                handleLaunchUpi('custom');
                              } else {
                                setGatewayError(isHi ? 'कृपया मान्य UPI ID दर्ज करें।' : 'Please enter a valid UPI ID (e.g. mobile@upi).');
                              }
                            }}
                            className="px-3 py-2 bg-teal-800 hover:bg-teal-900 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                          >
                            {isHi ? 'पेमेंट भेजें' : 'Pay via ID'}
                          </button>
                        </div>
                      </div>

                      {/* Dynamic QR Box */}
                      {officialVpa ? (
                        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-3">
                          <div className="w-20 h-20 bg-white p-1 rounded-lg border border-teal-200 dark:border-slate-600 flex items-center justify-center shrink-0">
                            {upiQrDataUrl ? (
                              <img src={upiQrDataUrl} alt="Scannable NVIEL UPI QR Code" className="w-full h-full object-contain rounded" />
                            ) : (
                              <QrCode className="w-12 h-12 text-teal-950" />
                            )}
                          </div>
                          <div className="space-y-1 text-xs flex-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase text-teal-700 dark:text-teal-400">
                                Official Escrow UPI VPA
                              </span>
                              <span className="text-[9.5px] text-slate-500 font-medium">
                                Payee: <strong className="text-slate-800 dark:text-slate-200">{officialPayeeName}</strong>
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <code className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                                {officialVpa}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  copyToClipboard(officialVpa);
                                  setCopiedVpa(true);
                                  setTimeout(() => setCopiedVpa(false), 2000);
                                }}
                                className="text-[11px] text-teal-700 dark:text-teal-400 font-bold flex items-center gap-0.5 hover:underline cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiedVpa ? 'Copied!' : 'Copy'}</span>
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-500">
                              {isHi ? 'किसी भी UPI ऐप से स्कैन करें या ऊपर 1-टैप ऐप चुनें' : 'Scan via any UPI app or tap 1-tap app button above'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200">
                          {isHi ? 'एस्क्रो UPI VPA अभी सर्वर पर कॉन्फ़िगर नहीं है।' : 'Escrow UPI VPA is not configured on this server yet.'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* METHOD 2 & 3: CARDS / NETBANKING (LIVE RAZORPAY GATEWAY ONLY) */}
                  {(paymentMethod === 'card' || paymentMethod === 'netbanking') && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                      {razorpayConfigured ? (
                        <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                          <div className="flex items-center gap-2 font-black text-teal-950 dark:text-white">
                            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {paymentMethod === 'card'
                                ? (isHi ? 'Razorpay सुरक्षित कार्ड चेकआउट तैयार है' : 'Razorpay Secure Card Checkout Ready')
                                : (isHi ? 'Razorpay सुरक्षित नेटबैंकिंग तैयार है' : 'Razorpay Secure NetBanking Checkout Ready')}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isHi
                              ? 'आगे बढ़ने पर आधिकारिक Razorpay 3D-Secure / बैंक पॉपअप खुलेगा।'
                              : 'Proceeding opens the official encrypted Razorpay popup to verify your card or bank debit on the server.'}
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
                          <div className="flex items-center gap-1.5 font-black">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              {isHi ? 'कार्ड / नेटबैंकिंग गेटवे सक्रिय नहीं है' : 'Card & NetBanking Gateway Not Configured'}
                            </span>
                          </div>
                          <p className="text-[11px] leading-relaxed">
                            {isHi
                              ? 'सर्वर पर लाइव Razorpay मर्चेंट कुंजी कॉन्फ़िगर नहीं है। कृपया UPI / QR चुनें और अपने वास्तविक भुगतान का UTR नंबर दर्ज करें।'
                              : 'Live Razorpay merchant keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on this server. Switch to UPI / QR above and confirm with your payment UTR.'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Gateway Error Banner */}
                {gatewayError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-medium animate-in fade-in">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{gatewayError}</span>
                  </div>
                )}

                {/* Security Trust Indicators */}
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>256-Bit SSL Encrypted</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>RBI-Compliant Escrow</span>
                  </div>
                </div>
              </div>
            ) : checkoutStep === 'upi_confirm' ? (
              /* STEP 3A: UPI APP LAUNCHED & REAL VERIFICATION SCREEN */
              <div className="p-6 sm:p-7 space-y-4 overflow-y-auto">
                <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-2xl flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-teal-950 dark:text-teal-200">
                      {isHi ? 'UPI ऐप खोला गया / भुगतान अनुरोध भेजा गया' : 'UPI Payment Request Dispatched'}
                    </h4>
                    <p className="text-xs text-teal-700 dark:text-teal-300">
                      {isHi
                        ? `कृपया अपने UPI ऐप (${selectedUpiApp.toUpperCase()}) में जाकर ₹${payableNowAmount.toLocaleString('en-IN')} (${formatPrice(payableNowAmount)}) का भुगतान पूरा करें।`
                        : `Please approve the ₹${payableNowAmount.toLocaleString('en-IN')}${isConverted ? ` (${formatPrice(payableNowAmount)})` : ''} payment request in your ${selectedUpiApp.toUpperCase()} app.`}
                    </p>
                  </div>
                </div>

                {/* Direct App Re-Open Buttons */}
                <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-center">
                  <span className="text-[10.5px] font-bold text-slate-500 block">
                    {isHi ? 'ऐप अपने आप नहीं खुला? नीचे किसी भी बटन पर क्लिक करें:' : "Didn't open automatically? Tap any app to pay directly:"}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'phonepe', label: 'PhonePe', color: 'bg-purple-600 hover:bg-purple-700' },
                      { id: 'gpay', label: 'Google Pay', color: 'bg-blue-600 hover:bg-blue-700' },
                      { id: 'paytm', label: 'Paytm', color: 'bg-sky-600 hover:bg-sky-700' },
                      { id: 'bhim', label: 'BHIM UPI', color: 'bg-emerald-600 hover:bg-emerald-700' }
                    ].map((app) => (
                      <a
                        key={app.id}
                        href={getUpiDeepLink(app.id as any) || '#'}
                        onClick={() => setSelectedUpiApp(app.id as any)}
                        className={`py-2 px-3 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition-transform active:scale-95 ${app.color}`}
                      >
                        <span>{app.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Dynamic QR Box */}
                {officialVpa && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                    <div className="w-20 h-20 bg-white p-1 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0">
                      {upiQrDataUrl ? (
                        <img src={upiQrDataUrl} alt="Scannable NVIEL UPI QR Code" className="w-full h-full object-contain rounded" />
                      ) : (
                        <QrCode className="w-12 h-12 text-slate-800" />
                      )}
                    </div>
                    <div className="space-y-1 text-xs flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-teal-700 dark:text-teal-400">
                          Official Escrow UPI VPA
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            copyToClipboard(officialVpa);
                            setCopiedVpa(true);
                            setTimeout(() => setCopiedVpa(false), 2000);
                          }}
                          className="text-[10.5px] text-teal-700 dark:text-teal-400 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedVpa ? 'Copied!' : 'Copy VPA'}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="font-mono font-bold text-slate-800 dark:text-slate-200 block text-xs">
                          {officialVpa}
                        </code>
                        <span className="text-[9.5px] text-slate-500 font-medium">(Payee: {officialPayeeName})</span>
                      </div>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        Amount: ₹{payableNowAmount.toLocaleString('en-IN')}{isConverted ? ` (${formatPrice(payableNowAmount)})` : ''} • Ref: Nviel Gallery Escrow
                      </p>
                    </div>
                  </div>
                )}

                {/* 12-Digit UTR Reference Input */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {isHi ? 'UPI रेफरेंस नंबर (12-अंक UTR) *' : 'UPI Transaction Reference / UTR Number (12 Digits)'}
                  </label>
                  <p className="text-[10.5px] text-slate-500">
                    {isHi
                      ? 'भुगतान के बाद अपने UPI ऐप की रसीद से 12 अंकों का UTR नंबर दर्ज करें:'
                      : 'Enter the 12-digit UTR from your UPI payment receipt after paying:'}
                  </p>
                  <input
                    type="text"
                    value={upiUtr}
                    onChange={(e) => setUpiUtr(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                    placeholder="Enter 12-digit UTR (e.g. from UPI receipt)"
                    maxLength={24}
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-mono tracking-wider text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <div className="flex items-center justify-end pt-1">
                    {validateUtrFormat(upiUtr).valid ? (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        Valid UTR ({upiUtr.trim().length} chars)
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-mono">
                        {upiUtr.length}/12 digits (10–24 char UTR required)
                      </span>
                    )}
                  </div>
                </div>

                {gatewayError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-medium">
                    {gatewayError}
                  </div>
                )}
              </div>
            ) : null}

            {/* Modal Bottom Action Bar */}
            {!paymentSuccessOrder && (
              <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0E1A38] flex items-center justify-between gap-3 shrink-0">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-black">
                    {checkoutStep === 'details'
                      ? (isHi ? 'कुल ऑर्डर राशि' : 'Total Order Value')
                      : (isHi ? 'अभी देय राशि' : 'Payable Now')}
                  </span>
                  <div className="text-xl font-black tabular-nums text-teal-950 dark:text-amber-400">
                    {formatPrice(checkoutStep === 'details' ? totalOrderAmount : payableNowAmount)}
                  </div>
                  {isConverted && (
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums block">
                      INR Settlement: ₹{(checkoutStep === 'details' ? totalOrderAmount : payableNowAmount).toLocaleString('en-IN')}
                    </span>
                  )}
                  {checkoutStep !== 'details' && paymentPlan === 'partial_50_50' && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold tabular-nums block">
                      + {formatPrice(remaining50Amount)} on delivery (online)
                    </span>
                  )}
                </div>

                {checkoutStep === 'details' ? (
                  <button
                    onClick={handleProceedToPayment}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black text-xs sm:text-sm shadow-nviel-sm hover:scale-102 active:scale-98 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <span>{isHi ? 'भुगतान विकल्प चुनें' : 'Proceed to Payment Options'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : checkoutStep === 'payment' ? (
                  <button
                    onClick={
                      paymentMethod === 'upi'
                        ? () => handleLaunchUpi()
                        : handleInitiateGatewayPayment
                    }
                    disabled={isProcessingPayment || (paymentMethod !== 'upi' && !razorpayConfigured)}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black text-xs sm:text-sm shadow-nviel-sm hover:scale-102 active:scale-98 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isProcessingPayment ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>{isHi ? 'एस्क्रो सुरक्षित हो रहा है...' : 'Processing Escrow...'}</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-amber-300" />
                        <span>
                          {paymentMethod !== 'upi'
                            ? (razorpayConfigured
                                ? (isHi ? `Razorpay से ₹${payableNowAmount.toLocaleString('en-IN')} भुगतान करें` : `Pay ₹${payableNowAmount.toLocaleString('en-IN')} via Razorpay`)
                                : (isHi ? 'UPI / QR विकल्प चुनें' : 'Select UPI / QR Above'))
                            : (isHi ? `₹${payableNowAmount.toLocaleString('en-IN')} UPI ऐप खोलें` : `Launch UPI App (₹${payableNowAmount.toLocaleString('en-IN')})`)}
                        </span>
                      </>
                    )}
                  </button>
                ) : checkoutStep === 'upi_confirm' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCheckoutStep('payment')}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 cursor-pointer"
                    >
                      {isHi ? 'माध्यम बदलें' : 'Change Method'}
                    </button>
                    <button
                      onClick={() => handleExecuteRealPayment(upiUtr)}
                      disabled={isProcessingPayment || !validateUtrFormat(upiUtr).valid}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black text-xs sm:text-sm shadow-nviel-sm hover:scale-102 active:scale-98 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isProcessingPayment ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>{isHi ? 'सत्यापित हो रहा है...' : 'Verifying & Locking Escrow...'}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-amber-300" />
                          <span>
                            {!validateUtrFormat(upiUtr).valid
                              ? (isHi ? 'मान्य UTR दर्ज करें' : 'Enter 12-Digit UTR to Confirm')
                              : (isHi ? 'भुगतान पूरा हुआ • ऑर्डर कन्फर्म करें' : 'I Have Paid • Confirm Order')}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. CREATOR MODAL: POST ARTWORK / PRODUCT TO ART GALLERY (Only for Creators in Creator Studio) */}
      {/* ==================================================================== */}
      {!isCustomer && showPostArtModal && (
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
                className="w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center text-teal-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handlePostArtworkSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {/* Active Plan Indicator Banner */}
              <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-50 to-teal-50 dark:from-amber-950/30 dark:to-teal-950/30 border border-amber-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-teal-950 dark:text-slate-100">
                        {sellerSub.plan === 'pass_100_days'
                          ? (isHi ? '100-दिवसीय असीमित पास' : '100-Day Unlimited Pass')
                          : sellerSub.plan === 'free_trial'
                          ? (isHi ? '5-दिवसीय निःशुल्क ट्रायल' : '5-Day Free Trial')
                          : (isHi ? 'सक्रिय विक्रेता पास' : 'Active Seller Pass')}
                      </span>
                      <span className="px-2 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
                        {sellerSub.plan === 'pass_100_days'
                          ? (isHi ? 'असीमित पोस्टिंग' : 'Unlimited Posts')
                          : `${sellerSub.trialProductsPosted}/${GALLERY_FREE_TRIAL_MAX_PRODUCTS} ${isHi ? 'उत्पाद' : 'Item'}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {checkPostingEligibility(sellerSub).remainingDays} {isHi ? 'दिन की वैधता शेष' : 'days remaining'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowPostArtModal(false);
                    setPlanNoticeMessage('');
                    setShowSellerPlanModal(true);
                  }}
                  className="text-[11px] font-bold text-teal-700 dark:text-cyan-400 hover:underline cursor-pointer shrink-0"
                >
                  {isHi ? 'योजना बदलें →' : 'Manage / Upgrade →'}
                </button>
              </div>

              <div>
                <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                  {isHi ? 'कलाकृति / उत्पाद का शीर्षक *' : 'Artwork / Product Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={newArtTitle}
                  onChange={(e) => setNewArtTitle(e.target.value)}
                  placeholder="e.g. Hand-painted Royal Peacock Canvas Tote Bag"
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                    {isHi ? 'श्रेणी (Category) *' : 'Category *'}
                  </label>
                  <select
                    value={newArtCategory}
                    onChange={(e) => setNewArtCategory(e.target.value as Version1Category)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  >
                    <option value="Personalized Clothing">Personalized Clothing</option>
                    <option value="Resin Art">Resin Art</option>
                    <option value="Wall Art">Wall Art</option>
                    <option value="Sketches">Sketches</option>
                    <option value="Personalized Phone Cases">Personalized Phone Cases</option>
                    <option value="Leather Bags & Goods">Leather Bags & Goods</option>
                    <option value="Handmade Crafts">Handmade Crafts</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                    {isHi ? 'कीमत (₹ INR) *' : 'Price (₹ INR) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    step="50"
                    value={newArtPrice}
                    onChange={(e) => setNewArtPrice(e.target.value)}
                    placeholder="1500"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>

              {/* Photo Upload / URL */}
              <div className="space-y-2">
                <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300">
                  {isHi ? 'कलाकृति की वास्तविक फोटो *' : 'Artwork Photo *'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label className="px-3.5 py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isUploadingPhoto ? (isHi ? 'अपलोड हो रहा है...' : 'Uploading...') : (isHi ? 'डिवाइस से फोटो चुनें' : 'Upload Photo')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleArtPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    required
                    value={newArtImageUrl}
                    onChange={(e) => setNewArtImageUrl(e.target.value)}
                    placeholder={isHi ? 'या फोटो का सीधा वेब URL दर्ज करें (https://...)' : 'Or paste image URL (https://...)'}
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                {newArtImageUrl && (
                  <div className="mt-2 h-32 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={newArtImageUrl} alt="preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              {/* Description & Story */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                  {isHi ? 'शिल्पकला विवरण व कहानी *' : 'Craftsmanship Story & Specifications *'}
                </label>
                <textarea
                  rows={2}
                  value={newArtDescription}
                  onChange={(e) => setNewArtDescription(e.target.value)}
                  placeholder={isHi ? 'यह कलाकृति कैसे बनाई गई, क्या विशेषताएं हैं...' : 'Describe how it is made, unique finish, texture, and care instructions...'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                    {isHi ? 'सामग्री (कॉमा से अलग करें)' : 'Materials Used'}
                  </label>
                  <input
                    type="text"
                    value={newArtMaterials}
                    onChange={(e) => setNewArtMaterials(e.target.value)}
                    placeholder="e.g. Teak Wood, Non-toxic Resin"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-950 dark:text-slate-300 mb-1">
                    {isHi ? 'डिलीवरी समय (दिन)' : 'Delivery / Crafting Days'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={newArtDays}
                    onChange={(e) => setNewArtDays(e.target.value)}
                    placeholder="4"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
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
      {/* ==================================================================== */}
      {/* 4. GALLERY SELLER PLAN & SUBSCRIPTION MODAL (₹1000 / 100 Days / Free Trial) (Only for Creators in Creator Studio) */}
      {/* ==================================================================== */}
      {!isCustomer && showSellerPlanModal && (
        <GallerySellerPlanModal
          isOpen={showSellerPlanModal}
          onClose={() => setShowSellerPlanModal(false)}
          currentUser={currentUser}
          noticeMessage={planNoticeMessage}
          onPlanActivated={(sub) => {
            setSellerSub(sub);
          }}
          onProceedToPost={() => {
            setShowPostArtModal(true);
          }}
        />
      )}
    </div>
  );
};
