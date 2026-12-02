export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: 'FOUNDER' | 'EMPLOYEE' | 'UNAUTHENTICATED';
  action: string;
  category: 'AUTHENTICATION' | 'DASHBOARD_ACCESS' | 'OPERATIONAL_QUERY' | 'FINANCIAL_ACCESS' | 'EMPLOYEE_MANAGEMENT' | 'SECURITY_VIOLATION' | 'DATA_EXPORT';
  endpoint: string;
  resourceId?: string;
  ipAddress: string;
  userAgent?: string;
  status: 'SUCCESS' | 'FORBIDDEN_DENIED' | 'UNAUTHORIZED' | 'FAILED';
  details: string;
  isSecurityAlert?: boolean;
}

const auditLogsStore: AuditLogEntry[] = [];

export function logAuditEvent(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const newLog: AuditLogEntry = {
    id: `audit_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };

  auditLogsStore.unshift(newLog);

  // Keep store bounded to 1000 items in memory
  if (auditLogsStore.length > 1000) {
    auditLogsStore.pop();
  }

  if (entry.isSecurityAlert || entry.status === 'FORBIDDEN_DENIED') {
    console.warn(`🛡️ [NVIEL AUDIT SECURITY ALERT] ${entry.userEmail} (${entry.userRole}) attempted unauthorized action: ${entry.action} at ${entry.endpoint} - ${entry.details}`);
  }

  return newLog;
}

export function queryAuditLogs(
  filter?: {
    category?: string;
    userEmail?: string;
    status?: string;
    isSecurityAlert?: boolean;
    searchQuery?: string;
  }
): AuditLogEntry[] {
  let results = [...auditLogsStore];

  if (filter?.category && filter.category !== 'all') {
    results = results.filter(log => log.category === filter.category);
  }

  if (filter?.userEmail) {
    results = results.filter(log => log.userEmail.toLowerCase().includes(filter.userEmail!.toLowerCase()));
  }

  if (filter?.status && filter.status !== 'all') {
    results = results.filter(log => log.status === filter.status);
  }

  if (filter?.isSecurityAlert) {
    results = results.filter(log => log.isSecurityAlert === true || log.status === 'FORBIDDEN_DENIED');
  }

  if (filter?.searchQuery) {
    const q = filter.searchQuery.toLowerCase();
    results = results.filter(
      log =>
        log.userEmail.toLowerCase().includes(q) ||
        log.userName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.endpoint.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
    );
  }

  return results;
}
