/**
 * TTS Provider Interface
 *
 * Abstract interface for Text-to-Speech providers.
 * This abstraction allows switching between different TTS implementations.
 *
 * Reference: Issue #17 - Unified dual-mode voice system
 */

export interface TTSConfig {
  /** Voice name or ID */
  voice?: string;
  /** Output format (e.g., 'wav', 'mp3') */
  format?: string;
  /** Additional provider-specific options */
  options?: Record<string, unknown>;
}

export interface TTSResult {
  /** Audio data as ArrayBuffer */
  audioData: ArrayBuffer;
  /** Content type (e.g., 'audio/wav') */
  contentType: string;
  /** Generation time in milliseconds */
  latency: number;
}

/**
 * Abstract TTS Provider interface
 *
 * All TTS providers must implement this interface.
 */
export interface ITTSProvider {
  /**
   * Get provider name
   */
  getName(): string;

  /**
   * Check if provider is available/healthy
   */
  isAvailable(): Promise<boolean>;

  /**
   * Generate speech from text
   *
   * @param text - Text to synthesize
   * @param config - TTS configuration
   * @returns TTS result with audio data
   */
  generate(text: string, config?: TTSConfig): Promise<TTSResult>;

  /**
   * Get available voices
   */
  getVoices(): Promise<string[]>;
}

/**
 * Base TTS Provider class with common functionality
 */
export abstract class BaseTTSProvider implements ITTSProvider {
  constructor(protected readonly name: string) {}

  getName(): string {
    return this.name;
  }

  abstract isAvailable(): Promise<boolean>;
  abstract generate(text: string, config?: TTSConfig): Promise<TTSResult>;
  abstract getVoices(): Promise<string[]>;

  /**
   * Measure execution time for a function
   */
  protected async measureLatency<T>(
    fn: () => Promise<T>
  ): Promise<{ result: T; latency: number }> {
    const start = Date.now();
    const result = await fn();
    const latency = Date.now() - start;
    return { result, latency };
  }
}
