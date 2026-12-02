import React, { useState, useEffect, useRef } from 'react';
import { CustomRequest, Version1Category, CustomerAddress, CreatorType } from '../types';
import { NvielLogo } from './NvielLogo';
import { sanitizeInput } from '../utils/security';
import { useBackButton } from '../utils/useBackButton';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { SuperiorSpeechRecognizer, unlockAudioContext } from '../utils/voiceEngine';
import { useLanguage } from '../utils/LanguageContext';
import { compressImageFile, formatBytes, CompressionResult } from '../utils/imageCompressor';
import { resolveRealHardwareLocation } from '../utils/geolocation';
import { isIndiaCountry } from '../utils/dispatcher';
import { getActiveSessionToken, getActiveSession } from '../lib/sessionManager';
import { subscribeToCustomerAddresses } from '../lib/firestoreRequests';
import { formatDisplayDateTime } from '../utils/dateFormat';
import {
  X,
  Sparkles,
  ShieldCheck,
  Image as ImageIcon,
  Upload,
  Camera,
  Smartphone,
  CheckCircle2,
  Trash2,
  Ruler,
  Palette,
  Award,
  Info,
  Maximize2,
  Wand2,
  RefreshCw,
  Zap,
  Eye,
  Sliders,
  Mic,
  MicOff,
  Bot,
  MapPin,
  Calendar,
  IndianRupee,
  Layers,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertCircle,
  Package,
  FileText,
  Compass,
  ChevronRight,
  Pencil,
  Lock,
  Clock,
  Shirt,
  Scissors,
  Sparkle,
  Navigation,
  Gift,
  Briefcase,
  Gem,
  ShoppingBag,
  Coffee,
  Hammer
} from 'lucide-react';

export interface InitialDemandProductData {
  title?: string;
  description?: string;
  category?: Version1Category;
  budgetMax?: number;
  imageUrl?: string;
  deadlineDays?: number;
}

interface PostRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitRequest: (newReq: Omit<CustomRequest, 'id' | 'createdAt' | 'bids' | 'status'>) => void;
  editingRequest?: CustomRequest | null;
  onUpdateRequest?: (requestId: string, updates: Partial<CustomRequest>) => Promise<void> | void;
  initialData?: InitialDemandProductData | null;
  currentUser?: any;
  onNavigateToRequest?: (requestId: string) => void;
  onNavigateToGallery?: () => void;
}

const CATEGORY_OPTIONS: { name: Version1Category; icon: string; example: string; isUpcoming?: boolean }[] = [
  { name: 'Personalized Clothing', icon: 'shirt', example: 'Oversized off-white T-shirt with blue elephant or painted denim jacket' },
  { name: 'Custom Phone Cases', icon: 'phone', example: 'Pressed flower resin iPhone case, custom photo case, or handpainted phone cover' },
  { name: 'Crochet Items', icon: 'scissors', example: 'Handmade crochet cardigan, plushie mascot, plush blanket, or crochet bucket hat' },
  { name: 'Sketches & Resin Art', icon: 'sparkles', example: 'A3 hyper-realistic charcoal pencil sketch or circular resin ocean wave clock' },
  { name: 'Custom Gifting', icon: 'gift', example: 'Custom engraved wooden keepsake box, corporate gift hampers, or memory albums' },
  { name: 'Paintings & Portraits', icon: 'palette', example: 'Handpainted oil/acrylic on canvas portrait or watercolor scenery' },
  { name: 'Pottery & Ceramics', icon: 'coffee', example: 'Handmade ceramic vase, customized pottery mug set, or clay nameplate' },
  { name: 'Leather Goods', icon: 'briefcase', example: 'Full grain handstitched leather tote, wallet, or messenger bag with custom initials' },
  { name: 'Woodcraft & Furniture', icon: 'hammer', example: 'Carved wooden coffee table, wall shelves, or custom oak furniture (Upcoming)', isUpcoming: true },
  { name: 'Handcrafted Jewelry', icon: 'gem', example: 'Bespoke silver, brass, or terracotta handcrafted necklace & earring set (Upcoming)', isUpcoming: true },
  { name: 'Leather Bags & Goods', icon: 'bag', example: 'Handmade leather luggage bag or customized leather belt' },
  { name: 'Wall Art', icon: 'image', example: 'Modern canvas painting of golden skyline for living room' },
  { name: 'Other', icon: 'compass', example: 'Any other custom item you can imagine' },
];

const renderCategoryIcon = (iconKey: string, isSelected: boolean) => {
  const cls = `w-4 h-4 shrink-0 ${isSelected ? 'text-amber-300' : 'text-teal-700 dark:text-cyan-400'}`;
  switch (iconKey) {
    case 'shirt': return <Shirt className={cls} />;
    case 'phone': return <Smartphone className={cls} />;
    case 'scissors': return <Scissors className={cls} />;
    case 'gift': return <Gift className={cls} />;
    case 'palette': return <Palette className={cls} />;
    case 'coffee': return <Coffee className={cls} />;
    case 'briefcase': return <Briefcase className={cls} />;
    case 'hammer': return <Hammer className={cls} />;
    case 'gem': return <Gem className={cls} />;
    case 'bag': return <ShoppingBag className={cls} />;
    case 'image': return <ImageIcon className={cls} />;
    case 'compass': return <Compass className={cls} />;
    default: return <Sparkles className={cls} />;
  }
};

export const PostRequestModal: React.FC<PostRequestModalProps> = ({
  isOpen,
  onClose,
  onSubmitRequest,
  editingRequest,
  onUpdateRequest,
  initialData,
  currentUser,
  onNavigateToRequest,
  onNavigateToGallery,
}) => {

  useBackButton(isOpen, onClose, 'postRequestModal');
  const { language, t } = useLanguage();

  // Progressive Disclosure Steps: 1: IDEA | 2: INSPIRATION | 3: DETAILS | 4: BUDGET & DELIVERY | 5: REVIEW | 6: SUCCESS
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);

  // Form State
  const [requestTitle, setRequestTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Version1Category>('Leather Bags & Goods');
  const [budgetMax, setBudgetMax] = useState<number | ''>('');
  const [deadlineDays, setDeadlineDays] = useState<number>(7);
  const [targetDeliveryDate, setTargetDeliveryDate] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [otherCategoryText, setOtherCategoryText] = useState('');

  // Category-Aware Specifications State
  const [specMaterial, setSpecMaterial] = useState<string>('Not sure');
  const [specSize, setSpecSize] = useState<string>('Not sure');
  const [specColor, setSpecColor] = useState<string>('Not sure');
  const [specFinish, setSpecFinish] = useState<string>('Not sure');
  const [specFabric, setSpecFabric] = useState<string>('Not sure');
  const [specFit, setSpecFit] = useState<string>('Not sure');
  const [specGarmentType, setSpecGarmentType] = useState<string>('Not sure');
  const [qualityTier, setQualityTier] = useState<'Medium Quality' | 'Good Quality'>('Good Quality');

  // Delivery Location & Creator Preference State
  const [customerCountry, setCustomerCountry] = useState<string>('India');
  const [customCountryInput, setCustomCountryInput] = useState<string>('');
  const [customerCity, setCustomerCity] = useState(currentUser?.city || '');
  const [customerState, setCustomerState] = useState(currentUser?.state || '');
  const [customerPincode, setCustomerPincode] = useState(currentUser?.pincode || '');
  const [preferredCreatorType, setPreferredCreatorType] = useState<CreatorType | 'any'>('any');
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(undefined);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(undefined);
  const [isDetectingDeliveryGPS, setIsDetectingDeliveryGPS] = useState(false);
  const [deliveryGpsMessage, setDeliveryGpsMessage] = useState<string | null>(null);

  const effectiveCountry = customerCountry === 'Other'
    ? (customCountryInput.trim() || 'International')
    : customerCountry;
  const isInternationalBuyer = !isIndiaCountry(effectiveCountry);

  const handleDetectDeliveryGPS = () => {
    if (!navigator.geolocation) {
      setDeliveryGpsMessage('Hardware GPS is not supported in this browser.');
      return;
    }
    setIsDetectingDeliveryGPS(true);
    setDeliveryGpsMessage('Connecting to device GPS satellites...');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);
        setDeliveryLat(lat);
        setDeliveryLng(lng);
        try {
          const resolved = await resolveRealHardwareLocation(lat, lng, accuracy);
          setCustomerCity(resolved.city);
          setCustomerState(resolved.state);
          if (resolved.country) {
            const presetCountries = ['India', 'United States', 'United Kingdom', 'United Arab Emirates', 'Canada', 'Australia', 'Singapore', 'Germany', 'France', 'Japan'];
            if (presetCountries.includes(resolved.country)) {
              setCustomerCountry(resolved.country);
              setCustomCountryInput('');
            } else {
              setCustomerCountry('Other');
              setCustomCountryInput(resolved.country);
            }
          }
          if (resolved.pincode) {
            setCustomerPincode(resolved.pincode);
          }
          setDeliveryGpsMessage(`✓ Live location locked: ${resolved.city}, ${resolved.state}, ${resolved.country || 'India'} (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`);
        } catch {
          setDeliveryGpsMessage(`✓ GPS Coordinates locked (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`);
        }
        setIsDetectingDeliveryGPS(false);
      },
      () => {
        setIsDetectingDeliveryGPS(false);
        setDeliveryGpsMessage('⚠️ Location permission denied or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Multi Image Gallery State
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [imageSourceLabel, setImageSourceLabel] = useState<string>('');
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // AI & Processing States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingAiImages, setIsGeneratingAiImages] = useState(false);
  const [aiGeneratedImages, setAiGeneratedImages] = useState<string[]>([]);
  const [selectedAiStyle, setSelectedAiStyle] = useState<'studio' | 'artisan' | 'sketch' | 'luxury'>('studio');
  const [isEnhancingPrompt, setIsEnhancingPrompt] = useState(false);
  const [aiDetectedCategory, setAiDetectedCategory] = useState<Version1Category | null>(null);
  const [aiMissingFields, setAiMissingFields] = useState<string[]>([]);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [publishedRequestId, setPublishedRequestId] = useState<string | null>(null);
  const [draftSavedToast, setDraftSavedToast] = useState(false);
  const [savedDraftData, setSavedDraftData] = useState<any | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);

  // Speech Recognition States
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [volumeMeter, setVolumeMeter] = useState(0);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const recognizerRef = useRef<SuperiorSpeechRecognizer | null>(null);

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  // Subscribe to customer saved addresses for 1-click fill in Step 4
  useEffect(() => {
    if (!isOpen) return;
    const session = getActiveSession();
    const uid = currentUser?.id || session?.userId;
    if (!uid) {
      setSavedAddresses([]);
      return;
    }
    const unsub = subscribeToCustomerAddresses((list) => {
      setSavedAddresses(list || []);
    }, uid);
    return () => unsub();
  }, [isOpen, currentUser?.id]);

  // Prefill editingRequest, initialData, or detect saved draft when opened
  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(1);
    setPublishedRequestId(null);
    setAiNotice(null);

    if (editingRequest) {
      setRequestTitle(editingRequest.title || '');
      setDescription(editingRequest.rawDescription || '');
      setSelectedCategory(editingRequest.category || 'Leather Bags & Goods');
      setBudgetMax(editingRequest.budgetMax || '');
      setDeadlineDays(editingRequest.deadlineDays || 7);
      setCustomerCity(editingRequest.customerCity || currentUser?.city || '');
      setCustomerState(editingRequest.customerState || currentUser?.state || '');
      setCustomerCountry(editingRequest.customerCountry || 'India');
      setPreferredCreatorType(editingRequest.preferredCreatorType || 'any');
      setCustomerPincode(editingRequest.customerPincode || currentUser?.pincode || '');
      setDeliveryLat(editingRequest.customerLatitude);
      setDeliveryLng(editingRequest.customerLongitude);
      setSpecSize(editingRequest.requestedSize && editingRequest.requestedSize !== 'Standard / Custom' ? editingRequest.requestedSize : 'Not sure');
      setSpecColor(editingRequest.requestedColor && editingRequest.requestedColor !== 'Custom Preference' ? editingRequest.requestedColor : 'Not sure');
      setQualityTier(editingRequest.qualityTier || 'Good Quality');
      setQuantity(editingRequest.quantity || 1);
      const imgs = editingRequest.referenceImages && editingRequest.referenceImages.length > 0
        ? editingRequest.referenceImages
        : editingRequest.referenceImage
          ? [editingRequest.referenceImage]
          : [];
      setReferenceImages(imgs);
      setSavedDraftData(null);
      return;
    }

    if (initialData) {
      setRequestTitle(initialData.title || '');
      setDescription(initialData.description || '');
      if (initialData.category) setSelectedCategory(initialData.category);
      if (initialData.budgetMax) setBudgetMax(initialData.budgetMax);
      if (initialData.imageUrl) setReferenceImages([initialData.imageUrl]);
      else setReferenceImages([]);
      if (initialData.deadlineDays) setDeadlineDays(initialData.deadlineDays);
      setSavedDraftData(null);
      return;
    }

    // Fresh create mode: reset to clean defaults and check for local draft
    setRequestTitle('');
    setDescription('');
    setBudgetMax('');
    setDeadlineDays(7);
    setQuantity(1);
    setReferenceImages([]);
    setSpecMaterial('Not sure');
    setSpecSize('Not sure');
    setSpecColor('Not sure');
    setSpecFinish('Not sure');
    setSpecFabric('Not sure');
    setSpecFit('Not sure');
    setSpecGarmentType('Not sure');
    setCustomerCity(currentUser?.city || '');
    setCustomerState(currentUser?.state || '');
    setCustomerPincode(currentUser?.pincode || '');
    setDeliveryLat(currentUser?.latitude);
    setDeliveryLng(currentUser?.longitude);

    try {
      const rawDraft = localStorage.getItem('nviel_custom_request_draft');
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && (parsed.description || parsed.title)) {
          setSavedDraftData(parsed);
        } else {
          setSavedDraftData(null);
        }
      } else {
        setSavedDraftData(null);
      }
    } catch {
      setSavedDraftData(null);
    }
  }, [editingRequest, initialData, isOpen]);

  const handleRestoreDraft = () => {
    if (!savedDraftData) return;
    if (savedDraftData.title) setRequestTitle(savedDraftData.title);
    if (savedDraftData.description) setDescription(savedDraftData.description);
    if (savedDraftData.category) setSelectedCategory(savedDraftData.category);
    if (savedDraftData.budgetMax !== undefined) setBudgetMax(savedDraftData.budgetMax);
    if (savedDraftData.deadlineDays) setDeadlineDays(savedDraftData.deadlineDays);
    if (Array.isArray(savedDraftData.referenceImages)) setReferenceImages(savedDraftData.referenceImages);
    if (savedDraftData.specMaterial) setSpecMaterial(savedDraftData.specMaterial);
    if (savedDraftData.specSize) setSpecSize(savedDraftData.specSize);
    if (savedDraftData.specColor) setSpecColor(savedDraftData.specColor);
    if (savedDraftData.specFinish) setSpecFinish(savedDraftData.specFinish);
    if (savedDraftData.specFabric) setSpecFabric(savedDraftData.specFabric);
    if (savedDraftData.specFit) setSpecFit(savedDraftData.specFit);
    if (savedDraftData.specGarmentType) setSpecGarmentType(savedDraftData.specGarmentType);
    setSavedDraftData(null);
    triggerHaptic('success');
  };

  // Initialize Speech Recognizer
  useEffect(() => {
    recognizerRef.current = new SuperiorSpeechRecognizer(
      (text, _isFinal) => {
        if (text) {
          setDescription((prev) => {
            const clean = text.trim();
            if (prev.endsWith(clean)) return prev;
            return prev ? `${prev} ${clean}` : clean;
          });
        }
      },
      (listening, notice) => {
        setIsListening(listening);
        setSpeechNotice(notice);
      },
      (volume) => {
        setVolumeMeter(volume);
      },
      language
    );

    return () => {
      recognizerRef.current?.stopListening();
    };
  }, [language]);

  // Smart Category Detection based on description text
  useEffect(() => {
    if (!description.trim() || description.length < 6) {
      setAiDetectedCategory(null);
      return;
    }

    const lower = description.toLowerCase();
    let suggested: Version1Category | null = null;

    if (/\b(leather|wallet|belt|satchel|messenger|briefcase|tote bag|duffle)\b/i.test(lower)) {
      suggested = 'Leather Bags & Goods';
    } else if (/\b(woven|handloom|macrame|jute|crochet|boho bag)\b/i.test(lower)) {
      suggested = 'Woven & Handloomed Bags';
    } else if (/\b(t-shirt|tshirt|shirt|hoodie|jacket|dress|cloth|fabric|outfit|denim|embroidery|kurta)\b/i.test(lower)) {
      suggested = 'Personalized Clothing';
    } else if (/\b(phone|cover|mobile|iphone|samsung|case)\b/i.test(lower)) {
      suggested = 'Personalized Phone Cases';
    } else if (/\b(wall|painting|canvas|art|decor|mural|poster|frame)\b/i.test(lower)) {
      suggested = 'Wall Art';
    } else if (/\b(sketch|drawing|charcoal|portrait|pencil|illustration)\b/i.test(lower)) {
      suggested = 'Sketches';
    } else if (/\b(resin|clock|coaster|ocean resin|tray|keychain)\b/i.test(lower)) {
      suggested = 'Resin Art';
    } else if (/\b(clay|craft|wooden|wood|plushie|toy|sculpture|nameplate|crafts|3d print)\b/i.test(lower)) {
      suggested = 'Handmade Crafts';
    }

    if (suggested && suggested !== selectedCategory) {
      setAiDetectedCategory(suggested);
    } else {
      setAiDetectedCategory(null);
    }
  }, [description, selectedCategory]);

  const toggleVoiceInput = () => {
    unlockAudioContext();
    if (isListening) {
      recognizerRef.current?.stopListening();
    } else {
      recognizerRef.current?.startListening(language);
    }
  };

  // Image Helper Functions
  const addImageToGallery = (imgUrl: string) => {
    if (!imgUrl) return;
    setReferenceImages((prev) => {
      if (prev.includes(imgUrl)) return prev;
      if (prev.length >= 5) return [imgUrl, ...prev.slice(0, 4)];
      return [...prev, imgUrl];
    });
  };

  const removeImageFromGallery = (index: number) => {
    setReferenceImages((prev) => prev.filter((_, i) => i !== index));
  };

  const moveImageOrder = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= referenceImages.length) return;
    const updated = [...referenceImages];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setReferenceImages(updated);
  };

  const handleGalleryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsCompressingPhoto(true);
    try {
      for (const file of files) {
        const compressed = await compressImageFile(file, {
          maxWidth: 1400,
          maxHeight: 1400,
          quality: 0.84,
          targetFormat: 'image/jpeg'
        });
        addImageToGallery(compressed.dataUrl);
        setImageSourceLabel(`${file.name} (-${compressed.compressionRatio}%)`);
      }
    } catch (err) {
      for (const file of files) {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            addImageToGallery(reader.result);
            setImageSourceLabel(file.name);
          }
        };
        reader.readAsDataURL(file);
      }
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  // Subtle AI Request Enhancer Action
  const handleEnhanceDescriptionWithAi = async () => {
    if (!description.trim()) return;
    setIsEnhancingPrompt(true);
    setAiNotice(null);
    triggerHaptic('light');

    try {
      const token = getActiveSessionToken();
      const res = await fetch('/api/ai/enhance-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        body: JSON.stringify({
          description: description.trim(),
          category: selectedCategory,
          budgetMax: budgetMax || undefined,
          deadlineDays: deadlineDays || undefined,
          customerCity,
          customerState
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'AI Assistant is currently unavailable.');
      }
      if (data.enhancedDescription) setDescription(data.enhancedDescription);
      if (data.enhancedTitle) setRequestTitle(data.enhancedTitle);
      if (data.suggestedCategory && CATEGORY_OPTIONS.some((c) => c.name === data.suggestedCategory)) {
        setSelectedCategory(data.suggestedCategory as Version1Category);
      }
      if (data.suggestedBudgetMax && !budgetMax) setBudgetMax(data.suggestedBudgetMax);
      if (data.suggestedDeadlineDays && deadlineDays === 7) setDeadlineDays(data.suggestedDeadlineDays);
      if (data.missingFields && Array.isArray(data.missingFields)) setAiMissingFields(data.missingFields);
      triggerHaptic('success');
    } catch (err: any) {
      setAiNotice(err?.message || 'Unable to connect to the AI Assistant right now. You can edit your description manually.');
    } finally {
      setIsEnhancingPrompt(false);
    }
  };

  // AI Concept Image Generator
  const generateSimilarAiImages = async (customStyle?: string) => {
    if (!description.trim()) return;
    setIsGeneratingAiImages(true);
    setAiNotice(null);
    triggerHaptic('light');

    const styleToUse = customStyle || selectedAiStyle;
    const stylePrefixes: Record<string, string> = {
      studio: 'photorealistic studio product photograph 8k clean lighting',
      artisan: 'handcrafted artisan workshop detail texture closeup',
      sketch: 'artisan blueprint sketch architectural technical drawing',
      luxury: 'luxury display showcase elegant cinematic lighting'
    };

    const styleDesc = stylePrefixes[styleToUse] || stylePrefixes.studio;
    const finalPrompt = `${selectedCategory}: ${description} - ${styleDesc}`;

    try {
      const token = getActiveSessionToken();
      const res = await fetch('/api/ai/generate-concept-images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        body: JSON.stringify({ prompt: finalPrompt, count: 3 })
      });

      const data = await res.json();
      if (!res.ok || !data.images || !Array.isArray(data.images) || data.images.length === 0) {
        throw new Error(data?.error || 'AI image preview service is currently unavailable.');
      }
      setAiGeneratedImages(data.images);
    } catch (err: any) {
      setAiNotice(err?.message || 'AI image preview service is currently unavailable. Please upload your own reference photo or sketch above.');
    } finally {
      setIsGeneratingAiImages(false);
    }
  };

  // Save Draft Action
  const handleSaveDraft = () => {
    try {
      const draftData = {
        title: requestTitle,
        description,
        category: selectedCategory,
        budgetMax,
        deadlineDays,
        referenceImages,
        specMaterial,
        specSize,
        specColor,
        specFinish,
        specFabric,
        specFit,
        specGarmentType,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem('nviel_custom_request_draft', JSON.stringify(draftData));
      setDraftSavedToast(true);
      triggerHaptic('success');
      setTimeout(() => setDraftSavedToast(false), 3000);
    } catch (e) {
      console.warn('Draft save error:', e);
    }
  };

  // Final Publish Handler (Submits to real backend)
  const handleFinalPublish = async () => {
    const cleanDesc = sanitizeInput(description.trim());
    if (!cleanDesc) return;

    setIsSubmitting(true);
    triggerHaptic('medium');

    try {
      let aiResult = null;
      try {
        const token = getActiveSessionToken();
        const res = await fetch('/api/ai/parse-request', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
          },
          body: JSON.stringify({
            ideaDescription: cleanDesc,
            customerCity,
            customerState
          })
        });

        if (res.ok) {
          aiResult = await res.json();
        }
      } catch (_e) {
        // Fallback parse
      }

      const reqTitle = requestTitle.trim()
        ? requestTitle.trim()
        : selectedCategory === 'Other' && otherCategoryText.trim()
        ? otherCategoryText.trim()
        : (aiResult?.title || description.slice(0, 40) + '...');

      const reqSubCat = selectedCategory === 'Other' && otherCategoryText.trim()
        ? otherCategoryText.trim()
        : (aiResult?.subCategory || 'Custom Creation');

      const storedUserRaw = typeof window !== 'undefined' ? localStorage.getItem('nviel_current_user') : null;
      let storedUser: any = null;
      if (storedUserRaw) {
        try { storedUser = JSON.parse(storedUserRaw); } catch {}
      }
      let activeSession: any = null;
      try {
        const sessRaw = localStorage.getItem('nviel_active_session');
        if (sessRaw) activeSession = JSON.parse(sessRaw);
      } catch {}

      const effectiveEmail =
        currentUser?.email ||
        storedUser?.email ||
        activeSession?.email ||
        (typeof window !== 'undefined' ? localStorage.getItem('nviel_user_email') : null) ||
        undefined;

      const effectiveId =
        currentUser?.id ||
        storedUser?.id ||
        activeSession?.userId ||
        (effectiveEmail ? `user-${effectiveEmail.toLowerCase().replace(/[^a-z0-9]/g, '_')}` : undefined);

      const effectiveName =
        currentUser?.name ||
        storedUser?.name ||
        activeSession?.name ||
        (effectiveEmail ? effectiveEmail.split('@')[0] : 'Customer');

      const packedKeyDetails = Array.from(
        new Set(
          [
            specGarmentType !== 'Not sure' ? `Garment: ${specGarmentType}` : null,
            specFabric !== 'Not sure' ? `Fabric: ${specFabric}` : null,
            specFit !== 'Not sure' ? `Fit: ${specFit}` : null,
            specMaterial !== 'Not sure' ? `Material: ${specMaterial}` : null,
            specFinish !== 'Not sure' ? `Finish: ${specFinish}` : null,
            specSize !== 'Not sure' ? `Size: ${specSize}` : null,
            specColor !== 'Not sure' ? `Color: ${specColor}` : null,
            ...(Array.isArray(aiResult?.keyDetails) ? aiResult.keyDetails : [])
          ].filter(Boolean) as string[]
        )
      );

      if (editingRequest && onUpdateRequest) {
        await onUpdateRequest(editingRequest.id, {
          title: reqTitle,
          rawDescription: description,
          category: selectedCategory,
          subCategory: reqSubCat,
          customerCountry: effectiveCountry,
          isInternationalOrder: isInternationalBuyer,
          preferredCreatorType,
          customerCity,
          customerState,
          customerPincode,
          customerLatitude: deliveryLat,
          customerLongitude: deliveryLng,
          isLiveGpsVerified: typeof deliveryLat === 'number' && typeof deliveryLng === 'number',
          budgetMax: Number(budgetMax) || editingRequest.budgetMax || 3000,
          deadlineDays: Number(deadlineDays) || 7,
          requestedSize: specSize !== 'Not sure' ? specSize : editingRequest.requestedSize || 'Standard / Custom',
          requestedColor: specColor !== 'Not sure' ? specColor : editingRequest.requestedColor || 'Custom Preference',
          qualityTier,
          referenceImage: referenceImages[0] || undefined,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
          quantity: quantity || 1,
          aiSpecs: packedKeyDetails.length > 0 || aiResult
            ? {
                title: aiResult?.title || reqTitle,
                category: aiResult?.category || selectedCategory,
                subCategory: aiResult?.subCategory || reqSubCat,
                keyDetails: packedKeyDetails,
                suggestedTags: aiResult?.suggestedTags || [selectedCategory],
                estimatedMinPrice: aiResult?.estimatedMinPrice || editingRequest.aiSpecs?.estimatedMinPrice || 1000,
                estimatedMaxPrice: aiResult?.estimatedMaxPrice || Number(budgetMax) || 5000,
                aiAdviceNote: aiResult?.aiAdviceNote || editingRequest.aiSpecs?.aiAdviceNote || '',
                radiusPlan: aiResult?.radiusPlan || editingRequest.aiSpecs?.radiusPlan || []
              }
            : editingRequest.aiSpecs
        });

        setPublishedRequestId(editingRequest.id);
        setCurrentStep(6);
        triggerHaptic('success');
        return;
      }

      const generatedId = `req-${Date.now().toString(36)}-${Math.random().toString(36).substr(2, 4)}`;

      onSubmitRequest({
        title: reqTitle,
        rawDescription: description,
        category: selectedCategory,
        subCategory: reqSubCat,
        customerName: effectiveName,
        customerEmail: effectiveEmail,
        customerId: effectiveId,
        customerCountry: effectiveCountry,
        isInternationalOrder: isInternationalBuyer,
        preferredCreatorType,
        customerCity,
        customerState,
        customerPincode,
        customerLatitude: deliveryLat,
        customerLongitude: deliveryLng,
        isLiveGpsVerified: typeof deliveryLat === 'number' && typeof deliveryLng === 'number',
        budgetMax: Number(budgetMax) || (aiResult?.estimatedMaxPrice || 3000),
        deadlineDays: Number(deadlineDays) || 7,
        requestedSize: specSize !== 'Not sure' ? specSize : 'Standard / Custom',
        requestedColor: specColor !== 'Not sure' ? specColor : 'Custom Preference',
        qualityTier: qualityTier,
        referenceImage: referenceImages[0] || undefined,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        quantity: quantity || 1,
        matchingRadiusStage: isInternationalBuyer ? 'all_india' : 'same_city',
        targetHourSlot: '9:00 AM - 10:00 AM',
        escrowStatus: 'unfunded',
        aiSpecs: (aiResult || packedKeyDetails.length > 0) ? {
          title: aiResult?.title || reqTitle,
          category: aiResult?.category || selectedCategory,
          subCategory: aiResult?.subCategory || reqSubCat,
          keyDetails: packedKeyDetails,
          suggestedTags: aiResult?.suggestedTags || [selectedCategory],
          estimatedMinPrice: aiResult?.estimatedMinPrice || 1000,
          estimatedMaxPrice: aiResult?.estimatedMaxPrice || Number(budgetMax) || 5000,
          aiAdviceNote: aiResult?.aiAdviceNote || '',
          radiusPlan: aiResult?.radiusPlan || []
        } : undefined
      });

      setPublishedRequestId(generatedId);
      setCurrentStep(6);
      triggerHaptic('success');
      localStorage.removeItem('nviel_custom_request_draft');
    } catch (err) {
      console.error('Error publishing custom request:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Render Category Specific Controls for Step 3 (DETAILS)
  const renderCategorySpecifications = () => {
    switch (selectedCategory) {
      case 'Leather Bags & Goods':
        return (
          <div className="space-y-4 animate-in fade-in">
            {/* Material */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Leather Grade / Material
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Full-grain Leather', 'Top-grain Leather', 'Suede / Nubuck', 'Vegan / Faux Leather', 'Not sure'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSpecMaterial(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specMaterial === m
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Size & Capacity
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Compact / Wallet', 'Medium (Daily Carry)', 'Large (15" Laptop)', 'Overnight / Duffle', 'Not sure'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpecSize(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specSize === s
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Color */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Leather Color Tone
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Dark Tan / Brown', 'Classic Black', 'Cognac / Saddle', 'Olive Green', 'Not sure'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSpecColor(c)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specColor === c
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Finish */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Finish & Stitching Style
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Matte Antique', 'Polished High Gloss', 'Vintage Distressed', 'Contrast Brass Thread', 'Not sure'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSpecFinish(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specFinish === f
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'Personalized Clothing':
        return (
          <div className="space-y-4 animate-in fade-in">
            {/* Garment Type */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Garment Type
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['T-Shirt / Hoodie', 'Painted Denim Jacket', 'Bespoke Dress / Kurta', 'Custom Outfit / Suit', 'Not sure'].map((gt) => (
                  <button
                    key={gt}
                    type="button"
                    onClick={() => setSpecGarmentType(gt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specGarmentType === gt
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {gt}
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Standard Size / Fit
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Small (S)', 'Medium (M)', 'Large (L)', 'XL / XXL', 'Custom Measurements', 'Not sure'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpecSize(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specSize === s
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Fabric */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Fabric Material
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['100% Organic Cotton', 'Heavyweight Denim', 'Pure Silk / Satin', 'Handloom Linen', 'Not sure'].map((fb) => (
                  <button
                    key={fb}
                    type="button"
                    onClick={() => setSpecFabric(fb)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specFabric === fb
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {fb}
                  </button>
                ))}
              </div>
            </div>

            {/* Fit */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Silhouette & Fit
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Oversized Drop-Shoulder', 'Regular Everyday Fit', 'Slim Tailored', 'Not sure'].map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setSpecFit(ft)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specFit === ft
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {ft}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'Wall Art':
      case 'Sketches':
        return (
          <div className="space-y-4 animate-in fade-in">
            {/* Medium */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Art Medium / Canvas
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Stretched Cotton Canvas', 'Textured Wood Board', 'Charcoal & Graphite Paper', 'Framed Fine Art Print', 'Not sure'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSpecMaterial(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specMaterial === m
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Dimensions */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Artwork Dimensions
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Compact (A4 / 8"x10")', 'Medium (A3 / 12"x16")', 'Large (18"x24")', 'Statement (24"x36"+)', 'Not sure'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpecSize(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specSize === s
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Art Style */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Artistic Style
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Modern Minimalist', 'Hyper-Realistic Portrait', 'Abstract Texture', 'Traditional Indian Motif', 'Not sure'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSpecFinish(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specFinish === f
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'Resin Art':
      case 'Personalized Phone Cases':
        return (
          <div className="space-y-4 animate-in fade-in">
            {/* Base Material */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Resin Base & Model
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Pressed Floral Clear Resin', 'Ocean Wave Epoxy', 'Geode Marble Resin', 'Hard Polycarbonate Case', 'Not sure'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSpecMaterial(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specMaterial === m
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Finish */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Accent & Finish
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['High-Gloss Crystal', 'Gold Flake Inlay', 'Brass Numbers & Hands', 'Matte Smooth Touch', 'Not sure'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSpecFinish(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specFinish === f
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-4 animate-in fade-in">
            {/* Material */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Primary Material
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Teak / Rosewood', 'Polymer Clay', 'Natural Jute / Yarn', 'Metal / Brass', 'Not sure'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSpecMaterial(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specMaterial === m
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Item Dimensions
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Small (<6 in)', 'Medium (6-12 in)', 'Large (12-24 in)', 'Not sure'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpecSize(s)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      specSize === s
                        ? 'bg-teal-900 text-amber-300 ring-2 ring-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-teal-950/80 dark:bg-black/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto smooth-scroll">
      <div className="bg-slate-50 dark:bg-[#0A1224] text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 dark:border-teal-800/50 overflow-hidden max-h-[94dvh] sm:max-h-[90dvh] h-[94dvh] sm:h-auto flex flex-col my-0 sm:my-6 animate-in slide-in-from-bottom-4 duration-300">
        
        {/* Mobile Pull Handle */}
        <div 
          {...swipeHandlers}
          className="sm:hidden bg-teal-950 dark:bg-[#070D1B] pt-3 pb-1.5 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-teal-900/40"
        >
          <div className="w-12 h-1 bg-amber-400/80 rounded-full" />
        </div>

        {/* Modal Top Brand Bar */}
        <div className="bg-teal-950 dark:bg-[#070D1B] text-white px-5 py-3.5 flex items-center justify-between shrink-0 border-b border-teal-900/60">
          <div className="flex items-center space-x-2.5">
            <NvielLogo variant="icon" size="sm" />
            <span className="text-xs font-semibold tracking-widest uppercase text-amber-400">
              Custom Creation Studio
            </span>
          </div>

          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full bg-teal-900/60 hover:bg-teal-900 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Step Indicator Header (Progressive Disclosure) */}
        {currentStep < 6 && (
          <div className="bg-white dark:bg-[#0F1A30] px-5 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="flex items-center justify-between text-[11px] font-semibold mb-2 text-slate-600 dark:text-slate-300">
              <span className="text-teal-700 dark:text-cyan-400 tracking-wide uppercase tabular-nums">
                Step 0{currentStep} of 05
              </span>
              <span className="text-slate-700 dark:text-slate-200 font-semibold">
                {currentStep === 1 && 'Idea'}
                {currentStep === 2 && 'Inspiration'}
                {currentStep === 3 && 'Details'}
                {currentStep === 4 && 'Budget & Delivery'}
                {currentStep === 5 && 'Review'}
              </span>
            </div>

            {/* Progress Bar Track */}
            <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
              <div 
                className="bg-gradient-to-r from-teal-600 via-teal-500 to-amber-400 h-full transition-all duration-300 ease-out rounded-full"
                style={{ width: `${(currentStep / 5) * 100}%` }}
              />
            </div>

            {/* Interactive Step Chips */}
            <div className="flex items-center justify-between gap-1 mt-2.5 pt-1 overflow-x-auto scrollbar-none">
              {[
                { id: 1, label: 'Idea' },
                { id: 2, label: 'Inspiration' },
                { id: 3, label: 'Details' },
                { id: 4, label: 'Budget' },
                { id: 5, label: 'Review' },
              ].map((st) => {
                const isActive = st.id === currentStep;
                const isPassed = st.id < currentStep;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (isPassed || (st.id === 2 && description.trim())) {
                        setCurrentStep(st.id as any);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap flex items-center gap-1 ${
                      isActive
                        ? 'bg-teal-900 text-amber-300 shadow-2xs'
                        : isPassed
                        ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 cursor-pointer'
                        : 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isPassed ? <Check className="w-3 h-3 text-teal-600 dark:text-teal-400 stroke-[3]" /> : <span>{st.id}.</span>}
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step Content Scroll Container */}
        <div className="flex flex-col flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          
          {/* -------------------------------------------------- */}
          {/* SCREEN 01 — IDEA */}
          {/* -------------------------------------------------- */}
          {currentStep === 1 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  {editingRequest ? 'Update your custom request.' : 'Bring your idea to life.'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {editingRequest
                    ? 'Modify your specifications, inspiration, or budget before accepting an artisan proposal.'
                    : 'Describe what you want crafted. You don’t need technical terms — we’ll match you with the right Indian creator.'}
                </p>
              </div>

              {savedDraftData && !editingRequest && !initialData && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                      Saved Draft Found {savedDraftData.savedAt ? `(${formatDisplayDateTime(savedDraftData.savedAt)})` : ''}
                    </p>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300/90 truncate">
                      {savedDraftData.title || savedDraftData.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem('nviel_custom_request_draft');
                        setSavedDraftData(null);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreDraft}
                      className="px-3 py-1.5 bg-teal-900 hover:bg-teal-950 text-amber-300 text-[11px] font-bold rounded-xl shadow-xs cursor-pointer"
                    >
                      Restore Draft
                    </button>
                  </div>
                </div>
              )}

              {/* Main Natural Language Input Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    What would you like crafted? *
                  </label>

                  {/* Subtle Secondary AI & Voice Buttons */}
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-all border cursor-pointer ${
                        isListening
                          ? 'bg-red-500 text-white border-red-600 animate-pulse shadow-md'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-500 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Dictate your request naturally"
                    >
                      {isListening ? (
                        <>
                          <MicOff className="w-3.5 h-3.5 text-white" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-teal-600 dark:text-cyan-400" />
                          <span>Voice Input</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!description.trim() || isEnhancingPrompt}
                      onClick={handleEnhanceDescriptionWithAi}
                      className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
                      title="Subtly enrich prompt & extract specifications"
                    >
                      {isEnhancingPrompt ? (
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-600" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-amber-500" />
                      )}
                      <span>AI Assist</span>
                    </button>
                  </div>
                </div>

                {speechNotice && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
                    <span>{speechNotice}</span>
                    {isListening && (
                      <div className="flex items-end gap-0.5 h-3">
                        <span className="w-1 bg-amber-600 rounded-full transition-all duration-150" style={{ height: `${Math.max(25, volumeMeter)}%` }} />
                        <span className="w-1 bg-amber-600 rounded-full transition-all duration-150" style={{ height: `${Math.max(15, volumeMeter * 0.8)}%` }} />
                        <span className="w-1 bg-amber-600 rounded-full transition-all duration-150" style={{ height: `${Math.max(35, volumeMeter * 1.2)}%` }} />
                      </div>
                    )}
                  </div>
                )}

                {aiNotice && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
                    {aiNotice}
                  </div>
                )}

                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your idea naturally… (e.g., I want a dark brown handcrafted leather backpack with my initials and space for a 15-inch laptop)"
                  className="w-full p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-slate-100 placeholder-slate-400 text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none shadow-xs transition-all"
                />
              </div>

              {/* Optional Title Field (Not Dominating) */}
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Custom Item Title (Optional)
                </label>
                <input
                  type="text"
                  value={requestTitle}
                  onChange={(e) => setRequestTitle(e.target.value)}
                  placeholder="e.g., Handstitched Leather Laptop Messenger Bag"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              {/* Category Detection / Quick Category Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Product Category
                </label>
                
                {aiDetectedCategory && (
                  <div className="mb-2 p-2.5 bg-teal-500/10 border border-teal-500/30 rounded-xl flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-teal-900 dark:text-cyan-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Suggested Category: <strong>{aiDetectedCategory}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(aiDetectedCategory);
                        setAiDetectedCategory(null);
                      }}
                      className="px-2.5 py-1 bg-teal-900 text-amber-300 text-[10px] font-black rounded-lg cursor-pointer"
                    >
                      Confirm Category
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {CATEGORY_OPTIONS.map((cat) => {
                    const isSelected = selectedCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => setSelectedCategory(cat.name)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between space-x-2 ${
                          isSelected
                            ? 'bg-teal-900 text-white border-teal-700 shadow-xs ring-1 ring-amber-400/50'
                            : cat.isUpcoming
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200 border-amber-300 dark:border-amber-800/80 hover:border-amber-500'
                            : 'bg-white dark:bg-[#0E182E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-teal-400'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {renderCategoryIcon(cat.icon, isSelected)}
                          <span className="text-xs font-semibold line-clamp-2">{cat.name}</span>
                        </div>
                        {cat.isUpcoming && (
                          <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-md shrink-0 whitespace-nowrap ${
                            isSelected ? 'bg-amber-400 text-slate-950' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/40'
                          }`}>
                            Upcoming
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Notice for Upcoming Categories */}
                {CATEGORY_OPTIONS.find((c) => c.name === selectedCategory)?.isUpcoming && (
                  <div className="mt-2.5 p-3 rounded-xl bg-amber-500/15 border border-amber-400/60 text-amber-950 dark:text-amber-200 text-xs font-medium flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      <strong>{selectedCategory}</strong> is launching soon. Post your specifications now to reserve early matching with verified artisans.
                    </span>
                  </div>
                )}
              </div>

              {/* Primary CTA */}
              <div className="pt-3">
                <button
                  type="button"
                  disabled={!description.trim()}
                  onClick={() => {
                    triggerHaptic('light');
                    setCurrentStep(2);
                  }}
                  className={`w-full py-3.5 px-5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    !description.trim()
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-teal-800 via-teal-700 to-teal-900 hover:from-teal-900 hover:to-slate-900 text-white shadow-lg shadow-teal-900/20 active:scale-98'
                  }`}
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- */}
          {/* SCREEN 02 — INSPIRATION */}
          {/* -------------------------------------------------- */}
          {currentStep === 2 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  Show us what you have in mind.
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Photos, sketches, and references help creators understand your vision accurately.
                </p>
              </div>

              {/* Upload Grid Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="p-4 bg-white dark:bg-[#0E182E] border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:scale-102 group">
                  <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-700 dark:text-cyan-400 mb-2 group-hover:scale-110 transition-transform">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-black text-slate-900 dark:text-slate-100">+ Add Photos</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">Upload gallery images</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleGalleryImageUpload}
                    className="hidden"
                  />
                </label>

                <label className="p-4 bg-white dark:bg-[#0E182E] border border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-500 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:scale-102 group">
                  <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-2 group-hover:scale-110 transition-transform">
                    <Camera className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-black text-slate-900 dark:text-slate-100">+ Take Photo</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">Snap instant photo</span>
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleGalleryImageUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => generateSimilarAiImages('sketch')}
                  disabled={isGeneratingAiImages || !description.trim()}
                  className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 hover:border-teal-500 rounded-2xl flex flex-col items-center justify-center text-center transition-all hover:scale-102 group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-10 h-10 rounded-full bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-sky-600 dark:text-sky-400 mb-2 group-hover:scale-110 transition-transform">
                    <Pencil className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-black text-slate-900 dark:text-slate-100">+ Add Sketch</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">Generate concept sketch</span>
                </button>

                <button
                  type="button"
                  onClick={() => generateSimilarAiImages('studio')}
                  disabled={isGeneratingAiImages || !description.trim()}
                  className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 hover:border-amber-500 rounded-2xl flex flex-col items-center justify-center text-center transition-all hover:scale-102 group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 mb-2 group-hover:scale-110 transition-transform">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-black text-slate-900 dark:text-slate-100">+ AI Reference</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">Generate visual preview</span>
                </button>
              </div>

              {isCompressingPhoto && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-900 dark:text-amber-200 font-bold flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Compressing photo for fast upload...</span>
                </div>
              )}

              {aiNotice && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-200 font-bold">
                  {aiNotice}
                </div>
              )}

              {/* Uploaded Images Gallery Thumbnails */}
              {referenceImages.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-black text-slate-800 dark:text-slate-200">
                    Uploaded References ({referenceImages.length}/5)
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {referenceImages.map((imgUrl, index) => (
                      <div key={index} className="relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black group">
                        <img src={imgUrl} alt={`Ref ${index + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLightboxImageUrl(imgUrl)}
                            className="p-1.5 bg-white/80 hover:bg-white text-slate-900 rounded-full cursor-pointer"
                            title="Preview"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeImageFromGallery(index)}
                            className="p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Concept Suggestions */}
              {aiGeneratedImages.length > 0 && (
                <div className="p-3.5 bg-teal-950 rounded-2xl text-white space-y-2">
                  <span className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Concept References — Click to add
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {aiGeneratedImages.map((url, i) => {
                      const isAdded = referenceImages.includes(url);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => addImageToGallery(url)}
                          className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                            isAdded ? 'border-amber-400 ring-2 ring-amber-400' : 'border-teal-900 hover:border-amber-400'
                          }`}
                        >
                          <img src={url} alt={`Concept ${i}`} className="w-full h-full object-cover" />
                          {isAdded && (
                            <div className="absolute top-1 right-1 bg-amber-500 text-teal-950 p-0.5 rounded-full">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Navigation CTAs */}
              <div className="flex items-center justify-between pt-3 gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-4 py-3 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Back
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setCurrentStep(3);
                    }}
                    className="px-4 py-3 rounded-2xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer"
                  >
                    Skip for now
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setCurrentStep(3);
                    }}
                    className="py-3 px-6 rounded-2xl text-xs font-black bg-teal-900 hover:bg-teal-950 text-white shadow-md transition-all cursor-pointer flex items-center space-x-1.5"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- */}
          {/* SCREEN 03 — DETAILS */}
          {/* -------------------------------------------------- */}
          {currentStep === 3 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  Refine your specifications.
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Tailored options for <strong>{selectedCategory}</strong>. Choose &ldquo;Not sure&rdquo; if you&rsquo;d like creator guidance.
                </p>
              </div>

              {/* Category-Aware Dynamic Form Fields */}
              <div className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl">
                {renderCategorySpecifications()}
              </div>

              {/* Quality Tier Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Craftsmanship Quality Tier
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQualityTier('Good Quality')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      qualityTier === 'Good Quality'
                        ? 'bg-teal-900 text-white border-teal-700 ring-1 ring-amber-400/50'
                        : 'bg-white dark:bg-[#0E182E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="font-bold text-xs">Standard Artisan Grade</div>
                    <div className="text-[11px] opacity-75 mt-0.5">High durability &amp; fine finish</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQualityTier('Medium Quality')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      qualityTier === 'Medium Quality'
                        ? 'bg-teal-900 text-white border-teal-700 ring-1 ring-amber-400/50'
                        : 'bg-white dark:bg-[#0E182E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="font-bold text-xs">Budget Friendly</div>
                    <div className="text-[11px] opacity-75 mt-0.5">Standard materials &amp; build</div>
                  </button>
                </div>
              </div>

              {/* Navigation CTAs */}
              <div className="flex items-center justify-between pt-3 gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-4 py-3 rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Back
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setCurrentStep(4);
                  }}
                  className="py-3 px-6 rounded-2xl text-xs font-bold bg-teal-900 hover:bg-teal-950 text-white shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- */}
          {/* SCREEN 04 — BUDGET & DELIVERY */}
          {/* -------------------------------------------------- */}
          {currentStep === 4 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  Set your budget &amp; delivery.
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Share your maximum budget, preferred delivery timeline, and destination.
                </p>
              </div>

              {/* Maximum Budget */}
              <div className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  What&rsquo;s your maximum budget? *
                </label>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-teal-700 dark:text-cyan-400 font-bold text-base">
                    ₹
                  </div>
                  <input
                    type="number"
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g., 5000"
                    className="w-full pl-9 pr-4 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Quick Budget Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {[1500, 3000, 5000, 8000, 15000, 25000].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBudgetMax(b)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap tabular-nums transition-all ${
                        budgetMax === b
                          ? 'bg-teal-900 text-amber-300 border-teal-700'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      ₹{b.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Delivery Timeframe */}
              <div className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  When do you need it? *
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { days: 3, label: 'Urgent (3 Days)' },
                    { days: 7, label: 'Standard (7 Days)' },
                    { days: 14, label: 'Relaxed (14 Days)' },
                    { days: 30, label: 'Flexible (30 Days)' }
                  ].map((d) => (
                    <button
                      key={d.days}
                      type="button"
                      onClick={() => setDeadlineDays(d.days)}
                      className={`p-3 rounded-xl border text-center font-semibold text-xs transition-all ${
                        deadlineDays === d.days
                          ? 'bg-teal-900 text-amber-300 border-teal-700 ring-1 ring-amber-400/50'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Delivery Location */}
              <div className="p-4 bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Delivery Destination
                  </label>
                  <button
                    type="button"
                    onClick={handleDetectDeliveryGPS}
                    disabled={isDetectingDeliveryGPS}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Navigation className={`w-3 h-3 ${isDetectingDeliveryGPS ? 'animate-spin' : ''}`} />
                    <span>{isDetectingDeliveryGPS ? 'Detecting...' : 'Use Live Location'}</span>
                  </button>
                </div>

                {deliveryGpsMessage && (
                  <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {deliveryGpsMessage}
                  </p>
                )}

                {savedAddresses.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Quick Select Saved Address
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {savedAddresses.map((addr) => {
                        const isMatched =
                          customerCity.toLowerCase() === addr.city.toLowerCase() &&
                          customerPincode === addr.pincode;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setCustomerCity(addr.city || '');
                              setCustomerState(addr.state || '');
                              setCustomerPincode(addr.pincode || '');
                              if (typeof addr.latitude === 'number') setDeliveryLat(addr.latitude);
                              if (typeof addr.longitude === 'number') setDeliveryLng(addr.longitude);
                              setDeliveryGpsMessage(`✓ Applied saved ${addr.type.toUpperCase()} address (${addr.city}, ${addr.pincode})`);
                              triggerHaptic('light');
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                              isMatched
                                ? 'bg-teal-900 text-amber-300 border-teal-700'
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                            }`}
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="uppercase">{addr.type}</span>
                            <span>· {addr.city} ({addr.pincode})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Country</label>
                    <select
                      value={customerCountry}
                      onChange={(e) => setCustomerCountry(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option value="India">India (Domestic Cascade)</option>
                      <option value="United States">United States (International)</option>
                      <option value="United Kingdom">United Kingdom (International)</option>
                      <option value="United Arab Emirates">United Arab Emirates (International)</option>
                      <option value="Canada">Canada (International)</option>
                      <option value="Australia">Australia (International)</option>
                      <option value="Singapore">Singapore (International)</option>
                      <option value="Germany">Germany (International)</option>
                      <option value="France">France (International)</option>
                      <option value="Japan">Japan (International)</option>
                      <option value="Other">Other Country</option>
                    </select>
                  </div>

                  {customerCountry === 'Other' ? (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Specify Country</label>
                      <input
                        type="text"
                        value={customCountryInput}
                        onChange={(e) => setCustomCountryInput(e.target.value)}
                        placeholder="e.g., Switzerland"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Creator Match Preference</label>
                      <select
                        value={preferredCreatorType}
                        onChange={(e) => setPreferredCreatorType(e.target.value as CreatorType | 'any')}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                      >
                        <option value="any">Auto-Match Best Indian Fit</option>
                        <option value="individual_artist">Independent Indian Artist</option>
                        <option value="small_business">Small Business Studio (India)</option>
                      </select>
                    </div>
                  )}
                </div>

                {customerCountry === 'Other' && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Creator Match Preference</label>
                    <select
                      value={preferredCreatorType}
                      onChange={(e) => setPreferredCreatorType(e.target.value as CreatorType | 'any')}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option value="any">Auto-Match Best Indian Fit</option>
                      <option value="individual_artist">Independent Indian Artist</option>
                      <option value="small_business">Small Business Studio (India)</option>
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">City</label>
                    <input
                      type="text"
                      value={customerCity}
                      onChange={(e) => setCustomerCity(e.target.value)}
                      placeholder={isInternationalBuyer ? 'e.g., London / New York' : 'e.g., Mumbai'}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      {isInternationalBuyer ? 'State / Province' : 'State'}
                    </label>
                    <input
                      type="text"
                      value={customerState}
                      onChange={(e) => setCustomerState(e.target.value)}
                      placeholder={isInternationalBuyer ? 'e.g., NY / Ontario' : 'e.g., Maharashtra'}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      {isInternationalBuyer ? 'ZIP / Postal Code' : 'Pincode'}
                    </label>
                    <input
                      type="text"
                      value={customerPincode}
                      onChange={(e) => setCustomerPincode(e.target.value)}
                      placeholder={isInternationalBuyer ? 'e.g., 10001 / SW1A' : 'e.g., 400001'}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/70 text-[11px] text-teal-900 dark:text-teal-200 flex items-start gap-2">
                  <Compass className="w-4 h-4 text-teal-700 dark:text-cyan-400 shrink-0 mt-0.5" />
                  <span>
                    {isInternationalBuyer
                      ? `International Order Routing: Matched directly across India to the highest skill-matched ${
                          preferredCreatorType === 'individual_artist'
                            ? 'Independent Indian Artist'
                            : preferredCreatorType === 'small_business'
                            ? 'Indian Small Business Studio'
                            : 'Indian Independent Artist or Small Business Studio'
                        } with export shipping readiness.`
                      : 'India Geo-Cascade Routing: Dispatches skill-matched Indian creators sequentially via Nearby GPS -> City -> Nearby Cities -> State -> Pan-India.'}
                  </span>
                </div>
              </div>

              {/* Navigation CTAs */}
              <div className="flex items-center justify-between pt-3 gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="px-4 py-3 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Back
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setCurrentStep(5);
                  }}
                  className="py-3 px-6 rounded-2xl text-xs font-black bg-teal-900 hover:bg-teal-950 text-white shadow-md transition-all cursor-pointer flex items-center space-x-1.5"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- */}
          {/* SCREEN 05 — REVIEW */}
          {/* -------------------------------------------------- */}
          {currentStep === 5 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  Review your request
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Verify your custom creation details before broadcasting to NVIEL verified creators.
                </p>
              </div>

              {/* Summary Card */}
              <div className="bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-sm">
                {/* Title & Category Header */}
                <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="text-[11px] font-semibold text-teal-700 dark:text-cyan-400">
                      {selectedCategory}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {requestTitle || selectedCategory}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(1)}
                    className="text-xs font-semibold text-teal-700 dark:text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>

                {/* Your Vision Description */}
                <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Your Vision</span>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="text-teal-700 dark:text-cyan-400 hover:underline text-[11px] font-semibold"
                    >
                      Edit
                    </button>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    {description}
                  </p>
                </div>

                {/* Inspiration Images */}
                {referenceImages.length > 0 && (
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                      <span>Inspiration ({referenceImages.length} attached)</span>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="text-teal-700 dark:text-cyan-400 hover:underline text-[11px] font-semibold"
                      >
                        Edit
                      </button>
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {referenceImages.map((img, i) => (
                        <img key={i} src={img} alt={`Ref ${i}`} className="w-12 h-12 object-cover rounded-xl border border-slate-200 dark:border-slate-700" />
                      ))}
                    </div>
                  </div>
                )}

                {/* Specifications Grid */}
                <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Specifications</span>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="text-teal-700 dark:text-cyan-400 hover:underline text-[11px] font-semibold"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Material</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{specMaterial}</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Size</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{specSize}</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Color Tone</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{specColor}</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Finish Style</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{specFinish}</span>
                    </div>
                  </div>
                </div>

                {/* Budget & Delivery Summary */}
                <div className="flex items-center justify-between gap-2 text-xs font-semibold pt-1">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-normal">Maximum Budget</span>
                    <span className="text-base font-bold text-teal-700 dark:text-cyan-400 tabular-nums">
                      ₹{budgetMax ? Number(budgetMax).toLocaleString('en-IN') : 'Flexible'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-normal">Timeline</span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">{deadlineDays} Days</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-normal">Delivery</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {customerCity ? `${customerCity}, ${effectiveCountry}` : effectiveCountry}
                    </span>
                  </div>
                </div>
              </div>

              {/* Trust Section */}
              <div className="p-4 bg-teal-950 rounded-2xl text-white space-y-1.5 border border-teal-800/60">
                <div className="flex items-center gap-2 text-amber-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold tracking-wide">Protected by Nviel Escrow</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Posting a request on NVIEL is free with no obligation. Verified Indian creators submit custom proposals, and payment is only committed once you select a creator.
                </p>
              </div>

              {/* Toast for Draft */}
              {draftSavedToast && (
                <div className="p-3 bg-emerald-500 text-white text-xs font-bold rounded-xl text-center animate-in fade-in">
                  Request draft saved locally
                </div>
              )}

              {/* Actions */}
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleFinalPublish}
                  className="w-full py-3.5 px-5 rounded-2xl text-sm font-bold bg-gradient-to-r from-teal-800 via-teal-700 to-amber-600 hover:from-teal-900 hover:to-amber-700 text-white shadow-xl flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>{editingRequest ? 'Saving Updates...' : 'Broadcasting Request...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>{editingRequest ? 'Save Request Changes' : 'Post Custom Request'}</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCurrentStep(4)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  >
                    Back
                  </button>

                  {!editingRequest && (
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      className="px-4 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      Save as Draft
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- */}
          {/* SCREEN 06 — POSTED SUCCESS ("Your request is live.") */}
          {/* -------------------------------------------------- */}
          {currentStep === 6 && (
            <div className="space-y-4 sm:space-y-6 text-center py-6 animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-teal-600 to-amber-400 text-white flex items-center justify-center mx-auto shadow-xl shadow-teal-900/30 ring-8 ring-teal-500/10">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white tracking-tight">
                  {editingRequest ? 'Your request has been updated.' : 'Your request is live.'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
                  {editingRequest
                    ? 'Verified creators can now view your updated requirements and tailor their proposals accordingly.'
                    : 'NVIEL is matching creators who can bring your idea to life. Verified Indian artisans and workshops are being notified.'}
                </p>
              </div>

              {/* Request Stats Box */}
              <div className="bg-white dark:bg-[#0E182E] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left max-w-sm mx-auto space-y-2.5 text-xs shadow-xs">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-slate-400 font-medium">Request Reference</span>
                  <span className="font-mono font-black text-teal-700 dark:text-cyan-400 uppercase">
                    {publishedRequestId || 'REQ-LIVE'}
                  </span>
                </div>

                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-slate-400 font-medium">Product Category</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCategory}</span>
                </div>

                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-slate-400 font-medium">Expected Proposals</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">2 to 6 hours</span>
                </div>

                <div className="flex justify-between items-center pt-0.5">
                  <span className="text-slate-400 font-medium">Escrow Protection</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    100% Escrow Secured
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToRequest && publishedRequestId) {
                      onNavigateToRequest(publishedRequestId);
                    } else {
                      onClose();
                    }
                  }}
                  className="w-full sm:w-1/2 py-3 px-4 rounded-2xl text-xs font-black bg-teal-900 hover:bg-teal-950 text-white shadow-md transition-all cursor-pointer"
                >
                  View Request
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onNavigateToGallery) {
                      onNavigateToGallery();
                    } else {
                      onClose();
                    }
                  }}
                  className="w-full sm:w-1/2 py-3 px-4 rounded-2xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
                >
                  Browse Art Gallery
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lightbox Preview Modal */}
        {lightboxImageUrl && (
          <div className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-4">
            <div className="relative max-w-2xl w-full">
              <button
                type="button"
                onClick={() => setLightboxImageUrl(null)}
                className="absolute -top-6 sm:p-8 right-0 p-2 text-white hover:text-amber-400 cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
              <img src={lightboxImageUrl} alt="Preview" className="w-full h-auto max-h-[80dvh] object-contain rounded-2xl border border-slate-700" />
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
