import React, { useState, useEffect } from 'react';
import { SavedDemandItem, Version1Category } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import { 
  Heart, 
  Sparkles, 
  Plus, 
  Trash2, 
  ArrowRight, 
  Tag, 
  ShoppingBag, 
  Layers,
  Search,
  CheckCircle2,
  X
} from 'lucide-react';

interface SavedDemandsBoardProps {
  onPostRequestFromSaved: (item: SavedDemandItem) => void;
}

const INITIAL_SAVED_ITEMS: SavedDemandItem[] = [];

import { fetchSavedDemandsSync, saveDemandItemSync, deleteSavedDemandItemSync } from '../lib/firestoreRequests';

export const SavedDemandsBoard: React.FC<SavedDemandsBoardProps> = ({
  onPostRequestFromSaved
}) => {
  const { language } = useLanguage();
  const [savedItems, setSavedItems] = useState<SavedDemandItem[]>(() => {
    try {
      const saved = localStorage.getItem('nviel_saved_demands');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return INITIAL_SAVED_ITEMS;
  });

  useEffect(() => {
    fetchSavedDemandsSync().then((items) => {
      if (Array.isArray(items) && items.length > 0) {
        setSavedItems(items);
      }
    });
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New Item State
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('Personalized Clothing');
  const [newDescription, setNewDescription] = useState('');
  const [newBudget, setNewBudget] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const item: SavedDemandItem = {
      id: `saved-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      description: newDescription.trim() || 'Custom bespoke design idea',
      estimatedPrice: newBudget ? parseInt(newBudget, 10) : undefined,
      imageUrl: newImageUrl.trim() || undefined,
      savedAt: new Date().toISOString(),
      tags: [newCategory]
    };

    setSavedItems([item, ...savedItems]);
    await saveDemandItemSync(item);

    setNewTitle('');
    setNewDescription('');
    setNewBudget('');
    setNewImageUrl('');
    setIsAddModalOpen(false);
  };

  const handleDeleteItem = async (id: string) => {
    setSavedItems(savedItems.filter((item) => item.id !== id));
    await deleteSavedDemandItemSync(id);
  };


  const filteredItems = savedItems.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.category && item.category.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-pink-700 text-white rounded-3xl p-6 sm:p-7 shadow-lg relative overflow-hidden border border-rose-500/30">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-xs border border-white/30 text-white text-xs font-black">
              <Heart className="w-3.5 h-3.5 text-rose-300 fill-rose-300" />
              <span>{language === 'hi' ? 'विशलिस्ट एवं क्राफ्ट प्रेरणा बोर्ड' : 'Wishlist & Inspiration Board'}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {language === 'hi' ? 'पसंदीदा कस्टम विचार एवं प्रेरणाएं' : 'Saved Custom Craft Ideas for Later'}
            </h2>
            <p className="text-rose-100 text-xs max-w-xl">
              {language === 'hi'
                ? 'अपने पसंदीदा क्राफ्ट विचारों को सेव करें और जब चाहें एक क्लिक में भारत के शीर्ष कारीगरों से कोटेशन मांगें।'
                : 'Save dream custom products or designs. Turn any saved inspiration into a live custom request with 1 click.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-3 bg-white hover:bg-rose-50 text-rose-950 font-black text-xs rounded-2xl shadow-sm transition-all flex items-center space-x-1.5 shrink-0 self-start sm:self-auto active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-rose-600" />
            <span>{language === 'hi' ? '+ नया विचार सेव करें' : '+ Save New Idea'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'hi' ? 'सेव किए गए विचार खोजें...' : 'Search saved craft ideas...'}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none w-full sm:w-auto pb-1 sm:pb-0">
          {['all', 'Apparel & Fashion', 'Leather Craft', 'Home Decor', 'Jewelry & Accessories'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat === 'all' ? (language === 'hi' ? 'सभी श्रेणियां' : 'All Categories') : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Heart className="w-5 h-5 text-rose-600 fill-rose-600" />
                <h3 className="font-extrabold text-teal-950 text-sm">
                  {language === 'hi' ? 'नया कस्टम विचार सेव करें' : 'Save Custom Inspiration'}
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddItem} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  {language === 'hi' ? 'उत्पाद या विचार शीर्षक *' : 'Craft Title / Idea Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Hand-carved Sheesham Wood Coffee Table"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    {language === 'hi' ? 'श्रेणी' : 'Category'}
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                  >
                    <option value="Apparel & Fashion">Apparel & Fashion</option>
                    <option value="Leather Craft">Leather Craft</option>
                    <option value="Home Decor">Home Decor</option>
                    <option value="Jewelry & Accessories">Jewelry & Accessories</option>
                    <option value="Art & Painting">Art & Painting</option>
                    <option value="Footwear">Footwear</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    {language === 'hi' ? 'अनुमानित बजट (₹)' : 'Target Budget (₹)'}
                  </label>
                  <input
                    type="number"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    placeholder="e.g. 3000"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  {language === 'hi' ? 'संदर्भ छवि URL (वैकल्पिक)' : 'Reference Image URL (Optional)'}
                </label>
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  {language === 'hi' ? 'विवरण या विशिष्ट नोट्स' : 'Custom Description & Details'}
                </label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="e.g. Dark walnut stain, brass accents, personalized logo..."
                  className="w-full p-3 text-xs bg-white border border-slate-200 rounded-xl focus:border-rose-400 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  {language === 'hi' ? 'विचार सेव करें' : 'Save Inspiration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grid of Saved Items */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-14 h-14 bg-rose-50 rounded-2xl flex items-center justify-center mx-auto text-rose-500">
            <Heart className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-teal-950">
              {language === 'hi' ? 'कोई सेव किया गया विचार नहीं मिला' : 'No Saved Ideas Yet'}
            </h3>
            <p className="text-xs text-slate-500">
              {language === 'hi'
                ? 'अपनी पसंद के कस्टम डिजाइन यहां सेव करें ताकि आप उन्हें बाद में ऑर्डर कर सकें।'
                : 'Click "+ Save New Idea" or heart any product in the Catalog to save it for quick custom quotes.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between group"
            >
              <div>
                {/* Image */}
                <div className="relative h-44 bg-slate-100 overflow-hidden">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-tr from-rose-50 to-amber-50 text-rose-400">
                      <Sparkles className="w-10 h-10" />
                    </div>
                  )}

                  <div className="absolute top-3 right-3 flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1.5 bg-slate-950/70 hover:bg-rose-600 text-white rounded-full backdrop-blur-xs transition-colors cursor-pointer"
                      title="Remove from saved"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="absolute bottom-2 left-2">
                    <span className="px-2.5 py-1 bg-slate-950/80 text-white text-[10px] font-black uppercase rounded-lg backdrop-blur-xs">
                      {item.category}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="p-4 space-y-2">
                  <h4 className="text-xs font-black text-teal-950 line-clamp-2 leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  {item.estimatedPrice && (
                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 font-medium">
                        {language === 'hi' ? 'लक्ष्य बजट:' : 'Target Budget:'}
                      </span>
                      <span className="text-xs font-black text-teal-950">
                        ₹{item.estimatedPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 1-Click Request Action */}
              <div className="p-4 pt-0">
                <button
                  type="button"
                  onClick={() => onPostRequestFromSaved(item)}
                  className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'कस्टम ऑर्डर में बदलें' : 'Get Custom Artisan Quotes'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
