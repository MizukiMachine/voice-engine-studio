/**
 * Kuroshiro integration for Japanese kanji-to-kana conversion
 *
 * This module provides utilities to convert Japanese text containing kanji
 * into kana (hiragana/katakana) to improve TTS pronunciation accuracy.
 *
 * Reference: Issue #16 - Fix Japanese pronunciation with Kuroshiro
 */

import Kuroshiro from '@sglkc/kuroshiro';
import KuromojiAnalyzer from '@sglkc/kuroshiro-analyzer-kuromoji';

/**
 * Kuroshiro converter instance (lazy initialized)
 */
let kuroshiroInstance: Kuroshiro | null = null;

/**
 * Initialize Kuroshiro with Kuromoji analyzer
 *
 * @throws {Error} If initialization fails
 */
async function initializeKuroshiro(): Promise<void> {
  if (kuroshiroInstance) {
    return;
  }

  try {
    const analyzer = new KuromojiAnalyzer();
    kuroshiroInstance = new Kuroshiro();
    await kuroshiroInstance.init(analyzer);
  } catch (error) {
    throw new Error(
      `Failed to initialize Kuroshiro: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Convert kanji text to kana (hiragana by default)
 *
 * @param text - Japanese text containing kanji
 * @param to - Target syllabary: 'hiragana' | 'katakana' | 'romaji'
 * @returns Converted text with kanji replaced by kana
 *
 * @example
 * ```ts
 * await convertToKana('清水寺に行きます') // 'きよみずでらにいきます'
 * await convertToKana('金閣寺', 'katakana') // 'キンカクジ'
 * ```
 */
export async function convertToKana(
  text: string,
  to: 'hiragana' | 'katakana' | 'romaji' = 'hiragana'
): Promise<string> {
  if (!text || text.trim().length === 0) {
    return text;
  }

  // Initialize if needed
  await initializeKuroshiro();

  if (!kuroshiroInstance) {
    throw new Error('Kuroshiro initialization failed');
  }

  try {
    const result = await kuroshiroInstance.convert(text, {
      mode: 'normal',
      to,
    });

    return result;
  } catch (error) {
    console.error('Kuroshiro conversion error:', error);
    // Fallback: return original text on error
    return text;
  }
}

/**
 * Convert text to hiragana
 *
 * @param text - Japanese text
 * @returns Hiragana-converted text
 */
export async function toHiragana(text: string): Promise<string> {
  return convertToKana(text, 'hiragana');
}

/**
 * Convert text to katakana
 *
 * @param text - Japanese text
 * @returns Katakana-converted text
 */
export async function toKatakana(text: string): Promise<string> {
  return convertToKana(text, 'katakana');
}

/**
 * Get furigana (reading) for kanji text
 *
 * Returns HTML with ruby tags for kanji readings.
 *
 * @param text - Japanese text
 * @returns HTML string with ruby tags
 *
 * @example
 * ```ts
 * await getFurigana('清水寺') // '<ruby>清水<rt>きよみず</rt></ruby><ruby>寺<rt>でら</rt></ruby>'
 * ```
 */
export async function getFurigana(text: string): Promise<string> {
  if (!text || text.trim().length === 0) {
    return text;
  }

  await initializeKuroshiro();

  if (!kuroshiroInstance) {
    throw new Error('Kuroshiro initialization failed');
  }

  try {
    const result = await kuroshiroInstance.convert(text, {
      mode: 'furigana',
      to: 'hiragana',
    });

    return result;
  } catch (error) {
    console.error('Kuroshiro furigana error:', error);
    return text;
  }
}

/**
 * Check if text contains kanji that likely needs conversion
 *
 * @param text - Text to check
 * @returns true if text contains kanji characters
 */
export function containsKanji(text: string): boolean {
  if (!text) return false;

  // Check for CJK Unified Ideographs (kanji range)
  const kanjiRegex = /[\u4e00-\u9faf\u3400-\u4dbf]/;
  return kanjiRegex.test(text);
}

/**
 * Batch convert multiple texts
 *
 * @param texts - Array of Japanese texts
 * @param to - Target syllabary
 * @returns Array of converted texts
 */
export async function batchConvertToKana(
  texts: string[],
  to: 'hiragana' | 'katakana' | 'romaji' = 'hiragana'
): Promise<string[]> {
  return Promise.all(texts.map((text) => convertToKana(text, to)));
}

/**
 * Predefined pronunciations for common proper nouns
 *
 * These are fallback pronunciations for cases where Kuroshiro
 * may not produce the desired reading.
 */
export const PROPER_NOUN_PRONUNCIATIONS: Record<string, string> = {
  // Temples
  '清水寺': 'きよみずでら',
  '金閣寺': 'きんかくじ',
  '銀閣寺': 'ぎんかくじ',
  '浅草寺': 'せんそうじ',
  '増上寺': 'ぞうじょうじ',
  '永平寺': 'えいへいじ',
  '法隆寺': 'ほうりゅうじ',
  '出雲大社': 'いずもたいしゃ',
  '伊勢神宮': 'いせじんぐう',
  '靖国神社': 'やすくにじんじゃ',
  '明治神宮': 'めいじじんぐう',

  // Places
  '東京': 'とうきょう',
  '京都': 'きょうと',
  '大阪': 'おおさか',
  '渋谷': 'しぶや',
  '新宿': 'しんじゅく',
  '六本木': 'ろっぽんぎ',
  '赤坂': 'あかさか',
  '銀座': 'ぎんざ',
  '築地': 'つきじ',
  '秋葉原': 'あきはばら',
};

/**
 * Convert text with proper noun fallback
 *
 * First checks predefined pronunciations, then falls back to Kuroshiro.
 *
 * @param text - Japanese text
 * @param to - Target syllabary
 * @returns Converted text
 */
export async function convertWithFallback(
  text: string,
  to: 'hiragana' | 'katakana' | 'romaji' = 'hiragana'
): Promise<string> {
  // Check if entire text matches a proper noun
  const pronunciation = PROPER_NOUN_PRONUNCIATIONS[text];
  if (pronunciation) {
    return pronunciation;
  }

  // Check for partial matches (e.g., "清水寺に行きます")
  for (const [kanji, reading] of Object.entries(PROPER_NOUN_PRONUNCIATIONS)) {
    if (text.includes(kanji)) {
      text = text.replace(kanji, reading);
    }
  }

  // Use Kuroshiro for remaining text
  return convertToKana(text, to);
}
