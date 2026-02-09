import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidCoordinates } from '@/app/lib/validation';
import { logRequestError } from '@/app/lib/logger';
import {
  getUserLocationSettings,
  checkPOICoolTime,
  recordPOINotification,
  getUserProfile,
} from '@/app/lib/supabase';
import {
  generatePOIDescriptionTTS,
} from '@/app/lib/tts';
import { addTTSQueue } from '@/app/lib/tts-queue';
import type { POI, POIWithDescription } from '@/app/types/index';

const PLACES_API_URL = 'https://maps.googleapis.com/maps/api/place/nearbysearch/json';

// In-memory queue is process-local, so this route must run on the Node.js runtime
// to share memory with the TTS audio retrieval endpoint.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Check if Google Maps API is configured
 */
function isMapsConfigured(): boolean {
  return !!process.env.GOOGLE_MAPS_API_KEY;
}

/**
 * POI from Google Places API
 */
interface GooglePlaceResult {
  place_id: string;
  name: string;
  vicinity: string;
  types: string[];
  rating?: number;
  user_ratings_total?: number;
}

/**
 * Request body for location update
 */
interface LocationRequest {
  userId: string;
  latitude: number;
  longitude: number;
}

/**
 * Response for location update
 */
interface LocationResponse {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  remainingTime?: number;
  poi?: POIWithDescription;
  places?: POI[];
  count?: number;
  searchRadius?: number;
}

/**
 * Generate POI description
 * Creates a one-sentence description within 50 characters
 */
function generatePOIDescription(poi: POI): string {
  const typeMap: Record<string, string> = {
    'establishment': '施設',
    'point_of_interest': '見どころ',
    'store': 'お店',
    'restaurant': 'レストラン',
    'cafe': 'カフェ',
    'food': '飲食店',
    'tourist_attraction': '観光スポット',
    'museum': '博物館',
    'park': '公園',
    'train_station': '駅',
    'transit_station': '駅',
    'subway_station': '地下鉄駅',
    'bus_station': 'バス停',
    'airport': '空港',
    'lodging': '宿泊施設',
    'hotel': 'ホテル',
    'bank': '銀行',
    'atm': 'ATM',
    'hospital': '病院',
    'pharmacy': '薬局',
    'convenience_store': 'コンビニ',
    'supermarket': 'スーパー',
    'shopping_mall': 'ショッピングモール',
  };

  // Get the first matching type
  const type = poi.types?.find((t) => typeMap[t]);
  const typeLabel = type ? typeMap[type] : '場所';

  // Generate description: "近くに{name}という{type}があります。"
  let description = `近くに${poi.name}という${typeLabel}があります。`;

  // Limit to 50 characters
  if (description.length > 50) {
    description = description.substring(0, 47) + '。';
  }

  return description;
}

/**
 * POST /api/location
 * Location update endpoint for iOS/production apps
 *
 * Features:
 * - Requires valid userId (authenticated user)
 * - Google Places API integration for nearby POI search
 * - POI cool-time management
 * - POI description generation
 * - TTS generation for POI description
 * - Notification history recording
 * - TTS queue integration for client polling
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, latitude, longitude } = body as LocationRequest;

    // Validate required fields
    if (!userId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId is required'),
        { status: 400 }
      );
    }

    // Validate coordinates
    const coordsValidation = isValidCoordinates(latitude, longitude);
    if (!coordsValidation.valid) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, coordsValidation.error),
        { status: 400 }
      );
    }

    // Verify user exists (basic authentication)
    let userProfile;
    try {
      userProfile = await getUserProfile(userId);
    } catch (error) {
      console.error('[Location] Failed to verify user:', error);
      return NextResponse.json(
        createErrorResponse(ErrorCodes.UNAUTHORIZED, 'Invalid userId'),
        { status: 401 }
      );
    }

    if (!userProfile) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.UNAUTHORIZED, 'User not found'),
        { status: 401 }
      );
    }

    console.log('[Location] Processing location for user:', userProfile.name, `(${userId})`);

    // Get user settings
    let searchRadius = 100; // default 100m
    let coolTime = 1800000; // default 30 minutes
    try {
      const locationSettings = await getUserLocationSettings(userId);
      searchRadius = locationSettings.searchRadius;
      coolTime = locationSettings.coolTime;
    } catch (error) {
      console.error('[Location] Failed to fetch user location settings, using defaults:', error);
    }

    // Check if Maps API is configured
    if (!isMapsConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.GOOGLE_API_ERROR, 'Google Maps API is not configured'),
        { status: 503 }
      );
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY!;

    // Search for nearby places
    const placesResponse = await fetch(
      `${PLACES_API_URL}?location=${latitude},${longitude}&radius=${searchRadius}&language=ja&key=${apiKey}`
    );

    if (!placesResponse.ok) {
      throw new Error(`Places API error: ${placesResponse.status}`);
    }

    const placesData = await placesResponse.json();

    if (placesData.status !== 'OK' && placesData.status !== 'ZERO_RESULTS') {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.GOOGLE_API_ERROR, `Places API error: ${placesData.status}`),
        { status: 503 }
      );
    }

    // Map to our POI format
    const places: POI[] = (placesData.results || []).slice(0, 5).map((place: GooglePlaceResult) => ({
      place_id: place.place_id,
      name: place.name,
      address: place.vicinity,
      types: (place.types || []).slice(0, 3),
      rating: place.rating,
      reviewCount: place.user_ratings_total,
    }));

    console.log('[Location] Found places:', places.length);

    // If no places found
    if (places.length === 0) {
      console.log('[Location] No places found, returning empty response');
      const response: LocationResponse = {
        success: true,
        skipped: false,
        places: [],
        count: 0,
        searchRadius,
      };
      return NextResponse.json(response);
    }

    // Prioritize train_station/transit_station types for better location announcements
    // Otherwise, fall back to the first (closest) POI
    let firstPOI = places[0];
    const stationPOI = places.find(p =>
      p.types?.includes('train_station') ||
      p.types?.includes('transit_station') ||
      p.types?.includes('subway_station')
    );
    if (stationPOI) {
      firstPOI = stationPOI;
      console.log('[Location] Using station POI:', stationPOI.name);
    } else {
      console.log('[Location] Using first POI:', firstPOI?.name);
    }

    if (!firstPOI) {
      const response: LocationResponse = {
        success: true,
        skipped: false,
        places: [],
        count: 0,
        searchRadius,
      };
      return NextResponse.json(response);
    }

    // Check cool-time
    console.log('[Location] Checking cool-time for userId:', userId, 'poi_id:', firstPOI.place_id);
    const coolTimeCheck = await checkPOICoolTime(userId, firstPOI.place_id, coolTime);

    if (coolTimeCheck.inCoolTime) {
      console.log('[Location] POI is in cool-time, skipping');
      const response: LocationResponse = {
        success: true,
        skipped: true,
        reason: 'POI in cool-time',
        remainingTime: coolTimeCheck.remainingTime,
        places,
        count: places.length,
        searchRadius,
      };
      return NextResponse.json(response);
    }
    console.log('[Location] POI is NOT in cool-time, proceeding');

    // Generate POI description
    const description = generatePOIDescription(firstPOI);

    // Generate TTS audio
    let audioBase64: string | undefined;
    try {
      audioBase64 = await generatePOIDescriptionTTS(description);
    } catch (ttsError) {
      logRequestError('/api/location', 'TTS', ttsError instanceof Error ? ttsError : { message: String(ttsError) });
      // Continue without TTS
    }

    // Record notification
    try {
      await recordPOINotification(userId, firstPOI.place_id, firstPOI.name, latitude, longitude);
      console.log('[Location] POI notification recorded for userId:', userId);
    } catch (error) {
      console.error('[Location] Failed to record POI notification:', error);
      // Continue without failing the request
    }

    // Add TTS audio to queue for client polling
    if (audioBase64) {
      try {
        const ttsId = `tts-${Date.now()}`;
        addTTSQueue({
          id: ttsId,
          userId: userId,
          type: 'poi',
          audioBase64: audioBase64,
          text: description,
          metadata: {
            poiName: firstPOI.name,
            placeId: firstPOI.place_id,
            latitude: latitude,
            longitude: longitude,
          },
          createdAt: Date.now(),
          expiresAt: Date.now() + (5 * 60 * 1000), // 5 minutes
        });
        console.log('[Location] TTS audio queued:', ttsId, 'for userId:', userId);
      } catch (error) {
        console.error('[Location] Failed to add TTS to queue:', error);
        // Continue without failing the request
      }
    } else {
      console.log('[Location] No audio generated, skipping TTS queue');
    }

    // Build POI with description
    const poiWithDescription: POIWithDescription = {
      ...firstPOI,
      description,
      audio: audioBase64,
    };

    const response: LocationResponse = {
      success: true,
      skipped: false,
      places,
      poi: poiWithDescription,
      count: places.length,
      searchRadius,
    };

    console.log('[Location] Location update processed successfully for userId:', userId);
    return NextResponse.json(response);
  } catch (error) {
    logRequestError('/api/location', 'POST', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to process location update'),
      { status: 500 }
    );
  }
}
