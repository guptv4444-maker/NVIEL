import React, { useState } from 'react';
import { useBackButton } from '../utils/useBackButton';
import {
  X,
  Star,
  ShieldCheck,
  Building,
  UserCheck,
  MapPin,
  Sparkles,
  Clock,
  Heart,
  MessageSquare,
  Award,
  CheckCircle2,
  Lock,
  Tag,
  Wrench,
  Truck,
  FileCheck,
  Send,
  Zap,
  Check,
  Calendar,
  Phone
} from 'lucide-react';
import { CreatorProfile, CreatorBid, PortfolioItem, CreatorGig, CustomRequest } from '../types';
import { createDirectGigBookingRequest } from '../utils/dispatcher';
import { saveRequestToFirestore } from '../lib/firestoreRequests';
import { auth } from '../lib/firebase';

interface CreatorPortfolioModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorData: CreatorProfile | CreatorBid | null;
  allCreators?: CreatorProfile[];
  onChat?: (creatorId: string, creatorName: string) => void;
  onAcceptProposal?: (bidId?: string) => void;
  onDirectGigBook?: (newRequest: any) => void;
  onOpenPostModal?: (prefillData: any) => void;
  customerUser?: any;
}

export const CreatorPortfolioModal: React.FC<CreatorPortfolioModalProps> = ({
  isOpen,
  onClose,
  creatorData,
  allCreators = [],
  onChat,
  onAcceptProposal,
  onDirectGigBook,
  onOpenPostModal,
  customerUser
}) => {
  useBackButton(isOpen, onClose, 'creatorPortfolioModal');

  const [activeTab, setActiveTab] = useState<'portfolio' | 'gigs' | 'reviews' | 'about'>('portfolio');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [lightboxImage, setLightboxImage] = useState<PortfolioItem | null>(null);
  const [likesMap, setLikesMap] = useState<Record<string, number>>({});
  
  // Real-Time Gig Booking Form State
  const [bookingGig, setBookingGig] = useState<CreatorGig | null>(null);
  const [customNotes, setCustomNotes] = useState<string>('');
  const [customCity, setCustomCity] = useState<string>(customerUser?.city || '');
  const [customPhone, setCustomPhone] = useState<string>(customerUser?.phone || '');
  const [customSlot, setCustomSlot] = useState<string>('2:00 PM - 3:00 PM');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState<boolean>(false);
  const [bookingSuccess, setBookingSuccess] = useState<boolean>(false);

  if (!isOpen || !creatorData) return null;

  // Resolve or normalize creator details
  let fullCreatorProfile: CreatorProfile | undefined;
  if ('portfolio' in creatorData) {
    fullCreatorProfile = creatorData as CreatorProfile;
  } else if ('creatorId' in creatorData) {
    const bid = creatorData as CreatorBid;
    fullCreatorProfile = allCreators.find((c) => c.id === bid.creatorId);
  }

  const name = fullCreatorProfile?.name || ('creatorName' in creatorData ? creatorData.creatorName : 'Artist Studio');
  const businessName = fullCreatorProfile?.businessName || ('businessName' in creatorData ? creatorData.businessName : undefined);
  const creatorType = fullCreatorProfile?.creatorType || ('creatorType' in creatorData ? creatorData.creatorType : 'individual_artist');
  const city = fullCreatorProfile?.city || ('creatorCity' in creatorData ? creatorData.creatorCity : '');
  const stateName = fullCreatorProfile?.state || ('creatorState' in creatorData ? creatorData.creatorState : '');
  const rating = fullCreatorProfile?.rating ?? ('creatorRating' in creatorData ? creatorData.creatorRating : 0);
  const reviewsCount = fullCreatorProfile?.reviewsCount ?? ('creatorReviewsCount' in creatorData ? creatorData.creatorReviewsCount : 0);
  const avatar = fullCreatorProfile?.avatar || ('creatorAvatar' in creatorData ? creatorData.creatorAvatar : '') || '';
  const bio = fullCreatorProfile?.bio || `Verified ${creatorType === 'small_business' ? 'Small Business Studio' : 'Individual Artist'} specializing in custom handcrafted orders.`;
  const completedOrders = fullCreatorProfile?.completedOrders ?? 0;
  const badge = fullCreatorProfile?.badge || ('creatorBadge' in creatorData ? creatorData.creatorBadge : 'Verified Nviel Creator');
  const coverImage = fullCreatorProfile?.coverImage || '';
  const skills = fullCreatorProfile?.skills || [];

  const portfolioItems: PortfolioItem[] = fullCreatorProfile?.portfolio || [];

  const gigsList: CreatorGig[] = fullCreatorProfile?.gigs || [];

  const handleConfirmDirectGigBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullCreatorProfile) return;
    setIsSubmittingBooking(true);

    try {
      const newRequest = createDirectGigBookingRequest({
        creator: fullCreatorProfile,
        gig: bookingGig || undefined,
        customerId: customerUser?.id || auth?.currentUser?.uid,
        customerName: customerUser?.name || 'Valued Customer',
        customerCity: customCity || customerUser?.city || '',
        customerPhone: customPhone,
        customNotes: customNotes,
        bookedHourSlot: customSlot,
        price: bookingGig?.price || 1500,
        deliveryDays: bookingGig?.estimatedDays || 5
      });

      await saveRequestToFirestore(newRequest);

      if (onDirectGigBook) {
        onDirectGigBook(newRequest);
      } else if (onOpenPostModal) {
        onOpenPostModal({
          title: newRequest.title,
          category: newRequest.category,
          budget: newRequest.budgetMax,
          prefilledCreatorId: fullCreatorProfile.id,
          prefilledCreatorName: fullCreatorProfile.name
        });
      }

      setBookingSuccess(true);
      setTimeout(() => {
        setIsSubmittingBooking(false);
        setBookingSuccess(false);
        setBookingGig(null);
        setCustomNotes('');
        onClose();
      }, 1200);
    } catch (err) {
      console.warn('Booking dispatch notice:', err);
      setIsSubmittingBooking(false);
    }
  };
  const reviewsList = fullCreatorProfile?.reviews || [];

  const handleLike = (id: string, initialCount: number) => {
    const current = likesMap[id] !== undefined ? likesMap[id] : initialCount;
    setLikesMap({ ...likesMap, [id]: current + 1 });
  };

  const categoriesAvailable = Array.from(new Set(portfolioItems.map((p) => p.category)));

  const filteredPortfolio = selectedCategoryFilter === 'all'
    ? portfolioItems
    : portfolioItems.filter((p) => p.category === selectedCategoryFilter);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-teal-950/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-4xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* Header / Cover Banner */}
        <div className="relative h-44 sm:h-52 bg-teal-900 overflow-hidden shrink-0">
          {coverImage ? (
            <img
              src={coverImage}
              alt="Studio banner"
              className="w-full h-full object-cover opacity-40"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-teal-900 via-teal-950 to-slate-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-2 bg-teal-900/80 hover:bg-teal-900 text-white rounded-full transition-all border border-white/20 z-10"
            title="Close Portfolio View"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Creator Profile Summary overlay */}
          <div className="absolute bottom-4 left-4 right-4 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 text-white">
            <div className="flex items-center space-x-3.5">
              <div className="relative shrink-0">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={name}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-amber-400 shadow-xl"
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-teal-800 border-2 border-amber-400 shadow-xl flex items-center justify-center text-2xl font-black text-amber-300">
                    {(businessName || name || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute -bottom-1 -right-1 p-1 bg-amber-500 text-teal-950 rounded-lg shadow-sm">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center space-x-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight">{businessName || name}</h2>
                  {creatorType === 'small_business' ? (
                    <span className="px-2 py-0.5 bg-blue-500/20 text-blue-300 border border-blue-400/40 font-extrabold text-[10px] rounded-full flex items-center gap-1">
                      <Building className="w-3 h-3" /> Small Business Studio
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 font-extrabold text-[10px] rounded-full flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> Individual Artist
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 font-medium flex items-center gap-2 flex-wrap">
                  <span className="flex items-center gap-1 text-amber-400 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {rating} ({reviewsCount} reviews)
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    {city}, {stateName}
                  </span>
                  <span>•</span>
                  <span className="text-emerald-400 font-bold">
                    {completedOrders} Orders Completed
                  </span>
                </p>
              </div>
            </div>

            {/* Header Action CTAs */}
            <div className="flex items-center space-x-2 shrink-0 self-end flex-wrap gap-y-2">
              <button
                type="button"
                onClick={() => {
                  setBookingGig(gigsList[0] || null);
                }}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center space-x-1.5 active:scale-95 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-teal-950 fill-teal-950" />
                <span>⚡ Book Gig / Commission</span>
              </button>

              {onChat && (
                <button
                  onClick={() => {
                    const data = creatorData as any;
                    const creatorId = data?.id || data?.creatorId || 'c-1';
                    onChat(creatorId, name);
                  }}
                  className="px-3.5 py-2 bg-teal-900/90 hover:bg-teal-900 text-amber-300 border border-amber-400/40 rounded-xl font-extrabold text-xs shadow-md transition-all flex items-center space-x-1.5 active:scale-95 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  <span>Direct Chat</span>
                </button>
              )}

              {onAcceptProposal && 'priceQuote' in creatorData && (
                <button
                  onClick={() => onAcceptProposal(creatorData.id)}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-lg transition-all flex items-center space-x-1.5 active:scale-95 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Accept Proposal (₹{creatorData.priceQuote})</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="bg-slate-50 border-b border-slate-200 p-2 sm:px-6 flex items-center justify-between overflow-x-auto scrollbar-none text-xs shrink-0">
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setActiveTab('portfolio')}
              className={`px-4 py-2 rounded-xl font-extrabold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'portfolio'
                  ? 'bg-teal-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Award className="w-4 h-4 text-amber-400" />
              <span>Craft Portfolio ({portfolioItems.length})</span>
            </button>

            {gigsList.length > 0 && (
              <button
                onClick={() => setActiveTab('gigs')}
                className={`px-4 py-2 rounded-xl font-extrabold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'gigs'
                    ? 'bg-teal-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Express Packages ({gigsList.length})</span>
              </button>
            )}

            <button
              onClick={() => setActiveTab('reviews')}
              className={`px-4 py-2 rounded-xl font-extrabold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'reviews'
                  ? 'bg-teal-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>Verified Reviews ({reviewsList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('about')}
              className={`px-4 py-2 rounded-xl font-extrabold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'about'
                  ? 'bg-teal-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>Studio Bio & E-KYC</span>
            </button>
          </div>

          <span className="hidden md:inline-block text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
            Nviel Guaranteed Escrow
          </span>
        </div>

        {/* Modal Scrollable Body Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6 flex-1">
          {/* TAB 1: PORTFOLIO SHOWCASE */}
          {activeTab === 'portfolio' && (
            <div className="space-y-4">
              {/* Category Filter Pills */}
              {categoriesAvailable.length > 1 && (
                <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none pb-1 text-xs">
                  <span className="font-bold text-slate-500 uppercase text-[10px] shrink-0">Filter Category:</span>
                  <button
                    onClick={() => setSelectedCategoryFilter('all')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                      selectedCategoryFilter === 'all'
                        ? 'bg-amber-500 text-teal-950 font-black'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All Works
                  </button>
                  {categoriesAvailable.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategoryFilter(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                        selectedCategoryFilter === cat
                          ? 'bg-amber-500 text-teal-950 font-black'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {/* Portfolio Grid */}
              {filteredPortfolio.length === 0 ? (
                <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 text-center space-y-2">
                  <Award className="w-8 h-8 text-amber-500 mx-auto" />
                  <h4 className="font-extrabold text-teal-950 text-sm">No Portfolio Pieces Uploaded Yet</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {name} has not uploaded completed showcase photos yet. You can still message them directly or book a custom commission.
                  </p>
                </div>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredPortfolio.map((item) => {
                  const likes = likesMap[item.id] !== undefined ? likesMap[item.id] : (item.likesCount || 0);
                  return (
                    <div
                      key={item.id}
                      className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden group hover:shadow-lg transition-all flex flex-col justify-between"
                    >
                      <div className="relative h-44 overflow-hidden cursor-pointer" onClick={() => setLightboxImage(item)}>
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-teal-950/20 group-hover:bg-teal-950/0 transition-all" />
                        <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-teal-900/80 text-white font-extrabold text-[10px] backdrop-blur-sm">
                          {item.category}
                        </span>
                        {item.price && (
                          <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-xl bg-amber-500 text-teal-950 font-black text-xs shadow-md">
                            ₹{item.price}
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="font-extrabold text-teal-950 text-xs sm:text-sm leading-snug line-clamp-1">{item.title}</h4>
                          {item.reviewText && (
                            <p className="text-[11px] text-slate-600 italic line-clamp-2 mt-1 bg-white p-2 rounded-lg border border-slate-200/60">
                              "{item.reviewText}"
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-amber-600" /> {item.completionTime || '3-5 days'}
                          </span>

                          <button
                            onClick={() => handleLike(item.id, item.likesCount || 0)}
                            className="flex items-center gap-1 font-bold text-slate-600 hover:text-red-500 transition-colors"
                          >
                            <Heart className="w-3.5 h-3.5 text-red-500 fill-red-500" />
                            <span>{likes}</span>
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

          {/* TAB 2: EXPRESS WORK PACKAGES / GIGS */}
          {activeTab === 'gigs' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-center justify-between text-amber-950">
                <div className="flex items-center space-x-3">
                  <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="font-extrabold text-xs">Pre-Configured Turnaround Packages</h4>
                    <p className="text-[11px] text-amber-800">
                      Standard slot timings & instant price estimates directly from {name}'s studio.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {gigsList.map((gig) => (
                  <div
                    key={gig.id}
                    className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3 hover:border-amber-400 transition-all flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                            {gig.category}
                          </span>
                          <h4 className="font-extrabold text-teal-950 text-sm mt-1">{gig.title}</h4>
                        </div>
                        <span className="text-base font-black text-emerald-700 whitespace-nowrap">₹{gig.price}</span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed bg-white p-2.5 rounded-xl border border-slate-100">
                        {gig.description}
                      </p>

                      <div className="flex items-center justify-between text-xs font-semibold pt-1">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600" /> {gig.estimatedDays} Days Turnaround
                        </span>
                        {gig.hourSlotLabel && (
                          <span className="px-2 py-0.5 bg-amber-500 text-teal-950 font-black rounded-lg text-[10px]">
                            ⏰ {gig.hourSlotLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBookingGig(gig)}
                      className="w-full mt-2 py-2.5 bg-gradient-to-r from-teal-900 to-slate-900 hover:from-teal-950 hover:to-slate-950 text-amber-300 font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center space-x-1.5 active:scale-95 cursor-pointer border border-amber-400/30"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span>⚡ Book This Gig (Direct Real-Time SLA)</span>
                    </button>
                  </div>
                ))}
              </div>

              {gigsList.length === 0 && (
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 text-center space-y-3">
                  <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                  <h4 className="font-extrabold text-teal-950 text-sm">Need a Custom Handcrafted Commission?</h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    {name} creates personalized custom pieces on request. Book directly to dispatch your order in real-time.
                  </p>
                  <button
                    type="button"
                    onClick={() => setBookingGig({
                      id: 'custom-gig',
                      creatorId: fullCreatorProfile?.id || 'c-1',
                      title: 'Bespoke Custom Art Commission',
                      category: fullCreatorProfile?.categories?.[0] || 'Personalized Clothing',
                      subCategory: 'Custom Art',
                      price: 1500,
                      estimatedDays: 4,
                      availableSlots: 5,
                      totalSlots: 5,
                      timeSlotBatchLabel: 'Standard Studio Hours',
                      active: true,
                      description: 'Custom handcrafted art made to your exact specifications.'
                    })}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all inline-flex items-center space-x-2 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-teal-950" />
                    <span>Book Custom Art Commission</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: VERIFIED REVIEWS */}
          {activeTab === 'reviews' && (
            <div className="space-y-4">
              <div className="bg-teal-900 text-white p-4 rounded-2xl flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Award className="w-6 h-6 text-amber-400 shrink-0" />
                  <div>
                    <h4 className="font-extrabold text-sm">Customer Trust & Star Ratings</h4>
                    <p className="text-xs text-slate-300">
                      ⭐ {rating} out of 5.0 based on {reviewsCount} verified custom orders on Nviel.
                    </p>
                  </div>
                </div>
              </div>

              {reviewsList.length === 0 ? (
                <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 text-center space-y-2">
                  <Star className="w-8 h-8 text-amber-400 mx-auto" />
                  <h4 className="font-extrabold text-teal-950 text-sm">No Verified Customer Reviews Yet</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Reviews appear here once customers confirm delivery of completed escrow orders.
                  </p>
                </div>
              ) : (
              <div className="space-y-3">
                {reviewsList.map((rev) => (
                  <div key={rev.id} className="bg-slate-50 rounded-2xl p-4 border border-slate-200/90 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="font-extrabold text-teal-950 text-xs sm:text-sm">{rev.customerName}</span>
                        <span className="text-[10px] text-slate-500">({rev.customerCity})</span>
                        {rev.verifiedPurchase && (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded-full border border-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified Order
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-amber-500 font-black flex items-center gap-1">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-100 leading-relaxed italic">
                      "{rev.comment}"
                    </p>

                    {rev.productTitle && (
                      <p className="text-[11px] text-slate-500 font-semibold">
                        Ordered: <span className="text-slate-800 font-bold">{rev.productTitle}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
              )}
            </div>
          )}

          {/* TAB 4: STUDIO BIO, WORKSHOP & E-KYC */}
          {activeTab === 'about' && (
            <div className="space-y-5 text-xs text-slate-700">
              <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3">
                <h3 className="font-extrabold text-teal-950 text-sm flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  <span>About Artisan Studio & Craft Philosophy</span>
                </h3>
                <p className="text-slate-600 leading-relaxed font-medium">{bio}</p>

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <h4 className="font-black text-teal-950">Artisan Craft Specialties:</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-extrabold text-[11px] border border-amber-200"
                      >
                        <Tag className="w-3 h-3 inline mr-1 text-amber-700" />
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Verification & Logistics Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2">
                  <div className="flex items-center space-x-2 text-teal-950 font-black">
                    <FileCheck className="w-4 h-4 text-emerald-600" />
                    <span>Aadhaar E-KYC Verification</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    UIDAI Government E-KYC Verified Creator. Bank account & GST details cross-verified for secure escrow payouts.
                  </p>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[10px] border border-emerald-300">
                    ✓ Verified Creator Badge Active
                  </span>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2">
                  <div className="flex items-center space-x-2 text-teal-950 font-black">
                    <Truck className="w-4 h-4 text-blue-600" />
                    <span>Shipping & Workshop Address</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Workshop Studio in {city}, {stateName}.
                  </p>
                  <p className="text-[10px] text-amber-800 font-extrabold">
                    Pan-India Insured Express Courier & Local Doorstep Pickup Supported.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Real-Time Gig & Custom Art Booking Drawer/Modal */}
        {bookingGig && (
          <div
            className="fixed inset-0 z-70 bg-teal-950/50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
            onClick={() => !isSubmittingBooking && setBookingGig(null)}
          >
            <div
              className="relative max-w-lg w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 p-5 space-y-4 max-h-[90dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-amber-500 text-teal-950 flex items-center justify-center font-black shadow-xs">
                    <Zap className="w-5 h-5 fill-teal-950" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-teal-950">Book Gig in Real-Time</h3>
                    <p className="text-[11px] text-slate-500">
                      Directly assigned to <span className="font-bold text-amber-900">{businessName || name}</span>
                    </p>
                  </div>
                </div>

                {!isSubmittingBooking && (
                  <button
                    onClick={() => setBookingGig(null)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              {bookingSuccess ? (
                <div className="p-8 text-center space-y-3">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>
                  <h4 className="text-base font-black text-teal-950">Gig Request Dispatched!</h4>
                  <p className="text-xs text-slate-600 max-w-xs mx-auto">
                    Your order request was sent in real-time to {businessName || name}. They have 15 minutes to accept before automated forwarding.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleConfirmDirectGigBooking} className="space-y-4 text-xs">
                  {/* Selected Package Summary Box */}
                  <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-200 text-amber-950 border border-amber-300">
                          {bookingGig.category}
                        </span>
                        <h4 className="font-extrabold text-teal-950 text-sm mt-1">{bookingGig.title}</h4>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-black text-emerald-700">₹{bookingGig.price}</span>
                        <div className="text-[10px] text-slate-500 font-bold">{bookingGig.estimatedDays} Days TAT</div>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed bg-white p-2 rounded-xl border border-amber-100">
                      {bookingGig.description}
                    </p>
                  </div>

                  {/* Slot & Turnaround Selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-extrabold text-slate-700 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> Working Slot
                      </label>
                      <select
                        value={customSlot}
                        onChange={(e) => setCustomSlot(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="9:00 AM - 10:00 AM">9:00 AM - 10:00 AM (Morning Slot)</option>
                        <option value="11:00 AM - 12:00 PM">11:00 AM - 12:00 PM (Mid-Day)</option>
                        <option value="2:00 PM - 3:00 PM">2:00 PM - 3:00 PM (Afternoon Focus)</option>
                        <option value="4:00 PM - 5:00 PM">4:00 PM - 5:00 PM (Evening Studio)</option>
                        <option value="6:00 PM - 7:00 PM">6:00 PM - 7:00 PM (Late Studio)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-extrabold text-slate-700 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-amber-600" /> Delivery Destination City
                      </label>
                      <input
                        type="text"
                        required
                        value={customCity}
                        onChange={(e) => setCustomCity(e.target.value)}
                        placeholder="e.g. Mumbai, Delhi, Patna"
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  {/* Customer Customization Notes */}
                  <div className="space-y-1">
                    <label className="font-extrabold text-slate-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Custom Instructions / Dimensions / Personalization
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      placeholder="Specify sizes, colors, personal names/text to paint, custom materials or deadline requests..."
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                    />
                  </div>

                  {/* SLA Notice Box */}
                  <div className="bg-teal-900 text-white p-3.5 rounded-2xl space-y-1.5 border border-slate-800">
                    <div className="flex items-center space-x-1.5 text-amber-300 font-extrabold text-[11px]">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Real-Time SLA & Seamless Auto-Re-routing</span>
                    </div>
                    <p className="text-[10px] text-slate-300 leading-relaxed">
                      This order will be dispatched instantly to {businessName || name}. If declined, cancelled, or unanswered within 15 minutes, it automatically cascades to the next verified artisan of the exact same craft profession ({bookingGig.category}).
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setBookingGig(null)}
                      disabled={isSubmittingBooking}
                      className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl transition-all cursor-pointer text-center"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmittingBooking}
                      className="flex-2 py-3 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-teal-950 font-black rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 active:scale-98 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmittingBooking ? (
                        <span>Dispatching in Real-Time...</span>
                      ) : (
                        <>
                          <Send className="w-4 h-4 text-teal-950" />
                          <span>Confirm & Dispatch Order (₹{bookingGig.price})</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Lightbox / Fullscreen Image Zoom Modal */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-60 bg-teal-950/50 flex items-center justify-center p-4 animate-in fade-in"
            onClick={() => setLightboxImage(null)}
          >
            <div className="relative max-w-2xl w-full bg-teal-900 rounded-3xl overflow-hidden p-2 space-y-3" onClick={(e) => e.stopPropagation()}>
              <div className="relative h-80 sm:h-96 w-full rounded-2xl overflow-hidden">
                <img src={lightboxImage.imageUrl} alt={lightboxImage.title} className="w-full h-full object-cover" />
                <button
                  onClick={() => setLightboxImage(null)}
                  className="absolute top-3 right-3 p-2 bg-teal-900/80 text-white rounded-full hover:bg-teal-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 text-white space-y-1">
                <h3 className="font-extrabold text-sm">{lightboxImage.title}</h3>
                <p className="text-xs text-amber-300">Category: {lightboxImage.category} • Estimated Cost: ₹{lightboxImage.price}</p>
                {lightboxImage.reviewText && (
                  <p className="text-xs text-slate-300 italic">"{lightboxImage.reviewText}"</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="bg-teal-900 p-4 text-slate-300 text-xs flex items-center justify-between border-t border-slate-800 shrink-0 flex-wrap gap-2">
          <div className="flex items-center space-x-2">
            <Lock className="w-4 h-4 text-emerald-400" />
            <span className="font-bold text-white">Nviel $0 Upfront Escrow Protection</span>
          </div>

          <p className="text-[11px] text-slate-400">
            Payment released to artisan studio only after customer confirms product delivery.
          </p>
        </div>
      </div>
    </div>
  );
};
