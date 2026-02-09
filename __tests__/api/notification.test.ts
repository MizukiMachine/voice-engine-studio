import { POST } from '@/app/api/notification/route';
import { NextRequest } from 'next/server';
import { getUserProfile, getUserSettings } from '@/app/lib/supabase';
import { addTTSQueue } from '@/app/lib/tts-queue';
import { generateNotificationTTS } from '@/app/lib/tts';

// Mock dependencies
jest.mock('@/app/lib/supabase');
jest.mock('@/app/lib/tts-queue');
jest.mock('@/app/lib/tts');

describe('POST /api/notification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const validUserId = '550e8400-e29b-41d4-a716-446655440000';
  const mockUserProfile = {
    id: validUserId,
    name: 'Test User',
    created_at: new Date().toISOString(),
  };
  const mockUserSettings = {
    notification: {
      enabled: true,
      maxLength: 200,
      includeTitle: true,
      includeBody: true,
    },
    location: {
      coolTime: 1800000,
      searchRadius: 100,
    },
  };

  it('should require userId', async () => {
    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        content: 'Test notification',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error.code).toBe('INVALID_REQUEST');
  });

  it('should require content', async () => {
    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        userId: validUserId,
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error.code).toBe('INVALID_REQUEST');
  });

  it('should verify user exists', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        userId: validUserId,
        content: 'Test notification',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error.code).toBe('UNAUTHORIZED');
  });

  it('should process notification successfully', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue(mockUserProfile);
    (getUserSettings as jest.Mock).mockResolvedValue(mockUserSettings);
    (generateNotificationTTS as jest.Mock).mockResolvedValue('base64-audio-data');

    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        userId: validUserId,
        type: 'message',
        title: 'Test Title',
        content: 'Test notification content',
        appName: 'TestApp',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.skipped).toBe(false);
    expect(data.notification.content).toBe('Test notification content');
    expect(data.tts.text).toContain('TestApp');
    expect(data.tts.audio).toBe('base64-audio-data');
    expect(addTTSQueue).toHaveBeenCalled();
  });

  it('should skip when TTS is disabled', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue(mockUserProfile);
    (getUserSettings as jest.Mock).mockResolvedValue({
      notification: { ...mockUserSettings.notification, enabled: false },
      location: mockUserSettings.location,
    });

    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        userId: validUserId,
        content: 'Test notification',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.skipped).toBe(true);
    expect(data.reason).toBe('Notification TTS is disabled');
  });

  it('should handle TTS generation error gracefully', async () => {
    (getUserProfile as jest.Mock).mockResolvedValue(mockUserProfile);
    (getUserSettings as jest.Mock).mockResolvedValue(mockUserSettings);
    (generateNotificationTTS as jest.Mock).mockRejectedValue(new Error('TTS failed'));

    const request = new NextRequest('https://example.com/api/notification', {
      method: 'POST',
      body: JSON.stringify({
        userId: validUserId,
        content: 'Test notification',
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.tts.error).toBe('Failed to generate TTS audio');
  });
});
