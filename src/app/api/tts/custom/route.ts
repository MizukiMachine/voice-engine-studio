/**
 * Custom TTS API with Kuroshiro Integration
 *
 * This endpoint provides Japanese text-to-speech with improved pronunciation
 * by converting kanji to kana before TTS processing.
 *
 * Reference: Issue #16 - Fix Japanese pronunciation with Kuroshiro
 *
 * POST /api/tts/custom
 *
 * Request body:
 * {
 *   "text": string,           // Japanese text to convert
 *   "mode": "hiragana" | "katakana" | "romaji",  // Optional: default hiragana
 *   "fallback": boolean       // Optional: use proper noun fallback, default true
 * }
 *
 * Response:
 * {
 *   "originalText": string,   // Original input text
 *   "convertedText": string,  // Kana-converted text
 *   "containsKanji": boolean, // Whether original had kanji
 *   "success": boolean
 * }
 */

import { NextRequest, NextResponse } from 'next/server';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import {
  convertToKana,
  convertWithFallback,
  containsKanji,
} from '@/app/lib/kuroshiro';

/**
 * POST /api/tts/custom - Convert Japanese text to kana for TTS
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { text, mode = 'hiragana', fallback = true } = body;

    // Validate input
    if (!text || typeof text !== 'string') {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Text parameter is required and must be a string'
      );
    }

    // Validate mode
    if (!['hiragana', 'katakana', 'romaji'].includes(mode)) {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Mode must be one of: hiragana, katakana, romaji'
      );
    }

    // Check if text contains kanji
    const hasKanji = containsKanji(text);

    // Convert text
    let convertedText: string;
    if (fallback) {
      convertedText = await convertWithFallback(text, mode);
    } else {
      convertedText = await convertToKana(text, mode);
    }

    // Return response
    return NextResponse.json({
      originalText: text,
      convertedText,
      containsKanji: hasKanji,
      success: true,
    });
  } catch (error) {
    // Handle ApiError
    if (error instanceof ApiError) {
      return NextResponse.json(
        createErrorResponse(error.code, error.message),
        { status: error.statusCode }
      );
    }

    // Handle unexpected errors
    console.error('TTS custom endpoint error:', error);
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
 * GET /api/tts/custom - Health check endpoint
 */
export async function GET() {
  return NextResponse.json({
    endpoint: '/api/tts/custom',
    description: 'Custom TTS with Kuroshiro kanji-to-kana conversion',
    version: '1.0.0',
    status: 'active',
    supportedModes: ['hiragana', 'katakana', 'romaji'],
  });
}
