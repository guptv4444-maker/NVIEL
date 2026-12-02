import type express from 'express';

export type NotificationStreamEvent =
  | 'init'
  | 'notification:created'
  | 'notification:updated'
  | 'notification:deleted'
  | 'notification:read_all';

interface ConnectedClient {
  id: string;
  userId: string;
  email?: string;
  role: string;
  res: express.Response;
  heartbeatTimer: NodeJS.Timeout;
}

const connectedClients = new Map<string, ConnectedClient>();

function formatSseMessage(event: NotificationStreamEvent, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function registerNotificationClient(params: {
  userId: string;
  email?: string;
  role: string;
  res: express.Response;
}): () => void {
  const clientId = `${params.userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const heartbeatTimer = setInterval(() => {
    try {
      params.res.write(': keepalive\n\n');
    } catch {
      cleanup();
    }
  }, 25000);

  const client: ConnectedClient = {
    id: clientId,
    userId: params.userId,
    email: params.email?.trim().toLowerCase(),
    role: params.role,
    res: params.res,
    heartbeatTimer
  };

  connectedClients.set(clientId, client);

  const cleanup = () => {
    const existing = connectedClients.get(clientId);
    if (existing) {
      clearInterval(existing.heartbeatTimer);
      connectedClients.delete(clientId);
    }
  };

  return cleanup;
}

export function sendSseEventToClient(
  res: express.Response,
  event: NotificationStreamEvent,
  payload: unknown
): void {
  try {
    res.write(formatSseMessage(event, payload));
  } catch {
    // Ignore closed stream writes; close listener cleans up client
  }
}

export function broadcastNotificationEvent(
  target: {
    userId?: string;
    recipientId?: string;
    recipientEmail?: string;
    recipientRole?: string;
  },
  event: NotificationStreamEvent,
  payload: unknown
): number {
  const targetUserId = target.userId?.trim();
  const targetRecipientId = target.recipientId?.trim();
  const targetEmail = target.recipientEmail?.trim().toLowerCase();
  const targetRole = target.recipientRole?.trim().toLowerCase();

  let delivered = 0;

  for (const client of connectedClients.values()) {
    // Enforce strict role isolation when recipientRole is customer or creator
    const clientIsCreator =
      client.role === 'INDIVIDUAL_CREATOR' || client.role === 'SMALL_BUSINESS';
    const clientIsCustomer = client.role === 'CUSTOMER';

    if (targetRole === 'creator' && clientIsCustomer) continue;
    if (targetRole === 'customer' && clientIsCreator) continue;

    const matchesUser =
      (targetUserId &&
        (targetUserId === client.userId ||
          targetUserId === `creator-${client.userId}`)) ||
      (targetRecipientId &&
        (targetRecipientId === client.userId ||
          targetRecipientId === `creator-${client.userId}`)) ||
      (targetEmail && client.email && targetEmail === client.email) ||
      (targetRole === 'all' && !targetUserId && !targetRecipientId && !targetEmail);

    if (matchesUser) {
      sendSseEventToClient(client.res, event, payload);
      delivered += 1;
    }
  }

  return delivered;
}

export function getActiveNotificationStreamCount(): number {
  return connectedClients.size;
}
