export type AppToastType = 'info' | 'success' | 'warning' | 'error';

export interface AppToastPayload {
  id: string;
  type: AppToastType;
  title?: string;
  message: string;
  durationMs: number;
}

export interface AppConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger' | 'warning';
  variant?: 'default' | 'danger' | 'warning';
}

type ToastListener = (toast: AppToastPayload) => void;
type ConfirmListener = (
  options: AppConfirmOptions,
  resolve: (confirmed: boolean) => void
) => void;

const toastListeners = new Set<ToastListener>();
const confirmListeners = new Set<ConfirmListener>();

export function subscribeAppToasts(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

export function subscribeAppConfirms(listener: ConfirmListener): () => void {
  confirmListeners.add(listener);
  return () => {
    confirmListeners.delete(listener);
  };
}

function inferToastType(message: string): AppToastType {
  const lower = message.toLowerCase();
  if (
    lower.includes('error') ||
    lower.includes('failed') ||
    lower.includes('invalid') ||
    lower.includes('denied') ||
    lower.includes('rejected') ||
    lower.includes('cannot') ||
    lower.includes('blocked') ||
    lower.includes('unable')
  ) {
    return 'error';
  }
  if (
    lower.includes('success') ||
    lower.includes('approved') ||
    lower.includes('confirmed') ||
    lower.includes('saved') ||
    lower.includes('verified') ||
    lower.includes('sent') ||
    lower.includes('dispatched') ||
    lower.includes('published') ||
    lower.includes('exported') ||
    lower.includes('created') ||
    lower.includes('removed')
  ) {
    return 'success';
  }
  if (
    lower.includes('please ') ||
    lower.includes('warning') ||
    lower.includes('pending') ||
    lower.includes('missing') ||
    lower.includes('required')
  ) {
    return 'warning';
  }
  return 'info';
}

export type AppToastOptions = { type?: AppToastType; title?: string; durationMs?: number };

export interface AppToastFn {
  (message: string, options?: AppToastType | AppToastOptions): void;
  info: (message: string, options?: Omit<AppToastOptions, 'type'>) => void;
  success: (message: string, options?: Omit<AppToastOptions, 'type'>) => void;
  warning: (message: string, options?: Omit<AppToastOptions, 'type'>) => void;
  error: (message: string, options?: Omit<AppToastOptions, 'type'>) => void;
}

function dispatchToast(
  message: string,
  optionsOrType?: AppToastType | AppToastOptions
): void {
  const cleanMessage = String(message || '').trim();
  if (!cleanMessage) return;

  const opts: AppToastOptions =
    typeof optionsOrType === 'string'
      ? { type: optionsOrType }
      : optionsOrType || {};

  const payload: AppToastPayload = {
    id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: opts.type || inferToastType(cleanMessage),
    title: opts.title,
    message: cleanMessage,
    durationMs: opts.durationMs ?? 4500,
  };

  if (toastListeners.size === 0) {
    console.info('[AppToast]', payload.type, payload.message);
    return;
  }

  toastListeners.forEach((listener) => listener(payload));
}

export const appToast: AppToastFn = Object.assign(dispatchToast, {
  info: (message: string, options?: Omit<AppToastOptions, 'type'>) =>
    dispatchToast(message, { ...options, type: 'info' }),
  success: (message: string, options?: Omit<AppToastOptions, 'type'>) =>
    dispatchToast(message, { ...options, type: 'success' }),
  warning: (message: string, options?: Omit<AppToastOptions, 'type'>) =>
    dispatchToast(message, { ...options, type: 'warning' }),
  error: (message: string, options?: Omit<AppToastOptions, 'type'>) =>
    dispatchToast(message, { ...options, type: 'error' }),
});

export function appConfirm(
  input: string | AppConfirmOptions
): Promise<boolean> {
  const options: AppConfirmOptions =
    typeof input === 'string'
      ? { message: input }
      : input;

  return new Promise<boolean>((resolve) => {
    const firstListener = confirmListeners.values().next().value;
    if (!firstListener) {
      resolve(false);
      return;
    }
    firstListener(options, resolve);
  });
}
