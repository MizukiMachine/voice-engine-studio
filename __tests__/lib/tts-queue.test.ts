import { addTTSQueue, getTTSAudio, removeTTSAudio, getQueueStatus, type TTSQueueItem } from '@/app/lib/tts-queue';

describe('TTS Queue', () => {
  const mockUserId = 'test-user-123';
  const mockTTSItem: TTSQueueItem = {
    id: 'tts-test-1',
    userId: mockUserId,
    type: 'poi',
    audioBase64: 'base64encodedaudiodata',
    text: '近くに東京駅という駅があります。',
    metadata: {
      poiName: '東京駅',
      placeId: 'chij1234',
      latitude: 35.6812,
      longitude: 139.7671,
    },
    createdAt: Date.now(),
    expiresAt: Date.now() + 5 * 60 * 1000, // 5 minutes
  };

  beforeEach(() => {
    // Clear entire queue before each test
    const status = getQueueStatus();
    status.items.forEach(item => {
      removeTTSAudio(item.userId);
    });
  });

  describe('addTTSQueue', () => {
    it('should add a TTS item to the queue', () => {
      addTTSQueue(mockTTSItem);
      const retrieved = getTTSAudio(mockUserId);

      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe(mockTTSItem.id);
      expect(retrieved?.userId).toBe(mockUserId);
      expect(retrieved?.type).toBe('poi');
    });

    it('should handle multiple items for different users', () => {
      const item1 = { ...mockTTSItem, id: 'tts-1', userId: 'user-1' };
      const item2 = { ...mockTTSItem, id: 'tts-2', userId: 'user-2' };

      addTTSQueue(item1);
      addTTSQueue(item2);

      const retrieved1 = getTTSAudio('user-1');
      const retrieved2 = getTTSAudio('user-2');

      expect(retrieved1?.id).toBe('tts-1');
      expect(retrieved2?.id).toBe('tts-2');
    });
  });

  describe('getTTSAudio', () => {
    it('should return null when no audio exists for user', () => {
      const result = getTTSAudio('non-existent-user');
      expect(result).toBeNull();
    });

    it('should return the first available TTS item for a user', () => {
      addTTSQueue(mockTTSItem);
      const retrieved = getTTSAudio(mockUserId);

      expect(retrieved).toEqual(mockTTSItem);
    });

    it('should clean up expired items', () => {
      const expiredItem: TTSQueueItem = {
        ...mockTTSItem,
        id: 'expired-item',
        expiresAt: Date.now() - 1000, // Expired
      };

      addTTSQueue(expiredItem);
      const retrieved = getTTSAudio(mockUserId);

      expect(retrieved).toBeNull();
    });
  });

  describe('removeTTSAudio', () => {
    it('should remove specific item when itemId is provided', () => {
      addTTSQueue(mockTTSItem);
      removeTTSAudio(mockUserId, mockTTSItem.id);

      const retrieved = getTTSAudio(mockUserId);
      expect(retrieved).toBeNull();
    });

    it('should remove all items for user when itemId is not provided', () => {
      const item1 = { ...mockTTSItem, id: 'tts-1' };
      const item2 = { ...mockTTSItem, id: 'tts-2' };

      addTTSQueue(item1);
      addTTSQueue(item2);
      removeTTSAudio(mockUserId);

      const retrieved = getTTSAudio(mockUserId);
      expect(retrieved).toBeNull();
    });
  });

  describe('getQueueStatus', () => {
    it('should return empty status when queue is empty', () => {
      const status = getQueueStatus();
      expect(status.count).toBe(0);
      expect(status.items).toHaveLength(0);
    });

    it('should return correct status with items', () => {
      addTTSQueue(mockTTSItem);
      const status = getQueueStatus();

      expect(status.count).toBeGreaterThan(0);
      expect(status.items).toHaveLength(1);
      expect(status.items[0]?.userId).toBe(mockUserId);
      expect(status.items[0]?.type).toBe('poi');
    });
  });
});
