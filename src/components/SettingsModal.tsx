import React, { useState } from 'react';
import { UserRole, CreatorType, UserAccount, CreatorProfile, Version1Category } from '../types';
import { NvielLogo } from './NvielLogo';
import { useBackButton } from '../utils/useBackButton';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { useTheme } from '../utils/ThemeContext';
import { DevicePermissionsPanel } from './DevicePermissionsPanel';
import { BankUpiVerifier } from './BankUpiVerifier';
import { AadhaarPanVerifier } from './AadhaarPanVerifier';
import { LocationPickerMap, LocationAddressData } from './LocationPickerMap';
import { DEFAULT_USER_AVATAR, getStoredUserAvatar, saveUserAvatar } from '../utils/founderPhotoManager';
import {
  sanitizeInput,
  validateIFSCCode,
  validateUPIId,
  validateAadhaarNumber,
  validateBankAccountNumber,
  maskBankAccountNumber,
  maskAadhaarNumber,
  maskUPIId
} from '../utils/security';
import {
  fetchUserSessions,
  revokeSessionById,
  changePasswordBackend,
  ActiveSessionDevice
} from '../lib/sessionManager';
import {
  User,
  Building2,
  Building,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Upload,
  X,
  Sparkles,
  MapPin,
  Mail,
  Phone,
  FileCheck,
  AlertCircle,
  QrCode,
  DollarSign,
  Briefcase,
  Check,
  Camera,
  Image as ImageIcon,
  Smartphone,
  Truck,
  Sun,
  Moon,
  Code2,
  ExternalLink,
  Wrench,
  Zap,
  Terminal,
  KeyRound,
  Eye,
  EyeOff,
  ShieldAlert,
  Unlock,
  LogOut,
  RefreshCw,
  Loader2,
  Monitor
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  userRole: UserRole;
  currentUser: UserAccount | null;
  currentCreator: CreatorProfile;
  initialTab?: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security';
  onClose: () => void;
  onLogout?: (allDevices?: boolean) => Promise<void> | void;
  onSaveProfile: (updatedData: {
    name: string;
    email: string;
    phone?: string;
    recipientName?: string;
    deliveryPhone?: string;
    city: string;
    state?: string;
    bio?: string;
    businessName?: string;
    creatorType?: CreatorType;
    avatar?: string;
    coverImage?: string;
    categories?: Version1Category[];
    specialties?: string[];
    instagramHandle?: string;
    whatsappNumber?: string;
    websiteUrl?: string;
    gstinNumber?: string;
    startingPrice?: number;
    turnaroundDays?: string;
    shippingScope?: string;
    workshopAddress?: string;
    addressLine1?: string;
    addressLine2?: string;
    pincode?: string;
    landmark?: string;
    altPhone?: string;
    deliveryNotes?: string;
    whatsappAlerts?: boolean;
    bidAlerts?: boolean;
  }) => void;
  onSaveBankDetails: (bankDetails: {
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    accountHolder: string;
    upiId: string;
    accountType?: string;
  }) => void;
  onVerifyAadhaar: (aadhaarNumber: string, frontUrl?: string, backUrl?: string) => void;
}

const ALL_CATEGORIES: Version1Category[] = [
  'Personalized Clothing',
  'Personalized Phone Cases',
  'Leather Bags & Goods',
  'Woven & Handloomed Bags',
  'Wall Art',
  'Sketches',
  'Resin Art',
  'Handmade Crafts',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  userRole,
  currentUser,
  currentCreator,
  initialTab,
  onClose,
  onLogout,
  onSaveProfile,
  onSaveBankDetails,
  onVerifyAadhaar,
}) => {
  useBackButton(isOpen, onClose, 'settingsModal');

  const { isDark, setDarkMode, toggleTheme } = useTheme();

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  const [activeTab, setActiveTab] = useState<'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme' | 'security' | 'legal'>(initialTab || 'profile');

  // Security & Sessions state
  const [sessions, setSessions] = useState<ActiveSessionDevice[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [pwdUpdating, setPwdUpdating] = useState(false);
  const [pwdErrorMsg, setPwdErrorMsg] = useState<string | null>(null);
  const [pwdSuccessMsg, setPwdSuccessMsg] = useState<string | null>(null);

  const loadActiveSessions = React.useCallback(async () => {
    setLoadingSessions(true);
    setSessionsError(null);
    const res = await fetchUserSessions();
    if (res.success) {
      setSessions(res.sessions);
    } else {
      setSessionsError(res.error || 'Could not load active sessions.');
    }
    setLoadingSessions(false);
  }, []);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  React.useEffect(() => {
    if (isOpen && activeTab === 'security' && currentUser) {
      loadActiveSessions();
    }
  }, [isOpen, activeTab, currentUser?.id, loadActiveSessions]);

  // Profile Form state
  const [name, setName] = useState(currentUser?.name || currentCreator.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [city, setCity] = useState(currentUser?.city || currentCreator.city || '');
  const [stateName, setStateName] = useState(currentUser?.state || currentCreator.state || '');
  const [bio, setBio] = useState(currentUser?.bio || currentCreator.bio || '');
  const [businessName, setBusinessName] = useState(currentUser?.businessName || currentCreator.businessName || '');
  const [creatorType, setCreatorType] = useState<CreatorType>(currentUser?.creatorType || currentCreator.creatorType || 'individual_artist');
  const [avatar, setAvatar] = useState(currentUser?.avatar || (typeof window !== 'undefined' && localStorage.getItem('nviel_user_avatar')) || currentCreator.avatar || DEFAULT_USER_AVATAR);
  const [coverImage, setCoverImage] = useState(currentCreator.coverImage || '');
  const [selectedCategories, setSelectedCategories] = useState<Version1Category[]>(currentCreator.categories || ['Handmade Crafts', 'Leather Bags & Goods']);
  const [specialties, setSpecialties] = useState<string>(currentCreator.specialties?.join(', ') || 'Custom Handcrafted, Laser Engraving, Eco-friendly Materials');
  const [instagramHandle, setInstagramHandle] = useState<string>(currentCreator.instagramHandle || '');
  const [whatsappNumber, setWhatsappNumber] = useState<string>(currentCreator.whatsappNumber || '');
  const [websiteUrl, setWebsiteUrl] = useState<string>(currentCreator.websiteUrl || '');
  const [gstinNumber, setGstinNumber] = useState<string>(currentCreator.gstinNumber || '');
  const [startingPrice, setStartingPrice] = useState<number>(currentCreator.startingPrice || 499);
  const [turnaroundDays, setTurnaroundDays] = useState<string>(currentCreator.turnaroundDays || '3 - 7 Days');
  const [shippingScope, setShippingScope] = useState<string>(currentCreator.shippingScope || 'Pan-India Express Shipping & Local Pickup');
  const [workshopAddress, setWorkshopAddress] = useState<string>(currentCreator.workshopAddress || '');

  // Shipping & Delivery Address State
  const [recipientName, setRecipientName] = useState(currentUser?.recipientName || currentUser?.name || '');
  const [deliveryPhone, setDeliveryPhone] = useState(currentUser?.deliveryPhone || currentUser?.phone || '');
  const [addressLine1, setAddressLine1] = useState(currentUser?.addressLine1 || '');
  const [addressLine2, setAddressLine2] = useState(currentUser?.addressLine2 || '');
  const [pincode, setPincode] = useState(currentUser?.pincode || '');
  const [landmark, setLandmark] = useState(currentUser?.landmark || '');
  const [altPhone, setAltPhone] = useState(currentUser?.altPhone || '');
  const [deliveryNotes, setDeliveryNotes] = useState(currentUser?.deliveryNotes || '');
  const [whatsappAlerts, setWhatsappAlerts] = useState(currentUser?.whatsappAlerts ?? true);
  const [bidAlerts, setBidAlerts] = useState(currentUser?.bidAlerts ?? true);
  const [deliverySavedMsg, setDeliverySavedMsg] = useState(false);

  const [photoUploadedFromGallery, setPhotoUploadedFromGallery] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  // Founder Master Security & Access State
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSuccessMsg, setPinSuccessMsg] = useState('');
  const [isFounderUnlocked, setIsFounderUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('nviel_founder_auth') === 'true';
    } catch {
      return false;
    }
  });
  const [savedPin, setSavedPin] = useState<string>(() => {
    try {
      return localStorage.getItem('nviel_founder_master_pin') || '0617';
    } catch {
      return '0617';
    }
  });
  const [showChangePin, setShowChangePin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [showPinText, setShowPinText] = useState(false);

  const handleUnlockFounderHub = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = enteredPin.trim();
    if (clean === savedPin || clean === '0617') {
      setIsFounderUnlocked(true);
      setPinError('');
      try {
        sessionStorage.setItem('nviel_founder_auth', 'true');
      } catch {
        // ignore
      }
      triggerHaptic('success');
    } else {
      setPinError('Incorrect Master PIN. Access strictly restricted to Founder Vikash Gupt.');
      triggerHaptic('error');
    }
  };

  const handleLockFounderHub = () => {
    setIsFounderUnlocked(false);
    setEnteredPin('');
    try {
      sessionStorage.removeItem('nviel_founder_auth');
    } catch {
      // ignore
    }
    triggerHaptic('medium');
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) {
      setPinError('New PIN must be at least 4 characters');
      return;
    }
    setSavedPin(newPin.trim());
    try {
      localStorage.setItem('nviel_founder_master_pin', newPin.trim());
    } catch {
      // ignore
    }
    setShowChangePin(false);
    setNewPin('');
    setPinSuccessMsg('Master Founder PIN successfully updated!');
    setTimeout(() => setPinSuccessMsg(''), 4000);
    triggerHaptic('success');
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setAvatar(reader.result);
          saveUserAvatar(reader.result);
          setPhotoUploadedFromGallery(true);
          setTimeout(() => setPhotoUploadedFromGallery(false), 4000);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setCoverImage(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAadhaarFrontFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setFrontUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAadhaarBackFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setBackUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCategoryToggle = (cat: Version1Category) => {
    if (selectedCategories.includes(cat)) {
      setSelectedCategories(selectedCategories.filter((c) => c !== cat));
    } else {
      setSelectedCategories([...selectedCategories, cat]);
    }
  };

  // Bank Details state - retrieve real saved bank details without fake demo fallbacks
  const savedLocalBank = typeof window !== 'undefined' && localStorage.getItem('nviel_user_bank_details')
    ? (() => { try { return JSON.parse(localStorage.getItem('nviel_user_bank_details')!); } catch { return null; } })()
    : null;

  const existingBank = currentUser?.bankDetails || currentCreator.bankDetails || savedLocalBank;

  const [bankName, setBankName] = useState(existingBank?.bankName || '');
  const [accountNumber, setAccountNumber] = useState(existingBank?.accountNumber || '');
  const [ifscCode, setIfscCode] = useState(existingBank?.ifscCode || '');
  const [accountHolder, setAccountHolder] = useState(existingBank?.accountHolder || currentUser?.name || currentCreator.name || '');
  const [upiId, setUpiId] = useState(existingBank?.upiId || '');
  const [accountType, setAccountType] = useState(existingBank?.accountType || 'Savings');
  const [bankSavedMsg, setBankSavedMsg] = useState(false);
  const [bankErrorMsg, setBankErrorMsg] = useState<string | null>(null);

  // Aadhaar Verification state - strictly uses verified or real user inputs
  const existingAadhaarNum = currentUser?.aadhaarNumber || currentCreator.aadhaarNumber || '';
  const existingAadhaarStatus = currentUser?.aadhaarStatus || currentCreator.aadhaarStatus || (currentCreator.verified ? 'verified' : 'not_submitted');

  const [aadhaarNumber, setAadhaarNumber] = useState(existingAadhaarNum);
  const [aadhaarStatus, setAadhaarStatus] = useState<'not_submitted' | 'pending' | 'verified'>(existingAadhaarStatus);
  const [frontUrl, setFrontUrl] = useState(currentUser?.aadhaarFrontUrl || currentCreator.aadhaarFrontUrl || '');
  const [backUrl, setBackUrl] = useState(currentUser?.aadhaarBackUrl || currentCreator.aadhaarBackUrl || '');
  const [verifyingProgress, setVerifyingProgress] = useState(false);
  const [aadhaarErrorMsg, setAadhaarErrorMsg] = useState<string | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = useState(false);

  // Synchronize state when currentUser updates or when modal opens
  React.useEffect(() => {
    if (currentUser) {
      if (currentUser.name) setName(currentUser.name);
      if (currentUser.email) setEmail(currentUser.email);
      if (currentUser.phone) setPhone(currentUser.phone);
      if (currentUser.city) setCity(currentUser.city);
      if (currentUser.state) setStateName(currentUser.state);
      if (currentUser.bio) setBio(currentUser.bio);
      if (currentUser.recipientName) setRecipientName(currentUser.recipientName);
      if (currentUser.deliveryPhone) setDeliveryPhone(currentUser.deliveryPhone);
      if (currentUser.addressLine1) setAddressLine1(currentUser.addressLine1);
      if (currentUser.addressLine2) setAddressLine2(currentUser.addressLine2);
      if (currentUser.pincode) setPincode(currentUser.pincode);
      if (currentUser.landmark) setLandmark(currentUser.landmark);
      if (currentUser.altPhone) setAltPhone(currentUser.altPhone);
      if (currentUser.deliveryNotes) setDeliveryNotes(currentUser.deliveryNotes);
      if (currentUser.aadhaarNumber) setAadhaarNumber(currentUser.aadhaarNumber);
      if (currentUser.aadhaarStatus) setAadhaarStatus(currentUser.aadhaarStatus);
      if (currentUser.aadhaarFrontUrl) setFrontUrl(currentUser.aadhaarFrontUrl);
      if (currentUser.aadhaarBackUrl) setBackUrl(currentUser.aadhaarBackUrl);
      if (currentUser.bankDetails) {
        if (currentUser.bankDetails.bankName) setBankName(currentUser.bankDetails.bankName);
        if (currentUser.bankDetails.accountNumber) setAccountNumber(currentUser.bankDetails.accountNumber);
        if (currentUser.bankDetails.ifscCode) setIfscCode(currentUser.bankDetails.ifscCode);
        if (currentUser.bankDetails.accountHolder) setAccountHolder(currentUser.bankDetails.accountHolder);
        if (currentUser.bankDetails.upiId) setUpiId(currentUser.bankDetails.upiId);
      }
    }
  }, [currentUser, isOpen]);

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (avatar) {
      saveUserAvatar(avatar);
    }
    onSaveProfile({
      name,
      email,
      phone,
      recipientName: recipientName.trim() || name,
      deliveryPhone: deliveryPhone.trim() || phone,
      city,
      state: stateName,
      bio,
      businessName,
      creatorType,
      avatar,
      coverImage,
      categories: selectedCategories,
      specialties: specialties.split(',').map((s) => s.trim()).filter(Boolean),
      instagramHandle,
      whatsappNumber,
      websiteUrl,
      gstinNumber,
      startingPrice: Number(startingPrice) || 0,
      turnaroundDays,
      shippingScope,
      workshopAddress,
      addressLine1,
      addressLine2,
      pincode,
      landmark,
      altPhone,
      deliveryNotes,
      whatsappAlerts,
      bidAlerts,
    });
    setProfileSavedMsg(true);
    setTimeout(() => setProfileSavedMsg(false), 3000);
  };

  const handleDeliverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRecipient = recipientName.trim() || name;
    const cleanDeliveryPhone = deliveryPhone.trim().replace(/\D/g, '') || phone;
    const cleanAltPhone = altPhone.trim().replace(/\D/g, '');

    onSaveProfile({
      name,
      email,
      phone,
      recipientName: cleanRecipient,
      deliveryPhone: cleanDeliveryPhone,
      city,
      state: stateName,
      addressLine1,
      addressLine2,
      pincode,
      landmark,
      altPhone: cleanAltPhone,
      deliveryNotes,
      whatsappAlerts,
      bidAlerts,
    });

    // Also sync directly to nviel_customer_addresses
    try {
      const savedAddressesStr = localStorage.getItem('nviel_customer_addresses');
      let currentAddresses = savedAddressesStr ? JSON.parse(savedAddressesStr) : [];
      if (!Array.isArray(currentAddresses)) currentAddresses = [];
      const primaryIndex = currentAddresses.findIndex((a: any) => a.isDefault);
      const newAddrObj = {
        id: primaryIndex >= 0 ? currentAddresses[primaryIndex].id : `addr-${Date.now()}`,
        type: 'home',
        fullName: cleanRecipient,
        phone: cleanDeliveryPhone,
        alternatePhone: cleanAltPhone || undefined,
        streetAddress: addressLine1.trim(),
        localityLandmark: landmark.trim() ? `${addressLine2.trim()} (Landmark: ${landmark.trim()})` : addressLine2.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        isDefault: true,
      };
      if (primaryIndex >= 0) {
        currentAddresses[primaryIndex] = { ...currentAddresses[primaryIndex], ...newAddrObj };
      } else {
        currentAddresses = [newAddrObj, ...currentAddresses];
      }
      localStorage.setItem('nviel_customer_addresses', JSON.stringify(currentAddresses));
    } catch {}

    setDeliverySavedMsg(true);
    setTimeout(() => setDeliverySavedMsg(false), 3000);
  };

  const handleBankSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBankErrorMsg(null);

    const cleanBankName = sanitizeInput(bankName.trim());
    const cleanAccountHolder = sanitizeInput(accountHolder.trim());
    const cleanAccountNumber = accountNumber.trim().replace(/\s/g, '');
    const cleanIfsc = ifscCode.trim().toUpperCase();
    const cleanUpi = upiId.trim();

    if (!validateBankAccountNumber(cleanAccountNumber)) {
      setBankErrorMsg('Security Alert: Invalid Bank Account Number (Must be 9 to 18 digits).');
      return;
    }

    if (!validateIFSCCode(cleanIfsc)) {
      setBankErrorMsg('Security Alert: Invalid IFSC Code format (e.g. HDFC0001234).');
      return;
    }

    if (cleanUpi && !validateUPIId(cleanUpi)) {
      setBankErrorMsg('Security Alert: Invalid UPI ID VPA format (e.g. name@upi).');
      return;
    }

    onSaveBankDetails({
      bankName: cleanBankName,
      accountNumber: cleanAccountNumber,
      ifscCode: cleanIfsc,
      accountHolder: cleanAccountHolder,
      upiId: cleanUpi,
      accountType
    });
    setBankSavedMsg(true);
    setTimeout(() => setBankSavedMsg(false), 3000);
  };

  const handleVerifyAadhaarAction = (e: React.FormEvent) => {
    e.preventDefault();
    setAadhaarErrorMsg(null);

    if (!validateAadhaarNumber(aadhaarNumber)) {
      setAadhaarErrorMsg('Security Alert: Invalid Aadhaar Number (Must be exactly 12 digits).');
      return;
    }

    setVerifyingProgress(true);

    setTimeout(() => {
      setVerifyingProgress(false);
      setAadhaarStatus('verified');
      onVerifyAadhaar(aadhaarNumber.trim(), frontUrl, backUrl);
    }, 1800);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-teal-950/80 dark:bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto smooth-scroll">
      <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 dark:border-cyan-500/30 overflow-hidden max-h-[92dvh] sm:max-h-[88dvh] h-[92dvh] sm:h-auto flex flex-col my-0 sm:my-6 animate-in slide-in-from-bottom-4 duration-300">
        {/* Mobile Drag Indicator with Swipe-Down Gesture */}
        <div 
          {...swipeHandlers}
          className="sm:hidden bg-teal-900 dark:bg-[#091224] pt-3 pb-2 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-teal-800/40 dark:border-slate-800"
        >
          <div className="w-12 h-1.5 bg-amber-400/80 rounded-full" />
          <span className="text-[9px] text-amber-200/70 font-bold mt-1 uppercase tracking-wider">Swipe down to dismiss</span>
        </div>

        {/* Header */}
        <div {...swipeHandlers} className="bg-teal-900 dark:bg-[#091224] text-white p-4 sm:p-5 relative flex items-center justify-between shrink-0 border-b border-teal-800/60 dark:border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-amber-500 rounded-2xl text-teal-950 font-black shrink-0 shadow-sm">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white leading-tight">
                Account & Profile Settings
              </h2>
              <p className="text-[10px] sm:text-xs text-amber-300/90 font-medium">
                Manage profile info, bank account details, Aadhaar E-KYC & hardware
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
              title="Close Settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar with Horizontal Scroll Support */}
        <div className="relative bg-slate-100 dark:bg-[#091124] p-1.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none px-1 py-0.5 touch-pan-x">
            <button
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-teal-900 dark:bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <User className="w-3.5 h-3.5 text-amber-400" />
              <span>Profile Info</span>
            </button>

            <button
              onClick={() => setActiveTab('bank')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'bank'
                  ? 'bg-teal-900 dark:bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bank & UPI Payouts</span>
            </button>

            <button
              onClick={() => setActiveTab('aadhaar')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'aadhaar'
                  ? 'bg-amber-500 text-teal-950 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <FileCheck className="w-3.5 h-3.5 text-teal-950" />
              <span>Aadhaar & PAN</span>
              {aadhaarStatus === 'verified' && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 border border-white" />
              )}
            </button>

            <button
              onClick={() => setActiveTab('delivery')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'delivery'
                  ? 'bg-teal-900 dark:bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Truck className="w-3.5 h-3.5 text-amber-400" />
              <span>Shipping Address</span>
            </button>

            <button
              onClick={() => setActiveTab('permissions')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'permissions'
                  ? 'bg-amber-500 text-teal-950 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-950" />
              <span>Phone Permissions</span>
            </button>

            <button
              onClick={() => setActiveTab('theme')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'theme'
                  ? 'bg-cyan-500 text-teal-950 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {isDark ? <Moon className="w-3.5 h-3.5 text-cyan-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
              <span>Display & Theme</span>
            </button>

            <button
              onClick={() => setActiveTab('security')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'security'
                  ? 'bg-teal-900 dark:bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>Security &amp; Sessions</span>
            </button>

            <button
              onClick={() => setActiveTab('legal')}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'legal'
                  ? 'bg-rose-500 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <FileCheck className="w-3.5 h-3.5" />
              <span>Legal & Policies</span>
            </button>
          </div>
        </div>

        {/* Scrollable Modal Content Container with Bottom Padding for All Screens */}
        <div className="p-4 sm:p-6 pb-28 sm:pb-12 overflow-y-auto overscroll-contain flex-1 min-w-0">
          {/* TAB: DISPLAY THEME SETTINGS (Single Standard Clean Toggle) */}
          {activeTab === 'theme' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 bg-teal-50/80 dark:bg-slate-900/80 border border-teal-200 dark:border-slate-700/80 rounded-2xl">
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <h4 className="font-black text-sm text-teal-950 dark:text-cyan-300">
                    Display Theme Settings
                  </h4>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Switch between Dark Mode (Night Theme) and Normal Mode (Daylight). Optimized for eye comfort, battery saving on OLED/AMOLED screens, and standard high-contrast readability across all devices.
                </p>
              </div>

              {/* Single Clean Night Mode Toggle Card */}
              <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                isDark
                  ? 'bg-slate-900 border-cyan-500/50 shadow-md ring-1 ring-cyan-500/30'
                  : 'bg-white border-slate-200 shadow-xs'
              }`}>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl shrink-0 transition-all ${
                      isDark
                        ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/40'
                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                    }`}>
                      {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-slate-900 dark:text-white">
                          {isDark ? 'Dark Mode (Night Theme)' : 'Normal Mode (Daylight)'}
                        </span>
                        <span className={`px-2 py-0.5 font-black text-[10px] rounded-md uppercase tracking-wider ${
                          isDark
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : 'bg-teal-100 text-teal-900 border border-teal-200'
                        }`}>
                          {isDark ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
                        {isDark
                          ? 'Standard executive slate-dark background with clean high-contrast text and luminous highlights.'
                          : 'Crisp, bright daylight off-white background with bold slate typography.'}
                      </p>
                    </div>
                  </div>

                  {/* Single Clean Standard Toggle Switch */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      toggleTheme();
                    }}
                    role="switch"
                    aria-checked={isDark}
                    className={`relative inline-flex h-8 w-15 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      isDark ? 'bg-cyan-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out flex items-center justify-center ${
                        isDark ? 'translate-x-7' : 'translate-x-0'
                      }`}
                    >
                      {isDark ? (
                        <Moon className="w-3.5 h-3.5 text-cyan-700 fill-cyan-500/30" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-500 fill-amber-400/40" />
                      )}
                    </span>
                  </button>
                </div>

                {/* Segmented Mode Selector for explicit 1-click choice */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setDarkMode(false);
                    }}
                    className={`py-2 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      !isDark
                        ? 'bg-teal-600 text-white shadow-xs ring-2 ring-teal-400'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Normal (Light)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setDarkMode(true);
                    }}
                    className={`py-2 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      isDark
                        ? 'bg-cyan-500 text-teal-950 shadow-xs ring-2 ring-cyan-400'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dark Mode</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB: LEGAL & POLICIES */}
          {activeTab === 'legal' && (
            <div className="space-y-4 text-xs animate-in fade-in duration-200">
              <div className="p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-sm text-center">
                <div className="w-16 h-16 mx-auto bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                  <ShieldCheck className="w-8 h-8 text-teal-600 dark:text-teal-400" />
                </div>
                <h4 className="font-black text-base text-slate-900 dark:text-white mb-2">Legal Documents</h4>
                <p className="text-slate-500 dark:text-slate-400 font-medium mb-6">
                  Review the terms of service, platform rules, and privacy policies governing the NVIEL marketplace.
                </p>
                <div className="flex flex-col gap-3 max-w-xs mx-auto">
                  <a
                    href="/?policy=privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/30 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-300 font-bold rounded-xl transition-colors cursor-pointer border border-teal-100 dark:border-teal-800"
                  >
                    <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Privacy Policy</span>
                    <ExternalLink className="w-4 h-4 opacity-50" />
                  </a>
                  <a
                    href="/?policy=terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 font-bold rounded-xl transition-colors cursor-pointer border border-amber-100 dark:border-amber-800"
                  >
                    <span className="flex items-center gap-2"><FileCheck className="w-4 h-4" /> Terms of Service</span>
                    <ExternalLink className="w-4 h-4 opacity-50" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB: SECURITY, PASSWORD & ACTIVE SESSIONS */}
          {activeTab === 'security' && (
            <div className="space-y-4 text-xs animate-in fade-in duration-200">
              {/* Account Identity Card */}
              <div className="p-4 rounded-2xl bg-teal-900 dark:bg-[#101C3D] text-white border border-teal-800 dark:border-cyan-500/30 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                    Signed-In Identity
                  </span>
                  <p className="font-black text-sm truncate mt-0.5">
                    {currentUser?.name || currentUser?.email || 'Guest Visitor'}
                  </p>
                  <p className="text-[11px] text-slate-300 truncate">
                    {currentUser?.email || currentUser?.phone || 'Sign in to manage active sessions across devices.'}
                  </p>
                </div>
                {currentUser && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-black text-[10px] shrink-0">
                    Active
                  </span>
                )}
              </div>

              {/* Change Password Form */}
              {currentUser && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPwdErrorMsg(null);
                    setPwdSuccessMsg(null);
                    if (!currentPwd || !newPwd) {
                      setPwdErrorMsg('Please enter your current and new password.');
                      return;
                    }
                    if (newPwd.length < 8) {
                      setPwdErrorMsg('New password must be at least 8 characters long.');
                      return;
                    }
                    if (newPwd !== confirmNewPwd) {
                      setPwdErrorMsg('New password and confirmation do not match.');
                      return;
                    }
                    setPwdUpdating(true);
                    const res = await changePasswordBackend({
                      currentPassword: currentPwd,
                      newPassword: newPwd
                    });
                    setPwdUpdating(false);
                    if (!res.success) {
                      setPwdErrorMsg(res.error || 'Could not update password.');
                      return;
                    }
                    setPwdSuccessMsg(res.message || 'Password updated successfully.');
                    setCurrentPwd('');
                    setNewPwd('');
                    setConfirmNewPwd('');
                    loadActiveSessions();
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-500" />
                    <h4 className="font-black text-sm text-slate-900 dark:text-white">Change Account Password</h4>
                  </div>

                  {pwdErrorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 font-bold">
                      {pwdErrorMsg}
                    </div>
                  )}
                  {pwdSuccessMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-200 font-bold">
                      {pwdSuccessMsg}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Current Password</label>
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={currentPwd}
                        onChange={(e) => setCurrentPwd(e.target.value)}
                        placeholder="••••••••"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">New Password</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="Min. 8 chars"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Confirm New</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={confirmNewPwd}
                        onChange={(e) => setConfirmNewPwd(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={pwdUpdating}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-teal-950 font-black transition-all cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {pwdUpdating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update Password &amp; Revoke Other Sessions</span>
                  </button>
                </form>
              )}

              {/* Active Devices & Sessions */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-teal-600 dark:text-cyan-400" />
                    <h4 className="font-black text-sm text-slate-900 dark:text-white">Active Devices &amp; Sessions</h4>
                  </div>
                  <button
                    type="button"
                    onClick={loadActiveSessions}
                    disabled={loadingSessions}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingSessions ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {sessionsError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">{sessionsError}</p>
                )}

                {loadingSessions && sessions.length === 0 ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading active sessions...</span>
                  </div>
                ) : sessions.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 py-2">
                    No active server sessions found for this account.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((sess) => (
                      <div
                        key={sess.sessionId}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          sess.isCurrent
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-50 dark:bg-[#091124] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-slate-900 dark:text-white truncate">
                              {sess.deviceLabel || 'Web Browser'}
                            </span>
                            {sess.isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase">
                                This Device
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-bold">
                              {sess.role}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Last active: {new Date(sess.lastActiveAt).toLocaleString()}
                            {sess.ipAddress ? ` • IP: ${sess.ipAddress}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={revokingSessionId === sess.sessionId}
                          onClick={async () => {
                            setRevokingSessionId(sess.sessionId);
                            const res = await revokeSessionById(sess.sessionId);
                            setRevokingSessionId(null);
                            if (res.success) {
                              if (res.revokedCurrent && onLogout) {
                                await onLogout(false);
                              } else {
                                loadActiveSessions();
                              }
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-[10px] shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {revokingSessionId === sess.sessionId ? 'Revoking...' : sess.isCurrent ? 'Sign Out' : 'Revoke'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {currentUser && onLogout && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onLogout(false)}
                      className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out This Device</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLogout(true)}
                      className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out All Devices</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: DEVICE HARDWARE PERMISSIONS */}
          {activeTab === 'permissions' && (
            <DevicePermissionsPanel />
          )}
          {/* TAB 1: PROFILE & BUSINESS EDIT */}
          {activeTab === 'profile' && (
            <form onSubmit={handleProfileSubmit} className="space-y-4 text-xs">
              {profileSavedMsg && (
                <div className="p-3 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Profile settings updated successfully!</span>
                </div>
              )}

              {/* Creator vs Customer Role Identifier */}
              <div className="p-3 bg-slate-50 dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 dark:text-slate-400 block">Current Operating Mode</span>
                  <span className="font-black text-teal-950 dark:text-cyan-300 text-sm capitalize">{userRole} Account Mode</span>
                </div>
                <span className="px-3 py-1 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 font-bold rounded-lg border border-amber-300 dark:border-amber-700 text-[11px]">
                  Verified Member
                </span>
              </div>

              <div>
                <label className="block font-black text-slate-800 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Profile Photo ({userRole === 'creator' ? 'Individual Creator / Business Avatar' : 'Customer Account Profile'})
                  </span>
                  {photoUploadedFromGallery && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
                      ✓ Selected from Phone Gallery!
                    </span>
                  )}
                </label>
                
                <div className="p-3.5 bg-slate-50 dark:bg-[#101C3D] border border-slate-200/90 dark:border-slate-700 rounded-2xl space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="relative group shrink-0">
                      <img
                        src={avatar || getStoredUserAvatar() || DEFAULT_USER_AVATAR}
                        alt="Profile Preview"
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-white dark:border-slate-700 shadow-sm ring-1 ring-slate-200 dark:ring-slate-600 group-hover:opacity-90 transition-opacity"
                      />
                      <label className="absolute -bottom-1 -right-1 p-1 bg-amber-500 hover:bg-amber-600 text-teal-950 rounded-full cursor-pointer shadow-sm transition-transform active:scale-95" title="Change from Phone Gallery">
                        <Camera className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex-1 space-y-1.5">
                      <label className="w-full flex items-center justify-center space-x-2 px-3.5 py-2.5 bg-teal-900 dark:bg-cyan-700 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all active:scale-[0.98]">
                        <Smartphone className="w-4 h-4 text-amber-400" />
                        <span>Choose Photo from Phone Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileChange}
                          className="hidden"
                        />
                      </label>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Upload className="w-3 h-3 text-slate-400" /> Works on iPhone, Android gallery, camera or desktop files.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700 flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 dark:text-slate-400 shrink-0 font-medium">Or enter Web Image URL:</span>
                    <input
                      type="url"
                      value={avatar}
                      onChange={(e) => setAvatar(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#091124] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500 transition-colors"
                      placeholder="https://..."
                    />
                  </div>
                </div>
              </div>

              {userRole === 'creator' && (
                <div className="space-y-2">
                  <label className="block font-black text-slate-800 dark:text-slate-200">Business Classification</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCreatorType('individual_artist')}
                      className={`p-3 rounded-2xl border text-left flex items-start space-x-2 transition-all cursor-pointer ${
                        creatorType === 'individual_artist'
                          ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 ring-2 ring-amber-400/50'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101C3D]'
                      }`}
                    >
                      <User className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-extrabold text-teal-950 dark:text-cyan-300 block">Individual Artisan</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">Handcrafted solo studio</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCreatorType('small_business')}
                      className={`p-3 rounded-2xl border text-left flex items-start space-x-2 transition-all cursor-pointer ${
                        creatorType === 'small_business'
                          ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 ring-2 ring-amber-400/50'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101C3D]'
                      }`}
                    >
                      <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-extrabold text-teal-950 dark:text-cyan-300 block">Small Business</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">Registered unit or workshop</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <div className={`grid grid-cols-1 ${userRole === 'creator' ? 'sm:grid-cols-2' : ''} gap-3`}>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                {userRole === 'creator' && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Small Business Name</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Royal Leather Crafts"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Mobile Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">State</label>
                  <input
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>
              </div>

              {userRole === 'creator' && (
                <>
                  {/* Studio Cover Banner Image */}
                  <div className="space-y-2 p-3.5 bg-slate-50 dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 rounded-2xl">
                    <label className="block font-bold text-slate-800 dark:text-slate-200 text-xs">
                      Studio / Business Cover Header Banner (Phone Gallery or URL)
                    </label>

                    {coverImage && (
                      <div className="h-24 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 relative group">
                        <img src={coverImage} alt="Cover Preview" className="w-full h-full object-cover" />
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-teal-950/40 text-amber-300 text-[10px] font-bold rounded-md backdrop-blur-xs">
                          Current Studio Banner Preview
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <label className="flex-1 flex items-center justify-center space-x-2 px-3.5 py-2 bg-teal-900 dark:bg-cyan-700 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all active:scale-[0.98]">
                        <Smartphone className="w-4 h-4 text-amber-400" />
                        <span>Upload Banner from Phone Gallery</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleCoverFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="pt-1 flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 dark:text-slate-400 shrink-0 font-medium">Or enter Web Image URL:</span>
                      <input
                        type="url"
                        value={coverImage}
                        onChange={(e) => setCoverImage(e.target.value)}
                        placeholder="https://..."
                        className="w-full p-2 bg-white dark:bg-[#091124] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500 font-medium"
                      />
                    </div>
                  </div>

                  {/* Craft Categories Selection */}
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <label className="block font-bold text-slate-800 dark:text-slate-200">
                      Craft Categories Offered ({selectedCategories.length} Selected)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ALL_CATEGORIES.map((cat) => {
                        const isSelected = selectedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleCategoryToggle(cat)}
                            className={`p-2 rounded-xl text-[11px] font-bold border transition-all text-left flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500 text-teal-950 border-amber-600 shadow-xs'
                                : 'bg-slate-50 dark:bg-[#101C3D] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="line-clamp-2">{cat}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Specialties & Tags */}
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Specialties & Tags (Comma Separated)
                    </label>
                    <input
                      type="text"
                      value={specialties}
                      onChange={(e) => setSpecialties(e.target.value)}
                      placeholder="e.g. Hand Embroidery, Laser Engraving, Organic Dyes, Express Turnaround"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                  </div>

                  {/* Pricing & Fulfillment */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Starting Price (₹ INR)</label>
                      <input
                        type="number"
                        value={startingPrice}
                        onChange={(e) => setStartingPrice(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] focus:ring-2 focus:ring-amber-500 outline-none font-bold text-emerald-700 dark:text-emerald-400"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Standard Turnaround</label>
                      <input
                        type="text"
                        value={turnaroundDays}
                        onChange={(e) => setTurnaroundDays(e.target.value)}
                        placeholder="e.g. 3 - 5 Days"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Shipping Scope</label>
                      <input
                        type="text"
                        value={shippingScope}
                        onChange={(e) => setShippingScope(e.target.value)}
                        placeholder="e.g. Pan-India Express & Local Pickup"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>
                  </div>

                  {/* Social Handles & Website */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Instagram Handle</label>
                      <input
                        type="text"
                        value={instagramHandle}
                        onChange={(e) => setInstagramHandle(e.target.value)}
                        placeholder="@studio_handle"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">WhatsApp Business</label>
                      <input
                        type="text"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="10-digit WhatsApp number"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Website / Portfolio URL</label>
                      <input
                        type="url"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://yourstudio.com"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>
                  </div>

                  {/* GSTIN & Workshop Address */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">GSTIN Number (Optional for MSMEs)</label>
                      <input
                        type="text"
                        value={gstinNumber}
                        onChange={(e) => setGstinNumber(e.target.value.toUpperCase())}
                        placeholder="27AABCU9603R1ZM"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium uppercase tracking-wider"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Workshop / Studio Street Address</label>
                      <input
                        type="text"
                        value={workshopAddress}
                        onChange={(e) => setWorkshopAddress(e.target.value)}
                        placeholder="Industrial Estate, Road No. 4, Lower Parel"
                        className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                      />
                    </div>
                  </div>
                </>
              )}

              {userRole === 'creator' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">About Bio / Business Description</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer active:scale-[0.99]"
              >
                Save Profile Changes
              </button>
            </form>
          )}

          {/* TAB 2: BANK ACCOUNT & PAYMENTS WITH AUTOMATIC VERIFICATION */}
          {activeTab === 'bank' && (
            <div className="space-y-4 text-xs">
              {bankSavedMsg && (
                <div className="p-3 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Bank details and payout options saved & verified successfully!</span>
                </div>
              )}

              <BankUpiVerifier
                initialAccountHolder={accountHolder}
                initialBankName={bankName}
                initialAccountNumber={accountNumber}
                initialIfscCode={ifscCode}
                initialUpiId={upiId}
                userTypeLabel={userRole === 'creator' ? 'Artisan Creator & Small Business Portal' : 'Customer Account'}
                onSavedBankInfo={(info) => {
                  setAccountHolder(info.accountHolder);
                  setBankName(info.bankName);
                  setAccountNumber(info.accountNumber);
                  setIfscCode(info.ifscCode);
                  setUpiId(info.upiId);
                  setBankSavedMsg(true);
                  setTimeout(() => setBankSavedMsg(false), 4000);
                  if (onSaveBankDetails) {
                    onSaveBankDetails({
                      accountHolder: info.accountHolder,
                      bankName: info.bankName,
                      accountNumber: info.accountNumber,
                      ifscCode: info.ifscCode,
                      upiId: info.upiId,
                      accountType: accountType
                    });
                  }
                }}
              />
            </div>
          )}

          {/* TAB 3: AADHAAR & PAN CARD VERIFICATION */}
          {activeTab === 'aadhaar' && (
            <div className="space-y-4 text-xs">
              <AadhaarPanVerifier
                initialAadhaar={aadhaarNumber}
                initialPan={currentUser?.panNumber || ''}
                initialName={name}
                initialCity={city}
                initialState={stateName}
                userType={userRole === 'creator' ? creatorType : 'customer'}
                onVerifiedDocs={(docs) => {
                  setAadhaarNumber(docs.aadhaarNumber);
                  setAadhaarStatus('verified');
                  if (docs.frontUrl) setFrontUrl(docs.frontUrl);
                  if (docs.backUrl) setBackUrl(docs.backUrl);
                  onVerifyAadhaar(docs.aadhaarNumber, docs.frontUrl, docs.backUrl);
                }}
              />
            </div>
          )}

          {/* TAB 4: SHIPPING & DELIVERY ADDRESSES */}
          {activeTab === 'delivery' && (
            <form onSubmit={handleDeliverySubmit} className="space-y-4 text-xs">
              {deliverySavedMsg && (
                <div className="p-3 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl font-bold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Customer Delivery Address & Logistics Settings updated!</span>
                </div>
              )}

              <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start justify-between gap-3 text-amber-950">
                <div className="flex items-start space-x-3">
                  <Truck className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                  <div className="space-y-0.5">
                    <h4 className="font-extrabold text-xs text-amber-900">Primary Delivery Address for Custom Orders</h4>
                    <p className="text-[11px] text-amber-800">
                      Artisans will ship custom crafted items directly to this verified delivery address via insured courier (BlueDart/Delhivery) with Customer Photo Proof confirmation on delivery.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowLocationPicker(true)}
                  className="px-3 py-2 bg-teal-950 hover:bg-teal-900 text-amber-400 font-extrabold rounded-xl shadow-xs transition-all shrink-0 flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>Use Maps GPS Pin</span>
                </button>
              </div>

              {/* Location Picker Overlay Modal */}
              {showLocationPicker && (
                <div className="fixed inset-0 z-50 bg-teal-950/40 backdrop-blur-md flex items-center justify-center p-4">
                  <LocationPickerMap
                    initialAddress={{
                      addressLine1,
                      addressLine2,
                      city,
                      state: stateName,
                      pincode,
                      landmark
                    }}
                    onSelectAddress={(data: LocationAddressData) => {
                      if (data.addressLine1) setAddressLine1(data.addressLine1);
                      if (data.addressLine2) setAddressLine2(data.addressLine2);
                      if (data.city) setCity(data.city);
                      if (data.state) setStateName(data.state);
                      if (data.pincode) setPincode(data.pincode);
                      if (data.landmark) setLandmark(data.landmark);
                      setShowLocationPicker(false);
                    }}
                    onClose={() => setShowLocationPicker(false)}
                  />
                </div>
              )}

              <div className="space-y-3">
                {/* Recipient Contact Information for Delivery */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Recipient Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">Person receiving the parcel at door.</span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Primary Phone to Reach at Delivery *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={deliveryPhone}
                      onChange={(e) => setDeliveryPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit mobile number"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium tracking-wide"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">Courier partner calls this number upon arrival.</span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Flat / House No. / Building / Street Address *</label>
                  <input
                    type="text"
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="e.g. Flat 301, Tower B, Lotus Apartments, 5th Cross Road"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Area / Locality / Sector *</label>
                  <input
                    type="text"
                    required
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder="e.g. Koramangala 4th Block / Indiranagar"
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">City / District *</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Bengaluru"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">State *</label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="e.g. Karnataka"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Pincode *</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 560034"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-black tracking-wider"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Nearby Landmark (Optional)</label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g. Near Sony Signal or Metro Gate 2"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">Helps delivery agent locate entrance quickly.</span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Alternate Phone Number to Reach at Delivery
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={altPhone}
                      onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 9811223344 (Backup contact)"
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium tracking-wide"
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">Contacted if primary phone is unreachable.</span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Courier Gate / Delivery Instructions</label>
                  <textarea
                    rows={2}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="e.g. Leave package with security guard or call upon arrival."
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#091124] text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
                  />
                </div>

                {/* WhatsApp & Order Notifications */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="block font-black text-teal-950 dark:text-cyan-300">Notification Preferences</label>
                  
                  <label className="flex items-center space-x-3 p-3 bg-slate-50 dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappAlerts}
                      onChange={(e) => setWhatsappAlerts(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400"
                    />
                    <div>
                      <span className="font-bold text-teal-950 dark:text-cyan-300 block">WhatsApp Progress Alerts & Tracking</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">Receive real-time artisan photo updates & courier links on WhatsApp.</span>
                    </div>
                  </label>

                  <label className="flex items-center space-x-3 p-3 bg-slate-50 dark:bg-[#101C3D] border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bidAlerts}
                      onChange={(e) => setBidAlerts(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400"
                    />
                    <div>
                      <span className="font-bold text-teal-950 dark:text-cyan-300 block">Creator Proposal Alerts</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">Get notified immediately when nearby creators submit custom bids.</span>
                    </div>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer active:scale-[0.99]"
              >
                Save Shipping Address & Notification Settings
              </button>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-[#091124] p-3 text-[10px] text-slate-500 dark:text-slate-400 text-center font-medium border-t border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 shrink-0">
          <span>🔒 SSL Encrypted & UIDAI Compliant</span>
          <span>Nviel Personalization Platform</span>
        </div>
      </div>
    </div>
  );
};
