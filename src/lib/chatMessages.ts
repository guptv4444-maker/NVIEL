import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase';
import { getActiveSession, getActiveSessionToken } from './sessionManager';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';

export interface ChatMessage {
  id: string;
  requestId: string;
  bidId?: string;
  customerId?: string;
  creatorId?: string;
  participants?: string[];
  senderRole: 'customer' | 'creator' | 'system';
  senderName: string;
  senderAvatar?: string;
  text: string;
  imageUrl?: string;
  timestamp: string;
  createdAtMillis?: number;
  offerProposal?: {
    finalAmount: number;
    completionDays: number;
    notes?: string;
    accepted?: boolean;
    acceptedAt?: string;
  };
}

export interface LockedDeal {
  requestId: string;
  bidId: string;
  creatorId: string;
  creatorName: string;
  customerId: string;
  finalAmount: number;
  completionDays: number;
  notes: string;
  depositAmount: number;
  remainingAmount: number;
  lockedByUserId: string;
  lockedByName: string;
  lockedAt: string;
  status: 'locked' | 'paid';
  paidTransactionId?: string;
  paidAt?: string;
}

export interface ChatPresenceState {
  onlineUserIds: string[];
  counterpartyOnline: boolean;
  totalOnline: number;
}

export interface ChatTypingEvent {
  requestId: string;
  userId: string;
  userName: string;
  senderRole: 'customer' | 'creator';
  isTyping: boolean;
  timestamp: string;
}

export interface SubscribeToChatOptions {
  onLockedDeal?: (deal: LockedDeal | null) => void;
  onPresence?: (presence: ChatPresenceState) => void;
  onTyping?: (typing: ChatTypingEvent) => void;
  onRequestUpdated?: (request: any) => void;
}

const CHAT_COLLECTION = 'chat_messages';
const CHAT_STORAGE_PREFIX = 'nviel_chat_msgs_';

function getChatAuthHeaders(): Record<string, string> {
  const token = getActiveSessionToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-nviel-session-token'] = token;
  }
  return headers;
}

export function normalizeChatMessage(raw: any, fallbackRequestId?: string): ChatMessage {
  const createdAtMillis =
    typeof raw?.createdAtMillis === 'number' && !Number.isNaN(raw.createdAtMillis)
      ? raw.createdAtMillis
      : (raw?.createdAt ? Date.parse(raw.createdAt) : 0) || Date.now();

  const offerProposal = raw?.offerProposal
    ? raw.offerProposal
    : raw?.proposedPrice
    ? {
        finalAmount: Number(raw.proposedPrice),
        completionDays: Number(raw.proposedDays || 4),
        notes: raw.notes || undefined,
        accepted: raw.offerStatus === 'accepted',
        acceptedAt: raw.acceptedAt || undefined
      }
    : undefined;

  return {
    id: String(raw?.id || `msg-${createdAtMillis}`),
    requestId: String(raw?.requestId || fallbackRequestId || ''),
    bidId: raw?.bidId,
    customerId: raw?.customerId,
    creatorId: raw?.creatorId,
    participants: Array.isArray(raw?.participants) ? raw.participants : undefined,
    senderRole: raw?.senderRole === 'creator' || raw?.senderRole === 'system' ? raw.senderRole : 'customer',
    senderName: String(raw?.senderName || 'NVIEL Member'),
    senderAvatar: raw?.senderAvatar || undefined,
    text: String(raw?.text || ''),
    imageUrl: raw?.imageUrl || raw?.attachmentUrl || undefined,
    timestamp: String(raw?.timestamp || new Date(createdAtMillis).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
    createdAtMillis,
    ...(offerProposal ? { offerProposal } : {})
  };
}

export function buildChatParticipants(customerId?: string, creatorId?: string): string[] {
  const set = new Set<string>();
  if (customerId) set.add(customerId);
  if (creatorId) {
    set.add(creatorId);
    const bareCreatorUid = creatorId.startsWith('creator-')
      ? creatorId.slice('creator-'.length)
      : creatorId;
    set.add(bareCreatorUid);
    set.add(`creator-${bareCreatorUid}`);
  }
  return Array.from(set).filter(Boolean);
}

export function getLocalChatMessages(requestId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(`${CHAT_STORAGE_PREFIX}${requestId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((m) => normalizeChatMessage(m, requestId));
      }
    }
  } catch (err) {
    console.warn('Local chat storage read notice:', err);
  }
  return [];
}

function mergeChatLists(requestId: string, incoming: ChatMessage[]): ChatMessage[] {
  const existing = getLocalChatMessages(requestId);
  const map = new Map<string, ChatMessage>();
  existing.forEach((m) => map.set(m.id, m));
  incoming.forEach((rawMsg) => {
    const m = normalizeChatMessage(rawMsg, requestId);
    const prev = map.get(m.id);
    map.set(m.id, prev ? { ...prev, ...m } : m);
  });
  const merged = Array.from(map.values()).sort(
    (a, b) => (a.createdAtMillis || 0) - (b.createdAtMillis || 0)
  );
  try {
    localStorage.setItem(`${CHAT_STORAGE_PREFIX}${requestId}`, JSON.stringify(merged));
  } catch {}
  return merged;
}

export function saveLocalChatMessage(message: ChatMessage): ChatMessage[] {
  try {
    const normalized = normalizeChatMessage(message, message.requestId);
    const updated = mergeChatLists(normalized.requestId, [normalized]);

    window.dispatchEvent(
      new CustomEvent('nviel_chat_message_event', {
        detail: { requestId: normalized.requestId, message: normalized, allMessages: updated }
      })
    );
    return updated;
  } catch (err) {
    console.warn('Local chat storage write notice:', err);
    return [message];
  }
}

export async function fetchChatPresence(requestId: string): Promise<ChatPresenceState | null> {
  const token = getActiveSessionToken();
  if (!token || !requestId) return null;
  try {
    const res = await fetch(`/api/chat/${encodeURIComponent(requestId)}/presence`, {
      headers: getChatAuthHeaders(),
      credentials: 'include'
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data?.success) return null;
    return {
      onlineUserIds: Array.isArray(data.onlineUserIds) ? data.onlineUserIds : [],
      counterpartyOnline: Boolean(data.counterpartyOnline),
      totalOnline: Number(data.totalOnline) || 0
    };
  } catch {
    return null;
  }
}

export async function sendChatTyping(
  requestId: string,
  isTyping: boolean,
  senderName?: string
): Promise<void> {
  const token = getActiveSessionToken();
  if (!token || !requestId) return;
  try {
    await fetch(`/api/chat/${encodeURIComponent(requestId)}/typing`, {
      method: 'POST',
      headers: getChatAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ isTyping, senderName })
    });
  } catch {}
}

export async function lockPriceInChat(params: {
  requestId: string;
  bidId?: string;
  customerId?: string;
  creatorDisplayName?: string;
  finalAmount: number;
  completionDays: number;
  notes?: string;
}): Promise<{
  success: boolean;
  lockedDeal?: LockedDeal;
  message?: ChatMessage;
  request?: any;
  error?: string;
}> {
  const token = getActiveSessionToken();
  if (!token) {
    return { success: false, error: 'Please sign in before locking a final price.' };
  }
  try {
    const res = await fetch(`/api/chat/${encodeURIComponent(params.requestId)}/lock-price`, {
      method: 'POST',
      headers: getChatAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({
        bidId: params.bidId,
        customerId: params.customerId,
        creatorDisplayName: params.creatorDisplayName,
        finalAmount: params.finalAmount,
        completionDays: params.completionDays,
        notes: params.notes
      })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return {
        success: false,
        lockedDeal: data?.lockedDeal,
        error: data?.error || 'Could not lock final price.'
      };
    }

    let normalizedMessage: ChatMessage | undefined;
    if (data.message) {
      normalizedMessage = normalizeChatMessage(data.message, params.requestId);
      saveLocalChatMessage(normalizedMessage);
    }

    return {
      success: true,
      lockedDeal: data.lockedDeal,
      message: normalizedMessage,
      request: data.request
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error while locking price.' };
  }
}

export function subscribeToChat(
  requestId: string,
  callback: (messages: ChatMessage[]) => void,
  options?: SubscribeToChatOptions
): () => void {
  const initialLocal = getLocalChatMessages(requestId);
  if (initialLocal.length > 0) {
    callback(initialLocal);
  }

  const handleLocalEvent = (e: Event) => {
    const customEvt = e as CustomEvent<{ requestId: string; message: ChatMessage; allMessages: ChatMessage[] }>;
    if (customEvt.detail && customEvt.detail.requestId === requestId) {
      callback(customEvt.detail.allMessages || getLocalChatMessages(requestId));
    }
  };
  window.addEventListener('nviel_chat_message_event', handleLocalEvent);

  const handleRemoteSseMessage = (e: Event) => {
    const customEvt = e as CustomEvent<{ requestId?: string; message?: any }>;
    if (customEvt.detail?.requestId === requestId && customEvt.detail?.message) {
      const merged = mergeChatLists(requestId, [normalizeChatMessage(customEvt.detail.message, requestId)]);
      callback(merged);
    }
  };
  window.addEventListener('nviel_chat_remote_message', handleRemoteSseMessage);

  const handlePriceLocked = (e: Event) => {
    const customEvt = e as CustomEvent<{ requestId?: string; lockedDeal?: LockedDeal; message?: any; request?: any }>;
    if (customEvt.detail?.requestId === requestId) {
      if (customEvt.detail.message) {
        const merged = mergeChatLists(requestId, [normalizeChatMessage(customEvt.detail.message, requestId)]);
        callback(merged);
      }
      if (customEvt.detail.lockedDeal) {
        options?.onLockedDeal?.(customEvt.detail.lockedDeal);
      }
      if (customEvt.detail.request) {
        options?.onRequestUpdated?.(customEvt.detail.request);
      }
    }
  };
  window.addEventListener('nviel_chat_price_locked', handlePriceLocked);

  const handleTypingEvent = (e: Event) => {
    const customEvt = e as CustomEvent<ChatTypingEvent>;
    if (customEvt.detail?.requestId === requestId) {
      options?.onTyping?.(customEvt.detail);
    }
  };
  window.addEventListener('nviel_chat_typing', handleTypingEvent);

  const handlePresenceEvent = () => {
    fetchChatPresence(requestId).then((presence) => {
      if (presence && !cancelled) {
        options?.onPresence?.(presence);
      }
    });
  };
  window.addEventListener('nviel_chat_presence', handlePresenceEvent);

  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === `${CHAT_STORAGE_PREFIX}${requestId}`) {
      callback(getLocalChatMessages(requestId));
    }
  };
  window.addEventListener('storage', handleStorageEvent);

  let firestoreUnsubscribe: (() => void) | null = null;
  let cancelled = false;

  const fetchServerHistory = async () => {
    const token = getActiveSessionToken();
    if (!token || cancelled) return;
    try {
      const res = await fetch(`/api/chat/${encodeURIComponent(requestId)}/messages`, {
        headers: getChatAuthHeaders(),
        credentials: 'include'
      });
      if (!res.ok || cancelled) return;
      const data = await res.json().catch(() => null);
      if (data?.success && !cancelled) {
        if (Array.isArray(data.messages)) {
          const normalized = data.messages.map((m: any) => normalizeChatMessage(m, requestId));
          const merged = mergeChatLists(requestId, normalized);
          callback(merged);
        }
        if ('lockedDeal' in data) {
          options?.onLockedDeal?.(data.lockedDeal || null);
        }
        if (data.presence) {
          options?.onPresence?.(data.presence);
        }
      }
    } catch {
      // Fall back silently to Firestore/localStorage
    }
  };
  fetchServerHistory();

  const attachSnapshot = (fbUser: any) => {
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
    if (!fbUser || !db || cancelled) return;

    try {
      const q = query(
        collection(db, CHAT_COLLECTION),
        where('requestId', '==', requestId),
        where('participants', 'array-contains', fbUser.uid)
      );
      firestoreUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const liveList: ChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              liveList.push(normalizeChatMessage({ ...docSnap.data(), id: docSnap.id }, requestId));
            });
            const merged = mergeChatLists(requestId, liveList);
            callback(merged);
          } else {
            callback(getLocalChatMessages(requestId));
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, CHAT_COLLECTION);
          callback(getLocalChatMessages(requestId));
        }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, CHAT_COLLECTION);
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
    handleFirestoreError(err, OperationType.LIST, CHAT_COLLECTION);
  }

  return () => {
    cancelled = true;
    window.removeEventListener('nviel_chat_message_event', handleLocalEvent);
    window.removeEventListener('nviel_chat_remote_message', handleRemoteSseMessage);
    window.removeEventListener('nviel_chat_price_locked', handlePriceLocked);
    window.removeEventListener('nviel_chat_typing', handleTypingEvent);
    window.removeEventListener('nviel_chat_presence', handlePresenceEvent);
    window.removeEventListener('storage', handleStorageEvent);
    authUnsubscribe();
    if (firestoreUnsubscribe) {
      firestoreUnsubscribe();
      firestoreUnsubscribe = null;
    }
  };
}

export async function saveChatMessage(message: ChatMessage): Promise<void> {
  const activeSession = getActiveSession();
  const fbUid = auth?.currentUser?.uid || activeSession?.userId;
  const participants =
    Array.isArray(message.participants) && message.participants.length >= 2
      ? message.participants
      : buildChatParticipants(message.customerId || fbUid, message.creatorId);

  const preparedMsg: ChatMessage = {
    ...message,
    ...(participants.length >= 2 ? { participants } : {}),
    createdAtMillis: message.createdAtMillis || Date.now(),
  };

  saveLocalChatMessage(preparedMsg);

  const token = getActiveSessionToken();
  if (token) {
    try {
      await fetch(`/api/chat/${encodeURIComponent(preparedMsg.requestId)}/messages`, {
        method: 'POST',
        headers: getChatAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          message: {
            id: preparedMsg.id,
            bidId: preparedMsg.bidId,
            customerId: preparedMsg.customerId,
            creatorId: preparedMsg.creatorId,
            participants: preparedMsg.participants,
            senderRole: preparedMsg.senderRole,
            senderName: preparedMsg.senderName,
            text: preparedMsg.text,
            attachmentUrl: preparedMsg.imageUrl,
            offerProposal: preparedMsg.offerProposal,
            proposedPrice: preparedMsg.offerProposal?.finalAmount,
            proposedDays: preparedMsg.offerProposal?.completionDays,
            offerStatus: preparedMsg.offerProposal?.accepted ? 'accepted' : undefined,
            timestamp: preparedMsg.timestamp,
            createdAtMillis: preparedMsg.createdAtMillis
          }
        })
      });
    } catch {
      // Non-fatal: Firestore/localStorage remain updated
    }
  }

  try {
    const realFbUid = auth?.currentUser?.uid;
    if (!realFbUid || !preparedMsg.participants || preparedMsg.participants.length < 2) return;
    if (
      !preparedMsg.participants.includes(realFbUid) &&
      !preparedMsg.participants.includes(`creator-${realFbUid}`)
    ) {
      return;
    }

    const payload: Record<string, any> = {};
    for (const [k, v] of Object.entries(preparedMsg)) {
      if (v !== undefined) payload[k] = v;
    }
    payload.updatedAt = new Date().toISOString();

    await setDoc(
      doc(db, CHAT_COLLECTION, preparedMsg.id),
      payload,
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CHAT_COLLECTION}/${preparedMsg.id}`);
  }
}
