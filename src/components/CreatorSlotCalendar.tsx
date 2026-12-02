import React, { useState } from 'react';
import { CreatorProfile, CreatorGig } from '../types';
import { Calendar, Clock, Plus, CheckCircle2, ShieldCheck, Sparkles, Layers, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { HOURLY_SLOTS } from './CreatorGigManager';
import { useLanguage } from '../utils/LanguageContext';

interface CreatorSlotCalendarProps {
  creator: CreatorProfile;
  onUpdateCreatorGigs?: (gigs: CreatorGig[]) => void;
}

const DAYS_OF_WEEK_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAYS_OF_WEEK_HI = ['सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार', 'रविवार'];

export const CreatorSlotCalendar: React.FC<CreatorSlotCalendarProps> = ({ creator, onUpdateCreatorGigs }) => {
  const { language } = useLanguage();
  const DAYS_OF_WEEK = language === 'hi' ? DAYS_OF_WEEK_HI : DAYS_OF_WEEK_EN;

  const [selectedDay, setSelectedDay] = useState<string>(DAYS_OF_WEEK[0]);
  const [gigs, setGigs] = useState<CreatorGig[]>(creator.gigs || []);
  const [viewMode, setViewMode] = useState<'day_grid' | 'week_matrix'>('day_grid');

  const toggleSlotForHour = (hourSlotLabel: string, startHour: number, endHour: number) => {
    const existingIndex = gigs.findIndex((g) => g.hourSlotLabel === hourSlotLabel || g.startHour === startHour);

    let updatedGigs: CreatorGig[];

    if (existingIndex >= 0) {
      // Toggle active status
      updatedGigs = gigs.map((g, idx) => (idx === existingIndex ? { ...g, active: !g.active } : g));
    } else {
      // Add new gig for this hour slot
      const newGig: CreatorGig = {
        id: `gig-cal-${Date.now()}-${startHour}`,
        creatorId: creator.id,
        title: `${hourSlotLabel} ${language === 'hi' ? 'क्राफ्टिंग स्लॉट' : 'Crafting Slot'} (${creator.categories[0] || 'Custom Craft'})`,
        category: creator.categories[0] || 'Personalized Clothing',
        subCategory: 'Custom Order',
        estimatedDays: 3,
        price: 1500,
        availableSlots: 4,
        totalSlots: 5,
        timeSlotBatchLabel: `Booked Slot: ${hourSlotLabel}`,
        description: `Dedicated studio time reserved for ${hourSlotLabel} customer requests.`,
        active: true,
        startHour,
        endHour,
        hourSlotLabel
      };
      updatedGigs = [newGig, ...gigs];
    }

    setGigs(updatedGigs);
    if (onUpdateCreatorGigs) onUpdateCreatorGigs(updatedGigs);
  };

  const activeBookedSlotsCount = gigs.filter((g) => g.active).length;

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm space-y-4 sm:space-y-6">
      {/* Calendar Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-black text-teal-950">
              {language === 'hi' ? 'क्रिएटर स्टूडियो समय-स्लॉट कैलेंडर' : 'Creator Studio Time-Slot Calendar'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            {language === 'hi'
              ? `अपनी प्रति घंटा कार्य पाली (उदा. 1:00 AM - 2:00 AM या 2:00 PM - 3:00 PM) निर्धारित करें। आपके बुक किए गए स्लॉट के दौरान ${creator.city} में जमा किए गए अनुरोध निष्पक्ष क्रम में सीधे आपको निर्देशित किए जाते हैं।`
              : `Schedule your hourly working shifts (e.g. 1:00 AM - 2:00 AM or 2:00 PM - 3:00 PM). Requests submitted in ${creator.city} during your booked slots are routed directly to you in fair sequential order.`}
          </p>
        </div>

        <div className="flex items-center space-x-2 self-start sm:self-auto">
          <button
            onClick={() => setViewMode('day_grid')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              viewMode === 'day_grid'
                ? 'bg-teal-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {language === 'hi' ? '24-घंटे दिवस दृश्य' : '24-Hour Day View'}
          </button>
          <button
            onClick={() => setViewMode('week_matrix')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              viewMode === 'week_matrix'
                ? 'bg-amber-500 text-teal-950 shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {language === 'hi' ? 'साप्ताहिक पाली मैट्रिक्स' : 'Weekly Shift Matrix'}
          </button>
        </div>
      </div>

      {/* Days Selector Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 border-b border-slate-100">
        {DAYS_OF_WEEK.map((day) => (
          <button
            key={day}
            onClick={() => setSelectedDay(day)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap flex items-center space-x-1.5 cursor-pointer ${
              selectedDay === day
                ? 'bg-amber-500 text-teal-950 shadow-xs'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{day}</span>
          </button>
        ))}
      </div>

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-amber-50/80 border border-amber-200 p-3.5 rounded-2xl flex items-center space-x-3">
          <Clock className="w-8 h-8 text-amber-600 p-1.5 bg-amber-100 rounded-xl" />
          <div>
            <span className="text-[10px] font-bold text-amber-900 uppercase">{language === 'hi' ? 'बुक किए गए सक्रिय स्लॉट' : 'Booked Active Slots'}</span>
            <span className="text-base font-black text-teal-950 block">{activeBookedSlotsCount} {language === 'hi' ? 'घंटे आरक्षित' : 'Hours Reserved'}</span>
          </div>
        </div>

        <div className="bg-emerald-50/80 border border-emerald-200 p-3.5 rounded-2xl flex items-center space-x-3">
          <ShieldCheck className="w-8 h-8 text-emerald-600 p-1.5 bg-emerald-100 rounded-xl" />
          <div>
            <span className="text-[10px] font-bold text-emerald-900 uppercase">{language === 'hi' ? 'सिटी ऑटो-कतार' : 'City Auto-Queue'}</span>
            <span className="text-base font-black text-teal-950 block">{language === 'hi' ? '1-बाय-1 सीधी रूटिंग' : '1-by-1 Direct Routing'}</span>
          </div>
        </div>

        <div className="bg-teal-900 text-white p-3.5 rounded-2xl flex items-center space-x-3">
          <Sparkles className="w-8 h-8 text-amber-400 p-1.5 bg-slate-800 rounded-xl" />
          <div>
            <span className="text-[10px] font-bold text-slate-300 uppercase">{language === 'hi' ? 'आपका स्थान' : 'Your Location'}</span>
            <span className="text-base font-black text-amber-300 block">{creator.city}, {creator.state}</span>
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: DAY GRID */}
      {viewMode === 'day_grid' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>{language === 'hi' ? `${selectedDay} के लिए 24 घंटे के स्लॉट दिखा रहा है:` : `Showing 24 Hourly Slots for ${selectedDay}:`}</span>
            <span className="text-amber-700">{language === 'hi' ? 'बुकिंग चालू/बंद करने के लिए स्लॉट पर क्लिक करें' : 'Click slot to toggle booking on/off'}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {HOURLY_SLOTS.map((slot, idx) => {
              const matchingGig = gigs.find(
                (g) => g.hourSlotLabel === slot.label || g.startHour === slot.startHour
              );
              const isBooked = matchingGig && matchingGig.active;

              return (
                <div
                  key={idx}
                  onClick={() => toggleSlotForHour(slot.label, slot.startHour, slot.endHour)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-2 group ${
                    isBooked
                      ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-teal-950 border-amber-400 shadow-md scale-102 ring-2 ring-amber-400/50'
                      : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {slot.label}
                    </span>
                    {isBooked ? (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-teal-950 text-amber-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-amber-400" /> {language === 'hi' ? 'बुक किया गया' : 'Booked'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400 group-hover:text-slate-600">
                        {language === 'hi' ? '+ बुक करने के लिए टैप करें' : '+ Tap to Book'}
                      </span>
                    )}
                  </div>

                  <p className={`text-[11px] leading-snug ${isBooked ? 'text-teal-950 font-medium' : 'text-slate-500'}`}>
                    {isBooked
                      ? matchingGig.title
                      : (language === 'hi' ? 'ग्राहक अनुरोधों के लिए स्लॉट उपलब्ध है।' : 'Slot available for customer requests.')}
                  </p>

                  <div className={`pt-2 border-t text-[10px] font-bold flex items-center justify-between ${
                    isBooked ? 'border-amber-400/80 text-teal-950' : 'border-slate-100 text-slate-400'
                  }`}>
                    <span>{isBooked ? `₹${matchingGig.price} • ${matchingGig.estimatedDays} ${language === 'hi' ? 'दिन' : 'Days'}` : (language === 'hi' ? 'कतार तैयार' : '1-by-1 Queue Ready')}</span>
                    <span>{isBooked ? (language === 'hi' ? 'सक्रिय' : 'Active Shift') : (language === 'hi' ? 'खाली' : 'Off Duty')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: WEEKLY MATRIX */}
      {viewMode === 'week_matrix' && (
        <div className="space-y-3">
          <div className="bg-teal-900 text-white p-4 rounded-2xl text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> {language === 'hi' ? 'साप्ताहिक स्टूडियो संचालन अनुसूची' : 'Weekly Studio Operating Schedule'}
              </span>
              <span className="text-slate-400 text-[11px]">{language === 'hi' ? 'दिनों के पार ग्राहक मांगों को ऑटो-रूट करता है' : 'Auto-Routes Customer Demands across days'}</span>
            </div>
            <p className="text-slate-300">
              {language === 'hi'
                ? `सक्रिय बुक किए गए स्लॉट को प्राथमिकता डिस्पैच मिलती है जब ${creator.city} में ग्राहक कस्टम काम का अनुरोध करते हैं।`
                : `Active booked slots receive priority dispatch when customers in ${creator.city} request custom work.`}
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                  <th className="p-3 border-r border-slate-200">{language === 'hi' ? 'समय विंडो' : 'Hour Window'}</th>
                  {DAYS_OF_WEEK.map((day) => (
                    <th key={day} className="p-3 text-center border-r border-slate-200 min-w-[100px]">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {HOURLY_SLOTS.slice(0, 12).map((slot, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="p-3 font-bold bg-slate-50 border-r border-slate-200 whitespace-nowrap">
                      {slot.label}
                    </td>
                    {DAYS_OF_WEEK.map((day) => {
                      const isBooked = gigs.some(
                        (g) => g.active && (g.hourSlotLabel === slot.label || g.startHour === slot.startHour)
                      );

                      return (
                        <td
                          key={day}
                          onClick={() => toggleSlotForHour(slot.label, slot.startHour, slot.endHour)}
                          className={`p-2 text-center border-r border-slate-200 cursor-pointer transition-all ${
                            isBooked ? 'bg-amber-400 font-black text-teal-950' : 'hover:bg-amber-50/50'
                          }`}
                        >
                          {isBooked ? (language === 'hi' ? '⏰ बुक किया' : '⏰ Booked') : '—'}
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
    </div>
  );
};
