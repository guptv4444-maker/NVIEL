import React from 'react';
import { NvielLogo } from './NvielLogo';
import {
  Wrench,
  Building2,
  Sparkles,
  ShieldCheck,
  IndianRupee,
  Truck,
  Users,
  X,
  ArrowRight,
  Lock,
  CheckCircle2
} from 'lucide-react';
import { useLanguage } from '../utils/LanguageContext';

interface CreatorOnboardingInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToCreatorLogin: (type: 'individual_artist' | 'small_business') => void;
}

export const CreatorOnboardingInfoModal: React.FC<CreatorOnboardingInfoModalProps> = ({
  isOpen,
  onClose,
  onProceedToCreatorLogin,
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#0A1227] rounded-3xl max-w-xl w-full border border-teal-200 dark:border-cyan-500/30 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-teal-100 dark:border-cyan-500/20 bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-teal-50/80 dark:from-[#0E1A38] dark:to-[#0A1227] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <NvielLogo size="sm" />
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {isHi ? 'न्वील के साथ निर्माता बनें' : 'Create & Earn with NVIEL'}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider">
                  {isHi ? 'कारीगर एवं स्टूडियो' : 'Artisan & Studio'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isHi
                  ? 'अपनी कला को व्यवसाय में बदलें और पूरे भारत में कस्टम ऑर्डर्स पाएं।'
                  : 'Turn your craftsmanship into a thriving custom goods business.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Dedicated Creator Account Notice */}
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 flex items-start space-x-3">
            <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-bold">
                {isHi ? 'समर्पित कारीगर खाता सूचना' : 'Dedicated Creator Account Registration'}
              </p>
              <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                {isHi
                  ? 'आपकी ग्राहक खरीदारी और एस्क्रो सुरक्षा को बनाए रखने के लिए, कारीगर पोर्टल के लिए एक समर्पित कारीगर खाते की आवश्यकता होती है। आगे बढ़ने पर आपका वर्तमान ग्राहक सत्र सुरक्षित रूप से समाप्त हो जाएगा और आप कारीगर के रूप में लॉगिन या रजिस्टर कर सकेंगे।'
                  : 'To protect your customer orders and escrow security, the Creator Hub requires a dedicated Creator account. Proceeding will sign out of your customer session so you can log in or register as a verified Creator/Studio.'}
              </p>
            </div>
          </div>

          {/* 3 Core Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/50 flex items-center justify-center text-orange-600 dark:text-orange-400">
                <IndianRupee className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {isHi ? '100% सुरक्षित भुगतान' : 'Guaranteed Payouts'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isHi
                  ? 'ऑर्डर शुरू होने से पहले ग्राहक राशि एस्क्रो में जमा होती है।'
                  : 'Customer funds locked in Escrow before you begin crafting.'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-950/50 flex items-center justify-center text-teal-600 dark:text-teal-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {isHi ? 'सीधे ग्राहक मांग' : 'Direct Customer Demands'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isHi
                  ? 'अपनी शर्तों और कीमत पर वास्तविक खरीदारों को कोटेशन भेजें।'
                  : 'Bid transparently on verified customer custom requests.'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/50 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {isHi ? 'सत्यापित बैज' : 'Verified Studio Badge'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isHi
                  ? 'आधार एवं कार्यशाला सत्यापन से ग्राहकों का भरोसा जीतें।'
                  : 'Build trust with government KYC and portfolio verification.'}
              </p>
            </div>
          </div>

          {/* Two Tracks */}
          <div className="space-y-3 pt-1">
            <h4 className="text-xs font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider">
              {isHi ? 'अपनी श्रेणी चुनें' : 'Choose Your Track'}
            </h4>

            {/* Individual Artist */}
            <div className="p-4 rounded-2xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start space-x-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h5 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {isHi ? 'व्यक्तिगत कलाकार / स्वतंत्र कारीगर' : 'Individual Creator / Solo Artisan'}
                  </h5>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {isHi
                      ? 'हैंडमेड, स्केच, कस्टमाइज़्ड कपड़े, चमड़ा, राल एवं शिल्प कारीगर।'
                      : 'Handmade crafts, sketches, custom leather, resin art & bespoke pieces.'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onProceedToCreatorLogin('individual_artist')}
                className="w-full sm:w-auto px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer shrink-0 active:scale-95"
              >
                <span>{isHi ? 'कारीगर के रूप में जुड़ें' : 'Join as Artisan'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Small Business */}
            <div className="p-4 rounded-2xl border border-purple-200 dark:border-purple-500/30 bg-purple-50/40 dark:bg-purple-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start space-x-3">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h5 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {isHi ? 'छोटा व्यवसाय / वर्कशॉप स्टूडियो' : 'Small Business / Workshop Studio'}
                  </h5>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {isHi
                      ? 'एमएसएमई कार्यशालाएं, बल्क परिधान निर्माता एवं उत्पादन इकाइयां।'
                      : 'MSME registered studios, bulk garment units & workshop manufacturers.'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onProceedToCreatorLogin('small_business')}
                className="w-full sm:w-auto px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer shrink-0 active:scale-95"
              >
                <span>{isHi ? 'स्टूडियो के रूप में जुड़ें' : 'Join as Studio'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-teal-100 dark:border-cyan-500/20 bg-slate-50 dark:bg-[#0E1A38] flex items-center justify-between text-xs">
          <div className="flex items-center space-x-1.5 text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{isHi ? '0% प्रारंभिक कमीशन' : '0% Launch Commission on First 5 Orders'}</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isHi ? 'रद्द करें' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
};
