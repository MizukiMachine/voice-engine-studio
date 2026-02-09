/**
 * Tests for POST /api/tools/memo
 */
import { POST } from '@/app/api/tools/memo/route';
import {
  createMockRequest,
  parseResponse,
  createVapiToolRequest,
  parseVapiToolResponse,
  assertErrorResponse,
} from '../../helpers';

// Mock Supabase
jest.mock('@/app/lib/supabase', () => ({
  upsertMemorySlot: jest.fn(),
  isSupabaseConfigured: jest.fn(),
  getUserMemorySlots: jest.fn(),
}));

import { upsertMemorySlot, isSupabaseConfigured, getUserMemorySlots } from '@/app/lib/supabase';

const mockGetUserMemorySlots = getUserMemorySlots as jest.Mock;
const mockUpsertMemorySlot = upsertMemorySlot as jest.Mock;
const mockIsSupabaseConfigured = isSupabaseConfigured as jest.Mock;

describe('POST /api/tools/memo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
    // Mock getUserMemorySlots to return empty slots by default
    mockGetUserMemorySlots.mockResolvedValue([
      { slot_number: 1, content: '', updated_at: '' },
      { slot_number: 2, content: '', updated_at: '' },
    ]);
    // Mock upsertMemorySlot
    mockUpsertMemorySlot.mockResolvedValue({
      slot_number: 1,
      content: 'Test memo content',
      updated_at: '2024-01-23T12:00:00Z',
    });
  });

  describe('Success cases', () => {
    it('should save memo for valid request', async () => {
      const body = createVapiToolRequest('call-123', 'memo_action', {
        content: 'Test memo content',
        userId: 'user-123',
      });

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const parsed = parseVapiToolResponse(await parseResponse(response));

      expect(response.status).toBe(200);
      expect(parsed?.result).toMatchObject({
        success: true,
        slotNumber: 1,
        content: 'Test memo content',
      });
      expect(mockUpsertMemorySlot).toHaveBeenCalledWith('user-123', 1, 'Test memo content');
    });

    it('should get userId from call metadata if not in arguments', async () => {
      mockUpsertMemorySlot.mockResolvedValue({
        slot_number: 1,
        content: 'Content from metadata user',
        updated_at: '2024-01-23T12:00:00Z',
      });
      // Mock getUserMemorySlots to return slots
      mockGetUserMemorySlots.mockResolvedValue([
        { slot_number: 1, content: '', updated_at: '' },
        { slot_number: 2, content: '', updated_at: '' },
      ]);

      const body = {
        message: {
          toolCallList: [
            {
              id: 'call-123',
              function: {
                name: 'memo_action',
                arguments: {
                  content: 'Content from metadata user',
                },
              },
            },
          ],
          call: {
            metadata: {
              userId: 'metadata-user',
            },
          },
        },
      };

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const parsed = parseVapiToolResponse(await parseResponse(response));

      expect(response.status).toBe(200);
      expect(parsed?.result).toMatchObject({ success: true });
      expect(mockUpsertMemorySlot).toHaveBeenCalledWith('metadata-user', 1, 'Content from metadata user');
    });
  });

  describe('Validation errors', () => {
    it('should return 400 when no tool call found', async () => {
      const body = { message: { toolCallList: [] } };

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const responseBody = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(400);
      assertErrorResponse(responseBody, 'INVALID_REQUEST');
    });

    it('should return error when content is missing', async () => {
      const body = createVapiToolRequest('call-123', 'memo_action', {
        userId: 'user-123',
      });

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const parsed = parseVapiToolResponse(await parseResponse(response));

      expect(response.status).toBe(200);
      expect(parsed?.result).toMatchObject({
        success: false,
        error: expect.stringContaining('content'),
      });
    });

    it('should return error when userId is missing', async () => {
      const body = createVapiToolRequest('call-123', 'memo_action', {
        content: 'Some content',
      });

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const parsed = parseVapiToolResponse(await parseResponse(response));

      expect(response.status).toBe(200);
      expect(parsed?.result).toMatchObject({
        success: false,
        error: expect.stringContaining('userId'),
      });
    });
  });

  describe('Supabase not configured', () => {
    it('should return error when Supabase is not configured', async () => {
      mockIsSupabaseConfigured.mockReturnValue(false);

      const body = createVapiToolRequest('call-123', 'memo_action', {
        content: 'Test content',
        userId: 'user-123',
      });

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const responseBody = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(500);
      assertErrorResponse(responseBody, 'SUPABASE_ERROR');
    });
  });

  describe('Service errors', () => {
    it('should return 500 when database insert fails', async () => {
      mockUpsertMemorySlot.mockRejectedValue(new Error('Database error'));

      const body = createVapiToolRequest('call-123', 'memo_action', {
        content: 'Test content',
        userId: 'user-123',
      });

      const request = createMockRequest('POST', body);
      const response = await POST(request);
      const responseBody = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(500);
      assertErrorResponse(responseBody, 'INTERNAL_ERROR');
    });
  });
});
