import React, { useState } from 'react';
import { CustomRequest, CustomerReviewSubmission } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import { compressImageFile } from '../utils/imageCompressor';
import { 
  Star, 
  Upload, 
  X, 
  CheckCircle2, 
  Sparkles, 
  ShieldCheck, 
  Award, 
  Camera,
  Heart
} from 'lucide-react';

interface ReviewRatingModalProps {
  request: CustomRequest;
  isOpen: boolean;
  onClose: () => void;
  onSubmitReview: (review: CustomerReviewSubmission) => void;
}

export const ReviewRatingModal: React.FC<ReviewRatingModalProps> = ({
  request,
  isOpen,
  onClose,
  onSubmitReview
}) => {
  const { language } = useLanguage();
  const [rating, setRating] = useState<number>(5);
  const [craftsmanshipRating, setCraftsmanshipRating] = useState<number>(5);
  const [communicationRating, setCommunicationRating] = useState<number>(5);
  const [deliverySpeedRating, setDeliverySpeedRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  if (!isOpen) return null;

  const selectedBid = request.bids.find((b) => b.id === request.selectedBidId) || request.bids[0];
  const creatorName = selectedBid?.businessName || selectedBid?.creatorName || 'Artisan Studio';
  const creatorId = selectedBid?.creatorId || request.currentAssignedCreatorId || 'creator-unknown';

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploading(true);

    try {
      const newUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const compressed = await compressImageFile(file, {
            maxWidth: 1200,
            maxHeight: 1200,
            quality: 0.85,
            targetFormat: 'image/jpeg'
          });
          newUrls.push(compressed.dataUrl);
        } catch {
          // fallback
          const reader = new FileReader();
          const p = new Promise<string>((resolve) => {
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          newUrls.push(await p);
        }
      }
      setPhotoUrls((prev) => [...prev, ...newUrls].slice(0, 4));
    } catch (err) {
      console.warn('Error uploading review photos:', err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setPhotoUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) {
      setError(language === 'hi' ? 'कृपया अपनी समीक्षा टिप्पणी दर्ज करें।' : 'Please write your review feedback.');
      return;
    }

    const reviewObj: CustomerReviewSubmission = {
      id: `rev-${Date.now()}`,
      requestId: request.id,
      creatorId,
      customerName: request.customerName || 'Verified Buyer',
      customerCity: request.customerCity || 'India',
      rating,
      craftsmanshipRating,
      communicationRating,
      deliverySpeedRating,
      comment: comment.trim(),
      photoUrls: photoUrls.length > 0 ? photoUrls : undefined,
      createdAt: new Date().toISOString(),
      verifiedPurchase: true,
    };

    onSubmitReview(reviewObj);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200/90 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-900 font-bold shadow-2xs">
              <Award className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h3 className="font-extrabold text-teal-950 text-base">
                  {language === 'hi' ? 'कारीगरी रेटिंग एवं उत्पाद समीक्षा' : 'Rate Craftsmanship & Review'}
                </h3>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 text-[10px] font-black uppercase rounded-full">
                  {language === 'hi' ? 'सत्यापित' : 'Verified'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {request.title} • {creatorName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Overall 5 Star Rating */}
          <div className="p-4 bg-amber-50/50 rounded-2xl border border-amber-200/70 text-center space-y-2">
            <label className="text-xs font-black text-teal-950 uppercase tracking-wide block">
              {language === 'hi' ? 'समग्र अनुभव रेटिंग' : 'Overall Experience Rating'}
            </label>
            <div className="flex items-center justify-center space-x-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 text-amber-400 hover:scale-110 transition-transform cursor-pointer"
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="text-xs font-bold text-amber-900">
              {rating === 5 && (language === 'hi' ? 'उत्कृष्ट कारीगरी (5/5)' : 'Excellent Craftsmanship (5/5)')}
              {rating === 4 && (language === 'hi' ? 'बहुत अच्छा (4/5)' : 'Very Good (4/5)')}
              {rating === 3 && (language === 'hi' ? 'औसत (3/5)' : 'Average (3/5)')}
              {rating <= 2 && (language === 'hi' ? 'सुधार की आवश्यकता (1-2/5)' : 'Needs Improvement (1-2/5)')}
            </p>
          </div>

          {/* Metric Ratings (Craftsmanship, Communication, Delivery) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 block">
                {language === 'hi' ? 'फ़िनिशिंग / कारीगरी' : 'Craft Quality'}
              </span>
              <div className="flex items-center space-x-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCraftsmanshipRating(s)}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star className={`w-4 h-4 ${s <= craftsmanshipRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 block">
                {language === 'hi' ? 'संवाद / बातचीत' : 'Communication'}
              </span>
              <div className="flex items-center space-x-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCommunicationRating(s)}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star className={`w-4 h-4 ${s <= communicationRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 block">
                {language === 'hi' ? 'डिलीवरी समय' : 'Delivery Speed'}
              </span>
              <div className="flex items-center space-x-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDeliverySpeedRating(s)}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star className={`w-4 h-4 ${s <= deliverySpeedRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Written Feedback Textarea */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              {language === 'hi' ? 'विस्तृत समीक्षा एवं प्रतिक्रिया *' : 'Detailed Review & Feedback *'}
            </label>
            <textarea
              required
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'कारीगरी, सामग्री की शुद्धता, फ़िनिश और पैकिंग के बारे में बताएं...'
                  : 'Describe the material quality, handcraft finishing, precision to your request, and packaging...'
              }
              className="w-full p-3 text-xs bg-white border border-slate-200 rounded-2xl focus:border-amber-500 focus:outline-hidden leading-relaxed"
            />
          </div>

          {/* Upload Real Delivered Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-slate-500" />
                <span>{language === 'hi' ? 'डिलीवर किए गए उत्पाद की असली तस्वीरें (अधिकतम 4)' : 'Add Real Photos of Delivered Item (Max 4)'}</span>
              </label>
              <span className="text-[10px] text-slate-400">{photoUrls.length}/4 Photos</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {photoUrls.map((url, idx) => (
                <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 group shadow-2xs">
                  <img src={url} alt={`Review photo ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(idx)}
                    className="absolute top-1 right-1 p-0.5 bg-slate-900/80 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}

              {photoUrls.length < 4 && (
                <label className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-500 bg-slate-50 hover:bg-amber-50/40 flex flex-col items-center justify-center cursor-pointer transition-all">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span className="text-[9px] font-bold text-slate-500 mt-1">
                    {isUploading ? '...' : '+ Upload'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Escrow & Verified Testimonial Guarantee */}
          <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200/80 flex items-center space-x-2.5 text-xs text-emerald-900 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <p className="text-[11px] leading-snug">
              {language === 'hi'
                ? 'आपकी समीक्षा सत्यापित खरीदार बैज के साथ कारीगर की सार्वजनिक प्रोफ़ाइल पर दिखाई देगी।'
                : 'Your review will be displayed with a Verified Buyer badge on the artisan’s official profile.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end space-x-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
            >
              {language === 'hi' ? 'रद्द करें' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer active:scale-95 flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{language === 'hi' ? 'समीक्षा सबमिट करें' : 'Submit Review'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
