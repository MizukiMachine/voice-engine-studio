/**
 * Tests for Kuroshiro TTS integration
 * Issue #16 - Fix Japanese pronunciation with Kuroshiro
 */

import {
  convertToKana,
  toHiragana,
  toKatakana,
  containsKanji,
  convertWithFallback,
  PROPER_NOUN_PRONUNCIATIONS,
} from '../src/app/lib/kuroshiro';

describe('Kuroshiro Integration', () => {
  describe('containsKanji', () => {
    it('should detect kanji in text', () => {
      expect(containsKanji('清水寺')).toBe(true);
      expect(containsKanji('東京')).toBe(true);
      expect(containsKanji('こんにちは')).toBe(false);
      expect(containsKanji('')).toBe(false);
    });
  });

  describe('PROPER_NOUN_PRONUNCIATIONS', () => {
    it('should have predefined pronunciations for common temples', () => {
      expect(PROPER_NOUN_PRONUNCIATIONS['清水寺']).toBe('きよみずでら');
      expect(PROPER_NOUN_PRONUNCIATIONS['金閣寺']).toBe('きんかくじ');
      expect(PROPER_NOUN_PRONUNCIATIONS['銀閣寺']).toBe('ぎんかくじ');
    });

    it('should have predefined pronunciations for common places', () => {
      expect(PROPER_NOUN_PRONUNCIATIONS['東京']).toBe('とうきょう');
      expect(PROPER_NOUN_PRONUNCIATIONS['京都']).toBe('きょうと');
      expect(PROPER_NOUN_PRONUNCIATIONS['渋谷']).toBe('しぶや');
    });
  });

  describe('convertWithFallback', () => {
    it('should use predefined pronunciation for 清水寺', async () => {
      const result = await convertWithFallback('清水寺');
      expect(result).toBe('きよみずでら');
    });

    it('should use predefined pronunciation for 金閣寺', async () => {
      const result = await convertWithFallback('金閣寺');
      expect(result).toBe('きんかくじ');
    });

    it('should use predefined pronunciation for 銀閣寺', async () => {
      const result = await convertWithFallback('銀閣寺');
      expect(result).toBe('ぎんかくじ');
    });

    it('should handle sentences with proper nouns', async () => {
      const result = await convertWithFallback('清水寺に行きます');
      expect(result).toContain('きよみずでら');
    });

    it('should handle empty string', async () => {
      const result = await convertWithFallback('');
      expect(result).toBe('');
    });
  });

  describe('toHiragana', () => {
    it('should convert to hiragana', async () => {
      const result = await toHiragana('東京');
      expect(result).toBeTruthy();
      expect(result).not.toBe('東京');
    });
  });

  describe('toKatakana', () => {
    it('should convert to katakana', async () => {
      const result = await toKatakana('東京');
      expect(result).toBeTruthy();
      expect(result).not.toBe('東京');
    });
  });
});
