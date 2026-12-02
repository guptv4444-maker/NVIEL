import {
  AdminAuthProfile,
  AdminOverviewData,
  AdminUserListItem,
  AdminRequestListItem,
  AdminOrderListItem,
  AdminCreatorListItem,
  AdminEmployeeRecord,
  AdminAuditLogEntry,
  AdminSupportTicket,
  AdminRole,
  PlatformEditableContent
} from '../types';
import { exportToExcel, exportToPdf } from '../utils/exportEngine';
import { getActiveSessionToken } from './sessionManager';

function getAdminAuthHeaders(email?: string, userId?: string, includeContentType = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getActiveSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-nviel-session-token'] = token;
  }
  if (email) {
    headers['x-nviel-user-email'] = email;
  }
  if (userId) {
    headers['x-nviel-user-id'] = userId;
  }
  return headers;
}

export interface AdminSessionState {
  profile: AdminAuthProfile | null;
  selectedRole: AdminRole;
  isDemoMode: boolean;
}

const EMPTY_OVERVIEW: AdminOverviewData = {
  role: 'EMPLOYEE',
  dateRange: '30d',
  timestamp: new Date(0).toISOString(),
  userMetrics: {
    totalUsers: 0,
    totalCustomers: 0,
    totalCreators: 0,
    totalSmallBusinesses: 0,
    activeUsers: 0,
    newUsers: 0,
    customerGrowthRatePercent: 0,
    creatorGrowthRatePercent: 0
  },
  requestMetrics: {
    totalRequests: 0,
    activeRequests: 0,
    completedRequests: 0,
    cancelledRequests: 0,
    unmatchedRequests: 0,
    requestResponseRate: 0,
    avgResponseTimeMinutes: 0,
    avgBidsPerRequest: 0
  },
  orderMetrics: {
    totalOrders: 0,
    completedOrders: 0,
    inProductionOrders: 0,
    disputedOrders: 0,
    cancelledOrders: 0,
    fulfillmentSuccessRate: 0,
    onTimeDeliveryRate: 0
  },
  marketplaceMetrics: {
    requestToOrderConversionRate: 0,
    repeatCustomerRatePercent: 0,
    activeCreatorsCount: 0,
    verifiedCreatorsCount: 0
  },
  cityWiseActivity: [],
  categoryWiseActivity: []
};

export async function verifyAdminSession(email?: string, userId?: string): Promise<AdminAuthProfile> {
  const unauthenticatedProfile: AdminAuthProfile = {
    userId: userId || '',
    email: email || '',
    name: '',
    role: 'EMPLOYEE',
    permissions: [],
    isAuthenticated: false
  };

  try {
    const res = await fetch('/api/admin/auth/verify-session', {
      method: 'POST',
      headers: getAdminAuthHeaders(email || '', userId || '', true),
      body: JSON.stringify({ email, userId })
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.auth) {
        return data.auth;
      }
    }
  } catch (err) {
    console.warn('Admin verification network error:', err);
  }

  return unauthenticatedProfile;
}

export async function fetchAdminOverview(email: string, dateRange: string = '30d'): Promise<AdminOverviewData> {
  const res = await fetch(`/api/admin/overview?dateRange=${dateRange}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to load admin overview (${res.status})`);
  }

  const json = await res.json();
  return json?.data || EMPTY_OVERVIEW;
}

export async function fetchAdminUsers(email: string, params?: { search?: string; role?: string; city?: string }): Promise<AdminUserListItem[]> {
  const query = new URLSearchParams();
  if (params?.search) query.append('search', params.search);
  if (params?.role) query.append('role', params.role);
  if (params?.city) query.append('city', params.city);

  const res = await fetch(`/api/admin/users?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch users (${res.status})`);
  }

  const json = await res.json();
  return json?.users || [];
}

export async function fetchAdminRequests(email: string, params?: { category?: string; status?: string; city?: string; search?: string }): Promise<AdminRequestListItem[]> {
  const query = new URLSearchParams();
  if (params?.category) query.append('category', params.category);
  if (params?.status) query.append('status', params.status);
  if (params?.city) query.append('city', params.city);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`/api/admin/requests?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch requests (${res.status})`);
  }

  const json = await res.json();
  return json?.requests || [];
}

export async function fetchAdminOrders(email: string, params?: { status?: string; category?: string; search?: string }): Promise<AdminOrderListItem[]> {
  const query = new URLSearchParams();
  if (params?.status) query.append('status', params.status);
  if (params?.category) query.append('category', params.category);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`/api/admin/orders?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch orders (${res.status})`);
  }

  const json = await res.json();
  return json?.orders || [];
}

export async function fetchAdminCreators(email: string, params?: { type?: string; city?: string; search?: string }): Promise<AdminCreatorListItem[]> {
  const query = new URLSearchParams();
  if (params?.type) query.append('type', params.type);
  if (params?.city) query.append('city', params.city);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`/api/admin/creators?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch creators (${res.status})`);
  }

  const json = await res.json();
  return json?.creators || [];
}

export async function fetchAdminBusinesses(email: string, params?: { city?: string; search?: string }): Promise<AdminCreatorListItem[]> {
  const query = new URLSearchParams();
  if (params?.city) query.append('city', params.city);
  if (params?.search) query.append('search', params.search);

  const res = await fetch(`/api/admin/businesses?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch businesses (${res.status})`);
  }

  const json = await res.json();
  return json?.businesses || [];
}

export async function fetchAdminSupportTickets(email: string, params?: { status?: string; priority?: string }): Promise<AdminSupportTicket[]> {
  const query = new URLSearchParams();
  if (params?.status) query.append('status', params.status);
  if (params?.priority) query.append('priority', params.priority);

  const res = await fetch(`/api/admin/support?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch support tickets (${res.status})`);
  }

  const json = await res.json();
  return json?.tickets || [];
}

/**
 * STRICT FOUNDER FINANCIAL API
 */
export async function fetchFounderFinancials(email: string): Promise<any> {
  const res = await fetch('/api/admin/financials', {
    headers: getAdminAuthHeaders(email)
  });

  if (res.status === 403) {
    throw new Error('FORBIDDEN_FINANCIAL: Employee accounts have zero financial visibility.');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to load financials (${res.status})`);
  }

  return await res.json();
}

/**
 * EMPLOYEE MANAGEMENT API (Founder Only)
 */
export async function fetchEmployeeList(email: string): Promise<AdminEmployeeRecord[]> {
  const res = await fetch('/api/admin/employees', {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to load employees (${res.status})`);
  }

  const json = await res.json();
  return json?.employees || [];
}

export async function createEmployee(email: string, data: Partial<AdminEmployeeRecord>): Promise<AdminEmployeeRecord> {
  const res = await fetch('/api/admin/employees', {
    method: 'POST',
    headers: getAdminAuthHeaders(email, undefined, true),
    body: JSON.stringify(data)
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.employee) {
    throw new Error(json?.error || `Failed to create employee (${res.status})`);
  }
  return json.employee;
}

export async function updateEmployee(email: string, employeeId: string, updates: Partial<AdminEmployeeRecord>): Promise<AdminEmployeeRecord> {
  const res = await fetch(`/api/admin/employees/${employeeId}`, {
    method: 'PATCH',
    headers: getAdminAuthHeaders(email, undefined, true),
    body: JSON.stringify(updates)
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.employee) {
    throw new Error(json?.error || `Failed to update employee (${res.status})`);
  }
  return json.employee;
}

export async function deleteEmployee(email: string, employeeId: string): Promise<boolean> {
  const res = await fetch(`/api/admin/employees/${employeeId}`, {
    method: 'DELETE',
    headers: getAdminAuthHeaders(email)
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Failed to delete employee (${res.status})`);
  }
  return Boolean(json.success ?? true);
}

/**
 * AUDIT LOGS API (Founder Only)
 */
export async function fetchAuditLogs(email: string, params?: { category?: string; isSecurityAlert?: boolean; searchQuery?: string }): Promise<AdminAuditLogEntry[]> {
  const query = new URLSearchParams();
  if (params?.category) query.append('category', params.category);
  if (params?.isSecurityAlert) query.append('isSecurityAlert', 'true');
  if (params?.searchQuery) query.append('searchQuery', params.searchQuery);

  const res = await fetch(`/api/admin/audit-logs?${query.toString()}`, {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to fetch audit logs (${res.status})`);
  }

  const json = await res.json();
  return json?.logs || [];
}

/**
 * LIVE PLATFORM CONTENT & REAL-TIME EDITING APIs
 */
export async function fetchPlatformContent(email: string): Promise<PlatformEditableContent> {
  const res = await fetch('/api/admin/content', {
    headers: getAdminAuthHeaders(email)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to load platform content (${res.status})`);
  }

  const json = await res.json();
  return (
    json?.content || {
      banners: [],
      categories: [],
      faqs: [],
      notices: []
    }
  );
}

export async function fetchPlatformContentHistory(email: string): Promise<any[]> {
  const res = await fetch('/api/admin/content/history', {
    headers: getAdminAuthHeaders(email)
  });
  if (!res.ok) {
    return [];
  }
  const json = await res.json();
  return json?.history || [];
}

export async function updatePlatformContentSection(
  email: string,
  section: 'banners' | 'categories' | 'faqs' | 'notices',
  items: any[],
  notes?: string
): Promise<{ success: boolean; content?: PlatformEditableContent; error?: string }> {
  try {
    const res = await fetch('/api/admin/content/update', {
      method: 'POST',
      headers: getAdminAuthHeaders(email, undefined, true),
      body: JSON.stringify({ section, items, notes })
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      return json;
    }
    return { success: false, error: json?.error || `Update failed (${res.status})` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error saving content update' };
  }
}

export async function rollbackPlatformContentVersion(
  email: string,
  versionId: string
): Promise<{ success: boolean; content?: PlatformEditableContent; error?: string }> {
  try {
    const res = await fetch('/api/admin/content/rollback', {
      method: 'POST',
      headers: getAdminAuthHeaders(email, undefined, true),
      body: JSON.stringify({ versionId })
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      return json;
    }
    return { success: false, error: json?.error || `Rollback failed (${res.status})` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error rolling back content' };
  }
}

/**
 * Multi-Format Client Data Export Generator (Excel .xlsx, PDF, CSV, JSON)
 */
export async function exportAdminDataset(
  email: string,
  datasetType: 'users' | 'requests' | 'orders' | 'creators' | 'businesses' | 'financials' | 'employees' | 'audit_logs',
  format: 'excel' | 'pdf' | 'csv' | 'json' = 'excel',
  authProfile?: AdminAuthProfile | null
) {
  const res = await fetch('/api/admin/export', {
    method: 'POST',
    headers: getAdminAuthHeaders(email, undefined, true),
    body: JSON.stringify({ datasetType })
  });

  if (res.status === 403) {
    throw new Error('FORBIDDEN_EXPORT: Employees cannot export financial reports.');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to export ${datasetType} (${res.status})`);
  }

  const json = await res.json();
  const rawData: any[] = json.export?.data || [];

  const currentProfile: AdminAuthProfile = authProfile || {
    userId: 'user',
    email,
    name: email || 'NVIEL Operations Staff',
    role: 'EMPLOYEE',
    permissions: ['VIEW_USER_ANALYTICS'],
    isAuthenticated: true
  };

  if (format === 'excel') {
    exportToExcel({
      datasetType,
      authProfile: currentProfile,
      data: rawData,
      title: `NVIEL Marketplace ${datasetType.toUpperCase()} Official Report`
    });
    return;
  }

  if (format === 'pdf') {
    exportToPdf({
      datasetType,
      authProfile: currentProfile,
      data: rawData,
      title: `NVIEL ${datasetType.toUpperCase()} Operational Report`
    });
    return;
  }

  if (format === 'json') {
    const blob = new Blob([JSON.stringify(rawData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nviel_${datasetType}_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const items = Array.isArray(rawData) ? rawData : [rawData];
  if (items.length > 0) {
    const headers = Object.keys(items[0]).filter(k => typeof items[0][k] !== 'object');
    const csvRows = [];
    csvRows.push(headers.join(','));

    for (const row of items) {
      const values = headers.map(header => {
        const val = row[header];
        const escaped = ('' + (val !== undefined && val !== null ? val : '')).replace(/"/g, '""');
        return `"${escaped}"`;
      });
      csvRows.push(values.join(','));
    }

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nviel_${datasetType}_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
