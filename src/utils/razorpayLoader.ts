/**
 * Shared Razorpay Checkout SDK loader, NPCI UPI intent builder,
 * and client-side UTR reference validator.
 */

let razorpayLoadPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  if ((window as any).Razorpay) {
    return Promise.resolve(true);
  }
  if (razorpayLoadPromise) {
    return razorpayLoadPromise;
  }

  razorpayLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).Razorpay)), { once: true });
      existing.addEventListener('error', () => {
        razorpayLoadPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => {
      razorpayLoadPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayLoadPromise;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
}

export function buildUpiIntentUri(params: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}): string {
  const pa = (params.upiId || '').trim();
  if (!pa) return '';
  const pn = (params.payeeName || 'NVIEL Creator Platform').trim();
  const tn = (params.note || 'NVIEL Payment').trim().slice(0, 80);
  const queryParts = [
    `pa=${encodeURIComponent(pa)}`,
    `pn=${encodeURIComponent(pn)}`,
    'cu=INR',
    `tn=${encodeURIComponent(tn)}`
  ];
  if (typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0) {
    const formatted = Number.isInteger(params.amount)
      ? String(params.amount)
      : params.amount.toFixed(2);
    queryParts.push(`am=${formatted}`);
  }
  return `upi://pay?${queryParts.join('&')}`;
}

export function validateUtrFormat(rawUtr: string): {
  valid: boolean;
  clean: string;
  error?: string;
} {
  const trimmed = (rawUtr || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      clean: '',
      error: 'Please enter your 12-digit UPI UTR / Bank reference number from your payment receipt.'
    };
  }
  if (trimmed.includes('@')) {
    return {
      valid: false,
      clean: '',
      error: 'Please enter the transaction UTR / Reference Number (not your @upi ID).'
    };
  }
  const clean = trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length < 10 || clean.length > 24) {
    return {
      valid: false,
      clean,
      error: 'Transaction UTR / reference must be 10 to 24 alphanumeric characters (e.g. 12-digit NPCI UTR).'
    };
  }
  if (/^(.)\1+$/.test(clean)) {
    return {
      valid: false,
      clean,
      error: 'Please enter a genuine UTR reference number from your bank/UPI app receipt.'
    };
  }
  const dummySequences = new Set([
    '1234567890',
    '123456789012',
    '012345678901',
    '9876543210',
    '987654321098'
  ]);
  if (dummySequences.has(clean)) {
    return {
      valid: false,
      clean,
      error: 'Placeholder sequence rejected. Enter the actual UTR reference from your UPI/bank receipt.'
    };
  }
  return { valid: true, clean };
}
