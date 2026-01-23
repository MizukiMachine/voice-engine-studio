/**
 * Tests for POST /api/simulate/location
 */
import { POST } from '@/app/api/simulate/location/route';
import { createMockRequest, parseResponse, assertErrorResponse } from '../../helpers';

// Mock VAPI and validation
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

jest.mock('@/app/lib/validation', () => ({
  isValidCoordinates: jest.fn((lat: number, lng: number) => {
    if (lat < -90 || lat > 90) return { valid: false, error: 'Invalid latitude' };
    if (lng < -180 || lng > 180) return { valid: false, error: 'Invalid longitude' };
    return { valid: true };
  }),
}));

import { sendMessageToSession, isVapiConfigured, VapiError } from '@/app/lib/vapi';

const mockSendMessage = sendMessageToSession as jest.Mock;
const mockIsVapiConfigured = isVapiConfigured as jest.Mock;

describe('POST /api/simulate/location', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsVapiConfigured.mockReturnValue(true);
    mockSendMessage.mockResolvedValue(undefined);
  });

  describe('Success cases', () => {
    it('should inject location context with coordinates', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        latitude: 35.6812,
        longitude: 139.7671,
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean; location: { latitude: number } }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.location.latitude).toBe(35.6812);
      expect(mockSendMessage).toHaveBeenCalledWith('session-123', expect.stringContaining('35.6812'));
    });

    it('should include place name in context', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        latitude: 35.6812,
        longitude: 139.7671,
        placeName: 'Tokyo Station',
      });

      const response = await POST(request);
      const body = await parseResponse<{ success: boolean }>(response);

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockSendMessage).toHaveBeenCalledWith(
        'session-123',
        expect.stringContaining('Tokyo Station')
      );
    });
  });

  describe('Validation errors', () => {
    it('should return 400 when sessionId is missing', async () => {
      const request = createMockRequest('POST', {
        latitude: 35.6812,
        longitude: 139.7671,
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(400);
      assertErrorResponse(body, 'INVALID_REQUEST');
    });

    it('should return 400 when coordinates are invalid', async () => {
      const request = createMockRequest('POST', {
        sessionId: 'session-123',
        latitude: 100, // Invalid
        longitude: 139.7671,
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
        latitude: 35.6812,
        longitude: 139.7671,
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
        latitude: 35.6812,
        longitude: 139.7671,
      });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string } }>(response);

      expect(response.status).toBe(404);
      assertErrorResponse(body, 'VAPI_ERROR');
    });
  });
});
