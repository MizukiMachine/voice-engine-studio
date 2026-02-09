import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidCoordinates } from '@/app/lib/validation';
import { logRequestError } from '@/app/lib/logger';
import {
  getUserLocationSettings,
  checkPOICoolTime,
  recordPOINotification,
} from '@/app/lib/supabase';
import {
  generatePOIDescriptionTTS,
} from '@/app/lib/tts';
import { addTTSQueue } from '@/app/lib/tts-queue';
import type { LocationSimulatorResponse, POI, POIWithDescription } from '@/app/types/index';

const PLACES_API_URL = 'https://maps.googleapis.com/maps/api/place/nearbysearch/json';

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
 * POST /api/simulate/location
 * Simulate a location update with POI detection and TTS
 *
 * Issue: #38 - Location Simulator API with POI Detection
 *
 * Features:
 * - Google Places API integration for nearby POI search
 * - POI cool-time management
 * - POI description generation
 * - TTS generation for POI description
 * - Notification history recording
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      userId,
      latitude,
      longitude,
      placeName,
    } = body;

    // Validate coordinates
    const coordsValidation = isValidCoordinates(latitude, longitude);
    if (!coordsValidation.valid) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, coordsValidation.error),
        { status: 400 }
      );
    }

    // Get user settings if userId provided
    let searchRadius = 100; // default 100m
    let coolTime = 1800000; // default 30 minutes
    if (userId) {
      try {
        const locationSettings = await getUserLocationSettings(userId);
        searchRadius = locationSettings.searchRadius;
        coolTime = locationSettings.coolTime;
      } catch (error) {
        console.error('Failed to fetch user location settings, using defaults:', error);
      }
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

    console.log('[DEBUG] Found places:', places.length);

    // If no places found
    if (places.length === 0) {
      console.log('[DEBUG] No places found, returning empty response');
      const response: LocationSimulatorResponse = {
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
      console.log('[DEBUG] Using station POI:', stationPOI.name);
    } else {
      console.log('[DEBUG] Using first POI:', firstPOI?.name);
    }

    if (!firstPOI) {
      const response: LocationSimulatorResponse = {
        success: true,
        skipped: false,
        places: [],
        count: 0,
        searchRadius,
      };
      return NextResponse.json(response);
    }

    // Check cool-time if userId provided
    if (userId) {
      console.log('[DEBUG] Checking cool-time for userId:', userId, 'poi_id:', firstPOI.place_id);
      const coolTimeCheck = await checkPOICoolTime(userId, firstPOI.place_id, coolTime);

      if (coolTimeCheck.inCoolTime) {
        console.log('[DEBUG] POI is in cool-time, skipping');
        const response: LocationSimulatorResponse = {
          success: true,
          skipped: true,
          reason: 'POI in cool-time',
          remainingTime: coolTimeCheck.remainingTime,
          lastNotification: coolTimeCheck.lastNotification ? {
            poi_name: coolTimeCheck.lastNotification.poi_name,
            notified_at: coolTimeCheck.lastNotification.notified_at,
          } : undefined,
          places,
          count: places.length,
          searchRadius,
        };
        return NextResponse.json(response);
      }
      console.log('[DEBUG] POI is NOT in cool-time, proceeding');
    }

    // Generate POI description
    const description = generatePOIDescription(firstPOI);

    // Generate TTS audio
    let audioBase64: string | undefined;
    try {
      audioBase64 = await generatePOIDescriptionTTS(description);
    } catch (ttsError) {
      logRequestError('/api/simulate/location', 'TTS', ttsError instanceof Error ? ttsError : { message: String(ttsError) });
      // Continue without TTS
    }

    // Record notification if userId provided
    if (userId) {
      try {
        await recordPOINotification(userId, firstPOI.place_id, firstPOI.name, latitude, longitude);
        console.log('[DEBUG] POI notification recorded for userId:', userId);
      } catch (error) {
        console.error('Failed to record POI notification:', error);
        // Continue without failing the request
      }
    } else {
      console.log('[DEBUG] No userId provided, skipping POI recording');
    }

    // Add TTS audio to queue (Issue #42 - TTS notification fix)
    // Uses new server-side TTS approach instead of WebRTC message injection
    if (userId && audioBase64) {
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
        console.log('[DEBUG] TTS audio queued:', ttsId, 'for userId:', userId);
      } catch (error) {
        console.error('Failed to add TTS to queue:', error);
        // Continue without failing the request
      }
    } else if (userId && !audioBase64) {
      console.log('[DEBUG] No audio generated, skipping TTS queue');
    } else {
      console.log('[DEBUG] No userId provided, skipping TTS queue');
    }

    // Build POI with description
    const poiWithDescription: POIWithDescription = {
      ...firstPOI,
      description,
      audio: audioBase64,
    };

    const response: LocationSimulatorResponse = {
      success: true,
      skipped: false,
      places,
      poi: poiWithDescription,
      count: places.length,
      searchRadius,
    };

    return NextResponse.json(response);
  } catch (error) {
    logRequestError('/api/simulate/location', 'POST', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to simulate location'),
      { status: 500 }
    );
  }
}
