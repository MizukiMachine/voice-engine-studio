/**
 * VAPI Custom TTS Webhook Handler
 *
 * Routes TTS requests to the appropriate provider based on voiceMode:
 * - kuroshiro: Kuroshiro kanji→kana preprocessing + OpenAI TTS (PCM)
 * - qwen: Local Qwen3-TTS server (WAV→PCM conversion)
 * - hybrid: Kuroshiro preprocessing + OpenAI TTS (PCM)
 *
 * VAPI Custom TTS Requirements:
 * - Format: Raw PCM (no container)
 * - Sample rate: 16000 Hz
 * - Bit depth: 16-bit
 * - Endianness: Little-endian
 * - Channels: Mono (1 channel)
 *
 * Reference: Issues #16, #17, #18
 */

import { NextRequest, NextResponse } from 'next/server';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { convertWithFallback } from '@/app/lib/kuroshiro';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const QWEN_TTS_URL = process.env.QWEN_TTS_URL || 'http://127.0.0.1:8000';

/**
 * VAPI Custom TTS target sample rate
 */
const VAPI_SAMPLE_RATE = 16000;

/**
 * OpenAI TTS outputs at 24kHz when using pcm format
 */
const OPENAI_PCM_SAMPLE_RATE = 24000;

/**
 * Generate speech using OpenAI TTS API with PCM output
 *
 * OpenAI TTS `pcm` format returns raw 24kHz 16-bit mono little-endian PCM.
 * We then resample to 16kHz for VAPI.
 */
async function generateWithOpenAI(text: string): Promise<ArrayBuffer> {
  if (!OPENAI_API_KEY) {
    throw new ApiError(ErrorCodes.TTS_NOT_AVAILABLE, 500, 'OPENAI_API_KEY is not configured');
  }

  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'tts-1',
      input: text,
      voice: 'nova',
      response_format: 'pcm',
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new ApiError(ErrorCodes.TTS_NOT_AVAILABLE, response.status, `OpenAI TTS failed: ${error}`);
  }

  return await response.arrayBuffer();
}

/**
 * Resample PCM data from one sample rate to another
 * Uses linear interpolation for better quality than nearest-neighbor
 */
function resamplePcm(pcmData: ArrayBuffer, fromRate: number, toRate: number): ArrayBuffer {
  if (fromRate === toRate) return pcmData;

  const source = new Int16Array(pcmData);
  const ratio = fromRate / toRate;
  const outputLength = Math.floor(source.length / ratio);
  const output = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const srcIdx = Math.floor(srcPos);
    const frac = srcPos - srcIdx;

    if (srcIdx + 1 < source.length) {
      // Linear interpolation
      const a = source[srcIdx] ?? 0;
      const b = source[srcIdx + 1] ?? 0;
      output[i] = Math.round(a + frac * (b - a));
    } else {
      output[i] = source[srcIdx] ?? 0;
    }
  }

  return output.buffer;
}

/**
 * Generate speech using local Qwen3-TTS server and return PCM
 */
async function generateWithQwen(text: string): Promise<ArrayBuffer> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${QWEN_TTS_URL}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice: 'Ono_Anna' }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new ApiError(ErrorCodes.QWEN_ERROR, response.status, err.detail || 'Qwen TTS failed');
    }

    // Qwen returns WAV - call the existing qwen route logic inline
    const wavBuffer = await response.arrayBuffer();
    return extractPcmFromWav(wavBuffer);
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(ErrorCodes.QWEN_ERROR, 504, 'Qwen TTS timed out');
    }
    throw error;
  }
}

/**
 * Extract PCM from WAV and convert to VAPI format (16kHz, 16-bit, mono)
 */
function extractPcmFromWav(wavBuffer: ArrayBuffer): ArrayBuffer {
  const view = new DataView(wavBuffer);
  let offset = 0;

  // Validate RIFF header
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (riff !== 'RIFF') throw new Error('Invalid WAV: missing RIFF');
  offset = 12; // Skip RIFF + size + WAVE

  let channels = 1;
  let sampleRate = 16000;
  let pcmData: ArrayBuffer | null = null;

  // Parse chunks
  while (offset < wavBuffer.byteLength - 8) {
    const chunkId = String.fromCharCode(
      view.getUint8(offset), view.getUint8(offset + 1),
      view.getUint8(offset + 2), view.getUint8(offset + 3)
    );
    const chunkSize = view.getUint32(offset + 4, true);
    offset += 8;

    if (chunkId === 'fmt ') {
      channels = view.getUint16(offset + 2, true);
      sampleRate = view.getUint32(offset + 4, true);
    } else if (chunkId === 'data') {
      pcmData = wavBuffer.slice(offset, offset + chunkSize);
    }

    offset += chunkSize;
  }

  if (!pcmData) throw new Error('Invalid WAV: no data chunk');

  // Convert stereo to mono if needed
  if (channels > 1) {
    const stereo = new Int16Array(pcmData);
    const mono = new Int16Array(stereo.length / channels);
    for (let i = 0; i < mono.length; i++) {
      let sum = 0;
      for (let ch = 0; ch < channels; ch++) {
        sum += stereo[i * channels + ch] ?? 0;
      }
      mono[i] = Math.round(sum / channels);
    }
    pcmData = mono.buffer;
  }

  // Resample to 16kHz if needed
  if (sampleRate !== VAPI_SAMPLE_RATE) {
    pcmData = resamplePcm(pcmData, sampleRate, VAPI_SAMPLE_RATE);
  }

  return pcmData;
}

/**
 * POST /api/vapi/tts - Custom TTS webhook for VAPI
 *
 * Request body (from VAPI):
 * {
 *   "text": string,
 *   "metadata": { "voiceMode": string }
 * }
 *
 * Response: Raw PCM audio (16kHz, 16-bit, mono, little-endian)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text, metadata } = body;

    if (!text || typeof text !== 'string') {
      throw new ApiError(ErrorCodes.INVALID_REQUEST, 400, 'Text is required');
    }

    const voiceMode = metadata?.voiceMode || 'kuroshiro';
    let pcmData: ArrayBuffer;

    if (voiceMode === 'qwen') {
      // Route to local Qwen TTS server
      pcmData = await generateWithQwen(text);
    } else {
      // Kuroshiro or hybrid mode: preprocess kanji → kana, then OpenAI TTS
      let processedText = text;
      if (voiceMode === 'kuroshiro' || voiceMode === 'hybrid') {
        processedText = await convertWithFallback(text, 'hiragana');
      }

      // Generate PCM with OpenAI TTS (24kHz)
      const rawPcm = await generateWithOpenAI(processedText);

      // Resample from 24kHz to 16kHz for VAPI
      pcmData = resamplePcm(rawPcm, OPENAI_PCM_SAMPLE_RATE, VAPI_SAMPLE_RATE);
    }

    return new NextResponse(pcmData, {
      status: 200,
      headers: {
        'Content-Type': 'audio/l16;rate=16000',
        'Content-Length': pcmData.byteLength.toString(),
      },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        createErrorResponse(error.code, error.message),
        { status: error.statusCode }
      );
    }

    console.error('VAPI Custom TTS error:', error);
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'TTS generation failed'),
      { status: 500 }
    );
  }
}

/**
 * GET /api/vapi/tts - Status check
 */
export async function GET() {
  // Check Qwen server health
  let qwenHealthy = false;
  try {
    const res = await fetch(`${QWEN_TTS_URL}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const data = await res.json();
      qwenHealthy = data.status === 'ok';
    }
  } catch { /* server unavailable */ }

  return NextResponse.json({
    endpoint: '/api/vapi/tts',
    status: 'active',
    providers: {
      openai: { available: !!OPENAI_API_KEY, format: 'pcm', sampleRate: 24000 },
      qwen: { available: qwenHealthy, format: 'wav→pcm', serverUrl: QWEN_TTS_URL },
    },
    modes: {
      kuroshiro: { tts: 'openai', preprocessing: 'kuroshiro kanji→kana' },
      qwen: { tts: 'qwen3-tts', preprocessing: 'none (native japanese)' },
      hybrid: { tts: 'openai', preprocessing: 'kuroshiro kanji→kana' },
    },
    output: { format: 'pcm', sampleRate: 16000, bitDepth: 16, channels: 1, endian: 'little' },
  });
}
