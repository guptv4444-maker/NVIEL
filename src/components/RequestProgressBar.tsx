import React from 'react';
import { CustomRequest, OrderStatus } from '../types';
import { getDeliveryStatusMeta } from '../utils/logisticsDispatcher';
import {
  Clock,
  Wrench,
  Truck,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

interface RequestProgressBarProps {
  request: CustomRequest;
  variant?: 'card' | 'detailed';
}

export type StepInfo = {
  key: OrderStatus;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  stepIndex: number; // 1, 2, 3, 4
};

export const STEPS: StepInfo[] = [
  {
    key: 'open',
    label: 'Open for Bids',
    shortLabel: 'Open',
    description: 'Receiving creator proposals',
    icon: Clock,
    stepIndex: 1
  },
  {
    key: 'in_production',
    label: 'In Production',
    shortLabel: 'Crafting',
    description: 'Creator crafting custom item',
    icon: Wrench,
    stepIndex: 2
  },
  {
    key: 'shipped',
    label: 'In Delivery',
    shortLabel: 'Delivery',
    description: 'Pickup & courier transit',
    icon: Truck,
    stepIndex: 3
  },
  {
    key: 'completed',
    label: 'Delivered',
    shortLabel: 'Delivered',
    description: 'Delivered & payout released',
    icon: CheckCircle2,
    stepIndex: 4
  }
];

export function calculateProgressStage(request: CustomRequest): {
  currentStep: number; // 1, 2, 3, or 4
  percentage: number;
  activeStepInfo: StepInfo;
  isShipped: boolean;
  deliverySubLabel?: string;
} {
  const status = request.status;
  const logistics = request.deliveryLogistics;
  const notesText = (request.progressUpdates || [])
    .map((u) => u.note.toLowerCase())
    .join(' ');

  const hasShipKeyword =
    notesText.includes('ship') ||
    notesText.includes('dispatch') ||
    notesText.includes('courier') ||
    notesText.includes('tracking') ||
    notesText.includes('bluedart') ||
    notesText.includes('transit');

  if (status === 'completed' || logistics?.currentStatus === 'delivered') {
    return {
      currentStep: 4,
      percentage: 100,
      activeStepInfo: STEPS[3],
      isShipped: true,
      deliverySubLabel: logistics?.partner
        ? `Delivered via ${logistics.partner}`
        : 'Delivered & Verified'
    };
  }

  if (status === 'shipped' || Boolean(logistics) || (status === 'in_production' && hasShipKeyword)) {
    const meta = getDeliveryStatusMeta(logistics?.currentStatus);
    // Map logistics progress (12..88) cleanly into 56..94 overall order bar percentage
    const pct = logistics
      ? Math.min(95, Math.max(58, Math.round(52 + meta.progressPercent * 0.44)))
      : 72;
    return {
      currentStep: 3,
      percentage: pct,
      activeStepInfo: {
        ...STEPS[2],
        label: logistics ? meta.labelEn : 'In Delivery',
        description: logistics ? meta.descriptionEn : STEPS[2].description
      },
      isShipped: true,
      deliverySubLabel: logistics?.partner
        ? `${meta.shortLabelEn} · ${logistics.partner}`
        : meta.shortLabelEn
    };
  }

  if (status === 'in_production' || status === 'payment_held' || status === 'bid_accepted') {
    return {
      currentStep: 2,
      percentage: 45,
      activeStepInfo: STEPS[1],
      isShipped: false
    };
  }

  return {
    currentStep: 1,
    percentage: 20,
    activeStepInfo: STEPS[0],
    isShipped: false
  };
}

export const RequestProgressBar: React.FC<RequestProgressBarProps> = ({
  request,
  variant = 'card'
}) => {
  const { currentStep, percentage, activeStepInfo, deliverySubLabel } = calculateProgressStage(request);

  if (variant === 'card') {
    return (
      <div className="space-y-1.5 w-full">
        {/* Progress header label */}
        <div className="flex items-center justify-between text-[11px] gap-2">
          <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 min-w-0 truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                currentStep === 4
                  ? 'bg-emerald-600'
                  : currentStep === 3
                  ? 'bg-teal-600 dark:bg-cyan-400'
                  : currentStep === 2
                  ? 'bg-amber-500'
                  : 'bg-orange-500'
              }`}
            />
            <span className="truncate">{deliverySubLabel || activeStepInfo.label}</span>
          </span>
          <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {currentStep}/4 · {percentage}%
          </span>
        </div>

        {/* Multi-step progress track */}
        <div className="relative w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              currentStep === 4
                ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500'
                : currentStep === 3
                ? 'bg-gradient-to-r from-amber-500 via-teal-600 to-cyan-500'
                : currentStep === 2
                ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                : 'bg-amber-500'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>

        {/* 4 Step Labels */}
        <div className="grid grid-cols-4 gap-1 pt-0.5">
          {STEPS.map((step) => {
            const isDone = step.stepIndex <= currentStep;
            const isCurrent = step.stepIndex === currentStep;
            return (
              <div key={step.key} className="flex flex-col items-center">
                <span
                  className={`text-[9px] font-semibold line-clamp-1 ${
                    isCurrent
                      ? 'text-teal-950 dark:text-amber-300 font-bold'
                      : isDone
                      ? 'text-slate-600 dark:text-slate-400'
                      : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {step.shortLabel}
                </span>
              </div>
            );
          })}
        </div>

        {/* Latest Progress Note snippet if available */}
        {request.progressUpdates && request.progressUpdates.length > 0 && (
          <div className="bg-slate-50 dark:bg-slate-900/70 p-2 rounded-xl border border-slate-200/70 dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-300 line-clamp-1 mt-1 flex items-center gap-1.5">
            <span className="font-bold text-amber-700 dark:text-amber-400 shrink-0">Update:</span>
            <span className="truncate">{request.progressUpdates[0].note}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-teal-950 text-white rounded-2xl p-5 space-y-4 border border-slate-800 shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Order Fulfillment Tracker
          </h4>
        </div>
        <span className="text-xs font-mono font-bold text-amber-400 tabular-nums">
          Stage {currentStep}/4 · {activeStepInfo.label}
        </span>
      </div>

      {/* Stepper Graphic */}
      <div className="relative pt-2 pb-1">
        <div className="absolute top-6 left-8 right-8 h-1 bg-slate-800 rounded-full z-0">
          <div
            className="h-full bg-gradient-to-r from-amber-500 via-teal-400 to-emerald-400 rounded-full transition-all duration-700"
            style={{
              width: `${
                currentStep === 1
                  ? 0
                  : currentStep === 2
                  ? 33.3
                  : currentStep === 3
                  ? 66.6
                  : 100
              }%`
            }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-4 gap-2 text-center">
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isPassed = step.stepIndex < currentStep;
            const isCurrent = step.stepIndex === currentStep;

            return (
              <div key={step.key} className="flex flex-col items-center space-y-1.5">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                    isPassed
                      ? 'bg-emerald-500 text-teal-950 font-bold ring-4 ring-emerald-500/20'
                      : isCurrent
                      ? 'bg-amber-400 text-teal-950 font-black ring-4 ring-amber-400/30 shadow-lg'
                      : 'bg-slate-800 text-slate-500 border border-slate-700'
                  }`}
                >
                  {isPassed ? (
                    <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                  ) : (
                    <Icon className="w-4 h-4" />
                  )}
                </div>

                <div>
                  <span
                    className={`block text-xs font-bold ${
                      isCurrent
                        ? 'text-amber-400'
                        : isPassed
                        ? 'text-emerald-300'
                        : 'text-slate-500'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="hidden sm:block text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                    {step.description}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Stage Status Banner */}
      <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 text-xs flex items-start space-x-2.5">
        <activeStepInfo.icon className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-white block">
            {deliverySubLabel || activeStepInfo.label}
          </span>
          <p className="text-slate-300 text-[11px] leading-relaxed">
            {activeStepInfo.description}
          </p>
        </div>
      </div>
    </div>
  );
};
