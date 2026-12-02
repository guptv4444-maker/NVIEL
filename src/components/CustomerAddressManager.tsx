import React, { useState, useEffect } from 'react';
import { CustomerAddress, UserAccount } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import { resolveRealHardwareLocation } from '../utils/geolocation';
import {
  subscribeToCustomerAddresses,
  saveCustomerAddressToFirestore,
  deleteCustomerAddressFromFirestore
} from '../lib/firestoreRequests';
import { 
  MapPin, 
  Plus, 
  Check, 
  Home, 
  Briefcase, 
  Building2, 
  Trash2, 
  Edit2, 
  ShieldCheck, 
  Phone, 
  Navigation,
  X,
  ExternalLink,
  Loader2,
  Sparkles,
  Radio
} from 'lucide-react';

interface CustomerAddressManagerProps {
  currentUser?: UserAccount | null;
  selectedAddressId?: string;
  onSelectAddress?: (address: CustomerAddress) => void;
  isCompactMode?: boolean;
}

const getInitialAddresses = (user?: UserAccount | null): CustomerAddress[] => {
  if (!user?.id) return [];
  try {
    const userKey = `nviel_customer_addresses_${user.id}`;
    const saved = localStorage.getItem(userKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
    if (user && (user.addressLine1 || user.city)) {
      return [
        {
          id: 'addr-primary',
          userId: user.id,
          type: 'home',
          fullName: user.recipientName || user.name || 'Customer',
          phone: user.deliveryPhone || user.phone || '',
          alternatePhone: user.altPhone || '',
          streetAddress: user.addressLine1 || '',
          localityLandmark: user.landmark ? `${user.addressLine2 || ''} (Landmark: ${user.landmark})` : (user.addressLine2 || ''),
          city: user.city || '',
          state: user.state || '',
          pincode: user.pincode || '',
          country: 'India',
          isDefault: true,
        }
      ];
    }
  } catch {}
  return [];
};

const SUPPORTED_COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'United Arab Emirates',
  'Singapore',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'Japan',
  'Other',
];

export const CustomerAddressManager: React.FC<CustomerAddressManagerProps> = ({
  currentUser,
  selectedAddressId,
  onSelectAddress,
  isCompactMode = false
}) => {
  const { language } = useLanguage();
  const [addresses, setAddresses] = useState<CustomerAddress[]>(() => getInitialAddresses(currentUser));

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);

  // Form State
  const [formType, setFormType] = useState<'home' | 'work' | 'other'>('home');
  const [formCountry, setFormCountry] = useState('India');
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAltPhone, setFormAltPhone] = useState('');
  const [formStreet, setFormStreet] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formPincode, setFormPincode] = useState('');
  const [formIsDefault, setFormIsDefault] = useState(false);
  const [formError, setFormError] = useState('');

  // Real-Time GPS Live Location States
  const [formLatitude, setFormLatitude] = useState<number | undefined>(undefined);
  const [formLongitude, setFormLongitude] = useState<number | undefined>(undefined);
  const [formIsLiveGps, setFormIsLiveGps] = useState<boolean>(false);
  const [isDetectingGPS, setIsDetectingGPS] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<{
    type: 'idle' | 'loading' | 'success' | 'error';
    message: string;
    coords?: { lat: number; lng: number; accuracy?: number };
  } | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  // Persist to localStorage whenever addresses change and sync default with currentUser
  useEffect(() => {
    if (!currentUser?.id) {
      setAddresses([]);
      return;
    }
    const unsubscribe = subscribeToCustomerAddresses((liveAddresses) => {
      if (liveAddresses) {
        setAddresses(liveAddresses);
      }
    }, currentUser.id);
    return () => unsubscribe();
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    try {
      const userKey = `nviel_customer_addresses_${currentUser.id}`;
      localStorage.setItem(userKey, JSON.stringify(addresses));
      const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
      if (defaultAddr) {
        const savedUserStr = localStorage.getItem('nviel_current_user');
        if (savedUserStr) {
          const u = JSON.parse(savedUserStr);
          if (u && u.id === currentUser.id) {
            u.recipientName = defaultAddr.fullName;
            u.deliveryPhone = defaultAddr.phone;
            u.altPhone = defaultAddr.alternatePhone || u.altPhone;
            u.addressLine1 = defaultAddr.streetAddress;
            u.addressLine2 = defaultAddr.localityLandmark;
            u.city = defaultAddr.city;
            u.state = defaultAddr.state;
            u.pincode = defaultAddr.pincode;
            localStorage.setItem('nviel_current_user', JSON.stringify(u));
          }
        }
      }
    } catch {}
  }, [addresses, currentUser?.id]);

  // Real-time live GPS detection and reverse-geocoding
  const handleDetectLiveLocation = (openFormIfClosed: boolean = true) => {
    if (!navigator.geolocation) {
      setGpsStatus({
        type: 'error',
        message: language === 'hi'
          ? 'आपके डिवाइस या ब्राउज़र में जीपीएस लाइव लोकेशन समर्थित नहीं है।'
          : 'Live hardware GPS geolocation is not supported by your browser.'
      });
      return;
    }

    if (openFormIfClosed && !isFormOpen) {
      handleOpenAddForm();
    }

    setIsDetectingGPS(true);
    setGpsStatus({
      type: 'loading',
      message: language === 'hi'
        ? '🛰️ उपग्रह जीपीएस से जुड़ रहे हैं... वास्तविक समय का स्थान प्राप्त किया जा रहा है...'
        : '🛰️ Requesting device GPS hardware... Reading real-time coordinates...'
    });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);

        setFormLatitude(userLat);
        setFormLongitude(userLng);
        setFormIsLiveGps(true);
        setGpsAccuracy(accuracy);

        setGpsStatus({
          type: 'loading',
          message: language === 'hi'
            ? `✓ जीपीएस निर्देशांक लॉक (${userLat.toFixed(4)}°, ${userLng.toFixed(4)}°)। डाक पता खोज रहे हैं...`
            : `✓ GPS coordinates locked (${userLat.toFixed(4)}°, ${userLng.toFixed(4)}°). Resolving live postal address...`,
          coords: { lat: userLat, lng: userLng, accuracy }
        });

        try {
          const resolved = await resolveRealHardwareLocation(userLat, userLng, accuracy);
          if (resolved.road || resolved.fullAddress) {
            setFormStreet(resolved.road || resolved.fullAddress.split(',')[0]);
          }
          if (resolved.city) setFormCity(resolved.city);
          if (resolved.state) setFormState(resolved.state);
          if (resolved.pincode && resolved.pincode.length === 6) {
            setFormPincode(resolved.pincode);
          }

          setGpsStatus({
            type: 'success',
            message: language === 'hi'
              ? `✓ वास्तविक समय लाइव स्थान प्राप्त! (${resolved.city}, ${resolved.state} • शुद्धता ±${accuracy}m)`
              : `✓ Real-time live location locked! (${resolved.city}, ${resolved.state} • ±${accuracy}m GPS accuracy)`,
            coords: { lat: userLat, lng: userLng, accuracy }
          });
        } catch {
          setGpsStatus({
            type: 'success',
            message: language === 'hi'
              ? `✓ जीपीएस निर्देशांक लॉक: ${userLat.toFixed(5)}°, ${userLng.toFixed(5)}° (±${accuracy}m)`
              : `✓ Live GPS coordinates locked: ${userLat.toFixed(5)}°, ${userLng.toFixed(5)}° (±${accuracy}m)`,
            coords: { lat: userLat, lng: userLng, accuracy }
          });
        }

        setIsDetectingGPS(false);
      },
      (error) => {
        setIsDetectingGPS(false);
        let msg = error.message;
        if (error.code === error.PERMISSION_DENIED) {
          msg = language === 'hi'
            ? 'लोकेशन अनुमति अस्वीकृत की गई। कृपया ब्राउज़र में जीपीएस अनुमति दें।'
            : 'Location permission denied. Please allow browser location access or enter address manually.';
        } else if (error.code === error.TIMEOUT) {
          msg = language === 'hi'
            ? 'जीपीएस स्थान अनुरोध टाइमआउट हो गया। कृपया दोबारा प्रयास करें।'
            : 'GPS location request timed out. Please retry or enter address manually.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = language === 'hi'
            ? 'स्थान अनुपलब्ध है। कृपया डिवाइस सेटिंग्स में लोकेशन चालू करें।'
            : 'Position unavailable. Please ensure location services are enabled on your device.';
        }
        setGpsStatus({
          type: 'error',
          message: `⚠️ ${msg}`
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0
      }
    );
  };

  const handlePincodeInput = (pin: string) => {
    if (formCountry === 'India') {
      const clean = pin.replace(/\D/g, '').slice(0, 6);
      setFormPincode(clean);
      // Auto fill common Indian metro pincodes
      if (clean === '110001') {
        setFormCity('New Delhi');
        setFormState('Delhi');
      } else if (clean === '400001') {
        setFormCity('Mumbai');
        setFormState('Maharashtra');
      } else if (clean === '560001') {
        setFormCity('Bengaluru');
        setFormState('Karnataka');
      } else if (clean === '800001') {
        setFormCity('Patna');
        setFormState('Bihar');
      } else if (clean === '700001') {
        setFormCity('Kolkata');
        setFormState('West Bengal');
      } else if (clean === '500001') {
        setFormCity('Hyderabad');
        setFormState('Telangana');
      } else if (clean === '600001') {
        setFormCity('Chennai');
        setFormState('Tamil Nadu');
      } else if (clean === '302001') {
        setFormCity('Jaipur');
        setFormState('Rajasthan');
      } else if (clean === '226001') {
        setFormCity('Lucknow');
        setFormState('Uttar Pradesh');
      }
    } else {
      const cleanIntl = pin.replace(/[^A-Za-z0-9\s-]/g, '').toUpperCase().slice(0, 12);
      setFormPincode(cleanIntl);
    }
  };

  const handleOpenAddForm = () => {
    setEditingAddressId(null);
    setFormType('home');
    setFormCountry('India');
    setFormName('');
    setFormPhone('');
    setFormAltPhone('');
    setFormStreet('');
    setFormLandmark('');
    setFormCity('');
    setFormState('');
    setFormPincode('');
    setFormIsDefault(addresses.length === 0);
    setFormError('');
    setFormLatitude(undefined);
    setFormLongitude(undefined);
    setFormIsLiveGps(false);
    setGpsStatus(null);
    setGpsAccuracy(null);
    setIsFormOpen(true);
  };

  const handleOpenEditForm = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setFormType(addr.type);
    setFormCountry(addr.country || 'India');
    setFormName(addr.fullName);
    setFormPhone(addr.phone);
    setFormAltPhone(addr.alternatePhone || '');
    setFormStreet(addr.streetAddress);
    setFormLandmark(addr.localityLandmark);
    setFormCity(addr.city);
    setFormState(addr.state);
    setFormPincode(addr.pincode);
    setFormIsDefault(addr.isDefault);
    setFormError('');
    setFormLatitude(addr.latitude);
    setFormLongitude(addr.longitude);
    setFormIsLiveGps(!!addr.isLiveGpsVerified);
    if (addr.isLiveGpsVerified && addr.latitude && addr.longitude) {
      setGpsStatus({
        type: 'success',
        message: `✓ Saved GPS Coordinates: ${addr.latitude.toFixed(5)}°, ${addr.longitude.toFixed(5)}°`,
        coords: { lat: addr.latitude, lng: addr.longitude }
      });
    } else {
      setGpsStatus(null);
    }
    setGpsAccuracy(null);
    setIsFormOpen(true);
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim() || !formStreet.trim() || !formCity.trim() || !formPincode.trim()) {
      setFormError(language === 'hi' ? 'कृपया सभी अनिवार्य फ़ील्ड भरें।' : 'Please fill all required fields.');
      return;
    }

    const phoneDigits = formPhone.replace(/\D/g, '');
    if (formCountry === 'India') {
      if (phoneDigits.length < 10) {
        setFormError(language === 'hi' ? 'मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।' : 'Please enter a valid 10-digit mobile number.');
        return;
      }
      if (formPincode.replace(/\D/g, '').length !== 6) {
        setFormError(language === 'hi' ? 'मान्य 6 अंकों का पिनकोड दर्ज करें।' : 'Please enter a valid 6-digit postal PIN code.');
        return;
      }
    } else {
      if (phoneDigits.length < 7 || phoneDigits.length > 15) {
        setFormError(language === 'hi' ? 'मान्य अंतर्राष्ट्रीय फोन नंबर दर्ज करें।' : 'Please enter a valid international phone number (7–15 digits, with country code).');
        return;
      }
      if (formPincode.trim().length < 3) {
        setFormError(language === 'hi' ? 'मान्य पोस्टल/ZIP कोड दर्ज करें।' : 'Please enter a valid postal or ZIP code.');
        return;
      }
    }

    let updatedList = [...addresses];

    if (formIsDefault) {
      updatedList = updatedList.map((a) => ({ ...a, isDefault: false }));
    }

    if (editingAddressId) {
      updatedList = updatedList.map((a) =>
        a.id === editingAddressId
          ? {
              ...a,
              type: formType,
              country: formCountry,
              fullName: formName.trim(),
              phone: formPhone.trim(),
              alternatePhone: formAltPhone.trim() || undefined,
              streetAddress: formStreet.trim(),
              localityLandmark: formLandmark.trim(),
              city: formCity.trim(),
              state: formState.trim() || formCountry,
              pincode: formPincode.trim(),
              isDefault: formIsDefault,
              latitude: formLatitude,
              longitude: formLongitude,
              isLiveGpsVerified: formIsLiveGps,
            }
          : a
      );
    } else {
      const newAddr: CustomerAddress = {
        id: `addr-${Date.now()}`,
        type: formType,
        country: formCountry,
        fullName: formName.trim(),
        phone: formPhone.trim(),
        alternatePhone: formAltPhone.trim() || undefined,
        streetAddress: formStreet.trim(),
        localityLandmark: formLandmark.trim(),
        city: formCity.trim(),
        state: formState.trim() || formCountry,
        pincode: formPincode.trim(),
        isDefault: formIsDefault || addresses.length === 0,
        latitude: formLatitude,
        longitude: formLongitude,
        isLiveGpsVerified: formIsLiveGps,
      };
      updatedList = [newAddr, ...updatedList];
    }

    setAddresses(updatedList);
    setIsFormOpen(false);

    // Persist saved / edited address to Firestore
    const targetAddr = editingAddressId
      ? updatedList.find((a) => a.id === editingAddressId)
      : updatedList[0];
    if (targetAddr) {
      saveCustomerAddressToFirestore(targetAddr, currentUser?.id);
    }
  };

  const handleDeleteAddress = (id: string) => {
    const updated = addresses.filter((a) => a.id !== id);
    if (updated.length > 0 && !updated.some((a) => a.isDefault)) {
      updated[0].isDefault = true;
      saveCustomerAddressToFirestore(updated[0], currentUser?.id);
    }
    setAddresses(updated);
    deleteCustomerAddressFromFirestore(id, currentUser?.id);
  };

  const handleSetDefault = (id: string) => {
    const updated = addresses.map((a) => ({
      ...a,
      isDefault: a.id === id,
    }));
    setAddresses(updated);
    const newDefault = updated.find((a) => a.id === id);
    if (newDefault) {
      saveCustomerAddressToFirestore(newDefault, currentUser?.id);
    }
  };

  const getTypeIcon = (type: CustomerAddress['type']) => {
    switch (type) {
      case 'home':
        return <Home className="w-3.5 h-3.5" />;
      case 'work':
        return <Briefcase className="w-3.5 h-3.5" />;
      default:
        return <Building2 className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <div className="p-2 bg-amber-100 dark:bg-amber-950/60 rounded-xl text-amber-900 dark:text-amber-300 font-bold">
            <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div>
            <h3 className="font-extrabold text-teal-950 dark:text-white text-sm">
              {language === 'hi' ? 'डिलीवरी पता पुस्तिका' : 'Saved Delivery Addresses'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              {language === 'hi' ? 'कस्टम ऑर्डर्स के लिए वास्तविक समय लाइव जीपीएस लोकेशन व मल्टी-एड्रेस मैनेजर' : 'Worldwide multi-address book with real-time hardware GPS location for doorstep deliveries'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleDetectLiveLocation(true)}
            disabled={isDetectingGPS}
            className="px-3 py-1.5 bg-teal-950 hover:bg-teal-900 text-amber-400 font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95 border border-amber-400/40 disabled:opacity-50"
            title={language === 'hi' ? 'वास्तविक समय जीपीएस से पता जोड़ें' : 'Add address via real-time GPS hardware location'}
          >
            <Navigation className={`w-3.5 h-3.5 text-amber-400 ${isDetectingGPS ? 'animate-spin' : ''}`} />
            <span>
              {isDetectingGPS 
                ? (language === 'hi' ? 'स्थान खोज रहे हैं...' : 'Detecting GPS...') 
                : (language === 'hi' ? '📍 लाइव लोकेशन से जोड़ें' : '📍 Add via Live Location')}
            </span>
          </button>

          {!isFormOpen && (
            <button
              type="button"
              onClick={handleOpenAddForm}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? '+ नया पता' : '+ Add Address'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Form Modal / Accordion */}
      {isFormOpen && (
        <form onSubmit={handleSaveAddress} className="p-5 bg-amber-50/60 dark:bg-slate-900/90 border border-amber-200/90 dark:border-slate-700 rounded-2xl space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-amber-200/70 dark:border-slate-800 pb-2">
            <h4 className="text-xs font-black text-teal-950 dark:text-white uppercase tracking-wide">
              {editingAddressId
                ? (language === 'hi' ? 'पता संपादित करें' : 'Edit Delivery Address')
                : (language === 'hi' ? 'नया डिलीवरी पता जोड़ें' : 'Add New Delivery Address')}
            </h4>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Location Quick-Fill Card */}
          <div className="p-3.5 bg-gradient-to-r from-teal-950 to-teal-900 text-white rounded-2xl border border-teal-800/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-amber-400/20 text-amber-300 rounded-xl">
                <Navigation className={`w-4 h-4 text-amber-400 ${isDetectingGPS ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-amber-300">
                    {language === 'hi' ? 'वास्तविक समय जीपीएस लाइव लोकेशन' : 'Real-Time Hardware GPS Location'}
                  </span>
                  <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded text-[9px] font-black uppercase tracking-wider">
                    Live GPS
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-tight mt-0.5">
                  {language === 'hi'
                    ? 'डोरस्टेप डिलीवरी के लिए वर्तमान सटीक निर्देशांक एवं डाक पता स्वतः भरें'
                    : 'Auto-fill street, locality, city, pincode & exact satellite coordinates in real time'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDetectLiveLocation(false)}
              disabled={isDetectingGPS}
              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl transition-all flex items-center justify-center space-x-1.5 cursor-pointer active:scale-95 disabled:opacity-50 shrink-0 shadow-xs"
            >
              <Navigation className={`w-3.5 h-3.5 ${isDetectingGPS ? 'animate-spin' : ''}`} />
              <span>
                {isDetectingGPS
                  ? (language === 'hi' ? 'स्थान प्राप्त हो रहा है...' : 'Acquiring GPS...')
                  : (language === 'hi' ? 'लाइव लोकेशन उपयोग करें' : 'Use Current Live Location')}
              </span>
            </button>
          </div>

          {/* Real-time GPS status message bar if active */}
          {gpsStatus && (
            <div
              className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all ${
                gpsStatus.type === 'loading'
                  ? 'bg-sky-50 border border-sky-200 text-sky-800'
                  : gpsStatus.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center space-x-2">
                {gpsStatus.type === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />}
                {gpsStatus.type === 'success' && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                {gpsStatus.type === 'error' && <X className="w-4 h-4 text-rose-600 shrink-0" />}
                <span>{gpsStatus.message}</span>
              </div>

              {formLatitude && formLongitude && (
                <a
                  href={`https://www.google.com/maps?q=${formLatitude},${formLongitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-black underline flex items-center gap-1 shrink-0 text-teal-800 hover:text-teal-950"
                  title="Preview Pin on Google Maps"
                >
                  <span>Map Pin</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {formError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold">
              {formError}
            </div>
          )}

          {/* Type & Country Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['home', 'work', 'other'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFormType(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
                    formType === t
                      ? 'bg-teal-950 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {getTypeIcon(t)}
                  <span className="capitalize">{t}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="address-country-select" className="text-[11px] font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                {language === 'hi' ? 'देश:' : 'Country:'}
              </label>
              <select
                id="address-country-select"
                value={formCountry}
                onChange={(e) => {
                  const nextCountry = e.target.value;
                  setFormCountry(nextCountry);
                  if (nextCountry === 'India' && /[a-zA-Z]/.test(formPincode)) {
                    setFormPincode('');
                  }
                }}
                className="px-2.5 py-1.5 text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden cursor-pointer"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Vikash Gupt"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'कूरियर आगमन पर संपर्क हेतु फोन नंबर *' : 'Primary Phone Number to Reach at Delivery *'}
              </label>
              <input
                type="tel"
                required
                maxLength={formCountry === 'India' ? 10 : 18}
                value={formPhone}
                onChange={(e) =>
                  setFormPhone(
                    formCountry === 'India'
                      ? e.target.value.replace(/\D/g, '')
                      : e.target.value.replace(/[^0-9+\s-]/g, '')
                  )
                }
                placeholder={formCountry === 'India' ? '10-digit mobile number' : 'e.g. +1 415 555 0132'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden font-medium"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {language === 'hi' ? 'डिलीवरी पार्टनर आपके स्थान पर पहुंचने पर पहले इस नंबर पर कॉल करेगा।' : 'Primary contact called by courier delivery agent upon arriving at your address.'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {formCountry === 'India'
                  ? (language === 'hi' ? 'पिनकोड * (6 अंक)' : 'Postal Pincode * (6-digits)')
                  : (language === 'hi' ? 'पोस्टल / ZIP कोड *' : 'Postal / ZIP Code *')}
              </label>
              <input
                type="text"
                required
                maxLength={formCountry === 'India' ? 6 : 12}
                value={formPincode}
                onChange={(e) => handlePincodeInput(e.target.value)}
                placeholder={formCountry === 'India' ? 'e.g. 110001' : 'e.g. SW1A 1AA or 10001'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'शहर / जिला *' : 'City / District *'}
              </label>
              <input
                type="text"
                required
                value={formCity}
                onChange={(e) => setFormCity(e.target.value)}
                placeholder={formCountry === 'India' ? 'e.g. New Delhi' : 'e.g. London / New York'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'राज्य / प्रांत *' : 'State / Region *'}
              </label>
              <input
                type="text"
                required
                value={formState}
                onChange={(e) => setFormState(e.target.value)}
                placeholder={formCountry === 'India' ? 'e.g. Delhi' : 'e.g. NY / England'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
              {language === 'hi' ? 'मकान नंबर, बिल्डिंग, सड़क पता *' : 'Flat, House No., Building, Street Address *'}
            </label>
            <input
              type="text"
              required
              value={formStreet}
              onChange={(e) => setFormStreet(e.target.value)}
              placeholder="e.g. House No. 402, Royal Residency"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'लैंडमार्क / क्षेत्र (वैकल्पिक)' : 'Landmark / Locality (Optional)'}
              </label>
              <input
                type="text"
                value={formLandmark}
                onChange={(e) => setFormLandmark(e.target.value)}
                placeholder="e.g. Near Metro Station"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'hi' ? 'वैकल्पिक फोन नंबर (डिलीवरी बैकअप)' : 'Alternate Phone Number to Reach at Delivery (Backup Contact)'}
              </label>
              <input
                type="tel"
                maxLength={formCountry === 'India' ? 10 : 18}
                value={formAltPhone}
                onChange={(e) =>
                  setFormAltPhone(
                    formCountry === 'India'
                      ? e.target.value.replace(/\D/g, '')
                      : e.target.value.replace(/[^0-9+\s-]/g, '')
                  )
                }
                placeholder="Optional backup number"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:border-amber-500 focus:outline-hidden font-medium"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {language === 'hi' ? 'प्राथमिक नंबर व्यस्त या नेटवर्क से बाहर होने पर डिलीवरी एजेंट इस पर कॉल करेगा।' : 'Called if primary number is busy, switched off, or unreachable at delivery time.'}
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="isDefaultCheckbox"
              checked={formIsDefault}
              onChange={(e) => setFormIsDefault(e.target.checked)}
              className="rounded-sm border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
            />
            <label htmlFor="isDefaultCheckbox" className="text-xs text-slate-700 dark:text-slate-300 font-bold cursor-pointer">
              {language === 'hi' ? 'इसे डिफ़ॉल्ट डिलीवरी पता बनाएं' : 'Make this my default delivery address'}
            </label>
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-amber-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              {language === 'hi' ? 'रद्द करें' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
            >
              {language === 'hi' ? 'पता सुरक्षित करें' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {/* Address Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {addresses.length === 0 && !isFormOpen && (
          <div className="col-span-full p-8 text-center bg-slate-50 dark:bg-slate-900/50 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <MapPin className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="font-bold text-slate-800 dark:text-white text-sm">
              {language === 'hi' ? 'कोई सुरक्षित डिलीवरी पता नहीं मिला' : 'No Saved Delivery Address Found'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {language === 'hi'
                ? 'कूरियर आगमन पर संपर्क हेतु अपना वास्तविक डिलीवरी गंतव्य व फोन नंबर जोड़ें।'
                : 'Add your verified doorstep destination, primary reach number, and alternate backup contact for courier deliveries.'}
            </p>
            <button
              type="button"
              onClick={handleOpenAddForm}
              className="mt-4 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? '+ नया पता जोड़ें' : '+ Add Delivery Address'}</span>
            </button>
          </div>
        )}
        {addresses.map((addr) => {
          const isSelected = selectedAddressId ? selectedAddressId === addr.id : addr.isDefault;
          return (
            <div
              key={addr.id}
              className={`p-4 rounded-2xl border transition-all relative ${
                isSelected
                  ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-400/80 dark:border-amber-500/60 shadow-xs'
                  : 'bg-white dark:bg-[#0E1A38] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-md text-[10px] font-black uppercase flex items-center space-x-1">
                    {getTypeIcon(addr.type)}
                    <span>{addr.type}</span>
                  </span>
                  {addr.isDefault && (
                    <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 rounded-md text-[10px] font-black uppercase">
                      {language === 'hi' ? 'डिफ़ॉल्ट' : 'Default'}
                    </span>
                  )}
                  {addr.country && addr.country !== 'India' && (
                    <span className="px-2 py-0.5 bg-cyan-50 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 rounded-md text-[10px] font-black uppercase">
                      {addr.country}
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEditForm(addr)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md transition-all cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {addresses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-all cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 space-y-1">
                <h4 className="text-xs font-black text-teal-950 dark:text-white">{addr.fullName}</h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  {addr.streetAddress}, {addr.localityLandmark ? `${addr.localityLandmark}, ` : ''}
                  <span className="font-semibold">
                    {addr.city}, {addr.state}{addr.country && addr.country !== 'India' ? `, ${addr.country}` : ''} - {addr.pincode}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-1.5">
                  <div className="flex items-center gap-1.5 text-teal-950 dark:text-slate-200 font-bold">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Reach Phone: {addr.phone}</span>
                  </div>
                  {addr.alternatePhone && (
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>Alt Reach: {addr.alternatePhone}</span>
                    </div>
                  )}
                </div>

                {addr.isLiveGpsVerified && addr.latitude && addr.longitude && (
                  <div className="mt-1.5 flex items-center justify-between gap-1 px-2.5 py-1 bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800 rounded-lg text-[10px] font-bold text-teal-900 dark:text-teal-200">
                    <div className="flex items-center space-x-1">
                      <Navigation className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                      <span>Live GPS: {addr.latitude.toFixed(4)}°, {addr.longitude.toFixed(4)}°</span>
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${addr.latitude},${addr.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-teal-700 dark:text-amber-400 hover:text-teal-950 font-extrabold underline flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                      title="Open precise location in Google Maps"
                    >
                      <span>Map Pin</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                )}
              </div>

              <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                {!addr.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.id)}
                    className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 underline cursor-pointer"
                  >
                    {language === 'hi' ? 'डिफ़ॉल्ट बनाएं' : 'Set as Default'}
                  </button>
                ) : (
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    {language === 'hi' ? 'प्राथमिक पता' : 'Primary Address'}
                  </span>
                )}

                {onSelectAddress && (
                  <button
                    type="button"
                    onClick={() => onSelectAddress(addr)}
                    className={`px-3 py-1 text-[11px] font-black rounded-lg transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500 text-teal-950 shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {isSelected
                      ? (language === 'hi' ? '✓ चयनित पता' : '✓ Selected')
                      : (language === 'hi' ? 'यहाँ डिलीवर करें' : 'Deliver Here')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
