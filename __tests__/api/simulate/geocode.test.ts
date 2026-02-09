/**
 * Tests for /api/simulate/geocode
 * Forward geocoding: place name → GPS coordinates
 */

import { GET } from '@/app/api/simulate/geocode/route';
import { NextRequest } from 'next/server';

// Mock the logger
jest.mock('@/app/lib/logger', () => ({
  logRequestError: jest.fn(),
}));

// Mock environment variable
const originalApiKey = process.env.GOOGLE_MAPS_API_KEY;

describe('GET /api/simulate/geocode', () => {
  beforeEach(() => {
    // Set a fake API key for tests
    process.env.GOOGLE_MAPS_API_KEY = 'test-api-key';
    global.fetch = jest.fn();
  });

  afterEach(() => {
    if (originalApiKey) {
      process.env.GOOGLE_MAPS_API_KEY = originalApiKey;
    } else {
      delete process.env.GOOGLE_MAPS_API_KEY;
    }
    jest.resetAllMocks();
  });

  const createMockRequest = (query: string): NextRequest => {
    const url = new URL(`http://localhost/api/simulate/geocode?query=${encodeURIComponent(query)}`);
    return new NextRequest(url);
  };

  describe('Successful geocoding', () => {
    it('should return coordinates for a valid place name', async () => {
      const mockGeocodingResponse = {
        status: 'OK',
        results: [
          {
            formatted_address: '日本、〒100-0005 東京都千代田区丸の内１丁目',
            geometry: {
              location: {
                lat: 35.6812,
                lng: 139.7671,
              },
            },
          },
        ],
      };

      (global.fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockGeocodingResponse,
      } as Response);

      const request = createMockRequest('東京駅');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({
        latitude: 35.6812,
        longitude: 139.7671,
        formattedAddress: '日本、〒100-0005 東京都千代田区丸の内１丁目',
        placeName: '東京駅',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('address=%E6%9D%B1%E4%BA%AC%E9%A7%85')
      );
    });

    it('should return coordinates for English place names', async () => {
      const mockGeocodingResponse = {
        status: 'OK',
        results: [
          {
            formatted_address: 'Tokyo Station, 1 Chome Marunouchi, Chiyoda City, Tokyo 100-0005, Japan',
            geometry: {
              location: {
                lat: 35.6812,
                lng: 139.7671,
              },
            },
          },
        ],
      };

      (global.fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockGeocodingResponse,
      } as Response);

      const request = createMockRequest('Tokyo Station');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.latitude).toBe(35.6812);
      expect(data.longitude).toBe(139.7671);
    });
  });

  describe('Validation errors', () => {
    it('should return 400 when query is missing', async () => {
      const url = new URL('http://localhost/api/simulate/geocode');
      const request = new NextRequest(url);
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBeDefined();
    });

    it('should return 400 when query is empty', async () => {
      const request = createMockRequest('   ');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBeDefined();
    });
  });

  describe('Google Maps API errors', () => {
    it('should return 404 when no results found', async () => {
      const mockGeocodingResponse = {
        status: 'ZERO_RESULTS',
        results: [],
      };

      (global.fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockGeocodingResponse,
      } as Response);

      const request = createMockRequest('NonexistentPlace12345');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.error).toBeDefined();
      expect(data.error.message).toContain('No results found');
    });

    it('should return 503 when Google Maps API is not configured', async () => {
      delete process.env.GOOGLE_MAPS_API_KEY;

      const request = createMockRequest('東京駅');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(503);
      expect(data.error).toBeDefined();
      expect(data.error.message).toContain('not configured');
    });

    it('should return 503 when Google Maps API returns an error', async () => {
      const mockGeocodingResponse = {
        status: 'REQUEST_DENIED',
        error_message: 'Invalid API key',
      };

      (global.fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: true,
        json: async () => mockGeocodingResponse,
      } as Response);

      const request = createMockRequest('東京駅');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(503);
      expect(data.error).toBeDefined();
      expect(data.error.message).toContain('REQUEST_DENIED');
    });
  });

  describe('Network errors', () => {
    it('should return 500 when fetch fails', async () => {
      (global.fetch as jest.MockedFunction<typeof fetch>).mockRejectedValueOnce(
        new Error('Network error')
      );

      const request = createMockRequest('東京駅');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBeDefined();
    });

    it('should return 500 when response is not ok', async () => {
      (global.fetch as jest.MockedFunction<typeof fetch>).mockResolvedValueOnce({
        ok: false,
        status: 500,
      } as Response);

      const request = createMockRequest('東京駅');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBeDefined();
    });
  });
});
