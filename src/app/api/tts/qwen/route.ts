/**
 * Qwen3-TTS API Proxy with VAPI Custom TTS Support
 *
 * This endpoint proxies TTS requests to the local Qwen3-TTS server
 * and converts the output to PCM format for VAPI Custom TTS.
 *
 * Reference: Issue #18 - Implement local Qwen3-TTS integration
 *
 * POST /api/tts/qwen
 *
 * Request body:
 * {
 *   "text": string,           // Japanese text to synthesize
 *   "voice": string           // Optional: voice name (default: "Ono_Anna")
 *   "format": "wav" | "pcm"   // Optional: output format (default: "wav")
 * }
 *
 * Response:
 *   - WAV format: audio/wav (standard WAV container)
 *   - PCM format: audio/l16;rate=16000 (raw PCM for VAPI Custom TTS)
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
import { logError, logRequestError } from '@/app/lib/logger';

/**
 * Qwen TTS server URL (from environment variable)
 */
const QWEN_TTS_URL = process.env.QWEN_TTS_URL || 'http://127.0.0.1:8000';

/**
 * VAPI Custom TTS PCM format specification
 */
const VAPI_PCM_SAMPLE_RATE = 16000;
const VAPI_PCM_BIT_DEPTH = 16;
const VAPI_PCM_CHANNELS = 1;

/**
 * Health check timeout (ms)
 */
const HEALTH_CHECK_TIMEOUT = 5000;

/**
 * Generate timeout (ms)
 */
const GENERATE_TIMEOUT = 30000;

/**
 * WAV file header structure (44 bytes)
 */
interface WavHeader {
  // RIFF chunk
  riff: string;        // "RIFF"
  fileSize: number;    // File size - 8
  wave: string;        // "WAVE"

  // fmt subchunk
  fmt: string;         // "fmt "
  fmtSize: number;     // 16 for PCM
  audioFormat: number; // 1 for PCM
  channels: number;    // 1 for mono, 2 for stereo
  sampleRate: number;  // e.g., 16000, 22050, 44100
  byteRate: number;    // sampleRate * channels * bitDepth / 8
  blockAlign: number;  // channels * bitDepth / 8
  bitDepth: number;    // 8, 16, etc.

  // data subchunk
  data: string;        // "data"
  dataSize: number;    // PCM data size
}

/**
 * Parse WAV header and extract PCM data
 *
 * @param wavBuffer - WAV file buffer
 * @returns Object with parsed header and PCM data
 */
function parseWav(wavBuffer: ArrayBuffer): { header: WavHeader; pcmData: ArrayBuffer } {
  const view = new DataView(wavBuffer);
  let offset = 0;

  // Read RIFF chunk
  const riff = String.fromCharCode(
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++)
  );
  if (riff !== 'RIFF') {
    throw new Error('Invalid WAV file: missing RIFF header');
  }

  const fileSize = view.getUint32(offset, true);
  offset += 4;

  const wave = String.fromCharCode(
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++)
  );
  if (wave !== 'WAVE') {
    throw new Error('Invalid WAV file: missing WAVE header');
  }

  // Read fmt subchunk
  const fmt = String.fromCharCode(
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++),
    view.getUint8(offset++)
  );
  if (fmt !== 'fmt ') {
    throw new Error('Invalid WAV file: missing fmt header');
  }

  const fmtSize = view.getUint32(offset, true);
  offset += 4;

  const audioFormat = view.getUint16(offset, true);
  offset += 2;
  if (audioFormat !== 1) {
    throw new Error('Only PCM format is supported');
  }

  const channels = view.getUint16(offset, true);
  offset += 2;

  const sampleRate = view.getUint32(offset, true);
  offset += 4;

  const byteRate = view.getUint32(offset, true);
  offset += 4;

  const blockAlign = view.getUint16(offset, true);
  offset += 2;

  const bitDepth = view.getUint16(offset, true);
  offset += 2;

  // Skip any extra bytes in fmt chunk
  if (fmtSize > 16) {
    offset += (fmtSize - 16);
  }

  // Read data subchunk
  let data = '';
  while (offset < wavBuffer.byteLength - 4) {
    data = String.fromCharCode(
      view.getUint8(offset++),
      view.getUint8(offset++),
      view.getUint8(offset++),
      view.getUint8(offset++)
    );
    if (data === 'data') {
      break;
    }
    // Skip non-data chunks
    const chunkSize = view.getUint32(offset, true);
    offset += 4 + chunkSize;
  }

  if (data !== 'data') {
    throw new Error('Invalid WAV file: missing data chunk');
  }

  const dataSize = view.getUint32(offset, true);
  offset += 4;

  // Extract PCM data
  const pcmData = wavBuffer.slice(offset, offset + dataSize);

  return {
    header: {
      riff,
      fileSize,
      wave,
      fmt,
      fmtSize,
      audioFormat,
      channels,
      sampleRate,
      byteRate,
      blockAlign,
      bitDepth,
      data,
      dataSize,
    },
    pcmData,
  };
}

/**
 * Resample PCM data to target sample rate
 *
 * @param pcmData - Source PCM data
 * @param fromSampleRate - Source sample rate
 * @param toSampleRate - Target sample rate
 * @param channels - Number of channels
 * @returns Resampled PCM data
 */
function resamplePcm(
  pcmData: ArrayBuffer,
  fromSampleRate: number,
  toSampleRate: number,
  channels: number
): ArrayBuffer {
  if (fromSampleRate === toSampleRate) {
    return pcmData;
  }

  const sourceView = new Int16Array(pcmData);
  const ratio = fromSampleRate / toSampleRate;
  const outputLength = Math.floor(sourceView.length / ratio);
  const output = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const sourceIndex = Math.floor(i * ratio);
    output[i] = sourceView[sourceIndex] ?? 0;  // Fallback to 0 if out of bounds
  }

  return output.buffer;
}

/**
 * Convert stereo PCM to mono
 *
 * @param pcmData - Stereo PCM data
 * @returns Mono PCM data
 */
function stereoToMono(pcmData: ArrayBuffer): ArrayBuffer {
  const stereo = new Int16Array(pcmData);
  const mono = new Int16Array(stereo.length / 2);

  for (let i = 0; i < mono.length; i++) {
    // Average left and right channels (with fallback for safety)
    const left = stereo[i * 2] ?? 0;
    const right = stereo[i * 2 + 1] ?? 0;
    mono[i] = Math.floor((left + right) / 2);
  }

  return mono.buffer;
}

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
    logError('Qwen TTS health check failed', error instanceof Error ? error : { message: String(error) }, { service: 'qwen-tts' });
    return false;
  }
}

/**
 * POST /api/tts/qwen - Generate speech using Qwen3-TTS
 *
 * Supports both WAV and PCM output formats:
 * - WAV: Returns standard WAV file (original format from Qwen TTS)
 * - PCM: Returns raw PCM data for VAPI Custom TTS (16kHz, 16-bit, mono, little-endian)
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { text, voice = 'Ono_Anna', format = 'wav' } = body;

    // Validate input
    if (!text || typeof text !== 'string') {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Text parameter is required and must be a string'
      );
    }

    if (!['wav', 'pcm'].includes(format)) {
      throw new ApiError(
        ErrorCodes.INVALID_REQUEST,
        400,
        'Format must be either "wav" or "pcm"'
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

      // Get WAV audio data
      const wavBuffer = await response.arrayBuffer();

      // Handle different output formats
      if (format === 'pcm') {
        // Parse WAV and extract PCM data
        const { header, pcmData } = parseWav(wavBuffer);

        // Convert to VAPI Custom TTS format if needed
        let processedPcm = pcmData;

        // Resample to 16kHz if needed
        if (header.sampleRate !== VAPI_PCM_SAMPLE_RATE) {
          processedPcm = resamplePcm(
            processedPcm,
            header.sampleRate,
            VAPI_PCM_SAMPLE_RATE,
            header.channels
          );
        }

        // Convert to mono if needed
        if (header.channels > 1) {
          processedPcm = stereoToMono(processedPcm);
        }

        // Return PCM response for VAPI Custom TTS
        return new NextResponse(processedPcm, {
          status: 200,
          headers: {
            'Content-Type': 'audio/l16;rate=16000',
            'Content-Disposition': `inline; filename="speech.pcm"`,
            'Content-Length': processedPcm.byteLength.toString(),
          },
        });
      } else {
        // Return WAV response (default)
        return new NextResponse(wavBuffer, {
          status: 200,
          headers: {
            'Content-Type': 'audio/wav',
            'Content-Disposition': `attachment; filename="speech.wav"`,
            'Content-Length': wavBuffer.byteLength.toString(),
          },
        });
      }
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
    logRequestError('/api/tts/qwen', 'POST', error instanceof Error ? error : { message: String(error) });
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
    description: 'Qwen3-TTS proxy endpoint for Japanese TTS with VAPI Custom TTS support',
    version: '2.0.0',
    status: isHealthy ? 'active' : 'unavailable',
    serverUrl: QWEN_TTS_URL,
    serverHealth: isHealthy ? 'ok' : 'error',
    supportedFormats: ['wav', 'pcm'],
    vapiCustomTts: {
      supported: true,
      sampleRate: VAPI_PCM_SAMPLE_RATE,
      bitDepth: VAPI_PCM_BIT_DEPTH,
      channels: VAPI_PCM_CHANNELS,
    },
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
