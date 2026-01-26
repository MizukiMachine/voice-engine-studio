/**
 * VAPI Native TTS Provider
 *
 * TTS provider implementation for VAPI's built-in TTS (ElevenLabs/OpenAI).
 * This is the baseline TTS provider.
 *
 * Reference: Issue #17 - Unified dual-mode voice system
 */

import { BaseTTSProvider, TTSConfig, TTSResult, ITTSProvider } from './TTSProvider';
import { ApiError, ErrorCodes } from '@/app/lib/errors';

/**
 * VAPI Native TTS Provider implementation
 *
 * Note: VAPI's TTS is handled through the VAPI SDK directly.
 * This provider is a placeholder for potential custom TTS endpoints
 * or for A/B testing purposes.
 *
 * For production use with VAPI, the SDK handles TTS internally.
 * This provider exists for unified interface compatibility.
 */
export class VapiNativeTTS extends BaseTTSProvider implements ITTSProvider {
  constructor() {
    super('VAPI-Native');
  }

  /**
   * Check if VAPI is available
   *
   * VAPI is always considered available if the public key is set.
   */
  async isAvailable(): Promise<boolean> {
    // VAPI is client-side, so we check if the public key is configured
    return !!process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
  }

  /**
   * Generate speech using VAPI Native TTS
   *
   * Note: This is a placeholder implementation.
   * In actual VAPI usage, TTS is handled by the SDK's built-in functionality.
   *
   * @param text - Text to synthesize
   * @param config - TTS configuration
   * @returns TTS result with audio data
   */
  async generate(text: string, config?: TTSConfig): Promise<TTSResult> {
    // VAPI handles TTS internally through the SDK
    // This method is provided for interface compatibility
    // but should not be used directly in production

    throw new ApiError(
      ErrorCodes.TTS_NOT_AVAILABLE,
      501,
      'VAPI Native TTS is handled internally by the VAPI SDK. Use the SDK directly for voice interactions.'
    );
  }

  /**
   * Get available voices
   *
   * VAPI supports various voices through ElevenLabs and OpenAI.
   */
  async getVoices(): Promise<string[]> {
    // Common VAPI voices (varies by provider)
    return [
      'eleven_multilingual_v2', // ElevenLabs default
      'eleven_turbo_v2',        // ElevenLabs turbo
      'alloy',                  // OpenAI voice
      'echo',                   // OpenAI voice
      'fable',                  // OpenAI voice
      'onyx',                   // OpenAI voice
      'nova',                   // OpenAI voice
      'shimmer',                // OpenAI voice
    ];
  }
}

/**
 * Create a VAPI Native TTS provider instance
 */
export function createVapiNativeTTS(): VapiNativeTTS {
  return new VapiNativeTTS();
}
