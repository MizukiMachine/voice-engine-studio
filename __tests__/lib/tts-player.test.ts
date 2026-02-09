import { WebTTSPlayer, TTSPlayer, createTTSPlayer } from '@/app/lib/tts-player';

describe('TTS Player', () => {
  describe('WebTTSPlayer', () => {
    let player: WebTTSPlayer;

    beforeEach(() => {
      // Mock AudioContext for Node.js environment
      global.AudioContext = class MockAudioContext {
        state = 'running';
        createBufferSource() {
          return {
            buffer: null,
            connect: () => {},
            start: () => {},
            stop: () => {},
            onended: null,
          } as unknown as AudioBufferSourceNode;
        }
        decodeAudioData() {
          return Promise.resolve({} as unknown as AudioBuffer);
        }
        resume() {
          return Promise.resolve();
        }
      } as unknown as typeof AudioContext;

      player = new WebTTSPlayer();
    });

    it('should create an instance', () => {
      expect(player).toBeInstanceOf(WebTTSPlayer);
    });

    it('should implement TTSPlayer interface', () => {
      expect(player.play).toBeInstanceOf(Function);
      expect(player.stop).toBeInstanceOf(Function);
      expect(player.isPlaying).toBeInstanceOf(Function);
    });

    it('should return false for isPlaying initially', () => {
      expect(player.isPlaying()).toBe(false);
    });

    it('should handle stop call without error', () => {
      expect(() => player.stop()).not.toThrow();
    });
  });

  describe('createTTSPlayer', () => {
    it('should return a TTSPlayer instance', () => {
      // Mock AudioContext
      global.AudioContext = class MockAudioContext {
        state = 'running';
        createBufferSource() {
          return {
            connect: () => {},
            start: () => {},
            stop: () => {},
          } as unknown as AudioBufferSourceNode;
        }
        decodeAudioData() {
          return Promise.resolve({} as unknown as AudioBuffer);
        }
        resume() {
          return Promise.resolve();
        }
      } as unknown as typeof AudioContext;

      const player = createTTSPlayer();
      expect(player).toBeDefined();
      expect(player.play).toBeInstanceOf(Function);
      expect(player.stop).toBeInstanceOf(Function);
      expect(player.isPlaying).toBeInstanceOf(Function);
    });
  });
});
