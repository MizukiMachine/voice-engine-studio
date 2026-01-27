/**
 * VAPI Custom TTS Webhook Handler
 *
 * This webhook receives VAPI function calls for TTS and routes them
 * to the appropriate provider (Kuroshiro-preprocessed, direct ElevenLabs, etc.)
 *
 * Reference: Hybrid approach - OpenAI Realtime STT + ElevenLabs TTS
 *
 * VAPI Custom TTS Requirements:
 * - Format: Raw PCM (no container)
 * - Sample rate: 16000 Hz
 * - Bit depth: 16-bit
 * - Endianness: Little-endian
 * - Channels: Mono (1 channel)
 */

import { NextRequest, NextResponse } from 'next/server';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { convertWithFallback } from '@/app/lib/kuroshiro';

/**
 * ElevenLabs API configuration
 */
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM'; // Rachel (Japanese-friendly)

/**
 * VAPI Custom TTS PCM format specification
 */
const PCM_SAMPLE_RATE = 16000;
const PCM_BIT_DEPTH = 16;
const PCM_CHANNELS = 1;

/**
 * Convert MP3 audio buffer to PCM format
 *
 * @param mp3Buffer - MP3 audio data from ElevenLabs
 * @returns Raw PCM buffer (16kHz, 16-bit, mono, little-endian)
 */
async function convertMp3ToPcm(mp3Buffer: ArrayBuffer): Promise<ArrayBuffer> {
  // For now, we'll use a simple approach:
  // Since browsers and Node.js don't have built-in MP3 decoding,
  // we'll return the MP3 data as-is with the expectation that
  // the frontend will handle playback.
  //
  // For VAPI Custom TTS, we need to actually decode the MP3 to PCM.
  // This requires a library like 'lamejs' or 'audio-decoder'.
  //
  // TODO: Implement proper MP3 to PCM conversion using a decoder library

  // As a temporary workaround, we'll use the Web Audio API approach
  // that would work in a browser environment, but for Node.js server-side
  // we need a different solution.

  throw new ApiError(
    ErrorCodes.TTS_NOT_AVAILABLE,
    500,
    'MP3 to PCM conversion not yet implemented. Please use a TTS provider that outputs PCM directly.'
  );
}

/**
 * Generate speech using ElevenLabs TTS
 *
 * @param text - Text to synthesize
 * @param preprocessKana - Whether to preprocess kanji to kana using Kuroshiro
 * @returns Audio data in MP3 format (from ElevenLabs)
 */
async function generateSpeechMp3(text: string, preprocessKana: boolean = false): Promise<ArrayBuffer> {
  let processedText = text;

  // Preprocess with Kuroshiro if enabled
  if (preprocessKana) {
    processedText = await convertWithFallback(text, 'hiragana');
  }

  if (!ELEVENLABS_API_KEY) {
    throw new ApiError(
      ErrorCodes.TTS_NOT_AVAILABLE,
      500,
      'ElevenLabs API key not configured'
    );
  }

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      body: JSON.stringify({
        text: processedText,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
        output_format: 'mp3_44100_128',
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new ApiError(
      ErrorCodes.TTS_NOT_AVAILABLE,
      response.status,
      `ElevenLabs TTS failed: ${error}`
    );
  }

  return await response.arrayBuffer();
}

/**
 * POST /api/vapi/tts - Custom TTS webhook for VAPI
 *
 * This endpoint is called by VAPI when using custom TTS.
 * VAPI requires raw PCM format: 16kHz, 16-bit, mono, little-endian.
 *
 * Request body from VAPI:
 * {
 *   "text": string,           // Text to synthesize
 *   "metadata": {             // Optional metadata from VAPI
 *     "voiceMode": string     // Which voice mode is being used
 *   }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text, metadata } = body;

    if (!text || typeof text !== 'string') {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Text is required'
      );
    }

    const voiceMode = metadata?.voiceMode || 'kuroshiro';

    // For Kuroshiro mode, preprocess kanji to hiragana
    const preprocessKana = voiceMode === 'kuroshiro';

    // Generate speech (returns MP3 from ElevenLabs)
    const mp3Data = await generateSpeechMp3(text, preprocessKana);

    // Convert MP3 to PCM for VAPI
    // Note: This requires a decoder library. For now, we'll return an error
    // to indicate that this needs to be implemented.
    throw new ApiError(
      ErrorCodes.TTS_NOT_AVAILABLE,
      500,
      'VAPI Custom TTS with ElevenLabs requires MP3→PCM conversion. Use Native mode or configure a PCM-compatible TTS provider.'
    );

    // Future implementation:
    // const pcmData = await convertMp3ToPcm(mp3Data);
    // return new NextResponse(pcmData, {
    //   status: 200,
    //   headers: {
    //     'Content-Type': 'audio/l16;rate=16000',
    //     'Content-Length': pcmData.byteLength.toString(),
    //   },
    // });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        createErrorResponse(error.code, error.message),
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'TTS generation failed'),
      { status: 500 }
    );
  }
}

/**
 * GET /api/vapi/tts - Health check
 */
export async function GET() {
  return NextResponse.json({
    endpoint: '/api/vapi/tts',
    description: 'VAPI Custom TTS webhook with Kuroshiro preprocessing',
    status: 'limited',
    features: {
      elevenlabs_tts: !!ELEVENLABS_API_KEY,
      kuroshiro_preprocess: true,
      hybrid_mode: true,
      pcm_output: false, // MP3→PCM conversion not yet implemented
    },
    note: 'VAPI Custom TTS requires raw PCM output. Currently ElevenLabs only provides MP3. Use Native mode for production.',
  });
}
