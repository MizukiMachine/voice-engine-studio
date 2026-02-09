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
import type { POI, POIWithDescription } from '@/app/types/index';

const GEOCODING_API_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const PLACES_API_URL = 'https://maps.googleapis.com/maps/api/place/nearbysearch/json';

/**
 * Check if Google Maps API is configured
 */
function isMapsConfigured(): boolean {
  return !!process.env.GOOGLE_MAPS_API_KEY;
}

/**
 * VAPI Tool Request for map_action
 */
interface LocationToolRequest {
  message: {
    toolCallList: Array<{
      id: string;
      function: {
        name: string;
        arguments: {
          action: 'reverse_geocode' | 'nearby_places';
          latitude: number;
          longitude: number;
          userId?: string;
          type?: string;
          radius?: number;
        };
      };
    }>;
  };
}

interface GeocodeResult {
  formatted_address: string;
  address_components: Array<{
    long_name: string;
    short_name: string;
    types: string[];
  }>;
}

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
 * POST /api/tools/location
 * VAPI Server Tool: Get location information from coordinates
 *
 * Issue: #40 - Tools Location API Enhancement
 *
 * Features:
 * - userId parameter support for cool-time management
 * - POI cool-time check
 * - Notification history recording
 * - POI description and TTS generation
 */
export async function POST(request: NextRequest) {
  try {
    const body: LocationToolRequest = await request.json();

    // Extract tool call from VAPI format
    const toolCall = body.message?.toolCallList?.[0];
    if (!toolCall) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'No tool call found'),
        { status: 400 }
      );
    }

    const args = toolCall.function.arguments;
    const { action, latitude, longitude, userId } = args;

    // Validate coordinates
    const coordsValidation = isValidCoordinates(latitude, longitude);
    if (!coordsValidation.valid) {
      return NextResponse.json({
        results: [{
          toolCallId: toolCall.id,
          result: JSON.stringify({
            success: false,
            error: coordsValidation.error,
          }),
        }],
      });
    }

    // Check if Maps API is configured
    if (!isMapsConfigured()) {
      return NextResponse.json({
        results: [{
          toolCallId: toolCall.id,
          result: JSON.stringify({
            success: false,
            error: 'Google Maps API is not configured',
          }),
        }],
      });
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY!;
    let result: unknown;

    switch (action) {
      case 'reverse_geocode': {
        const response = await fetch(
          `${GEOCODING_API_URL}?latlng=${latitude},${longitude}&language=ja&key=${apiKey}`
        );

        if (!response.ok) {
          throw new Error(`Geocoding API error: ${response.status}`);
        }

        const data = await response.json();

        if (data.status !== 'OK' || !data.results?.length) {
          result = {
            success: false,
            error: 'No address found for the given coordinates',
          };
          break;
        }

        const geocodeResult: GeocodeResult = data.results[0];

        // Extract useful address components
        const components = geocodeResult.address_components;
        const locality = components.find((c) => c.types.includes('locality'))?.long_name;
        const sublocality = components.find((c) => c.types.includes('sublocality'))?.long_name;
        const prefecture = components.find((c) => c.types.includes('administrative_area_level_1'))?.long_name;

        result = {
          success: true,
          address: geocodeResult.formatted_address,
          locality: locality || sublocality,
          prefecture,
          coordinates: { latitude, longitude },
        };
        break;
      }

      case 'nearby_places': {
        const type = args.type || 'point_of_interest';
        let radius = args.radius || 500;

        // Get user settings if userId provided
        let coolTime = 1800000; // default 30 minutes
        if (userId) {
          try {
            const locationSettings = await getUserLocationSettings(userId);
            radius = locationSettings.searchRadius;
            coolTime = locationSettings.coolTime;
          } catch (error) {
            console.error('Failed to fetch user location settings, using defaults:', error);
          }
        }

        const response = await fetch(
          `${PLACES_API_URL}?location=${latitude},${longitude}&radius=${radius}&type=${type}&language=ja&key=${apiKey}`
        );

        if (!response.ok) {
          throw new Error(`Places API error: ${response.status}`);
        }

        const data = await response.json();

        if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
          result = {
            success: false,
            error: `Places API error: ${data.status}`,
          };
          break;
        }

        const places = (data.results || []).slice(0, 5).map((place: GooglePlaceResult): POI => ({
          place_id: place.place_id,
          name: place.name,
          address: place.vicinity,
          types: (place.types || []).slice(0, 3),
          rating: place.rating,
          reviewCount: place.user_ratings_total,
        }));

        // If no places found
        if (places.length === 0) {
          result = {
            success: true,
            places: [],
            count: 0,
            searchRadius: radius,
          };
          break;
        }

        // Get the first (closest) POI
        const firstPOI = places[0];

        // Check cool-time if userId provided
        if (userId) {
          const coolTimeCheck = await checkPOICoolTime(userId, firstPOI.place_id, coolTime);

          if (coolTimeCheck.inCoolTime) {
            result = {
              success: true,
              skipped: true,
              remainingTime: coolTimeCheck.remainingTime,
              lastNotification: coolTimeCheck.lastNotification ? {
                poi_name: coolTimeCheck.lastNotification.poi_name,
                notified_at: coolTimeCheck.lastNotification.notified_at,
              } : undefined,
              places,
              count: places.length,
              searchRadius: radius,
            };
            break;
          }
        }

        // Generate POI description
        const description = generatePOIDescription(firstPOI);

        // Generate TTS audio
        let audioBase64: string | undefined;
        try {
          audioBase64 = await generatePOIDescriptionTTS(description);
        } catch (ttsError) {
          logRequestError('/api/tools/location', 'TTS', ttsError instanceof Error ? ttsError : { message: String(ttsError) });
          // Continue without TTS
        }

        // Record notification if userId provided
        if (userId) {
          try {
            await recordPOINotification(userId, firstPOI.place_id, firstPOI.name, latitude, longitude);
          } catch (error) {
            console.error('Failed to record POI notification:', error);
            // Continue without failing the request
          }
        }

        // Build POI with description
        const poiWithDescription: POIWithDescription = {
          ...firstPOI,
          description,
          audio: audioBase64,
        };

        result = {
          success: true,
          skipped: false,
          places,
          poi: poiWithDescription,
          count: places.length,
          searchRadius: radius,
        };
        break;
      }

      default:
        result = {
          success: false,
          error: `Unknown action: ${action}. Valid actions are: reverse_geocode, nearby_places`,
        };
    }

    return NextResponse.json({
      results: [{
        toolCallId: toolCall.id,
        result: JSON.stringify(result),
      }],
    });
  } catch (error) {
    logRequestError('/api/tools/location', 'POST', error instanceof Error ? error : { message: String(error) });
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to execute location action'),
      { status: 500 }
    );
  }
}
