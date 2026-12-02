import React, { useState, useRef } from 'react';
import { NvielLogo } from './NvielLogo';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { useFounderPhoto, DEFAULT_FOUNDER_IMAGE, BACKUP_FOUNDER_IMAGE, PUBLIC_FOUNDER_IMAGE_URL } from '../utils/founderPhotoManager';
import { compressImageFile } from '../utils/imageCompressor';
import {
  Sparkles,
  Heart,
  UserCheck,
  CheckCircle2,
  ArrowRight,
  Globe,
  Award,
  BookOpen,
  Quote,
  Compass,
  Palette,
  Smartphone,
  GraduationCap,
  Briefcase,
  Layers,
  Zap,
  Target,
  Camera,
  Upload,
  RefreshCw,
  Code2,
  Lock,
  Phone,
  Mail
} from 'lucide-react';

interface BrandPhilosophyProps {
  onOpenPostRequestModal: () => void;
  onOpenSettingsModal?: (tab: 'profile' | 'bank' | 'aadhaar' | 'delivery' | 'permissions' | 'theme') => void;
}

export const BrandPhilosophy: React.FC<BrandPhilosophyProps> = ({ onOpenPostRequestModal, onOpenSettingsModal }) => {
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  const { photo: founderPhoto, updatePhoto } = useFounderPhoto();
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const compressed = await compressImageFile(file, { maxWidth: 800, maxHeight: 800, quality: 0.85 });
      await updatePhoto(compressed.dataUrl);
    } catch (err) {
      console.error('Error uploading founder photo:', err);
    } finally {
      setIsUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  return (
    <div className="space-y-10 max-w-5xl mx-auto pb-12">
      {/* HERO SECTION - NVIEL: WORLD OF PERSONALIZATION */}
      <div className="bg-gradient-to-br from-slate-950 via-amber-950/90 to-slate-900 text-white rounded-3xl p-6 sm:p-8 text-center relative overflow-hidden shadow-2xl border border-amber-500/30">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-3xl mx-auto space-y-3 sm:space-y-6 relative z-10">
          <div className="flex justify-center mb-1 sm:mb-2">
            <div className="p-2 sm:p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-amber-400/30 shadow-xl inline-block">
              <NvielLogo size="lg" lightText={true} />
            </div>
          </div>

          <p className="text-xs font-bold uppercase tracking-widest text-amber-300 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{language === 'hi' ? 'न्वील: पर्सनल का संसार' : 'NVIEL · World Of Personalization'}</span>
          </p>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight font-serif text-white leading-tight text-balance">
            {language === 'hi' ? 'न्वील की कहानी: बचपन के जुनून से क्रांति तक' : "The Nviel Story: From Childhood Curiosity to a Tech Movement"}
          </h1>

          <p className="text-amber-200/95 font-medium text-xs sm:text-base italic max-w-2xl mx-auto leading-relaxed">
            {language === 'hi'
              ? '"देवरिया से पटना, 3 असफल स्टार्टअप्स, 7 साल की तपस्या और लाखों लोगों के जीवन में प्रभाव डालने का लक्ष्य — विकास गुप्त द्वारा रचित।"'
              : '"Deoria to Patna, 3 failed startups, 7 years of relentless learning, and a vision to empower millions — Created by Vikash Gupt."'}
          </p>

          <div className="pt-2 flex justify-center">
            <button
              onClick={onOpenPostRequestModal}
              className="px-5 py-2.5 sm:px-7 sm:py-3.5 bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-teal-950 font-black text-xs sm:text-sm rounded-xl sm:rounded-2xl shadow-xl shadow-amber-500/25 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 cursor-pointer"
            >
              <span>{language === 'hi' ? '+ अपनी सोच को हकीकत बनाएं' : 'Post Your Custom Request'}</span>
              <ArrowRight className="w-4 h-4 text-teal-950" />
            </button>
          </div>
        </div>
      </div>

      {/* FOUNDER & NVIEL STORY MAIN CONTAINER */}
      <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-amber-200/80 dark:border-amber-500/25 p-6 sm:p-8 shadow-xl relative overflow-hidden space-y-10">
        {/* Founder Badge Header */}
        <div className="space-y-4 pb-8 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
            <div className="relative shrink-0 group">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-tr from-amber-500 via-orange-400 to-amber-300 p-1 shadow-xl overflow-hidden relative">
                <img
                  src={founderPhoto || DEFAULT_FOUNDER_IMAGE}
                  alt="Vikash Gupta - Founder & CEO of Nviel"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    // Auto cascade fallbacks
                    const target = e.currentTarget as HTMLImageElement;
                    if (target.src !== DEFAULT_FOUNDER_IMAGE) {
                      target.src = DEFAULT_FOUNDER_IMAGE;
                    } else if (target.src !== PUBLIC_FOUNDER_IMAGE_URL) {
                      target.src = PUBLIC_FOUNDER_IMAGE_URL;
                    } else {
                      target.src = BACKUP_FOUNDER_IMAGE;
                    }
                  }}
                  className="w-full h-full object-cover rounded-[22px]"
                />

                {/* Upload Overlay Button for Founder */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  title="Update Founder Photo across all devices"
                  className="absolute inset-0 bg-black/50 backdrop-blur-xs flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer rounded-[22px]"
                >
                  {isUploading ? (
                    <RefreshCw className="w-6 h-6 animate-spin text-amber-400" />
                  ) : (
                    <>
                      <Camera className="w-6 h-6 text-amber-400" />
                      <span className="text-[10px] font-black mt-1">Change Photo</span>
                    </>
                  )}
                </button>
              </div>

              {/* Hidden file input for photo upload */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />

              {/* Subtle Verified Corner Check */}
              <div
                title="Verified Founder"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 bg-emerald-500 text-white rounded-full border-2 border-white dark:border-[#0D1730] shadow-xs flex items-center justify-center"
              >
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white">Vikash Gupt</h2>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Founder &amp; CEO, Nviel
                </span>
                
                {/* Mobile visible change photo trigger */}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="sm:hidden text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-lg border border-amber-200 dark:border-amber-700 flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  <span>{isUploading ? 'Uploading...' : 'Update Photo'}</span>
                </button>
              </div>

              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                {language === 'hi'
                  ? 'देवरिया (यूपी) में जन्म, पटना (बिहार) में पालन-पोषण · INTP विश्लेषक · 7 साल का नवाचार अनुभव'
                  : 'Born in Deoria (UP), Raised in Patna (Bihar) · INTP Mindset · 7 Years in Innovation & Tech'}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Deoria (UP) · Patna (Bihar) · Global NVIEL</span>
                </span>
                <a
                  href="tel:+917903766499"
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:underline tabular-nums"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>+91 7903766499</span>
                </a>
                <a
                  href="mailto:guptvikash17@gmail.com"
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>guptvikash17@gmail.com</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* STORY NARRATIVE TIMELINE */}
        <div className="space-y-6 sm:space-y-8 text-slate-800 dark:text-slate-200 text-sm sm:text-[15px] leading-relaxed">
          {/* Chapter 1 */}
          <div className="bg-amber-50/60 dark:bg-amber-950/20 p-6 sm:p-8 rounded-2xl border border-amber-200/80 dark:border-amber-700/40 space-y-3 relative">
            <Quote className="w-9 h-9 text-amber-400/25 absolute top-5 right-5 pointer-events-none" />
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-[11px] uppercase tracking-widest">
              <Compass className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{language === 'hi' ? 'अध्याय 1 · बचपन, शर्मीलापन और आत्म-खोज' : 'Chapter 01 · Childhood, Introversion & The INTP Discovery'}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white leading-snug">
              {language === 'hi' ? 'भीड़ से अलग और गहरी सोच की स्वाभाविक प्रवृत्ति' : 'Feeling Different & Embracing the Analytical Mind'}
            </h3>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'विकास गुप्त का जन्म देवरिया, उत्तर प्रदेश में हुआ और उनकी पढ़ाई-लिखाई पटना, बिहार में हुई। बचपन से ही वे आम बच्चों से थोड़े अलग थे। वे लोगों के बीच जाने से झिझकते थे, सार्वजनिक स्थानों पर असहज महसूस करते थे और शर्मीले स्वभाव के थे। कई बार लोगों ने उन्हें नहीं समझा, लेकिन उनकी सोच हमेशा गहराई में चलती रहती थी।'
                : 'Vikash Gupt was born in Deoria, Uttar Pradesh, and grew up studying in Patna, Bihar. Since childhood, he felt naturally different from others around him—extremely shy, uncomfortable in large public crowds, and constantly lost in deep internal thought. While society often misjudges quietness, Vikash always possessed a hyper-focused mind.'}
            </p>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? '12वीं कक्षा के बाद उन्हें समझ आया कि वे एक INTP (Introverted, Intuitive, Thinking, Perceiving) व्यक्तित्व के हैं। यह कोई कमजोरी नहीं, बल्कि एक वैज्ञानिक विश्लेषक का दिमाग था, जो बिना शोर-शराबे के 24 घंटे लगातार सिस्टम्स, एल्गोरिदम और जटिल समस्याओं पर काम कर सकता है।'
                : 'After 12th grade, he discovered he belongs to the INTP personality type. It wasn\'t an issue—it was his exact superpower: a natural, intense system builder who thrives in deep research, logical analysis, and uninterrupted problem solving.'}
            </p>
          </div>

          {/* Chapter 2 */}
          <div className="bg-slate-50/90 dark:bg-slate-900/70 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-700/70 space-y-3">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-semibold text-[11px] uppercase tracking-widest">
              <Smartphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{language === 'hi' ? 'अध्याय 2 · छठी कक्षा का पहला फोन और टेक्नोलॉजी से जुनून' : 'Chapter 02 · First Touchscreen Phone & Tech Obsession'}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white leading-snug">
              {language === 'hi' ? 'कंप्यूटर और फोन की दुनिया में 24 घंटे काम करने का जुनून' : 'Obsessing Over How Software & Gadgets Work'}
            </h3>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'बचपन में आर्थिक तंगी के कारण कंप्यूटर या महंगा सामान खरीद पाना संभव नहीं था, लेकिन विकास का ध्यान हमेशा इस बात पर रहता था कि फोन और कंप्यूटर अंदर से कैसे काम करते हैं। कक्षा 6 में जब उन्होंने अपने पिता से जिद करके एक टचस्क्रीन फोन मांगा और उन्हें फोन मिला, तो उनकी जिंदगी का सबसे बड़ा जुनून शुरू हुआ।'
                : 'Growing up, family resources were limited, but Vikash was endlessly fascinated by how mobile phones and computers functioned under the hood. In 6th grade, he requested his father for a touchscreen smartphone. Receiving that phone ignited an unstoppable spark.'}
            </p>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'वे घंटों फोन के फीचर्स समझने, नए गैजेट्स के बारे में जानने और अपडेट्स का विश्लेषण करने में बिताते थे। यह एक ऐसी चीज़ थी जिसके लिए वे बिना थके, बिना रुके 24 घंटे काम कर सकते थे, सोच सकते थे और खेल सकते थे — यही उनका असली जुनून था।'
                : 'He spent thousands of hours learning phone architectures, testing applications, and analyzing technological features. Technology was the single domain where he could think, analyze, and work continuously without getting exhausted.'}
            </p>
          </div>

          {/* Chapter 3 */}
          <div className="bg-amber-50/40 dark:bg-amber-950/15 p-6 sm:p-8 rounded-2xl border border-amber-200/70 dark:border-amber-700/40 space-y-3">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-[11px] uppercase tracking-widest">
              <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{language === 'hi' ? 'अध्याय 3 · IGNOU की पढ़ाई और ज़मीनी अनुभव' : 'Chapter 03 · IGNOU Graduation & Real-World Resilience'}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white leading-snug">
              {language === 'hi' ? 'सारे सेमेस्टर पूरे किए, कागज़ से बड़ा असली काम' : 'Completing All Semesters & Relying on True Capability'}
            </h3>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'विकास ने IGNOU से ग्रेजुएशन की पढ़ाई की और सभी सेमेस्टर्स की परीक्षाएं सफलतापूर्वक पास कीं। विश्वविद्यालय की प्रशासनिक देरी के कारण पिछले 3 वर्षों से उनके असाइनमेंट मार्क्स अटके हुए हैं और डिग्री पेंडिंग है, लेकिन विकास ने साबित कर दिया कि असली हुनर किसी डिग्री के पन्नों में नहीं, बल्कि हाथों से बनाए गए वास्तविक सॉफ्टवेयर और समाधानों में होता है।'
                : 'Vikash completed all semesters of his graduation at IGNOU. Though university administrative delays have kept his physical assignment records pending for 3 years, Vikash focused on real skills over paper certificates. His true degree is the functional, complex tech platforms he builds.'}
            </p>
          </div>

          {/* Chapter 4 */}
          <div className="bg-slate-900 dark:bg-[#081023] text-white p-6 sm:p-8 rounded-2xl border border-amber-500/30 space-y-4">
            <div className="flex items-center gap-2 text-amber-300 font-semibold text-[11px] uppercase tracking-widest">
              <Briefcase className="w-4 h-4 text-amber-400" />
              <span>{language === 'hi' ? 'अध्याय 4 · 3 असफल स्टार्टअप्स, 2 साल नौकरी और 7 साल का अध्ययन' : 'Chapter 04 · 3 Failed Startups, Corporate Work & 7 Years of Learning'}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-white leading-snug">
              {language === 'hi' ? 'हार से सीखकर बना असली उद्यमी' : 'Turning Every Failure into Battlefield Experience'}
            </h3>
            <p className="text-slate-200 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'पिछले 7 वर्षों में विकास ने इनोवेशन और एंटरप्रेन्योरशिप (उद्यमिता) को गहराई से सीखा। उन्होंने 3 स्टार्टअप्स शुरू किए, जिनमें उन्हें असफलता मिली और पैसे भी डूबे। इसके बाद उन्होंने कॉर्पोरेट नौकरियों में 2 से अधिक वर्षों तक काम किया और व्यापार, उत्पाद प्रबंधन और ऑपरेशन्स को समझा।'
                : 'Over the last 7 years, Vikash immersed himself in studying innovation and business ecosystems. He founded 3 early startups, faced setbacks, and lost money. Instead of giving up, he worked in corporate roles for over 2 years to master ground operations, unit economics, and client management.'}
            </p>
            <p className="text-amber-300 text-sm sm:text-[15px] leading-relaxed font-semibold pt-1">
              {language === 'hi'
                ? 'उन 3 विफलताओं ने उन्हें सिखाया कि केवल विचार काफी नहीं है — एक ऐसा टिकाऊ मॉडल चाहिए जो सीधे करोड़ों लोगों के जीवन में प्रभाव डाले और उन्हें कमाई का साधन दे।'
                : 'Those three failed ventures were his real university. They taught him unit economics, financial discipline, and led him to discover his life purpose: using tech to empower millions.'}
            </p>
          </div>

          {/* Chapter 5 */}
          <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-amber-600/10 p-6 sm:p-8 rounded-2xl border border-amber-300/80 dark:border-amber-500/40 space-y-4">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-[11px] uppercase tracking-widest">
              <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{language === 'hi' ? 'अध्याय 5 · न्वील (Nviel) की स्थापना और कार्यप्रणाली' : 'Chapter 05 · The Creation of Nviel & How It Works'}</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-serif font-bold text-slate-900 dark:text-white leading-snug">
              {language === 'hi' ? 'न्वील: पर्सनल का संसार (World of Personalization)' : 'Nviel: Turning Every Imagination into Personal Masterpieces'}
            </h3>
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed">
              {language === 'hi'
                ? 'अपने तकनीकी विश्लेषण के जुनून और करोड़ों लोगों को रोजगार से जोड़ने के संकल्प को मिलाकर विकास ने जन्म दिया "Nviel - World of Personalization" का। न्वील एक ऐसा रिवर्स-डिमांड प्लेटफॉर्म है जहाँ ग्राहक अपनी मनपसंद डिमांड पोस्ट करता है (जैसे: कस्टमाइज्ड ड्रेस, हैंड-मेड स्केच, लकड़ी का नक्काशीदार सामान) और स्थानीय कारीगर, कलाकार व छोटे व्यवसाय उस पर सीधी पारदर्शी बोली लगाते हैं।'
                : 'Combining his deep technical focus with a goal to impact millions, Vikash created Nviel (World of Personalization). Nviel flips conventional e-commerce: customers post whatever custom product they imagine, and verified Indian creators, tailors, artists, and small studio businesses submit transparent proposals.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="bg-white dark:bg-[#111E3A] p-4 rounded-xl border border-amber-200 dark:border-amber-500/25 space-y-1.5 shadow-2xs">
                <Target className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white tabular-nums">{formatPrice(10)} Platform Fee + 5% Creator Fee</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Fair unit economics charging a flat {formatPrice(10)} customer platform fee per order and 5% creator commission (keeping 95% income in artisan hands).
                </p>
              </div>

              <div className="bg-white dark:bg-[#111E3A] p-4 rounded-xl border border-amber-200 dark:border-amber-500/25 space-y-1.5 shadow-2xs">
                <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Isolated Private Workspaces</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every artisan studio and customer request enjoys 100% data privacy and milestone escrow protection.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Closing Founder Vision */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              {language === 'hi' ? 'संस्थापक का संदेश' : "A Personal Message From Vikash Gupt"}
            </p>
            <p className="text-base sm:text-lg font-bold font-serif text-slate-900 dark:text-white leading-snug">
              {language === 'hi'
                ? '"न्वील से जुड़ें और हर हुनरमंद को आगे बढ़ाएं — विकास गुप्त"'
                : '"Nviel is built to turn individual talent into sustainable livelihoods. Join us in this movement."'}
            </p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">— Vikash Gupt, Founder &amp; CEO of Nviel (+91 7903766499)</p>
          </div>

          <button
            onClick={onOpenPostRequestModal}
            className="w-full sm:w-auto px-6 py-3.5 bg-teal-950 hover:bg-slate-900 text-amber-300 font-bold text-xs sm:text-sm rounded-xl border border-amber-500/40 shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{language === 'hi' ? 'विकास गुप्त के विजन से जुड़ें' : "Join Vikash's Vision"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

