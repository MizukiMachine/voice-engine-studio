/**
 * TTS Player Interface
 */
export interface TTSPlayer {
  play(audioBase64: string): Promise<void>;
  stop(): void;
  isPlaying(): boolean;
}

/**
 * Web TTS Player implementation using Web Audio API
 */
export class WebTTSPlayer implements TTSPlayer {
  private audioContext: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private _isPlaying = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audioContext = new (window.AudioContext || (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)();
    }
  }

  /**
   * Play base64 encoded MP3 audio
   */
  async play(audioBase64: string): Promise<void> {
    if (!this.audioContext) {
      throw new Error('AudioContext not available');
    }

    // Resume audio context FIRST before any playback (required for browsers)
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    // Stop any currently playing audio
    this.stop();

    // Decode base64 to binary
    const binaryString = atob(audioBase64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    // Decode audio data
    const audioBuffer = await this.audioContext.decodeAudioData(bytes.buffer);

    // Create source and connect
    this.currentSource = this.audioContext.createBufferSource();
    this.currentSource.buffer = audioBuffer;
    this.currentSource.connect(this.audioContext.destination);

    // Handle playback end
    this.currentSource.onended = () => {
      this._isPlaying = false;
      this.currentSource = null;
    };

    // Start playback
    this.currentSource.start();
    this._isPlaying = true;
  }

  /**
   * Stop current playback
   */
  stop(): void {
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        // Already stopped
      }
      this.currentSource = null;
    }
    this._isPlaying = false;
  }

  /**
   * Check if audio is currently playing
   */
  isPlaying(): boolean {
    return this._isPlaying;
  }
}

/**
 * Create a TTS player instance
 */
export function createTTSPlayer(): TTSPlayer {
  return new WebTTSPlayer();
}
