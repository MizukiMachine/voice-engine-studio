/**
 * Voice Provider Exports
 *
 * Central exports for all voice provider implementations.
 *
 * Reference: REQUIREMENTS_v3.yaml
 */

// TTS Provider Interface
export type { ITTSProvider, TTSConfig, TTSResult } from './TTSProvider';
export { BaseTTSProvider } from './TTSProvider';

// VAPI Native TTS Provider (used by Mode 1a/1b)
export { createVapiNativeTTS, VapiNativeTTS } from './VapiNativeTTS';

// Qwen TTS Provider (Mode 3)
export { createQwenTTSProvider, QwenTTSProvider } from './QwenTTSProvider';

// Unified Voice Provider
export { createUnifiedVoiceProvider, UnifiedVoiceProvider } from './UnifiedVoiceProvider';
export type { UnifiedVoiceConfig } from './UnifiedVoiceProvider';
