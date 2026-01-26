/**
 * Qwen3-TTS API Proxy
 *
 * This endpoint proxies TTS requests to the local Qwen3-TTS server.
 * The local server provides native Japanese pronunciation support.
 *
 * Reference: Issue #18 - Implement local Qwen3-TTS integration
 *
 * POST /api/tts/qwen
 *
 * Request body:
 * {
 *   "text": string,           // Japanese text to synthesize
 *   "voice": string           // Optional: voice name (default: "Ono_Anna")
 * }
 *
 * Response:
 *   Audio data in WAV format (audio/wav)
 *
 * Error response:
 * {
 *   "error": {
 *     "code": string,
 *     "message": string
 *   }
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';

/**
 * Qwen TTS server URL (from environment variable)
 */
const QWEN_TTS_URL = process.env.QWEN_TTS_URL || 'http://127.0.0.1:8000';

/**
 * Health check timeout (ms)
 */
const HEALTH_CHECK_TIMEOUT = 5000;

/**
 * Generate timeout (ms)
 */
const GENERATE_TIMEOUT = 30000;

/**
 * Check if Qwen TTS server is healthy
 *
 * @returns true if server is healthy, false otherwise
 */
async function checkServerHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT);

    const response = await fetch(`${QWEN_TTS_URL}/health`, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return false;
    }

    const data = await response.json();
    return data.status === 'ok';
  } catch (error) {
    console.error('Qwen TTS health check failed:', error);
    return false;
  }
}

/**
 * POST /api/tts/qwen - Generate speech using Qwen3-TTS
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { text, voice = 'Ono_Anna' } = body;

    // Validate input
    if (!text || typeof text !== 'string') {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Text parameter is required and must be a string'
      );
    }

    // Check if server is healthy
    const isHealthy = await checkServerHealth();
    if (!isHealthy) {
      throw new ApiError(
        ErrorCodes.QWEN_ERROR,
        503,
        'Qwen TTS server is not available. Please start the server with ./scripts/qwen-start.sh'
      );
    }

    // Call Qwen TTS server
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GENERATE_TIMEOUT);

    try {
      const response = await fetch(`${QWEN_TTS_URL}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text, voice }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(
          ErrorCodes.QWEN_ERROR,
          response.status,
          errorData.detail || 'TTS generation failed'
        );
      }

      // Get audio data
      const audioBuffer = await response.arrayBuffer();

      // Return audio response
      return new NextResponse(audioBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Disposition': `attachment; filename="speech.wav"`,
          'Content-Length': audioBuffer.byteLength.toString(),
        },
      });
    } catch (error) {
      clearTimeout(timeoutId);

      // Handle abort (timeout)
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiError(
          ErrorCodes.QWEN_ERROR,
          504,
          'TTS generation timed out'
        );
      }

      throw error;
    }
  } catch (error) {
    // Handle ApiError
    if (error instanceof ApiError) {
      return NextResponse.json(
        createErrorResponse(error.code, error.message),
        { status: error.statusCode }
      );
    }

    // Handle unexpected errors
    console.error('Qwen TTS endpoint error:', error);
    return NextResponse.json(
      createErrorResponse(
        ErrorCodes.INTERNAL_ERROR,
        'Internal server error'
      ),
      { status: 500 }
    );
  }
}

/**
 * GET /api/tts/qwen - Health check endpoint
 */
export async function GET() {
  const isHealthy = await checkServerHealth();

  return NextResponse.json({
    endpoint: '/api/tts/qwen',
    description: 'Qwen3-TTS proxy endpoint for Japanese TTS',
    version: '1.0.0',
    status: isHealthy ? 'active' : 'unavailable',
    serverUrl: QWEN_TTS_URL,
    serverHealth: isHealthy ? 'ok' : 'error',
    setupInstructions: isHealthy
      ? undefined
      : [
          '1. Create virtual environment: python3.12 -m venv qwen-env',
          '2. Activate: source qwen-env/bin/activate',
          '3. Install: pip install qwen-tts fastapi uvicorn torch flash-attn',
          '4. Start server: ./scripts/qwen-start.sh',
        ],
  });
}
