import React, { useState, useEffect } from 'react';
import { CustomRequest, UserRole } from '../types';
import { useBackButton } from '../utils/useBackButton';
import { useLanguage } from '../utils/LanguageContext';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { compressImageFile } from '../utils/imageCompressor';
import { getDeliveryStatusMeta } from '../utils/logisticsDispatcher';
import { advanceLogisticsShipment } from '../lib/firestoreRequests';
import { LogisticsTrackerCard } from './LogisticsTrackerCard';
import {
  Truck,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Camera,
  X,
  Sparkles,
  FileText,
  AlertTriangle
} from 'lucide-react';

interface OrderTrackingModalProps {
  request: CustomRequest;
  userRole: UserRole;
  onClose: () => void;
  onConfirmDelivery?: (requestId: string) => void;
  onDispatchOrder?: (requestId: string, logisticsData: NonNullable<CustomRequest['deliveryLogistics']>) => void;
  onAddProgressUpdate?: (requestId: string, note: string, photoUrl?: string) => void;
  onOpenInvoice?: (request: CustomRequest) => void;
  onOpenDispute?: (request: CustomRequest) => void;
}

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({
  request: initialRequest,
  userRole,
  onClose,
  onConfirmDelivery,
  onDispatchOrder,
  onAddProgressUpdate,
  onOpenInvoice,
  onOpenDispute
}) => {
  const { language } = useLanguage();
  const [liveRequest, setLiveRequest] = useState<CustomRequest>(initialRequest);

  useEffect(() => {
    setLiveRequest(initialRequest);
  }, [initialRequest]);

  const request = liveRequest;
  useBackButton(Boolean(request), onClose, 'orderTrackingModal');

  const swipeHandlers = useSwipeGesture({
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 45
  });

  const [newNote, setNewNote] = useState('');
  const [newPhoto, setNewPhoto] = useState('');
  const [deliveryConfirmationPhoto, setDeliveryConfirmationPhoto] = useState('');
  const [deliveryPhotoName, setDeliveryPhotoName] = useState('');
  const [deliveryOtpCode, setDeliveryOtpCode] = useState('');

  const handleDeliveryPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, {
          maxWidth: 1200,
          maxHeight: 1200,
          quality: 0.82,
          targetFormat: 'image/jpeg'
        });
        setDeliveryConfirmationPhoto(compressed.dataUrl);
        setDeliveryPhotoName(`${file.name} (-${compressed.compressionRatio}%)`);
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setDeliveryConfirmationPhoto(reader.result);
            setDeliveryPhotoName(file.name);
          }
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const selectedBid = request.bids.find((b) => b.id === request.selectedBidId) || request.bids[0];
  const logisticsMeta = getDeliveryStatusMeta(request.deliveryLogistics?.currentStatus);

  const getStepIndex = (status: CustomRequest['status']) => {
    switch (status) {
      case 'open':
        return 1;
      case 'bid_accepted':
        return 2;
      case 'payment_held':
        return 3;
      case 'in_production':
        return 4;
      case 'shipped':
        return 5;
      case 'completed':
        return 6;
      default:
        return 1;
    }
  };

  const currentStep = getStepIndex(request.status);

  const steps = [
    {
      title: language === 'hi' ? 'कस्टम ऑर्डर पोस्ट किया गया' : 'Custom Request Posted',
      desc: language === 'hi' ? 'आवश्यकता AI द्वारा विश्लेषित की गई' : 'Requirement specs finalized',
      date: request.createdAt,
      icon: Clock
    },
    {
      title: language === 'hi' ? 'स्थानीय कारीगरों को प्रेषित' : 'Creator Queue Matchmaking',
      desc: language === 'hi' ? `${request.customerCity} के कारीगरों को भेजा गया` : `Matched verified studios in ${request.customerCity}`,
      date: request.roundRobinDispatchInfo ? `${request.roundRobinDispatchInfo.totalCityCreatorsMatched} creators` : 'Matched',
      icon: Sparkles
    },
    {
      title: language === 'hi' ? 'कारीगर प्रपोजल स्वीकार किया' : 'Creator Proposal Accepted',
      desc: selectedBid ? `${selectedBid.creatorName} · ₹${selectedBid.priceQuote.toLocaleString('en-IN')}` : 'Awaiting selection',
      date: request.paidAt || 'Confirmed',
      icon: CheckCircle2
    },
    {
      title: language === 'hi' ? 'न्वील सुरक्षित एस्क्रो भुगतान' : 'Nviel Escrow Protection',
      desc: request.paidAmount ? `₹${request.paidAmount.toLocaleString('en-IN')} secured in escrow` : 'Funds held until delivery',
      date: request.paidAt || 'Secured',
      icon: ShieldCheck
    },
    {
      title: language === 'hi' ? 'स्टूडियो निर्माण एवं प्रगति अपडेट' : 'Studio Crafting & Milestones',
      desc: `${request.progressUpdates?.length || 0} milestone update(s) logged`,
      date: request.progressUpdates?.slice(-1)[0]?.date || 'In Progress',
      icon: Camera
    },
    {
      title: language === 'hi' ? 'पिकअप, कूरियर एवं डिलीवरी' : 'Pickup, Transit & Delivery',
      desc: request.deliveryLogistics
        ? `${request.deliveryLogistics.partner} · ${language === 'hi' ? logisticsMeta.labelHi : logisticsMeta.labelEn}`
        : request.status === 'completed'
        ? 'Order delivered & payout released'
        : 'Awaiting studio pickup booking',
      date: request.deliveryLogistics?.deliveredAt
        ? new Date(request.deliveryLogistics.deliveredAt).toLocaleDateString('en-IN')
        : request.payoutProcessedAt || 'Fulfillment Stage',
      icon: Truck
    }
  ];

  const handleSendUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote || !onAddProgressUpdate) return;
    onAddProgressUpdate(request.id, newNote, newPhoto || undefined);
    setNewNote('');
    setNewPhoto('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-teal-950/80 dark:bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto smooth-scroll">
      <div className="bg-white dark:bg-[#0D1730] text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 dark:border-cyan-500/30 overflow-hidden my-0 sm:my-6 max-h-[92dvh] sm:max-h-[88dvh] h-[92dvh] sm:h-auto flex flex-col">
        {/* Mobile Pull Handle */}
        <div
          {...swipeHandlers}
          className="sm:hidden bg-teal-900 dark:bg-[#091224] pt-3 pb-2 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none select-none border-b border-teal-800/40 dark:border-slate-800"
        >
          <div className="w-12 h-1.5 bg-amber-400/80 rounded-full" />
          <span className="text-[9px] text-amber-200/70 font-bold mt-1 uppercase tracking-wider">Swipe down to dismiss</span>
        </div>

        {/* Modal Header */}
        <div {...swipeHandlers} className="bg-teal-900 dark:bg-[#091224] text-white p-4 sm:p-5 flex items-start justify-between gap-3 shrink-0 border-b border-teal-800/60 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-amber-300">
              <span>{language === 'hi' ? 'लाइव ऑर्डर और डिलीवरी ट्रैकर' : 'Live Order & Delivery Tracker'}</span>
              {request.deliveryLogistics?.trackingNumber && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    AWB {request.deliveryLogistics.trackingNumber}
                  </span>
                </>
              )}
              {request.targetHourSlot && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-200">{request.targetHourSlot}</span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-1 truncate">{request.title}</h2>
            <p className="text-[11px] text-slate-300 mt-0.5 font-mono tabular-nums">
              #{request.id.slice(-8).toUpperCase()} · {request.customerName} ({request.customerCity})
              {request.requestedSize ? ` · ${request.requestedSize}` : ''}
              {request.requestedColor ? ` · ${request.requestedColor}` : ''}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer shrink-0"
            aria-label="Close tracker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 max-h-[80dvh] overflow-y-auto">
          {/* Smart Logistics Dispatch & Pickup-to-Delivery Tracker */}
          <LogisticsTrackerCard
            request={request}
            userRole={userRole}
            onDispatchOrder={onDispatchOrder}
            onConfirmDelivery={onConfirmDelivery}
            onRequestUpdated={(updated) => setLiveRequest(updated)}
          />

          {/* Fulfillment Milestone Pipeline */}
          <div className="bg-slate-50 dark:bg-slate-900/70 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <span>{language === 'hi' ? 'ऑर्डर पूर्ति पाइपलाइन' : 'Order Fulfillment Pipeline'}</span>
              <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                {language === 'hi' ? `चरण ${currentStep}/6` : `Step ${currentStep}/6`}
              </span>
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950/60 overflow-hidden">
              {steps.map((step, idx) => {
                const stepNum = idx + 1;
                const isPassed = stepNum <= currentStep;
                const StepIcon = step.icon;

                return (
                  <div key={idx} className="p-3 flex items-start gap-3">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                        isPassed
                          ? 'bg-amber-500 text-teal-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isPassed ? <StepIcon className="w-4 h-4" /> : stepNum}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={`text-xs font-bold ${isPassed ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                          {step.title}
                        </h4>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">{step.date}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Escrow Payment Security Card */}
          <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 rounded-2xl space-y-3 text-xs text-emerald-950 dark:text-emerald-100">
            <div className="flex items-start space-x-3">
              <ShieldCheck className="w-7 h-7 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold text-emerald-900 dark:text-emerald-200 block text-sm">
                  {language === 'hi' ? 'न्वील ऐप एस्क्रो सुरक्षा' : 'Nviel Escrow & 5% Protection'}
                </span>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300/90 leading-relaxed">
                  {language === 'hi'
                    ? `₹${(request.paidAmount || request.budgetMax).toLocaleString('en-IN')} का भुगतान न्वील ऐप एस्क्रो में सुरक्षित है। डिलीवरी पुष्टि पर 95% (₹${Math.round((request.paidAmount || request.budgetMax) * 0.95).toLocaleString('en-IN')}) कारीगर को जारी किया जाता है।`
                    : `₹${(request.paidAmount || request.budgetMax).toLocaleString('en-IN')} held in Nviel escrow. Delivery confirmation releases ₹${Math.round((request.paidAmount || request.budgetMax) * 0.95).toLocaleString('en-IN')} (95%) to the creator and records 5% commission (₹${Math.round((request.paidAmount || request.budgetMax) * 0.05).toLocaleString('en-IN')}).`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-emerald-200/80 dark:border-emerald-800/50 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenInvoice && onOpenInvoice(request)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-emerald-100/60 dark:hover:bg-slate-800 text-emerald-900 dark:text-emerald-200 font-bold text-[11px] rounded-xl border border-emerald-300 dark:border-emerald-800 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'टैक्स चालान डाउनलोड करें' : 'Download Tax Invoice'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDispute && onOpenDispute(request)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-400 font-bold text-[11px] rounded-xl border border-rose-200 dark:border-rose-900/60 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'ऑर्डर विवाद दर्ज करें' : 'File Order Dispute'}</span>
              </button>
            </div>
          </div>

          {/* Progress Update Photos & Notes Timeline */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-amber-500" />
              <span>{language === 'hi' ? `प्रगति तस्वीरें (${request.progressUpdates?.length || 0})` : `Craft & Dispatch Updates (${request.progressUpdates?.length || 0})`}</span>
            </h3>

            {request.progressUpdates && request.progressUpdates.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {request.progressUpdates.map((pu, idx) => (
                  <div key={idx} className="bg-slate-50 dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    {pu.photoUrl && (
                      <img
                        src={pu.photoUrl}
                        alt="Progress proof"
                        className="w-full h-36 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono font-bold text-amber-800 dark:text-amber-300">
                        {pu.date}
                      </span>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{pu.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 dark:bg-slate-900/70 p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500 dark:text-slate-400 text-xs">
                {language === 'hi' ? 'अभी तक कोई फोटो अपडेट पोस्ट नहीं किया गया है।' : 'No milestone updates posted yet.'}
              </div>
            )}
          </div>

          {/* Add Update Form for Creator Mode */}
          {userRole === 'creator' && request.status !== 'completed' && onAddProgressUpdate && (
            <form onSubmit={handleSendUpdate} className="bg-teal-950 text-white p-4 rounded-2xl border border-teal-800 space-y-3">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                <span>{language === 'hi' ? 'नई क्राफ्ट मील का पत्थर फोटो पोस्ट करें' : 'Post Craft Milestone Update'}</span>
              </h4>
              <textarea
                rows={2}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={language === 'hi' ? 'वर्तमान चरण का वर्णन करें...' : 'Describe current crafting or packaging milestone...'}
                className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white outline-none"
                required
              />
              <input
                type="url"
                value={newPhoto}
                onChange={(e) => setNewPhoto(e.target.value)}
                placeholder={language === 'hi' ? 'फोटो URL (वैकल्पिक)' : 'Optional photo URL (https://...)'}
                className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white outline-none"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-bold text-xs rounded-xl shadow-sm cursor-pointer"
              >
                {language === 'hi' ? '+ ग्राहक को अपडेट पोस्ट करें' : '+ Post Milestone Update to Customer'}
              </button>
            </form>
          )}

          {/* Confirm Delivery CTA for Customer Mode */}
          {userRole === 'customer' && (request.status === 'shipped' || request.status === 'in_production') && onConfirmDelivery && (
            <div className="bg-amber-50/80 dark:bg-amber-950/20 p-5 rounded-2xl text-slate-900 dark:text-slate-100 space-y-4 border border-amber-300 dark:border-amber-700/50">
              <div className="flex items-start space-x-3">
                <div className="p-2.5 bg-amber-500 rounded-xl text-teal-950 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    {language === 'hi' ? 'उत्पाद प्राप्ति और कारीगर भुगतान की पुष्टि करें' : 'Confirm Delivery Receipt & Release Payout'}
                  </h4>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug mt-0.5">
                    {language === 'hi'
                      ? `प्राप्त उत्पाद की फोटो अपलोड करें। पुष्टि करने पर ₹${Math.round((request.paidAmount || request.budgetMax) * 0.95).toLocaleString('en-IN')} कारीगर को जारी कर दिया जाएगा।`
                      : `Attach a photo of your delivered item to release ₹${Math.round((request.paidAmount || request.budgetMax) * 0.95).toLocaleString('en-IN')} (95%) to ${selectedBid?.creatorName || 'the creator'}.`}
                  </p>
                </div>
              </div>

              {/* Optional Delivery Hand-Off OTP input if shipment booked */}
              {request.deliveryLogistics?.otpForDelivery && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {language === 'hi' ? 'डिलीवरी OTP सत्यापन (वैकल्पिक):' : 'Delivery Hand-Off OTP (Optional verification):'}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={deliveryOtpCode}
                    onChange={(e) => setDeliveryOtpCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={request.deliveryLogistics.otpForDelivery}
                    className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold text-center tabular-nums outline-none"
                  />
                </div>
              )}

              <div className="space-y-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-amber-200 dark:border-slate-700">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  {language === 'hi' ? 'प्राप्त उत्पाद की तस्वीर संलग्न करें (आवश्यक)' : 'Attach Received Product Photo (Required)'}
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="cursor-pointer p-2.5 bg-teal-900 hover:bg-teal-800 text-amber-300 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 border border-teal-800 text-center">
                    <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{language === 'hi' ? 'कैमरा खोलें' : 'Open Camera'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleDeliveryPhotoUpload}
                      className="hidden"
                    />
                  </label>

                  <label className="cursor-pointer p-2.5 bg-amber-500 hover:bg-amber-400 text-teal-950 rounded-xl font-bold text-xs flex items-center justify-center space-x-2 border border-amber-400 text-center">
                    <Sparkles className="w-4 h-4 text-teal-950 shrink-0" />
                    <span>{language === 'hi' ? 'गैलरी से चुनें' : 'Phone Gallery'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDeliveryPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="url"
                  value={deliveryConfirmationPhoto.startsWith('data:') ? '' : deliveryConfirmationPhoto}
                  onChange={(e) => {
                    setDeliveryConfirmationPhoto(e.target.value);
                    setDeliveryPhotoName('');
                  }}
                  placeholder={language === 'hi' ? 'या फोटो लिंक पेस्ट करें...' : 'Or paste photo URL (optional)...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] outline-none bg-slate-50 dark:bg-slate-950"
                />

                {deliveryConfirmationPhoto && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>{language === 'hi' ? 'फोटो संलग्न' : 'Photo Proof Attached'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDeliveryConfirmationPhoto('');
                          setDeliveryPhotoName('');
                        }}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {language === 'hi' ? 'हटाएं' : 'Remove'}
                      </button>
                    </div>
                    {deliveryPhotoName && (
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium">{deliveryPhotoName}</p>
                    )}
                    <img
                      src={deliveryConfirmationPhoto}
                      alt="Delivery proof"
                      className="w-full h-40 object-cover rounded-lg border border-emerald-200 dark:border-emerald-800"
                    />
                  </div>
                )}
              </div>

              <button
                disabled={!deliveryConfirmationPhoto}
                onClick={async () => {
                  if (request.deliveryLogistics && request.deliveryLogistics.currentStatus !== 'delivered') {
                    await advanceLogisticsShipment(request.id, {
                      status: 'delivered',
                      otp: deliveryOtpCode || request.deliveryLogistics.otpForDelivery,
                      podReceiverName: request.customerName,
                      proofOfDeliveryPhoto: deliveryConfirmationPhoto
                    });
                  }
                  if (onAddProgressUpdate && deliveryConfirmationPhoto) {
                    onAddProgressUpdate(request.id, 'Customer uploaded delivery proof photo & confirmed order receipt.', deliveryConfirmationPhoto);
                  }
                  onConfirmDelivery(request.id);
                }}
                className={`w-full py-3.5 font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 ${
                  !deliveryConfirmationPhoto
                    ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {language === 'hi'
                    ? `डिलीवरी की पुष्टि करें और ₹${(request.paidAmount || request.budgetMax).toLocaleString('en-IN')} जारी करें`
                    : `Confirm Delivery & Release ₹${(request.paidAmount || request.budgetMax).toLocaleString('en-IN')} Payout`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
