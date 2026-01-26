/**
 * TTS Integration Tests
 *
 * End-to-end tests for TTS provider functionality
 * Reference: Issue #16, #17, #18
 */

import { describe, it, expect, beforeAll } from '@jest/globals';
import { convertWithFallback } from '../src/app/lib/kuroshiro';

describe('TTS Integration Tests', () => {
  describe('Kuroshiro Integration', () => {
    it('should convert 清水寺 correctly', async () => {
      const result = await convertWithFallback('清水寺');
      expect(result).toBe('きよみずでら');
    });

    it('should convert 金閣寺 correctly', async () => {
      const result = await convertWithFallback('金閣寺');
      expect(result).toBe('きんかくじ');
    });

    it('should convert 銀閣寺 correctly', async () => {
      const result = await convertWithFallback('銀閣寺');
      expect(result).toBe('ぎんかくじ');
    });

    it('should convert sentences with proper nouns', async () => {
      const result = await convertWithFallback('清水寺に行きます');
      expect(result).toContain('きよみずでら');
    });

    it('should handle multiple proper nouns', async () => {
      const result = await convertWithFallback('金閣寺と銀閣寺');
      expect(result).toBe('きんかくじとぎんかくじ');
    });

    it('should convert place names', async () => {
      const tokyo = await convertWithFallback('東京');
      expect(tokyo).toBe('とうきょう');

      const kyoto = await convertWithFallback('京都');
      expect(kyoto).toBe('きょうと');

      const shibuya = await convertWithFallback('渋谷');
      expect(shibuya).toBe('しぶや');
    });
  });

  describe('API Endpoints', () => {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    it('should test /api/tts/custom endpoint', async () => {
      const response = await fetch(`${baseUrl}/api/tts/custom`);
      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data.endpoint).toBe('/api/tts/custom');
      expect(data.status).toBe('active');
    });

    it('should convert text via /api/tts/custom', async () => {
      const response = await fetch(`${baseUrl}/api/tts/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: '清水寺',
          to: 'hiragana',
          fallback: true,
        }),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.convertedText).toBe('きよみずでら');
    });

    it('should handle errors on /api/tts/custom', async () => {
      const response = await fetch(`${baseUrl}/api/tts/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: '',
          to: 'hiragana',
        }),
      });

      expect(response.ok).toBe(false);
      expect(response.status).toBeGreaterThanOrEqual(400);
    });
  });

  describe('Provider Availability', () => {
    it('should check Qwen TTS availability', async () => {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const response = await fetch(`${baseUrl}/api/tts/qwen`);
      const data = await response.json();

      // Qwen might not be running, but endpoint should respond
      expect(response.ok).toBe(true);
      expect(data.endpoint).toBe('/api/tts/qwen');
    });
  });

  describe('Pronunciation Accuracy', () => {
    const testCases = [
      { input: '清水寺', expected: 'きよみずでら' },
      { input: '金閣寺', expected: 'きんかくじ' },
      { input: '銀閣寺', expected: 'ぎんかくじ' },
      { input: '浅草寺', expected: 'せんそうじ' },
      { input: '東京', expected: 'とうきょう' },
      { input: '京都', expected: 'きょうと' },
      { input: '渋谷', expected: 'しぶや' },
    ];

    it('should pass all pronunciation tests', async () => {
      const results = await Promise.all(
        testCases.map(async ({ input, expected }) => {
          const result = await convertWithFallback(input);
          return {
            input,
            expected,
            actual: result,
            passed: result === expected,
          };
        })
      );

      const passed = results.filter((r) => r.passed).length;
      const total = results.length;

      console.log('Pronunciation Test Results:');
      results.forEach(({ input, expected, actual, passed }) => {
        console.log(`${passed ? '✓' : '✗'} ${input}: expected "${expected}", got "${actual}"`);
      });

      console.log(`Score: ${passed}/${total} (${Math.round((passed / total) * 100)}%)`);

      expect(passed).toBe(total);
    });
  });
});
