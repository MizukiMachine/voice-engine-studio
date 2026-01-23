/**
 * Tests for POST /api/simulate/notification
 */
import { POST } from '@/app/api/simulate/notification/route';
import { createMockRequest, parseResponse, assertErrorResponse } from '../../helpers';

// Mock VAPI
jest.mock('@/app/lib/vapi', () => ({
  sendMessageToSession: jest.fn(),
  isVapiConfigured: jest.fn(),
  VapiError: class VapiError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number) {
      super(message);
      this.statusCode = statusCode;
    }
  },
}));

import { sendMessageToSession, isVapiConfigured, VapiError } from '@/app/lib/vapi';

const mockSendMessage = sendMessageToSession as jest.Mock;
const mockIsVapiConfigured = isVapiConfigured as jest.Mock;

describe('POST /api/simulate/notification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsVapiConfigured.mockReturnValue(true);
    mockSendMessage.mockResolvedValue(undefined);
  });

  describe('Success cases', () => {
    it('should inject notification with message type', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        type: 'message',
        title: 'John Doe',
        content: 'Hello, are you free tonight?',
        appName: 'LINE',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean; notification: { type: string } }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.notification.type).toBe('message');
      expect(mockSendMessage).toHaveBeenCalledWith(
        'session-123',
        expect.stringContaining('メッセージ')
      );
    });

    it('should inject notification with calendar type', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        type: 'calendar',
        title: 'Team Meeting',
        content: 'Meeting starts in 15 minutes',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockSendMessage).toHaveBeenCalledWith(
        'session-123',
        expect.stringContaining('カレンダー')
      );
    });

    it('should inject notification with reminder type', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        type: 'reminder',
        content: 'Take medication',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockSendMessage).toHaveBeenCalledWith(
        'session-123',
        expect.stringContaining('リマインダー')
      );
    });

    it('should inject notification with alert type', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        type: 'alert',
        title: 'Warning',
        content: 'Battery low',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockSendMessage).toHaveBeenCalledWith(
        'session-123',
        expect.stringContaining('重要な通知')
      );
    });

    it('should inject notification with custom type (default)', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        content: 'Custom notification content',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean; notification: { type: string } }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.notification.type).toBe('custom');
    });
  });

  describe('Validation errors', () => {
    it('should return 400 when sessionId is missing', async () => {
      const request = createMockRequest('POST', {
        content: 'Test notification',
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(400);
      assertErrorResponse(body, 'INVALID_REQUEST');
    });

    it('should return 400 when content is missing', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        type: 'message',
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(400);
      assertErrorResponse(body, 'INVALID_REQUEST');
    });
  });

  describe('VAPI not configured', () => {
    it('should return 500 when VAPI is not configured', async () => {
      mockIsVapiConfigured.mockReturnValue(false);

      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        content: 'Test notification',
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(500);
      assertErrorResponse(body, 'VAPI_ERROR');
    });
  });

  describe('Service errors', () => {
    it('should return error when VAPI session injection fails', async () => {
      const error = new Error('Session not found') as Error & { statusCode: number };
      error.statusCode = 404;
      Object.setPrototypeOf(error, VapiError.prototype);
      mockSendMessage.mockRejectedValue(error);

      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        content: 'Test notification',
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(404);
      assertErrorResponse(body, 'VAPI_ERROR');
    });
  });
});
