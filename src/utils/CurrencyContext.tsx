import React, { createContext, useContext, useState, ReactNode } from 'react';

export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD';

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  label: string;
  locale: string;
  rateFromInr: number;
}

export const CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', label: 'INR (₹)', locale: 'en-IN', rateFromInr: 1 },
  USD: { code: 'USD', symbol: '$', label: 'USD ($)', locale: 'en-US', rateFromInr: 0.0118 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)', locale: 'en-IE', rateFromInr: 0.0110 },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)', locale: 'en-GB', rateFromInr: 0.0094 },
  AED: { code: 'AED', symbol: 'د.إ', label: 'AED (د.إ)', locale: 'en-AE', rateFromInr: 0.0433 },
  SGD: { code: 'SGD', symbol: 'S$', label: 'SGD (S$)', locale: 'en-SG', rateFromInr: 0.0158 }
};

const MANUAL_CURRENCY_STORAGE_KEY = 'nviel_currency_manual';

interface CurrencyContextType {
  currency: SupportedCurrency;
  autoCurrency: SupportedCurrency;
  isAutoDetected: boolean;
  currencyConfig: CurrencyConfig;
  setCurrency: (currency: SupportedCurrency) => void;
  resetToAutoCurrency: () => void;
  convertFromInr: (amountInInr: number) => number;
  formatPrice: (amountInInr: number, opts?: { decimals?: number; showOriginalInr?: boolean; compact?: boolean }) => string;
  isConverted: boolean;
}

export function detectLocaleCurrency(): SupportedCurrency {
  if (typeof window === 'undefined') return 'INR';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toLowerCase();
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || lang.endsWith('-in')) return 'INR';
    if (tz.includes('London') || lang.endsWith('-gb')) return 'GBP';
    if (tz.includes('Dubai') || lang.endsWith('-ae')) return 'AED';
    if (tz.includes('Singapore') || lang.endsWith('-sg')) return 'SGD';
    if (tz.startsWith('Europe/') && !tz.includes('London')) return 'EUR';
    if (tz.startsWith('America/') || lang === 'en-us') return 'USD';
  } catch {}
  return 'INR';
}

function getStoredManualCurrency(): SupportedCurrency | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = localStorage.getItem(MANUAL_CURRENCY_STORAGE_KEY) as SupportedCurrency | null;
    if (saved && CURRENCIES[saved]) return saved;
  } catch {}
  return null;
}

const CurrencyContext = createContext<CurrencyContextType>({
  currency: 'INR',
  autoCurrency: 'INR',
  isAutoDetected: true,
  currencyConfig: CURRENCIES.INR,
  setCurrency: () => {},
  resetToAutoCurrency: () => {},
  convertFromInr: (amt) => amt,
  formatPrice: (amt) => `₹${Math.round(amt || 0).toLocaleString('en-IN')}`,
  isConverted: false
});

export const CurrencyProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [autoCurrency] = useState<SupportedCurrency>(() => detectLocaleCurrency());
  const [manualCurrency, setManualCurrency] = useState<SupportedCurrency | null>(() => getStoredManualCurrency());

  const currency: SupportedCurrency = manualCurrency || autoCurrency;
  const isAutoDetected = manualCurrency === null;

  const setCurrency = (next: SupportedCurrency) => {
    if (!CURRENCIES[next]) return;
    setManualCurrency(next);
    try {
      localStorage.setItem(MANUAL_CURRENCY_STORAGE_KEY, next);
    } catch {}
  };

  const resetToAutoCurrency = () => {
    setManualCurrency(null);
    try {
      localStorage.removeItem(MANUAL_CURRENCY_STORAGE_KEY);
      localStorage.removeItem('nviel_currency');
    } catch {}
  };

  const currencyConfig = CURRENCIES[currency];

  const convertFromInr = (amountInInr: number): number => {
    const safe = Number(amountInInr) || 0;
    if (currency === 'INR') return safe;
    return safe * currencyConfig.rateFromInr;
  };

  const formatPrice = (
    amountInInr: number,
    opts?: { decimals?: number; showOriginalInr?: boolean; compact?: boolean }
  ): string => {
    const safeInr = Number(amountInInr) || 0;
    if (currency === 'INR') {
      const decimals = opts?.decimals ?? 0;
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        ...(opts?.compact ? { notation: 'compact' as const, maximumFractionDigits: 1 } : {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        })
      }).format(safeInr);
    }

    const converted = convertFromInr(safeInr);
    const decimals = opts?.decimals ?? (converted > 0 && converted < 10 ? 2 : 0);
    const formatted = new Intl.NumberFormat(currencyConfig.locale, {
      style: 'currency',
      currency: currencyConfig.code,
      ...(opts?.compact ? { notation: 'compact' as const, maximumFractionDigits: 1 } : {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    }).format(converted);

    if (opts?.showOriginalInr) {
      const inrText = `₹${Math.round(safeInr).toLocaleString('en-IN')}`;
      return `${formatted} (${inrText})`;
    }
    return formatted;
  };

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        autoCurrency,
        isAutoDetected,
        currencyConfig,
        setCurrency,
        resetToAutoCurrency,
        convertFromInr,
        formatPrice,
        isConverted: currency !== 'INR'
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => useContext(CurrencyContext);
