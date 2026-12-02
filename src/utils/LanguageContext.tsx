import React, { createContext, useContext, useState, ReactNode } from 'react';
import { Globe, X, CheckCircle2 } from 'lucide-react';

export type Language = 'en' | 'hi';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  forceSetLanguage: (lang: Language) => void;
  t: (key: string, defaultText?: string) => string;
}

// Translations dictionary for English & Hindi across Customer, Creator, and Small Business user flows
const translations: Record<Language, Record<string, string>> = {
  en: {
    // Header & Role
    brand_tagline: "World's Personalization Platform",
    nav_customer: "Customer Requests",
    nav_creator: "Creator Studio",
    nav_gallery: "Creation Gallery",
    nav_philosophy: "Nviel Philosophy",
    role_customer: "Customer",
    role_creator: "Individual Creator",
    role_small_business: "Small Business (MSME)",
    post_request_btn: "+ Post Custom Request",
    switch_role: "Switch Mode",
    language_label: "Language",

    // Voice & AI
    ai_assistant_title: "NVIEL AI Voice Assistant",
    speak_prompt: "🎙️ Speak Prompt",
    speak_prompt_hi: "🎙️ बोलो (Voice)",
    listening_notice: "🎙️ Listening... Speak your idea clearly!",
    listening_notice_hi: "🎙️ सुन रहे हैं... अपनी पसंद या उत्पाद विचार बोलें!",
    voice_on: "Voice ON",
    voice_muted: "Muted",
    read_aloud: "Read Aloud",
    stop_voice: "Stop Voice",
    generate_image_keyword: "Generate image",

    // Dashboard & Post Request Modal
    modal_title: "Post Custom Creation Request",
    modal_subtitle: "Describe what you want created. Verified creators will submit custom proposals.",
    describe_placeholder: "e.g. I want a hand-painted denim jacket with a sunflower design... or click 🎙️ Speak Prompt to talk!",
    describe_placeholder_hi: "उदा. मुझे हाथ से पेंट की गई कस्टम डेनिम जैकेट चाहिए... या 🎙️ बोलकर बताएं!",
    auto_enhance_btn: "✨ Auto-Enhance with AI",
    submit_request_btn: "🚀 Dispatch to Creators",
    escrow_badge: "🔒 256-Bit Escrow Protection",
    
    // Creator Hub
    creator_studio_heading: "Artisan & Small Business Hub",
    creator_badge_individual: "🎨 Individual Creator",
    creator_badge_business: "🏬 Small Business / MSME Studio",
    submit_bid_btn: "Submit Custom Proposal",
    payout_escrow_note: "Escrow funds released directly to bank account upon customer delivery confirmation.",

    // General
    cancel: "Cancel",
    close: "Close",
    save: "Save",
    loading: "Processing..."
  },
  hi: {
    // Header & Role
    brand_tagline: "विश्व का पसंदीदा कस्टमाइज़ेशन प्लेटफ़ॉर्म",
    nav_customer: "ग्राहक अनुरोध (Requests)",
    nav_creator: "क्रिएटर स्टूडियो (Creator Studio)",
    nav_gallery: "कला दीर्घा (Gallery)",
    nav_philosophy: "न्वील दर्शन (Philosophy)",
    role_customer: "ग्राहक (Customer)",
    role_creator: "व्यक्तिगत कलाकार (Individual Creator)",
    role_small_business: "छोटा व्यवसाय (Small Business / MSME)",
    post_request_btn: "+ नया कस्टम ऑर्डर दर्ज करें",
    switch_role: "रोल बदलें",
    language_label: "भाषा",

    // Voice & AI
    ai_assistant_title: "न्वील AI वॉइस असिस्टेंट (NVIEL AI Voice)",
    speak_prompt: "🎙️ बोलकर ऑर्डर दें",
    speak_prompt_hi: "🎙️ बोलकर दर्ज करें",
    listening_notice: "🎙️ आपकी आवाज़ सुन रहे हैं... अपना पसंदीदा डिजाइन या प्रोडक्ट बोलें!",
    listening_notice_hi: "🎙️ बोलिए... हम सुन रहे हैं!",
    voice_on: "आवाज़ चालू",
    voice_muted: "म्यूट (Muted)",
    read_aloud: "बोलकर सुनाएं",
    stop_voice: "आवाज़ रोकें",
    generate_image_keyword: "फोटो बनाओ",

    // Dashboard & Post Request Modal
    modal_title: "नया कस्टम अनुरोध पोस्ट करें",
    modal_subtitle: "बताएं कि आप क्या बनवाना चाहते हैं। सत्यापित स्थानीय कारीगर और छोटे व्यवसाय आपको प्रपोजल भेजेंगे।",
    describe_placeholder: "जैसे: मुझे हाथ से पेंट की गई सनफ्लावर जैकेट बनवानी है... या 🎙️ बोलकर दर्ज करें!",
    describe_placeholder_hi: "जैसे: मुझे लकड़ी पर नक्काशीदार नेमप्लेट चाहिए... या बोलकर बताएं!",
    auto_enhance_btn: "✨ AI से प्रॉम्ट बेहतर बनाएं",
    submit_request_btn: "🚀 कारीगरों को भेजें",
    escrow_badge: "🔒 256-बिट सुरक्षित एस्क्रो भुगतान",

    // Creator Hub
    creator_studio_heading: "कारीगर एवं छोटा व्यवसाय हब",
    creator_badge_individual: "🎨 व्यक्तिगत कलाकार (Individual Creator)",
    creator_badge_business: "🏬 छोटा व्यवसाय / MSME स्टूडियो",
    submit_bid_btn: "कस्टम कोटेशन भेजें",
    payout_escrow_note: "ग्राहक द्वारा सामान मिलने की पुष्टि के बाद सीधे बैंक खाते में भुगतान ट्रांसफर।",

    // General
    cancel: "रद्द करें",
    close: "बंद करें",
    save: "सुरक्षित करें",
    loading: "प्रक्रिया जारी है..."
  }
};

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  forceSetLanguage: () => {},
  t: (key: string, defaultText?: string) => defaultText || key,
});

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('nviel_lang');
      if (saved === 'hi' || saved === 'en') return saved;
      if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('hi')) {
        return 'hi';
      }
    } catch (e) {}
    return 'en';
  });

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language === 'hi' ? 'hi' : 'en';
    }
  }, [language]);

  const forceSetLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('nviel_lang', lang);
    } catch (e) {}
  };

  const setLanguage = (lang: Language) => {
    if (lang === language) return;
    forceSetLanguage(lang);
  };

  const t = (key: string, defaultText?: string): string => {
    return translations[language]?.[key] || defaultText || translations['en']?.[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, forceSetLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);

