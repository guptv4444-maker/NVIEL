import React, { useState, useRef, useEffect } from 'react';
import { Version1Category, ProductIdeaItem } from '../types';
import { PRODUCT_IDEAS_CATALOG } from '../data/productCategoryIdeas';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import { SuperiorSpeechRecognizer, unlockAudioContext } from '../utils/voiceEngine';
import {
  Search,
  Sparkles,
  ShoppingBag,
  Zap,
  Tag,
  Clock,
  IndianRupee,
  ChevronRight,
  SlidersHorizontal,
  CheckCircle2,
  HelpCircle,
  Mic,
  MicOff
} from 'lucide-react';

interface ProductDemandCatalogProps {
  onSelectProductForRequest: (product: ProductIdeaItem) => void;
  onOpenGenericRequestModal: () => void;
}

export const ProductDemandCatalog: React.FC<ProductDemandCatalogProps> = ({
  onSelectProductForRequest,
  onOpenGenericRequestModal,
}) => {
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatTab, setSelectedCatTab] = useState<string>('All');

  // Voice Search states
  const [isListening, setIsListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [volumeMeter, setVolumeMeter] = useState(0);

  const recognizerRef = useRef<SuperiorSpeechRecognizer | null>(null);

  useEffect(() => {
    recognizerRef.current = new SuperiorSpeechRecognizer(
      (text) => {
        if (text) setSearchQuery(text);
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

  const toggleVoiceSearch = () => {
    unlockAudioContext();
    if (isListening) {
      recognizerRef.current?.stopListening();
    } else {
      recognizerRef.current?.startListening(language);
    }
  };

  const categoryTabs = [
    { id: 'All', label: language === 'hi' ? 'सभी उत्पाद' : 'All Products', icon: '✨' },
    { id: 'Leather Bags & Goods', label: language === 'hi' ? 'चमड़े के बैग' : 'Leather Bags', icon: '👜' },
    { id: 'Woven & Handloomed Bags', label: language === 'hi' ? 'हथकरघा एवं बुने बैग' : 'Woven Bags', icon: '🧺' },
    { id: 'Personalized Clothing', label: language === 'hi' ? 'कस्टम कपड़े' : 'Personalized Clothing', icon: '👕' },
    { id: 'Personalized Phone Cases', label: language === 'hi' ? 'फोन कवर' : 'Phone Cases', icon: '📱' },
    { id: 'Resin Art', label: 'Resin Art', icon: '🎨' },
    { id: 'Sketches', label: language === 'hi' ? 'चित्र एवं स्केच' : 'Portraits & Sketches', icon: '✏️' },
  ];

  const filteredProducts = PRODUCT_IDEAS_CATALOG.filter((p) => {
    const matchesCat = selectedCatTab === 'All' || p.category === selectedCatTab;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCat;

    const matchesSearch =
      p.productName.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.subCategory.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.popularTags.some((t) => t.toLowerCase().includes(q));

    return matchesCat && matchesSearch;
  });

  return (
    <div className="bg-white dark:bg-[#0D1730] rounded-3xl border border-slate-200/90 dark:border-slate-700/70 shadow-sm p-6 space-y-4 sm:space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold text-amber-700 dark:text-amber-400 mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>
              {language === 'hi' ? 'उत्पाद खोजक · यदि आप सटीक नाम भूल गए हैं' : 'Product & Category Finder · Guided Custom Ideas'}
            </span>
          </p>
          <h2 className="text-xl font-black text-teal-950 dark:text-white tracking-tight text-balance">
            {language === 'hi'
              ? 'उत्पाद का नाम भूल गए? मनपसंद उत्पाद चुनें और डिमांड पोस्ट करें!'
              : 'Select Any Custom Product Idea to Commission Verified Makers'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {language === 'hi'
              ? 'चमड़े के बैग, हथकरघा बैग, कस्टम कपड़े और सजावटी कला सामग्री खोजें। बोलकर या नाम लिखकर खोजें!'
              : 'Browse leather goods, woven bags, apparel, resin art, and custom crafts. Type or use voice search.'}
          </p>
        </div>

        <button
          onClick={onOpenGenericRequestModal}
          className="px-4 py-2.5 bg-teal-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-extrabold text-xs rounded-xl transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
        >
          <Zap className="w-4 h-4 text-amber-300" />
          <span>{language === 'hi' ? '+ नया कस्टम विचार दर्ज करें' : 'Post Custom Idea From Scratch'}</span>
        </button>
      </div>

      {/* Voice Search Bar & Category Filter Tabs */}
      <div className="space-y-3">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'उत्पाद का नाम लिखें या वॉइस सर्च दबाकर बोलें...'
                : "Search products or click Voice Search (e.g. 'leather bag', 'jacket')..."
            }
            className="w-full pl-10 pr-28 py-3 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-medium text-teal-950 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 transition-all"
          />

          {/* Voice Search Button inside input */}
          <div className="absolute right-2 flex items-center gap-1.5">
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold px-1.5 cursor-pointer"
              >
                Clear
              </button>
            )}

            <button
              type="button"
              onClick={toggleVoiceSearch}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shadow-2xs cursor-pointer whitespace-nowrap shrink-0 ${
                isListening
                  ? 'bg-red-500 text-white border-red-600 animate-pulse'
                  : 'bg-amber-500 text-teal-950 border-amber-600 hover:bg-amber-400'
              }`}
              title="Voice Search - speak in English or Hindi"
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {isListening ? (language === 'hi' ? 'सुन रहे हैं...' : 'Listening...') : language === 'hi' ? 'बोलें' : 'Voice'}
              </span>
            </button>
          </div>
        </div>

        {/* Voice listening notice indicator */}
        {speechNotice && (
          <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center justify-between">
            <span>{speechNotice}</span>
            {isListening && (
              <div className="flex items-end gap-0.5 h-3">
                <span className="w-1 bg-amber-600 rounded-full transition-all duration-75" style={{ height: `${Math.max(20, volumeMeter)}%` }}></span>
                <span className="w-1 bg-amber-600 rounded-full transition-all duration-75" style={{ height: `${Math.max(15, volumeMeter * 0.8)}%` }}></span>
                <span className="w-1 bg-amber-600 rounded-full transition-all duration-75" style={{ height: `${Math.max(30, volumeMeter * 1.2)}%` }}></span>
              </div>
            )}
          </div>
        )}

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedCatTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                selectedCatTab === tab.id
                  ? 'bg-amber-500 text-teal-950 shadow-sm border border-amber-400'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Products Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map((prod) => (
          <div
            key={prod.id}
            className="bg-slate-50/70 dark:bg-[#111E3A] rounded-2xl border border-slate-200/80 dark:border-slate-700/70 overflow-hidden hover:border-amber-400 hover:bg-white dark:hover:bg-[#152445] hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <div>
              <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={prod.imageUrl}
                  alt={prod.productName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (!target.src.endsWith('/nviel_official_logo.png')) {
                      target.src = '/nviel_official_logo.png';
                    }
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/30 to-transparent pointer-events-none" />
                <span className="absolute bottom-2.5 left-3 text-white/95 text-[11px] font-bold tracking-wide drop-shadow-xs">
                  {prod.category}
                </span>
                <span className="absolute bottom-2.5 right-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-emerald-800 dark:text-emerald-300 font-black text-xs px-2.5 py-1 rounded-lg shadow-xs tabular-nums">
                  Est. {formatPrice(prod.suggestedBudget)}
                </span>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-semibold gap-2">
                  <span className="truncate">{prod.subCategory}</span>
                  <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                    <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" /> ~{prod.estimatedDays} {language === 'hi' ? 'दिन' : 'Days'}
                  </span>
                </div>

                <h3 className="font-extrabold text-teal-950 dark:text-white text-sm leading-snug group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                  {prod.productName}
                </h3>

                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                  {prod.description}
                </p>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {language === 'hi' ? 'अनुशंसित सामग्री: ' : 'Materials: '}
                  </span>
                  <span className="italic">{prod.materialsSuggested}</span>
                </div>
              </div>
            </div>

            <div className="p-4 pt-0">
              <button
                onClick={() => onSelectProductForRequest(prod)}
                className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
              >
                <Zap className="w-4 h-4 fill-slate-950" />
                <span>
                  {language === 'hi' ? 'यह उत्पाद बनवाने का अनुरोध करें' : 'Commission This Design'}
                </span>
              </button>
            </div>
          </div>
        ))}

        {filteredProducts.length === 0 && (
          <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 dark:text-slate-400 col-span-full space-y-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {language === 'hi'
                ? `"${searchQuery}" से मेल खाता कोई पूर्वनिर्धारित उत्पाद नहीं मिला।`
                : `No pre-indexed product names found matching "${searchQuery}".`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'hi'
                ? 'फिर भी आप अपने विवरण के साथ नया कस्टमाइज़्ड ऑर्डर पोस्ट कर सकते हैं!'
                : 'You can still post a custom request from scratch with your exact description!'}
            </p>
            <button
              onClick={onOpenGenericRequestModal}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-bold text-xs rounded-xl shadow-sm mt-2 cursor-pointer"
            >
              {language === 'hi' ? '+ नया कस्टम विचार पोस्ट करें' : '+ Post Custom Idea'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
