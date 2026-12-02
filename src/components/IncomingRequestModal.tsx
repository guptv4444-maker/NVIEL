import React, { useState, useEffect } from 'react';
import {
  CustomRequest,
  CreatorProfile,
  Language,
  CreatorBid
} from '../types';
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Sparkles,
  ArrowRight,
  Shield,
  MessageSquare,
  Smartphone,
  Send,
  Bell,
  RefreshCw,
  Info
} from 'lucide-react';
import {
  acceptDirectIncomingRequest,
  declineAndAutoForwardRequest,
  autoForwardExpiredRequest,
  evaluateCreatorForRequest,
  getStageHumanLabel,
  isIndiaCountry
} from '../utils/dispatcher';

interface IncomingRequestModalProps {
  request: CustomRequest;
  currentCreator: CreatorProfile;
  allCreators: CreatorProfile[];
  language: Language;
  onAccept: (updatedRequest: CustomRequest, newBid: CreatorBid) => void;
  onDecline: (updatedRequest: CustomRequest, nextCreator?: CreatorProfile) => void;
  onClose: () => void;
}

export const IncomingRequestModal: React.FC<IncomingRequestModalProps> = ({
  request,
  currentCreator,
  allCreators,
  language,
  onAccept,
  onDecline,
  onClose
}) => {
  const [mode, setMode] = useState<'review' | 'accept_form' | 'decline_confirm'>('review');
  const [priceQuote, setPriceQuote] = useState<number>(
    request.budgetMax > 0 ? Math.round(request.budgetMax * 0.92) : 1200
  );
  const [completionDays, setCompletionDays] = useState<number>(
    Math.max(2, request.deadlineDays - 1)
  );
  const [proposalNote, setProposalNote] = useState<string>(
    `Hello ${request.customerName}! We verified your custom specs and are excited to handcraft this for you in ${currentCreator.city}. Premium quality guaranteed.`
  );
  const [declineReason, setDeclineReason] = useState<string>('Workshop currently at full capacity');
  const [customDeclineReason, setCustomDeclineReason] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(900); // 15 mins

  // Live response timer countdown calculation
  useEffect(() => {
    if (!request.assignmentExpiresAt) {
      setTimeRemainingSeconds(900);
      return;
    }

    const expiryTime = new Date(request.assignmentExpiresAt).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((expiryTime - now) / 1000));
      setTimeRemainingSeconds(diff);

      if (diff === 0 && !isProcessing) {
        // Auto-forward on timeout
        handleAutoTimeout();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [request.assignmentExpiresAt, isProcessing]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleAutoTimeout = () => {
    setIsProcessing(true);
    const { updatedRequest, nextCreator, wasForwarded } = autoForwardExpiredRequest(
      request,
      allCreators
    );
    setTimeout(() => {
      setIsProcessing(false);
      onDecline(updatedRequest, nextCreator);
    }, 600);
  };

  const handleConfirmAccept = () => {
    setIsProcessing(true);
    setTimeout(() => {
      const { updatedRequest, newBid } = acceptDirectIncomingRequest(request, currentCreator, {
        priceQuote,
        completionDays,
        proposalNote
      });
      setIsProcessing(false);
      onAccept(updatedRequest, newBid);
    }, 400);
  };

  const handleConfirmDecline = () => {
    setIsProcessing(true);
    const finalReason = declineReason === 'Other' && customDeclineReason.trim()
      ? customDeclineReason.trim()
      : declineReason;

    setTimeout(() => {
      const { updatedRequest, nextCreator } = declineAndAutoForwardRequest(
        request,
        currentCreator,
        allCreators,
        finalReason
      );
      setIsProcessing(false);
      onDecline(updatedRequest, nextCreator);
    }, 400);
  };

  const isIntlOrder = Boolean(request.isInternationalOrder) || !isIndiaCountry(request.customerCountry);
  const evaluation = evaluateCreatorForRequest(request, currentCreator, isIntlOrder);
  const isSameCity = !isIntlOrder && evaluation.tier === 'same_city';
  const distanceKm = evaluation.distanceKm;
  const stageLabel = getStageHumanLabel(request.matchingRadiusStage || evaluation.tier, isIntlOrder);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-teal-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-amber-300 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header with High-Priority Dispatch Styling */}
        <div className="bg-gradient-to-r from-teal-900 via-teal-950 to-slate-900 p-5 text-white flex items-center justify-between border-b border-teal-800">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg bg-amber-400 text-teal-950">
                  {stageLabel}
                </span>
                <span className="text-[10px] font-bold text-emerald-300">
                  {evaluation.skillMatchScore}% Skill Fit
                </span>
              </div>
              <h2 className="text-base font-extrabold text-white">
                {currentCreator.creatorType === 'small_business'
                  ? language === 'hi' ? 'आपके स्टूडियो के लिए नया कस्टम ऑर्डर' : 'New Custom Request for Your Studio'
                  : language === 'hi' ? 'आपके लिए नया कस्टम ऑर्डर' : 'New Custom Request for You'}
              </h2>
            </div>
          </div>

          {/* Response Countdown Clock */}
          <div className="text-right bg-teal-800/80 px-3 py-1.5 rounded-2xl border border-teal-700">
            <div className="text-[10px] font-medium text-teal-300 flex items-center justify-end gap-1">
              <Clock className="w-3 h-3 text-amber-300" />
              <span>{language === 'hi' ? 'स्वीकार करने का समय:' : 'Response SLA:'}</span>
            </div>
            <div className="text-sm font-black text-amber-300 font-mono">
              {formatTimer(timeRemainingSeconds)}
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-slate-800">
          {/* Main Info Box */}
          <div className="bg-amber-50/70 border border-amber-200 p-4 rounded-2xl space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md bg-amber-200 text-amber-900">
                  {request.category}
                </span>
                <h3 className="text-lg font-black text-teal-950 mt-1">{request.title}</h3>
                <p className="text-xs text-slate-600 mt-1 line-clamp-3">"{request.rawDescription}"</p>
              </div>

              {request.referenceImage && (
                <img
                  src={request.referenceImage}
                  alt={request.title}
                  className="w-16 h-16 rounded-xl object-cover border border-amber-300 shrink-0 shadow-xs"
                />
              )}
            </div>

            {/* Customer & Location Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-amber-200/60 text-xs">
              <div>
                <span className="text-slate-500 text-[10px] font-medium block">
                  {language === 'hi' ? 'ग्राहक का नाम' : 'Customer'}
                </span>
                <span className="font-bold text-teal-950">{request.customerName}</span>
              </div>

              <div>
                <span className="text-slate-500 text-[10px] font-medium block">
                  {language === 'hi' ? 'स्थान' : 'Destination'}
                </span>
                <span className="font-bold text-teal-950 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-emerald-600" />
                  {isIntlOrder
                    ? `${request.customerCity ? `${request.customerCity}, ` : ''}${request.customerCountry || 'International'}`
                    : `${request.customerCity}${distanceKm !== null ? ` (${distanceKm} km away)` : (isSameCity ? ' · Local City' : ` (${request.customerState})`)}`}
                </span>
              </div>

              <div>
                <span className="text-slate-500 text-[10px] font-medium block">
                  {language === 'hi' ? 'ग्राहक का बजट' : 'Budget'}
                </span>
                <span className="font-extrabold text-emerald-700 text-sm">₹{request.budgetMax} Max</span>
              </div>
            </div>

            {/* Specifications if any */}
            {(request.requestedSize || request.requestedColor || request.qualityTier) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {request.requestedSize && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                    Size: {request.requestedSize}
                  </span>
                )}
                {request.requestedColor && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                    Color: {request.requestedColor}
                  </span>
                )}
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                  {request.qualityTier || 'Good Quality'}
                </span>
              </div>
            )}
          </div>

          {!isSameCity && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-indigo-950 shadow-xs">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-extrabold block text-indigo-900">
                  {isIntlOrder
                    ? `International Buyer Order (${request.customerCountry || 'Global'}) -> India Craft Dispatch`
                    : `${stageLabel} Dispatch`}
                </span>
                <span className="text-slate-700">
                  {evaluation.matchReason}
                </span>
              </div>
            </div>
          )}

          {/* Auto-Forward Guarantee Notice */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
            <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold text-slate-800">
                {language === 'hi' ? 'फेयर राउंड-रॉबिन ऑटो-रीडायरेक्ट' : 'Fair Sequential Dispatch Guarantee'}
              </span>
              <p className="text-[11px] text-slate-500">
                {language === 'hi'
                  ? 'यदि आप इसे अस्वीकार करते हैं या 15 मिनट में उत्तर नहीं देते हैं, तो यह अनुरोध स्वतः अगले योग्य कारीगर/स्टूडियो को भेज दिया जाएगा।'
                  : 'If you decline or do not respond within 15 minutes, this request automatically routes to the next verified artisan/studio in fair sequence.'}
              </p>
            </div>
          </div>

          {/* MODE: REVIEW (Action Selection) */}
          {mode === 'review' && (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Accept Button */}
                <button
                  type="button"
                  onClick={() => setMode('accept_form')}
                  className="p-4 bg-teal-900 hover:bg-teal-800 text-white rounded-2xl border-2 border-teal-700 shadow-md hover:shadow-lg transition-all flex flex-col items-center justify-center text-center gap-1.5 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                  </div>
                  <span className="text-sm font-black text-white">
                    {language === 'hi' ? 'अनुरोध स्वीकार करें' : 'Accept Request'}
                  </span>
                  <span className="text-[11px] text-teal-200">
                    {language === 'hi' ? 'कोटेशन और समय सीमा सबमिट करें' : 'Submit price quote & lock order'}
                  </span>
                </button>

                {/* Decline Button */}
                <button
                  type="button"
                  onClick={() => setMode('decline_confirm')}
                  className="p-4 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-900 rounded-2xl border-2 border-slate-200 hover:border-rose-300 shadow-xs transition-all flex flex-col items-center justify-center text-center gap-1.5 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <XCircle className="w-6 h-6" />
                  </div>
                  <span className="text-sm font-black text-rose-700">
                    {language === 'hi' ? 'अस्वीकार करें एवं आगे भेजें' : 'Decline & Forward'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {language === 'hi' ? 'अगले उपलब्ध कारीगर को ट्रांसफर करें' : 'Pass to next artisan in queue'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* MODE: ACCEPT FORM */}
          {mode === 'accept_form' && (
            <div className="space-y-4 pt-1 animate-in fade-in">
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl space-y-3">
                <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  {language === 'hi' ? 'आपका कोटेशन एवं शर्तें' : 'Your Price Quote & Completion Time'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      {language === 'hi' ? 'आपका कोटेशन (₹)' : 'Your Quote Price (₹)'}
                    </label>
                    <input
                      type="number"
                      value={priceQuote}
                      onChange={(e) => setPriceQuote(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-black text-teal-950 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      {language === 'hi' ? 'पूरा होने में दिन' : 'Turnaround (Days)'}
                    </label>
                    <input
                      type="number"
                      value={completionDays}
                      onChange={(e) => setCompletionDays(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-black text-teal-950 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    {language === 'hi' ? 'ग्राहक के लिए संदेश' : 'Message to Customer'}
                  </label>
                  <textarea
                    rows={2}
                    value={proposalNote}
                    onChange={(e) => setProposalNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('review')}
                  disabled={isProcessing}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  {language === 'hi' ? 'पीछे जाएं' : 'Back'}
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAccept}
                  disabled={isProcessing}
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isProcessing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                  )}
                  <span>
                    {language === 'hi' ? 'स्वीकार करें और ग्राहक को सूचित करें (SMS+पुश)' : 'Accept Order & Notify Customer (SMS+Push)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* MODE: DECLINE & FORWARD */}
          {mode === 'decline_confirm' && (
            <div className="space-y-4 pt-1 animate-in fade-in">
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl space-y-3">
                <h4 className="text-xs font-black text-rose-950 uppercase tracking-wide flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  {language === 'hi' ? 'अस्वीकार करने का कारण चुनें' : 'Select Reason for Declining'}
                </h4>

                <div className="space-y-2">
                  {[
                    'Workshop currently at full capacity',
                    'Turnaround timeline too tight for this detail',
                    'Outside material specialty / machinery requirement',
                    'Customer budget under minimum craft cost',
                    'Other'
                  ].map((reason) => (
                    <label
                      key={reason}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                        declineReason === reason
                          ? 'bg-white border-rose-400 text-rose-950 font-bold shadow-xs'
                          : 'bg-rose-50/50 border-rose-100 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="declineReason"
                        checked={declineReason === reason}
                        onChange={() => setDeclineReason(reason)}
                        className="text-rose-600 focus:ring-rose-500"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}

                  {declineReason === 'Other' && (
                    <input
                      type="text"
                      placeholder="Please specify reason..."
                      value={customDeclineReason}
                      onChange={(e) => setCustomDeclineReason(e.target.value)}
                      className="w-full mt-2 px-3 py-2 text-xs bg-white border border-rose-200 rounded-xl focus:ring-2 focus:ring-rose-500"
                    />
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('review')}
                  disabled={isProcessing}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  {language === 'hi' ? 'पीछे जाएं' : 'Back'}
                </button>

                <button
                  type="button"
                  onClick={handleConfirmDecline}
                  disabled={isProcessing}
                  className="flex-1 py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isProcessing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-rose-200" />
                  )}
                  <span>
                    {language === 'hi' ? 'अस्वीकार करें एवं अगले कारीगर को ट्रांसफर करें' : 'Decline & Auto-Forward to Next Artisan'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 p-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-teal-700" /> Nviel Artisan Protection Protocol
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 font-medium cursor-pointer"
          >
            {language === 'hi' ? 'बंद करें' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
