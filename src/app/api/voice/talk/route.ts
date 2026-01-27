/**
 * POST /api/voice/talk
 * Mode 3: Qwen独立パイプライン - Push-to-Talk エンドポイント
 *
 * Flow:
 * 1. Client sends recorded audio (base64 WAV)
 * 2. Server: Whisper API (STT) → GPT-4o (LLM) → Qwen TTS
 * 3. Server returns audio (base64 WAV)
 *
 * Reference: REQUIREMENTS_v3.yaml
 */

import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';
import { isSupabaseConfigured } from '@/app/lib/supabase';
import { sessionStore } from '@/app/api/session/route';

// OpenAI API
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const WHISPER_API_URL = 'https://api.openai.com/v1/audio/transcriptions';
const CHAT_API_URL = 'https://api.openai.com/v1/chat/completions';

// Qwen TTS URL
const QWEN_TTS_URL = process.env.QWEN_TTS_URL || 'http://127.0.0.1:8000';

/**
 * Request body for /api/voice/talk
 */
interface TalkRequest {
  sessionId: string;
  audio: string; // base64 encoded audio
  mimeType?: string; // MIME type of the audio (e.g., audio/webm, audio/mp4)
}

/**
 * Response from /api/voice/talk
 */
interface TalkResponse {
  audio: string; // base64 encoded WAV
  userTranscript: string;
  assistantResponse: string;
}

/**
 * Convert base64 to ArrayBuffer
 * Handles both raw base64 and Data URL format (data:audio/webm;base64,...)
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  // Remove Data URL prefix if present
  const base64Data = base64.includes(',') ? base64.split(',')[1]! : base64;

  // Decode base64
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Convert ArrayBuffer to base64
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/**
 * Transcribe audio using Whisper API
 */
async function transcribeAudio(audioBuffer: ArrayBuffer, mimeType: string = 'audio/webm'): Promise<string> {
  if (!OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  const formData = new FormData();
  // Use the actual MIME type from the client, fallback to audio/webm
  const audioMimeType = mimeType || 'audio/webm';
  // Determine file extension from MIME type
  const ext = audioMimeType.includes('webm') ? 'webm' :
              audioMimeType.includes('mp4') ? 'mp4' :
              audioMimeType.includes('wav') ? 'wav' :
              audioMimeType.includes('ogg') ? 'ogg' : 'webm';

  formData.append('file', new Blob([audioBuffer], { type: audioMimeType }), `audio.${ext}`);
  formData.append('model', 'whisper-1');
  formData.append('language', 'ja');

  const response = await fetch(WHISPER_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Whisper API error: ${error}`);
  }

  const data = await response.json();
  return data.text;
}

/**
 * Generate assistant response using GPT-4o
 */
async function generateResponse(
  userMessage: string,
  systemPrompt: string
): Promise<string> {
  if (!OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  const response = await fetch(CHAT_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      max_tokens: 500,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat API error: ${error}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Generate speech using Qwen TTS
 */
async function generateSpeech(text: string): Promise<ArrayBuffer> {
  const response = await fetch(`${QWEN_TTS_URL}/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      voice: 'Ono_Anna',
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || 'Qwen TTS failed');
  }

  return await response.arrayBuffer();
}

/**
 * POST /api/voice/talk
 * Main endpoint for Mode 3 Push-to-Talk
 */
export async function POST(request: NextRequest) {
  try {
    const body: TalkRequest = await request.json();
    const { sessionId, audio, mimeType } = body;

    // Validate request
    if (!sessionId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'sessionId is required'),
        { status: 400 }
      );
    }

    if (!audio) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'audio is required'),
        { status: 400 }
      );
    }

    // Check Supabase configuration
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase is not configured'),
        { status: 500 }
      );
    }

    // Retrieve session
    const session = sessionStore.get(sessionId);
    if (!session) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SESSION_NOT_FOUND, 'Session not found or expired. Please start a new session.'),
        { status: 404 }
      );
    }

    // Step 1: STT - Transcribe audio using Whisper
    const audioBuffer = base64ToArrayBuffer(audio);
    const userTranscript = await transcribeAudio(audioBuffer, mimeType);

    // Step 2: LLM - Generate response using GPT-4o
    const assistantResponse = await generateResponse(userTranscript, session.systemPrompt);

    // Step 3: TTS - Generate speech using Qwen
    const responseAudioBuffer = await generateSpeech(assistantResponse);
    const responseAudioBase64 = arrayBufferToBase64(responseAudioBuffer);

    // Return response
    const responseData: TalkResponse = {
      audio: responseAudioBase64,
      userTranscript,
      assistantResponse,
    };

    return NextResponse.json(responseData);
  } catch (error) {
    logRequestError('/api/voice/talk', 'POST', error instanceof Error ? error : { message: String(error) });

    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, `Failed to process voice request: ${errorMessage}`),
      { status: 500 }
    );
  }
}
