/**
 * Universal Date and Timestamp Formatting Helper for NVIEL
 * Safely parses ISO timestamps, numbers, and legacy strings without ever rendering 'Invalid Date'.
 */

export function safeIsoTimestamp(dateOrStr?: any): string {
  if (!dateOrStr) return new Date().toISOString();
  if (dateOrStr instanceof Date && !isNaN(dateOrStr.getTime())) {
    return dateOrStr.toISOString();
  }
  if (typeof dateOrStr === 'number') {
    const d = new Date(dateOrStr);
    return !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
  }
  if (typeof dateOrStr === 'string') {
    const trimmed = dateOrStr.trim();
    if (trimmed.toLowerCase() === 'just now') {
      return new Date().toISOString();
    }
    const parsed = Date.parse(trimmed);
    if (!isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

export function formatDisplayDate(
  dateOrStr?: any,
  options?: Intl.DateTimeFormatOptions,
  locale: string = 'en-IN'
): string {
  if (!dateOrStr) return 'Recent';
  if (typeof dateOrStr === 'string' && dateOrStr.trim().toLowerCase() === 'just now') {
    return 'Just now';
  }

  try {
    const iso = safeIsoTimestamp(dateOrStr);
    const date = new Date(iso);
    if (isNaN(date.getTime())) return 'Recent';

    const defaultOptions: Intl.DateTimeFormatOptions = options || {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    };
    return date.toLocaleDateString(locale, defaultOptions);
  } catch {
    return 'Recent';
  }
}

export function formatDisplayDateTime(
  dateOrStr?: any,
  locale: string = 'en-IN'
): string {
  if (!dateOrStr) return 'Just now';
  if (typeof dateOrStr === 'string' && dateOrStr.trim().toLowerCase() === 'just now') {
    return 'Just now';
  }

  try {
    const iso = safeIsoTimestamp(dateOrStr);
    const date = new Date(iso);
    if (isNaN(date.getTime())) return 'Just now';

    return date.toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return 'Just now';
  }
}

export function formatRelativeTime(dateOrStr?: any, language: 'en' | 'hi' = 'en'): string {
  if (!dateOrStr) return language === 'hi' ? 'अभी' : 'Just now';
  if (typeof dateOrStr === 'string' && dateOrStr.trim().toLowerCase() === 'just now') {
    return language === 'hi' ? 'अभी' : 'Just now';
  }

  try {
    const date = new Date(safeIsoTimestamp(dateOrStr));
    const now = Date.now();
    const diffMs = now - date.getTime();
    if (diffMs < 0 || isNaN(diffMs)) return language === 'hi' ? 'अभी' : 'Just now';

    const diffMins = Math.floor(diffMs / (60 * 1000));
    const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
    const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));

    if (diffMins < 1) return language === 'hi' ? 'अभी' : 'Just now';
    if (diffMins < 60) return language === 'hi' ? `${diffMins} मि. पहले` : `${diffMins}m ago`;
    if (diffHours < 24) return language === 'hi' ? `${diffHours} घंटे पहले` : `${diffHours}h ago`;
    if (diffDays < 7) return language === 'hi' ? `${diffDays} दिन पहले` : `${diffDays}d ago`;

    return formatDisplayDate(dateOrStr, undefined, language === 'hi' ? 'hi-IN' : 'en-IN');
  } catch {
    return language === 'hi' ? 'अभी' : 'Just now';
  }
}
