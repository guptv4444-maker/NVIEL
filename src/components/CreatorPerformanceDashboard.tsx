import React, { useMemo, useState } from 'react';
import { CreatorProfile, CustomRequest, UserAccount } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { formatDisplayDate } from '../utils/dateFormat';
import { ManageEarnAndPayModal } from './ManageEarnAndPayModal';
import {
  TrendingUp,
  Award,
  DollarSign,
  Star,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Users,
  Sparkles,
  Zap,
  BarChart2,
  PieChart as PieIcon,
  AlertTriangle,
  CalendarClock,
  Settings
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell
} from 'recharts';

interface CreatorPerformanceDashboardProps {
  creator: CreatorProfile;
  requests: CustomRequest[];
  currentUser?: UserAccount;
}

const CHART_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6'];

export const CreatorPerformanceDashboard: React.FC<CreatorPerformanceDashboardProps> = ({ creator, requests, currentUser: initialUser }) => {
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  const [currentUser, setCurrentUser] = useState<UserAccount | undefined>(initialUser);
  const [showManageModal, setShowManageModal] = useState<boolean>(false);

  const creatorRequests = useMemo(() => {
    return requests.filter(
      (r) =>
        r.currentAssignedCreatorId === creator.id ||
        r.bids.some((b) => b.creatorId === creator.id)
    );
  }, [requests, creator.id]);

  const assignedOrders = useMemo(() => {
    return creatorRequests.filter(
      (r) =>
        r.currentAssignedCreatorId === creator.id ||
        Boolean(r.selectedBidId && r.bids.some((b) => b.id === r.selectedBidId && b.creatorId === creator.id))
    );
  }, [creatorRequests, creator.id]);

  const fulfilledOrders = useMemo(() => {
    return assignedOrders.filter(
      (r) => r.status === 'completed' || r.escrowStatus === 'paid_held_in_nviel' || r.isEscrowPaid
    );
  }, [assignedOrders]);

  const completedOrdersList = useMemo(() => {
    return assignedOrders.filter((r) => r.status === 'completed');
  }, [assignedOrders]);

  const totalEarnedRupees = useMemo(() => {
    return fulfilledOrders.reduce((sum, r) => {
      const matchedBid = r.bids.find((b) => b.id === r.selectedBidId && b.creatorId === creator.id) || r.bids.find((b) => b.creatorId === creator.id);
      const val = matchedBid?.priceQuote || r.paidAmount || r.budgetMax || 0;
      return sum + Math.round(val * 0.95);
    }, 0);
  }, [fulfilledOrders, creator.id]);

  const totalFulfilled = Math.max(creator.completedOrders || 0, completedOrdersList.length);
  const completionRatePercent = assignedOrders.length > 0
    ? Number(((completedOrdersList.length / assignedOrders.length) * 100).toFixed(1))
    : 100;

  // Real Monthly Revenue Chart Data derived from fulfilled/active orders
  const monthlyRevenueData = useMemo(() => {
    const bucketMap = new Map<string, { month: string; earnings: number; orders: number; proposals: number }>();
    creatorRequests.forEach((r) => {
      const monthLabel = formatDisplayDate(r.createdAt, { month: 'short' }) || (language === 'hi' ? 'हालिया' : 'Recent');
      const prev = bucketMap.get(monthLabel) || { month: monthLabel, earnings: 0, orders: 0, proposals: 0 };
      prev.proposals += 1;
      const isFulfilled = r.status === 'completed' || r.escrowStatus === 'paid_held_in_nviel' || r.isEscrowPaid;
      const isAssigned = r.currentAssignedCreatorId === creator.id || r.bids.some((b) => b.id === r.selectedBidId && b.creatorId === creator.id);
      if (isAssigned && isFulfilled) {
        const matchedBid = r.bids.find((b) => b.id === r.selectedBidId) || r.bids.find((b) => b.creatorId === creator.id);
        const val = matchedBid?.priceQuote || r.paidAmount || r.budgetMax || 0;
        prev.earnings += Math.round(val * 0.95);
        prev.orders += 1;
      }
      bucketMap.set(monthLabel, prev);
    });
    return Array.from(bucketMap.values());
  }, [creatorRequests, creator.id, language]);

  // Real Category Revenue Distribution Data derived from creator's bids & orders
  const categoryData = useMemo(() => {
    if (creatorRequests.length === 0) return [];
    const catCounts = new Map<string, number>();
    creatorRequests.forEach((r) => {
      const cat = r.category || 'Custom Craft';
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });
    const total = creatorRequests.length;
    return Array.from(catCounts.entries()).map(([name, count], idx) => ({
      name,
      value: Math.round((count / total) * 100),
      count,
      color: CHART_COLORS[idx % CHART_COLORS.length],
    }));
  }, [creatorRequests]);

  // Real Slot Efficiency derived from creator gigs or live requests
  const slotEfficiencyData = useMemo(() => {
    const activeGigs = (creator.gigs || []).filter((g) => g.active);
    if (activeGigs.length > 0) {
      return activeGigs.slice(0, 6).map((gig) => {
        const total = Math.max(1, gig.totalSlots || 1);
        const booked = Math.max(0, total - (gig.availableSlots ?? total));
        const demand = booked > 0 ? Math.round((booked / total) * 100) : 50;
        return {
          slot: gig.hourSlotLabel || gig.timeSlotBatchLabel || gig.title.slice(0, 12),
          demand,
        };
      });
    }
    const hourBuckets = new Map<string, number>();
    creatorRequests.forEach((r) => {
      const d = new Date(r.createdAt);
      if (Number.isNaN(d.getTime())) return;
      const hr = d.getHours();
      const label = `${hr % 12 || 12} ${hr >= 12 ? 'PM' : 'AM'}`;
      hourBuckets.set(label, (hourBuckets.get(label) || 0) + 1);
    });
    const maxCount = Math.max(1, ...Array.from(hourBuckets.values()));
    return Array.from(hourBuckets.entries()).slice(0, 6).map(([slot, count]) => ({
      slot,
      demand: Math.round((count / maxCount) * 100),
    }));
  }, [creator.gigs, creatorRequests]);

  const isNewCreator = totalFulfilled === 0 && fulfilledOrders.length === 0;
  const ratingScore = creator.reviewsCount ? creator.rating : (isNewCreator ? 5.0 : 4.9);
  const reviewsCount = creator.reviewsCount || 0;

  const renderOnboardingTracker = () => {
    if (!currentUser || !currentUser.onboardingFee) return null;
    const fee = currentUser.onboardingFee;
    
    // Only show the tracker if status is PAY_FROM_EARNINGS or OVERDUE
    if (fee.status !== 'PAY_FROM_EARNINGS' && fee.status !== 'OVERDUE') return null;

    const isOverdue = fee.deadlineTimestamp && Date.now() > fee.deadlineTimestamp;
    const daysRemaining = fee.deadlineTimestamp ? Math.max(0, Math.ceil((fee.deadlineTimestamp - Date.now()) / (1000 * 60 * 60 * 24))) : 0;
    const feeTotal = fee.amount || (currentUser.creatorType === 'small_business' ? 1500 : 1000);
    const progressPercent = Math.min(100, Math.max(0, (fee.recoveredAmount / feeTotal) * 100));

    return (
      <div className={`p-5 rounded-3xl border-2 shadow-sm space-y-4 ${isOverdue ? 'border-rose-500 bg-rose-50/30 dark:bg-rose-950/20' : 'border-amber-300 bg-amber-50/20 dark:bg-amber-950/20'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <CalendarClock className={`w-5 h-5 ${isOverdue ? 'text-rose-600' : 'text-amber-600'}`} />
              <h3 className={`font-serif font-bold text-lg ${isOverdue ? 'text-rose-900 dark:text-rose-200' : 'text-teal-950 dark:text-white'}`}>
                {isOverdue ? 'ONBOARDING FEE OVERDUE' : 'Onboarding Fee Recovery Tracker'}
              </h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-slate-300 font-medium mt-1">
              Your one-time {formatPrice(feeTotal)} fee is being safely recovered from your completed order payouts.
            </p>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold uppercase text-stone-500 dark:text-slate-400 tracking-wider">Remaining Balance</span>
            <div className={`text-2xl font-black font-mono tabular-nums ${isOverdue ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
              {formatPrice(fee.remainingAmount)}
            </div>
          </div>
        </div>

        <div className="pt-2">
          <div className="flex justify-between text-xs font-bold text-stone-600 dark:text-slate-300 mb-1 tabular-nums">
            <span>{formatPrice(fee.recoveredAmount)} Recovered</span>
            <span>Total: {formatPrice(feeTotal)}</span>
          </div>
          <div className="h-3 w-full bg-stone-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div 
              className={`h-full ${isOverdue ? 'bg-rose-500' : 'bg-amber-500'} transition-all duration-1000`} 
              style={{ width: `${progressPercent}%` }} 
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-t border-stone-200 dark:border-slate-800 pt-3 mt-3 gap-3">
          <div className="text-xs font-medium text-stone-600 dark:text-slate-300 flex items-center space-x-1.5">
            {isOverdue ? (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span className="text-rose-700 dark:text-rose-400 font-bold">The Earn & Pay deadline has passed. Please complete pending orders to clear this balance.</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4 text-amber-600" />
                <span><strong className="text-amber-700 dark:text-amber-400 tabular-nums">{daysRemaining} days</strong> remaining until the Earn & Pay deadline.</span>
              </>
            )}
          </div>
          <div className="flex items-center space-x-2">
            {fee.recoveryHistory && fee.recoveryHistory.length > 0 && (
              <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2 py-1 rounded border border-teal-100 dark:border-teal-800">
                {fee.recoveryHistory.length} Recovery Payment(s)
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowManageModal(true)}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center space-x-1 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Manage Earn & Pay</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {renderOnboardingTracker()}

      {showManageModal && currentUser && (
        <ManageEarnAndPayModal
          currentUser={currentUser}
          onClose={() => setShowManageModal(false)}
          onUpdate={(updated) => setCurrentUser(updated)}
        />
      )}
      
      {/* Top Header Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0E1A38] p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {language === 'hi' ? 'नेट क्रिएटर आय (95%)' : 'Net Escrow Earnings (95%)'}
            </span>
            <span className={`p-2 rounded-xl font-bold text-xs tabular-nums ${isNewCreator ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'}`}>
              {isNewCreator ? (language === 'hi' ? 'नया खाता' : 'New Studio') : `${fulfilledOrders.length} ${language === 'hi' ? 'ऑर्डर' : 'orders'}`}
            </span>
          </div>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-teal-950 dark:text-white tabular-nums">{formatPrice(totalEarnedRupees)}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{language === 'hi' ? 'कुल अर्जित' : 'earned'}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{language === 'hi' ? 'एस्क्रो भुगतान की गारंटी' : 'Escrow Payouts Guaranteed'}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1A38] p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {language === 'hi' ? 'ऑर्डर पूरा करने की दर' : 'Order Completion Rate'}
            </span>
            <span className={`p-2 rounded-xl font-bold text-xs ${isNewCreator ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300'}`}>
              {isNewCreator ? (language === 'hi' ? 'तैयार' : 'Ready') : (language === 'hi' ? 'सत्यापित' : 'Verified')}
            </span>
          </div>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-teal-950 dark:text-white tabular-nums">{completionRatePercent}%</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{language === 'hi' ? 'डिलिवरी स्कोर' : 'Delivery Score'}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800 tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{totalFulfilled} {language === 'hi' ? 'पूर्ण किए गए ऑर्डर' : 'Fulfilled Orders'}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1A38] p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {language === 'hi' ? 'ग्राहक रेटिंग' : 'Customer Rating'}
            </span>
            <span className="p-2 bg-amber-500 text-teal-950 rounded-xl font-bold text-xs flex items-center gap-1 tabular-nums">
              <Star className="w-3 h-3 fill-slate-950" /> {ratingScore}
            </span>
          </div>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-teal-950 dark:text-white tabular-nums">{ratingScore}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">/ 5.0</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>{reviewsCount > 0 ? `${reviewsCount} ${language === 'hi' ? 'समीक्षाएं' : 'reviews'}` : (language === 'hi' ? 'नया क्रिएटर खाता' : 'New Creator Profile')}</span>
          </div>
        </div>

        <div className="bg-teal-900 dark:bg-slate-900 text-white p-5 rounded-3xl border border-slate-800 shadow-md space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {language === 'hi' ? 'ऑटो डिस्पैच कतार' : 'Fair Queue Auto-Dispatch'}
            </span>
            <span className="p-1.5 bg-amber-500 text-teal-950 rounded-lg font-black text-[10px]">
              {language === 'hi' ? 'सक्रिय' : 'Active'}
            </span>
          </div>
          <div className="flex items-baseline space-x-1">
            <span className="text-2xl font-black text-amber-400 tabular-nums">100%</span>
            <span className="text-xs text-slate-300 font-medium">{language === 'hi' ? 'निष्पक्ष वितरण' : 'Equal Priority'}</span>
          </div>
          <div className="text-[11px] text-slate-300 flex items-center gap-1 pt-1 border-t border-slate-800">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>{language === 'hi' ? 'अनुक्रमिक 1-बाय-1 रूटिंग' : 'Sequential 1-by-1 Routing'}</span>
          </div>
        </div>
      </div>

      {/* Main Charts Section */}
      {isNewCreator && creatorRequests.length === 0 ? (
        <div className="bg-white dark:bg-[#0E1A38] p-8 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm text-center space-y-4 sm:space-y-6">
          <div className="w-14 h-14 bg-amber-100 dark:bg-amber-950/60 rounded-3xl flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400 shadow-2xs">
            <BarChart2 className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-black text-teal-950 dark:text-white">
              {language === 'hi' ? 'लाइव एनालिटिक्स और रेवेन्यू ट्रैकर' : 'Live Revenue & Analytics Tracker'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'hi'
                ? 'जैसे ही आप अपना पहला कस्टम ऑर्डर पूरा करेंगे, आपका मासिक रेवेन्यू चार्ट, कैटेगरी वितरण और प्रति घंटा डिमांड एनालिटिक्स यहाँ लाइव हो जाएगा।'
                : 'As soon as you submit bids or fulfill your first custom order on Nviel, your live earnings breakdown, category share, and slot metrics will populate here.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-left max-w-2xl mx-auto">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-400">Step 1</span>
              <p className="text-xs font-bold text-teal-950 dark:text-white">{language === 'hi' ? 'मार्केटप्लेस में प्रपोजल भेजें' : 'Submit Bids in Marketplace'}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{language === 'hi' ? 'खुली ग्राहक मांगों पर अपनी दरें कोट करें' : 'Quote custom rates on active customer demands'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-blue-700 dark:text-blue-400">Step 2</span>
              <p className="text-xs font-bold text-teal-950 dark:text-white">{language === 'hi' ? 'एस्क्रो स्वीकार एवं निर्माण' : 'Accept Escrow & Craft'}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{language === 'hi' ? 'फोटो अपडेट साझा करें और ऑर्डर पूरा करें' : 'Share photo updates and build with confidence'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400">Step 3</span>
              <p className="text-xs font-bold text-teal-950 dark:text-white">{language === 'hi' ? 'सीधे बैंक पेआउट प्राप्त करें' : 'Direct Bank Payout'}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{language === 'hi' ? 'ग्राहक स्वीकृति पर 95% पेआउट जारी' : '95% payout releases automatically to your bank'}</p>
            </div>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue Trend Area Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0E1A38] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-teal-950 dark:text-white flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-amber-500" />
                <span>{language === 'hi' ? 'मासिक आय और प्रस्ताव प्रदर्शन' : 'Monthly Earnings & Proposal Performance'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'hi' ? 'न्वील पर स्वीकृत ग्राहक प्रस्तावों से उत्पन्न वास्तविक राजस्व' : 'Live revenue generated from verified customer proposals on Nviel'}
              </p>
            </div>
            <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
              {language === 'hi' ? 'लाइव एस्क्रो डेटा' : 'Live Escrow Data'}
            </span>
          </div>

          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyRevenueData}>
                <defs>
                  <linearGradient id="colorEarnings" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(val) => formatPrice(Number(val) || 0, { compact: true })} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', color: '#fff', fontSize: '12px' }}
                  formatter={(value: any) => [formatPrice(Number(value) || 0), language === 'hi' ? 'कमाई' : 'Earnings']}
                />
                <Area type="monotone" dataKey="earnings" stroke="#f59e0b" strokeWidth={3} fillOpacity={1} fill="url(#colorEarnings)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Revenue Distribution */}
        <div className="bg-white dark:bg-[#0E1A38] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-black text-teal-950 dark:text-white flex items-center gap-2">
              <PieIcon className="w-5 h-5 text-amber-500" />
              <span>{language === 'hi' ? 'श्रेणी का हिस्सा' : 'Category Share'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{language === 'hi' ? 'क्राफ्ट प्रकार के अनुसार आपके ऑर्डर का वितरण' : 'Distribution of your proposals & orders by craft type'}</p>

            <div className="h-48 w-full mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', color: '#fff' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {categoryData.map((cat, idx) => (
              <div key={idx} className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-bold">
                <span className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                  {cat.name}
                </span>
                <span className="tabular-nums">{cat.value}% ({cat.count})</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Hourly Slot Efficiency & Conversion Rate */}
      {slotEfficiencyData.length > 0 && (
      <div className="bg-white dark:bg-[#0E1A38] p-6 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-teal-950 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <span>{language === 'hi' ? 'प्रति घंटा स्लॉट मांग और ग्राहक डिस्पैच मैच' : 'Hourly Slot Booking Demand & Dispatch Activity'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'hi'
                ? `${creator.city} में आपके निर्धारित स्लॉट और लाइव अनुरोधों की गतिविधि`
                : `Live customer demand intensity across your active time slots in ${creator.city}`}
            </p>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={slotEfficiencyData}>
              <XAxis dataKey="slot" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} unit="%" />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', color: '#fff' }} />
              <Bar dataKey="demand" fill="#10b981" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      )}
    </div>
  );
};
