/**
 * OpenAI TTS Service
 * Issue: #36 - Type Definitions and Utility Libraries
 */

import { logRequestError } from './logger';

/**
 * OpenAI TTS API Response
 */
interface TTSAPIResponse {
  arrayBuffer: ArrayBuffer;
}

/**
 * Check if OpenAI API is configured
 */
export function isTTSConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

/**
 * Generate TTS audio using OpenAI TTS API
 * Returns base64 encoded audio data
 */
export async function generateNotificationTTS(
  text: string,
  voice: string = 'alloy'
): Promise<string> {
  if (!isTTSConfigured()) {
    throw new Error('OpenAI API is not configured');
  }

  if (!text || text.trim().length === 0) {
    throw new Error('Text is required for TTS generation');
  }

  const apiKey = process.env.OPENAI_API_KEY!;
  const apiUrl = 'https://api.openai.com/v1/audio/speech';

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice: voice,
        response_format: 'mp3',
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`OpenAI TTS API error: ${response.status} - ${JSON.stringify(errorData)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Convert to base64
    return buffer.toString('base64');
  } catch (error) {
    logRequestError('/tts', 'generate', error instanceof Error ? error : { message: String(error) });
    throw error;
  }
}

/**
 * Generate POI description TTS
 * Uses a default voice suitable for notifications
 */
export async function generatePOIDescriptionTTS(
  description: string,
  voice: string = 'alloy'
): Promise<string> {
  return generateNotificationTTS(description, voice);
}
