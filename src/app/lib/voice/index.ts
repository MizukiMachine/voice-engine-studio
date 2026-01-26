/**
 * Voice Provider Exports
 *
 * Central exports for all voice provider implementations.
 *
 * Reference: Issue #17 - Unified dual-mode voice system
 */

// TTS Provider Interface
export type { ITTSProvider, TTSConfig, TTSResult } from './TTSProvider';
export { BaseTTSProvider } from './TTSProvider';

// VAPI Native TTS Provider
export { createVapiNativeTTS, VapiNativeTTS } from './VapiNativeTTS';

// Kuroshiro TTS Provider
export { createKuroshiroTTS, KuroshiroTTS } from './KuroshiroTTS';

// Qwen TTS Provider
export { createQwenTTSProvider, QwenTTSProvider } from './QwenTTSProvider';

// Unified Voice Provider
export { createUnifiedVoiceProvider, UnifiedVoiceProvider } from './UnifiedVoiceProvider';
export type { UnifiedVoiceConfig } from './UnifiedVoiceProvider';
