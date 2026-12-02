import React from 'react';
import { DEFAULT_FOUNDER_IMAGE } from '../utils/founderPhotoManager';
import { NvielLogo } from '../components/NvielLogo';
import {
  Sparkles,
  TrendingUp,
  Target,
  ShieldCheck,
  Users,
  PieChart,
  Layers,
  ArrowRight,
  Brain,
  Rocket,
  CheckCircle2,
  Lock,
  Smartphone,
  MapPin,
  Zap,
  Briefcase,
  ShoppingBag,
  Palette,
  Gift,
  MessageSquare,
  DollarSign,
  Scale,
  Clock,
  Award,
  Globe,
  Radio,
  Check,
  X,
  UserCheck,
  Building2,
  FileCheck,
  Activity
} from 'lucide-react';

export interface PitchDeckSlide {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  badge: string;
  simpleTakeaway: string;
  content: React.ReactNode;
}

export const getPitchDeckSlides = (FounderImageComponent: React.FC, language: 'en' | 'hi' = 'en'): PitchDeckSlide[] => {
  const isHi = language === 'hi';

  if (isHi) {
    return [
      // Slide 1 - Cover & Vision
      {
        id: 'cover-vision',
        tag: 'स्लाइड 1 / 8 • विज़न एवं सारांश (Vision & Thesis)',
        title: 'NVIEL (न्वील) — द वर्ल्ड्स पर्सनलाइज़ेशन प्लेटफ़ॉर्म',
        subtitle: 'भारत के $30B+ असंगठित कस्टम निर्माण और कारीगर बाजार को AI-संचालित रिवर्स मार्केटप्लेस में संगठित करना',
        badge: 'सीड राउंड • ₹1.25 करोड़ ($150,000 USD) • 18 माह रनवे + रिज़र्व',
        simpleTakeaway: 'पारंपरिक ई-कॉमर्स में ग्राहक तैयार माल खोजते हैं; न्वील में ग्राहक अपनी मांग बताते हैं और सत्यापित कारीगर 15 मिनट में बोली लगाकर बनाते हैं।',
        content: (
          <div className="space-y-2 sm:space-y-4 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-2.5 sm:p-4 bg-gradient-to-br from-teal-950 via-slate-900 to-teal-900 text-white rounded-2xl border border-teal-500/30 shadow-md">
              <div className="flex items-center gap-1.5 sm:gap-3">
                <div className="p-2 bg-white/10 rounded-2xl border border-white/15">
                  <NvielLogo size="md" variant="badge" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">NVIEL • The Personalization OS</h3>
                  <p className="text-[10px] sm:text-xs text-amber-300 font-bold">मांग-संचालित (Demand-Driven) कॉमर्स मॉडल</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-0.5 sm:py-1 bg-amber-400 text-teal-950 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider">
                  SEED ROUND ₹1.25 CR • 18-MO RUNWAY
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3">
              <div className="p-2 sm:p-3.5 bg-teal-50/80 border border-teal-200 rounded-xl space-y-1">
                <span className="text-[10px] font-black uppercase text-teal-800">1. रिवर्स मैचिंग</span>
                <p className="font-extrabold text-teal-950 text-[10px] sm:text-xs">ग्राहक की मांग → सीधे कारीगर</p>
                <p className="text-[9px] sm:text-[11px] text-slate-600">खरीदार अपनी जरूरत, फोटो और बजट पोस्ट करते हैं।</p>
              </div>

              <div className="p-2 sm:p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-800">2. 15-मिनट SLA इंजन</span>
                <p className="font-extrabold text-amber-950 text-[10px] sm:text-xs">त्वरित डिस्पैच एवं बोलियां</p>
                <p className="text-[9px] sm:text-[11px] text-slate-600">सत्यापित निर्माताओं से वास्तविक समय में कोटेशन।</p>
              </div>

              <div className="p-2 sm:p-3.5 bg-cyan-50/80 border border-cyan-200 rounded-xl space-y-1">
                <span className="text-[10px] font-black uppercase text-cyan-800">3. 4-टियर एस्क्रो सुरक्षा</span>
                <p className="font-extrabold text-cyan-950 text-[10px] sm:text-xs">100% सुरक्षित भुगतान</p>
                <p className="text-[9px] sm:text-[11px] text-slate-600">काम की पुष्टि व डिलीवरी के बाद ही फंड रिलीज।</p>
              </div>
            </div>

            <div className="p-1.5 sm:p-3 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row items-center justify-between gap-1 text-[10px] sm:text-xs font-semibold px-4 border border-slate-800">
              <span className="text-teal-300 font-bold">फाउंडर एवं सीईओ: विकास गुप्त</span>
              <span className="text-amber-400 font-black">HQ: विरार, मुंबई (MMR) • 6-सदस्यीय टीम</span>
            </div>
          </div>
        )
      },

      // Slide 2 - The Problem
      {
        id: 'the-problem',
        tag: 'स्लाइड 2 / 8 • मुख्य समस्या (The Core Problem)',
        title: 'भारत में कस्टम निर्माण बिखरा हुआ, जोखिम भरा और धीमा है',
        subtitle: 'ग्राहक और निर्माता दोनों अविश्वास, मूल्य अनिश्चितता और देरी से परेशान हैं',
        badge: 'बाजार की विफलता',
        simpleTakeaway: 'पारंपरिक तरीकों (व्हाट्सएप/इंस्टाग्राम) पर 40% से अधिक ऑर्डर्स में फ्रॉड, देरी या गुणवत्ता विवाद होते हैं।',
        content: (
          <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3">
              <div className="p-2.5 sm:p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-2">
                <div className="flex items-center gap-1.5 text-rose-800 font-black text-[10px] sm:text-xs">
                  <X className="w-4 h-4 text-rose-600" />
                  <span>ग्राहकों की परेशानियां (Customer Pain Points)</span>
                </div>
                <ul className="space-y-1.5 text-[9px] sm:text-[11px] text-slate-700 font-medium">
                  <li className="flex items-start gap-1.5">• <span><strong>एडवांस फ्रॉड का डर:</strong> 40%+ खरीदार एडवांस देने के बाद खराब माल या फ्रॉड का शिकार होते हैं।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>व्हाट्सएप चैट की अव्यवस्था:</strong> साइज, फैब्रिक या डिजाइन स्पेसिफिकेशन खो जाते हैं।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>समयसीमा (SLA) की कमी:</strong> शादी, जन्मदिन या इवेंट्स के समय डिलीवरी लेट होती है।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>अस्पष्ट कीमतें:</strong> हर सेलर बिना किसी मानक के अलग दाम मांगता है।</span></li>
                </ul>
              </div>

              <div className="p-2.5 sm:p-4 bg-orange-50/80 border border-orange-200 rounded-2xl space-y-2">
                <div className="flex items-center gap-1.5 text-orange-800 font-black text-[10px] sm:text-xs">
                  <X className="w-4 h-4 text-orange-600" />
                  <span>कारीगरों व वर्कशॉप्स की परेशानियां (Artisan Bottlenecks)</span>
                </div>
                <ul className="space-y-1.5 text-[9px] sm:text-[11px] text-slate-700 font-medium">
                  <li className="flex items-start gap-1.5">• <span><strong>सप्लाई ऑनबोर्डिंग विफलता:</strong> 3 करोड़+ हुनरमंद कारीगरों के पास डिजिटल मार्केटिंग बजट नहीं है।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>पेमेंट डिफॉल्ट का जोखिम:</strong> मेहनत से माल बनाने के बाद ग्राहक भुगतान नहीं करते।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>बिचौलियों द्वारा शोषण:</strong> स्थानीय व्यापारी 50-70% मार्जिन खुद रख लेते हैं।</span></li>
                  <li className="flex items-start gap-1.5">• <span><strong>कोई डिजिटल पहचान नहीं:</strong> काम का कोई पोर्टफोलियो या वेरिफाइड रेटिंग्स नहीं बनती।</span></li>
                </ul>
              </div>
            </div>

            <div className="p-1.5 sm:p-3 bg-amber-100/80 border border-amber-300 rounded-xl text-amber-950 font-bold text-center text-[10px] sm:text-xs">
              ⚠️ कोई ऐसा संगठित प्लेटफॉर्म मौजूद नहीं था जो कस्टम मांग को सीधे सत्यापित कारीगरों से पारदर्शी सुरक्षा के साथ जोड़े।
            </div>
          </div>
        )
      },

      // Slide 3 - The Solution
      {
        id: 'the-solution',
        tag: 'स्लाइड 3 / 8 • समाधान व तकनीक (The NVIEL Solution)',
        title: 'NVIEL: 4-स्तंभीय सुरक्षित एवं पारदर्शी ईकोसिस्टम',
        subtitle: 'मांग की शुरुआत से अंतिम डिलीवरी तक पूर्ण डिजिटल नियंत्रण और सुरक्षा',
        badge: 'क्रांतिकारी समाधान',
        simpleTakeaway: 'ग्राहक अपनी कल्पना साझा करते हैं; AI सबसे उपयुक्त कारीगर ढूंढता है; एस्क्रो पैसे सुरक्षित रखता है; और समय पर डिलीवरी मिलती है।',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="p-2 sm:p-3.5 bg-teal-50 border border-teal-200 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-teal-600 text-white rounded-lg"><Zap className="w-4 h-4" /></div>
                <h4 className="font-black text-teal-950 text-[10px] sm:text-xs">1. 15-मिनट SLA मैचिंग इंजन</h4>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                ग्राहक की मांग सीधे सक्रिय, निकटतम और सबसे कुशल कारीगरों के पास पहुंचती है, जिससे 15 मिनट के अंदर वास्तविक प्रतिस्पर्धी बोलियां मिलती हैं।
              </p>
            </div>

            <div className="p-2 sm:p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-emerald-600 text-white rounded-lg"><ShieldCheck className="w-4 h-4" /></div>
                <h4 className="font-black text-emerald-950 text-[10px] sm:text-xs">2. 4-टियर माइलस्टोन एस्क्रो</h4>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                ग्राहक का पैसा सुरक्षित न्वील एस्क्रो वॉल्ट में रहता है। कारीगर को कच्चा माल, प्रगति फोटो और ग्राहक अप्रूवल के आधार पर किस्तों में भुगतान होता है।
              </p>
            </div>

            <div className="p-2 sm:p-3.5 bg-cyan-50 border border-cyan-200 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-cyan-600 text-white rounded-lg"><MessageSquare className="w-4 h-4" /></div>
                <h4 className="font-black text-cyan-950 text-[10px] sm:text-xs">3. लाइव चैट व प्रगति फोटो सत्यापन</h4>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                ग्राहक व कारीगर सीधे ऐप में चैट, डिजाइन संदर्भ व फोटो साझा कर सकते हैं। हर चरण का डिजिटल प्रमाण सुरक्षित रहता है।
              </p>
            </div>

            <div className="p-2 sm:p-3.5 bg-amber-50 border border-amber-200 rounded-2xl space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-600 text-teal-950 rounded-lg"><Award className="w-4 h-4" /></div>
                <h4 className="font-black text-amber-950 text-[10px] sm:text-xs">4. आधार/पैन सत्यापित कारीगर नेटवर्क</h4>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                हाई-वेलोसिटी वर्कफोर्स ऑनबोर्डिंग मॉडल द्वारा संचालित — प्रत्येक कारीगर का बैंक, आधार व कार्य-कौशल 100% सत्यापित किया जाता है।
              </p>
            </div>
          </div>
        )
      },

      // Slide 4 - Product & How It Works
      {
        id: 'product-workflow',
        tag: 'स्लाइड 4 / 8 • उत्पाद कार्यप्रणाली (How It Works)',
        title: '3 सरल चरणों में कस्टम सामान का ऑर्डर व डिलीवरी',
        subtitle: 'ग्राहक और क्रिएटर के लिए अत्यंत सरल, पारदर्शी और सहज अनुभव',
        badge: 'उपयोगकर्ता अनुभव',
        simpleTakeaway: 'मांग पोस्ट करें → 15 मिनट में बोलियां तुलना करें → एस्क्रो से सुरक्षित भुगतान करें और घर पर डिलीवरी पाएं।',
        content: (
          <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3">
              <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
                <div className="w-6 h-6 bg-teal-600 text-white rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">1</div>
                <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">कस्टम मांग पोस्ट करें</h4>
                <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                  ग्राहक वॉयस, टेक्स्ट या फोटो अपलोड कर अपनी आवश्यकता, साइज, सामग्री और बजट दर्ज करता है।
                </p>
                <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded inline-block">AI स्पेसिफिकेशन बिल्डर</span>
              </div>

              <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
                <div className="w-6 h-6 bg-amber-500 text-teal-950 rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">2</div>
                <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">15 मिनट में बोलियां चुनें</h4>
                <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                  सत्यापित कारीगर अपनी कीमत, समयसीमा और पिछले सैंपल भेजते हैं। ग्राहक तुलना कर बेस्ट चुनता है।
                </p>
                <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded inline-block">प्रतिस्पर्धी पारदर्शी मूल्य</span>
              </div>

              <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
                <div className="w-6 h-6 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">3</div>
                <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">एस्क्रो सुरक्षा व डिलीवरी</h4>
                <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                  पैसा सुरक्षित एस्क्रो में जमा होता है। काम की फोटो देखकर ग्राहक पुष्टि करता है और माल डिलीवर होता है।
                </p>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded inline-block">100% संतुष्टि गारंटी</span>
              </div>
            </div>

            <div className="p-1.5 sm:p-3 bg-teal-950 text-white rounded-xl flex items-center justify-between text-[9px] sm:text-[11px]">
              <span className="text-teal-200 font-medium">📱 पूर्ण मोबाइल-फर्स्ट वेब और PWA सपोर्ट</span>
              <span className="text-amber-400 font-bold">द्विभाषी (हिंदी + अंग्रेजी) इंटरफ़ेस</span>
            </div>
          </div>
        )
      },

      // Slide 5 - Revenue & Business Model
      {
        id: 'revenue-model',
        tag: 'स्लाइड 5 / 8 • रेवेन्यू एवं बिजनेस मॉडल (Revenue Streams)',
        title: '5 उच्च-मार्जिन, स्केलेबल कमाई के स्रोत (Monetization)',
        subtitle: 'मजबूत यूनिट इकोनॉमिक्स और कई तरह से निरंतर आय का ढांचा',
        badge: 'रेवेन्यू इंजन',
        simpleTakeaway: 'न्वील हर सफल डिलीवरी पर कमीशन (7-10%), तत्काल 15-मिनट ब्रॉडकास्ट फीस, प्रो सब्सक्रिप्शन और B2B बल्क ऑर्डर्स से कमाता है।',
        content: (
          <div className="space-y-2.5 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-1.5 sm:p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-teal-950 text-[10px] sm:text-xs">1. मार्केटप्लेस टेक-रेट (कमीशन)</span>
                  <span className="px-2 py-0.5 bg-teal-600 text-white rounded font-black text-[10px]">7% - 10%</span>
                </div>
                <p className="text-[9px] sm:text-[11px] text-slate-600">प्रत्येक सफलतापूर्वक डिलीवर हुए कस्टम ऑर्डर के कुल मूल्य पर प्लेटफॉर्म कमीशन।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-amber-950 text-[10px] sm:text-xs">2. अर्जेंट 15-मिनट SLA ब्रॉडकास्ट फीस</span>
                  <span className="px-2 py-0.5 bg-amber-500 text-teal-950 rounded font-black text-[10px]">₹99 / ₹199</span>
                </div>
                <p className="text-[9px] sm:text-[11px] text-slate-600">तत्काल जरूरत वाले ग्राहकों से सुपरफास्ट 15-मिनट कारीगर मैचिंग के लिए प्रीमियम फीस।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-cyan-50 border border-cyan-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-cyan-950 text-[10px] sm:text-xs">3. क्रिएटर स्टूडियो प्रो (SaaS)</span>
                  <span className="px-2 py-0.5 bg-cyan-600 text-white rounded font-black text-[10px]">₹499 / माह</span>
                </div>
                <p className="text-[9px] sm:text-[11px] text-slate-600">कारीगरों के लिए वेरिफाइड बैज, प्राथमिकता लीड्स, इनवॉइसिंग और कस्टम पोर्टफोलियो टूल्स।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-950 text-[10px] sm:text-xs">4. B2B कॉर्पोरेट एवं बल्क गिफ्टिंग</span>
                  <span className="px-2 py-0.5 bg-emerald-600 text-white rounded font-black text-[10px]">12% - 15%</span>
                </div>
                <p className="text-[9px] sm:text-[11px] text-slate-600">कंपनियों, शादियों और इवेंट्स के बल्क कस्टमाइज्ड गिफ्ट्स पर उच्च-मार्जिन कमीशन।</p>
              </div>
            </div>

            <div className="p-2.5 bg-slate-900 text-white rounded-xl flex items-center justify-between text-[10px] sm:text-xs px-3">
              <span className="text-slate-300 font-medium">5. लॉजिस्टिक्स, ब्रांडेड पैकेजिंग और एस्क्रो प्रोटेक्शन स्प्रेड</span>
              <span className="text-amber-400 font-bold">2% - 4% अतिरिक्त मार्जिन</span>
            </div>
          </div>
        )
      },

      // Slide 6 - Market Opportunity
      {
        id: 'market-opportunity',
        tag: 'स्लाइड 6 / 8 • बाजार का आकार (Market Size & TAM)',
        title: 'भारत में $30B+ कस्टमाइजेशन व गिफ्टिंग बाजार का विशाल अवसर',
        subtitle: 'जनरेशन-Z और मिलेनियल्स के बीच पर्सनलाइज्ड व अनोखे उत्पादों की बढ़ती भारी मांग',
        badge: 'बाजार का पैमाना',
        simpleTakeaway: 'भारत का कस्टम मर्चेंडाइज, हस्तशिल्प, पर्सनलाइज्ड गिफ्ट्स व दर्जी निर्माण बाजार $30 बिलियन से अधिक का है।',
        content: (
          <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3 text-center">
              <div className="p-2.5 sm:p-4 bg-teal-50 border border-teal-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-black uppercase text-teal-800">कुल संभावित बाजार (TAM)</span>
                <h4 className="text-xl font-black text-teal-950">$30 Billion+</h4>
                <p className="text-[10px] text-slate-600 font-medium">भारत में कस्टमाइज्ड परिधान, गिफ्टिंग, आर्ट व एमएसएमई निर्माण</p>
              </div>

              <div className="p-2.5 sm:p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-800">सेवा योग्य बाजार (SAM)</span>
                <h4 className="text-xl font-black text-amber-950">$6.5 Billion</h4>
                <p className="text-[10px] text-slate-600 font-medium">टियर-1 व टियर-2 शहरों के डिजिटल खरीदार और सक्रिय कारीगर क्लस्टर्स</p>
              </div>

              <div className="p-2.5 sm:p-4 bg-cyan-50 border border-cyan-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-black uppercase text-cyan-800">3-वर्षीय लक्ष्य (SOM)</span>
                <h4 className="text-xl font-black text-cyan-950">₹500 Crore GMV</h4>
                <p className="text-[10px] text-slate-600 font-medium">25,000+ सत्यापित कारीगरों के साथ प्रमुख भारतीय शहरों में प्रभुत्व</p>
              </div>
            </div>

            <div className="p-1.5 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="font-extrabold text-slate-900 text-[10px] sm:text-xs">प्रमुख शुरुआती श्रेणियां:</span>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🎨 कस्टम रेज़िन व वॉल आर्ट</span>
                <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">👕 कस्टमाइज्ड कपड़े व कढ़ाई</span>
                <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🎁 व्यक्तिगत फोटो व वुडन गिफ्ट्स</span>
                <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🏢 कॉर्पोरेट मर्चेंडाइज व स्वैग</span>
              </div>
            </div>
          </div>
        )
      },

      // Slide 7 - Seed Funding Ask
      {
        id: 'funding-ask',
        tag: 'स्लाइड 7 / 8 • सीड फंडिंग मांग (Seed Round: ₹1.25 Crore)',
        title: '₹1,25,00,000 ($150,000) सीड फंडिंग की मांग',
        subtitle: '18 महीनों का पूर्ण ऑपरेशनल रनवे + आपातकालीन कैश रिज़र्व (मुंबई/बेंगलुरु हब)',
        badge: 'पूंजी आवंटन',
        simpleTakeaway: '52.6% कोर टीम सैलरी (18 माह), 17.6% डिजिटल मार्केटिंग व यूजर ग्रोथ, 8.0% ऑफिस स्पेस, 5.6% लीगल/ट्रेडमार्क, 16.2% टेक इंफ्रास्ट्रक्चर व आपातकालीन इमरजेंसी रिज़र्व बफर।',
        content: (
          <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            <div className="p-1.5 sm:p-3 bg-gradient-to-r from-teal-900 to-slate-900 text-white rounded-xl flex items-center justify-between px-4 border border-teal-700">
              <div>
                <span className="text-[10px] text-teal-300 uppercase font-black">फंडिंग राउंड (Mumbai / Bengaluru Hub)</span>
                <h4 className="text-base font-black text-amber-300">₹1,25,00,000 (Seed Round • 18-Mo Runway + Emergency Reserve)</h4>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-300 font-semibold">6-सदस्यीय कोर टीम</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-1.5 sm:p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-teal-950 text-[10px] sm:text-xs">1. 6-सदस्यीय कोर टीम वेतन (18 माह)</span>
                  <span className="font-black text-teal-800 text-[10px] sm:text-xs">52.6% (₹65.70 लाख)</span>
                </div>
                <p className="text-[10px] text-slate-600">संस्थापक/सीईओ (₹1.5L/माह) + को-फाउंडर (₹50k/माह) + फुल-स्टैक डेवलपर (₹60k/माह) + 2x मार्केटिंग (₹60k/माह) + 1x कस्टमर व ऑप्स (₹45k/माह)।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-950 text-[10px] sm:text-xs">2. डिजिटल मार्केटिंग व क्रिएटर ग्रोथ</span>
                  <span className="font-black text-amber-800 text-[10px] sm:text-xs">17.6% (₹22.00 लाख)</span>
                </div>
                <p className="text-[10px] text-slate-600">हाइपरलोकल मेटा वीडियो विज्ञापन, क्रिएटर स्टूडियो रील्स, इन्फ्लुएंसर अनबॉक्सिंग और खरीदार ऑनबोर्डिंग।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-cyan-50 border border-cyan-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-cyan-950 text-[10px] sm:text-xs">3. 10-सीटर ऑफिस स्पेस व लीगल/रजिस्ट्रेशन</span>
                  <span className="font-black text-cyan-800 text-[10px] sm:text-xs">13.6% (₹17.00 लाख)</span>
                </div>
                <p className="text-[10px] text-slate-600">₹50k/माह रेंट (18 माह) + सिक्योरिटी डिपॉजिट (₹10L) और कंपनी लीगल फॉर्मेशन, ट्रेडमार्क, DPIIT व एस्क्रो एग्रीमेंट (₹7L)।</p>
              </div>

              <div className="p-1.5 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-[10px] sm:text-xs">4. टेक सर्वर व इमरजेंसी कैश रिज़र्व</span>
                  <span className="font-black text-slate-700 text-[10px] sm:text-xs">16.2% (₹20.30 लाख)</span>
                </div>
                <p className="text-[10px] text-slate-600">क्लाउड सर्वर व प्ले स्टोर (₹3.3L) + समर्पित इमरजेंसी कैश रिज़र्व बफर (₹17.0L) 3.5 माह की अतिरिक्त सुरक्षा हेतु।</p>
              </div>
            </div>
          </div>
        )
      },

      // Slide 8 - Milestones & Leadership
      {
        id: 'milestones-leadership',
        tag: 'स्लाइड 8 / 8 • संस्थापक एवं निष्पादन क्षमता (Leadership & Execution Moat)',
        title: 'संस्थापक पृष्ठभूमि, 6-सदस्यीय टीम एवं 18 माह का रोडमैप',
        subtitle: 'विरार (मुंबई) से 6-सदस्यीय निष्पादन पॉवरहाउस एवं सप्लाई-साइड नेटवर्क',
        badge: 'फाउंडर-मार्केट फिट',
        simpleTakeaway: '5,000+ कारीगरों, डिजाइनरों और निर्माताओं को सीधे ऑनबोर्ड करने व नेटवर्क से जोड़ने की मजबूत रणनीति।',
        content: (
          <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
            {/* Founder Execution Deep-Dive Card */}
            <div className="p-2.5 sm:p-3.5 bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 text-white rounded-2xl border border-teal-500/40 shadow-md space-y-2">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-amber-400 shrink-0">
                    <FounderImageComponent />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-black text-white text-sm">विकास गुप्त (Vikash Gupta)</h4>
                      <span className="px-2 py-0.5 bg-amber-400 text-teal-950 text-[9px] font-black rounded uppercase">Founder & CEO</span>
                    </div>
                    <p className="text-[10px] text-teal-200 font-semibold">Founder & Lead Architect — NVIEL Platform</p>
                    <p className="text-[9px] text-slate-300">HQ: विरार, मुंबई (MMR) • 6-सदस्यीय कोर टीम</p>
                  </div>
                </div>

                <div className="text-left sm:text-right space-y-0.5">
                  <p className="text-[10px] font-bold text-white">📱 +91 7903766499</p>
                  <p className="text-[10px] font-medium text-teal-300">✉️ guptvikash17@gmail.com</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 border-t border-white/10 text-[9px] sm:text-[10px]">
                <div className="p-1.5 bg-white/5 rounded-lg border border-white/10">
                  <span className="text-amber-300 font-bold block">⚡ तेज़ ऑनबोर्डिंग व नेटवर्क वृद्धि</span>
                  <span className="text-slate-300">कम लागत पर निर्माताओं का तीव्र ऑनबोर्डिंग व सप्लाई-साइड पाइपलाइन प्रबंधन।</span>
                </div>
                <div className="p-1.5 bg-white/5 rounded-lg border border-white/10">
                  <span className="text-teal-300 font-bold block">🛡️ डिजिटल सत्यापन व ई-केवाईसी</span>
                  <span className="text-slate-300">आधार/पैन वेरिफिकेशन, मर्चेंट सत्यापन व माइलस्टोन एस्क्रो गवर्नेंस।</span>
                </div>
                <div className="p-1.5 bg-white/5 rounded-lg border border-white/10">
                  <span className="text-cyan-300 font-bold block">👥 6-सदस्यीय विरार टीम संरचना</span>
                  <span className="text-slate-300">CEO + COO (को-ऑपरेटिंग मैनेजर) + 1 टेक + 2 बीडी + 1 सपोर्ट।</span>
                </div>
              </div>
            </div>

            {/* 18-Month Milestones */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left">
              <div className="p-1.5 sm:p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[9px] font-black text-teal-800 uppercase">महीने 1 - 3</span>
                <p className="font-black text-slate-900 text-[10px] sm:text-xs">प्ले स्टोर व मुंबई हब्स</p>
                <p className="text-[9px] text-slate-600">300 निर्माता, 1,000 ऑर्डर्स, ₹15 लाख GMV</p>
              </div>

              <div className="p-1.5 sm:p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                <span className="text-[9px] font-black text-amber-800 uppercase">महीने 4 - 9</span>
                <p className="font-black text-slate-900 text-[10px] sm:text-xs">पीएमएफ व रिपीट ग्रोथ</p>
                <p className="text-[9px] text-slate-600">1,500 निर्माता, 8,000 ऑर्डर्स, ₹1.2 Cr GMV</p>
              </div>

              <div className="p-1.5 sm:p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                <span className="text-[9px] font-black text-emerald-800 uppercase">महीने 10 - 18</span>
                <p className="font-black text-slate-900 text-[10px] sm:text-xs">सीरीज़-A रेडीनेस</p>
                <p className="text-[9px] text-slate-600">5,000+ निर्माता, ₹5.5+ Cr GMV, 18 माह रनवे</p>
              </div>
            </div>
          </div>
        )
      }
    ];
  }

  // English 8-Slide Pitch Deck
  return [
    // Slide 1 - Cover & Vision
    {
      id: 'cover-vision',
      tag: 'Slide 1 of 8 • Vision & Investment Thesis',
      title: 'NVIEL — The World’s Personalization Platform',
      subtitle: 'Organizing India’s $30B+ Custom Craftsmanship & Bespoke Creator Economy with AI Reverse-Bidding & High-Velocity Supply Scaling',
      badge: 'Seed Round • ₹1.25 Crore ($150,000 USD) • 18-Mo Runway + Reserve',
      simpleTakeaway: 'Traditional e-commerce forces buyers to browse static catalogs. Nviel lets buyers broadcast their custom needs and verified creators bid within 15 minutes.',
      content: (
        <div className="space-y-2 sm:space-y-4 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-2.5 sm:p-4 bg-gradient-to-br from-teal-950 via-slate-900 to-teal-900 text-white rounded-2xl border border-teal-500/30 shadow-md">
            <div className="flex items-center gap-1.5 sm:gap-3">
              <div className="p-2 bg-white/10 rounded-2xl border border-white/15">
                <NvielLogo size="md" variant="badge" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">NVIEL • The Personalization OS</h3>
                <p className="text-[10px] sm:text-xs text-amber-300 font-bold">Demand-Driven Creator Commerce Architecture</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-0.5 sm:py-1 bg-amber-400 text-teal-950 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider">
                SEED ROUND ₹1.25 CR • 18-MO RUNWAY
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3">
            <div className="p-2 sm:p-3.5 bg-teal-50/80 border border-teal-200 rounded-xl space-y-1">
              <span className="text-[10px] font-black uppercase text-teal-800">1. Reverse Matching</span>
              <p className="font-extrabold text-teal-950 text-[10px] sm:text-xs">Buyer Demand → Direct Maker</p>
              <p className="text-[9px] sm:text-[11px] text-slate-600">Customers post photos, voice notes, and target budgets.</p>
            </div>

            <div className="p-2 sm:p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-800">2. 15-Minute SLA Engine</span>
              <p className="font-extrabold text-amber-950 text-[10px] sm:text-xs">Instant Bids & Dispatch</p>
              <p className="text-[9px] sm:text-[11px] text-slate-600">Real-time alerts broadcast to verified artisan workshops.</p>
            </div>

            <div className="p-2 sm:p-3.5 bg-cyan-50/80 border border-cyan-200 rounded-xl space-y-1">
              <span className="text-[10px] font-black uppercase text-cyan-800">3. 4-Tier Milestone Escrow</span>
              <p className="font-extrabold text-cyan-950 text-[10px] sm:text-xs">100% Protected Payments</p>
              <p className="text-[9px] sm:text-[11px] text-slate-600">Funds released incrementally based on verified proof photos.</p>
            </div>
          </div>

          <div className="p-1.5 sm:p-3 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row items-center justify-between gap-1 text-[10px] sm:text-xs font-semibold px-4 border border-slate-800">
            <span className="text-teal-300 font-bold">Founder & CEO: Vikash Gupta</span>
            <span className="text-amber-400 font-black">HQ: Virar, Mumbai (MMR) • 6-Member Core Team</span>
          </div>
        </div>
      )
    },

    // Slide 2 - The Problem
    {
      id: 'the-problem',
      tag: 'Slide 2 of 8 • The Massive Market Bottleneck',
      title: 'India’s Custom Commerce is Fragmented, High-Risk & Slow',
      subtitle: 'Both buyers and makers suffer from rampant advance payment fraud, missing SLAs, and zero standard pricing',
      badge: 'Market Inefficiency',
      simpleTakeaway: 'Over 40% of custom orders placed via WhatsApp & Instagram result in design disputes, delayed deliveries, or unrefunded advance payments.',
      content: (
        <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3">
            <div className="p-2.5 sm:p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-rose-800 font-black text-[10px] sm:text-xs">
                <X className="w-4 h-4 text-rose-600" />
                <span>Customer Agonies (Demand-Side)</span>
              </div>
              <ul className="space-y-1.5 text-[9px] sm:text-[11px] text-slate-700 font-medium">
                <li className="flex items-start gap-1.5">• <span><strong>Advance Payment Fraud:</strong> 40%+ buyers report receiving inferior goods or ghosting after paying 50-100% upfront.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>Chaotic WhatsApp Threads:</strong> Dimensions, material choices, and references get lost in unstructured chats.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>Zero Delivery Timelines:</strong> Critical wedding, birthday, and festival gifts frequently miss event deadlines.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>Arbitrary Pricing:</strong> Unstandardized maker rates leading to 3x price variations for identical items.</span></li>
              </ul>
            </div>

            <div className="p-2.5 sm:p-4 bg-orange-50/80 border border-orange-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-orange-800 font-black text-[10px] sm:text-xs">
                <X className="w-4 h-4 text-orange-600" />
                <span>Artisan & Workshop Agonies (Supply-Side)</span>
              </div>
              <ul className="space-y-1.5 text-[9px] sm:text-[11px] text-slate-700 font-medium">
                <li className="flex items-start gap-1.5">• <span><strong>Zero Discovery Channels:</strong> 30M+ skilled craftsmen have no digital marketing budgets or tech expertise.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>Payment Default Risk:</strong> Buyers frequently abandon customized orders post-production without paying balance.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>Middlemen Extortion:</strong> Local wholesalers and middlemen capture 50% to 70% of the maker’s actual earnings.</span></li>
                <li className="flex items-start gap-1.5">• <span><strong>No Verified Digital Identity:</strong> No cumulative ratings, portfolio provenance, or verifiable credit score.</span></li>
              </ul>
            </div>
          </div>

          <div className="p-1.5 sm:p-3 bg-amber-100/80 border border-amber-300 rounded-xl text-amber-950 font-bold text-center text-[10px] sm:text-xs">
            ⚠️ Demand and Supply both exist, but lack a structured, trust-guaranteed operating system.
          </div>
        </div>
      )
    },

    // Slide 3 - The Solution
    {
      id: 'the-solution',
      tag: 'Slide 3 of 8 • The Solution & Operational Moat',
      title: 'NVIEL: 4-Pillar Trust-Engineered Marketplace',
      subtitle: 'Full digital transparency, instant reverse matching, and fintech-grade escrow protection',
      badge: 'Core Innovation',
      simpleTakeaway: 'Buyers post their exact vision; AI routes it to top makers; Escrow locks the payment; and verified proof photos guarantee perfect delivery.',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="p-2 sm:p-3.5 bg-teal-50 border border-teal-200 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-teal-600 text-white rounded-lg"><Zap className="w-4 h-4" /></div>
              <h4 className="font-black text-teal-950 text-[10px] sm:text-xs">1. 15-Minute SLA Dispatch Engine</h4>
            </div>
            <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
              Custom requests are broadcast in real-time to active, highly-rated artisans based on skillset, location, and capacity for immediate quotes.
            </p>
          </div>

          <div className="p-2 sm:p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-emerald-600 text-white rounded-lg"><ShieldCheck className="w-4 h-4" /></div>
              <h4 className="font-black text-emerald-950 text-[10px] sm:text-xs">2. 4-Tier Milestone Escrow</h4>
            </div>
            <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
              Customer funds are securely held in Nviel Escrow. Payouts are unlocked in tranches upon raw material purchase, progress photo proofs, and delivery.
            </p>
          </div>

          <div className="p-2 sm:p-3.5 bg-cyan-50 border border-cyan-200 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-cyan-600 text-white rounded-lg"><MessageSquare className="w-4 h-4" /></div>
              <h4 className="font-black text-cyan-950 text-[10px] sm:text-xs">3. Direct Chat & Photo Verification</h4>
            </div>
            <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
              Built-in messaging with photo progress proofs, dimension confirmations, and dispute protection logs.
            </p>
          </div>

          <div className="p-2 sm:p-3.5 bg-amber-50 border border-amber-200 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-600 text-teal-950 rounded-lg"><Award className="w-4 h-4" /></div>
              <h4 className="font-black text-amber-950 text-[10px] sm:text-xs">4. High-Velocity Aadhaar/PAN Verification</h4>
            </div>
            <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
              Every artisan studio is KYC-verified with Aadhaar, PAN, bank details, and sample work audits to eliminate fraud at industry-low CAC.
            </p>
          </div>
        </div>
      )
    },

    // Slide 4 - Product & How It Works
    {
      id: 'product-workflow',
      tag: 'Slide 4 of 8 • Product Experience & Workflow',
      title: 'Seamless 3-Step Custom Commerce Journey',
      subtitle: 'Frictionless for buyers, empowering for creators, and protected end-to-end',
      badge: 'Product Flow',
      simpleTakeaway: 'Post requirement → Compare verified quotes within 15 mins → Pay via Escrow and track delivery with zero anxiety.',
      content: (
        <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3">
            <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
              <div className="w-6 h-6 bg-teal-600 text-white rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">1</div>
              <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">Post Custom Request</h4>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                Customer provides reference images, voice notes, specific measurements, and budget range.
              </p>
              <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded inline-block">AI Spec Builder</span>
            </div>

            <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
              <div className="w-6 h-6 bg-amber-500 text-teal-950 rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">2</div>
              <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">15-Min Bid Comparison</h4>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                Verified makers submit transparent price quotes and estimated turnaround timelines.
              </p>
              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded inline-block">Competitive Quotes</span>
            </div>

            <div className="p-2.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 relative">
              <div className="w-6 h-6 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black text-[10px] sm:text-xs">3</div>
              <h4 className="font-black text-slate-900 text-[10px] sm:text-xs">Escrow & Milestone Delivery</h4>
              <p className="text-[9px] sm:text-[11px] text-slate-600 leading-relaxed font-medium">
                Buyer deposits funds into Escrow; creator shares live work proofs; order dispatched with insured shipping.
              </p>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded inline-block">100% Satisfaction</span>
            </div>
          </div>

          <div className="p-1.5 sm:p-3 bg-teal-950 text-white rounded-xl flex items-center justify-between text-[9px] sm:text-[11px]">
            <span className="text-teal-200 font-medium">📱 Responsive Web App & Installable PWA with Push Notifications</span>
            <span className="text-amber-400 font-bold">Bilingual Engine (English & Hindi)</span>
          </div>
        </div>
      )
    },

    // Slide 5 - Revenue & Business Model
    {
      id: 'revenue-model',
      tag: 'Slide 5 of 8 • Business & Revenue Model',
      title: '4 Scalable, High-Margin Monetization Streams',
      subtitle: 'Multi-layered revenue architecture generating strong transaction margins and recurring SaaS',
      badge: 'Revenue Architecture',
      simpleTakeaway: 'Nviel monetizes via onboarding fees, per-order platform fees, creator commissions (5%), and premium gallery advertisements.',
      content: (
        <div className="space-y-2.5 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-1.5 sm:p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-black text-teal-950 text-[10px] sm:text-xs">1. Onboarding Fees</span>
                <span className="px-2 py-0.5 bg-teal-600 text-white rounded font-black text-[10px]">₹1,000 / ₹1,500</span>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600">One-time onboarding fee for Individual Creators (₹1,000) and Small Businesses (₹1,500).</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-black text-amber-950 text-[10px] sm:text-xs">2. Per-Order Platform Fee</span>
                <span className="px-2 py-0.5 bg-amber-500 text-teal-950 rounded font-black text-[10px]">₹10 Flat Fee</span>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600">A flat ₹10 convenience fee charged to the customer on every order placed.</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-cyan-50 border border-cyan-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-black text-cyan-950 text-[10px] sm:text-xs">3. Creator Commission</span>
                <span className="px-2 py-0.5 bg-cyan-600 text-white rounded font-black text-[10px]">5% per order</span>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600">5% flat commission charged from Individual Creators and Small Businesses on each order.</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-black text-emerald-950 text-[10px] sm:text-xs">4. Gallery Advertisements</span>
                <span className="px-2 py-0.5 bg-emerald-600 text-white rounded font-black text-[10px]">₹1,000 / 50 Days</span>
              </div>
              <p className="text-[9px] sm:text-[11px] text-slate-600">Promoted visibility in the Customer Portal Gallery with unlimited views for 50 days.</p>
            </div>
          </div>
        </div>
      )
    },

    // Slide 6 - Market Opportunity
    {
      id: 'market-opportunity',
      tag: 'Slide 6 of 8 • Market Opportunity & TAM',
      title: '$30B+ Custom Craftsmanship & Gifting TAM in India',
      subtitle: 'Surging consumer appetite for personalized products across Gen-Z, weddings, and corporate sectors',
      badge: 'Market Scale',
      simpleTakeaway: 'India’s custom gifting, personalized apparel, handcrafted art, and bespoke tailoring market represents an unorganized $30 Billion opportunity.',
      content: (
        <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-3 text-center">
            <div className="p-2.5 sm:p-4 bg-teal-50 border border-teal-200 rounded-2xl space-y-1">
              <span className="text-[10px] font-black uppercase text-teal-800">Total Addressable Market (TAM)</span>
              <h4 className="text-xl font-black text-teal-950">$30 Billion+</h4>
              <p className="text-[10px] text-slate-600 font-medium">Indian custom apparel, gifting, resin art & MSME craftsmanship</p>
            </div>

            <div className="p-2.5 sm:p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-800">Serviceable Market (SAM)</span>
              <h4 className="text-xl font-black text-amber-950">$6.5 Billion</h4>
              <p className="text-[10px] text-slate-600 font-medium">Tier-1 & Tier-2 digital shoppers seeking personalized bespoke goods</p>
            </div>

            <div className="p-2.5 sm:p-4 bg-cyan-50 border border-cyan-200 rounded-2xl space-y-1">
              <span className="text-[10px] font-black uppercase text-cyan-800">3-Year Target (SOM)</span>
              <h4 className="text-xl font-black text-cyan-950">₹500 Crore GMV</h4>
              <p className="text-[10px] text-slate-600 font-medium">Capturing key artisan hubs with 25,000+ verified active studios</p>
            </div>
          </div>

          <div className="p-1.5 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <span className="font-extrabold text-slate-900 text-[10px] sm:text-xs">High-Velocity Initial Categories:</span>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🎨 Custom Resin & Fine Wall Art</span>
              <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">👕 Bespoke Apparel & Embroidered Fashion</span>
              <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🎁 Personalized Photo & Handcrafted Gifts</span>
              <span className="px-2 py-0.5 sm:py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-700">🏢 Corporate Custom Swag & Event Hampers</span>
            </div>
          </div>
        </div>
      )
    },

    // Slide 7 - Seed Funding Ask
    {
      id: 'funding-ask',
      tag: 'Slide 7 of 8 • Seed Funding Ask: ₹1.25 Crore',
      title: 'Raising ₹1,25,00,000 ($150,000) Seed Round',
      subtitle: '18-Month operational runway + emergency cash reserve buffer (Mumbai / Bengaluru Hub)',
      badge: 'Capital Allocation',
      simpleTakeaway: '52.6% 6-Person Core Team Payroll (18 Mo), 17.6% Digital Growth & Creator Video Ads, 13.6% 10-Seater Office & Legal Setup, 16.2% Tech Cloud Servers & Dedicated Emergency Reserve Buffer.',
      content: (
        <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          <div className="p-1.5 sm:p-3 bg-gradient-to-r from-teal-900 to-slate-900 text-white rounded-xl flex items-center justify-between px-4 border border-teal-700">
            <div>
              <span className="text-[10px] text-teal-300 uppercase font-black">Funding Ask (Mumbai / Bengaluru Hub)</span>
              <h4 className="text-base font-black text-amber-300">₹1,25,00,000 (Seed Round • 18-Mo Runway + Emergency Reserve)</h4>
            </div>
            <span className="text-[10px] sm:text-xs text-slate-300 font-semibold">6-Person Core Team</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-1.5 sm:p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-teal-950 text-[10px] sm:text-xs">1. 6-Person Core Team Salaries (18 Mo)</span>
                <span className="font-black text-teal-800 text-[10px] sm:text-xs">52.6% (₹65.70 Lakhs)</span>
              </div>
              <p className="text-[10px] text-slate-600">Founder & CEO (₹1.5L/mo) + Co-Founder (₹50k/mo) + Full-Stack Dev (₹60k/mo) + 2x Marketing (₹60k/mo) + 1x Support/Ops (₹45k/mo).</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-amber-950 text-[10px] sm:text-xs">2. Digital Marketing & Creator Growth</span>
                <span className="font-black text-amber-800 text-[10px] sm:text-xs">17.6% (₹22.00 Lakhs)</span>
              </div>
              <p className="text-[10px] text-slate-600">Hyperlocal Meta video ads, maker studio spotlight reels, micro-influencer unboxing campaigns & buyer acquisition.</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-cyan-50 border border-cyan-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-cyan-950 text-[10px] sm:text-xs">3. 10-Seater Office & Legal Setup</span>
                <span className="font-black text-cyan-800 text-[10px] sm:text-xs">13.6% (₹17.00 Lakhs)</span>
              </div>
              <p className="text-[10px] text-slate-600">₹50k/mo rent (18 months) + security deposit (₹10L) and company legal incorporation, DPIIT, IP/trademarks & escrow agreements (₹7L).</p>
            </div>

            <div className="p-1.5 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-[10px] sm:text-xs">4. Tech Servers & Emergency Cash Reserve</span>
                <span className="font-black text-slate-700 text-[10px] sm:text-xs">16.2% (₹20.30 Lakhs)</span>
              </div>
              <p className="text-[10px] text-slate-600">Firebase DB & Cloud API servers (₹3.3L) + dedicated emergency cash reserve buffer (₹17.0L) for ~3.5 extra months of burn protection.</p>
            </div>
          </div>
        </div>
      )
    },

    // Slide 8 - Milestones & Leadership
    {
      id: 'milestones-leadership',
      tag: 'Slide 8 of 8 • Leadership & Execution Moat',
      title: 'Founder DNA, 6-Person Virar Team & 18-Month Milestones',
      subtitle: 'Building a 6-person execution powerhouse & supply-side network in Virar, Mumbai',
      badge: 'Founder-Market Fit',
      simpleTakeaway: 'Proven operator focused on solving the hardest challenge in custom commerce: supply-side creator acquisition & verified KYC at scale.',
      content: (
        <div className="space-y-1.5 sm:space-y-3 py-0.5 sm:py-1 text-[10px] sm:text-xs">
          {/* Founder Execution Deep-Dive Card */}
          <div className="p-2.5 sm:p-3.5 bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 text-white rounded-2xl border border-teal-500/40 shadow-md space-y-2">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-amber-400 shrink-0">
                  <FounderImageComponent />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-black text-white text-sm">Vikash Gupta</h4>
                    <span className="px-2 py-0.5 bg-amber-400 text-teal-950 text-[9px] font-black rounded uppercase">Founder & CEO</span>
                  </div>
                  <p className="text-[10px] text-teal-200 font-semibold">Founder & Lead Architect — NVIEL Platform</p>
                  <p className="text-[9px] text-slate-300">HQ: Virar, Mumbai (MMR) • 6-Member Core Team</p>
                </div>
              </div>

              <div className="text-left sm:text-right space-y-0.5">
                <p className="text-[10px] font-bold text-white">📱 +91 7903766499</p>
                <p className="text-[10px] font-medium text-teal-300">✉️ guptvikash17@gmail.com</p>
              </div>
            </div>
          </div>

          {/* 18-Month Milestones */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left">
            <div className="p-1.5 sm:p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[9px] font-black text-teal-800 uppercase">Months 1 - 3</span>
              <p className="font-black text-slate-900 text-[10px] sm:text-xs">Play Store & Mumbai Hubs</p>
              <p className="text-[9px] text-slate-600">300 Makers, 1,000 Orders, ₹15 Lakhs GMV</p>
            </div>

            <div className="p-1.5 sm:p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
              <span className="text-[9px] font-black text-amber-800 uppercase">Months 4 - 9</span>
              <p className="font-black text-slate-900 text-[10px] sm:text-xs">PMF & Repeat Traction</p>
              <p className="text-[9px] text-slate-600">1,500 Makers, 8,000 Orders, ₹1.2 Cr GMV</p>
            </div>

            <div className="p-1.5 sm:p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <span className="text-[9px] font-black text-emerald-800 uppercase">Months 10 - 18</span>
              <p className="font-black text-slate-900 text-[10px] sm:text-xs">Series-A Readiness</p>
              <p className="text-[9px] text-slate-600">5,000+ Makers, ₹5.5+ Cr GMV, 18-Mo Runway</p>
            </div>
          </div>
        </div>
      )
    }
  ];
};
