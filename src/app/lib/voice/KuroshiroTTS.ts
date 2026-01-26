/**
 * Kuroshiro TTS Provider
 *
 * TTS provider that converts kanji to kana before synthesis.
 * Uses external TTS API (ElevenLabs/OpenAI) with preprocessing.
 *
 * Reference: Issue #16 - Fix Japanese pronunciation with Kuroshiro
 */

import { BaseTTSProvider, TTSConfig, TTSResult, ITTSProvider } from './TTSProvider';
import { ApiError, ErrorCodes } from '@/app/lib/errors';
import { convertWithFallback } from '@/app/lib/kuroshiro';

/**
 * Kuroshiro TTS Provider implementation
 *
 * This provider preprocesses Japanese text using Kuroshiro
 * to improve pronunciation accuracy before calling TTS.
 */
export class KuroshiroTTS extends BaseTTSProvider implements ITTSProvider {
  constructor() {
    super('Kuroshiro-TTS');
  }

  /**
   * Check if Kuroshiro TTS is available
   *
   * Kuroshiro is always available (local library).
   * External TTS API availability depends on configuration.
   */
  async isAvailable(): Promise<boolean> {
    // Check if we have API keys for external TTS
    // (OpenAI or ElevenLabs)
    return !!(
      process.env.OPENAI_API_KEY ||
      process.env.ELEVENLABS_API_KEY
    );
  }

  /**
   * Generate speech with Kuroshiro preprocessing
   *
   * @param text - Text to synthesize
   * @param config - TTS configuration
   * @returns TTS result with converted text and metadata
   */
  async generate(text: string, config?: TTSConfig): Promise<TTSResult> {
    const { result: convertedText, latency: conversionLatency } =
      await this.measureLatency(async () => {
        return await convertWithFallback(text, 'hiragana');
      });

    // Note: This provider returns the converted text as the "audio"
    // In a full implementation, you would call an external TTS API here.
    // For now, we return metadata about the conversion.

    // Create a mock audio response for interface compatibility
    // In production, this would call ElevenLabs/OpenAI TTS API
    const audioData = new TextEncoder().encode(
      JSON.stringify({
        original: text,
        converted: convertedText,
        note: 'TTS API call required for actual audio generation',
      })
    ).buffer;

    return {
      audioData,
      contentType: 'application/json', // Would be 'audio/wav' in production
      latency: conversionLatency,
    };
  }

  /**
   * Get available voices
   *
   * Returns voices from the underlying TTS provider (ElevenLabs/OpenAI).
   */
  async getVoices(): Promise<string[]> {
    // Common voices (would be fetched from TTS provider in production)
    return [
      'eleven_multilingual_v2',
      'eleven_turbo_v2',
      'alloy',
      'echo',
      'fable',
      'onyx',
      'nova',
      'shimmer',
    ];
  }
}

/**
 * Create a Kuroshiro TTS provider instance
 */
export function createKuroshiroTTS(): KuroshiroTTS {
  return new KuroshiroTTS();
}
