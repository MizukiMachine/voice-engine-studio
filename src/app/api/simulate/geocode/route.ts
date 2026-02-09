import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';

const GEOCODING_API_URL = 'https://maps.googleapis.com/maps/api/geocode/json';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Check if Google Maps API is configured
 */
function isMapsConfigured(): boolean {
  return !!process.env.GOOGLE_MAPS_API_KEY;
}

/**
 * Geocoding Result
 */
interface GeocodingResult {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  placeName: string;
}

/**
 * GET /api/simulate/geocode
 * Convert place name to GPS coordinates (forward geocoding)
 *
 * Query Parameters:
 * - query: Place name to geocode (e.g., "東京駅", "Shibuya Station", "スカイツリー")
 *
 * Response:
 * - latitude: number
 * - longitude: number
 * - formattedAddress: string
 * - placeName: string
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('query');

    if (!query || query.trim().length === 0) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'Query parameter is required'),
        { status: 400 }
      );
    }

    // Check if Maps API is configured
    if (!isMapsConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.GOOGLE_API_ERROR, 'Google Maps API is not configured'),
        { status: 503 }
      );
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY!;

    // Call Google Geocoding API
    const geocodingResponse = await fetch(
      `${GEOCODING_API_URL}?address=${encodeURIComponent(query)}&language=ja&key=${apiKey}`,
      { cache: 'no-store' }
    );

    if (!geocodingResponse.ok) {
      throw new Error(`Geocoding API error: ${geocodingResponse.status}`);
    }

    const geocodingData = await geocodingResponse.json();

    // Handle API errors (not just no results)
    if (geocodingData.status !== 'OK' && geocodingData.status !== 'ZERO_RESULTS') {
      return NextResponse.json(
        createErrorResponse(
          ErrorCodes.GOOGLE_API_ERROR,
          `Google Geocoding API error: ${geocodingData.status}${geocodingData.error_message ? ` - ${geocodingData.error_message}` : ''}`
        ),
        { status: 503 }
      );
    }

    // Handle no results found
    if (geocodingData.status === 'ZERO_RESULTS' || !geocodingData.results?.length) {
      return NextResponse.json(
        createErrorResponse(
          ErrorCodes.GOOGLE_API_ERROR,
          `No results found for "${query}"`
        ),
        { status: 404 }
      );
    }

    // Extract the first result
    const firstResult = geocodingData.results[0];
    const { lat, lng } = firstResult.geometry.location;

    const result: GeocodingResult = {
      latitude: lat,
      longitude: lng,
      formattedAddress: firstResult.formatted_address,
      placeName: query,
    };

    return NextResponse.json(result);
  } catch (error) {
    logRequestError('/api/simulate/geocode', 'GET', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to geocode location'),
      { status: 500 }
    );
  }
}
