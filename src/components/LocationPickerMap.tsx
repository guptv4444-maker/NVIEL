import React, { useState, useEffect } from 'react';
import { resolveRealHardwareLocation } from '../utils/geolocation';
import {
  MapPin,
  Navigation,
  Search,
  CheckCircle2,
  Building,
  Home,
  Compass,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Layers
} from 'lucide-react';

export interface LocationAddressData {
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
}

interface LocationPickerMapProps {
  initialAddress?: Partial<LocationAddressData>;
  onSelectAddress: (address: LocationAddressData) => void;
  onClose?: () => void;
  title?: string;
}

const POPULAR_INDIAN_LOCATIONS = [
  { city: 'Mumbai', state: 'Maharashtra', pincode: '400013', area: 'Lower Parel West, Industrial Hub' },
  { city: 'New Delhi', state: 'Delhi', pincode: '110001', area: 'Connaught Place, Central Plaza' },
  { city: 'Bengaluru', state: 'Karnataka', pincode: '560001', area: 'MG Road, Indiranagar Artisan Hub' },
  { city: 'Jaipur', state: 'Rajasthan', pincode: '302001', area: 'Johari Bazaar, Pink City Block A' },
  { city: 'Hyderabad', state: 'Telangana', pincode: '500001', area: 'Abids Craft Corridor' },
  { city: 'Kolkata', state: 'West Bengal', pincode: '700001', area: 'Park Street Market Square' },
  { city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', area: 'T. Nagar Silk & Craft District' },
  { city: 'Ahmedabad', state: 'Gujarat', pincode: '380001', area: 'Ashram Road Textiles Corridor' },
  { city: 'Pune', state: 'Maharashtra', pincode: '411001', area: 'FC Road, Deccan Gymkhana' },
];

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  initialAddress,
  onSelectAddress,
  onClose,
  title = 'Select Shipping & Delivery Location'
}) => {
  const [line1, setLine1] = useState(initialAddress?.addressLine1 || '');
  const [line2, setLine2] = useState(initialAddress?.addressLine2 || '');
  const [landmark, setLandmark] = useState(initialAddress?.landmark || '');
  const [city, setCity] = useState(initialAddress?.city || 'Mumbai');
  const [state, setState] = useState(initialAddress?.state || 'Maharashtra');
  const [pincode, setPincode] = useState(initialAddress?.pincode || '400013');
  const [lat, setLat] = useState<number>(initialAddress?.latitude || 19.076);
  const [lng, setLng] = useState<number>(initialAddress?.longitude || 72.8777);

  const [isDetecting, setIsDetecting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [detectedStatus, setDetectedStatus] = useState<string>('');
  const [viewMode, setViewMode] = useState<'map' | 'manual'>('map');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Handle GPS Auto Detection
  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      setDetectedStatus('Geolocation GPS is not supported by your browser.');
      return;
    }

    setIsDetecting(true);
    setDetectedStatus('🛰️ Connecting to GPS Satellites & Triangulating Hardware Location...');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        setLat(userLat);
        setLng(userLng);

        try {
          const accuracy = Math.round(pos.coords.accuracy || 10);
          const resolved = await resolveRealHardwareLocation(userLat, userLng, accuracy);
          setCity(resolved.city);
          setState(resolved.state);
          if (resolved.pincode) setPincode(resolved.pincode);
          if (!line1 && resolved.road) {
            setLine1(resolved.road);
          } else if (!line1 && resolved.fullAddress) {
            setLine1(resolved.fullAddress.split(',')[0]);
          }
          setDetectedStatus(`✓ GPS Precision Locked! ${resolved.city}, ${resolved.state} (${userLat.toFixed(4)}, ${userLng.toFixed(4)})`);
        } catch {
          setDetectedStatus(`✓ GPS Lat/Lng detected: ${userLat.toFixed(4)}, ${userLng.toFixed(4)}`);
        } finally {
          setIsDetecting(false);
        }
      },
      (err) => {
        setIsDetecting(false);
        setDetectedStatus(`⚠️ GPS Notice: ${err.message}. Using default city location pin.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSelectQuickLocation = (loc: typeof POPULAR_INDIAN_LOCATIONS[0]) => {
    setCity(loc.city);
    setState(loc.state);
    setPincode(loc.pincode);
    if (!line1) setLine1(loc.area);
    setDetectedStatus(`Selected ${loc.city}, ${loc.state}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!line1.trim()) {
      setValidationError('Please enter House/Flat No, Building, or Street address.');
      return;
    }
    if (!city.trim() || !pincode.trim()) {
      setValidationError('Please enter City and Postal PIN Code.');
      return;
    }

    const fullAddress: LocationAddressData = {
      addressLine1: line1.trim(),
      addressLine2: line2.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      latitude: lat,
      longitude: lng,
      formattedAddress: `${line1.trim()}, ${landmark ? landmark.trim() + ', ' : ''}${city.trim()}, ${state.trim()} - ${pincode.trim()}`
    };

    onSelectAddress(fullAddress);
    if (onClose) onClose();
  };

  return (
    <div className="bg-white rounded-3xl overflow-hidden border border-slate-200 shadow-xl max-w-xl w-full text-slate-800 text-xs">
      {/* Header */}
      <div className="bg-teal-950 text-white p-4 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-amber-500 text-teal-950 rounded-xl font-extrabold">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-white">{title}</h3>
            <p className="text-[11px] text-amber-300">Google Maps GPS Auto-Detect & Address Verification</p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {/* Main Body */}
      <div className="p-4 space-y-4 max-h-[75dvh] overflow-y-auto">
        {/* Mode Toggle & Auto Detect Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={handleDetectGPS}
            disabled={isDetecting}
            className="flex-1 py-2.5 px-3 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black rounded-xl transition-all shadow-xs flex items-center justify-center space-x-2 cursor-pointer active:scale-98"
          >
            <Navigation className={`w-4 h-4 text-teal-950 ${isDetecting ? 'animate-spin' : ''}`} />
            <span>{isDetecting ? 'Detecting GPS Satellite...' : '📍 Auto-Detect My Current GPS Location'}</span>
          </button>

          <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 font-extrabold rounded-lg transition-all ${
                viewMode === 'map' ? 'bg-white text-teal-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              Interactive Map Pin
            </button>
            <button
              type="button"
              onClick={() => setViewMode('manual')}
              className={`px-3 py-1.5 font-extrabold rounded-lg transition-all ${
                viewMode === 'manual' ? 'bg-white text-teal-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              Manual Form
            </button>
          </div>
        </div>

        {/* GPS Status Indicator */}
        {detectedStatus && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 text-[11px] font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{detectedStatus}</span>
          </div>
        )}

        {/* INTERACTIVE MAP PREVIEW CARD */}
        {viewMode === 'map' && (
          <div className="relative rounded-2xl overflow-hidden border-2 border-slate-300 shadow-inner h-52 bg-slate-100 flex flex-col items-center justify-center p-4">
            {/* Embedded Live Interactive OpenStreetMap / Map Canvas Representation */}
            <iframe
              title="Delivery Pin Map View"
              width="100%"
              height="100%"
              className="absolute inset-0 border-0 pointer-events-auto"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01}%2C${lat - 0.01}%2C${lng + 0.01}%2C${lat + 0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
            />

            {/* Map Overlay Badge */}
            <div className="absolute top-3 left-3 bg-teal-950/50 text-white backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-500/40 text-[11px] font-bold shadow-md flex items-center gap-1.5 pointer-events-none">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              <span>Target Delivery Pin ({city}, {pincode})</span>
            </div>

            <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700 shadow-xs pointer-events-none">
              Lat: {lat.toFixed(4)} | Lng: {lng.toFixed(4)}
            </div>
          </div>
        )}

        {/* Quick Location Chips */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
            Popular Indian Craft Hubs
          </label>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_INDIAN_LOCATIONS.map((loc) => (
              <button
                key={loc.city}
                type="button"
                onClick={() => handleSelectQuickLocation(loc)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-all ${
                  city.toLowerCase() === loc.city.toLowerCase()
                    ? 'bg-amber-100 text-amber-950 border-amber-400 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                📍 {loc.city} ({loc.pincode})
              </button>
            ))}
          </div>
        </div>

        {/* ADDRESS FORM FIELDS */}
        <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-200">
          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Flat / House / Building / Street Line *
            </label>
            <input
              type="text"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="e.g. Flat 402, Building B, Sunshine Heights, MG Road"
              className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">Nearby Landmark (Optional)</label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g. Opposite City Metro Gate No. 2"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">Area / Suburb</label>
              <input
                type="text"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                placeholder="e.g. Lower Parel West"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-800 mb-1">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">State *</label>
              <input
                type="text"
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="State"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">PIN Code *</label>
              <input
                type="text"
                required
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="400013"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-bold tracking-wider"
              />
            </div>
          </div>

          {validationError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-teal-950 font-black rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center space-x-1.5 tap-bounce"
          >
            <CheckCircle2 className="w-4 h-4 text-teal-950" />
            <span>Confirm & Save Delivery Location</span>
          </button>
        </form>
      </div>
    </div>
  );
};
