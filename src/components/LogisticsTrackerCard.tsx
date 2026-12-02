import React, { useState, useEffect } from 'react';
import {
  CustomRequest,
  UserRole,
  DeliveryPartnerProfile,
  DeliveryLifecycleStatus
} from '../types';
import { useLanguage } from '../utils/LanguageContext';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { appToast } from '../utils/appDialogs';
import {
  calculateLogisticsEstimate,
  DEFAULT_LOCAL_PARTNER_CATALOG,
  DELIVERY_STAGE_STEPS,
  getDeliveryStatusMeta
} from '../utils/logisticsDispatcher';
import {
  fetchDeliveryPartners,
  bookLogisticsShipment,
  advanceLogisticsShipment
} from '../lib/firestoreRequests';
import { WaybillLabelModal } from './WaybillLabelModal';
import {
  Truck,
  Zap,
  Package,
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Navigation,
  Phone,
  FileText,
  Copy,
  Star,
  Plane,
  KeyRound,
  AlertCircle,
  Loader2
} from 'lucide-react';

interface LogisticsTrackerCardProps {
  request: CustomRequest;
  userRole: UserRole;
  onDispatchOrder?: (requestId: string, logisticsData: NonNullable<CustomRequest['deliveryLogistics']>) => void;
  onConfirmDelivery?: (requestId: string) => void;
  onRequestUpdated?: (updatedRequest: CustomRequest) => void;
}

export const LogisticsTrackerCard: React.FC<LogisticsTrackerCardProps> = ({
  request,
  userRole,
  onDispatchOrder,
  onConfirmDelivery,
  onRequestUpdated
}) => {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const selectedBid = request.bids.find((b) => b.id === request.selectedBidId) || request.bids[0];
  const creatorCity = selectedBid?.creatorCity || request.deliveryLogistics?.senderCity || '';
  const customerCity = request.customerCity || request.deliveryLogistics?.recipientCity || '';

  const [weightKg, setWeightKg] = useState<number>(request.deliveryLogistics?.packageWeightKg || 1.2);
  const [fragileHandling, setFragileHandling] = useState<boolean>(true);
  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>(() =>
    DEFAULT_LOCAL_PARTNER_CATALOG(creatorCity, customerCity, request.category, 1.2).partners
  );
  const [selectedPartner, setSelectedPartner] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [pickupPinInput, setPickupPinInput] = useState('');
  const [transitHubNote, setTransitHubNote] = useState('');
  const [deliveryOtpInput, setDeliveryOtpInput] = useState('');
  const [isWaybillOpen, setIsWaybillOpen] = useState(false);

  const estimate = calculateLogisticsEstimate(creatorCity, customerCity, request.category);
  const logistics = request.deliveryLogistics;
  const stageMeta = getDeliveryStatusMeta(logistics?.currentStatus);

  useEffect(() => {
    if (logistics) return;
    let active = true;
    const localCatalog = DEFAULT_LOCAL_PARTNER_CATALOG(creatorCity, customerCity, request.category, weightKg);
    setPartners(localCatalog.partners);
    if (!selectedPartner && localCatalog.partners[0]) {
      setSelectedPartner(localCatalog.partners[0].name);
    }

    fetchDeliveryPartners({
      senderCity: creatorCity,
      recipientCity: customerCity,
      category: request.category,
      weightKg
    }).then((res) => {
      if (!active || !res?.partners?.length) return;
      setPartners(res.partners);
      if (!selectedPartner) {
        setSelectedPartner(res.partners[0].name);
      }
    });

    return () => {
      active = false;
    };
  }, [creatorCity, customerCity, request.category, weightKg, Boolean(logistics)]);

  const handleBookPickup = async () => {
    triggerHaptic('heavy');
    setIsDispatching(true);
    try {
      const chosenPartner = selectedPartner || partners[0]?.name || estimate.partner;
      const res = await bookLogisticsShipment({
        requestId: request.id,
        partner: chosenPartner,
        senderCity: creatorCity,
        recipientCity: customerCity,
        packageWeightKg: weightKg,
        fragileHandling
      });

      if (res.success && res.request?.deliveryLogistics) {
        appToast.success(
          isHi
            ? `${chosenPartner} पिकअप बुक हो गया! AWB: ${res.request.deliveryLogistics.trackingNumber}`
            : `Pickup booked with ${chosenPartner} · AWB ${res.request.deliveryLogistics.trackingNumber}`
        );
        if (onRequestUpdated) onRequestUpdated(res.request);
        if (onDispatchOrder) onDispatchOrder(request.id, res.request.deliveryLogistics);
      } else {
        appToast.error(res.error || 'Could not book courier pickup.');
      }
    } finally {
      setIsDispatching(false);
    }
  };

  const handleAdvanceStage = async (
    nextStatus: DeliveryLifecycleStatus,
    extra?: { otp?: string; note?: string; location?: string }
  ) => {
    triggerHaptic('medium');
    setIsAdvancing(true);
    try {
      const res = await advanceLogisticsShipment(request.id, {
        status: nextStatus,
        otp: extra?.otp,
        note: extra?.note,
        location: extra?.location
      });
      if (!res.success) {
        appToast.error(res.error || 'Unable to update delivery milestone.');
        return;
      }
      appToast.success(
        isHi
          ? `डिलीवरी स्थिति अपडेट हुई: ${getDeliveryStatusMeta(nextStatus).labelHi}`
          : `Delivery updated: ${getDeliveryStatusMeta(nextStatus).labelEn}`
      );
      setPickupPinInput('');
      setTransitHubNote('');
      setDeliveryOtpInput('');
      if (res.request && onRequestUpdated) {
        onRequestUpdated(res.request);
      }
      if (nextStatus === 'delivered' && onConfirmDelivery) {
        onConfirmDelivery(request.id);
      }
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleCopyTracking = async (awb: string) => {
    try {
      await navigator.clipboard.writeText(awb);
      appToast.success(`Copied AWB ${awb}`);
    } catch {
      appToast.info(`AWB: ${awb}`);
    }
  };

  const formatCheckpointTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const currentMode = logistics?.mode || estimate.mode;
  const routeBadgeText =
    currentMode === 'international_express'
      ? isHi ? 'इंटरनेशनल एयर एक्सप्रेस' : 'International Express Air'
      : currentMode === 'same_day_hyperlocal'
      ? isHi ? 'उसी दिन हाइपरलोकल कूरियर' : 'Same-Day Hyperlocal Direct'
      : isHi ? 'पैन-इंडिया एक्सप्रेस कूरियर' : 'Pan-India Express Parcel';

  return (
    <>
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
        {/* HEADER */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-900 dark:bg-slate-800 text-amber-400 flex items-center justify-center shrink-0 border border-teal-800 dark:border-slate-700">
              {currentMode === 'same_day_hyperlocal' ? (
                <Zap className="w-5 h-5" />
              ) : currentMode === 'international_express' ? (
                <Plane className="w-5 h-5" />
              ) : (
                <Truck className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-amber-400">
                <span>{routeBadgeText}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                  {creatorCity || 'Studio'} → {customerCity || 'Destination'}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5">
                {logistics
                  ? (isHi ? stageMeta.labelHi : stageMeta.labelEn)
                  : (isHi ? 'पिकअप एवं डिलीवरी पार्टनर बुकिंग' : 'Pickup & Delivery Partner Dispatch')}
              </h3>
            </div>
          </div>

          {logistics?.trackingNumber && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyTracking(logistics.trackingNumber)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 tabular-nums cursor-pointer"
                title="Copy Airway Bill"
              >
                <span>{logistics.trackingNumber}</span>
                <Copy className="w-3 h-3 text-slate-500" />
              </button>
              <button
                type="button"
                onClick={() => setIsWaybillOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-teal-900 hover:bg-teal-800 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-amber-400" />
                <span>{isHi ? 'वेबिल' : 'Waybill'}</span>
              </button>
            </div>
          )}
        </div>

        {/* POST-BOOKING LIVE TRACKER */}
        {logistics ? (
          <div className="space-y-4">
            {/* 6-STAGE VISUAL DELIVERY STEPPER */}
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {isHi ? stageMeta.descriptionHi : stageMeta.descriptionEn}
                </span>
                <span className="font-mono font-bold tabular-nums text-teal-800 dark:text-amber-400 shrink-0 ml-2">
                  {stageMeta.progressPercent}%
                </span>
              </div>

              {/* Clean Progress Track */}
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-teal-600 to-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${stageMeta.progressPercent}%` }}
                />
              </div>

              {/* 6 Milestone Nodes */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                {DELIVERY_STAGE_STEPS.map((step, idx) => {
                  const isDone = idx < stageMeta.stepIndex || logistics.currentStatus === 'delivered';
                  const isCurrent = idx === stageMeta.stepIndex && logistics.currentStatus !== 'delivered';
                  return (
                    <div
                      key={step.key}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        isCurrent
                          ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600'
                          : isDone
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-mono font-bold tabular-nums ${
                          isCurrent
                            ? 'text-amber-700 dark:text-amber-300'
                            : isDone
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}>
                          0{idx + 1}
                        </span>
                        {isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : isCurrent ? (
                          <Navigation className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        ) : null}
                      </div>
                      <div className={`text-[11px] font-semibold mt-1 leading-tight ${
                        isCurrent || isDone ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                      }`}>
                        {isHi ? step.shortHi : step.shortEn}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ASSIGNED DELIVERY PARTNER + ETA GRID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {isHi ? 'डिलीवरी पार्टनर एवं वाहन' : 'Assigned Delivery Partner'}
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {logistics.partner}
                  </span>
                  {logistics.riderRating && (
                    <span className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-0.5 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      {logistics.riderRating.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                  {logistics.riderName || `${logistics.partner} Express Captain`}
                  {logistics.vehicleNumber ? ` · ${logistics.vehicleNumber}` : ''}
                </div>
                {logistics.hubName && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0 text-teal-600 dark:text-amber-400" />
                    <span className="truncate">{logistics.hubName}</span>
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {isHi ? 'अनुमानित आगमन और विवरण' : 'Delivery Schedule & Telemetry'}
                </span>
                <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {logistics.deliveredAt
                    ? `Delivered · ${formatCheckpointTime(logistics.deliveredAt)}`
                    : logistics.estimatedDeliveryTime}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {logistics.pickupScheduledAt || logistics.dispatchedAt}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {logistics.packageWeightKg || 1.2} kg · {logistics.packageDimensions || '30 × 22 × 14 cm'}
                </div>
              </div>
            </div>

            {/* LIVE LOCATION + CALL CAPTAIN BAR */}
            {(logistics.liveLocation?.address || logistics.riderPhone) && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-teal-950 text-white border border-teal-800">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Navigation className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-medium truncate">
                    {logistics.liveLocation?.address || `In transit via ${logistics.partner}`}
                  </span>
                </div>
                {logistics.riderPhone && (
                  <a
                    href={`tel:${logistics.riderPhone}`}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{isHi ? 'पार्टनर कॉल करें' : 'Call Partner'}</span>
                  </a>
                )}
              </div>
            )}

            {/* SECURITY OTPS (CREATOR PICKUP PIN vs CUSTOMER DELIVERY OTP) */}
            {userRole === 'creator' && logistics.pickupOtp && !logistics.pickupVerified && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                    <span>{isHi ? 'क्रिएटर पिकअप हैंड-ऑफ पिन' : 'Creator Pickup Verification PIN'}</span>
                  </div>
                  <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                    {isHi
                      ? 'पार्सल सौंपते समय डिलीवरी पार्टनर के साथ यह 4-अंकीय पिन सत्यापित करें।'
                      : 'Verify this 4-digit PIN with your pickup partner when handing over the sealed parcel.'}
                  </p>
                </div>
                <div className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-teal-950 font-mono text-base font-black tracking-[0.2em] tabular-nums">
                  {logistics.pickupOtp}
                </div>
              </div>
            )}

            {userRole === 'customer' && logistics.otpForDelivery && logistics.currentStatus !== 'delivered' && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    <span>{isHi ? 'सुरक्षित डिलीवरी ओटीपी' : 'Doorstep Delivery Hand-Off OTP'}</span>
                  </div>
                  <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                    {isHi
                      ? 'पार्सल प्राप्त करते समय ही डिलीवरी पार्टनर को यह 4-अंकीय कोड बताएं।'
                      : 'Share this 4-digit code with your delivery partner only after receiving your parcel.'}
                  </p>
                </div>
                <div className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-teal-950 font-mono text-base font-black tracking-[0.2em] tabular-nums">
                  {logistics.otpForDelivery}
                </div>
              </div>
            )}

            {/* CREATOR PICKUP & DISPATCH OPERATIONS BAR */}
            {userRole === 'creator' && logistics.currentStatus !== 'delivered' && request.status !== 'completed' && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {isHi ? 'पिकअप एवं ट्रांज़िट संचालन' : 'Studio Pickup & Courier Handoff'}
                </div>

                {(logistics.currentStatus === 'pickup_scheduled' || logistics.currentStatus === 'partner_assigned' || logistics.currentStatus === 'dispatched') && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isAdvancing}
                      onClick={() => handleAdvanceStage('en_route_pickup')}
                      className="px-3.5 py-2 rounded-lg bg-teal-900 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                    >
                      {isAdvancing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5 text-amber-400" />}
                      <span>{isHi ? 'पार्टनर पिकअप के लिए रवाना' : 'Confirm Partner En Route to Studio'}</span>
                    </button>
                  </div>
                )}

                {logistics.currentStatus === 'en_route_pickup' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pickupPinInput}
                      onChange={(e) => setPickupPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={logistics.pickupOtp ? `Enter Pickup PIN (${logistics.pickupOtp})` : '4-digit Pickup PIN'}
                      className="w-48 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold tabular-nums outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      disabled={isAdvancing || pickupPinInput.length !== 4}
                      onClick={() => handleAdvanceStage('picked_up', { otp: pickupPinInput })}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-teal-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isHi ? 'पिकअप सत्यापित करें' : 'Verify Pickup Hand-Off'}
                    </button>
                  </div>
                )}

                {logistics.currentStatus === 'picked_up' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={transitHubNote}
                      onChange={(e) => setTransitHubNote(e.target.value)}
                      placeholder="Optional hub note (e.g. Dispatched from Mumbai Air Hub)"
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={isAdvancing}
                      onClick={() => handleAdvanceStage('in_transit', { note: transitHubNote || undefined })}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isHi ? 'हब ट्रांज़िट लॉग करें' : 'Log Hub Transit Scan'}
                    </button>
                  </div>
                )}

                {logistics.currentStatus === 'in_transit' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isAdvancing}
                      onClick={() => handleAdvanceStage('out_for_delivery')}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isHi ? 'डिलीवरी हेतु रवाना चिह्नित करें' : 'Mark Out for Final Delivery'}
                    </button>
                  </div>
                )}

                {(logistics.currentStatus === 'out_for_delivery' || logistics.currentStatus === 'delivery_attempted') && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {isHi
                        ? 'डिलीवरी पार्टनर ग्राहक के पते पर पहुँच रहा है। ग्राहक पुष्टि करते ही एस्क्रो भुगतान जारी होगा।'
                        : 'Courier is en route to the customer doorstep. Customer confirmation releases your escrow payout.'}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* CHRONOLOGICAL CHECKPOINT HISTORY */}
            {Array.isArray(logistics.checkpoints) && logistics.checkpoints.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isHi ? 'कूरियर स्कैन और ट्रांज़िट इतिहास' : 'Carrier Scan & Checkpoint Log'}
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/70 dark:bg-slate-950/40">
                  {logistics.checkpoints.map((cp, i) => (
                    <div key={cp.id || i} className="p-3 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${i === 0 ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'}`} />
                          <span>{cp.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-3.5">
                          {cp.description}
                        </p>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 pl-3.5 font-medium">
                          {cp.location} · {cp.actorName}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                        {formatCheckpointTime(cp.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* PRE-BOOKING: CARRIER PARTNER PICKER & BOOKING FLOW */
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {estimate.isInternational
                    ? (isHi ? 'अंतर्राष्ट्रीय एयर एक्सप्रेस नेटवर्क' : 'International Express Air Network')
                    : estimate.isSameCity
                    ? (isHi ? 'उसी दिन हाइपरलोकल पिकअप और डिलीवरी' : 'Same-Day Hyperlocal Studio Pickup & Delivery')
                    : (isHi ? 'पैन-इंडिया डोरस्टेप पिकअप और कूरियर' : 'Pan-India Doorstep Pickup & Courier')}
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {estimate.estimatedHoursOrDays}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {estimate.isSameCity
                  ? (isHi
                      ? `${creatorCity} और ${customerCity} एक ही मेट्रो क्षेत्र में हैं — सत्यापित हाइपरलोकल पार्टनर आज ही स्टूडियो से पिकअप कर सीधे ग्राहक को पहुंचाएगा।`
                      : `Creator (${creatorCity}) and customer (${customerCity}) share a metro corridor. Book a verified hyperlocal captain for direct same-day pickup and OTP doorstep delivery.`)
                  : (isHi
                      ? `${creatorCity} स्टूडियो से पिकअप कर ${customerCity} ग्राहक तक लाइव हब स्कैनिंग व डिलीवरी OTP के साथ सुरक्षित कूरियर भेजा जाएगा।`
                      : `Automated workshop pickup from ${creatorCity} with live sorting-hub scans, airway bill generation, and OTP-verified delivery to ${customerCity}.`)}
              </p>
            </div>

            {userRole === 'creator' && ['in_production', 'payment_held', 'bid_accepted'].includes(request.status) && (
              <div className="space-y-3 pt-1">
                {/* Weight & Fragile Controls */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {isHi ? 'पार्सल वजन (किग्रा)' : 'Parcel Weight (kg)'}
                    </label>
                    <input
                      type="number"
                      min={0.2}
                      max={50}
                      step={0.2}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Math.max(0.2, Math.min(50, Number(e.target.value) || 1)))}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold tabular-nums outline-none"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 cursor-pointer">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {isHi ? 'नाज़ुक पैकेज' : 'Fragile Care'}
                      </span>
                      <input
                        type="checkbox"
                        checked={fragileHandling}
                        onChange={(e) => setFragileHandling(e.target.checked)}
                        className="accent-amber-500 w-4 h-4"
                      />
                    </label>
                  </div>
                </div>

                {/* Partner Selector Cards */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {isHi ? 'डिलीवरी पार्टनर चुनें' : 'Select Verified Delivery Partner'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {partners.map((p) => {
                      const active = (selectedPartner || partners[0]?.name) === p.name;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPartner(p.name)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-500 dark:border-amber-500'
                              : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {p.displayName}
                            </span>
                            <span className="text-xs font-mono font-bold text-teal-800 dark:text-amber-400 tabular-nums">
                              ₹{p.baseCostRupees}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                            {p.etaLabel} · {p.rating.toFixed(1)}★ · {p.onTimePercent}% On-Time
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isDispatching}
                  onClick={handleBookPickup}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-teal-950 font-bold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isDispatching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isHi ? 'पिकअप पार्टनर बुक हो रहा है...' : 'Assigning Delivery Partner & Generating AWB...'}</span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-4 h-4" />
                      <span>
                        {isHi
                          ? `${selectedPartner || partners[0]?.name || estimate.partner} से पिकअप शेड्यूल करें`
                          : `Book Studio Pickup & Generate Waybill (${selectedPartner || partners[0]?.name || estimate.partner})`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <WaybillLabelModal
        isOpen={isWaybillOpen}
        request={request}
        onClose={() => setIsWaybillOpen(false)}
      />
    </>
  );
};
