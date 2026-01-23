/**
 * Tests for POST /api/session
 */
import { POST } from '@/app/api/session/route';
import { createMockRequest, parseResponse, assertErrorResponse } from '../helpers';
import * as supabase from '@/app/lib/supabase';
import * as vapi from '@/app/lib/vapi';

// Mock the modules (preserve VapiError class for instanceof checks)
jest.mock('@/app/lib/supabase');
jest.mock('@/app/lib/vapi', () => {
  const actual = jest.requireActual('@/app/lib/vapi');
  return {
    ...actual,
    isVapiConfigured: jest.fn(),
    createVapiSession: jest.fn(),
  };
});

const mockedSupabase = supabase as jest.Mocked<typeof supabase>;
const mockedVapi = vapi as jest.Mocked<typeof vapi>;

describe('POST /api/session', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: services are configured
    mockedSupabase.isSupabaseConfigured.mockReturnValue(true);
    mockedVapi.isVapiConfigured.mockReturnValue(true);
  });

  describe('Success cases', () => {
    it('should create session for valid user', async () => {
      // Arrange
      const userId = '550e8400-e29b-41d4-a716-446655440000';
      const mockProfile: supabase.UserProfile = {
        id: userId,
        name: 'テストユーザー',
        voice_profile_blob: null,
        created_at: '2026-01-01T00:00:00Z',
      };
      const mockMemories: supabase.UserMemory[] = [
        {
          id: 'mem-1',
          user_id: userId,
          fact: 'コーヒーが好き',
          source: 'explicit',
          created_at: '2026-01-01T00:00:00Z',
        },
      ];

      mockedSupabase.getUserProfile.mockResolvedValue(mockProfile);
      mockedSupabase.getUserMemories.mockResolvedValue(mockMemories);
      mockedVapi.createVapiSession.mockResolvedValue({
        token: 'test-token',
        sessionId: 'test-session-id',
      });

      const request = createMockRequest('POST', { userId });

      // Act
      const response = await POST(request);
      const body = await parseResponse<{ token: string; sessionId: string }>(response);

      // Assert
      expect(response.status).toBe(200);
      expect(body).toHaveProperty('token', 'test-token');
      expect(body).toHaveProperty('sessionId', 'test-session-id');
      expect(mockedSupabase.getUserProfile).toHaveBeenCalledWith(userId);
      expect(mockedSupabase.getUserMemories).toHaveBeenCalledWith(userId, 20);
    });

    it('should create session without memories', async () => {
      const userId = '550e8400-e29b-41d4-a716-446655440000';
      const mockProfile: supabase.UserProfile = {
        id: userId,
        name: 'テストユーザー',
        voice_profile_blob: null,
        created_at: '2026-01-01T00:00:00Z',
      };

      mockedSupabase.getUserProfile.mockResolvedValue(mockProfile);
      mockedSupabase.getUserMemories.mockResolvedValue([]);
      mockedVapi.createVapiSession.mockResolvedValue({
        token: 'test-token',
        sessionId: 'test-session-id',
      });

      const request = createMockRequest('POST', { userId });
      const response = await POST(request);

      expect(response.status).toBe(200);
    });
  });

  describe('Validation errors', () => {
    it('should return 400 when userId is missing', async () => {
      const request = createMockRequest('POST', {});

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(400);
      assertErrorResponse(body, 'INVALID_REQUEST');
    });
  });

  describe('Not found errors', () => {
    it('should return 404 when user not found', async () => {
      mockedSupabase.getUserProfile.mockResolvedValue(null);

      const request = createMockRequest('POST', { userId: '660e8400-e29b-41d4-a716-446655440000' });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(404);
      assertErrorResponse(body, 'USER_NOT_FOUND');
    });
  });

  describe('Service errors', () => {
    it('should return 500 when Supabase is not configured', async () => {
      mockedSupabase.isSupabaseConfigured.mockReturnValue(false);

      const request = createMockRequest('POST', { userId: '770e8400-e29b-41d4-a716-446655440000' });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(500);
      assertErrorResponse(body, 'SUPABASE_ERROR');
    });

    it('should return 500 when VAPI is not configured', async () => {
      mockedVapi.isVapiConfigured.mockReturnValue(false);

      const request = createMockRequest('POST', { userId: '770e8400-e29b-41d4-a716-446655440000' });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(500);
      assertErrorResponse(body, 'VAPI_ERROR');
    });

    it('should return 502 when VAPI API fails', async () => {
      const userId = '550e8400-e29b-41d4-a716-446655440000';
      const mockProfile: supabase.UserProfile = {
        id: userId,
        name: 'テストユーザー',
        voice_profile_blob: null,
        created_at: '2026-01-01T00:00:00Z',
      };

      mockedSupabase.getUserProfile.mockResolvedValue(mockProfile);
      mockedSupabase.getUserMemories.mockResolvedValue([]);
      mockedVapi.createVapiSession.mockRejectedValue(
        new vapi.VapiError('API Error', 502)
      );

      const request = createMockRequest('POST', { userId });

      const response = await POST(request);
      const body = await parseResponse<{ error: { code: string; message: string } }>(response);

      expect(response.status).toBe(502);
      assertErrorResponse(body, 'VAPI_ERROR');
    });
  });
});
