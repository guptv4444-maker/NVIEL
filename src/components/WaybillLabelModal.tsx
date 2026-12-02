import React from 'react';
import { CustomRequest } from '../types';
import { appToast } from '../utils/appDialogs';
import {
  Printer,
  Copy,
  X,
  ShieldCheck,
  Plane,
  Truck,
  Zap,
  Package,
  AlertTriangle
} from 'lucide-react';

interface WaybillLabelModalProps {
  isOpen: boolean;
  request: CustomRequest;
  onClose: () => void;
}

function buildBarcodeBars(code: string): { x: number; w: number }[] {
  const input = (code || 'NVIEL-EXP-000000').toUpperCase();
  const bars: { x: number; w: number }[] = [];
  let cursor = 4;
  // Quiet start guard
  bars.push({ x: cursor, w: 2 }); cursor += 4;
  bars.push({ x: cursor, w: 1 }); cursor += 3;

  for (let i = 0; i < input.length; i++) {
    const charCode = input.charCodeAt(i);
    const w1 = ((charCode >> 0) & 3) + 1;
    const g1 = ((charCode >> 2) & 1) + 1;
    const w2 = ((charCode >> 3) & 2) + 1;
    const g2 = ((charCode >> 5) & 1) + 2;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + g1;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + g2;
  }

  // End guard
  bars.push({ x: cursor, w: 2 }); cursor += 4;
  bars.push({ x: cursor, w: 2 });
  return bars;
}

export const WaybillLabelModal: React.FC<WaybillLabelModalProps> = ({
  isOpen,
  request,
  onClose
}) => {
  if (!isOpen || !request.deliveryLogistics) return null;

  const logistics = request.deliveryLogistics;
  const selectedBid = request.bids.find((b) => b.id === request.selectedBidId) || request.bids[0];
  const awb = logistics.trackingNumber || 'NVL-EXP-000000';
  const bars = buildBarcodeBars(awb);
  const totalWidth = (bars[bars.length - 1]?.x || 220) + 8;

  const handleCopyAwb = async () => {
    try {
      await navigator.clipboard.writeText(awb);
      appToast.success(`Waybill AWB ${awb} copied.`);
    } catch {
      appToast.info(`AWB: ${awb}`);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:bg-white print:p-0 print:static">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden print:shadow-none print:border-slate-400 print:rounded-none print:text-black">
        {/* Top Modal Controls (hidden in print) */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 print:hidden">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              NVIEL Airway Bill & Dispatch Label
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAwb}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy AWB</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-teal-900 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Label</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close waybill"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Shipping Label Sheet */}
        <div className="p-5 sm:p-6 space-y-4 bg-white text-slate-950 print:p-4">
          {/* Carrier Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
            <div>
              <div className="text-xs font-black tracking-[0.2em] uppercase text-slate-500">
                NVIEL GLOBAL FULFILLMENT
              </div>
              <div className="text-xl font-black tracking-tight text-slate-950 mt-0.5 flex items-center gap-2">
                <span>{logistics.partner}</span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 border border-slate-900 rounded">
                  {logistics.mode === 'same_day_hyperlocal'
                    ? 'SAME-DAY'
                    : logistics.mode === 'international_express'
                    ? 'INTL AIR'
                    : 'EXPRESS AIR'}
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                {logistics.serviceLevel || 'Insured Door-to-Door Courier'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-slate-500">Shipment ID</div>
              <div className="font-mono text-xs font-bold tabular-nums">
                {logistics.shipmentId || `SHP-${request.id.slice(-6).toUpperCase()}`}
              </div>
              <div className="text-[11px] font-semibold text-slate-700 mt-1 flex items-center justify-end gap-1">
                {logistics.mode === 'same_day_hyperlocal' ? (
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                ) : logistics.mode === 'international_express' ? (
                  <Plane className="w-3.5 h-3.5 text-indigo-600" />
                ) : (
                  <Truck className="w-3.5 h-3.5 text-teal-700" />
                )}
                <span>{logistics.estimatedDeliveryTime}</span>
              </div>
            </div>
          </div>

          {/* Crisp Deterministic Vector Barcode */}
          <div className="border border-slate-300 rounded-xl p-3 bg-slate-50 flex flex-col items-center">
            <svg
              viewBox={`0 0 ${totalWidth} 44`}
              className="w-full max-w-[340px] h-12"
              role="img"
              aria-label={`Barcode for AWB ${awb}`}
            >
              {bars.map((bar, idx) => (
                <rect
                  key={idx}
                  x={bar.x}
                  y={2}
                  width={bar.w}
                  height={40}
                  fill="#0f172a"
                />
              ))}
            </svg>
            <div className="font-mono text-sm font-black tracking-[0.18em] text-slate-950 mt-1 tabular-nums">
              {awb}
            </div>
          </div>

          {/* Origin & Destination Block */}
          <div className="grid grid-cols-2 border border-slate-900 rounded-xl overflow-hidden text-xs">
            <div className="p-3 border-r border-slate-900 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Origin (Creator Studio)
              </div>
              <div className="font-bold text-slate-950">
                {selectedBid?.businessName || selectedBid?.creatorName || 'Verified Creator Studio'}
              </div>
              <div className="text-slate-700">{logistics.senderCity || selectedBid?.creatorCity || 'India'}</div>
              {logistics.hubName && (
                <div className="text-[10px] text-slate-500 pt-1">Hub: {logistics.hubName}</div>
              )}
            </div>
            <div className="p-3 space-y-1 bg-slate-50">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Destination (Recipient)
              </div>
              <div className="font-bold text-slate-950">{request.customerName}</div>
              <div className="text-slate-700">
                {logistics.recipientCity || request.customerCity}
                {request.customerState ? `, ${request.customerState}` : ''}
              </div>
              <div className="text-[10px] font-mono font-bold text-slate-600 pt-1">
                Order #{request.id.slice(-8).toUpperCase()}
              </div>
            </div>
          </div>

          {/* Package Specs & Partner Telemetry */}
          <div className="grid grid-cols-3 gap-2 text-xs border border-slate-200 rounded-xl p-3 bg-slate-50">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Weight</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {logistics.packageWeightKg || 1.2} kg
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Dimensions</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {logistics.packageDimensions || '30 × 22 × 14 cm'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Partner Fleet</span>
              <span className="font-mono font-bold text-slate-900">
                {logistics.vehicleNumber || logistics.partner}
              </span>
            </div>
          </div>

          {/* Handling & Verification Footer */}
          <div className="flex items-center justify-between gap-3 pt-1 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              {logistics.fragileHandling !== false && (
                <>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>HANDCRAFTED · FRAGILE HANDLE WITH CARE</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1 text-emerald-700 font-bold shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>OTP Custody Insured</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
