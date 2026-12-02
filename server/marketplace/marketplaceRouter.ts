import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  withAdminDb,
  getRuntimeCollection,
  cleanFirestoreData,
  sanitizeRequestForFirestore,
  stripPublicProfilePii,
  dispatchNotificationAdmin
} from '../db/firestoreService';
import { sessionAuthMiddleware, verifySessionToken, UserSession } from '../auth/sessionService';
import { syncMarketplaceAnalyticsState } from '../admin/adminAnalyticsService';
import { broadcastNotificationEvent } from '../notifications/notificationHub';
import {
  buildInitialDispatchPatch,
  buildAcceptDispatchPatch,
  buildEscalateDispatchPatch,
  buildDispatchCascadePlan,
  isIndiaCountry,
  getStageHumanLabel
} from '../../shared/dispatcherEngine';
import type { CreatorProfile, CustomRequest } from '../../src/types';

export const marketplaceRouter = express.Router();
export const chatApiRouter = express.Router();

const CHAT_RUNTIME_DIR = path.resolve(process.cwd(), '.nviel-runtime', 'chat');

function getSafeThreadFileKey(requestId: string): string {
  return String(requestId || 'thread').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function ensureChatRuntimeDir(): void {
  if (!fs.existsSync(CHAT_RUNTIME_DIR)) {
    fs.mkdirSync(CHAT_RUNTIME_DIR, { recursive: true });
  }
}

export interface LockedDealRecord {
  requestId: string;
  bidId: string;
  creatorId: string;
  creatorName: string;
  customerId: string;
  finalAmount: number;
  completionDays: number;
  notes?: string;
  depositAmount: number;
  remainingAmount: number;
  lockedByUserId: string;
  lockedByName: string;
  lockedAt: string;
  status: 'locked' | 'paid';
  paidTransactionId?: string;
  paidAt?: string;
}

interface ChatThreadMeta {
  requestId: string;
  customerId?: string;
  creatorId?: string;
  bidId?: string;
  lockedDeal?: LockedDealRecord | null;
  updatedAt?: string;
}

function readChatMessagesFromDisk(requestId: string): any[] {
  try {
    const filePath = path.join(CHAT_RUNTIME_DIR, `${getSafeThreadFileKey(requestId)}.json`);
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeChatMessagesToDisk(requestId: string, messages: any[]): void {
  try {
    ensureChatRuntimeDir();
    const filePath = path.join(CHAT_RUNTIME_DIR, `${getSafeThreadFileKey(requestId)}.json`);
    fs.writeFileSync(filePath, JSON.stringify(messages, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist chat messages to disk:', err);
  }
}

function readChatMetaFromDisk(requestId: string): ChatThreadMeta | null {
  try {
    const filePath = path.join(CHAT_RUNTIME_DIR, `${getSafeThreadFileKey(requestId)}.meta.json`);
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as ChatThreadMeta) : null;
  } catch {
    return null;
  }
}

function writeChatMetaToDisk(requestId: string, meta: ChatThreadMeta): void {
  try {
    ensureChatRuntimeDir();
    const filePath = path.join(CHAT_RUNTIME_DIR, `${getSafeThreadFileKey(requestId)}.meta.json`);
    fs.writeFileSync(filePath, JSON.stringify(meta, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist chat meta to disk:', err);
  }
}

function getOrLoadChatMeta(requestId: string): ChatThreadMeta {
  const metaCol = getRuntimeCollection('chat_thread_meta');
  const existing = metaCol.get(requestId) as ChatThreadMeta | undefined;
  if (existing) return existing;
  const fromDisk = readChatMetaFromDisk(requestId);
  if (fromDisk) {
    metaCol.set(requestId, fromDisk);
    return fromDisk;
  }
  return { requestId };
}

function saveChatMeta(requestId: string, patch: Partial<ChatThreadMeta>): ChatThreadMeta {
  const metaCol = getRuntimeCollection('chat_thread_meta');
  const current = getOrLoadChatMeta(requestId);
  const next: ChatThreadMeta = {
    ...current,
    ...patch,
    requestId,
    updatedAt: new Date().toISOString()
  };
  metaCol.set(requestId, next);
  writeChatMetaToDisk(requestId, next);
  return next;
}

export function getAuthoritativeLockedDeal(requestId: string): LockedDealRecord | null {
  if (!requestId) return null;
  const meta = getOrLoadChatMeta(requestId);
  return meta.lockedDeal || null;
}

export function markLockedDealAsPaid(requestId: string, transactionId?: string): LockedDealRecord | null {
  if (!requestId) return null;
  const meta = getOrLoadChatMeta(requestId);
  if (!meta.lockedDeal) return null;
  const updatedDeal: LockedDealRecord = {
    ...meta.lockedDeal,
    status: 'paid',
    paidTransactionId: transactionId || meta.lockedDeal.paidTransactionId,
    paidAt: new Date().toISOString()
  };
  saveChatMeta(requestId, { lockedDeal: updatedDeal });
  return updatedDeal;
}

function sanitizeImageOrDataUrl(val: any): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed.slice(0, 600000);
  }
  return undefined;
}

function sanitizeStr(val: any, maxLen = 2000): string {
  if (typeof val !== 'string') return '';
  return val
    .trim()
    .slice(0, maxLen)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .replace(/javascript:/gi, '');
}

function isAdmin(session?: UserSession | null): boolean {
  return Boolean(session && (session.role === 'FOUNDER' || session.role === 'EMPLOYEE'));
}

function matchesCreatorIdentity(idA: string | undefined, userId: string): boolean {
  if (!idA || !userId) return false;
  const cleanA = idA.replace(/^creator-/, '');
  const cleanB = userId.replace(/^creator-/, '');
  return idA === userId || idA === `creator-${userId}` || cleanA === cleanB;
}

// =========================================================
// REAL-TIME MARKETPLACE SSE STREAM HUB
// =========================================================
type MarketplaceEventName =
  | 'init'
  | 'request:upserted'
  | 'request:bid'
  | 'creator:upserted'
  | 'gallery:upserted'
  | 'gallery:deleted'
  | 'chat:message'
  | 'chat:typing'
  | 'chat:price_locked'
  | 'chat:presence';

interface MarketplaceSseClient {
  id: string;
  userId?: string;
  role?: string;
  connectedAt: string;
  res: express.Response;
  heartbeatTimer: NodeJS.Timeout;
}

const sseClients = new Map<string, MarketplaceSseClient>();

function formatSse(event: MarketplaceEventName, payload: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export function broadcastMarketplaceEvent(event: MarketplaceEventName, payload: unknown): void {
  const frame = formatSse(event, payload);
  for (const client of sseClients.values()) {
    try {
      client.res.write(frame);
    } catch {
      clearInterval(client.heartbeatTimer);
      sseClients.delete(client.id);
    }
  }
}

export function broadcastChatEventToParticipants(
  event: Extract<MarketplaceEventName, 'chat:message' | 'chat:typing' | 'chat:price_locked' | 'chat:presence'>,
  payload: unknown,
  participantIds: Array<string | undefined | null>
): void {
  const allowedIds = participantIds.filter((id): id is string => Boolean(id && String(id).trim()));
  const frame = formatSse(event, payload);

  for (const client of sseClients.values()) {
    if (!client.userId) continue;
    const clientIsAdmin = client.role === 'FOUNDER' || client.role === 'EMPLOYEE';
    const isParticipant =
      clientIsAdmin ||
      allowedIds.some((pid) => matchesCreatorIdentity(pid, client.userId!));

    if (!isParticipant) continue;

    try {
      client.res.write(frame);
    } catch {
      clearInterval(client.heartbeatTimer);
      sseClients.delete(client.id);
    }
  }
}

function getOnlineUserIdsSnapshot(): Set<string> {
  const active = new Set<string>();
  for (const client of sseClients.values()) {
    if (client.userId) {
      active.add(client.userId);
      active.add(`creator-${client.userId.replace(/^creator-/, '')}`);
      active.add(client.userId.replace(/^creator-/, ''));
    }
  }
  return active;
}

function computeThreadPresence(
  requestId: string,
  viewerUserId: string,
  targetReq?: any,
  chatMeta?: ChatThreadMeta
): {
  counterpartyOnline: boolean;
  onlineParticipantIds: string[];
  checkedAt: string;
} {
  const onlineSet = getOnlineUserIdsSnapshot();
  const participantPool = new Set<string>();

  if (targetReq?.customerId) participantPool.add(targetReq.customerId);
  if (targetReq?.currentAssignedCreatorId) participantPool.add(targetReq.currentAssignedCreatorId);
  if (Array.isArray(targetReq?.bids)) {
    targetReq.bids.forEach((b: any) => {
      if (b?.creatorId) participantPool.add(b.creatorId);
    });
  }
  if (chatMeta?.customerId) participantPool.add(chatMeta.customerId);
  if (chatMeta?.creatorId) participantPool.add(chatMeta.creatorId);

  const onlineParticipantIds: string[] = [];
  let counterpartyOnline = false;

  for (const pid of participantPool) {
    if (onlineSet.has(pid)) {
      onlineParticipantIds.push(pid);
      if (!matchesCreatorIdentity(pid, viewerUserId)) {
        counterpartyOnline = true;
      }
    }
  }

  return {
    counterpartyOnline,
    onlineParticipantIds,
    checkedAt: new Date().toISOString()
  };
}

async function resolveOptionalSession(req: express.Request): Promise<UserSession | null> {
  try {
    const authHeader = req.headers.authorization || '';
    const cookieToken = req.headers.cookie?.match(/nviel_session=([^;]+)/)?.[1];
    const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
    const token =
      (req.headers['x-nviel-session-token'] as string) ||
      (authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '') ||
      (cookieToken ? decodeURIComponent(cookieToken) : '') ||
      queryToken;

    if (!token) return null;
    const verification = await verifySessionToken(token);
    return verification.valid && verification.session ? verification.session : null;
  } catch {
    return null;
  }
}

// =========================================================
// AUTHORITATIVE STORAGE LOADERS (Firestore + Runtime Store)
// =========================================================
export async function loadAllRequestsRaw(): Promise<any[]> {
  const runtimeCol = getRuntimeCollection('requests');
  await withAdminDb('marketplaceLoadRequests', async (db) => {
    const snap = await db.collection('requests').limit(200).get();
    snap.docs.forEach((docSnap) => {
      const data = { ...docSnap.data(), id: docSnap.id };
      if (!runtimeCol.has(docSnap.id)) {
        runtimeCol.set(docSnap.id, data);
      }
    });
  }, undefined);

  return Array.from(runtimeCol.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

async function loadAllCreatorsRaw(): Promise<any[]> {
  const runtimeCol = getRuntimeCollection('creators');
  await withAdminDb('marketplaceLoadCreators', async (db) => {
    const snap = await db.collection('creators').limit(200).get();
    snap.docs.forEach((docSnap) => {
      const data = { ...docSnap.data(), id: docSnap.id };
      if (!runtimeCol.has(docSnap.id)) {
        runtimeCol.set(docSnap.id, data);
      }
    });
  }, undefined);

  return Array.from(runtimeCol.values()).sort((a, b) => {
    return Number(b.rating || 0) - Number(a.rating || 0);
  });
}

async function loadAllGalleryRaw(): Promise<any[]> {
  const runtimeCol = getRuntimeCollection('gallery_products');
  await withAdminDb('marketplaceLoadGallery', async (db) => {
    const snap = await db.collection('gallery_products').limit(200).get();
    snap.docs.forEach((docSnap) => {
      const data = { ...docSnap.data(), id: docSnap.id };
      if (!runtimeCol.has(docSnap.id)) {
        runtimeCol.set(docSnap.id, data);
      }
    });
  }, undefined);

  return Array.from(runtimeCol.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

export function projectRequestForViewer(reqItem: any, viewer: UserSession | null): any {
  const privateCol = getRuntimeCollection('request_private_meta');
  const priv = privateCol.get(reqItem.id) || {};
  const isOwner = Boolean(viewer && reqItem.customerId && viewer.userId === reqItem.customerId);
  const viewerIsAdmin = isAdmin(viewer);
  const selectedBid = Array.isArray(reqItem.bids)
    ? reqItem.bids.find((b: any) => b.id === reqItem.selectedBidId)
    : undefined;
  const isAssignedCreator = Boolean(
    viewer &&
      (
        (selectedBid && matchesCreatorIdentity(selectedBid.creatorId, viewer.userId)) ||
        (reqItem.currentAssignedCreatorId && matchesCreatorIdentity(reqItem.currentAssignedCreatorId, viewer.userId))
      )
  );

  if (isOwner || viewerIsAdmin || isAssignedCreator) {
    const mergedDeliveryLogistics =
      reqItem.deliveryLogistics || priv.deliveryLogisticsPrivate
        ? {
            ...(reqItem.deliveryLogistics || {}),
            ...(priv.deliveryLogisticsPrivate || {})
          }
        : undefined;
    return cleanFirestoreData({
      ...reqItem,
      ...priv,
      ...(mergedDeliveryLogistics ? { deliveryLogistics: mergedDeliveryLogistics } : {}),
      bids: reqItem.bids
    });
  }

  return sanitizeRequestForFirestore(reqItem);
}

export function refreshAnalyticsFromRuntime(): void {
  const creators = Array.from(getRuntimeCollection('creators').values());
  const requests = Array.from(getRuntimeCollection('requests').values());
  syncMarketplaceAnalyticsState(creators, requests);
}

// =========================================================
// MARKETPLACE STREAM & BOOTSTRAP
// =========================================================
marketplaceRouter.get('/stream', async (req, res) => {
  const session = await resolveOptionalSession(req);
  const clientId = `mkt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const heartbeatTimer = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeatTimer);
      sseClients.delete(clientId);
    }
  }, 25000);

  sseClients.set(clientId, {
    id: clientId,
    userId: session?.userId,
    role: session?.role,
    connectedAt: new Date().toISOString(),
    res,
    heartbeatTimer
  });

  if (session?.userId) {
    const onlineFrame = formatSse('chat:presence', {
      userId: session.userId,
      online: true,
      timestamp: new Date().toISOString()
    });
    for (const other of sseClients.values()) {
      if (other.userId && other.id !== clientId) {
        try {
          other.res.write(onlineFrame);
        } catch {}
      }
    }
  }

  res.write(
    formatSse('init', {
      connected: true,
      authenticated: Boolean(session),
      userId: session?.userId || null,
      timestamp: new Date().toISOString()
    })
  );

  req.on('close', () => {
    clearInterval(heartbeatTimer);
    sseClients.delete(clientId);
    if (session?.userId) {
      const stillConnected = Array.from(sseClients.values()).some((c) => c.userId === session.userId);
      if (!stillConnected) {
        const offlineFrame = formatSse('chat:presence', {
          userId: session.userId,
          online: false,
          timestamp: new Date().toISOString()
        });
        for (const other of sseClients.values()) {
          if (other.userId) {
            try {
              other.res.write(offlineFrame);
            } catch {}
          }
        }
      }
    }
  });
});

marketplaceRouter.get('/bootstrap', async (req, res) => {
  try {
    const viewer = await resolveOptionalSession(req);
    const [requestsRaw, creatorsRaw, galleryRaw] = await Promise.all([
      loadAllRequestsRaw(),
      loadAllCreatorsRaw(),
      loadAllGalleryRaw()
    ]);

    refreshAnalyticsFromRuntime();

    const requests = requestsRaw.map((r) => projectRequestForViewer(r, viewer));
    const creators = creatorsRaw.map((c) => stripPublicProfilePii(c));

    return res.json({
      success: true,
      requests,
      creators,
      galleryProducts: galleryRaw,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error in GET /api/marketplace/bootstrap:', err);
    return res.status(500).json({ success: false, error: 'Failed to load marketplace data.' });
  }
});

// =========================================================
// CUSTOM REQUESTS & CREATOR BIDS
// =========================================================
marketplaceRouter.post('/requests', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const raw = req.body?.request || req.body;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ success: false, error: 'Request payload is required.' });
    }

    const requestId = sanitizeStr(raw.id, 80) || `req_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const runtimeCol = getRuntimeCollection('requests');
    const existing =
      runtimeCol.get(requestId) ||
      (await withAdminDb('getReqForUpsert', async (db) => {
        const snap = await db.collection('requests').doc(requestId).get();
        return snap.exists ? { ...snap.data(), id: snap.id } : null;
      }, null));

    const isCreatorRole = session.role === 'INDIVIDUAL_CREATOR' || session.role === 'SMALL_BUSINESS';
    const viewerIsAdmin = isAdmin(session);

    if (existing) {
      const isOwner = existing.customerId === session.userId;
      const isAssignedCreator =
        Array.isArray(existing.bids) &&
        existing.bids.some(
          (b: any) =>
            b.id === existing.selectedBidId &&
            matchesCreatorIdentity(b.creatorId, session.userId)
        );

      if (!isOwner && !viewerIsAdmin && !(isCreatorRole && isAssignedCreator)) {
        return res.status(403).json({ success: false, error: 'Unauthorized to modify this custom request.' });
      }
    }

    // Separate private PII for secure storage while keeping public marketplace copy PII-free
    const privateMeta: Record<string, any> = {};
    for (const piiKey of [
      'customerEmail',
      'customerPhone',
      'deliveryAddress',
      'customerPincode',
      'customerLocationAddress',
      'smsRecipientPhone'
    ]) {
      if (raw[piiKey]) {
        privateMeta[piiKey] = raw[piiKey];
      }
    }
    if (raw.deliveryLogistics && typeof raw.deliveryLogistics === 'object') {
      const privLogistics: Record<string, any> = {};
      for (const secKey of ['riderPhone', 'otpForDelivery', 'pickupOtp', 'senderAddress', 'recipientAddress']) {
        if (raw.deliveryLogistics[secKey]) {
          privLogistics[secKey] = raw.deliveryLogistics[secKey];
        }
      }
      if (Object.keys(privLogistics).length > 0) {
        privateMeta.deliveryLogisticsPrivate = {
          ...(getRuntimeCollection('request_private_meta').get(requestId)?.deliveryLogisticsPrivate || {}),
          ...privLogistics
        };
      }
    }
    if (Object.keys(privateMeta).length > 0) {
      const privCol = getRuntimeCollection('request_private_meta');
      privCol.set(requestId, { ...(privCol.get(requestId) || {}), ...privateMeta });
    }

    const nowIso = new Date().toISOString();
    let mergedRaw: any = existing
      ? {
          ...existing,
          ...raw,
          id: requestId,
          // Never allow non-admins to reassign ownership
          customerId: existing.customerId || session.userId,
          updatedAt: nowIso
        }
      : {
          ...raw,
          id: requestId,
          customerId: viewerIsAdmin && raw.customerId ? sanitizeStr(raw.customerId, 80) : session.userId,
          customerName: sanitizeStr(raw.customerName, 100) || session.name || 'NVIEL Customer',
          customerCountry: sanitizeStr(raw.customerCountry, 80) || 'India',
          isInternationalOrder:
            raw.isInternationalOrder === true ||
            (raw.customerCountry ? !isIndiaCountry(sanitizeStr(raw.customerCountry, 80)) : false),
          preferredCreatorType:
            raw.preferredCreatorType === 'individual_artist' ||
            raw.preferredCreatorType === 'small_business' ||
            raw.preferredCreatorType === 'any'
              ? raw.preferredCreatorType
              : undefined,
          title: sanitizeStr(raw.title, 200) || 'Custom Creation',
          description: sanitizeStr(raw.description, 4000),
          status: raw.status || 'open',
          bids: Array.isArray(raw.bids) ? raw.bids : [],
          createdAt: raw.createdAt || nowIso,
          updatedAt: nowIso
        };

    // Authoritative server-side 4-tier India-only geo-cascade & skill-relevance dispatch for new open requests
    let dispatchedCreator: CreatorProfile | undefined;
    if (!existing && !mergedRaw.isDirectToCreator && (mergedRaw.status || 'open') === 'open') {
      const creatorsRaw = (await loadAllCreatorsRaw()) as CreatorProfile[];
      const dispatchOutcome = buildInitialDispatchPatch(mergedRaw as CustomRequest, creatorsRaw);
      if (dispatchOutcome.assignedCreator || dispatchOutcome.plan.rankedCandidates.length > 0) {
        mergedRaw = {
          ...mergedRaw,
          ...dispatchOutcome.updatedRequest,
          updatedAt: nowIso
        };
        dispatchedCreator = dispatchOutcome.assignedCreator;
      } else {
        // Preserve normalized international/country scope even if no creator in server cache yet
        mergedRaw.customerCountry = dispatchOutcome.plan.customerCountry;
        mergedRaw.isInternationalOrder = dispatchOutcome.plan.isInternationalOrder;
        mergedRaw.matchingRadiusStage = dispatchOutcome.plan.isInternationalOrder
          ? 'all_india'
          : mergedRaw.matchingRadiusStage || 'same_city';
        mergedRaw.dispatchScopeLabel = getStageHumanLabel(
          mergedRaw.matchingRadiusStage,
          dispatchOutcome.plan.isInternationalOrder
        );
      }
    }

    const sanitizedPublic = sanitizeRequestForFirestore(mergedRaw);
    runtimeCol.set(requestId, sanitizedPublic);

    await withAdminDb('upsertMarketplaceRequest', async (db) => {
      await db.collection('requests').doc(requestId).set(sanitizedPublic, { merge: true });
    }, undefined);

    refreshAnalyticsFromRuntime();
    broadcastMarketplaceEvent('request:upserted', { request: sanitizedPublic });

    // Notify matched Indian creator and customer on initial server dispatch
    if (!existing && dispatchedCreator) {
      await notifyDispatchParticipants({
        request: sanitizedPublic as CustomRequest,
        creator: dispatchedCreator,
        isEscalation: false
      });
    }

    return res.json({
      success: true,
      request: projectRequestForViewer(sanitizedPublic, session)
    });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/requests:', err);
    return res.status(500).json({ success: false, error: 'Failed to save custom request.' });
  }
});

marketplaceRouter.post(
  '/requests/:id/bid',
  sessionAuthMiddleware(['INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE']),
  async (req, res) => {
    try {
      const session = (req as any).userSession as UserSession;
      const requestId = sanitizeStr(req.params.id, 80);
      const rawBid = req.body?.bid || req.body;

      if (!requestId || !rawBid || typeof rawBid !== 'object') {
        return res.status(400).json({ success: false, error: 'Request ID and bid payload are required.' });
      }

      const runtimeCol = getRuntimeCollection('requests');
      let targetReq = runtimeCol.get(requestId);
      if (!targetReq) {
        targetReq = await withAdminDb('getRequestForBid', async (db) => {
          const snap = await db.collection('requests').doc(requestId).get();
          return snap.exists ? { ...snap.data(), id: snap.id } : null;
        }, null);
      }

      if (!targetReq) {
        return res.status(404).json({ success: false, error: 'Custom request not found.' });
      }

      const bidId = sanitizeStr(rawBid.id, 80) || `bid_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const creatorId = isAdmin(session) && rawBid.creatorId ? sanitizeStr(rawBid.creatorId, 80) : session.userId;

      const cleanBid = cleanFirestoreData({
        ...rawBid,
        id: bidId,
        creatorId,
        creatorName: sanitizeStr(rawBid.creatorName, 100) || session.name || 'Verified Creator',
        creatorCity: sanitizeStr(rawBid.creatorCity, 80) || 'India',
        creatorType:
          rawBid.creatorType ||
          session.creatorType ||
          (session.role === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist'),
        priceQuote: Math.max(1, Number(rawBid.priceQuote) || 0),
        completionDays: Math.max(1, Number(rawBid.completionDays) || 5),
        proposalNote: sanitizeStr(rawBid.proposalNote, 1500),
        createdAt: rawBid.createdAt || new Date().toISOString()
      });
      delete cleanBid.creatorEmail;
      delete cleanBid.creatorPhone;

      const existingBids = Array.isArray(targetReq.bids) ? targetReq.bids : [];
      const alreadyIdx = existingBids.findIndex((b: any) => b.id === bidId);
      const nextBids =
        alreadyIdx >= 0
          ? existingBids.map((b: any, i: number) => (i === alreadyIdx ? cleanBid : b))
          : [...existingBids, cleanBid];

      const updatedReq = sanitizeRequestForFirestore({
        ...targetReq,
        bids: nextBids,
        updatedAt: new Date().toISOString()
      });

      runtimeCol.set(requestId, updatedReq);
      await withAdminDb('saveRequestBid', async (db) => {
        await db.collection('requests').doc(requestId).set(updatedReq, { merge: true });
      }, undefined);

      refreshAnalyticsFromRuntime();
      broadcastMarketplaceEvent('request:bid', {
        requestId,
        bid: cleanBid,
        request: updatedReq
      });

      return res.json({ success: true, bid: cleanBid, request: updatedReq });
    } catch (err: any) {
      console.error('Error in POST /api/marketplace/requests/:id/bid:', err);
      return res.status(500).json({ success: false, error: 'Failed to submit creator bid.' });
    }
  }
);

// Customer Edit / Cancel Custom Request
marketplaceRouter.patch('/requests/:id', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.id, 80);
    const updates = req.body || {};

    if (!requestId || !updates || typeof updates !== 'object') {
      return res.status(400).json({ success: false, error: 'Request ID and update fields are required.' });
    }

    const runtimeCol = getRuntimeCollection('requests');
    let targetReq = runtimeCol.get(requestId);
    if (!targetReq) {
      targetReq = await withAdminDb('getRequestForPatch', async (db) => {
        const snap = await db.collection('requests').doc(requestId).get();
        return snap.exists ? { ...snap.data(), id: snap.id } : null;
      }, null);
    }

    if (!targetReq) {
      return res.status(404).json({ success: false, error: 'Custom request not found.' });
    }

    const isOwner = targetReq.customerId === session.userId;
    const viewerIsAdmin = isAdmin(session);

    if (!isOwner && !viewerIsAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized to modify this custom request.' });
    }

    // Only open requests can be cancelled or edited by customers (unless admin)
    if (!viewerIsAdmin && targetReq.status !== 'open' && updates.status === 'cancelled') {
      return res.status(400).json({ success: false, error: 'In-production orders cannot be cancelled directly. Please file a dispute or contact support.' });
    }

    const nowIso = new Date().toISOString();
    const cleanUpdates: Record<string, any> = {
      updatedAt: nowIso
    };

    if (updates.status === 'cancelled') {
      cleanUpdates.status = 'cancelled';
      cleanUpdates.cancelledAt = nowIso;
      cleanUpdates.cancelReason = sanitizeStr(updates.cancelReason, 500) || 'Cancelled by customer';
    }

    if (updates.title) cleanUpdates.title = sanitizeStr(updates.title, 200);
    if (updates.rawDescription || updates.description) {
      cleanUpdates.rawDescription = sanitizeStr(updates.rawDescription || updates.description, 4000);
    }
    if (updates.budgetMax !== undefined) {
      cleanUpdates.budgetMax = Math.max(1, Number(updates.budgetMax) || 100);
    }
    if (updates.deadlineDays !== undefined) {
      cleanUpdates.deadlineDays = Math.max(1, Number(updates.deadlineDays) || 7);
    }
    if (updates.category) cleanUpdates.category = sanitizeStr(updates.category, 80);
    if (updates.subCategory) cleanUpdates.subCategory = sanitizeStr(updates.subCategory, 120);
    if (updates.requestedSize) cleanUpdates.requestedSize = sanitizeStr(updates.requestedSize, 80);
    if (updates.requestedColor) cleanUpdates.requestedColor = sanitizeStr(updates.requestedColor, 80);
    if (updates.qualityTier) cleanUpdates.qualityTier = sanitizeStr(updates.qualityTier, 80);
    if (updates.customerCity) cleanUpdates.customerCity = sanitizeStr(updates.customerCity, 80);
    if (updates.customerPincode) cleanUpdates.customerPincode = sanitizeStr(updates.customerPincode, 20);
    if (updates.referenceImage) cleanUpdates.referenceImage = updates.referenceImage;
    if (Array.isArray(updates.referenceImages)) cleanUpdates.referenceImages = updates.referenceImages;
    if (updates.aiSpecs && typeof updates.aiSpecs === 'object') cleanUpdates.aiSpecs = updates.aiSpecs;

    const merged = sanitizeRequestForFirestore({
      ...targetReq,
      ...cleanUpdates
    });

    runtimeCol.set(requestId, merged);
    await withAdminDb('patchMarketplaceRequest', async (db) => {
      await db.collection('requests').doc(requestId).set(merged, { merge: true });
    }, undefined);

    refreshAnalyticsFromRuntime();
    broadcastMarketplaceEvent('request:upserted', { request: merged });

    return res.json({
      success: true,
      request: projectRequestForViewer(merged, session)
    });
  } catch (err: any) {
    console.error('Error in PATCH /api/marketplace/requests/:id:', err);
    return res.status(500).json({ success: false, error: 'Failed to update custom request.' });
  }
});

// Settle 50% Remaining Balance on Delivery Online via Nviel
marketplaceRouter.post('/requests/:id/settle-balance', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.id, 80);
    const { transactionId, utr, paymentMethod = 'UPI' } = req.body || {};

    if (!requestId) {
      return res.status(400).json({ success: false, error: 'Request ID is required.' });
    }

    const runtimeCol = getRuntimeCollection('requests');
    let targetReq = runtimeCol.get(requestId);
    if (!targetReq) {
      targetReq = await withAdminDb('getRequestForSettleBalance', async (db) => {
        const snap = await db.collection('requests').doc(requestId).get();
        return snap.exists ? { ...snap.data(), id: snap.id } : null;
      }, null);
    }

    if (!targetReq) {
      return res.status(404).json({ success: false, error: 'Order request not found.' });
    }

    const isOwner = targetReq.customerId === session.userId;
    const viewerIsAdmin = isAdmin(session);
    if (!isOwner && !viewerIsAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized to settle balance on this order.' });
    }

    const totalOrderValue =
      (targetReq.depositAmount && targetReq.remainingAmount)
        ? (targetReq.depositAmount + targetReq.remainingAmount)
        : (targetReq.paidAmount || targetReq.budgetMax || 0);

    const nowIso = new Date().toISOString();
    const updatedReq = sanitizeRequestForFirestore({
      ...targetReq,
      remainingPaid: true,
      paidAmount: totalOrderValue,
      balanceSettlementTxnId: sanitizeStr(transactionId || utr || `BAL-${Date.now()}`, 100),
      balanceSettlementMethod: sanitizeStr(paymentMethod, 40),
      balanceSettledAt: nowIso,
      updatedAt: nowIso
    });

    runtimeCol.set(requestId, updatedReq);
    await withAdminDb('saveRequestBalanceSettlement', async (db) => {
      await db.collection('requests').doc(requestId).set(updatedReq, { merge: true });
    }, undefined);

    refreshAnalyticsFromRuntime();
    broadcastMarketplaceEvent('request:upserted', { request: updatedReq });

    return res.json({
      success: true,
      message: '50% balance settled successfully via Nviel.',
      request: projectRequestForViewer(updatedReq, session)
    });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/requests/:id/settle-balance:', err);
    return res.status(500).json({ success: false, error: 'Failed to settle order balance.' });
  }
});

// =========================================================
// SAVED DEMANDS / WISHLIST (User-Scoped & Authenticated)
// =========================================================
marketplaceRouter.get('/saved-demands', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const runtimeCol = getRuntimeCollection('saved_demands');
    const userDemands: any[] = [];

    for (const item of runtimeCol.values()) {
      if (item && (item.userId === session.userId || (session.email && item.userEmail === session.email.toLowerCase()))) {
        userDemands.push(item);
      }
    }

    await withAdminDb('loadUserSavedDemands', async (db) => {
      const snap = await db.collection('saved_demands').where('userId', '==', session.userId).limit(100).get();
      snap.docs.forEach((docSnap) => {
        const data = { ...docSnap.data(), id: docSnap.id };
        if (!runtimeCol.has(docSnap.id)) {
          runtimeCol.set(docSnap.id, data);
          userDemands.push(data);
        }
      });
    }, undefined);

    userDemands.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));

    return res.json({ success: true, demands: userDemands });
  } catch (err: any) {
    console.error('Error in GET /api/marketplace/saved-demands:', err);
    return res.status(500).json({ success: false, error: 'Failed to load saved demands.' });
  }
});

marketplaceRouter.post('/saved-demands', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const raw = req.body?.demand || req.body;
    if (!raw || typeof raw !== 'object' || !raw.title) {
      return res.status(400).json({ success: false, error: 'Demand title is required.' });
    }

    const demandId = sanitizeStr(raw.id, 80) || `demand_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const cleanDemand = cleanFirestoreData({
      id: demandId,
      userId: session.userId,
      userEmail: session.email?.toLowerCase(),
      title: sanitizeStr(raw.title, 180),
      description: sanitizeStr(raw.description, 2000),
      category: sanitizeStr(raw.category, 80) || 'Custom Gifting',
      imageUrl: raw.imageUrl || raw.referenceImage || '',
      estimatedPrice: Math.max(100, Number(raw.estimatedPrice || raw.budgetMax) || 1500),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const runtimeCol = getRuntimeCollection('saved_demands');
    runtimeCol.set(demandId, cleanDemand);

    await withAdminDb('upsertSavedDemand', async (db) => {
      await db.collection('saved_demands').doc(demandId).set(cleanDemand, { merge: true });
    }, undefined);

    return res.json({ success: true, demand: cleanDemand });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/saved-demands:', err);
    return res.status(500).json({ success: false, error: 'Failed to save demand blueprint.' });
  }
});

marketplaceRouter.delete('/saved-demands/:id', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const demandId = sanitizeStr(req.params.id, 80);
    if (!demandId) {
      return res.status(400).json({ success: false, error: 'Demand ID is required.' });
    }

    const runtimeCol = getRuntimeCollection('saved_demands');
    const existing = runtimeCol.get(demandId);
    if (existing && existing.userId !== session.userId && !isAdmin(session)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to delete this saved demand.' });
    }

    runtimeCol.delete(demandId);
    await withAdminDb('deleteSavedDemand', async (db) => {
      await db.collection('saved_demands').doc(demandId).delete();
    }, undefined);

    return res.json({ success: true, id: demandId });
  } catch (err: any) {
    console.error('Error in DELETE /api/marketplace/saved-demands/:id:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete saved demand.' });
  }
});

// =========================================================
// CREATORS DIRECTORY
// =========================================================
marketplaceRouter.post('/creators', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const raw = req.body?.creator || req.body;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ success: false, error: 'Creator profile payload is required.' });
    }

    const creatorId = sanitizeStr(raw.id || raw.userId, 80) || session.userId;
    if (
      creatorId !== session.userId &&
      creatorId !== `creator-${session.userId}` &&
      !isAdmin(session)
    ) {
      return res.status(403).json({ success: false, error: 'Unauthorized to update another creator profile.' });
    }

    const runtimeCol = getRuntimeCollection('creators');
    const existing = runtimeCol.get(creatorId) || {};
    const resolvedCountry = sanitizeStr(raw.country, 80) || existing.country || 'India';
    const sanitized = stripPublicProfilePii({
      ...existing,
      ...raw,
      id: creatorId,
      userId: session.userId,
      name: sanitizeStr(raw.name, 100) || existing.name || session.name || 'Creator',
      city: sanitizeStr(raw.city, 80) || existing.city || 'Mumbai',
      state: sanitizeStr(raw.state, 80) || existing.state || 'Maharashtra',
      country: resolvedCountry,
      internationalShipping:
        typeof raw.internationalShipping === 'boolean'
          ? raw.internationalShipping
          : existing.internationalShipping ?? true,
      updatedAt: new Date().toISOString(),
      createdAt: existing.createdAt || raw.createdAt || new Date().toISOString()
    });

    runtimeCol.set(creatorId, sanitized);
    await withAdminDb('upsertMarketplaceCreator', async (db) => {
      await db.collection('creators').doc(creatorId).set(sanitized, { merge: true });
    }, undefined);

    refreshAnalyticsFromRuntime();
    broadcastMarketplaceEvent('creator:upserted', { creator: sanitized });

    return res.json({ success: true, creator: sanitized });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/creators:', err);
    return res.status(500).json({ success: false, error: 'Failed to save creator profile.' });
  }
});

// =========================================================
// CREATOR GALLERY PRODUCTS
// =========================================================
marketplaceRouter.get('/gallery', async (_req, res) => {
  try {
    const products = await loadAllGalleryRaw();
    return res.json({ success: true, products });
  } catch (err: any) {
    console.error('Error in GET /api/marketplace/gallery:', err);
    return res.status(500).json({ success: false, error: 'Failed to load gallery products.' });
  }
});

marketplaceRouter.post(
  '/gallery',
  sessionAuthMiddleware(['INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE']),
  async (req, res) => {
    try {
      const session = (req as any).userSession as UserSession;
      const raw = req.body?.product || req.body;
      if (!raw || typeof raw !== 'object' || !raw.title) {
        return res.status(400).json({ success: false, error: 'Gallery product title and details are required.' });
      }

      const productId = sanitizeStr(raw.id, 80) || `gal_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const runtimeCol = getRuntimeCollection('gallery_products');
      const existing =
        runtimeCol.get(productId) ||
        (await withAdminDb('getGalleryItemForUpsert', async (db) => {
          const snap = await db.collection('gallery_products').doc(productId).get();
          return snap.exists ? { ...snap.data(), id: snap.id } : null;
        }, null));

      if (
        existing &&
        !isAdmin(session) &&
        !matchesCreatorIdentity(existing.creatorId, session.userId)
      ) {
        return res.status(403).json({ success: false, error: 'Unauthorized: You do not own this gallery product.' });
      }

      const cleanProduct = cleanFirestoreData({
        ...raw,
        id: productId,
        creatorId: existing?.creatorId || (isAdmin(session) && raw.creatorId ? raw.creatorId : session.userId),
        creatorName: sanitizeStr(raw.creatorName, 100) || session.name || 'Creator',
        title: sanitizeStr(raw.title, 180),
        description: sanitizeStr(raw.description, 3000),
        price: Math.max(1, Number(raw.price) || 0),
        deliveryDays: Math.max(1, Number(raw.deliveryDays) || 5),
        createdAt: existing?.createdAt || raw.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      runtimeCol.set(productId, cleanProduct);
      await withAdminDb('upsertGalleryProduct', async (db) => {
        await db.collection('gallery_products').doc(productId).set(cleanProduct, { merge: true });
      }, undefined);

      broadcastMarketplaceEvent('gallery:upserted', { product: cleanProduct });
      return res.json({ success: true, product: cleanProduct });
    } catch (err: any) {
      console.error('Error in POST /api/marketplace/gallery:', err);
      return res.status(500).json({ success: false, error: 'Failed to publish gallery product.' });
    }
  }
);

marketplaceRouter.delete('/gallery/:id', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const productId = sanitizeStr(req.params.id, 80);
    if (!productId) {
      return res.status(400).json({ success: false, error: 'Product ID is required.' });
    }

    const runtimeCol = getRuntimeCollection('gallery_products');
    const existing =
      runtimeCol.get(productId) ||
      (await withAdminDb('getGalleryItemForDelete', async (db) => {
        const snap = await db.collection('gallery_products').doc(productId).get();
        return snap.exists ? { ...snap.data(), id: snap.id } : null;
      }, null));

    if (
      existing &&
      !isAdmin(session) &&
      !matchesCreatorIdentity(existing.creatorId, session.userId)
    ) {
      return res.status(403).json({ success: false, error: 'Unauthorized to delete another creator gallery product.' });
    }

    runtimeCol.delete(productId);
    await withAdminDb('deleteGalleryProduct', async (db) => {
      await db.collection('gallery_products').doc(productId).delete();
    }, undefined);

    broadcastMarketplaceEvent('gallery:deleted', { id: productId });
    return res.json({ success: true, id: productId });
  } catch (err: any) {
    console.error('Error in DELETE /api/marketplace/gallery/:id:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete gallery product.' });
  }
});

// =========================================================
// DIRECT CHAT MESSAGES, PRESENCE, TYPING & AUTHORITATIVE PRICE LOCK
// =========================================================
async function loadChatMessagesForRequest(requestId: string): Promise<any[]> {
  const colName = `chat_${requestId}`;
  const runtimeCol = getRuntimeCollection(colName);

  // Hydrate from disk if runtime store is empty (e.g. after server restart)
  if (runtimeCol.size === 0) {
    const diskMsgs = readChatMessagesFromDisk(requestId);
    diskMsgs.forEach((m) => {
      if (m && m.id && !runtimeCol.has(m.id)) {
        runtimeCol.set(m.id, m);
      }
    });
  }

  await withAdminDb('loadChatMessages', async (db) => {
    const snap = await db.collection('requests').doc(requestId).collection('messages').limit(200).get();
    snap.docs.forEach((docSnap) => {
      const data = { ...docSnap.data(), id: docSnap.id };
      if (!runtimeCol.has(docSnap.id)) {
        runtimeCol.set(docSnap.id, data);
      }
    });
  }, undefined);

  return Array.from(runtimeCol.values()).sort((a, b) => {
    const tA =
      (typeof a.createdAtMillis === 'number' && !Number.isNaN(a.createdAtMillis)
        ? a.createdAtMillis
        : Date.parse(a.createdAt || '') || 0);
    const tB =
      (typeof b.createdAtMillis === 'number' && !Number.isNaN(b.createdAtMillis)
        ? b.createdAtMillis
        : Date.parse(b.createdAt || '') || 0);
    return tA - tB;
  });
}

async function resolveThreadContext(requestId: string): Promise<{ targetReq: any | null; chatMeta: ChatThreadMeta }> {
  const reqCol = getRuntimeCollection('requests');
  let targetReq = reqCol.get(requestId) || null;
  if (!targetReq) {
    targetReq = await withAdminDb('authChatLookupReq', async (db) => {
      const snap = await db.collection('requests').doc(requestId).get();
      return snap.exists ? { ...snap.data(), id: snap.id } : null;
    }, null);
    if (targetReq) {
      reqCol.set(requestId, targetReq);
    }
  }
  const chatMeta = getOrLoadChatMeta(requestId);
  return { targetReq, chatMeta };
}

function collectThreadParticipantIds(targetReq: any | null, chatMeta: ChatThreadMeta, messages: any[] = []): string[] {
  const set = new Set<string>();
  if (targetReq?.customerId) set.add(targetReq.customerId);
  if (targetReq?.currentAssignedCreatorId) set.add(targetReq.currentAssignedCreatorId);
  if (Array.isArray(targetReq?.bids)) {
    targetReq.bids.forEach((b: any) => {
      if (b?.creatorId) set.add(b.creatorId);
    });
  }
  if (chatMeta?.customerId) set.add(chatMeta.customerId);
  if (chatMeta?.creatorId) set.add(chatMeta.creatorId);
  messages.forEach((m) => {
    if (m?.senderId) set.add(m.senderId);
    if (m?.customerId) set.add(m.customerId);
    if (m?.creatorId) set.add(m.creatorId);
  });
  return Array.from(set).filter(Boolean);
}

async function authorizeChatParticipant(
  requestId: string,
  session: UserSession
): Promise<{ allowed: boolean; reason?: string; targetReq?: any | null; chatMeta?: ChatThreadMeta }> {
  if (isAdmin(session)) {
    const ctx = await resolveThreadContext(requestId);
    return { allowed: true, ...ctx };
  }

  const { targetReq, chatMeta } = await resolveThreadContext(requestId);

  if (!targetReq) {
    // Check recorded inquiry metadata if it exists
    const hasMetaParticipants = Boolean(chatMeta.customerId && chatMeta.creatorId);
    if (hasMetaParticipants) {
      const isParticipant =
        matchesCreatorIdentity(chatMeta.customerId, session.userId) ||
        matchesCreatorIdentity(chatMeta.creatorId, session.userId);
      if (!isParticipant) {
        return {
          allowed: false,
          reason: 'This inquiry thread is private to the customer and creator.'
        };
      }
    }
    return { allowed: true, targetReq: null, chatMeta };
  }

  if (targetReq.customerId === session.userId) {
    return { allowed: true, targetReq, chatMeta };
  }

  const isCreatorRole = session.role === 'INDIVIDUAL_CREATOR' || session.role === 'SMALL_BUSINESS';
  const isBidder =
    Array.isArray(targetReq.bids) &&
    targetReq.bids.some((b: any) => matchesCreatorIdentity(b.creatorId, session.userId));
  const isAssignedCreator = Boolean(
    targetReq.currentAssignedCreatorId && matchesCreatorIdentity(targetReq.currentAssignedCreatorId, session.userId)
  );

  if (isBidder || isAssignedCreator) {
    return { allowed: true, targetReq, chatMeta };
  }

  if (targetReq.status === 'open' && isCreatorRole) {
    return { allowed: true, targetReq, chatMeta };
  }

  return {
    allowed: false,
    reason: 'Chat is restricted to the order customer, bidding/assigned creator, and NVIEL support.'
  };
}

chatApiRouter.get('/:requestId/messages', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.requestId, 100);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'requestId is required.' });
    }

    const authz = await authorizeChatParticipant(requestId, session);
    if (!authz.allowed) {
      return res.status(403).json({ success: false, error: authz.reason });
    }

    const messages = await loadChatMessagesForRequest(requestId);
    const chatMeta = authz.chatMeta || getOrLoadChatMeta(requestId);
    const presence = computeThreadPresence(requestId, session.userId, authz.targetReq, chatMeta);

    return res.json({
      success: true,
      messages,
      lockedDeal: chatMeta.lockedDeal || null,
      presence
    });
  } catch (err: any) {
    console.error('Error in GET /api/chat/:requestId/messages:', err);
    return res.status(500).json({ success: false, error: 'Failed to load chat messages.' });
  }
});

chatApiRouter.get('/:requestId/presence', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.requestId, 100);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'requestId is required.' });
    }

    const authz = await authorizeChatParticipant(requestId, session);
    if (!authz.allowed) {
      return res.status(403).json({ success: false, error: authz.reason });
    }

    const chatMeta = authz.chatMeta || getOrLoadChatMeta(requestId);
    const presence = computeThreadPresence(requestId, session.userId, authz.targetReq, chatMeta);

    return res.json({
      success: true,
      requestId,
      ...presence
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to read chat presence.' });
  }
});

chatApiRouter.post('/:requestId/typing', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.requestId, 100);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'requestId is required.' });
    }

    const authz = await authorizeChatParticipant(requestId, session);
    if (!authz.allowed) {
      return res.status(403).json({ success: false, error: authz.reason });
    }

    const isTyping = Boolean(req.body?.isTyping);
    const senderRole: 'customer' | 'creator' =
      session.role === 'CUSTOMER' ? 'customer' : 'creator';
    const chatMeta = authz.chatMeta || getOrLoadChatMeta(requestId);
    const participantIds = collectThreadParticipantIds(authz.targetReq || null, chatMeta);

    broadcastChatEventToParticipants(
      'chat:typing',
      {
        requestId,
        userId: session.userId,
        userName: sanitizeStr(req.body?.senderName, 100) || session.name || 'Member',
        senderRole,
        isTyping,
        timestamp: new Date().toISOString()
      },
      participantIds
    );

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to broadcast typing status.' });
  }
});

chatApiRouter.post('/:requestId/messages', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.requestId, 100);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'requestId is required.' });
    }

    const authz = await authorizeChatParticipant(requestId, session);
    if (!authz.allowed) {
      return res.status(403).json({ success: false, error: authz.reason });
    }

    const raw = req.body?.message || req.body;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ success: false, error: 'Message payload is required.' });
    }

    const text = sanitizeStr(raw.text, 4000);
    const attachmentUrl = sanitizeImageOrDataUrl(raw.attachmentUrl || raw.imageUrl);
    if (!text && !attachmentUrl) {
      return res.status(400).json({ success: false, error: 'Message text or attachment is required.' });
    }

    const nowMs = typeof raw.createdAtMillis === 'number' && Number.isFinite(raw.createdAtMillis)
      ? raw.createdAtMillis
      : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const messageId = sanitizeStr(raw.id, 100) || `msg_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const inferredRole: 'customer' | 'creator' | 'system' =
      raw.senderRole === 'system' && isAdmin(session)
        ? 'system'
        : session.role === 'CUSTOMER'
        ? 'customer'
        : 'creator';

    const resolvedCustomerId =
      sanitizeStr(raw.customerId, 80) ||
      authz.targetReq?.customerId ||
      authz.chatMeta?.customerId ||
      (inferredRole === 'customer' ? session.userId : undefined);
    const resolvedCreatorId =
      sanitizeStr(raw.creatorId, 80) ||
      authz.targetReq?.currentAssignedCreatorId ||
      authz.chatMeta?.creatorId ||
      (inferredRole === 'creator' ? session.userId : undefined);
    const resolvedBidId = sanitizeStr(raw.bidId, 80) || authz.chatMeta?.bidId || undefined;

    if (resolvedCustomerId || resolvedCreatorId || resolvedBidId) {
      saveChatMeta(requestId, {
        ...(resolvedCustomerId ? { customerId: resolvedCustomerId } : {}),
        ...(resolvedCreatorId ? { creatorId: resolvedCreatorId } : {}),
        ...(resolvedBidId ? { bidId: resolvedBidId } : {})
      });
    }

    const cleanOffer = raw.offerProposal && typeof raw.offerProposal === 'object'
      ? {
          finalAmount: Math.max(1, Number(raw.offerProposal.finalAmount) || 0),
          completionDays: Math.max(1, Number(raw.offerProposal.completionDays) || 4),
          notes: raw.offerProposal.notes ? sanitizeStr(raw.offerProposal.notes, 1000) : undefined,
          accepted: Boolean(raw.offerProposal.accepted),
          acceptedAt: raw.offerProposal.acceptedAt ? sanitizeStr(raw.offerProposal.acceptedAt, 64) : undefined
        }
      : raw.proposedPrice
      ? {
          finalAmount: Math.max(1, Number(raw.proposedPrice) || 0),
          completionDays: Math.max(1, Number(raw.proposedDays || 4)),
          accepted: raw.offerStatus === 'accepted'
        }
      : undefined;

    const participantsSet = new Set<string>();
    if (resolvedCustomerId) participantsSet.add(resolvedCustomerId);
    if (resolvedCreatorId) {
      participantsSet.add(resolvedCreatorId);
      const bare = resolvedCreatorId.replace(/^creator-/, '');
      participantsSet.add(bare);
      participantsSet.add(`creator-${bare}`);
    }
    participantsSet.add(session.userId);

    const cleanMsg = cleanFirestoreData({
      id: messageId,
      requestId,
      bidId: resolvedBidId,
      customerId: resolvedCustomerId,
      creatorId: resolvedCreatorId,
      participants: Array.from(participantsSet).slice(0, 6),
      senderId: session.userId,
      senderName: sanitizeStr(raw.senderName, 100) || session.name || 'NVIEL Member',
      senderRole: inferredRole,
      text,
      attachmentUrl,
      imageUrl: attachmentUrl,
      attachmentName: raw.attachmentName ? sanitizeStr(raw.attachmentName, 160) : undefined,
      ...(cleanOffer ? { offerProposal: cleanOffer, proposedPrice: cleanOffer.finalAmount, proposedDays: cleanOffer.completionDays } : {}),
      timestamp: sanitizeStr(raw.timestamp, 64) || new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMillis: nowMs,
      createdAt: nowIso
    });

    const runtimeCol = getRuntimeCollection(`chat_${requestId}`);
    runtimeCol.set(messageId, cleanMsg);
    const sortedMsgs = Array.from(runtimeCol.values()).sort(
      (a, b) => (Number(a.createdAtMillis) || Date.parse(a.createdAt || '') || 0) - (Number(b.createdAtMillis) || Date.parse(b.createdAt || '') || 0)
    );
    writeChatMessagesToDisk(requestId, sortedMsgs);

    await withAdminDb('saveChatMessage', async (db) => {
      await db.collection('requests').doc(requestId).collection('messages').doc(messageId).set(cleanMsg, { merge: true });
    }, undefined);

    const updatedMeta = getOrLoadChatMeta(requestId);
    const participantIds = collectThreadParticipantIds(authz.targetReq || null, updatedMeta, sortedMsgs);
    broadcastChatEventToParticipants('chat:message', { requestId, message: cleanMsg }, participantIds);

    return res.json({ success: true, message: cleanMsg });
  } catch (err: any) {
    console.error('Error in POST /api/chat/:requestId/messages:', err);
    return res.status(500).json({ success: false, error: 'Failed to send chat message.' });
  }
});

// Authoritative Server-Side Price Lock Endpoint (Creator / Small Business -> Customer)
chatApiRouter.post(
  '/:requestId/lock-price',
  sessionAuthMiddleware(['INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE']),
  async (req, res) => {
    try {
      const session = (req as any).userSession as UserSession;
      const requestId = sanitizeStr(req.params.requestId, 100);
      if (!requestId) {
        return res.status(400).json({ success: false, error: 'requestId is required.' });
      }

      const authz = await authorizeChatParticipant(requestId, session);
      if (!authz.allowed) {
        return res.status(403).json({ success: false, error: authz.reason });
      }

      const finalAmount = Math.round(Number(req.body?.finalAmount) || 0);
      const completionDays = Math.round(Number(req.body?.completionDays) || 0);
      const notes = sanitizeStr(req.body?.notes, 1000) || 'Final agreed custom price locked in chat.';
      const requestedBidId = sanitizeStr(req.body?.bidId, 80);
      const requestedCustomerId = sanitizeStr(req.body?.customerId, 80);

      if (!Number.isFinite(finalAmount) || finalAmount < 100 || finalAmount > 1000000) {
        return res.status(400).json({
          success: false,
          error: 'Final agreed price must be between ₹100 and ₹10,00,000.'
        });
      }

      if (!Number.isFinite(completionDays) || completionDays < 1 || completionDays > 90) {
        return res.status(400).json({
          success: false,
          error: 'Completion timeline must be between 1 and 90 days.'
        });
      }

      const targetReq = authz.targetReq;
      const existingMeta = authz.chatMeta || getOrLoadChatMeta(requestId);

      if (targetReq && (targetReq.status !== 'open' || targetReq.escrowStatus === 'paid_held_in_nviel' || targetReq.escrowStatus === 'payout_processed')) {
        return res.status(409).json({
          success: false,
          error: 'Order is already funded or past negotiation stage and cannot be re-locked.'
        });
      }

      if (existingMeta.lockedDeal) {
        return res.status(409).json({
          success: false,
          error: `Final price (₹${existingMeta.lockedDeal.finalAmount.toLocaleString('en-IN')}) is already locked for this chat.`,
          lockedDeal: existingMeta.lockedDeal
        });
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const depositAmount = Math.round(finalAmount * 0.5);
      const remainingAmount = finalAmount - depositAmount;
      const resolvedCustomerId = targetReq?.customerId || existingMeta.customerId || requestedCustomerId || '';
      const resolvedCreatorId = targetReq?.currentAssignedCreatorId || existingMeta.creatorId || session.userId;

      let resolvedBidId = requestedBidId || existingMeta.bidId || '';
      let updatedRequest: any = null;

      if (targetReq) {
        const currentBids = Array.isArray(targetReq.bids) ? targetReq.bids : [];
        let matchedBid = currentBids.find(
          (b: any) =>
            (requestedBidId && b.id === requestedBidId) ||
            matchesCreatorIdentity(b.creatorId, session.userId)
        );

        if (!matchedBid) {
          resolvedBidId = resolvedBidId || `bid_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
          matchedBid = cleanFirestoreData({
            id: resolvedBidId,
            requestId,
            creatorId: session.userId,
            creatorName: session.name || 'Verified Creator',
            creatorType: session.creatorType || (session.role === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist'),
            creatorCity: 'India',
            creatorState: 'India',
            creatorRating: 5.0,
            creatorReviewsCount: 0,
            creatorBadge: 'Verified Artisan',
            creatorAvatar: '',
            priceQuote: finalAmount,
            completionDays,
            proposalNote: notes,
            createdAt: nowIso,
            matchedRadius: 'same_city'
          });
        } else {
          resolvedBidId = matchedBid.id;
          matchedBid = {
            ...matchedBid,
            priceQuote: finalAmount,
            completionDays,
            proposalNote: notes || matchedBid.proposalNote
          };
        }

        const nextBids = currentBids.some((b: any) => b.id === matchedBid.id)
          ? currentBids.map((b: any) => (b.id === matchedBid.id ? matchedBid : b))
          : [matchedBid, ...currentBids];

        updatedRequest = sanitizeRequestForFirestore({
          ...targetReq,
          bids: nextBids,
          selectedBidId: matchedBid.id,
          billingBreakdown: {
            ...(targetReq.billingBreakdown || {}),
            basePrice: finalAmount,
            customizationFee: Number(targetReq.billingBreakdown?.customizationFee || 0),
            gstAmount: Number(targetReq.billingBreakdown?.gstAmount || 0),
            deliveryFee: Number(targetReq.billingBreakdown?.deliveryFee || 0),
            platformProtectionFee: Number(targetReq.billingBreakdown?.platformProtectionFee || 0),
            totalAmount: finalAmount
          },
          updatedAt: nowIso
        });

        getRuntimeCollection('requests').set(requestId, updatedRequest);
        await withAdminDb('lockPriceUpdateRequest', async (db) => {
          await db.collection('requests').doc(requestId).set(updatedRequest, { merge: true });
        }, undefined);
      } else {
        resolvedBidId = resolvedBidId || `bid_lock_${nowMs}`;
      }

      const lockedDeal: LockedDealRecord = {
        requestId,
        bidId: resolvedBidId,
        creatorId: resolvedCreatorId,
        creatorName: session.name || 'Verified Studio',
        customerId: resolvedCustomerId,
        finalAmount,
        completionDays,
        notes,
        depositAmount,
        remainingAmount,
        lockedByUserId: session.userId,
        lockedByName: session.name || 'Verified Studio',
        lockedAt: nowIso,
        status: 'locked'
      };

      const savedMeta = saveChatMeta(requestId, {
        customerId: resolvedCustomerId || undefined,
        creatorId: resolvedCreatorId,
        bidId: resolvedBidId,
        lockedDeal
      });

      const participantsSet = new Set<string>();
      if (resolvedCustomerId) participantsSet.add(resolvedCustomerId);
      if (resolvedCreatorId) {
        participantsSet.add(resolvedCreatorId);
        const bare = resolvedCreatorId.replace(/^creator-/, '');
        participantsSet.add(bare);
        participantsSet.add(`creator-${bare}`);
      }
      participantsSet.add(session.userId);

      const lockMsgId = `msg_lock_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
      const lockMsg = cleanFirestoreData({
        id: lockMsgId,
        requestId,
        bidId: resolvedBidId,
        customerId: resolvedCustomerId || undefined,
        creatorId: resolvedCreatorId,
        participants: Array.from(participantsSet).slice(0, 6),
        senderId: session.userId,
        senderRole: 'creator',
        senderName: sanitizeStr(req.body?.creatorDisplayName, 100) || session.name || 'Verified Studio',
        text: `Final agreed price locked at ₹${finalAmount.toLocaleString('en-IN')} (${completionDays} days delivery). You can pay directly inside this chat via Full Escrow or 50% Cashless COD.`,
        offerProposal: {
          finalAmount,
          completionDays,
          notes,
          accepted: false
        },
        proposedPrice: finalAmount,
        proposedDays: completionDays,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMillis: nowMs,
        createdAt: nowIso
      });

      const runtimeCol = getRuntimeCollection(`chat_${requestId}`);
      runtimeCol.set(lockMsgId, lockMsg);
      const sortedMsgs = Array.from(runtimeCol.values()).sort(
        (a, b) => (Number(a.createdAtMillis) || Date.parse(a.createdAt || '') || 0) - (Number(b.createdAtMillis) || Date.parse(b.createdAt || '') || 0)
      );
      writeChatMessagesToDisk(requestId, sortedMsgs);

      await withAdminDb('saveChatLockMessage', async (db) => {
        await db.collection('requests').doc(requestId).collection('messages').doc(lockMsgId).set(lockMsg, { merge: true });
      }, undefined);

      const participantIds = collectThreadParticipantIds(updatedRequest || targetReq, savedMeta, sortedMsgs);
      broadcastChatEventToParticipants('chat:message', { requestId, message: lockMsg }, participantIds);
      broadcastChatEventToParticipants(
        'chat:price_locked',
        { requestId, lockedDeal, message: lockMsg, request: updatedRequest },
        participantIds
      );
      if (updatedRequest) {
        broadcastMarketplaceEvent('request:upserted', { request: updatedRequest });
      }

      return res.json({
        success: true,
        lockedDeal,
        message: lockMsg,
        request: updatedRequest ? projectRequestForViewer(updatedRequest, session) : null
      });
    } catch (err: any) {
      console.error('Error in POST /api/chat/:requestId/lock-price:', err);
      return res.status(500).json({ success: false, error: 'Failed to lock final price.' });
    }
  }
);

marketplaceRouter.use('/chat', chatApiRouter);

// =========================================================
// AUTHORITATIVE GEO-CASCADE DISPATCH ENGINE, RESPOND, REROUTE & SLA ESCALATION
// =========================================================
async function notifyDispatchParticipants(params: {
  request: CustomRequest;
  creator: CreatorProfile;
  isEscalation: boolean;
  previousStage?: string;
}): Promise<void> {
  const { request, creator, isEscalation, previousStage } = params;
  const stageLabel = getStageHumanLabel(
    request.matchingRadiusStage || 'same_city',
    Boolean(request.isInternationalOrder)
  );
  const creatorDisplay = creator.businessName || creator.name;
  const isIntl = Boolean(request.isInternationalOrder);

  try {
    const creatorNotif = await dispatchNotificationAdmin({
      recipientId: creator.id,
      userId: creator.userId || creator.id,
      recipientRole: 'creator',
      type: 'new_request_alert',
      title: isIntl
        ? `International Order Match (${request.customerCountry})`
        : isEscalation
        ? `Priority Escalated Lead (${stageLabel})`
        : `New Skill-Matched Lead (${stageLabel})`,
      message: `Custom brief "${request.title}" (${request.category}) from ${request.customerCity}, ${request.customerCountry || 'India'} matched your ${creator.city}, ${creator.state} craft skills. Respond within 15 minutes.`,
      requestId: request.id,
      category: request.category
    });
    broadcastNotificationEvent(
      { recipientId: creator.id, userId: creator.userId || creator.id, recipientRole: 'creator' },
      'notification:created',
      { notification: creatorNotif }
    );
  } catch (err) {
    console.warn('Creator dispatch notification failed:', err);
  }

  if (request.customerId) {
    try {
      const custNotif = await dispatchNotificationAdmin({
        recipientId: request.customerId,
        userId: request.customerId,
        recipientRole: 'customer',
        type: 'system',
        title: isEscalation
          ? `Order Escalated (${stageLabel})`
          : `Matched with Indian ${creator.creatorType === 'small_business' ? 'Studio' : 'Artisan'}`,
        message: isEscalation
          ? `Forwarded "${request.title}"${previousStage ? ` from ${previousStage}` : ''} to ${creatorDisplay} (${creator.city}, ${creator.state}).`
          : `"${request.title}" dispatched to ${creatorDisplay} in ${creator.city}, ${creator.state} under ${stageLabel}.`,
        requestId: request.id,
        category: request.category
      });
      broadcastNotificationEvent(
        { recipientId: request.customerId, userId: request.customerId, recipientRole: 'customer' },
        'notification:created',
        { notification: custNotif }
      );
    } catch (err) {
      console.warn('Customer dispatch notification failed:', err);
    }
  }
}

marketplaceRouter.post('/dispatch/preview', async (req, res) => {
  try {
    const raw = req.body?.request || req.body;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ success: false, error: 'Request payload is required for dispatch preview.' });
    }
    const creatorsRaw = (await loadAllCreatorsRaw()) as CreatorProfile[];
    const plan = buildDispatchCascadePlan(raw as CustomRequest, creatorsRaw);
    return res.json({
      success: true,
      isInternationalOrder: plan.isInternationalOrder,
      customerCountry: plan.customerCountry,
      activeStage: plan.activeStage,
      stageLabel: getStageHumanLabel(plan.activeStage, plan.isInternationalOrder),
      stageBreakdown: plan.stageBreakdown,
      totalMatchedIndianCreators: plan.rankedCandidates.length,
      topMatches: plan.rankedCandidates.slice(0, 6).map((c) => ({
        creatorId: c.creator.id,
        creatorName: c.creator.businessName || c.creator.name,
        creatorType: c.creator.creatorType,
        city: c.creator.city,
        state: c.creator.state,
        country: c.creator.country || 'India',
        stage: c.tier,
        distanceKm: c.distanceKm,
        skillMatchScore: c.skillMatchScore,
        matchedSkills: c.matchedSkills,
        matchReason: c.matchReason
      }))
    });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/dispatch/preview:', err);
    return res.status(500).json({ success: false, error: 'Failed to preview dispatch matches.' });
  }
});

marketplaceRouter.post(
  '/requests/:id/respond',
  sessionAuthMiddleware(['INDIVIDUAL_CREATOR', 'SMALL_BUSINESS', 'FOUNDER', 'EMPLOYEE']),
  async (req, res) => {
    try {
      const session = (req as any).userSession as UserSession;
      const requestId = sanitizeStr(req.params.id, 80);
      const action = req.body?.action === 'accept' ? 'accept' : req.body?.action === 'decline' ? 'decline' : null;
      if (!requestId || !action) {
        return res.status(400).json({ success: false, error: 'Request ID and valid action (accept/decline) are required.' });
      }

      const runtimeCol = getRuntimeCollection('requests');
      let targetReq = runtimeCol.get(requestId);
      if (!targetReq) {
        targetReq = await withAdminDb('getRequestForRespond', async (db) => {
          const snap = await db.collection('requests').doc(requestId).get();
          return snap.exists ? { ...snap.data(), id: snap.id } : null;
        }, null);
      }

      if (!targetReq) {
        return res.status(404).json({ success: false, error: 'Custom request not found.' });
      }

      if (targetReq.status !== 'open') {
        return res.status(409).json({ success: false, error: 'This custom request is no longer open for dispatch response.' });
      }

      const allCreators = (await loadAllCreatorsRaw()) as CreatorProfile[];
      const requestedCreatorId = sanitizeStr(req.body?.creatorId, 80);
      const actingCreator =
        allCreators.find(
          (c) =>
            (requestedCreatorId && isAdmin(session) && c.id === requestedCreatorId) ||
            matchesCreatorIdentity(c.id, session.userId) ||
            (c.userId && matchesCreatorIdentity(c.userId, session.userId))
        ) ||
        ({
          id: isAdmin(session) && requestedCreatorId ? requestedCreatorId : session.userId,
          userId: session.userId,
          name: session.name || 'Verified Creator',
          creatorType:
            session.creatorType ||
            (session.role === 'SMALL_BUSINESS' ? 'small_business' : 'individual_artist'),
          city: sanitizeStr(req.body?.city, 80) || 'Mumbai',
          state: sanitizeStr(req.body?.state, 80) || 'Maharashtra',
          country: 'India',
          avatar: '',
          rating: 5.0,
          reviewsCount: 0,
          completedOrders: 0,
          skills: [],
          categories: [targetReq.category || 'Custom Gifting'],
          bio: '',
          badge: 'Verified Artisan',
          verified: true,
          estMonthlyEarning: '',
          skillCategory: '',
          portfolio: [],
          gigs: []
        } as CreatorProfile);

      if (action === 'accept') {
        const quoteDetails = req.body?.quoteDetails && typeof req.body.quoteDetails === 'object'
          ? {
              priceQuote: Number(req.body.quoteDetails.priceQuote) || undefined,
              completionDays: Number(req.body.quoteDetails.completionDays) || undefined,
              proposalNote: sanitizeStr(req.body.quoteDetails.proposalNote, 1500) || undefined
            }
          : undefined;

        const { updatedRequest, newBid } = buildAcceptDispatchPatch(
          targetReq as CustomRequest,
          actingCreator,
          quoteDetails
        );
        const sanitizedReq = sanitizeRequestForFirestore({
          ...updatedRequest,
          updatedAt: new Date().toISOString()
        });

        runtimeCol.set(requestId, sanitizedReq);
        await withAdminDb('saveDispatchAccept', async (db) => {
          await db.collection('requests').doc(requestId).set(sanitizedReq, { merge: true });
        }, undefined);

        refreshAnalyticsFromRuntime();
        broadcastMarketplaceEvent('request:bid', { requestId, bid: newBid, request: sanitizedReq });
        broadcastMarketplaceEvent('request:upserted', { request: sanitizedReq });

        if (sanitizedReq.customerId) {
          try {
            const notif = await dispatchNotificationAdmin({
              recipientId: sanitizedReq.customerId,
              userId: sanitizedReq.customerId,
              recipientRole: 'customer',
              type: 'creator_bid',
              title: 'Indian Creator Accepted Your Lead',
              message: `${actingCreator.businessName || actingCreator.name} (${actingCreator.city}, ${actingCreator.state}) accepted "${sanitizedReq.title}" at ₹${newBid.priceQuote.toLocaleString('en-IN')}.`,
              requestId,
              category: sanitizedReq.category
            });
            broadcastNotificationEvent(
              { recipientId: sanitizedReq.customerId, userId: sanitizedReq.customerId, recipientRole: 'customer' },
              'notification:created',
              { notification: notif }
            );
          } catch {}
        }

        return res.json({
          success: true,
          action: 'accept',
          bid: newBid,
          request: projectRequestForViewer(sanitizedReq, session)
        });
      }

      // Action === 'decline': escalate strictly along Nearby -> City -> Nearby Cities -> State -> Pan-India
      const isAssignedOrAdmin =
        isAdmin(session) ||
        !targetReq.currentAssignedCreatorId ||
        matchesCreatorIdentity(targetReq.currentAssignedCreatorId, session.userId) ||
        matchesCreatorIdentity(targetReq.currentAssignedCreatorId, actingCreator.id);

      if (!isAssignedOrAdmin) {
        return res.status(403).json({ success: false, error: 'Only the currently assigned creator can decline this active SLA slot.' });
      }

      const reason = sanitizeStr(req.body?.reason, 400) || 'Declined by creator; auto-escalating to next Indian match.';
      const escalation = buildEscalateDispatchPatch(
        targetReq as CustomRequest,
        allCreators,
        reason,
        'declined',
        actingCreator
      );

      const sanitizedEscalated = sanitizeRequestForFirestore({
        ...escalation.updatedRequest,
        updatedAt: new Date().toISOString()
      });

      runtimeCol.set(requestId, sanitizedEscalated);
      await withAdminDb('saveDispatchDeclineEscalation', async (db) => {
        await db.collection('requests').doc(requestId).set(sanitizedEscalated, { merge: true });
      }, undefined);

      refreshAnalyticsFromRuntime();
      broadcastMarketplaceEvent('request:upserted', { request: sanitizedEscalated });

      if (escalation.nextCreator) {
        await notifyDispatchParticipants({
          request: sanitizedEscalated as CustomRequest,
          creator: escalation.nextCreator,
          isEscalation: true,
          previousStage: getStageHumanLabel(escalation.previousStage, Boolean(sanitizedEscalated.isInternationalOrder))
        });
      }

      return res.json({
        success: true,
        action: 'decline',
        wasRerouted: escalation.wasRerouted,
        previousStage: escalation.previousStage,
        newStage: escalation.newStage,
        nextCreator: escalation.nextCreator ? stripPublicProfilePii(escalation.nextCreator) : null,
        request: projectRequestForViewer(sanitizedEscalated, session)
      });
    } catch (err: any) {
      console.error('Error in POST /api/marketplace/requests/:id/respond:', err);
      return res.status(500).json({ success: false, error: 'Failed to process creator dispatch response.' });
    }
  }
);

marketplaceRouter.post('/requests/:id/reroute', sessionAuthMiddleware(), async (req, res) => {
  try {
    const session = (req as any).userSession as UserSession;
    const requestId = sanitizeStr(req.params.id, 80);
    if (!requestId) {
      return res.status(400).json({ success: false, error: 'Request ID is required.' });
    }

    const runtimeCol = getRuntimeCollection('requests');
    let targetReq = runtimeCol.get(requestId);
    if (!targetReq) {
      targetReq = await withAdminDb('getRequestForReroute', async (db) => {
        const snap = await db.collection('requests').doc(requestId).get();
        return snap.exists ? { ...snap.data(), id: snap.id } : null;
      }, null);
    }

    if (!targetReq) {
      return res.status(404).json({ success: false, error: 'Custom request not found.' });
    }

    const isOwner = targetReq.customerId === session.userId;
    if (!isOwner && !isAdmin(session)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to forward/re-route this request.' });
    }

    if (targetReq.status !== 'open') {
      return res.status(409).json({ success: false, error: 'Only open requests can be re-routed across India tiers.' });
    }

    const allCreators = (await loadAllCreatorsRaw()) as CreatorProfile[];
    const reason = sanitizeStr(req.body?.reason, 400) || 'Customer requested escalation to next best skill-matched Indian creator.';
    const escalation = buildEscalateDispatchPatch(
      targetReq as CustomRequest,
      allCreators,
      reason,
      'declined',
      targetReq.currentAssignedCreatorId
        ? {
            id: targetReq.currentAssignedCreatorId,
            name: targetReq.currentAssignedCreatorName,
            creatorType: targetReq.currentAssignedCreatorType
          }
        : undefined
    );

    const sanitizedEscalated = sanitizeRequestForFirestore({
      ...escalation.updatedRequest,
      updatedAt: new Date().toISOString()
    });

    runtimeCol.set(requestId, sanitizedEscalated);
    await withAdminDb('saveManualReroute', async (db) => {
      await db.collection('requests').doc(requestId).set(sanitizedEscalated, { merge: true });
    }, undefined);

    refreshAnalyticsFromRuntime();
    broadcastMarketplaceEvent('request:upserted', { request: sanitizedEscalated });

    if (escalation.nextCreator) {
      await notifyDispatchParticipants({
        request: sanitizedEscalated as CustomRequest,
        creator: escalation.nextCreator,
        isEscalation: true,
        previousStage: getStageHumanLabel(escalation.previousStage, Boolean(sanitizedEscalated.isInternationalOrder))
      });
    }

    return res.json({
      success: true,
      wasRerouted: escalation.wasRerouted,
      previousStage: escalation.previousStage,
      newStage: escalation.newStage,
      nextCreator: escalation.nextCreator ? stripPublicProfilePii(escalation.nextCreator) : null,
      request: projectRequestForViewer(sanitizedEscalated, session)
    });
  } catch (err: any) {
    console.error('Error in POST /api/marketplace/requests/:id/reroute:', err);
    return res.status(500).json({ success: false, error: 'Failed to re-route custom request.' });
  }
});

let isEscalationSweeperRunning = false;
export async function processExpiredDispatchEscalations(): Promise<{
  checkedCount: number;
  escalatedCount: number;
  escalatedRequestIds: string[];
}> {
  if (isEscalationSweeperRunning) {
    return { checkedCount: 0, escalatedCount: 0, escalatedRequestIds: [] };
  }
  isEscalationSweeperRunning = true;
  const escalatedRequestIds: string[] = [];
  let checkedCount = 0;

  try {
    const requestsRaw = await loadAllRequestsRaw();
    const creatorsRaw = (await loadAllCreatorsRaw()) as CreatorProfile[];
    const nowMs = Date.now();
    const runtimeCol = getRuntimeCollection('requests');

    for (const reqItem of requestsRaw) {
      if (
        !reqItem ||
        reqItem.status !== 'open' ||
        reqItem.isDirectToCreator ||
        !reqItem.currentAssignedCreatorId ||
        !reqItem.assignmentExpiresAt
      ) {
        continue;
      }

      checkedCount += 1;
      const expiresMs = Date.parse(reqItem.assignmentExpiresAt);
      if (Number.isNaN(expiresMs) || expiresMs > nowMs) {
        continue;
      }

      // Skip if current assigned creator already accepted / submitted a bid on this request
      const hasCurrentCreatorBid =
        Array.isArray(reqItem.bids) &&
        reqItem.bids.some((b: any) => matchesCreatorIdentity(b.creatorId, reqItem.currentAssignedCreatorId));
      if (hasCurrentCreatorBid) {
        continue;
      }

      const escalation = buildEscalateDispatchPatch(
        reqItem as CustomRequest,
        creatorsRaw,
        '15-min SLA window expired with no response — automatically cascaded to next Indian skill match.',
        'timed_out',
        {
          id: reqItem.currentAssignedCreatorId,
          name: reqItem.currentAssignedCreatorName,
          creatorType: reqItem.currentAssignedCreatorType
        }
      );

      const sanitized = sanitizeRequestForFirestore({
        ...escalation.updatedRequest,
        updatedAt: new Date().toISOString()
      });

      runtimeCol.set(reqItem.id, sanitized);
      await withAdminDb('autoEscalateExpiredDispatch', async (db) => {
        await db.collection('requests').doc(reqItem.id).set(sanitized, { merge: true });
      }, undefined);

      broadcastMarketplaceEvent('request:upserted', { request: sanitized });
      escalatedRequestIds.push(reqItem.id);

      if (escalation.nextCreator) {
        await notifyDispatchParticipants({
          request: sanitized as CustomRequest,
          creator: escalation.nextCreator,
          isEscalation: true,
          previousStage: getStageHumanLabel(escalation.previousStage, Boolean(sanitized.isInternationalOrder))
        });
      }
    }

    if (escalatedRequestIds.length > 0) {
      refreshAnalyticsFromRuntime();
    }

    return {
      checkedCount,
      escalatedCount: escalatedRequestIds.length,
      escalatedRequestIds
    };
  } catch (err) {
    console.warn('Error inside processExpiredDispatchEscalations:', err);
    return { checkedCount, escalatedCount: escalatedRequestIds.length, escalatedRequestIds };
  } finally {
    isEscalationSweeperRunning = false;
  }
}

marketplaceRouter.post('/dispatch/process-escalations', async (_req, res) => {
  try {
    const result = await processExpiredDispatchEscalations();
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Failed to process SLA escalations.' });
  }
});

// Background 30-second server SLA sweeper so Nearby -> City -> State -> Pan-India escalation happens even when browsers are closed
const slaEscalationInterval = setInterval(() => {
  processExpiredDispatchEscalations().catch(() => {});
}, 30000);
if (typeof slaEscalationInterval.unref === 'function') {
  slaEscalationInterval.unref();
}
