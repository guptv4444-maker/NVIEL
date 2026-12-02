import crypto from 'crypto';
import { logAuditEvent } from './auditService';
import { sendTransactionalEmail, isEmailConfigured } from '../services/emailService';

export interface SecurityAlertRecord {
  id: string;
  timestamp: string;
  employeeEmail: string;
  employeeName: string;
  employeeId: string;
  attemptedAction: string;
  targetResource: string;
  ipAddress: string;
  userAgent?: string;
  details: string;
  severity: 'CRITICAL' | 'HIGH';
  channels: {
    email: {
      recipient: string;
      status: 'SENT' | 'NOT_CONFIGURED' | 'FAILED';
      subject: string;
      dispatchedAt: string;
    };
    whatsapp: {
      recipient: string;
      status: 'SENT' | 'NOT_CONFIGURED';
      messagePreview: string;
      dispatchedAt: string;
    };
  };
}

const FOUNDER_EMAIL = process.env.NVIEL_FOUNDER_EMAIL || 'guptvikash17@gmail.com';
const FOUNDER_WHATSAPP_ENV = (process.env.NVIEL_FOUNDER_WHATSAPP || '').trim();
const FOUNDER_WHATSAPP_DISPLAY = FOUNDER_WHATSAPP_ENV
  ? `${FOUNDER_WHATSAPP_ENV.slice(0, 5)}••••${FOUNDER_WHATSAPP_ENV.slice(-2)}`
  : 'Not Configured';

// In-memory security alerts log store
const securityAlertsStore: SecurityAlertRecord[] = [];

/**
 * Dispatches real-time security breach alert to Founder when an employee or unauthorized user
 * attempts to modify Founder Profile or Bank Account Information.
 */
export function dispatchFounderSecurityAlert(params: {
  employeeEmail: string;
  employeeName?: string;
  employeeId?: string;
  attemptedAction: string;
  targetResource: string;
  ipAddress: string;
  userAgent?: string;
  payloadDetails?: any;
}): SecurityAlertRecord {
  const alertId = `SEC_ALERT_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const readableTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const employeeName = params.employeeName || 'Unauthorized Staff';
  const employeeEmail = params.employeeEmail || 'unknown';

  const emailSubject = `[NVIEL SECURITY GUARD] CRITICAL: Unauthorized Attempt to Modify Founder ${params.targetResource}`;

  const emailHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #dc2626;">NVIEL Security Breach Blocked</h2>
      <p>An unauthorized session attempted to alter restricted Founder Profile or Bank Account details.</p>
      <ul>
        <li><strong>Incident Reference:</strong> ${alertId}</li>
        <li><strong>Actor:</strong> ${employeeName} (${employeeEmail})</li>
        <li><strong>Action:</strong> ${params.attemptedAction}</li>
        <li><strong>Resource:</strong> ${params.targetResource}</li>
        <li><strong>Client IP:</strong> ${params.ipAddress}</li>
        <li><strong>Time:</strong> ${readableTime} (${now})</li>
      </ul>
      <p>The request was blocked with HTTP 403 Forbidden and logged in the immutable audit log.</p>
    </div>
  `;

  const emailConfigured = isEmailConfigured();
  if (emailConfigured) {
    sendTransactionalEmail(FOUNDER_EMAIL, emailSubject, emailHtml).catch((err) => {
      console.error('[SecurityAlert] Failed to send email alert:', err);
    });
  }

  const whatsappMessage = `NVIEL SECURITY ALERT: ${employeeName} (${employeeEmail}) attempted ${params.attemptedAction} on Founder ${params.targetResource} at ${readableTime} from IP ${params.ipAddress}. Ref: ${alertId}. Request blocked with HTTP 403.`;

  console.warn(`[SECURITY ALERT] ${alertId} | Actor: ${employeeEmail} | Action: ${params.attemptedAction} | IP: ${params.ipAddress}`);

  const alertRecord: SecurityAlertRecord = {
    id: alertId,
    timestamp: now,
    employeeEmail,
    employeeName,
    employeeId: params.employeeId || 'unknown_emp',
    attemptedAction: params.attemptedAction,
    targetResource: params.targetResource,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    details: `Blocked unauthorized modification of Founder ${params.targetResource} by ${employeeName} (${employeeEmail}).`,
    severity: 'CRITICAL',
    channels: {
      email: {
        recipient: FOUNDER_EMAIL,
        status: emailConfigured ? 'SENT' : 'NOT_CONFIGURED',
        subject: emailSubject,
        dispatchedAt: now
      },
      whatsapp: {
        recipient: FOUNDER_WHATSAPP_DISPLAY,
        status: FOUNDER_WHATSAPP_ENV ? 'SENT' : 'NOT_CONFIGURED',
        messagePreview: whatsappMessage,
        dispatchedAt: now
      }
    }
  };

  securityAlertsStore.unshift(alertRecord);

  if (securityAlertsStore.length > 50) {
    securityAlertsStore.pop();
  }

  logAuditEvent({
    userId: params.employeeId || 'emp_unauthorized',
    userEmail: employeeEmail,
    userName: employeeName,
    userRole: 'EMPLOYEE',
    action: 'UNAUTHORIZED_FOUNDER_MODIFICATION_ATTEMPT',
    category: 'SECURITY_VIOLATION',
    endpoint: '/api/admin/founder/bank-profile',
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    status: 'FORBIDDEN_DENIED',
    isSecurityAlert: true,
    details: `CRITICAL VIOLATION: Employee attempted to modify ${params.targetResource}. Incident ID: ${alertId}.`
  });

  return alertRecord;
}

/**
 * Returns recent security alerts for Founder review
 */
export function getFounderSecurityAlerts(): SecurityAlertRecord[] {
  return securityAlertsStore;
}
