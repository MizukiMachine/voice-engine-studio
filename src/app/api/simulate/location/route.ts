import { NextRequest, NextResponse } from 'next/server';
import { sendMessageToSession, isVapiConfigured, VapiError } from '@/app/lib/vapi';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidCoordinates } from '@/app/lib/validation';
import { logRequestError } from '@/app/lib/logger';

/**
 * POST /api/simulate/location
 * Simulate a location update and inject context into active VAPI session
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, latitude, longitude, placeName } = body;

    // Validate request
    if (!sessionId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'sessionId is required'),
        { status: 400 }
      );
    }

    const coordsValidation = isValidCoordinates(latitude, longitude);
    if (!coordsValidation.valid) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, coordsValidation.error),
        { status: 400 }
      );
    }

    // Check if VAPI is configured
    if (!isVapiConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.VAPI_ERROR, 'VAPI is not configured'),
        { status: 500 }
      );
    }

    // Build location context message
    let message = `[システム通知] ユーザーの現在地が更新されました。`;
    if (placeName) {
      message += `\n場所: ${placeName}`;
    }
    message += `\n座標: 緯度 ${latitude}, 経度 ${longitude}`;
    message += `\nこの情報を会話に自然に活用してください。`;

    // Send message to active session
    await sendMessageToSession(sessionId, message);

    return NextResponse.json({
      success: true,
      message: 'Location context injected',
      location: {
        latitude,
        longitude,
        placeName,
      },
    });
  } catch (error) {
    logRequestError('/api/simulate/location', 'POST', error instanceof Error ? error : { message: String(error) });

    if (error instanceof VapiError) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.VAPI_ERROR, error.message),
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to simulate location'),
      { status: 500 }
    );
  }
}
