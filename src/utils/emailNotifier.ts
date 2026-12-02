import { UserRole, CreatorType } from '../types';
import { sanitizeInput } from './security';
import { getActiveSessionToken } from '../lib/sessionManager';

export interface EmailNotificationPayload {
  recipientEmail: string;
  recipientName: string;
  recipientRole: 'customer' | 'creator' | 'small_business';
  type:
    | 'new_request_alert'
    | 'chat_price_offer'
    | 'offer_accepted'
    | 'escrow_payment_locked'
    | 'order_status_update'
    | 'payout_released'
    | 'security_alert';
  subject: string;
  title: string;
  bodyText: string;
  keyDetails?: { label: string; value: string }[];
  actionLabel?: string;
  actionUrl?: string;
  requestId?: string;
}

export interface EmailLogEntry extends EmailNotificationPayload {
  id: string;
  sentAt: string;
  status: 'DELIVERED' | 'FAILED' | 'PENDING';
  htmlPreview: string;
  securityHash: string;
}

const EMAIL_LOGS_STORAGE_KEY = 'nviel_sec_email_dispatch_logs';
const EMAIL_PREF_STORAGE_KEY = 'nviel_sec_email_preferences';

export interface EmailPreferences {
  enabled: boolean;
  newOrderAlerts: boolean;
  chatOffers: boolean;
  escrowUpdates: boolean;
  orderTracking: boolean;
  payoutConfirmations: boolean;
  targetEmail: string;
}

export function getEmailPreferences(userEmail?: string): EmailPreferences {
  try {
    const raw = localStorage.getItem(EMAIL_PREF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: parsed.enabled ?? true,
        newOrderAlerts: parsed.newOrderAlerts ?? true,
        chatOffers: parsed.chatOffers ?? true,
        escrowUpdates: parsed.escrowUpdates ?? true,
        orderTracking: parsed.orderTracking ?? true,
        payoutConfirmations: parsed.payoutConfirmations ?? true,
        targetEmail: parsed.targetEmail || userEmail || '',
      };
    }
  } catch (e) {
    console.error('Error reading email preferences:', e);
  }
  return {
    enabled: true,
    newOrderAlerts: true,
    chatOffers: true,
    escrowUpdates: true,
    orderTracking: true,
    payoutConfirmations: true,
    targetEmail: userEmail || '',
  };
}

export function saveEmailPreferences(prefs: EmailPreferences): void {
  try {
    localStorage.setItem(EMAIL_PREF_STORAGE_KEY, JSON.stringify(prefs));
  } catch (e) {
    console.error('Error saving email preferences:', e);
  }
}

export function getEmailDispatchLogs(): EmailLogEntry[] {
  try {
    const raw = localStorage.getItem(EMAIL_LOGS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Error loading email logs:', e);
  }
  return [];
}

export function saveEmailDispatchLog(entry: EmailLogEntry): void {
  try {
    const existing = getEmailDispatchLogs();
    const updated = [entry, ...existing].slice(0, 50); // keep last 50 emails
    localStorage.setItem(EMAIL_LOGS_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Error saving email dispatch log:', e);
  }
}

export function generateHtmlEmailTemplate(payload: EmailNotificationPayload): string {
  const roleBadge =
    payload.recipientRole === 'small_business'
      ? '🏬 Small Business Studio'
      : payload.recipientRole === 'creator'
      ? '🎨 Individual Creator'
      : '🛍️ Valued Customer';

  const detailsHtml = payload.keyDetails
    ? payload.keyDetails
        .map(
          (d) => `
        <tr>
          <td style="padding: 6px 12px; font-weight: bold; color: #475569; width: 40%; font-size: 12px; border-bottom: 1px solid #f1f5f9;">${sanitizeInput(d.label)}</td>
          <td style="padding: 6px 12px; font-weight: bold; color: #0f172a; font-size: 12px; border-bottom: 1px solid #f1f5f9;">${sanitizeInput(d.value)}</td>
        </tr>`
        )
        .join('')
    : '';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${sanitizeInput(payload.subject)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b;">
  <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
    
    <!-- HEADER -->
    <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 24px; text-align: center;">
      <div style="display: inline-block; background: #f59e0b; color: #0f172a; font-weight: 900; font-size: 18px; padding: 6px 16px; border-radius: 8px; letter-spacing: 1px;">NVIEL</div>
      <p style="color: #fbbf24; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-top: 8px; letter-spacing: 0.5px;">Custom Craft & Request Marketplace • Secure Email Dispatch</p>
    </div>

    <!-- RECIPIENT BADGE -->
    <div style="background: #f1f5f9; padding: 10px 24px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700;">
      <span style="color: #334155;">To: <strong>${sanitizeInput(payload.recipientName)}</strong> (${sanitizeInput(payload.recipientEmail)})</span>
      <span style="background: #e2e8f0; color: #0f172a; padding: 2px 8px; border-radius: 6px; font-size: 11px;">${roleBadge}</span>
    </div>

    <!-- CONTENT BODY -->
    <div style="padding: 24px;">
      <h2 style="margin: 0 0 12px 0; color: #0f172a; font-size: 18px; font-weight: 800;">${sanitizeInput(payload.title)}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 20px;">
        ${sanitizeInput(payload.bodyText)}
      </p>

      ${
        payload.keyDetails && payload.keyDetails.length > 0
          ? `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px; margin-bottom: 20px;">
        <table style="width: 100%; border-collapse: collapse;">
          ${detailsHtml}
        </table>
      </div>`
          : ''
      }

      ${
        payload.actionLabel
          ? `
      <div style="text-align: center; margin: 24px 0;">
        <a href="${payload.actionUrl || '#'}" style="display: inline-block; background: #f59e0b; color: #0f172a; font-weight: 800; font-size: 13px; text-decoration: none; padding: 12px 28px; border-radius: 10px; box-shadow: 0 2px 8px rgba(245, 158, 11, 0.3);">
          ${sanitizeInput(payload.actionLabel)} →
        </a>
      </div>`
          : ''
      }

      <!-- SECURITY NOTICE -->
      <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 12px; font-size: 11px; color: #78350f; margin-top: 20px; line-height: 1.4;">
        🔒 <strong>NVIEL SECURITY GUARD:</strong> Nviel protects payments via 256-bit Escrow Encryption. Never send direct money outside the Nviel App to any creator or customer.
      </div>
    </div>

    <!-- FOOTER -->
    <div style="background: #f1f5f9; padding: 16px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0;">
      <p style="margin: 0 0 4px 0;">© NVIEL Request Personalization Platform • All Rights Reserved</p>
      <p style="margin: 0;">Sent to ${sanitizeInput(payload.recipientEmail)} based on your notification settings.</p>
    </div>

  </div>
</body>
</html>
`;
}

export async function sendEmailNotification(
  payload: EmailNotificationPayload
): Promise<{ success: boolean; dispatchId: string; error?: string }> {
  const targetEmail = (payload.recipientEmail || '').trim();
  if (!targetEmail || !targetEmail.includes('@')) {
    return { success: false, dispatchId: 'MISSING_RECIPIENT_EMAIL', error: 'Recipient email address is required.' };
  }

  const prefs = getEmailPreferences(targetEmail);
  if (!prefs.enabled) {
    return { success: false, dispatchId: 'DISABLED_BY_USER' };
  }

  const dispatchId = `EML-NVIEL-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const htmlPreview = generateHtmlEmailTemplate(payload);

  const entry: EmailLogEntry = {
    ...payload,
    recipientEmail: targetEmail,
    id: dispatchId,
    sentAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }),
    status: 'PENDING',
    htmlPreview,
    securityHash: `SEC-HASH-${Math.abs(payload.subject.length * 31).toString(16).toUpperCase()}`,
  };

  try {
    const token = getActiveSessionToken();
    const response = await fetch('/api/notifications/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
      },
      body: JSON.stringify({
        ...payload,
        recipientEmail: targetEmail,
        dispatchId,
        securityHash: entry.securityHash,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.success) {
      entry.status = 'DELIVERED';
      saveEmailDispatchLog(entry);
      return { success: true, dispatchId: data.messageId || dispatchId };
    }

    entry.status = 'FAILED';
    saveEmailDispatchLog(entry);
    return {
      success: false,
      dispatchId,
      error: data?.error || `Email dispatch unavailable (${response.status}).`
    };
  } catch (e: any) {
    entry.status = 'FAILED';
    saveEmailDispatchLog(entry);
    return {
      success: false,
      dispatchId,
      error: e?.message || 'Network error calling email service.'
    };
  }
}
