import React, { useState } from 'react';
import { useLanguage } from '../utils/LanguageContext';
import { useCurrency } from '../utils/CurrencyContext';
import {
  Receipt,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Tag,
  Truck,
  Info
} from 'lucide-react';

interface PriceBreakdownCardProps {
  totalAmount: number;
  isSameCity?: boolean;
  quantity?: number;
  itemTitle?: string;
  creatorName?: string;
  paymentPlan?: 'full' | 'partial_50_50';
  depositAmount?: number;
  remainingAmount?: number;
  remainingPaid?: boolean;
}

export const PriceBreakdownCard: React.FC<PriceBreakdownCardProps> = ({
  totalAmount,
  isSameCity = true,
  quantity = 1,
  itemTitle,
  creatorName,
  paymentPlan,
  depositAmount,
  remainingAmount,
  remainingPaid
}) => {
  const { language } = useLanguage();
  const { formatPrice, isConverted } = useCurrency();
  const [isOpen, setIsOpen] = useState(true);

  // Itemized bill calculation: Price + 5% GST + ₹50 Flat Delivery Charge + ₹10 Customer Platform Fee
  const deliveryFee = 50; // Flat ₹50 delivery charge on every customer order
  const customerPlatformFee = 10; // Flat ₹10 customer platform fee on every order
  const netCraftAndGst = Math.max(0, totalAmount - deliveryFee - customerPlatformFee);
  const rawBase = Math.round(netCraftAndGst / 1.05); // Base Craft Price
  const gstAmount = netCraftAndGst - rawBase; // 5% GST

  const isPartial = paymentPlan === 'partial_50_50';
  const dep = depositAmount || Math.round(totalAmount * 0.5);
  const rem = remainingAmount !== undefined ? remainingAmount : (totalAmount - dep);

  return (
    <div className="bg-white dark:bg-[#0E1A38] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden">
      {/* Header with Toggle */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-4 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/60 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-all text-left cursor-pointer border-b border-slate-100 dark:border-slate-800"
      >
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 bg-amber-100 dark:bg-amber-950/60 rounded-lg text-amber-900 dark:text-amber-300 font-bold">
            <Receipt className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div>
            <h4 className="text-xs font-black text-teal-950 dark:text-white uppercase tracking-wide">
              {language === 'hi' ? 'मूल्य विवरण एवं बिल सारांश' : 'Price Details & Bill Breakdown'}
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
              {language === 'hi' ? '100% पारदर्शी जीएसटी एवं कारीगर बिल' : '100% Transparent GST & Artisan Invoice'}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-sm font-black text-teal-950 dark:text-amber-400 tabular-nums">{formatPrice(totalAmount)}</span>
          {isOpen ? <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-4 space-y-3 text-xs">
          {/* Base Craft Value */}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>{language === 'hi' ? `मूल कारीगरी मूल्य (${quantity} आइटम)` : `Base Craft Value (${quantity} Item)`}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">{formatPrice(rawBase)}</span>
          </div>

          {/* Applicable GST (5%) */}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1">
              <span>{language === 'hi' ? 'जीएसटी (5% हस्तशिल्प)' : 'Applicable GST (5% Handcraft)'}</span>
              <Info className="w-3 h-3 text-slate-400" />
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">{formatPrice(gstAmount)}</span>
          </div>

          {/* Doorstep Delivery Charge (₹50 Flat) */}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{language === 'hi' ? 'डोरस्टेप डिलीवरी शुल्क' : 'Doorstep Delivery Charge'}</span>
            </span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{formatPrice(deliveryFee)}</span>
          </div>

          {/* Customer Platform Fee (₹10 Flat) */}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{language === 'hi' ? 'ग्राहक प्लेटफ़ॉर्म शुल्क' : 'Customer Platform Fee'}</span>
            </span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{formatPrice(customerPlatformFee)}</span>
          </div>

          {/* Nviel Escrow Protection */}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{language === 'hi' ? 'न्वील 100% एस्क्रो सुरक्षा' : 'Nviel 100% Escrow Vault'}</span>
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold uppercase text-[11px] tabular-nums">
              {language === 'hi' ? `मुफ़्त (${formatPrice(0)})` : `FREE (${formatPrice(0)})`}
            </span>
          </div>

          {/* Total Amount & Payment Plan Split */}
          <div className="pt-2.5 border-t border-slate-200/90 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between font-black text-sm text-teal-950 dark:text-white">
              <span>{language === 'hi' ? 'कुल देय राशि:' : 'Total Amount Payable:'}</span>
              <span className="text-base text-amber-900 dark:text-amber-400 font-mono tabular-nums">{formatPrice(totalAmount)}</span>
            </div>
            {isConverted && (
              <div className="flex items-center justify-end text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                INR Settlement: ₹{totalAmount.toLocaleString('en-IN')}
              </div>
            )}

            {isPartial && (
              <div className="bg-amber-50/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 space-y-1 text-xs">
                <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 font-bold">
                  <span className="flex items-center gap-1">
                    <span>🟢 {language === 'hi' ? '50% टोकन अग्रिम (भुगतान संपन्न):' : '50% Advance Deposit (Paid):'}</span>
                  </span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{formatPrice(dep)}</span>
                </div>
                <div className="flex items-center justify-between text-amber-900 dark:text-amber-200 font-bold">
                  <span className="flex items-center gap-1">
                    <span>{remainingPaid ? '✅' : '⏳'} {language === 'hi' ? '50% शेष राशि (डिलीवरी पर Nviel ऑनलाइन):' : '50% Balance (Online via Nviel at Delivery):'}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded font-black ${remainingPaid ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-950'}`}>
                      {remainingPaid ? (language === 'hi' ? 'चुकता' : 'Settled') : (language === 'hi' ? 'डिलीवरी पर देय' : 'Due on Delivery')}
                    </span>
                  </span>
                  <span className="font-mono font-black text-amber-900 dark:text-amber-300 tabular-nums">{formatPrice(rem)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
