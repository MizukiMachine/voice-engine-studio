/**
 * TTS Integration Tests
 *
 * End-to-end tests for TTS provider functionality
 * Reference: REQUIREMENTS_v3.yaml
 */

import { describe, it, expect } from '@jest/globals';

describe('TTS Integration Tests', () => {
  describe('API Endpoints', () => {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    it('should check Qwen TTS availability', async () => {
      const response = await fetch(`${baseUrl}/api/tts/qwen`);
      const data = await response.json();

      // Qwen might not be running, but endpoint should respond
      expect(response.ok).toBe(true);
      expect(data.endpoint).toBe('/api/tts/qwen');
    });

    it('should check VAPI TTS webhook status', async () => {
      const response = await fetch(`${baseUrl}/api/vapi/tts`);
      const data = await response.json();

      expect(response.ok).toBe(true);
      expect(data.endpoint).toBe('/api/vapi/tts');
      expect(data.modes).toHaveProperty('1a');
      expect(data.modes).toHaveProperty('1b');
      expect(data.modes).toHaveProperty('qwen');
    });
  });

  describe('Japanese Pronunciation Test Cases', () => {
    const testCases = [
      { input: '清水寺', expected: 'きよみずでら' },
      { input: '金閣寺', expected: 'きんかくじ' },
      { input: '銀閣寺', expected: 'ぎんかくじ' },
      { input: '浅草寺', expected: 'せんそうじ' },
      { input: '秋葉原', expected: 'あきはばら' },
    ];

    it('should have all required test cases defined', () => {
      expect(testCases.length).toBe(5);
      testCases.forEach(({ input, expected }) => {
        expect(input).toBeTruthy();
        expect(expected).toBeTruthy();
      });
    });
  });
});
