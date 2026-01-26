'use client';

/**
 * Voice Mode Selector Component
 *
 * Allows switching between different TTS modes for A/B testing.
 *
 * Reference: Issue #17 - Unified dual-mode voice system
 *
 * Modes:
 * - VAPI Native: Baseline TTS (VAPI built-in)
 * - Kuroshiro: VAPI + kanji-to-kana preprocessing
 * - Qwen: Local Qwen3-TTS with native Japanese support
 */

import React from 'react';

/**
 * Available voice modes
 */
export type VoiceMode = 'vapi-native' | 'kuroshiro' | 'qwen';

/**
 * Voice mode configuration
 */
export interface VoiceModeConfig {
  id: VoiceMode;
  name: string;
  description: string;
  color: string;
}

/**
 * Voice mode definitions
 */
export const VOICE_MODES: VoiceModeConfig[] = [
  {
    id: 'vapi-native',
    name: 'VAPI Native',
    description: 'Baseline TTS (ElevenLabs/OpenAI)',
    color: 'bg-blue-500',
  },
  {
    id: 'kuroshiro',
    name: 'Kuroshiro',
    description: 'Kanji→Kana preprocessing',
    color: 'bg-purple-500',
  },
  {
    id: 'qwen',
    name: 'Qwen3-TTS',
    description: 'Local Japanese TTS',
    color: 'bg-green-500',
  },
];

interface VoiceModeSelectorProps {
  /** Current selected mode */
  currentMode: VoiceMode;
  /** Callback when mode changes */
  onModeChange: (mode: VoiceMode) => void;
  /** Whether to show descriptions */
  showDescription?: boolean;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Voice Mode Selector Component
 */
export function VoiceModeSelector({
  currentMode,
  onModeChange,
  showDescription = true,
  className = '',
}: VoiceModeSelectorProps) {
  return (
    <div className={`voice-mode-selector ${className}`}>
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
        Voice Mode
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        {VOICE_MODES.map((mode) => (
          <button
            key={mode.id}
            onClick={() => onModeChange(mode.id)}
            className={`
              flex-1 px-4 py-3 rounded-lg border-2 transition-all
              ${
                currentMode === mode.id
                  ? `${mode.color} text-white border-transparent`
                  : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500'
              }
            `}
            aria-pressed={currentMode === mode.id}
            aria-label={`Select ${mode.name} mode`}
          >
            <div className="font-medium">{mode.name}</div>
            {showDescription && (
              <div className={`text-xs mt-1 ${currentMode === mode.id ? 'text-white/90' : 'text-gray-500 dark:text-gray-400'}`}>
                {mode.description}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Compact version of Voice Mode Selector (radio button style)
 */
interface VoiceModeSelectorCompactProps {
  currentMode: VoiceMode;
  onModeChange: (mode: VoiceMode) => void;
  className?: string;
}

export function VoiceModeSelectorCompact({
  currentMode,
  onModeChange,
  className = '',
}: VoiceModeSelectorCompactProps) {
  return (
    <div className={`voice-mode-selector-compact ${className}`}>
      <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
        Mode
      </label>
      <div className="flex gap-2">
        {VOICE_MODES.map((mode) => (
          <label
            key={mode.id}
            className={`
              flex items-center gap-1 px-2 py-1 rounded cursor-pointer transition-colors
              ${currentMode === mode.id ? 'bg-gray-200 dark:bg-gray-700' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}
            `}
          >
            <input
              type="radio"
              name="voice-mode"
              value={mode.id}
              checked={currentMode === mode.id}
              onChange={() => onModeChange(mode.id)}
              className="w-3 h-3"
            />
            <span className="text-xs">{mode.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Status badge for current voice mode
 */
interface VoiceModeBadgeProps {
  mode: VoiceMode;
  className?: string;
}

export function VoiceModeBadge({ mode, className = '' }: VoiceModeBadgeProps) {
  const config = VOICE_MODES.find((m) => m.id === mode);
  if (!config) return null;

  return (
    <span
      className={`
        inline-flex items-center px-2 py-1 rounded text-xs font-medium
        ${config.color} text-white
        ${className}
      `}
    >
      {config.name}
    </span>
  );
}

export default VoiceModeSelector;
