import express from 'express';
import crypto from 'crypto';
import {
  resolveAdminAuth,
  hasPermission,
  isFounderEmail,
  listAllEmployees,
  createEmployeeAccount,
  updateEmployeeAccount,
  deleteEmployeeAccount,
  getFounderProfile,
  updateFounderProfile,
  getFounderBankDetails,
  updateFounderBankDetails,
  AuthContext
} from './adminAuthService';
import { verifySessionToken } from '../auth/sessionService';
import {
  getAdminOverview,
  getAdminUsersList,
  getAdminRequestsList,
  getAdminOrdersList,
  getAdminCreatorsList,
  getAdminBusinessesList,
  getAdminSupportTickets,
  updateSupportTicketStatusRecord,
  addSupportTicketReplyRecord,
  getFounderFinancialDashboard,
  generateExportData
} from './adminAnalyticsService';
import { logAuditEvent, queryAuditLogs } from './auditService';
import { getFounderSecurityAlerts } from './securityAlertService';

import {
  getPlatformContent,
  getContentHistory,
  updatePlatformContent,
  rollbackPlatformContent
} from './platformContentService';

export const adminRouter = express.Router();

function isValidAdminSecret(provided?: string): boolean {
  const expected = process.env.NVIEL_ADMIN_SECRET || '';
  if (!provided || !expected || expected.length < 32) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Middleware to extract and verify admin authorization context for all /api/admin routes
export async function adminAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    const sessionTokenHeader = req.headers['x-nviel-session-token'] as string | undefined;
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const adminSecret =
      (req.headers['x-nviel-admin-secret'] as string | undefined) ||
      (typeof req.body?.adminSecret === 'string' ? req.body.adminSecret : undefined);

    // If an optional adminSecret is supplied, it must always match NVIEL_ADMIN_SECRET
    if (adminSecret !== undefined && adminSecret !== '' && !isValidAdminSecret(adminSecret)) {
      return res.status(403).json({
        error: 'Unauthorized: Invalid admin secret.',
        code: 'INVALID_ADMIN_SECRET'
      });
    }

    const preVerifiedSession = (req as any).userSession;
    if (preVerifiedSession && (preVerifiedSession.role === 'FOUNDER' || preVerifiedSession.role === 'EMPLOYEE')) {
      const resolved = resolveAdminAuth(preVerifiedSession.email, preVerifiedSession.userId);
      if (
        !resolved.isAuthenticated ||
        resolved.role !== preVerifiedSession.role ||
        (resolved.role === 'FOUNDER' && !isFounderEmail(resolved.email)) ||
        !Array.isArray(resolved.permissions) ||
        resolved.permissions.length === 0
      ) {
        return res.status(403).json({ error: 'Administrative clearance revoked, unauthorized, or missing permissions.' });
      }
      (req as any).adminAuth = resolved;
      return next();
    }

    const token =
      sessionTokenHeader ||
      cookieToken ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '');

    if (!token || (!token.startsWith('nviel_sess.') && !token.startsWith('nviel_sess_'))) {
      return res.status(401).json({
        error: 'Authentication required. Valid administrative session token missing.',
        code: 'UNAUTHENTICATED'
      });
    }

    const verification = await verifySessionToken(token, ['FOUNDER', 'EMPLOYEE']);
    if (!verification.valid || !verification.session) {
      const isForbidden = verification.code === 'ROLE_MISMATCH' || verification.code === 'UNAUTHORIZED_FOUNDER' || verification.code === 'PERMISSION_REVOKED';
      return res.status(isForbidden ? 403 : 401).json({
        error: verification.error || 'Unauthorized: Administrative session required.',
        code: verification.code || 'UNAUTHORIZED'
      });
    }

    const sess = verification.session;
    const resolved = resolveAdminAuth(sess.email, sess.userId);
    if (
      !resolved.isAuthenticated ||
      resolved.role !== sess.role ||
      (resolved.role === 'FOUNDER' && !isFounderEmail(resolved.email)) ||
      !Array.isArray(resolved.permissions) ||
      resolved.permissions.length === 0
    ) {
      return res.status(403).json({ error: 'Administrative account is inactive, unauthorized, or lacks permissions.' });
    }

    (req as any).userSession = sess;
    (req as any).adminAuth = resolved;
    return next();
  } catch (err: any) {
    console.error('Error in adminAuthMiddleware:', err);
    return res.status(500).json({ error: 'Internal error resolving administrative session.' });
  }
}

adminRouter.use(adminAuthMiddleware);

// Endpoint 1: Verify Active Session & Return RBAC Profile
adminRouter.all('/auth/verify-session', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email || 'anonymous',
    userName: auth.name,
    userRole: auth.isAuthenticated ? auth.role : 'UNAUTHENTICATED',
    action: 'SESSION_VERIFICATION',
    category: 'AUTHENTICATION',
    endpoint: '/api/admin/auth/verify-session',
    ipAddress: req.ip || '127.0.0.1',
    userAgent: req.headers['user-agent'],
    status: auth.isAuthenticated ? 'SUCCESS' : 'UNAUTHORIZED',
    details: auth.isAuthenticated
      ? `Authenticated as ${auth.role} (${auth.name}) with ${auth.permissions.length} active permissions.`
      : 'Session unauthenticated or non-administrative user.'
  });

  res.json({
    success: true,
    auth
  });
});

// Endpoint 2: Unified Overview Dashboard Analytics
adminRouter.get('/overview', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Authentication required to access administrative analytics.' });
  }

  const dateRange = (req.query.dateRange as string) || '30d';
  const overview = await getAdminOverview(auth, dateRange);

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'VIEW_OVERVIEW_ANALYTICS',
    category: 'DASHBOARD_ACCESS',
    endpoint: '/api/admin/overview',
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Accessed ${auth.role} overview dashboard for range: ${dateRange}. Financial fields included: ${auth.role === 'FOUNDER'}.`
  });

  res.json({
    success: true,
    data: overview
  });
});

// Endpoint 3: User Management & Demographics Analytics
adminRouter.get('/users', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_USER_ANALYTICS')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_USER_ANALYTICS permission.' });
  }

  const { search, role, city } = req.query as { search?: string; role?: string; city?: string };
  const users = await getAdminUsersList(auth, { search, role, city });

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'QUERY_USERS_ANALYTICS',
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/users',
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Retrieved ${users.length} users. Sensitive PII/financials masked: ${auth.role !== 'FOUNDER'}.`
  });

  res.json({
    success: true,
    count: users.length,
    users
  });
});

// Endpoint 4: Request Pipeline Analytics & Support Escalations
adminRouter.get('/requests', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_REQUEST_ANALYTICS')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_REQUEST_ANALYTICS permission.' });
  }

  const { category, status, city, search } = req.query as any;
  const requests = getAdminRequestsList(auth, { category, status, city, search });

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'QUERY_REQUESTS_ANALYTICS',
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/requests',
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Queried ${requests.length} requests in lifecycle pipeline.`
  });

  res.json({
    success: true,
    count: requests.length,
    requests
  });
});

// Endpoint 5: Order Operational Analytics
adminRouter.get('/orders', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_ORDER_ANALYTICS')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_ORDER_ANALYTICS permission.' });
  }

  const { status, category, search } = req.query as any;
  const orders = await getAdminOrdersList(auth, { status, category, search });

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'QUERY_ORDERS_ANALYTICS',
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/orders',
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Retrieved ${orders.length} order fulfillment records. Financial prices stripped: ${auth.role !== 'FOUNDER'}.`
  });

  res.json({
    success: true,
    count: orders.length,
    orders
  });
});

// Endpoint 6: Creator Performance & Verification Analytics
adminRouter.get('/creators', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_CREATOR_ANALYTICS')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_CREATOR_ANALYTICS permission.' });
  }

  const { type, city, search } = req.query as any;
  const creators = await getAdminCreatorsList(auth, { type, city, search });

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'QUERY_CREATORS_ANALYTICS',
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/creators',
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Retrieved ${creators.length} creator directory records.`
  });

  res.json({
    success: true,
    count: creators.length,
    creators
  });
});

// Endpoint 7: Small Business & MSME Workshop Portal Analytics
adminRouter.get('/businesses', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_BUSINESS_ANALYTICS')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_BUSINESS_ANALYTICS permission.' });
  }

  const { city, search } = req.query as any;
  const businesses = await getAdminBusinessesList(auth, { city, search });

  res.json({
    success: true,
    count: businesses.length,
    businesses
  });
});

// Endpoint 8: Support & Dispute Operations Queue
adminRouter.get('/support', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_SUPPORT_DATA')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_SUPPORT_DATA permission.' });
  }

  const { status, priority } = req.query as any;
  const tickets = getAdminSupportTickets(auth, { status, priority });

  res.json({
    success: true,
    count: tickets.length,
    tickets
  });
});

// Endpoint 8b: Update Support Ticket Status / Assignment
adminRouter.patch('/support/:id', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_SUPPORT_DATA')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_SUPPORT_DATA permission.' });
  }

  const ticketId = typeof req.params.id === 'string' ? req.params.id.trim().slice(0, 80) : '';
  const { status, assignedTo } = req.body || {};
  const allowedStatuses = ['open', 'in_progress', 'waiting_on_user', 'resolved'] as const;

  if (!ticketId || !allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Valid ticket ID and status are required.' });
  }

  const cleanAssignee = typeof assignedTo === 'string' ? assignedTo.replace(/[<>]/g, '').trim().slice(0, 80) : undefined;
  const updated = updateSupportTicketStatusRecord(ticketId, status, cleanAssignee);

  if (!updated) {
    return res.status(404).json({ error: 'Support ticket not found.' });
  }

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'UPDATE_SUPPORT_TICKET_STATUS',
    category: 'OPERATIONAL_QUERY',
    endpoint: `/api/admin/support/${ticketId}`,
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Updated support ticket ${updated.ticketNumber} status to ${status}.`
  });

  res.json({
    success: true,
    ticket: updated
  });
});

// Endpoint 8c: Post Official Support Reply on Ticket
adminRouter.post('/support/:id/reply', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_SUPPORT_DATA')) {
    return res.status(403).json({ error: 'Access Denied: Missing VIEW_SUPPORT_DATA permission.' });
  }

  const ticketId = typeof req.params.id === 'string' ? req.params.id.trim().slice(0, 80) : '';
  const rawMessage = req.body?.text ?? req.body?.message ?? '';
  const cleanMessage = typeof rawMessage === 'string'
    ? rawMessage.replace(/[<>]/g, '').trim().slice(0, 2000)
    : '';

  if (!ticketId || !cleanMessage) {
    return res.status(400).json({ error: 'Ticket ID and reply message are required.' });
  }

  const updated = addSupportTicketReplyRecord(ticketId, {
    senderId: auth.userId,
    senderName: auth.name || 'NVIEL Support',
    senderRole: 'support',
    text: cleanMessage
  });

  if (!updated) {
    return res.status(404).json({ error: 'Support ticket not found.' });
  }

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: 'POST_SUPPORT_TICKET_REPLY',
    category: 'OPERATIONAL_QUERY',
    endpoint: `/api/admin/support/${ticketId}/reply`,
    ipAddress: req.ip || '127.0.0.1',
    status: 'SUCCESS',
    details: `Posted support response on ticket ${updated.ticketNumber}.`
  });

  res.json({
    success: true,
    ticket: updated
  });
});

// =========================================================================
// STRICT FOUNDER ONLY ENDPOINTS (Return 403 Forbidden for Any Employee Account)
// =========================================================================

// Endpoint 9: Founder Financial Analytics & Settlement Center
adminRouter.get('/financials', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;

  // STRICT BACKEND AUTHORIZATION CHECK
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_FINANCIAL_ANALYTICS') || auth.role !== 'FOUNDER') {
    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email || 'anonymous',
      userName: auth.name,
      userRole: auth.isAuthenticated ? auth.role : 'UNAUTHENTICATED',
      action: 'UNAUTHORIZED_FINANCIAL_ACCESS_ATTEMPT',
      category: 'SECURITY_VIOLATION',
      endpoint: '/api/admin/financials',
      ipAddress: req.ip || '127.0.0.1',
      status: 'FORBIDDEN_DENIED',
      isSecurityAlert: true,
      details: `SECURITY VIOLATION BLOCKED: ${auth.email || 'Unauthenticated user'} attempted to query founder financial ledger and platform revenue.`
    });

    return res.status(403).json({
      error: 'Unauthorized: Founder-only administrative & financial permission required.',
      code: 'FORBIDDEN_FINANCIAL_ACCESS',
      timestamp: new Date().toISOString()
    });
  }

  try {
    const financialData = await getFounderFinancialDashboard(auth);

    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'VIEW_FOUNDER_FINANCIAL_LEDGER',
      category: 'FINANCIAL_ACCESS',
      endpoint: '/api/admin/financials',
      ipAddress: req.ip || '127.0.0.1',
      status: 'SUCCESS',
      details: 'Founder accessed complete financial ledger, platform fees, and designated settlement accounts.'
    });

    res.json(financialData);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to retrieve financial metrics.' });
  }
});

// Endpoint 10: Employee Directory (Founder Only)
adminRouter.get('/employees', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'MANAGE_EMPLOYEES')) {
    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'UNAUTHORIZED_EMPLOYEE_MGMT_ATTEMPT',
      category: 'SECURITY_VIOLATION',
      endpoint: '/api/admin/employees',
      ipAddress: req.ip || '127.0.0.1',
      status: 'FORBIDDEN_DENIED',
      isSecurityAlert: true,
      details: 'Blocked unauthorized attempt to list employee records and permission configurations.'
    });
    return res.status(403).json({ error: 'Unauthorized: Only Founder can manage employee directory.' });
  }

  const employees = listAllEmployees(auth);
  res.json({
    success: true,
    employees
  });
});

// Endpoint 11: Create Employee (Founder Only)
adminRouter.post('/employees', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'MANAGE_EMPLOYEES')) {
    return res.status(403).json({ error: 'Unauthorized: Only Founder can provision employee accounts.' });
  }

  try {
    const newEmp = createEmployeeAccount(auth, req.body);

    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'CREATE_EMPLOYEE_ACCOUNT',
      category: 'EMPLOYEE_MANAGEMENT',
      endpoint: '/api/admin/employees',
      ipAddress: req.ip || '127.0.0.1',
      status: 'SUCCESS',
      details: `Created new employee account for ${newEmp.name} (${newEmp.email}) in department: ${newEmp.department}.`
    });

    res.json({
      success: true,
      employee: newEmp
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create employee account.' });
  }
});

// Endpoint 12: Update Employee (Founder Only)
adminRouter.patch('/employees/:id', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'MANAGE_EMPLOYEES')) {
    return res.status(403).json({ error: 'Unauthorized: Only Founder can update employee accounts.' });
  }

  try {
    const updated = updateEmployeeAccount(auth, req.params.id, req.body);

    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'UPDATE_EMPLOYEE_PERMISSIONS',
      category: 'EMPLOYEE_MANAGEMENT',
      endpoint: `/api/admin/employees/${req.params.id}`,
      ipAddress: req.ip || '127.0.0.1',
      status: 'SUCCESS',
      details: `Updated permissions/status for employee ${updated.name} (${updated.email}). Active: ${updated.isActive}.`
    });

    res.json({
      success: true,
      employee: updated
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update employee account.' });
  }
});

// Endpoint 13: Delete Employee (Founder Only)
adminRouter.delete('/employees/:id', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'MANAGE_EMPLOYEES')) {
    return res.status(403).json({ error: 'Unauthorized: Only Founder can revoke employee access.' });
  }

  try {
    const success = deleteEmployeeAccount(auth, req.params.id);

    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'REVOKE_EMPLOYEE_ACCESS',
      category: 'EMPLOYEE_MANAGEMENT',
      endpoint: `/api/admin/employees/${req.params.id}`,
      ipAddress: req.ip || '127.0.0.1',
      status: 'SUCCESS',
      details: `Permanently revoked employee record ID: ${req.params.id}.`
    });

    res.json({
      success
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to delete employee account.' });
  }
});

// Endpoint 14: Audit Logs (Founder Only)
adminRouter.get('/audit-logs', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || !hasPermission(auth, 'VIEW_AUDIT_LOGS')) {
    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: 'UNAUTHORIZED_AUDIT_LOG_ATTEMPT',
      category: 'SECURITY_VIOLATION',
      endpoint: '/api/admin/audit-logs',
      ipAddress: req.ip || '127.0.0.1',
      status: 'FORBIDDEN_DENIED',
      isSecurityAlert: true,
      details: 'Employee attempted to access immutable system audit logs.'
    });
    return res.status(403).json({ error: 'Unauthorized: Audit log trail is restricted exclusively to Founder.' });
  }

  const { category, userEmail, status, isSecurityAlert, searchQuery } = req.query as any;
  const logs = queryAuditLogs({
    category,
    userEmail,
    status,
    isSecurityAlert: isSecurityAlert === 'true',
    searchQuery
  });

  res.json({
    success: true,
    count: logs.length,
    logs
  });
});

// Endpoint 15: Secure Data Export Engine
adminRouter.post('/export', async (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Authentication required for data export.' });
  }

  const datasetType = req.body.datasetType as 'users' | 'requests' | 'orders' | 'creators' | 'financials';

  try {
    const exportResult = await generateExportData(auth, datasetType);

    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: `EXPORT_${datasetType.toUpperCase()}_DATA`,
      category: 'DATA_EXPORT',
      endpoint: '/api/admin/export',
      ipAddress: req.ip || '127.0.0.1',
      status: 'SUCCESS',
      details: `${auth.name} exported ${datasetType} dataset.`
    });

    res.json({
      success: true,
      export: exportResult
    });
  } catch (err: any) {
    logAuditEvent({
      userId: auth.userId,
      userEmail: auth.email,
      userName: auth.name,
      userRole: auth.role,
      action: `FAILED_EXPORT_${datasetType?.toUpperCase() || 'DATA'}`,
      category: 'SECURITY_VIOLATION',
      endpoint: '/api/admin/export',
      ipAddress: req.ip || '127.0.0.1',
      status: 'FORBIDDEN_DENIED',
      details: err?.message || 'Export forbidden'
    });

    res.status(403).json({ error: err?.message || 'Data export failed or permission denied.' });
  }
});

// =========================================================================
// FOUNDER BANK ACCOUNT & PROFILE ENDPOINTS (Strict Founder Protection)
// =========================================================================

// Endpoint 16: Get Founder Profile
adminRouter.get('/founder/profile', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  try {
    const profile = getFounderProfile(auth);
    res.json({
      success: true,
      profile
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to fetch founder profile.' });
  }
});

// Endpoint 17: Update Founder Profile (Strict Founder ONLY)
// If an Employee attempts to update Founder Profile, trigger instant Email & WhatsApp alert to Founder
adminRouter.post('/founder/profile', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  const ipAddress = req.ip || (req.headers['x-forwarded-for'] as string) || '127.0.0.1';
  const userAgent = req.headers['user-agent'] as string;

  try {
    const updated = updateFounderProfile(auth, req.body, { ipAddress, userAgent });
    res.json({
      success: true,
      message: 'Founder profile successfully updated.',
      profile: updated
    });
  } catch (err: any) {
    res.status(403).json({
      error: err?.message || 'Unauthorized: Only Founder can modify Founder Profile.',
      securityBreachBlocked: true
    });
  }
});

// Endpoint 18: Get Founder Bank Account Details (Strict Founder ONLY)
// If an Employee attempts to query bank details, trigger security alert
adminRouter.get('/founder/bank-account', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  const ipAddress = req.ip || (req.headers['x-forwarded-for'] as string) || '127.0.0.1';
  const userAgent = req.headers['user-agent'] as string;

  try {
    const bankDetails = getFounderBankDetails(auth, { ipAddress, userAgent });
    res.json({
      success: true,
      bankDetails
    });
  } catch (err: any) {
    res.status(403).json({
      error: err?.message || 'Unauthorized: Only Founder can access Founder Bank Details.',
      securityBreachBlocked: true
    });
  }
});

// Endpoint 19: Update Founder Bank Account Details (Strict Founder ONLY)
// If an Employee attempts to update Founder Bank, trigger instant Email & WhatsApp alert to Founder
adminRouter.post('/founder/bank-account', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  const ipAddress = req.ip || (req.headers['x-forwarded-for'] as string) || '127.0.0.1';
  const userAgent = req.headers['user-agent'] as string;

  try {
    const updated = updateFounderBankDetails(auth, req.body, { ipAddress, userAgent });
    res.json({
      success: true,
      message: 'Founder bank account & 5% platform fee settlement route successfully updated.',
      bankDetails: updated
    });
  } catch (err: any) {
    res.status(403).json({
      error: err?.message || 'SECURITY ALERT: Employees cannot modify Founder Bank Account information.',
      securityBreachBlocked: true
    });
  }
});

// Endpoint 20: Founder Security Breach Alerts Feed (Founder Only)
adminRouter.get('/security/alerts', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated || auth.role !== 'FOUNDER') {
    return res.status(403).json({ error: 'Access Denied: Only Founder can inspect security breach alerts.' });
  }

  const alerts = getFounderSecurityAlerts();
  res.json({
    success: true,
    count: alerts.length,
    alerts
  });
});

// Endpoint 22: Get Platform Content (Banners, Categories, FAQs, Notices)
adminRouter.get('/content', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
  }

  const content = getPlatformContent();
  res.json({
    success: true,
    content
  });
});

// Endpoint 23: Get Platform Content Version History
adminRouter.get('/content/history', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
  }

  const history = getContentHistory();
  res.json({
    success: true,
    history
  });
});

// Endpoint 24: Update Platform Content Section (Live Real-time Editing)
adminRouter.post('/content/update', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
  }

  const { section, items, notes } = req.body;
  if (!section || !Array.isArray(items)) {
    return res.status(400).json({ error: 'Invalid payload: section and items array required.' });
  }

  try {
    const result = updatePlatformContent(auth, section, items, notes);
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Failed to update platform content.' });
  }
});

// Endpoint 25: Rollback Platform Content Version
adminRouter.post('/content/rollback', (req, res) => {
  const auth = (req as any).adminAuth as AuthContext;
  if (!auth.isAuthenticated) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required.' });
  }

  const { versionId } = req.body;
  if (!versionId) {
    return res.status(400).json({ error: 'Invalid payload: versionId required.' });
  }

  try {
    const result = rollbackPlatformContent(auth, versionId);
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Failed to rollback content version.' });
  }
});

