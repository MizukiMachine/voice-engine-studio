/**
 * Session Context Injection Service
 * Issue: #42 - Session Context Injection for Real-time Notifications
 *
 * This service manages pending messages for injection into active WebRTC sessions.
 * In production, consider using Redis Pub/Sub for real-time delivery.
 */

// In-memory storage for pending messages (per user)
// In production, replace with Redis or similar
interface PendingMessage {
  id: string;
  userId: string;
  sessionId: string | null;
  type: 'notification' | 'location';
  data: Record<string, unknown>;
  createdAt: number;
}

const pendingMessagesStore = new Map<string, PendingMessage[]>();
const SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes

/**
 * Clean up old pending messages
 */
function cleanupOldMessages(userId: string): void {
  const messages = pendingMessagesStore.get(userId) || [];
  const now = Date.now();
  const filtered = messages.filter((m) => now - m.createdAt < SESSION_TIMEOUT);
  pendingMessagesStore.set(userId, filtered);
}

/**
 * Add a pending message for a user
 */
export function addPendingMessage(
  userId: string,
  sessionId: string | null,
  type: 'notification' | 'location',
  data: Record<string, unknown>
): string {
  cleanupOldMessages(userId);

  const message: PendingMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    sessionId,
    type,
    data,
    createdAt: Date.now(),
  };

  const messages = pendingMessagesStore.get(userId) || [];
  messages.push(message);
  pendingMessagesStore.set(userId, messages);

  return message.id;
}

/**
 * Get all pending messages for a user
 */
export function getPendingMessages(userId: string): PendingMessage[] {
  cleanupOldMessages(userId);
  return pendingMessagesStore.get(userId) || [];
}

/**
 * Clear pending messages for a user
 */
export function clearPendingMessages(userId: string): void {
  pendingMessagesStore.delete(userId);
}

/**
 * Clear pending messages for a specific session
 */
export function clearSessionMessages(userId: string, sessionId: string): void {
  const messages = pendingMessagesStore.get(userId) || [];
  const filtered = messages.filter((m) => m.sessionId !== sessionId);
  pendingMessagesStore.set(userId, filtered);
}

/**
 * Add a notification as a pending message
 */
export function addPendingNotification(
  userId: string,
  sessionId: string | null,
  notification: {
    type: string;
    title?: string;
    content: string;
    appName?: string;
  }
): string {
  return addPendingMessage(userId, sessionId, 'notification', notification);
}

/**
 * Add a location update as a pending message
 */
export function addPendingLocation(
  userId: string,
  sessionId: string | null,
  location: {
    latitude: number;
    longitude: number;
    placeName?: string;
    poi?: {
      name: string;
      description: string;
      audio?: string;
    };
  }
): string {
  return addPendingMessage(userId, sessionId, 'location', location);
}
