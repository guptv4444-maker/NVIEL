import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase';
import { getActiveSessionToken, getActiveSessionRole, getActiveSession } from './sessionManager';
import {
  CustomRequest,
  AppNotification,
  CreatorProfile,
  CustomerAddress,
  SupportTicket,
  GalleryProduct,
  CreatorBid,
  DeliveryPartnerProfile,
  DeliveryLifecycleStatus
} from '../types';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';
import { sendPhoneSystemNotification } from '../utils/phoneNotifier';

const REQUESTS_COLLECTION = 'requests';
const NOTIFICATIONS_COLLECTION = 'notifications';
const CREATORS_COLLECTION = 'creators';
const ADDRESSES_COLLECTION = 'addresses';
const SUPPORT_TICKETS_COLLECTION = 'support_tickets';

let syncTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleServerMarketplaceSync(payload: { requests?: CustomRequest[]; creators?: CreatorProfile[] }) {
  if (typeof window === 'undefined') return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const token = getActiveSessionToken();
    if (!token) return;
    fetch('/api/marketplace/sync-state', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    }).catch(() => {});
  }, 450);
}

function upsertRequestInLocalCache(reqItem: CustomRequest): CustomRequest[] {
  try {
    const saved = localStorage.getItem('nviel_requests');
    const list: CustomRequest[] = saved ? JSON.parse(saved) : [];
    const idx = list.findIndex((r) => r.id === reqItem.id);
    const next = idx >= 0
      ? list.map((r, i) => (i === idx ? { ...r, ...reqItem } : r))
      : [reqItem, ...list];
    localStorage.setItem('nviel_requests', JSON.stringify(next));
    return next;
  } catch {
    return [reqItem];
  }
}

function upsertCreatorInLocalCache(creator: CreatorProfile): CreatorProfile[] {
  try {
    const saved = localStorage.getItem('nviel_creators');
    const list: CreatorProfile[] = saved ? JSON.parse(saved) : [];
    const idx = list.findIndex((c) => c.id === creator.id);
    const next = idx >= 0
      ? list.map((c, i) => (i === idx ? { ...c, ...creator } : c))
      : [creator, ...list];
    localStorage.setItem('nviel_creators', JSON.stringify(next));
    return next;
  } catch {
    return [creator];
  }
}

function upsertGalleryInLocalCache(product: GalleryProduct): GalleryProduct[] {
  try {
    const saved = localStorage.getItem('nviel_gallery_items');
    const list: GalleryProduct[] = saved ? JSON.parse(saved) : [];
    const idx = list.findIndex((p) => p.id === product.id);
    const next = idx >= 0
      ? list.map((p, i) => (i === idx ? { ...p, ...product } : p))
      : [product, ...list];
    localStorage.setItem('nviel_gallery_items', JSON.stringify(next));
    return next;
  } catch {
    return [product];
  }
}

let sharedMarketplaceEs: EventSource | null = null;
let sharedEsBoundSession = false;

export function ensureMarketplaceStream(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;

  if (!sharedEsBoundSession) {
    sharedEsBoundSession = true;
    window.addEventListener('nviel_session_changed', () => {
      if (sharedMarketplaceEs) {
        sharedMarketplaceEs.close();
        sharedMarketplaceEs = null;
      }
      ensureMarketplaceStream();
    });
  }

  if (sharedMarketplaceEs && sharedMarketplaceEs.readyState !== EventSource.CLOSED) {
    return;
  }

  try {
    const token = getActiveSessionToken();
    const url = token
      ? `/api/marketplace/stream?token=${encodeURIComponent(token)}`
      : '/api/marketplace/stream';
    const es = new EventSource(url, { withCredentials: true });
    sharedMarketplaceEs = es;

    es.addEventListener('request:upserted', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.request?.id) {
          upsertRequestInLocalCache(data.request);
          window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: data.request }));
        }
      } catch {}
    });

    es.addEventListener('request:bid', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.request?.id) {
          upsertRequestInLocalCache(data.request);
          window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: data.request }));
        }
      } catch {}
    });

    es.addEventListener('creator:upserted', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.creator?.id) {
          upsertCreatorInLocalCache(data.creator);
          window.dispatchEvent(new CustomEvent('nviel_creators_remote_update', { detail: data.creator }));
        }
      } catch {}
    });

    es.addEventListener('gallery:upserted', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.product?.id) {
          upsertGalleryInLocalCache(data.product);
          window.dispatchEvent(new Event('nviel_gallery_updated'));
        }
      } catch {}
    });

    es.addEventListener('gallery:deleted', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.id) {
          const saved = localStorage.getItem('nviel_gallery_items');
          if (saved) {
            const list: GalleryProduct[] = JSON.parse(saved);
            localStorage.setItem('nviel_gallery_items', JSON.stringify(list.filter((p) => p.id !== data.id)));
          }
          window.dispatchEvent(new Event('nviel_gallery_updated'));
        }
      } catch {}
    });

    es.addEventListener('chat:message', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.requestId && data?.message) {
          window.dispatchEvent(new CustomEvent('nviel_chat_remote_message', { detail: data }));
        }
      } catch {}
    });

    es.addEventListener('chat:typing', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.requestId) {
          window.dispatchEvent(new CustomEvent('nviel_chat_typing', { detail: data }));
        }
      } catch {}
    });

    es.addEventListener('chat:price_locked', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.request?.id) {
          upsertRequestInLocalCache(data.request);
          window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: data.request }));
        }
        if (data?.requestId) {
          window.dispatchEvent(new CustomEvent('nviel_chat_price_locked', { detail: data }));
        }
      } catch {}
    });

    es.addEventListener('chat:presence', (evt: MessageEvent) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.userId) {
          window.dispatchEvent(new CustomEvent('nviel_chat_presence', { detail: data }));
        }
      } catch {}
    });
  } catch {
    // Non-fatal
  }
}

let bootstrapPromise: Promise<{
  requests?: CustomRequest[];
  creators?: CreatorProfile[];
  galleryProducts?: GalleryProduct[];
} | null> | null = null;
let lastBootstrapAt = 0;

export async function fetchMarketplaceBootstrap(force = false): Promise<{
  requests?: CustomRequest[];
  creators?: CreatorProfile[];
  galleryProducts?: GalleryProduct[];
} | null> {
  if (typeof window === 'undefined') return null;
  const now = Date.now();
  if (!force && bootstrapPromise && now - lastBootstrapAt < 2500) {
    return bootstrapPromise;
  }
  lastBootstrapAt = now;
  bootstrapPromise = (async () => {
    try {
      const res = await fetch('/api/marketplace/bootstrap', {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data?.success) return null;

      if (Array.isArray(data.requests)) {
        data.requests.forEach((r: CustomRequest) => {
          if (r?.id) upsertRequestInLocalCache(r);
        });
      }
      if (Array.isArray(data.creators)) {
        data.creators.forEach((c: CreatorProfile) => {
          if (c?.id) upsertCreatorInLocalCache(c);
        });
      }
      if (Array.isArray(data.galleryProducts)) {
        try {
          const saved = localStorage.getItem('nviel_gallery_items');
          const localList: GalleryProduct[] = saved ? JSON.parse(saved) : [];
          const map = new Map<string, GalleryProduct>();
          localList.forEach((p) => { if (p?.id) map.set(p.id, p); });
          data.galleryProducts.forEach((p: GalleryProduct) => { if (p?.id) map.set(p.id, { ...map.get(p.id), ...p }); });
          localStorage.setItem('nviel_gallery_items', JSON.stringify(Array.from(map.values())));
          window.dispatchEvent(new Event('nviel_gallery_updated'));
        } catch {}
      }

      return data;
    } catch {
      return null;
    }
  })();

  return bootstrapPromise;
}

const CREATOR_PUBLIC_PII_FIELDS = [
  'email',
  'phone',
  'whatsappNumber',
  'workshopAddress',
  'address',
  'pincode',
  'bankDetails',
  'bankAccount',
  'aadhaarNumber',
  'aadhaarFrontUrl',
  'aadhaarBackUrl',
  'panNumber'
] as const;

const REQUEST_PUBLIC_PII_FIELDS = [
  'customerEmail',
  'customerPhone',
  'deliveryAddress',
  'customerPincode',
  'customerLocationAddress',
  'smsRecipientPhone'
] as const;

function cleanUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function stripCreatorPiiForFirestore(creator: Partial<CreatorProfile>): Record<string, any> {
  const sanitized: Record<string, any> = { ...creator };
  for (const field of CREATOR_PUBLIC_PII_FIELDS) {
    delete sanitized[field];
  }
  return cleanUndefined(sanitized);
}

export function stripRequestPiiForFirestore(req: Partial<CustomRequest>): Record<string, any> {
  const sanitized: Record<string, any> = { ...req };
  for (const field of REQUEST_PUBLIC_PII_FIELDS) {
    delete sanitized[field];
  }
  if (Array.isArray(sanitized.bids)) {
    sanitized.bids = sanitized.bids.map((b: any) => {
      if (!b || typeof b !== 'object') return b;
      const { creatorEmail: _ce, creatorPhone: _cp, ...safeBid } = b;
      return cleanUndefined(safeBid);
    });
  }
  if (sanitized.deliveryLogistics && typeof sanitized.deliveryLogistics === 'object') {
    const {
      riderPhone: _rp,
      otpForDelivery: _otp,
      pickupOtp: _potp,
      senderAddress: _sa,
      recipientAddress: _ra,
      ...safeLogistics
    } = sanitized.deliveryLogistics;
    sanitized.deliveryLogistics = cleanUndefined(safeLogistics);
  }
  return cleanUndefined(sanitized);
}

function getAuthHeaders(): Record<string, string> {
  const token = getActiveSessionToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-nviel-session-token'] = token;
  }
  return headers;
}

export function subscribeToLiveRequests(
  callback: (requests: CustomRequest[]) => void
): () => void {
  // Helper to get all locally stored requests including user-specific stores
  const getCombinedLocalRequests = (): CustomRequest[] => {
    const map = new Map<string, CustomRequest>();
    try {
      const saved = localStorage.getItem('nviel_requests');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((r) => { if (r && r.id) map.set(r.id, r); });
        }
      }
    } catch {}

    // Check all user-specific request stores in localStorage
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('nviel_requests_')) {
          const userSaved = localStorage.getItem(key);
          if (userSaved) {
            const parsed = JSON.parse(userSaved);
            if (Array.isArray(parsed)) {
              parsed.forEach((r) => { if (r && r.id && !map.has(r.id)) map.set(r.id, r); });
            }
          }
        }
      }
    } catch {}

    return Array.from(map.values());
  };

  // 1. Initial cached yield (real user data only, never mock data)
  try {
    const localCombined = getCombinedLocalRequests();
    callback(localCombined);
  } catch {
    callback([]);
  }

  let firestoreUnsubscribe: (() => void) | null = null;
  let cancelled = false;

  ensureMarketplaceStream();

  const hydrateFromServer = async (force = false) => {
    const data = await fetchMarketplaceBootstrap(force);
    if (!cancelled && data && Array.isArray(data.requests)) {
      callback(getCombinedLocalRequests());
    }
  };
  hydrateFromServer(false);

  const handleRemoteUpdate = () => {
    if (!cancelled) {
      callback(getCombinedLocalRequests());
    }
  };
  const handleSessionChanged = () => {
    if (!cancelled) {
      hydrateFromServer(true);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('nviel_requests_remote_update', handleRemoteUpdate);
    window.addEventListener('nviel_session_changed', handleSessionChanged);
  }

  const attachSnapshotForUser = async (fbUser: any) => {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    if (!fbUser || !db || cancelled) return;

    try {
      const sessionRole = getActiveSessionRole();
      const isAdminUser = sessionRole === 'FOUNDER' || sessionRole === 'EMPLOYEE';
      const isCreatorUser =
        sessionRole === 'INDIVIDUAL_CREATOR' ||
        sessionRole === 'SMALL_BUSINESS';

      if (cancelled) return;

      const queries = isAdminUser
        ? [query(collection(db, REQUESTS_COLLECTION))]
        : isCreatorUser
        ? [
            query(collection(db, REQUESTS_COLLECTION), where('status', 'in', ['open', 'bidding'])),
            query(
              collection(db, REQUESTS_COLLECTION),
              where('currentAssignedCreatorId', 'in', [fbUser.uid, `creator-${fbUser.uid}`])
            )
          ]
        : [query(collection(db, REQUESTS_COLLECTION), where('customerId', '==', fbUser.uid))];

      const bucketResults = new Map<number, CustomRequest[]>();
      const unsubs: (() => void)[] = [];

      const publishMerged = () => {
        const mergedMap = new Map<string, CustomRequest>();
        bucketResults.forEach((items) => {
          items.forEach((r) => mergedMap.set(r.id, r));
        });

        const localCombined = getCombinedLocalRequests();
        localCombined.forEach((lr) => {
          if (lr && lr.id) {
            if (!mergedMap.has(lr.id)) {
              mergedMap.set(lr.id, lr);
            } else {
              mergedMap.set(lr.id, { ...lr, ...mergedMap.get(lr.id)! });
            }
          }
        });

        const finalList = Array.from(mergedMap.values());
        finalList.sort((a, b) => {
          const timeA = a.id.startsWith('req-') ? parseInt(a.id.replace('req-', ''), 10) || 0 : 0;
          const timeB = b.id.startsWith('req-') ? parseInt(b.id.replace('req-', ''), 10) || 0 : 0;
          return timeB - timeA;
        });

        try {
          localStorage.setItem('nviel_requests', JSON.stringify(finalList));
        } catch {}
        if (finalList.length > 0) {
          scheduleServerMarketplaceSync({ requests: finalList });
        }
        callback(finalList);
      };

      queries.forEach((q, idx) => {
        const unsub = onSnapshot(
          q,
          (snapshot) => {
            const list: CustomRequest[] = [];
            if (!snapshot.empty) {
              snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                list.push({
                  ...data,
                  id: docSnap.id
                } as CustomRequest);
              });
            }
            bucketResults.set(idx, list);
            publishMerged();
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, REQUESTS_COLLECTION);
            } catch (handledErr) {
              console.error(handledErr);
            }
            try {
              const localCombined = getCombinedLocalRequests();
              callback(localCombined);
            } catch {
              callback([]);
            }
          }
        );
        unsubs.push(unsub);
      });

      firestoreUnsubscribe = () => {
        unsubs.forEach((u) => u());
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, REQUESTS_COLLECTION);
    }
  };

  let authUnsubscribe: () => void = () => {};
  try {
    if (auth) {
      authUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser) {
          if (firestoreUnsubscribe) {
            firestoreUnsubscribe();
            firestoreUnsubscribe = null;
          }
          return;
        }
        attachSnapshotForUser(fbUser);
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, REQUESTS_COLLECTION);
  }

  return () => {
    cancelled = true;
    authUnsubscribe();
    if (typeof window !== 'undefined') {
      window.removeEventListener('nviel_requests_remote_update', handleRemoteUpdate);
      window.removeEventListener('nviel_session_changed', handleSessionChanged);
    }
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  };
}

export async function saveRequestToFirestore(request: CustomRequest): Promise<CustomRequest | void> {
  // 1. Always update general local cache first
  try {
    const saved = localStorage.getItem('nviel_requests');
    let list: CustomRequest[] = saved ? JSON.parse(saved) : [];
    const idx = list.findIndex(r => r.id === request.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...request };
    } else {
      list = [request, ...list];
    }
    localStorage.setItem('nviel_requests', JSON.stringify(list));
    scheduleServerMarketplaceSync({ requests: list });
  } catch {}

  // 2. Always persist to user-specific local storage bucket if email exists
  if (request.customerEmail) {
    try {
      const userKey = `nviel_requests_${request.customerEmail.toLowerCase().trim()}`;
      const userSaved = localStorage.getItem(userKey);
      let uList: CustomRequest[] = userSaved ? JSON.parse(userSaved) : [];
      const uIdx = uList.findIndex(r => r.id === request.id);
      if (uIdx >= 0) {
        uList[uIdx] = { ...uList[uIdx], ...request };
      } else {
        uList = [request, ...uList];
      }
      localStorage.setItem(userKey, JSON.stringify(uList));
    } catch {}
  }

  let effectiveRequest: CustomRequest = request;

  // 3. Persist to server Marketplace API (handles email/phone/Google sessions + SSE broadcast + authoritative geo-cascade dispatch)
  const token = getActiveSessionToken();
  if (token) {
    try {
      const res = await fetch('/api/marketplace/requests', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ request })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.request) {
        effectiveRequest = { ...request, ...data.request };
        upsertRequestInLocalCache(effectiveRequest);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: effectiveRequest }));
        }
      }
    } catch {}
  }

  // 4. Write sanitized (PII-free) payload to client Firestore
  try {
    const fbUid = auth?.currentUser?.uid;
    const sessionRole = getActiveSessionRole();
    const isCreatorOrAdminSession =
      sessionRole === 'INDIVIDUAL_CREATOR' ||
      sessionRole === 'SMALL_BUSINESS' ||
      sessionRole === 'FOUNDER' ||
      sessionRole === 'EMPLOYEE';

    const safeRequest = stripRequestPiiForFirestore(effectiveRequest);

    // If current user is a creator/admin updating someone else's request (or an untagged seeded request), proxy via server Admin SDK
    if (isCreatorOrAdminSession && (!fbUid || !effectiveRequest.customerId || effectiveRequest.customerId !== fbUid)) {
      if (token) {
        await fetch(`/api/requests/${encodeURIComponent(effectiveRequest.id)}/creator-update`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ updateData: safeRequest })
        });
      }
      return effectiveRequest;
    }

    if (!fbUid) return effectiveRequest;

    const ownerUid = effectiveRequest.customerId || fbUid;
    if (ownerUid !== fbUid) {
      if (token) {
        await fetch(`/api/requests/${encodeURIComponent(effectiveRequest.id)}/creator-update`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ updateData: safeRequest })
        });
      }
      return effectiveRequest;
    }

    await setDoc(
      doc(db, REQUESTS_COLLECTION, effectiveRequest.id),
      {
        ...safeRequest,
        customerId: fbUid,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${REQUESTS_COLLECTION}/${request.id}`);
  }
  return effectiveRequest;
}

export async function submitRequestBidSync(
  requestId: string,
  bid: CreatorBid
): Promise<{ success: boolean; request?: CustomRequest }> {
  const token = getActiveSessionToken();
  if (token) {
    try {
      const res = await fetch(`/api/marketplace/requests/${encodeURIComponent(requestId)}/bid`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ bid })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.request) {
        upsertRequestInLocalCache(data.request);
        return { success: true, request: data.request };
      }
    } catch {}
  }
  return { success: false };
}

export async function updateRequestInFirestore(
  requestId: string,
  updateData: Partial<CustomRequest>
): Promise<void> {
  let cachedCustomerId: string | undefined;
  let mergedRequestForServer: CustomRequest | null = null;

  // Always update local cache first
  try {
    const saved = localStorage.getItem('nviel_requests');
    if (saved) {
      const list: CustomRequest[] = JSON.parse(saved);
      const idx = list.findIndex(r => r.id === requestId);
      if (idx >= 0) {
        cachedCustomerId = list[idx].customerId;
        list[idx] = { ...list[idx], ...updateData };
        mergedRequestForServer = list[idx];
        localStorage.setItem('nviel_requests', JSON.stringify(list));

        // Also update in user-specific storage if present
        const email = list[idx].customerEmail;
        if (email) {
          const userKey = `nviel_requests_${email.toLowerCase().trim()}`;
          const userSaved = localStorage.getItem(userKey);
          if (userSaved) {
            const uList: CustomRequest[] = JSON.parse(userSaved);
            const uIdx = uList.findIndex(r => r.id === requestId);
            if (uIdx >= 0) {
              uList[uIdx] = { ...uList[uIdx], ...updateData };
              localStorage.setItem(userKey, JSON.stringify(uList));
            }
          }
        }
      }
    }
  } catch {}

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch('/api/marketplace/requests', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ request: mergedRequestForServer || { id: requestId, ...updateData } })
      });
    } catch {}
  }

  try {
    const fbUid = auth?.currentUser?.uid;
    const sessionRole = getActiveSessionRole();
    const isCreatorOrAdminSession =
      sessionRole === 'INDIVIDUAL_CREATOR' ||
      sessionRole === 'SMALL_BUSINESS' ||
      sessionRole === 'FOUNDER' ||
      sessionRole === 'EMPLOYEE';

    const safeUpdate = stripRequestPiiForFirestore(updateData);

    if (isCreatorOrAdminSession && (!fbUid || !cachedCustomerId || cachedCustomerId !== fbUid)) {
      if (token) {
        await fetch(`/api/requests/${encodeURIComponent(requestId)}/creator-update`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ updateData: safeUpdate })
        });
      }
      return;
    }

    if (!fbUid) return;

    if (cachedCustomerId && cachedCustomerId !== fbUid) {
      if (token) {
        await fetch(`/api/requests/${encodeURIComponent(requestId)}/creator-update`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ updateData: safeUpdate })
        });
      }
      return;
    }

    await setDoc(
      doc(db, REQUESTS_COLLECTION, requestId),
      {
        ...safeUpdate,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${REQUESTS_COLLECTION}/${requestId}`);
  }
}

const ALLOWED_NOTIFICATION_FIRESTORE_KEYS = [
  'id',
  'userId',
  'recipientId',
  'recipientRole',
  'recipientEmail',
  'recipientType',
  'type',
  'title',
  'message',
  'timestamp',
  'read',
  'requestId',
  'category',
  'bookedSlot',
  'smsPreview',
  'pushPreview',
  'createdAt',
  'created_at'
] as const;

function sanitizeNotificationForFirestore(
  notif: Record<string, any>
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of ALLOWED_NOTIFICATION_FIRESTORE_KEYS) {
    if (notif[key] !== undefined) {
      out[key] = notif[key];
    }
  }
  return out;
}

const recentLocalDispatchIds = new Set<string>();
function markLocallyDispatched(notifId: string) {
  recentLocalDispatchIds.add(notifId);
  setTimeout(() => {
    recentLocalDispatchIds.delete(notifId);
  }, 30000);
}

function getNotificationSortTime(n: AppNotification): number {
  const iso = n.createdAt || n.created_at;
  if (iso) {
    const parsed = Date.parse(iso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (n.id?.startsWith('notif-')) {
    const parts = n.id.split('-');
    const numeric = parseInt(parts[1] || '', 10);
    if (!Number.isNaN(numeric)) return numeric;
  }
  return 0;
}

function filterNotificationsForUser(
  rawNotifs: AppNotification[],
  userRole?: string,
  userId?: string,
  fbUid?: string,
  userEmail?: string
): AppNotification[] {
  const emailLower = userEmail?.trim().toLowerCase();
  const seenSystemTitles = new Set<string>();

  return rawNotifs.filter((n) => {
    if (!n || !n.id) return false;

    if (n.type === 'system') {
      const key = (n.title || '').trim().toLowerCase();
      if (seenSystemTitles.has(key)) return false;
      seenSystemTitles.add(key);
      return true;
    }

    if (userRole === 'customer' && n.recipientRole === 'creator') {
      return false;
    }
    if (userRole === 'creator' && n.recipientRole === 'customer') {
      return false;
    }

    const notifRecId = n.recipientId?.trim();
    const notifRecEmail = n.recipientEmail?.trim().toLowerCase();

    if (notifRecId || notifRecEmail) {
      const matchesId =
        Boolean(notifRecId) &&
        ((userId && (notifRecId === userId || notifRecId === `creator-${userId}`)) ||
          (fbUid && (notifRecId === fbUid || notifRecId === `creator-${fbUid}`)) ||
          (emailLower && notifRecId!.toLowerCase() === emailLower));
      const matchesEmail = Boolean(notifRecEmail && emailLower && notifRecEmail === emailLower);
      if (!matchesId && !matchesEmail) {
        return false;
      }
    }

    return true;
  });
}

export interface ServerNotificationPreferences {
  userId?: string;
  pushEnabled: boolean;
  soundEnabled: boolean;
  emailEnabled: boolean;
  newOrderAlerts: boolean;
  chatOffers: boolean;
  escrowUpdates: boolean;
  orderTracking: boolean;
  targetEmail?: string;
  updatedAt?: string;
}

export interface NotificationCapabilities {
  emailConfigured: boolean;
  smsConfigured: boolean;
}

export function subscribeToLiveNotifications(
  userRole?: string,
  userIdOrCallback?: string | ((notifs: AppNotification[]) => void),
  userEmail?: string,
  callbackArg?: (notifs: AppNotification[]) => void
): () => void {
  const callback = typeof userIdOrCallback === 'function' ? userIdOrCallback : callbackArg;
  const userId = typeof userIdOrCallback === 'string' ? userIdOrCallback : undefined;
  if (!callback) return () => {};

  const serverNotifsMap = new Map<string, AppNotification>();
  const firestoreNotifsMap = new Map<string, AppNotification>();
  const dismissedIds = new Set<string>();
  let currentFbUid: string | undefined = auth?.currentUser?.uid;
  let cancelled = false;
  let firestoreUnsubscribe: (() => void) | null = null;
  let eventSource: EventSource | null = null;

  const publishMerged = () => {
    if (cancelled) return;
    const mergedMap = new Map<string, AppNotification>();

    // Seed with existing local cache only when server hasn't returned anything yet,
    // or preserve locally created unsynced notifications
    firestoreNotifsMap.forEach((n, id) => {
      if (!dismissedIds.has(id)) mergedMap.set(id, n);
    });

    serverNotifsMap.forEach((n, id) => {
      if (dismissedIds.has(id)) return;
      const existing = mergedMap.get(id);
      if (existing) {
        mergedMap.set(id, {
          ...existing,
          ...n,
          read: Boolean(existing.read || n.read)
        });
      } else {
        mergedMap.set(id, n);
      }
    });

    const filtered = filterNotificationsForUser(
      Array.from(mergedMap.values()),
      userRole,
      userId,
      currentFbUid,
      userEmail
    ).sort((a, b) => getNotificationSortTime(b) - getNotificationSortTime(a));

    try {
      localStorage.setItem('nviel_notifications', JSON.stringify(filtered));
    } catch {}
    callback(filtered);
  };

  // 1. Immediate cached yield filtered for current user
  try {
    const saved = localStorage.getItem('nviel_notifications');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const initialFiltered = filterNotificationsForUser(
          parsed,
          userRole,
          userId,
          currentFbUid,
          userEmail
        );
        callback(initialFiltered);
      }
    }
  } catch {}

  const closeEventSource = () => {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  };

  const attachServerStream = async () => {
    closeEventSource();
    if (cancelled || typeof window === 'undefined') return;
    const token = getActiveSessionToken();
    if (!token) return;

    // Initial authoritative fetch via REST
    try {
      const res = await fetch('/api/notifications', {
        headers: getAuthHeaders(),
        credentials: 'include'
      });
      if (res.ok && !cancelled) {
        const data = await res.json().catch(() => null);
        if (data?.success && Array.isArray(data.notifications)) {
          serverNotifsMap.clear();
          data.notifications.forEach((n: AppNotification) => {
            if (n && n.id) serverNotifsMap.set(n.id, n);
          });
          publishMerged();
        }
      }
    } catch {
      // Non-fatal; SSE or Firestore snapshot will continue
    }

    if (cancelled || typeof EventSource === 'undefined') return;

    try {
      const streamUrl = `/api/notifications/stream?token=${encodeURIComponent(token)}`;
      const es = new EventSource(streamUrl, { withCredentials: true });
      eventSource = es;

      es.addEventListener('init', (evt: MessageEvent) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(evt.data);
          if (Array.isArray(payload?.notifications)) {
            serverNotifsMap.clear();
            payload.notifications.forEach((n: AppNotification) => {
              if (n && n.id) serverNotifsMap.set(n.id, n);
            });
            publishMerged();
          }
        } catch {}
      });

      es.addEventListener('notification:created', (evt: MessageEvent) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(evt.data);
          const incoming: AppNotification | undefined = payload?.notification;
          if (!incoming || !incoming.id) return;

          const isAlreadyKnown = serverNotifsMap.has(incoming.id);
          dismissedIds.delete(incoming.id);
          serverNotifsMap.set(incoming.id, incoming);
          publishMerged();

          if (!isAlreadyKnown && !recentLocalDispatchIds.has(incoming.id) && !incoming.read) {
            sendPhoneSystemNotification(incoming.title, incoming.message, {
              requestId: incoming.requestId,
              notificationId: incoming.id,
              recipientRole: incoming.recipientRole
            });
            window.dispatchEvent(new CustomEvent('nviel_remote_notification', { detail: incoming }));
          }
        } catch {}
      });

      es.addEventListener('notification:updated', (evt: MessageEvent) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(evt.data);
          if (!payload?.id) return;
          const sExisting = serverNotifsMap.get(payload.id);
          if (sExisting) {
            serverNotifsMap.set(payload.id, { ...sExisting, read: Boolean(payload.read) });
          }
          const fExisting = firestoreNotifsMap.get(payload.id);
          if (fExisting) {
            firestoreNotifsMap.set(payload.id, { ...fExisting, read: Boolean(payload.read) });
          }
          publishMerged();
        } catch {}
      });

      es.addEventListener('notification:read_all', () => {
        if (cancelled) return;
        serverNotifsMap.forEach((n, id) => {
          serverNotifsMap.set(id, { ...n, read: true });
        });
        firestoreNotifsMap.forEach((n, id) => {
          firestoreNotifsMap.set(id, { ...n, read: true });
        });
        publishMerged();
      });

      es.addEventListener('notification:deleted', (evt: MessageEvent) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(evt.data);
          if (!payload?.id) return;
          dismissedIds.add(payload.id);
          serverNotifsMap.delete(payload.id);
          firestoreNotifsMap.delete(payload.id);
          publishMerged();
        } catch {}
      });
    } catch {
      // Fallback to REST + Firestore snapshot
    }
  };

  attachServerStream();

  const handleSessionChanged = () => {
    if (!cancelled) {
      serverNotifsMap.clear();
      attachServerStream();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('nviel_session_changed', handleSessionChanged);
  }

  const attachSnapshot = async (fbUser: any) => {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    currentFbUid = fbUser?.uid;
    if (!fbUser || !db || cancelled) return;

    try {
      const sessionRole = getActiveSessionRole();
      const isAdminUser = sessionRole === 'FOUNDER';

      if (cancelled) return;

      const q = isAdminUser
        ? query(collection(db, NOTIFICATIONS_COLLECTION))
        : query(
            collection(db, NOTIFICATIONS_COLLECTION),
            where('recipientId', 'in', [fbUser.uid, `creator-${fbUser.uid}`])
          );

      firestoreUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          firestoreNotifsMap.clear();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            firestoreNotifsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id
            } as AppNotification);
          });
          publishMerged();
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, NOTIFICATIONS_COLLECTION);
          } catch (handledErr) {
            console.error(handledErr);
          }
        }
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, NOTIFICATIONS_COLLECTION);
      } catch (handledErr) {
        console.error(handledErr);
      }
    }
  };

  let authUnsubscribe: () => void = () => {};
  try {
    if (auth) {
      authUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser) {
          currentFbUid = undefined;
          if (firestoreUnsubscribe) {
            firestoreUnsubscribe();
            firestoreUnsubscribe = null;
          }
          firestoreNotifsMap.clear();
          return;
        }
        attachSnapshot(fbUser);
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, NOTIFICATIONS_COLLECTION);
  }

  return () => {
    cancelled = true;
    authUnsubscribe();
    closeEventSource();
    if (typeof window !== 'undefined') {
      window.removeEventListener('nviel_session_changed', handleSessionChanged);
    }
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  };
}

export async function pushNotificationToFirestore(notif: AppNotification): Promise<void> {
  const nowIso = new Date().toISOString();
  const normalizedNotif: AppNotification = {
    ...notif,
    createdAt: notif.createdAt || nowIso,
    created_at: notif.created_at || notif.createdAt || nowIso
  };

  markLocallyDispatched(normalizedNotif.id);

  try {
    const saved = localStorage.getItem('nviel_notifications');
    let list: AppNotification[] = saved ? JSON.parse(saved) : [];
    list = [normalizedNotif, ...list.filter((n) => n.id !== normalizedNotif.id)];
    localStorage.setItem('nviel_notifications', JSON.stringify(list));
  } catch {}

  try {
    const token = getActiveSessionToken();
    const fbUid = auth?.currentUser?.uid;
    const isOwnNotif = Boolean(
      fbUid &&
        (!normalizedNotif.recipientId ||
          normalizedNotif.recipientId === fbUid ||
          normalizedNotif.recipientId === `creator-${fbUid}`)
    );

    if (token) {
      await fetch('/api/notifications/dispatch', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ notification: normalizedNotif })
      });
    } else if (fbUid && isOwnNotif) {
      await setDoc(
        doc(db, NOTIFICATIONS_COLLECTION, normalizedNotif.id),
        sanitizeNotificationForFirestore({
          ...normalizedNotif,
          userId: fbUid,
          recipientId: normalizedNotif.recipientId || fbUid
        }),
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${NOTIFICATIONS_COLLECTION}/${notif.id}`);
  }
}

export async function markNotificationReadSync(notif: AppNotification): Promise<void> {
  try {
    const saved = localStorage.getItem('nviel_notifications');
    if (saved) {
      const list: AppNotification[] = JSON.parse(saved);
      localStorage.setItem(
        'nviel_notifications',
        JSON.stringify(list.map((n) => (n.id === notif.id ? { ...n, read: true } : n)))
      );
    }
  } catch {}

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(notif.id)}/read`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
    } catch {}
  }

  try {
    const fbUid = auth?.currentUser?.uid;
    const isOwnNotif = Boolean(
      fbUid &&
        (!notif.recipientId ||
          notif.recipientId === fbUid ||
          notif.recipientId === `creator-${fbUid}`)
    );
    if (fbUid && isOwnNotif) {
      await setDoc(
        doc(db, NOTIFICATIONS_COLLECTION, notif.id),
        sanitizeNotificationForFirestore({ ...notif, userId: fbUid, read: true }),
        { merge: true }
      );
    }
  } catch {}
}

export async function markAllNotificationsReadSync(notifs: AppNotification[]): Promise<void> {
  try {
    const saved = localStorage.getItem('nviel_notifications');
    if (saved) {
      const list: AppNotification[] = JSON.parse(saved);
      localStorage.setItem(
        'nviel_notifications',
        JSON.stringify(list.map((n) => ({ ...n, read: true })))
      );
    }
  } catch {}

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch('/api/notifications/read-all', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
    } catch {}
  }

  const fbUid = auth?.currentUser?.uid;
  if (fbUid) {
    const ownUnread = notifs.filter(
      (n) =>
        !n.read &&
        (!n.recipientId || n.recipientId === fbUid || n.recipientId === `creator-${fbUid}`)
    );
    await Promise.all(
      ownUnread.slice(0, 20).map((n) =>
        setDoc(
          doc(db, NOTIFICATIONS_COLLECTION, n.id),
          sanitizeNotificationForFirestore({ ...n, userId: fbUid, read: true }),
          { merge: true }
        ).catch(() => {})
      )
    );
  }
}

export async function dismissNotificationSync(notifId: string): Promise<void> {
  try {
    const saved = localStorage.getItem('nviel_notifications');
    if (saved) {
      const list: AppNotification[] = JSON.parse(saved);
      localStorage.setItem(
        'nviel_notifications',
        JSON.stringify(list.filter((n) => n.id !== notifId))
      );
    }
  } catch {}

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(notifId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
    } catch {}
  }

  try {
    if (auth?.currentUser?.uid) {
      await deleteDoc(doc(db, NOTIFICATIONS_COLLECTION, notifId));
    }
  } catch {}
}

export async function fetchNotificationsBootstrap(): Promise<{
  success: boolean;
  notifications?: AppNotification[];
  unreadCount?: number;
  preferences?: ServerNotificationPreferences;
  capabilities?: NotificationCapabilities;
}> {
  const token = getActiveSessionToken();
  if (!token) return { success: false };
  try {
    const res = await fetch('/api/notifications', {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (!res.ok) return { success: false };
    return await res.json();
  } catch {
    return { success: false };
  }
}

export async function saveNotificationPreferencesSync(
  prefs: Partial<ServerNotificationPreferences>
): Promise<{ success: boolean; preferences?: ServerNotificationPreferences }> {
  const token = getActiveSessionToken();
  if (!token) return { success: false };
  try {
    const res = await fetch('/api/notifications/preferences', {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(prefs)
    });
    if (!res.ok) return { success: false };
    return await res.json();
  } catch {
    return { success: false };
  }
}

export function subscribeToLiveCreators(
  callback: (creators: CreatorProfile[]) => void
): () => void {
  const yieldLocalCreators = () => {
    try {
      const saved = localStorage.getItem('nviel_creators');
      if (saved) {
        const parsed = JSON.parse(saved);
        callback(Array.isArray(parsed) ? parsed : []);
        return;
      }
    } catch {}
    callback([]);
  };

  yieldLocalCreators();
  ensureMarketplaceStream();

  let cancelled = false;
  fetchMarketplaceBootstrap(false).then((data) => {
    if (!cancelled && data && Array.isArray(data.creators)) {
      yieldLocalCreators();
    }
  });

  const handleRemoteCreators = () => {
    if (!cancelled) yieldLocalCreators();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('nviel_creators_remote_update', handleRemoteCreators);
  }

  let firestoreUnsub = () => {};
  try {
    const q = query(collection(db, CREATORS_COLLECTION));
    firestoreUnsub = onSnapshot(
      q,
      (snapshot) => {
        const liveList: CreatorProfile[] = [];
        if (!snapshot.empty) {
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            liveList.push({
              ...data,
              id: docSnap.id
            } as CreatorProfile);
          });
          try {
            localStorage.setItem('nviel_creators', JSON.stringify(liveList));
          } catch {}
          scheduleServerMarketplaceSync({ creators: liveList });
        }
        if (liveList.length > 0) {
          callback(liveList);
        } else {
          yieldLocalCreators();
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, CREATORS_COLLECTION);
        } catch (handledErr) {
          console.error(handledErr);
        }
        yieldLocalCreators();
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, CREATORS_COLLECTION);
  }

  return () => {
    cancelled = true;
    firestoreUnsub();
    if (typeof window !== 'undefined') {
      window.removeEventListener('nviel_creators_remote_update', handleRemoteCreators);
    }
  };
}

export async function saveCreatorToFirestore(creator: CreatorProfile): Promise<void> {
  try {
    upsertCreatorInLocalCache(creator);
    const saved = localStorage.getItem('nviel_creators');
    const list: CreatorProfile[] = saved ? JSON.parse(saved) : [creator];
    scheduleServerMarketplaceSync({ creators: list });
  } catch {}

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch('/api/marketplace/creators', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ creator })
      });
    } catch {}
  }

  try {
    const fbUid = auth?.currentUser?.uid;
    if (!fbUid) return;

    const sessionRole = getActiveSessionRole();
    const isAdminUser = sessionRole === 'FOUNDER' || sessionRole === 'EMPLOYEE';

    const isOwner = fbUid === creator.id || `creator-${fbUid}` === creator.id;
    if (!isOwner && !isAdminUser) return;

    const safeCreator = stripCreatorPiiForFirestore(creator);
    await setDoc(
      doc(db, CREATORS_COLLECTION, creator.id),
      {
        ...safeCreator,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CREATORS_COLLECTION}/${creator.id}`);
  }
}

export async function fetchGalleryProductsSync(): Promise<GalleryProduct[]> {
  ensureMarketplaceStream();
  try {
    const res = await fetch('/api/marketplace/gallery', {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.products)) {
        const saved = localStorage.getItem('nviel_gallery_items');
        const localList: GalleryProduct[] = saved ? JSON.parse(saved) : [];
        const map = new Map<string, GalleryProduct>();
        localList.forEach((p) => { if (p?.id) map.set(p.id, p); });
        data.products.forEach((p: GalleryProduct) => { if (p?.id) map.set(p.id, { ...map.get(p.id), ...p }); });
        const merged = Array.from(map.values());
        localStorage.setItem('nviel_gallery_items', JSON.stringify(merged));
        return merged;
      }
    }
  } catch {}

  try {
    const saved = localStorage.getItem('nviel_gallery_items');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export async function saveGalleryProductSync(product: GalleryProduct): Promise<void> {
  upsertGalleryInLocalCache(product);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('nviel_gallery_updated'));
  }

  const token = getActiveSessionToken();
  if (!token) return;
  try {
    await fetch('/api/marketplace/gallery', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ product })
    });
  } catch {}
}

export async function deleteGalleryProductSync(productId: string): Promise<void> {
  try {
    const saved = localStorage.getItem('nviel_gallery_items');
    if (saved) {
      const list: GalleryProduct[] = JSON.parse(saved);
      localStorage.setItem('nviel_gallery_items', JSON.stringify(list.filter((i) => i.id !== productId)));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('nviel_gallery_updated'));
    }
  } catch {}

  const token = getActiveSessionToken();
  if (!token) return;
  try {
    await fetch(`/api/marketplace/gallery/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
  } catch {}
}

export function subscribeToCustomerAddresses(
  callback: (addresses: CustomerAddress[]) => void,
  userId?: string
): () => void {
  // Unauthenticated guest user has no saved addresses
  if (!userId) {
    callback([]);
    return () => {};
  }

  const userKey = `nviel_customer_addresses_${userId}`;
  try {
    const saved = localStorage.getItem(userKey);
    if (saved) {
      callback(JSON.parse(saved));
    }
  } catch {}

  let firestoreUnsubscribe: (() => void) | null = null;
  let cancelled = false;

  const attachSnapshot = (fbUser: any) => {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    if (!fbUser || fbUser.uid !== userId || !db || cancelled) return;

    try {
      const q = query(
        collection(db, ADDRESSES_COLLECTION),
        where('userId', '==', fbUser.uid)
      );
      firestoreUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const list: CustomerAddress[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            list.push({
              ...data,
              id: docSnap.id
            } as CustomerAddress);
          });
          try {
            localStorage.setItem(userKey, JSON.stringify(list));
          } catch {}
          callback(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, ADDRESSES_COLLECTION);
        }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, ADDRESSES_COLLECTION);
    }
  };

  let authUnsubscribe: () => void = () => {};
  try {
    if (auth) {
      authUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser || fbUser.uid !== userId) {
          if (firestoreUnsubscribe) {
            firestoreUnsubscribe();
            firestoreUnsubscribe = null;
          }
          return;
        }
        attachSnapshot(fbUser);
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, ADDRESSES_COLLECTION);
  }

  return () => {
    cancelled = true;
    authUnsubscribe();
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  };
}

export async function saveCustomerAddressToFirestore(address: CustomerAddress, userId?: string): Promise<void> {
  const effectiveUserId = userId || address.userId;
  if (effectiveUserId) {
    const userKey = `nviel_customer_addresses_${effectiveUserId}`;
    try {
      const saved = localStorage.getItem(userKey);
      let list: CustomerAddress[] = saved ? JSON.parse(saved) : [];
      const idx = list.findIndex(a => a.id === address.id);
      if (idx >= 0) {
        list[idx] = { ...address, userId: effectiveUserId };
      } else {
        list.push({ ...address, userId: effectiveUserId });
      }
      localStorage.setItem(userKey, JSON.stringify(list));
    } catch {}
  }

  try {
    const fbUid = auth?.currentUser?.uid;
    if (!fbUid || (effectiveUserId && effectiveUserId !== fbUid)) return;

    await setDoc(
      doc(db, ADDRESSES_COLLECTION, address.id),
      cleanUndefined({
        ...address,
        userId: fbUid,
        updatedAt: new Date().toISOString()
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${ADDRESSES_COLLECTION}/${address.id}`);
  }
}

export async function deleteCustomerAddressFromFirestore(addressId: string, userId?: string): Promise<void> {
  if (userId) {
    const userKey = `nviel_customer_addresses_${userId}`;
    try {
      const saved = localStorage.getItem(userKey);
      if (saved) {
        const list: CustomerAddress[] = JSON.parse(saved);
        localStorage.setItem(userKey, JSON.stringify(list.filter(a => a.id !== addressId)));
      }
    } catch {}
  }

  try {
    const fbUid = auth?.currentUser?.uid;
    if (!fbUid || (userId && userId !== fbUid)) return;

    await deleteDoc(doc(db, ADDRESSES_COLLECTION, addressId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${ADDRESSES_COLLECTION}/${addressId}`);
  }
}

export function subscribeToSupportTickets(
  callback: (tickets: SupportTicket[]) => void
): () => void {
  try {
    const saved = localStorage.getItem('nviel_support_tickets');
    if (saved) {
      callback(JSON.parse(saved));
    }
  } catch {}

  let firestoreUnsubscribe: (() => void) | null = null;
  let cancelled = false;

  const attachSnapshot = async (fbUser: any) => {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    if (!fbUser || !db || cancelled) return;

    try {
      const sessionRole = getActiveSessionRole();
      const isAdminUser = sessionRole === 'FOUNDER';

      if (cancelled) return;

      const q = isAdminUser
        ? query(collection(db, SUPPORT_TICKETS_COLLECTION))
        : query(collection(db, SUPPORT_TICKETS_COLLECTION), where('userId', '==', fbUser.uid));

      firestoreUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const list: SupportTicket[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              list.push({
                ...data,
                id: docSnap.id
              } as SupportTicket);
            });
            list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            try {
              localStorage.setItem('nviel_support_tickets', JSON.stringify(list));
            } catch {}
            callback(list);
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, SUPPORT_TICKETS_COLLECTION);
          } catch (handledErr) {
            console.error(handledErr);
          }
        }
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, SUPPORT_TICKETS_COLLECTION);
      } catch (handledErr) {
        console.error(handledErr);
      }
    }
  };

  let authUnsubscribe: () => void = () => {};
  try {
    if (auth) {
      authUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser) {
          if (firestoreUnsubscribe) {
            firestoreUnsubscribe();
            firestoreUnsubscribe = null;
          }
          return;
        }
        attachSnapshot(fbUser);
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, SUPPORT_TICKETS_COLLECTION);
  }

  return () => {
    cancelled = true;
    authUnsubscribe();
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  };
}

export async function saveSupportTicketToFirestore(ticket: SupportTicket): Promise<void> {
  try {
    const saved = localStorage.getItem('nviel_support_tickets');
    let list: SupportTicket[] = saved ? JSON.parse(saved) : [];
    list = [ticket, ...list.filter(t => t.id !== ticket.id)];
    localStorage.setItem('nviel_support_tickets', JSON.stringify(list));
  } catch {}

  try {
    const fbUid = auth?.currentUser?.uid;
    if (!fbUid) return;

    await setDoc(
      doc(db, SUPPORT_TICKETS_COLLECTION, ticket.id),
      cleanUndefined({
        ...ticket,
        userId: ticket.userId || fbUid,
        updatedAt: new Date().toISOString()
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${SUPPORT_TICKETS_COLLECTION}/${ticket.id}`);
  }
}

export async function fetchDeliveryPartners(params: {
  senderCity?: string;
  recipientCity?: string;
  category?: string;
  weightKg?: number;
}): Promise<{
  success: boolean;
  recommendedMode: 'same_day_hyperlocal' | 'intercity_courier' | 'international_express';
  isSameCity: boolean;
  isInternational: boolean;
  partners: DeliveryPartnerProfile[];
} | null> {
  try {
    const q = new URLSearchParams();
    if (params.senderCity) q.set('senderCity', params.senderCity);
    if (params.recipientCity) q.set('recipientCity', params.recipientCity);
    if (params.category) q.set('category', params.category);
    if (params.weightKg) q.set('weightKg', String(params.weightKg));
    const res = await fetch(`/api/logistics/partners?${q.toString()}`, {
      credentials: 'include'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function bookLogisticsShipment(payload: {
  requestId: string;
  partner?: string;
  senderCity?: string;
  senderAddress?: string;
  recipientCity?: string;
  recipientAddress?: string;
  packageWeightKg?: number;
  packageDimensions?: string;
  fragileHandling?: boolean;
}): Promise<{ success: boolean; request?: CustomRequest; error?: string }> {
  try {
    const res = await fetch('/api/logistics/shipments/book', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to book pickup (${res.status}).`
      };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nviel_requests_remote_update'));
      }
    }
    return { success: true, request: data.request };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error while booking courier pickup.' };
  }
}

export async function advanceLogisticsShipment(
  requestId: string,
  payload: {
    status: DeliveryLifecycleStatus;
    otp?: string;
    location?: string;
    note?: string;
    podReceiverName?: string;
    proofOfDeliveryPhoto?: string;
    adminOverride?: boolean;
  }
): Promise<{ success: boolean; request?: CustomRequest; error?: string }> {
  try {
    const res = await fetch(`/api/logistics/shipments/${encodeURIComponent(requestId)}/advance`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to update delivery status (${res.status}).`
      };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nviel_requests_remote_update'));
      }
    }
    return { success: true, request: data.request };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error while updating delivery stage.' };
  }
}

export async function fetchRoleShipments(): Promise<CustomRequest[]> {
  try {
    const res = await fetch('/api/logistics/shipments', {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return Array.isArray(data?.shipments) ? data.shipments : [];
  } catch {
    return [];
  }
}

export async function patchCustomerRequestSync(
  requestId: string,
  updates: Partial<CustomRequest>
): Promise<{ success: boolean; request?: CustomRequest; error?: string }> {
  try {
    const res = await fetch(`/api/marketplace/requests/${encodeURIComponent(requestId)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(updates)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to update request (${res.status}).`
      };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nviel_requests_remote_update'));
      }
    }
    return { success: true, request: data.request };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating request.' };
  }
}

export async function settleOrderBalanceSync(
  requestId: string,
  payload: { transactionId?: string; utr?: string; paymentMethod?: string }
): Promise<{ success: boolean; request?: CustomRequest; error?: string }> {
  try {
    const res = await fetch(`/api/marketplace/requests/${encodeURIComponent(requestId)}/settle-balance`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `Failed to settle order balance (${res.status}).`
      };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nviel_requests_remote_update'));
      }
    }
    return { success: true, request: data.request };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error settling balance.' };
  }
}

export async function fetchSavedDemandsSync(): Promise<any[]> {
  const session = getActiveSession();
  const cacheKey = session?.userId ? `nviel_saved_demands_${session.userId}` : 'nviel_saved_demands';
  try {
    const res = await fetch('/api/marketplace/saved-demands', {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.savedDemands)) {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data.savedDemands));
        } catch {}
        return data.savedDemands;
      }
    }
  } catch {
    // fallback to local cache
  }

  try {
    const cached = localStorage.getItem(cacheKey);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
}

export async function saveDemandItemSync(demand: any): Promise<{ success: boolean; demand?: any }> {
  const session = getActiveSession();
  const cacheKey = session?.userId ? `nviel_saved_demands_${session.userId}` : 'nviel_saved_demands';

  // Optimistic local update
  try {
    const cached = localStorage.getItem(cacheKey);
    const list: any[] = cached ? JSON.parse(cached) : [];
    const exists = list.some((item) => item.id === demand.id);
    const updated = exists ? list.map((item) => (item.id === demand.id ? { ...item, ...demand } : item)) : [demand, ...list];
    localStorage.setItem(cacheKey, JSON.stringify(updated));
  } catch {}

  try {
    const res = await fetch('/api/marketplace/saved-demands', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(demand)
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return { success: true, demand: data.demand || demand };
    }
    return { success: false };
  } catch {
    return { success: true, demand };
  }
}

export async function deleteSavedDemandItemSync(id: string): Promise<boolean> {
  const session = getActiveSession();
  const cacheKey = session?.userId ? `nviel_saved_demands_${session.userId}` : 'nviel_saved_demands';

  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const list: any[] = JSON.parse(cached);
      localStorage.setItem(cacheKey, JSON.stringify(list.filter((item) => item.id !== id)));
    }
  } catch {}

  try {
    const res = await fetch(`/api/marketplace/saved-demands/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return res.ok;
  } catch {
    return true;
  }
}

export async function replySupportTicketSync(
  ticketId: string,
  text: string
): Promise<{ success: boolean; ticket?: any; error?: string }> {
  try {
    const res = await fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/reply`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ text })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || 'Failed to submit reply'
      };
    }

    // Update local cache
    try {
      const saved = localStorage.getItem('nviel_support_tickets');
      if (saved && data.ticket) {
        const list: any[] = JSON.parse(saved);
        const idx = list.findIndex((t) => t.id === ticketId);
        if (idx >= 0) {
          list[idx] = data.ticket;
          localStorage.setItem('nviel_support_tickets', JSON.stringify(list));
        }
      }
    } catch {}

    return { success: true, ticket: data.ticket };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error submitting reply' };
  }
}

export async function respondToDispatchedRequestSync(
  requestId: string,
  payload: {
    action: 'accept' | 'decline';
    creatorId?: string;
    reason?: string;
    quoteDetails?: { priceQuote?: number; completionDays?: number; proposalNote?: string };
  }
): Promise<{
  success: boolean;
  request?: CustomRequest;
  bid?: CreatorBid;
  nextCreator?: CreatorProfile | null;
  wasRerouted?: boolean;
  previousStage?: string;
  newStage?: string;
  error?: string;
}> {
  const token = getActiveSessionToken();
  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }
  try {
    const res = await fetch(`/api/marketplace/requests/${encodeURIComponent(requestId)}/respond`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `Dispatch response failed (${res.status})` };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: data.request }));
      }
    }
    return {
      success: true,
      request: data.request,
      bid: data.bid,
      nextCreator: data.nextCreator,
      wasRerouted: data.wasRerouted,
      previousStage: data.previousStage,
      newStage: data.newStage
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error processing dispatch response' };
  }
}

export async function rerouteDispatchedRequestSync(
  requestId: string,
  reason?: string
): Promise<{
  success: boolean;
  request?: CustomRequest;
  nextCreator?: CreatorProfile | null;
  wasRerouted?: boolean;
  previousStage?: string;
  newStage?: string;
  error?: string;
}> {
  const token = getActiveSessionToken();
  if (!token) {
    return { success: false, error: 'Not authenticated' };
  }
  try {
    const res = await fetch(`/api/marketplace/requests/${encodeURIComponent(requestId)}/reroute`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ reason })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `Failed to reroute request (${res.status})` };
    }
    if (data.request) {
      upsertRequestInLocalCache(data.request);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nviel_requests_remote_update', { detail: data.request }));
      }
    }
    return {
      success: true,
      request: data.request,
      nextCreator: data.nextCreator,
      wasRerouted: data.wasRerouted,
      previousStage: data.previousStage,
      newStage: data.newStage
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error rerouting request' };
  }
}

export async function fetchDispatchPreviewSync(requestDraft: Partial<CustomRequest>): Promise<{
  success: boolean;
  isInternationalOrder: boolean;
  customerCountry: string;
  activeStage: string;
  stageLabel: string;
  stageBreakdown: {
    nearby: number;
    sameCity: number;
    nearbyCities: number;
    state: number;
    allIndia: number;
  };
  totalMatchedIndianCreators: number;
  topMatches: Array<{
    creatorId: string;
    creatorName: string;
    creatorType: string;
    city: string;
    state: string;
    country: string;
    stage: string;
    distanceKm: number | null;
    skillMatchScore: number;
    matchedSkills: string[];
    matchReason: string;
  }>;
} | null> {
  try {
    const res = await fetch('/api/marketplace/dispatch/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ request: requestDraft })
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}




