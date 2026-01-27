/**
 * TTS Provider Comparison Tests
 * Reference: REQUIREMENTS_v3.yaml
 *
 * Tests for comparing TTS providers (Mode 1a, 1b, Qwen)
 */

import {
  createVapiNativeTTS,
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

    it('Qwen TTS should return voices', async () => {
      const provider = createQwenTTSProvider();
      const voices = await provider.getVoices();

      expect(Array.isArray(voices)).toBe(true);
      expect(voices).toContain('Ono_Anna');
    });
  });

  describe('VoiceMode Type', () => {
    it('should accept valid voice modes (v3)', () => {
      const validModes: VoiceMode[] = ['1a', '1b', 'qwen'];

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
});
