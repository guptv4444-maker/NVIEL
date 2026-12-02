import React from 'react';
import { Globe } from 'lucide-react';
import { CURRENCIES, SupportedCurrency, useCurrency } from '../utils/CurrencyContext';
import { useLanguage } from '../utils/LanguageContext';

interface CurrencySelectorInlineProps {
  compact?: boolean;
  className?: string;
}

export const CurrencySelectorInline: React.FC<CurrencySelectorInlineProps> = ({
  compact = false,
  className = ''
}) => {
  const { language } = useLanguage();
  const { currency, autoCurrency, isAutoDetected, setCurrency, resetToAutoCurrency } = useCurrency();
  const isHi = language === 'hi';

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'AUTO') {
      resetToAutoCurrency();
    } else {
      setCurrency(val as SupportedCurrency);
    }
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      {!compact && (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
          <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-cyan-400 shrink-0" />
          <span>{isHi ? 'मुद्रा:' : 'Currency:'}</span>
        </span>
      )}
      <select
        aria-label={isHi ? 'भुगतान मुद्रा चुनें' : 'Select payment display currency'}
        value={isAutoDetected ? 'AUTO' : currency}
        onChange={handleChange}
        className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#091224] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500/40"
      >
        <option value="AUTO">
          {isHi ? `ऑटो (${CURRENCIES[autoCurrency].code} ${CURRENCIES[autoCurrency].symbol})` : `Auto (${CURRENCIES[autoCurrency].code} ${CURRENCIES[autoCurrency].symbol})`}
        </option>
        {(Object.keys(CURRENCIES) as SupportedCurrency[]).map((code) => (
          <option key={code} value={code}>
            {CURRENCIES[code].code} ({CURRENCIES[code].symbol})
          </option>
        ))}
      </select>
    </div>
  );
};
