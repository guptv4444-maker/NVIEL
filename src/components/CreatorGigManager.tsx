import React, { useState, useEffect, useMemo } from 'react';
import { CreatorProfile, CreatorGig, Version1Category } from '../types';
import {
  Clock,
  Zap,
  Plus,
  CheckCircle2,
  ShieldCheck,
  Tag,
  Layers,
  Sparkles,
  Calendar,
  Grid,
  List,
  Check,
  AlertCircle,
  Radio,
  Trash2,
  Power,
  Settings2,
  History,
  Search,
  Filter,
  Lock,
  RefreshCw
} from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { stripCreatorPiiForFirestore } from '../lib/firestoreRequests';

interface CreatorGigManagerProps {
  creator: CreatorProfile;
  onUpdateCreatorGigs?: (updatedGigs: CreatorGig[]) => void;
  onToggleAcceptingRequests?: (isAccepting: boolean) => void;
}

const CATEGORY_OPTIONS: Version1Category[] = [
  'Personalized Clothing',
  'Personalized Phone Cases',
  'Leather Bags & Goods',
  'Woven & Handloomed Bags',
  'Wall Art',
  'Sketches',
  'Resin Art',
  'Handmade Crafts'
];

export const HOURLY_SLOTS = [
  { startHour: 0, endHour: 1, label: '12:00 AM - 1:00 AM' },
  { startHour: 1, endHour: 2, label: '1:00 AM - 2:00 AM' },
  { startHour: 2, endHour: 3, label: '2:00 AM - 3:00 AM' },
  { startHour: 3, endHour: 4, label: '3:00 AM - 4:00 AM' },
  { startHour: 4, endHour: 5, label: '4:00 AM - 5:00 AM' },
  { startHour: 5, endHour: 6, label: '5:00 AM - 6:00 AM' },
  { startHour: 6, endHour: 7, label: '6:00 AM - 7:00 AM' },
  { startHour: 7, endHour: 8, label: '7:00 AM - 8:00 AM' },
  { startHour: 8, endHour: 9, label: '8:00 AM - 9:00 AM' },
  { startHour: 9, endHour: 10, label: '9:00 AM - 10:00 AM' },
  { startHour: 10, endHour: 11, label: '10:00 AM - 11:00 AM' },
  { startHour: 11, endHour: 12, label: '11:00 AM - 12:00 PM' },
  { startHour: 12, endHour: 13, label: '12:00 PM - 1:00 PM' },
  { startHour: 13, endHour: 14, label: '1:00 PM - 2:00 PM' },
  { startHour: 14, endHour: 15, label: '2:00 PM - 3:00 PM' },
  { startHour: 15, endHour: 16, label: '3:00 PM - 4:00 PM' },
  { startHour: 16, endHour: 17, label: '4:00 PM - 5:00 PM' },
  { startHour: 17, endHour: 18, label: '5:00 PM - 6:00 PM' },
  { startHour: 18, endHour: 19, label: '6:00 PM - 7:00 PM' },
  { startHour: 19, endHour: 20, label: '7:00 PM - 8:00 PM' },
  { startHour: 20, endHour: 21, label: '8:00 PM - 9:00 PM' },
  { startHour: 21, endHour: 22, label: '9:00 PM - 10:00 PM' },
  { startHour: 22, endHour: 23, label: '10:00 PM - 11:00 PM' },
  { startHour: 23, endHour: 24, label: '11:00 PM - 12:00 AM' }
];

const DAYS_OF_WEEK_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAYS_OF_WEEK_HI = ['सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार', 'रविवार'];

export const CreatorGigManager: React.FC<CreatorGigManagerProps> = ({
  creator,
  onUpdateCreatorGigs,
  onToggleAcceptingRequests
}) => {
  const { language } = useLanguage();
  const DAYS_OF_WEEK = language === 'hi' ? DAYS_OF_WEEK_HI : DAYS_OF_WEEK_EN;

  // Resolve creator's authenticated email (isolated per creator login)
  const effectiveEmail = (
    creator.email ||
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

  // Initialize gigs state strictly rehydrating from email-specific, creator ID, creatorType, and currentCreator storage
  const getStoredGigs = (): CreatorGig[] => {
    try {
      if (effectiveEmail) {
        const saved = localStorage.getItem(`nviel_creator_gigs_${effectiveEmail}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
      if (creator.id && creator.id.trim() !== '') {
        const savedById = localStorage.getItem(`nviel_creator_gigs_${creator.id}`);
        if (savedById) {
          const parsed = JSON.parse(savedById);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
      if (creator.creatorType) {
        const savedByType = localStorage.getItem(`nviel_creator_gigs_${creator.creatorType}`);
        if (savedByType) {
          const parsed = JSON.parse(savedByType);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
      const curRaw = localStorage.getItem('nviel_current_creator');
      if (curRaw) {
        const parsedCur = JSON.parse(curRaw);
        if (Array.isArray(parsedCur?.gigs) && parsedCur.gigs.length > 0) return parsedCur.gigs;
      }
      if (Array.isArray(creator.gigs) && creator.gigs.length > 0) {
        return creator.gigs;
      }
      const lastSaved = localStorage.getItem('nviel_creator_gigs_last');
      if (lastSaved) {
        const parsedLast = JSON.parse(lastSaved);
        if (Array.isArray(parsedLast) && parsedLast.length > 0) return parsedLast;
      }
    } catch (e) {
      console.warn('Error reading saved gigs:', e);
    }
    return creator.gigs || [];
  };

  const [gigs, setGigs] = useState<CreatorGig[]>(() => getStoredGigs());

  const [isAcceptingRequests, setIsAcceptingRequests] = useState<boolean>(() => {
    try {
      if (effectiveEmail) {
        const saved = localStorage.getItem(`nviel_creator_accepting_${effectiveEmail}`);
        if (saved !== null) return saved === 'true';
      }
      if (creator.id) {
        const savedById = localStorage.getItem(`nviel_creator_accepting_${creator.id}`);
        if (savedById !== null) return savedById === 'true';
      }
    } catch {}
    return creator.isAcceptingRequests ?? true;
  });

  const [slotToManage, setSlotToManage] = useState<{ slotLabel: string; startHour: number; endHour: number; dayEn: string; existingIndex: number } | null>(null);
  const [gigToManage, setGigToManage] = useState<CreatorGig | null>(null);
  const [notificationMessage, setNotificationMessage] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [showAddGigModal, setShowAddGigModal] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'calendar_grid' | 'gigs_list' | 'week_matrix' | 'slot_history'>('calendar_grid');
  const [selectedDay, setSelectedDay] = useState<string>(DAYS_OF_WEEK_EN[0]);

  // History filtering state
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [historyDayFilter, setHistoryDayFilter] = useState<string>('all');

  // Selected hour slot for new gig modal
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(14); // Default 2:00 PM - 3:00 PM
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Version1Category>(creator.categories[0] || 'Personalized Clothing');
  const [subCategory, setSubCategory] = useState('');
  const [estimatedDays, setEstimatedDays] = useState(3);
  const [price, setPrice] = useState(1500);
  const [totalSlots, setTotalSlots] = useState(5);
  const [description, setDescription] = useState('');
  const [isRushOption, setIsRushOption] = useState(false);

  // Synchronize state when creator or effective email changes
  useEffect(() => {
    try {
      const loaded = getStoredGigs();
      if (loaded && loaded.length > 0) {
        setGigs(loaded);
      }
    } catch {}
  }, [effectiveEmail, creator.id, creator.creatorType]);

  // Immediate multi-layer persistence helper
  const persistGigsData = (updatedGigs: CreatorGig[], accepting = isAcceptingRequests) => {
    try {
      if (effectiveEmail) {
        localStorage.setItem(`nviel_creator_gigs_${effectiveEmail}`, JSON.stringify(updatedGigs));
        localStorage.setItem(`nviel_creator_accepting_${effectiveEmail}`, String(accepting));
      }
      if (creator.id) {
        localStorage.setItem(`nviel_creator_gigs_${creator.id}`, JSON.stringify(updatedGigs));
        localStorage.setItem(`nviel_creator_accepting_${creator.id}`, String(accepting));
      }
      if (creator.creatorType) {
        localStorage.setItem(`nviel_creator_gigs_${creator.creatorType}`, JSON.stringify(updatedGigs));
      }
      localStorage.setItem('nviel_creator_gigs_last', JSON.stringify(updatedGigs));
      localStorage.setItem('nviel_creator_accepting_last', String(accepting));

      // Also sync current creator in local storage
      const curRaw = localStorage.getItem('nviel_current_creator');
      if (curRaw) {
        const cur = JSON.parse(curRaw);
        cur.gigs = updatedGigs;
        cur.isAcceptingRequests = accepting;
        localStorage.setItem('nviel_current_creator', JSON.stringify(cur));
      }

      // Keep creators array in sync in localStorage
      const savedCreatorsRaw = localStorage.getItem('nviel_creators');
      if (savedCreatorsRaw) {
        const parsedList = JSON.parse(savedCreatorsRaw);
        if (Array.isArray(parsedList)) {
          const updatedList = parsedList.map((c: any) =>
            c.id === creator.id ? { ...c, gigs: updatedGigs, isAcceptingRequests: accepting } : c
          );
          localStorage.setItem('nviel_creators', JSON.stringify(updatedList));
        }
      }
    } catch (e) {
      console.warn('Could not persist gigs to localStorage:', e);
    }
  };

  const handleAddGig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const slotInfo = HOURLY_SLOTS[selectedSlotIndex];

    const newGig: CreatorGig = {
      id: `gig-${Date.now()}`,
      creatorId: creator.id,
      title,
      category,
      subCategory: subCategory || category,
      estimatedDays,
      price,
      availableSlots: totalSlots,
      totalSlots,
      timeSlotBatchLabel: `Booked Hour Slot: ${slotInfo.label}`,
      description: description || `Custom ${category} crafting slot by ${creator.name} reserved for ${slotInfo.label}.`,
      isRushOption,
      active: true,
      startHour: slotInfo.startHour,
      endHour: slotInfo.endHour,
      hourSlotLabel: slotInfo.label,
      dayOfWeek: selectedDay
    };

    const updated = [newGig, ...gigs];
    setGigs(updated);
    persistGigsData(updated, isAcceptingRequests);
    if (onUpdateCreatorGigs) onUpdateCreatorGigs(updated);

    setShowAddGigModal(false);

    // Reset Form
    setTitle('');
    setSubCategory('');
    setDescription('');

    setNotificationMessage(
      language === 'hi'
        ? `✅ "${slotInfo.label}" के लिए क्राफ्टिंग स्लॉट सफलतापूर्वक बुक और सहेजा गया!`
        : `✅ Successfully booked and saved crafting slot for "${slotInfo.label}"!`
    );
    setTimeout(() => setNotificationMessage(''), 4000);

    syncToFirestore(updated, isAcceptingRequests);
  };

  const syncToFirestore = async (updatedGigs: CreatorGig[], acceptingRequests: boolean) => {
    try {
      setIsSaving(true);
      // Persist to local storage first for zero data loss
      persistGigsData(updatedGigs, acceptingRequests);

      // 1. Sync sanitized public profile to 'creators' collection in Firestore if owner
      const currentAuthUid = auth?.currentUser?.uid;
      if (creator.id && currentAuthUid && (currentAuthUid === creator.id || `creator-${currentAuthUid}` === creator.id)) {
        const safeCreator = stripCreatorPiiForFirestore({
          ...creator,
          gigs: updatedGigs,
          isAcceptingRequests: acceptingRequests
        });
        await setDoc(
          doc(db, 'creators', creator.id),
          {
            ...safeCreator,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }

      // 2. Also keep 'users' collection in sync if currentUser is authenticated
      if (currentAuthUid) {
        await setDoc(
          doc(db, 'users', currentAuthUid),
          {
            gigs: updatedGigs,
            isAcceptingRequests: acceptingRequests,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `creators/${creator.id}`);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleAcceptingRequests = async () => {
    const newVal = !isAcceptingRequests;
    setIsAcceptingRequests(newVal);
    persistGigsData(gigs, newVal);
    if (onToggleAcceptingRequests) onToggleAcceptingRequests(newVal);
    const msg = newVal
      ? (language === 'hi' ? '🟢 लाइव मोड सक्रिय: नए ग्राहक अनुरोध तुरंत प्राप्त हो रहे हैं!' : '🟢 LIVE: You are now receiving customer proposals for booked slots!')
      : (language === 'hi' ? '⏸️ ऑफलाइन मोड: नए अनुरोध प्राप्त होना रोक दिया गया है। आपके स्लॉट सुरक्षित हैं।' : '⏸️ OFFLINE: Request reception is paused. Your booked slots remain safely saved.');
    setNotificationMessage(msg);
    setTimeout(() => setNotificationMessage(''), 4000);
    await syncToFirestore(gigs, newVal);
  };

  const toggleSlotForHour = (hourSlotLabel: string, startHour: number, endHour: number, specificDay?: string) => {
    const targetDay = specificDay || selectedDay;
    const existingIndex = gigs.findIndex((g) => (g.hourSlotLabel === hourSlotLabel || g.startHour === startHour) && g.dayOfWeek === targetDay);
    setSlotToManage({ slotLabel: hourSlotLabel, startHour, endHour, dayEn: targetDay, existingIndex });
  };

  const confirmSlotManagement = async (action: 'book' | 'cancel' | 'close') => {
    if (action === 'close' || !slotToManage) {
      setSlotToManage(null);
      return;
    }

    let updatedGigs: CreatorGig[] = [...gigs];
    if (action === 'cancel' && slotToManage.existingIndex >= 0) {
      // Safely remove after explicit user confirmation
      updatedGigs.splice(slotToManage.existingIndex, 1);
    } else if (action === 'book' && slotToManage.existingIndex < 0) {
      const newGig: CreatorGig = {
        id: `gig-cal-${Date.now()}-${slotToManage.startHour}`,
        creatorId: creator.id,
        title: `${slotToManage.slotLabel} ${language === 'hi' ? 'क्राफ्टिंग स्लॉट' : 'Crafting Slot'} (${creator.categories[0] || 'Custom Craft'})`,
        category: creator.categories[0] || 'Personalized Clothing',
        subCategory: 'Custom Order',
        estimatedDays: 3,
        price: 1500,
        availableSlots: 4,
        totalSlots: 5,
        timeSlotBatchLabel: `Booked Slot: ${slotToManage.slotLabel}`,
        description: `Dedicated studio time reserved for ${slotToManage.slotLabel} customer requests.`,
        active: true,
        startHour: slotToManage.startHour,
        endHour: slotToManage.endHour,
        hourSlotLabel: slotToManage.slotLabel,
        dayOfWeek: slotToManage.dayEn
      };
      updatedGigs = [newGig, ...updatedGigs];
    }

    setGigs(updatedGigs);
    persistGigsData(updatedGigs, isAcceptingRequests);
    if (onUpdateCreatorGigs) onUpdateCreatorGigs(updatedGigs);
    setSlotToManage(null);
    await syncToFirestore(updatedGigs, isAcceptingRequests);
  };

  const confirmGigManagement = async (action: 'toggle' | 'delete' | 'close') => {
    if (action === 'close' || !gigToManage) {
      setGigToManage(null);
      return;
    }

    let updatedGigs = [...gigs];
    if (action === 'delete') {
      updatedGigs = updatedGigs.filter((g) => g.id !== gigToManage.id);
    } else if (action === 'toggle') {
      updatedGigs = updatedGigs.map((g) => (g.id === gigToManage.id ? { ...g, active: !g.active } : g));
    }

    setGigs(updatedGigs);
    persistGigsData(updatedGigs, isAcceptingRequests);
    if (onUpdateCreatorGigs) onUpdateCreatorGigs(updatedGigs);
    setGigToManage(null);
    await syncToFirestore(updatedGigs, isAcceptingRequests);
  };

  const quickBookHourSlot = (slotIdx: number) => {
    setSelectedSlotIndex(slotIdx);
    const slot = HOURLY_SLOTS[slotIdx];
    setTitle(language === 'hi' ? `घंटे का क्राफ्टिंग स्लॉट (${slot.label})` : `Hourly Crafting Slot (${slot.label})`);
    setShowAddGigModal(true);
  };

  const activeBookedSlotsCount = gigs.filter((g) => g.active).length;

  // Filtered gigs for the dedicated Gig Booking History tab
  const filteredHistoryGigs = useMemo(() => {
    return gigs.filter((gig) => {
      const matchesSearch =
        !historySearchQuery ||
        gig.title.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
        (gig.hourSlotLabel && gig.hourSlotLabel.toLowerCase().includes(historySearchQuery.toLowerCase())) ||
        (gig.category && gig.category.toLowerCase().includes(historySearchQuery.toLowerCase())) ||
        (gig.dayOfWeek && gig.dayOfWeek.toLowerCase().includes(historySearchQuery.toLowerCase()));

      const matchesStatus =
        historyStatusFilter === 'all' ||
        (historyStatusFilter === 'active' && gig.active) ||
        (historyStatusFilter === 'paused' && !gig.active);

      const matchesDay =
        historyDayFilter === 'all' || gig.dayOfWeek === historyDayFilter;

      return matchesSearch && matchesStatus && matchesDay;
    });
  }, [gigs, historySearchQuery, historyStatusFilter, historyDayFilter]);

  return (
    <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-6">
      {/* REAL-TIME WORKING ON/OFF RECEIVE REQUESTS CONTROLLER */}
      <div
        id="receive-requests-banner"
        className={`p-4 sm:p-5 rounded-2xl border transition-all ${
          isAcceptingRequests
            ? 'bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border-emerald-500/40 dark:border-emerald-500/30 shadow-xs'
            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                isAcceptingRequests
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20 ring-4 ring-emerald-500/20'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              <Radio className={`w-6 h-6 ${isAcceptingRequests ? 'animate-pulse' : ''}`} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    isAcceptingRequests
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isAcceptingRequests
                    ? (language === 'hi' ? '● लाइव: अनुरोध चालू हैं' : '● LIVE: RECEIVING REQUESTS')
                    : (language === 'hi' ? '○ रोका गया: अनुरोध बंद हैं' : '○ OFFLINE: REQUESTS PAUSED')}
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {activeBookedSlotsCount} {language === 'hi' ? 'घंटे स्लॉट सक्रिय' : 'Booked Gigs Active'}
                </span>
                {isSaving && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 animate-pulse flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> {language === 'hi' ? 'क्लाउड सिंक...' : 'Syncing cloud...'}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-black text-teal-950 dark:text-slate-100 mt-1">
                {isAcceptingRequests
                  ? (language === 'hi' ? 'ग्राहक अनुरोध वास्तविक समय में प्राप्त हो रहे हैं' : 'Live Request Reception Enabled')
                  : (language === 'hi' ? 'अनुरोध प्राप्ति अस्थायी रूप से रोकी गई है' : 'Request Reception Paused (Offline)')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mt-0.5">
                {isAcceptingRequests
                  ? (language === 'hi'
                      ? 'जब यह बटन चालू है, तो आपके बुक किए गए क्राफ्टिंग स्लॉट के अनुसार नए ग्राहक अनुरोध सीधे और तुरंत निष्पक्ष क्रम में आपको रीडायरेक्ट होंगे।'
                      : 'When ON, incoming customer proposals matching your booked hourly crafting windows are dispatched to you automatically in fair sequential order.')
                  : (language === 'hi'
                      ? 'जब यह बटन बंद है, तो आपका स्टूडियो ऑफलाइन है और कोई नया अनुरोध आपके पास नहीं आएगा। आपके पहले से बुक किए गए स्लॉट सुरक्षित रहेंगे।'
                      : 'When OFF, your studio is offline and new client requests will not be sent to you. Your booked calendar slots remain securely saved.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
            <button
              type="button"
              id="toggle-accepting-requests-btn"
              onClick={toggleAcceptingRequests}
              disabled={isSaving}
              aria-label="Toggle Request Reception"
              className={`relative inline-flex h-9 w-16 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 cursor-pointer ${
                isAcceptingRequests ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-7 w-7 transform rounded-full bg-white shadow-md transition-transform flex items-center justify-center text-[10px] font-black ${
                  isAcceptingRequests ? 'translate-x-8 text-emerald-700' : 'translate-x-1 text-slate-500'
                }`}
              >
                {isAcceptingRequests ? 'ON' : 'OFF'}
              </span>
            </button>
            <span className="text-xs font-black uppercase text-teal-950 dark:text-slate-200">
              {isAcceptingRequests ? (language === 'hi' ? 'चालू' : 'ON') : (language === 'hi' ? 'बंद' : 'OFF')}
            </span>
          </div>
        </div>

        {notificationMessage && (
          <div className="mt-3 p-2.5 rounded-xl bg-teal-900 text-amber-300 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{notificationMessage}</span>
          </div>
        )}
      </div>

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center space-x-2">
            <Clock className="w-5 h-5 text-amber-500 shrink-0" />
            <h2 className="text-base sm:text-lg font-black text-teal-950 dark:text-slate-100">
              {language === 'hi'
                ? 'प्रति घंटा कार्य स्लॉट और स्वचालित ग्राहक रीडायरेक्शन'
                : 'Hour-by-Hour Work Slots & Slot Availability Calendar'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {language === 'hi'
              ? `विशेष घंटे के स्लॉट (जैसे 1:00 AM - 2:00 AM या 2:00 PM - 3:00 PM) बुक करें। ${creator.city} में आपके बुक किए गए घंटे के लिए ग्राहक अनुरोध स्वचालित रूप से सीधे आपके पास निष्पक्ष क्रम में पुनः निर्देशित होंगे!`
              : `Book specific hourly working windows in ${creator.city}. Customer proposals submitted during your active slots will automatically redirect directly to you 1-by-1 in fair sequential queue order!`}
          </p>
        </div>

        <button
          onClick={() => {
            setSelectedSlotIndex(1);
            setTitle(language === 'hi' ? '1 AM - 2 AM कस्टम ऑर्डर स्लॉट' : '1 AM - 2 AM Custom Order Slot');
            setShowAddGigModal(true);
          }}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 self-start sm:self-auto active:scale-[0.98] cursor-pointer whitespace-normal break-words shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{language === 'hi' ? '+ प्रति घंटा स्लॉट बुक करें' : '+ Book Hourly Work Slot'}</span>
        </button>
      </div>

      {/* Sub-Tab Navigation Bar: Calendar Grid vs Gigs List vs Weekly Matrix vs Slot History */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/80 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 lg:pb-0">
          <button
            onClick={() => setActiveSubTab('calendar_grid')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSubTab === 'calendar_grid'
                ? 'bg-amber-500 text-teal-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? '24-घंटे दिवस ग्रिड' : '24-Hour Day Grid'}</span>
          </button>

          <button
            onClick={() => setActiveSubTab('gigs_list')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSubTab === 'gigs_list'
                ? 'bg-teal-900 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <List className="w-3.5 h-3.5 text-amber-400" />
            <span>{language === 'hi' ? `सक्रिय क्राफ्टिंग गिग्स (${gigs.length})` : `Active Craft Gigs (${gigs.length})`}</span>
          </button>

          <button
            onClick={() => setActiveSubTab('week_matrix')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSubTab === 'week_matrix'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'साप्ताहिक शिफ्ट मैट्रिक्स' : 'Weekly Shift Matrix'}</span>
          </button>

          <button
            onClick={() => setActiveSubTab('slot_history')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeSubTab === 'slot_history'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5 text-emerald-300" />
            <span>{language === 'hi' ? `बुकिंग स्लॉट इतिहास (${gigs.length})` : `Booking Slot History (${gigs.length})`}</span>
          </button>
        </div>

        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1.5 self-end lg:self-auto shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>{activeBookedSlotsCount} {language === 'hi' ? 'घंटे आरक्षित' : 'Hours Booked Active'}</span>
        </div>
      </div>

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/90 dark:border-amber-900/40 p-3.5 rounded-2xl flex items-center space-x-3">
          <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400 p-1.5 bg-amber-100 dark:bg-amber-900/60 rounded-xl shrink-0" />
          <div>
            <span className="text-[10px] font-bold text-amber-900 dark:text-amber-300 uppercase block">{language === 'hi' ? 'बुक किए गए सक्रिय स्लॉट' : 'Booked Active Slots'}</span>
            <span className="text-base font-black text-teal-950 dark:text-slate-100 block">{activeBookedSlotsCount} {language === 'hi' ? 'घंटे आरक्षित' : 'Hours Reserved'}</span>
          </div>
        </div>

        <div className="bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200/90 dark:border-emerald-900/40 p-3.5 rounded-2xl flex items-center space-x-3">
          <ShieldCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 p-1.5 bg-emerald-100 dark:bg-emerald-900/60 rounded-xl shrink-0" />
          <div>
            <span className="text-[10px] font-bold text-emerald-900 dark:text-emerald-300 uppercase block">{language === 'hi' ? 'सिटी ऑटो-कतार' : 'City Auto-Queue'}</span>
            <span className="text-base font-black text-teal-950 dark:text-slate-100 block">{language === 'hi' ? '1-बाय-1 सीधी रूटिंग' : '1-by-1 Direct Routing'}</span>
          </div>
        </div>

        <div className="bg-teal-900 dark:bg-slate-900 text-white p-3.5 rounded-2xl flex items-center space-x-3 border border-teal-800 dark:border-slate-800">
          <Sparkles className="w-8 h-8 text-amber-400 p-1.5 bg-slate-800 dark:bg-slate-800 rounded-xl shrink-0" />
          <div>
            <span className="text-[10px] font-bold text-slate-300 uppercase block">{language === 'hi' ? 'आपका स्थान' : 'Your Location'}</span>
            <span className="text-base font-black text-amber-300 block">{creator.city}, {creator.state}</span>
          </div>
        </div>
      </div>

      {/* SUB-VIEW 1: 24-HOUR DAY GRID */}
      {activeSubTab === 'calendar_grid' && (
        <div className="space-y-4">
          {/* Days Selector Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 border-b border-slate-100 dark:border-slate-800">
            {DAYS_OF_WEEK_EN.map((dayEn, idx) => {
              const displayDay = language === 'hi' ? DAYS_OF_WEEK_HI[idx] : dayEn;
              return (
              <button
                key={dayEn}
                onClick={() => setSelectedDay(dayEn)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all whitespace-normal break-words flex items-center space-x-1.5 cursor-pointer ${
                  selectedDay === dayEn
                    ? 'bg-amber-500 text-teal-950 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{displayDay}</span>
              </button>
            )})}
          </div>

          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span>{language === 'hi' ? `${DAYS_OF_WEEK_HI[DAYS_OF_WEEK_EN.indexOf(selectedDay)]} के लिए 24 घंटे के स्लॉट:` : `Showing 24 Hourly Slots for ${selectedDay}:`}</span>
            <span className="text-amber-600 dark:text-amber-400 text-[11px]">{language === 'hi' ? 'बुकिंग चालू/बंद करने के लिए स्लॉट पर क्लिक करें' : 'Click slot to toggle booking on/off'}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {HOURLY_SLOTS.map((slot, idx) => {
              const matchingGig = gigs.find(
                (g) => (g.hourSlotLabel === slot.label || g.startHour === slot.startHour) && g.dayOfWeek === selectedDay
              );
              const isBooked = matchingGig && matchingGig.active;

              return (
                <div
                  key={idx}
                  onClick={() => toggleSlotForHour(slot.label, slot.startHour, slot.endHour)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-2 group ${
                    isBooked
                      ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-teal-950 border-amber-400 shadow-md ring-2 ring-amber-400/40'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400 hover:bg-amber-50/50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-tight">
                      {slot.startHour === 0
                        ? '12 AM'
                        : slot.startHour < 12
                        ? `${slot.startHour} AM`
                        : slot.startHour === 12
                        ? '12 PM'
                        : `${slot.startHour - 12} PM`}
                    </span>
                    {isBooked ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-teal-950 animate-pulse" />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400 group-hover:text-amber-600">+ Add</span>
                    )}
                  </div>

                  <div className="text-[11px] font-extrabold leading-tight">
                    {slot.label}
                  </div>

                  <div className="pt-1 border-t border-black/10 dark:border-slate-800 flex items-center justify-between text-[10px] font-bold">
                    <span>{isBooked ? (language === 'hi' ? 'सक्रिय आरक्षित' : 'Active Booked') : (language === 'hi' ? 'उपलब्ध' : 'Available')}</span>
                    {isBooked && <CheckCircle2 className="w-3.5 h-3.5 text-teal-950" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: ACTIVE GIGS LIST */}
      {activeSubTab === 'gigs_list' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-teal-950 dark:text-slate-100 flex items-center space-x-2">
              <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{language === 'hi' ? `आपके प्रकाशित क्राफ्टिंग स्लॉट (${gigs.length})` : `Your Published Crafting Gigs (${gigs.length})`}</span>
            </h3>

            <button
              onClick={() => {
                setSelectedSlotIndex(14);
                setTitle(language === 'hi' ? 'कस्टम क्राफ्टिंग स्लॉट' : 'Custom Crafting Slot');
                setShowAddGigModal(true);
              }}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? '+ नया स्लॉट प्रकाशित करें' : '+ Publish New Slot'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gigs.map((gig) => (
              <div
                key={gig.id}
                className={`p-5 rounded-2xl border transition-all space-y-3 relative ${
                  gig.active
                    ? 'bg-gradient-to-br from-amber-50/40 via-white to-slate-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-850 border-amber-200/90 dark:border-amber-900/40 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-teal-900 dark:bg-teal-800 text-white flex items-center gap-1">
                    <Tag className="w-3 h-3 text-amber-400" /> {gig.category}
                  </span>

                  <div className="flex items-center space-x-1">
                    {gig.hourSlotLabel && (
                      <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-500 text-teal-950 flex items-center gap-1 shadow-2xs">
                        <Clock className="w-3 h-3 text-teal-950" /> {gig.dayOfWeek ? `${gig.dayOfWeek}, ` : ''}{gig.hourSlotLabel}
                      </span>
                    )}
                    {gig.isRushOption && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 flex items-center gap-0.5">
                        <Zap className="w-3 h-3 fill-red-600" /> {language === 'hi' ? 'तत्काल' : 'Rush'}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm leading-snug">{gig.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">{gig.description}</p>
                </div>

                <div className="bg-white dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200">
                    <span className="flex items-center gap-1 text-amber-800 dark:text-amber-400">
                      <Clock className="w-3.5 h-3.5" /> {language === 'hi' ? 'बुक किया गया समय:' : 'Booked Window:'} {gig.dayOfWeek ? `${gig.dayOfWeek}, ` : ''}{gig.hourSlotLabel || 'Flexible'}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-extrabold text-sm">₹{gig.price}</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3 text-slate-400" /> {language === 'hi' ? 'स्लॉट सीमा:' : 'Hourly Slot Limit:'} {gig.availableSlots}/{gig.totalSlots} {language === 'hi' ? 'शेष' : 'Left'}
                    </span>
                    <span className="font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {language === 'hi' ? 'स्वचालित रीडायरेक्ट सक्रिय' : 'Auto-Redirect Active'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {language === 'hi' ? 'न्वील एस्क्रो सुरक्षित' : 'Nviel Escrow Protected'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGigToManage(gig)}
                    className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                      gig.active
                        ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-300 hover:bg-amber-200'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>
                      {gig.active ? (language === 'hi' ? 'सक्रिय (प्रबंधित करें)' : 'Active (Manage)') : (language === 'hi' ? 'रोका गया (प्रबंधित करें)' : 'Paused (Manage)')}
                    </span>
                  </button>
                </div>
              </div>
            ))}

            {gigs.length === 0 && (
              <div className="col-span-full bg-slate-50 dark:bg-slate-900/40 p-8 rounded-2xl text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800">
                <Clock className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{language === 'hi' ? 'अभी कोई प्रति घंटा स्लॉट बुक नहीं है।' : 'No hourly craft slots booked yet.'}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {language === 'hi'
                    ? `एक प्रति घंटा वर्क स्लॉट बुक करें (उदा. 1 AM - 2 AM)। जब ${creator.city} में कोई ग्राहक उस घंटे अनुरोध सबमिट करता है, तो वह स्वचालित रूप से 1-बाय-1 आपके पास पहुंचेगा!`
                    : `Book an hourly work slot (e.g. 1 AM - 2 AM or 2 PM - 3 PM). When a customer in ${creator.city} submits a proposal during your booked hour, it will automatically redirect to you 1-by-1!`}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: WEEKLY SHIFT MATRIX */}
      {activeSubTab === 'week_matrix' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span>{language === 'hi' ? 'साप्ताहिक 7-दिवसीय पाली उपलब्धता मैट्रिक्स:' : 'Weekly 7-Day Shift Availability Matrix:'}</span>
            <span className="text-amber-600 dark:text-amber-400 text-[11px]">{language === 'hi' ? 'प्रत्येक दिन के लिए पाली स्थिति बदलें' : 'Toggle shift status for each day'}</span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-800">
                  <th className="p-3 whitespace-normal break-words">{language === 'hi' ? 'समय window' : 'Time Window'}</th>
                  {DAYS_OF_WEEK_EN.map((dayEn, idx) => {
                    const displayDay = language === 'hi' ? DAYS_OF_WEEK_HI[idx] : dayEn;
                    return (
                    <th key={dayEn} className="p-3 text-center whitespace-normal break-words min-w-[75px]">{displayDay.slice(0, 3)}</th>
                  )})}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {HOURLY_SLOTS.slice(8, 22).map((slot, sIdx) => (
                  <tr key={sIdx} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="p-2.5 font-bold text-teal-950 dark:text-slate-200 whitespace-normal break-words text-[11px]">
                      ⏰ {slot.label}
                    </td>
                    {DAYS_OF_WEEK_EN.map((dayEn, dIdx) => {
                      const isShiftActive = gigs.some((g) => g.startHour === slot.startHour && g.dayOfWeek === dayEn && g.active);
                      return (
                        <td key={dIdx} className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => toggleSlotForHour(slot.label, slot.startHour, slot.endHour, dayEn)}
                            className={`w-full py-1.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                              isShiftActive
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-amber-100'
                            }`}
                          >
                            {isShiftActive ? 'Active' : 'Off'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 4: GIG & SLOT BOOKING HISTORY LEDGER */}
      {activeSubTab === 'slot_history' && (
        <div className="space-y-4">
          {/* Header & Isolation Privacy Notice */}
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-slate-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-slate-900/40 p-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-black text-sm text-teal-950 dark:text-slate-100">
                    {language === 'hi' ? 'गिग और प्रति घंटा स्लॉट बुकिंग इतिहास' : 'Gig & Hourly Booking Slot History'}
                  </h4>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                    {gigs.length} {language === 'hi' ? 'कुल रिकॉर्ड' : 'Total Slots'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {language === 'hi'
                      ? `व्यक्तिगत खाता डेटा: यह इतिहास आपके लॉगिन (${effectiveEmail || 'creator'}) के लिए निजी और स्थायी रूप से सुरक्षित है।`
                      : `Private to your account (${effectiveEmail || 'authenticated creator'}). Persists permanently across navigation and sessions.`}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setSelectedSlotIndex(14);
                setShowAddGigModal(true);
              }}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? '+ नया स्लॉट जोड़ें' : '+ Book New Slot'}</span>
            </button>
          </div>

          {/* Search and Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={language === 'hi' ? 'शीर्षक, समय, श्रेणी या दिन खोजें...' : 'Search by title, time slot, category, or day...'}
                value={historySearchQuery}
                onChange={(e) => setHistorySearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {historySearchQuery && (
                <button
                  onClick={() => setHistorySearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Status Filter Buttons */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setHistoryStatusFilter('all')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  historyStatusFilter === 'all'
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'hi' ? 'सभी' : 'All'} ({gigs.length})
              </button>
              <button
                onClick={() => setHistoryStatusFilter('active')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  historyStatusFilter === 'active'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'hi' ? 'सक्रिय' : 'Active'} ({gigs.filter((g) => g.active).length})
              </button>
              <button
                onClick={() => setHistoryStatusFilter('paused')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  historyStatusFilter === 'paused'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'hi' ? 'रोके गए' : 'Paused'} ({gigs.filter((g) => !g.active).length})
              </button>
            </div>

            {/* Day Filter */}
            <div className="flex items-center gap-1.5">
              <select
                value={historyDayFilter}
                onChange={(e) => setHistoryDayFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">{language === 'hi' ? 'सभी 7 दिन' : 'All 7 Days'}</option>
                {DAYS_OF_WEEK_EN.map((day, idx) => (
                  <option key={day} value={day}>
                    {language === 'hi' ? DAYS_OF_WEEK_HI[idx] : day}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Gigs & Slot Booking History Cards */}
          {filteredHistoryGigs.length === 0 ? (
            <div className="text-center py-10 px-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                <History className="w-6 h-6" />
              </div>
              <h5 className="font-black text-sm text-teal-950 dark:text-slate-200">
                {gigs.length === 0
                  ? (language === 'hi' ? 'कोई बुक किया गया स्लॉट नहीं मिला' : 'No Booked Gigs or Slots Yet')
                  : (language === 'hi' ? 'फ़िल्टर से मेल खाता कोई स्लॉट नहीं' : 'No slots matching current filter')}
              </h5>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {gigs.length === 0
                  ? (language === 'hi'
                      ? 'अपने 24-घंटे शेड्यूल में काम के घंटे आरक्षित करने के लिए ऊपर दिए गए 24-घंटे दिवस ग्रिड या "+ नया स्लॉट जोड़ें" बटन का उपयोग करें।'
                      : 'Use the 24-Hour Day Grid or the "+ Book New Slot" button above to reserve dedicated hours for incoming custom orders.')
                  : (language === 'hi'
                      ? 'कृपया अपना खोज शब्द बदलें या सभी स्लॉट देखने के लिए फ़िल्टर रीसेट करें।'
                      : 'Try adjusting your search keyword or clearing the status filter.')}
              </p>
              {gigs.length === 0 ? (
                <button
                  onClick={() => setActiveSubTab('calendar_grid')}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black text-xs rounded-xl shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? '24-घंटे ग्रिड खोलें' : 'Open 24-Hour Grid'}</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setHistorySearchQuery('');
                    setHistoryStatusFilter('all');
                    setHistoryDayFilter('all');
                  }}
                  className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-lg cursor-pointer"
                >
                  {language === 'hi' ? 'फ़िल्टर रीसेट करें' : 'Reset Filters'}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredHistoryGigs.map((gig) => {
                const timeLabel = gig.hourSlotLabel || (gig.startHour !== undefined ? HOURLY_SLOTS[gig.startHour]?.label || `${gig.startHour}:00` : 'Hourly Slot');
                return (
                  <div
                    key={gig.id}
                    className={`rounded-2xl border p-4 transition-all space-y-3 bg-white dark:bg-slate-900 ${
                      gig.active
                        ? 'border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-400 dark:hover:border-emerald-600'
                        : 'border-slate-200/60 dark:border-slate-800/60 opacity-75 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    {/* Top Row: Time Window & Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-black text-xs">
                          <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>{timeLabel}</span>
                        </span>
                        {gig.dayOfWeek && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold text-xs border border-teal-200/60 dark:border-teal-800/40">
                            <Calendar className="w-3 h-3" />
                            <span>{gig.dayOfWeek}</span>
                          </span>
                        )}
                        {gig.isRushOption && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-bold text-[10px]">
                            <Zap className="w-2.5 h-2.5" />
                            <span>Rush 24h</span>
                          </span>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shrink-0 ${
                          gig.active
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {gig.active
                          ? (language === 'hi' ? '● सक्रिय स्लॉट' : '● Active')
                          : (language === 'hi' ? '○ रोका गया' : '○ Paused')}
                      </span>
                    </div>

                    {/* Gig Title & Description */}
                    <div>
                      <h5 className="font-black text-sm text-teal-950 dark:text-slate-100 leading-snug">
                        {gig.title}
                      </h5>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {gig.description || `Reserved for customer orders in ${gig.category}.`}
                      </p>
                    </div>

                    {/* Meta Details: Category, Price, Timeline, Slots */}
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-[11px]">
                      <div>
                        <span className="text-slate-400 block text-[9px] uppercase font-bold">{language === 'hi' ? 'अनुमानित मूल्य' : 'Base Quote'}</span>
                        <span className="font-black text-emerald-700 dark:text-emerald-400">₹{gig.price}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[9px] uppercase font-bold">{language === 'hi' ? 'समय अवधि' : 'Turnaround'}</span>
                        <span className="font-black text-teal-900 dark:text-slate-200">{gig.estimatedDays} {language === 'hi' ? 'दिन' : 'Days'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[9px] uppercase font-bold">{language === 'hi' ? 'दैनिक क्षमता' : 'Capacity'}</span>
                        <span className="font-black text-teal-900 dark:text-slate-200">{gig.availableSlots}/{gig.totalSlots}</span>
                      </div>
                    </div>

                    {/* Actions Bar */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <Tag className="w-3 h-3" />
                        <span className="font-medium truncate max-w-[120px]">{gig.category}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setGigToManage(gig);
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Settings2 className="w-3 h-3" />
                          <span>{language === 'hi' ? 'प्रबंधित करें' : 'Manage'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = gigs.map((g) => (g.id === gig.id ? { ...g, active: !g.active } : g));
                            setGigs(updated);
                            persistGigsData(updated, isAcceptingRequests);
                            if (onUpdateCreatorGigs) onUpdateCreatorGigs(updated);
                            syncToFirestore(updated, isAcceptingRequests);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                            gig.active
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 hover:bg-amber-200'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-200'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          <span>{gig.active ? (language === 'hi' ? 'रोकें' : 'Pause') : (language === 'hi' ? 'सक्रिय करें' : 'Resume')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MANAGE SLOT MODAL */}
      {slotToManage && (
        <div className="fixed inset-0 z-50 bg-teal-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 sm:p-7 shadow-2xl space-y-4 border border-slate-100 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-150 my-auto text-center">
            <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto text-amber-500 mb-2">
              <Calendar className="w-8 h-8" />
            </div>
            <h3 className="font-black text-teal-950 dark:text-slate-100 text-lg">
              {slotToManage.dayEn}, {slotToManage.slotLabel}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {slotToManage.existingIndex >= 0 
                ? (language === 'hi' ? 'यह स्लॉट वर्तमान में बुक किया गया है। क्या आप इस बुकिंग को रद्द करना चाहते हैं?' : 'This slot is currently booked. Do you want to cancel this availability?')
                : (language === 'hi' ? 'क्या आप इस विशिष्ट घंटे के दौरान काम स्वीकार करने के लिए यह स्लॉट बुक करना चाहते हैं?' : 'Do you want to book this specific hour to accept customer requests?')}
            </p>
            <div className="flex items-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => confirmSlotManagement('close')}
                disabled={isSaving}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {language === 'hi' ? 'रद्द करें' : 'Back'}
              </button>
              <button
                type="button"
                onClick={() => confirmSlotManagement(slotToManage.existingIndex >= 0 ? 'cancel' : 'book')}
                disabled={isSaving}
                className={`flex-1 px-4 py-2.5 rounded-xl font-bold text-sm transition-colors text-white shadow-sm ${
                  slotToManage.existingIndex >= 0
                    ? 'bg-red-500 hover:bg-red-600'
                    : 'bg-emerald-500 hover:bg-emerald-600'
                }`}
              >
                {slotToManage.existingIndex >= 0 
                  ? (language === 'hi' ? 'बुकिंग हटाएं' : 'Remove Slot') 
                  : (language === 'hi' ? 'स्लॉट बुक करें' : 'Book Slot')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE GIG CONFIRMATION MODAL - PREVENTS ACCIDENTAL REMOVAL */}
      {gigToManage && (
        <div className="fixed inset-0 z-50 bg-teal-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4 border border-slate-100 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-150 my-auto text-left">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 flex items-center justify-center shrink-0">
                  <Settings2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm">
                    {language === 'hi' ? 'गिग प्रबंधित करें' : 'Manage Booked Gig'}
                  </h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {gigToManage.hourSlotLabel || 'Hourly Slot'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => confirmGigManagement('close')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-lg px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 space-y-1">
              <h4 className="font-black text-xs text-teal-950 dark:text-slate-100 line-clamp-1">{gigToManage.title}</h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {gigToManage.category} • ₹{gigToManage.price} • {gigToManage.dayOfWeek ? `${gigToManage.dayOfWeek}, ` : ''}{gigToManage.hourSlotLabel}
              </p>
              <div className="flex items-center gap-2 pt-1 text-[11px]">
                <span className={`px-2 py-0.5 rounded-full font-black ${
                  gigToManage.active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}>
                  {gigToManage.active ? (language === 'hi' ? '● वर्तमान स्थिति: सक्रिय' : '● Status: Active') : (language === 'hi' ? '○ वर्तमान स्थिति: रोका गया' : '○ Status: Paused')}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              {language === 'hi'
                ? 'आकस्मिक विलोपन से बचने के लिए, नीचे दिए गए विकल्पों में से एक का चयन करें:'
                : 'To prevent accidental changes, choose an action below:'}
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => confirmGigManagement('toggle')}
                disabled={isSaving}
                className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                  gigToManage.active
                    ? 'bg-amber-500 hover:bg-amber-600 text-teal-950'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>
                  {gigToManage.active
                    ? (language === 'hi' ? 'स्लॉट अस्थायी रूप से रोकें (Pause Slot)' : 'Pause This Slot (Keep in List)')
                    : (language === 'hi' ? 'स्लॉट पुनः सक्रिय करें (Activate Slot)' : 'Activate This Slot')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => confirmGigManagement('delete')}
                disabled={isSaving}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-red-600" />
                <span>{language === 'hi' ? 'गिग हमेशा के लिए हटाएं (Delete Gig)' : 'Delete Gig Permanently'}</span>
              </button>

              <button
                type="button"
                onClick={() => confirmGigManagement('close')}
                disabled={isSaving}
                className="w-full py-2 px-4 rounded-xl font-semibold text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                {language === 'hi' ? 'रद्द करें (वापस जाएं)' : 'Cancel & Go Back'}
              </button>
            </div>
          </div>
        </div>
      )}

{/* CREATE NEW HOURLY GIG MODAL - FULLY RESPONSIVE & NO OVERFLOW */}
      {showAddGigModal && (
        <div className="fixed inset-0 z-50 bg-teal-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-5 sm:p-7 shadow-2xl space-y-4 border border-slate-100 dark:border-slate-800 max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2 min-w-0">
                <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
                <h3 className="font-extrabold text-teal-950 dark:text-slate-100 text-sm sm:text-base leading-snug line-clamp-2">
                  {language === 'hi' ? 'प्रति घंटा वर्क स्लॉट बुक करें' : 'Book Hourly Work Slot & Craft Gig'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddGigModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-lg px-2 cursor-pointer transition-colors shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddGig} className="space-y-4 text-xs">
              {/* SELECT HOUR SLOT */}
              <div className="min-w-0">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="line-clamp-2">{language === 'hi' ? 'बुक करने के लिए घंटा चुनें' : 'Select Hour Slot to Book (Working Window)'}</span>
                </label>
                <select
                  value={selectedSlotIndex}
                  onChange={(e) => setSelectedSlotIndex(Number(e.target.value))}
                  className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/50 dark:bg-slate-800 font-black text-teal-950 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                >
                  {HOURLY_SLOTS.map((slot, idx) => (
                    <option key={idx} value={idx}>
                      ⏰ {slot.label} ({language === 'hi' ? 'कार्य स्लॉट बुक करें' : 'Book Working Hour Slot'})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">
                  {language === 'hi'
                    ? `उदाहरण: यदि आप 1:00 AM - 2:00 AM बुक करते हैं, तो ${creator.city} में उस घंटे प्रस्तुत ग्राहक प्रस्ताव सीधे आपके पास प्राप्त होंगे!`
                    : `Example: If you book 1:00 AM - 2:00 AM, you will automatically receive customer proposals submitted for that hour 1-by-1 in ${creator.city}!`}
                </p>
              </div>

              <div className="min-w-0">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{language === 'hi' ? 'गिग / स्लॉट शीर्षक' : 'Gig / Work Slot Title'}</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 1 AM - 2 AM Express Hand-Painted Crafting Slot"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                />
              </div>

              {/* RESPONSIVE GRID 1: Category & Sub-Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 line-clamp-2">{language === 'hi' ? 'उत्पाद श्रेणी' : 'Product Category'}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Version1Category)}
                    className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 line-clamp-2">{language === 'hi' ? 'उप-श्रेणी' : 'Sub-Category'}</label>
                  <input
                    type="text"
                    placeholder="e.g., Leather Tote, Macrame, Denim"
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                  />
                </div>
              </div>

              {/* RESPONSIVE GRID 2: Days, Price, Max Hourly Orders */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="min-w-0">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 text-[11px] sm:text-xs line-clamp-2">{language === 'hi' ? 'समय सीमा (दिन)' : 'Completion (Days)'}</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={estimatedDays}
                    onChange={(e) => setEstimatedDays(Number(e.target.value))}
                    className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 text-[11px] sm:text-xs line-clamp-2">{language === 'hi' ? 'मूल्य दर (₹)' : 'Price Quote (₹)'}</label>
                  <input
                    type="number"
                    min={100}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 text-[11px] sm:text-xs line-clamp-2">{language === 'hi' ? 'अधिकतम स्लॉट' : 'Max Hourly Orders'}</label>
                  <input
                    type="number"
                    min={1}
                    value={totalSlots}
                    onChange={(e) => setTotalSlots(Number(e.target.value))}
                    className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{language === 'hi' ? 'विवरण / स्टूडियो नोट' : 'Description / Studio Note'}</label>
                <textarea
                  rows={2}
                  placeholder={language === 'hi' ? 'इस घंटे के दौरान अपनी क्राफ्टिंग प्रक्रिया का वर्णन करें...' : 'Describe your active crafting process during this hour...'}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full min-w-0 p-2.5 sm:p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-amber-500 outline-none text-xs"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="rushCheck"
                  checked={isRushOption}
                  onChange={(e) => setIsRushOption(e.target.checked)}
                  className="w-4 h-4 text-amber-500 rounded focus:ring-amber-500 cursor-pointer shrink-0"
                />
                <label htmlFor="rushCheck" className="font-bold text-slate-800 dark:text-slate-200 cursor-pointer text-xs">
                  {language === 'hi' ? 'तत्काल / एक्सप्रेस डिलीवरी के रूप में चिह्नित करें' : 'Mark as Rush / Express Delivery Slot'}
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowAddGigModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-xs transition-colors"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-teal-950 font-black rounded-xl shadow-md transition-all flex items-center space-x-1.5 cursor-pointer text-xs active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{language === 'hi' ? 'स्लॉट बुक करें और प्रकाशित करें' : 'Book Hour Slot & Publish'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
