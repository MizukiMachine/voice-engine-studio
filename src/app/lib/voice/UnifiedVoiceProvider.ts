/**
 * Unified Voice Provider
 *
 * Composes VAPI core functionality with switchable TTS layer.
 * Enables A/B testing of different TTS approaches.
 *
 * Reference: Issue #17 - Unified dual-mode voice system
 *
 * Architecture:
 * - VAPI Core: Handles STT and LLM
 * - TTS Layer: Switchable between Native, Kuroshiro, Qwen
 */

import { ITTSProvider, TTSConfig } from './TTSProvider';
import { createVapiNativeTTS } from './VapiNativeTTS';
import { createKuroshiroTTS } from './KuroshiroTTS';
import { createQwenTTSProvider } from './QwenTTSProvider';
import { VoiceMode } from '@/app/components/voice/VoiceModeSelector';

/**
 * Unified Voice Provider configuration
 */
export interface UnifiedVoiceConfig {
  /** Current voice mode */
  mode: VoiceMode;
  /** Default TTS configuration */
  ttsConfig?: TTSConfig;
  /** Callback when mode changes */
  onModeChange?: (mode: VoiceMode) => void;
}

/**
 * Unified Voice Provider
 *
 * Manages multiple TTS providers and handles mode switching.
 */
export class UnifiedVoiceProvider {
  private currentMode: VoiceMode;
  private ttsProviders: Map<VoiceMode, ITTSProvider>;
  private ttsConfig?: TTSConfig;

  constructor(config: UnifiedVoiceConfig) {
    this.currentMode = config.mode;
    this.ttsConfig = config.ttsConfig;
    this.ttsProviders = new Map();

    // Initialize TTS providers
    this.ttsProviders.set('vapi-native', createVapiNativeTTS());
    this.ttsProviders.set('kuroshiro', createKuroshiroTTS());
    this.ttsProviders.set('qwen', createQwenTTSProvider());
  }

  /**
   * Get current voice mode
   */
  getCurrentMode(): VoiceMode {
    return this.currentMode;
  }

  /**
   * Set voice mode
   *
   * @param mode - New voice mode
   */
  setMode(mode: VoiceMode): void {
    if (mode === this.currentMode) {
      return;
    }

    this.currentMode = mode;
  }

  /**
   * Get current TTS provider
   */
  private getCurrentProvider(): ITTSProvider {
    const provider = this.ttsProviders.get(this.currentMode);
    if (!provider) {
      throw new Error(`TTS provider not found for mode: ${this.currentMode}`);
    }
    return provider;
  }

  /**
   * Check if current provider is available
   */
  async isAvailable(): Promise<boolean> {
    try {
      const provider = this.getCurrentProvider();
      return await provider.isAvailable();
    } catch {
      return false;
    }
  }

  /**
   * Generate speech using current provider
   *
   * @param text - Text to synthesize
   * @returns TTS result
   */
  async generate(text: string) {
    const provider = this.getCurrentProvider();
    return await provider.generate(text, this.ttsConfig);
  }

  /**
   * Get available voices from current provider
   */
  async getVoices(): Promise<string[]> {
    const provider = this.getCurrentProvider();
    return await provider.getVoices();
  }

  /**
   * Get provider status for all modes
   */
  async getProviderStatus(): Promise<Record<VoiceMode, boolean>> {
    const status: Record<VoiceMode, boolean> = {
      'vapi-native': false,
      kuroshiro: false,
      qwen: false,
    };

    for (const [mode, provider] of this.ttsProviders.entries()) {
      try {
        status[mode] = await provider.isAvailable();
      } catch {
        status[mode] = false;
      }
    }

    return status;
  }

  /**
   * Get provider name for current mode
   */
  getProviderName(): string {
    const provider = this.getCurrentProvider();
    return provider.getName();
  }

  /**
   * Test all providers and return results
   */
  async testAllProviders(): Promise<
    Array<{
      mode: VoiceMode;
      name: string;
      available: boolean;
      latency?: number;
    }>
  > {
    const results = [];

    for (const [mode, provider] of this.ttsProviders.entries()) {
      try {
        const start = Date.now();
        const available = await provider.isAvailable();
        const latency = available ? Date.now() - start : undefined;

        results.push({
          mode: mode as VoiceMode,
          name: provider.getName(),
          available,
          latency,
        });
      } catch {
        results.push({
          mode: mode as VoiceMode,
          name: provider.getName(),
          available: false,
        });
      }
    }

    return results;
  }
}

/**
 * Create a Unified Voice Provider instance
 *
 * @param config - Provider configuration
 * @returns UnifiedVoiceProvider instance
 */
export function createUnifiedVoiceProvider(
  config: UnifiedVoiceConfig
): UnifiedVoiceProvider {
  return new UnifiedVoiceProvider(config);
}
