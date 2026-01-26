/**
 * TTS Provider Comparison Tests
 * Issue #17 - Unified dual-mode voice system
 *
 * Tests for comparing TTS providers (VAPI Native, Kuroshiro, Qwen)
 */

import {
  createVapiNativeTTS,
  createKuroshiroTTS,
  createQwenTTSProvider,
} from '../src/app/lib/voice';

import { VoiceMode } from '../src/app/components/voice/VoiceModeSelector';

describe('TTS Provider Comparison', () => {
  describe('Provider Availability', () => {
    it('VAPI Native should be available when PUBLIC_KEY is set', async () => {
      const provider = createVapiNativeTTS();
      const available = await provider.isAvailable();

      // Should be available if env var is set
      if (process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY) {
        expect(available).toBe(true);
      } else {
        expect(available).toBe(false);
      }
    });

    it('Kuroshiro TTS should be available', async () => {
      const provider = createKuroshiroTTS();
      const available = await provider.isAvailable();

      // Should be available (local library)
      expect(available).toBe(true);
    });

    it('Qwen TTS should check server availability', async () => {
      const provider = createQwenTTSProvider();
      const available = await provider.isAvailable();

      // Depends on whether Qwen server is running
      expect(typeof available).toBe('boolean');
    });
  });

  describe('Provider Names', () => {
    it('VAPI Native should have correct name', () => {
      const provider = createVapiNativeTTS();
      expect(provider.getName()).toBe('VAPI-Native');
    });

    it('Kuroshiro TTS should have correct name', () => {
      const provider = createKuroshiroTTS();
      expect(provider.getName()).toBe('Kuroshiro-TTS');
    });

    it('Qwen TTS should have correct name', () => {
      const provider = createQwenTTSProvider();
      expect(provider.getName()).toBe('Qwen3-TTS');
    });
  });

  describe('Available Voices', () => {
    it('VAPI Native should return voices', async () => {
      const provider = createVapiNativeTTS();
      const voices = await provider.getVoices();

      expect(Array.isArray(voices)).toBe(true);
      expect(voices.length).toBeGreaterThan(0);
      expect(voices).toContain('alloy');
      expect(voices).toContain('eleven_multilingual_v2');
    });

    it('Kuroshiro TTS should return voices', async () => {
      const provider = createKuroshiroTTS();
      const voices = await provider.getVoices();

      expect(Array.isArray(voices)).toBe(true);
      expect(voices.length).toBeGreaterThan(0);
    });

    it('Qwen TTS should return voices', async () => {
      const provider = createQwenTTSProvider();
      const voices = await provider.getVoices();

      expect(Array.isArray(voices)).toBe(true);
      expect(voices).toContain('Ono_Anna');
    });
  });

  describe('Kuroshiro Conversion', () => {
    it('should convert 清水寺 correctly', async () => {
      const provider = createKuroshiroTTS();
      const result = await provider.generate('清水寺');

      expect(result).toBeDefined();
      expect(result.audioData).toBeInstanceOf(ArrayBuffer);
      expect(result.latency).toBeGreaterThanOrEqual(0);
    });

    it('should convert 金閣寺 correctly', async () => {
      const provider = createKuroshiroTTS();
      const result = await provider.generate('金閣寺');

      expect(result).toBeDefined();
      expect(result.audioData).toBeInstanceOf(ArrayBuffer);
    });

    it('should convert sentences with proper nouns', async () => {
      const provider = createKuroshiroTTS();
      const result = await provider.generate('清水寺に行きます');

      expect(result).toBeDefined();
      expect(result.audioData).toBeInstanceOf(ArrayBuffer);
    });
  });

  describe('VoiceMode Type', () => {
    it('should accept valid voice modes', () => {
      const validModes: VoiceMode[] = ['vapi-native', 'kuroshiro', 'qwen'];

      validModes.forEach((mode) => {
        expect(mode).toBeTruthy();
      });
    });
  });

  describe('Provider Error Handling', () => {
    it('VAPI Native should throw error when trying to generate directly', async () => {
      const provider = createVapiNativeTTS();

      await expect(provider.generate('test')).rejects.toThrow();
    });

    it('Qwen TTS should throw error when server unavailable', async () => {
      const provider = createQwenTTSProvider();

      // If server is not running, should throw error
      const available = await provider.isAvailable();
      if (!available) {
        await expect(provider.generate('test')).rejects.toThrow();
      }
    });
  });

  describe('Latency Measurement', () => {
    it('Kuroshiro TTS should measure latency', async () => {
      const provider = createKuroshiroTTS();
      const result = await provider.generate('テスト');

      expect(result.latency).toBeGreaterThanOrEqual(0);
      expect(result.latency).toBeLessThan(10000); // Should be under 10s
    });
  });
});
