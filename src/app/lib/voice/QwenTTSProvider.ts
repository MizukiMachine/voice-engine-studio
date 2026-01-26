/**
 * Qwen3-TTS Provider
 *
 * TTS provider implementation for local Qwen3-TTS server.
 * Provides native Japanese pronunciation support.
 *
 * Reference: Issue #18 - Implement local Qwen3-TTS integration
 */

import { BaseTTSProvider, TTSConfig, TTSResult, ITTSProvider } from './TTSProvider';
import { ApiError, ErrorCodes } from '@/app/lib/errors';

/**
 * Qwen TTS server URL
 */
const QWEN_TTS_URL = process.env.QWEN_TTS_URL || 'http://127.0.0.1:8000';

/**
 * Default voice for Qwen TTS
 */
const DEFAULT_VOICE = 'Ono_Anna';

/**
 * Request timeout in milliseconds
 */
const REQUEST_TIMEOUT = 30000;

/**
 * Health check timeout in milliseconds
 */
const HEALTH_CHECK_TIMEOUT = 5000;

/**
 * Qwen3-TTS Provider implementation
 */
export class QwenTTSProvider extends BaseTTSProvider implements ITTSProvider {
  constructor() {
    super('Qwen3-TTS');
  }

  /**
   * Check if Qwen TTS server is available
   */
  async isAvailable(): Promise<boolean> {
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
    } catch {
      return false;
    }
  }

  /**
   * Generate speech using Qwen TTS
   *
   * @param text - Text to synthesize
   * @param config - TTS configuration
   * @returns TTS result with audio data
   */
  async generate(text: string, config?: TTSConfig): Promise<TTSResult> {
    const voice = config?.voice || DEFAULT_VOICE;

    // Check availability first
    const available = await this.isAvailable();
    if (!available) {
      throw new ApiError(
        ErrorCodes.QWEN_ERROR,
        503,
        'Qwen TTS server is not available'
      );
    }

    // Generate with latency measurement
    const { result: audioData, latency } = await this.measureLatency(async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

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

        return await response.arrayBuffer();
      } catch (error) {
        clearTimeout(timeoutId);

        if (error instanceof ApiError) {
          throw error;
        }

        // Handle abort (timeout)
        if (error instanceof Error && error.name === 'AbortError') {
          throw new ApiError(
            ErrorCodes.QWEN_ERROR,
            504,
            'TTS generation timed out'
          );
        }

        throw new ApiError(
          ErrorCodes.QWEN_ERROR,
          500,
          `TTS generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    });

    return {
      audioData,
      contentType: 'audio/wav',
      latency,
    };
  }

  /**
   * Get available voices
   *
   * Note: Qwen3-TTS supports multiple voices, but this returns
   * the default voice as the primary option.
   */
  async getVoices(): Promise<string[]> {
    // Qwen3-TTS supports various Japanese voices
    // Common voices: Ono_Anna, Sakura, etc.
    return [
      'Ono_Anna', // Japanese female voice (default)
      'Sakura',   // Alternative Japanese voice
      // Add more voices as needed
    ];
  }
}

/**
 * Create a Qwen TTS provider instance
 */
export function createQwenTTSProvider(): QwenTTSProvider {
  return new QwenTTSProvider();
}
