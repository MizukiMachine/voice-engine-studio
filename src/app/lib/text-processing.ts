/**
 * Text Processing Utilities for Notifications
 * Issue: #36 - Type Definitions and Utility Libraries
 */

/**
 * Remove emojis from text
 * Unicode ranges for emojis:
 * - U+1F600-U+1F64F: Emoticons
 * - U+1F300-U+1F5FF: Misc Symbols and Pictographs
 * - U+1F680-U+1F6FF: Transport and Map
 * - U+2600-U+26FF: Misc symbols
 * - U+2700-U+27BF: Dingbats
 */
export function removeEmojis(text: string): string {
  const emojiRegex =
    /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu;
  return text.replace(emojiRegex, '');
}

/**
 * Remove URLs from text
 * Matches http:// and https:// URLs
 */
export function removeUrls(text: string): string {
  const urlRegex = /https?:\/\/[^\s]+/gi;
  return text.replace(urlRegex, '');
}

/**
 * Compress multiple whitespaces into single space
 */
export function compressWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Clean notification text
 * Removes emojis, URLs, and compresses whitespace
 */
export function cleanNotificationText(text: string): string {
  return compressWhitespace(removeUrls(removeEmojis(text)));
}

/**
 * Truncate text at word boundary
 * Adds '...' if truncated
 */
export function truncateAtWordBoundary(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }

  // Find the last word boundary before maxLength
  const truncated = text.substring(0, maxLength);
  const lastSpaceIndex = truncated.lastIndexOf(' ');

  if (lastSpaceIndex > 0) {
    return truncated.substring(0, lastSpaceIndex) + '...';
  }

  // No word boundary found, hard truncate
  return truncated + '...';
}

/**
 * Build notification message based on type
 */
export function buildNotificationMessage(
  type: 'message' | 'calendar' | 'reminder' | 'alert' | 'custom',
  appName: string | undefined,
  title: string | undefined,
  content: string
): string {
  const appPrefix = appName ? `${appName}から通知です。` : '';

  switch (type) {
    case 'message':
      return `${appPrefix}${title ? `${title}。` : ''}${content}`;
    case 'calendar':
      return `${appPrefix}カレンダーのリマインダーです。${title ? `${title}。` : ''}${content}`;
    case 'reminder':
      return `${appPrefix}リマインダーです。${title ? `${title}。` : ''}${content}`;
    case 'alert':
      return `${appPrefix}重要な通知です。${title ? `${title}。` : ''}${content}`;
    case 'custom':
    default:
      return `${appPrefix}${title ? `${title}。` : ''}${content}`;
  }
}

/**
 * Build TTS text from notification data
 * Applies user settings for title/body inclusion
 */
export function buildTTSText(
  type: 'message' | 'calendar' | 'reminder' | 'alert' | 'custom',
  appName: string | undefined,
  title: string | undefined,
  content: string,
  includeTitle: boolean,
  includeBody: boolean
): string {
  const appPrefix = appName ? `${appName}から通知です。` : '';

  let message = appPrefix;

  // Add type-specific prefix
  switch (type) {
    case 'calendar':
      message += 'カレンダーのリマインダーです。';
      break;
    case 'reminder':
      message += 'リマインダーです。';
      break;
    case 'alert':
      message += '重要な通知です。';
      break;
  }

  // Add title if enabled
  if (includeTitle && title) {
    message += `${title}。`;
  }

  // Add content if enabled
  if (includeBody && content) {
    message += content;
  }

  return message;
}
