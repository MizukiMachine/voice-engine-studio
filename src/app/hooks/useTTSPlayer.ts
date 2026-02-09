import { useState, useCallback, useRef } from 'react';
import { createTTSPlayer, TTSPlayer } from '@/app/lib/tts-player';

export interface TTSPlayerState {
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentText: string | null;
}

export interface TTSPlayerActions {
  play: (audioBase64: string, text: string) => Promise<void>;
  stop: () => void;
  clearError: () => void;
}

export function useTTSPlayer(): [TTSPlayerState, TTSPlayerActions] {
  const playerRef = useRef<TTSPlayer>(createTTSPlayer());
  const [state, setState] = useState<TTSPlayerState>({
    isPlaying: false,
    isLoading: false,
    error: null,
    currentText: null,
  });

  const play = useCallback(async (audioBase64: string, text: string) => {
    if (state.isPlaying) {
      // Stop current playback before starting new one
      playerRef.current.stop();
    }

    setState(prev => ({ ...prev, isLoading: true, error: null, currentText: text }));

    try {
      await playerRef.current.play(audioBase64);
      setState(prev => ({ ...prev, isPlaying: true, isLoading: false }));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to play audio';
      setState(prev => ({ ...prev, isLoading: false, error: errorMessage, isPlaying: false }));
    }
  }, [state.isPlaying]);

  const stop = useCallback(() => {
    playerRef.current.stop();
    setState(prev => ({ ...prev, isPlaying: false, currentText: null }));
  }, []);

  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
  }, []);

  const actions: TTSPlayerActions = { play, stop, clearError };

  return [state, actions];
}
