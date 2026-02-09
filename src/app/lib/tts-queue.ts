// TTS Queue Item Structure
export interface TTSQueueItem {
  id: string;
  userId: string;
  type: 'poi' | 'notification';
  audioBase64: string;
  text: string;
  metadata: {
    // POI metadata (for location-based notifications)
    poiName?: string;
    placeId?: string;
    latitude?: number;
    longitude?: number;
    // Notification metadata (for notification simulator)
    notificationType?: string;
    title?: string;
    appName?: string;
  };
  createdAt: number;
  expiresAt: number;
}

// In-memory storage (Map: userId -> TTSQueueItem)
const ttsQueue = new Map<string, TTSQueueItem>();

/**
 * Add TTS audio to the queue
 */
export function addTTSQueue(item: TTSQueueItem): void {
  ttsQueue.set(`${item.userId}_${item.id}`, item);
  cleanupExpired();
}

/**
 * Get pending TTS audio for a user
 */
export function getTTSAudio(userId: string): TTSQueueItem | null {
  cleanupExpired();

  // Find the first item for this user
  for (const item of ttsQueue.values()) {
    if (item.userId === userId) {
      return item;
    }
  }
  return null;
}

/**
 * Remove TTS audio from the queue
 */
export function removeTTSAudio(userId: string, itemId?: string): void {
  if (itemId) {
    ttsQueue.delete(`${userId}_${itemId}`);
  } else {
    // Remove all items for this user
    for (const [key, item] of ttsQueue.entries()) {
      if (item.userId === userId) {
        ttsQueue.delete(key);
      }
    }
  }
}

/**
 * Clean up expired items
 */
function cleanupExpired(): void {
  const now = Date.now();
  for (const [key, item] of ttsQueue.entries()) {
    if (item.expiresAt < now) {
      ttsQueue.delete(key);
    }
  }
}

/**
 * Get queue status for debugging
 */
export function getQueueStatus(): { count: number; items: Array<{ userId: string; type: string }> } {
  cleanupExpired();
  return {
    count: ttsQueue.size,
    items: Array.from(ttsQueue.values()).map(item => ({
      userId: item.userId,
      type: item.type,
    })),
  };
}
