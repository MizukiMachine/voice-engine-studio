'use client';

import { useState, useCallback } from 'react';
import { User, Message } from '@/app/types';
import { createClientLogger } from '@/app/lib/logger-client';

const logger = createClientLogger('voice');

interface VoiceInterfaceProps {
  user: User | null;
  onSessionStart: (sessionId: string) => void;
  onSessionEnd: () => void;
  onMessage: (message: Message) => void;
}

export default function VoiceInterface({
  user,
  onSessionStart,
  onSessionEnd,
  onMessage,
}: VoiceInterfaceProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const startSession = useCallback(async () => {
    if (!user) return;

    setIsConnecting(true);
    setError(null);

    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to create session');
      }

      const sessionData = await res.json();
      setSessionId(sessionData.sessionId);
      setIsActive(true);
      setIsConnecting(false);
      onSessionStart(sessionData.sessionId);

      logger.info('Session started', { sessionId: sessionData.sessionId });

      onMessage({
        id: `sys-${Date.now()}`,
        role: 'system',
        content: `Session started for ${user.name}`,
        timestamp: new Date(),
      });

      // TODO: Phase 3 - OpenAI Realtime API WebRTC connection will be established here

    } catch (err) {
      logger.error('Session start error', { error: err instanceof Error ? err.message : String(err) });
      setError(err instanceof Error ? err.message : 'Unknown error');
      setIsConnecting(false);
    }
  }, [user, onSessionStart, onMessage]);

  const endSession = useCallback(() => {
    // TODO: Phase 3 - Close WebRTC connection here
    setIsActive(false);
    setIsMuted(false);
    setIsSpeaking(false);
    setSessionId(null);

    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: 'Session ended',
      timestamp: new Date(),
    });

    onSessionEnd();
  }, [onMessage, onSessionEnd]);

  const toggleMute = useCallback(() => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    // TODO: Phase 3 - Mute/unmute WebRTC audio track

    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: newMuted ? 'Microphone muted' : 'Microphone unmuted',
      timestamp: new Date(),
    });
  }, [isMuted, onMessage]);

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
        Voice Interface
      </h2>

      <div className="space-y-4">
        {/* User Info */}
        {user ? (
          <div className="rounded bg-zinc-100 p-3 dark:bg-zinc-800">
            <div className="text-sm text-zinc-500">Current User</div>
            <div className="font-medium text-zinc-900 dark:text-zinc-100">
              {user.name}
            </div>
          </div>
        ) : (
          <div className="rounded bg-yellow-100 p-3 text-sm text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
            Select a user from Cockpit to start voice session
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded bg-red-100 p-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="flex gap-2">
          {!isActive ? (
            <button
              onClick={startSession}
              disabled={isConnecting || !user}
              className="flex-1 rounded bg-green-600 py-3 text-white hover:bg-green-700 disabled:opacity-50"
            >
              {isConnecting ? 'Connecting...' : user ? 'Start Session' : 'Select User First'}
            </button>
          ) : (
            <>
              <button
                onClick={toggleMute}
                className={`flex-1 rounded py-3 text-white ${
                  isMuted
                    ? 'bg-yellow-600 hover:bg-yellow-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isMuted ? 'Unmute' : 'Mute'}
              </button>
              <button
                onClick={endSession}
                className="flex-1 rounded bg-red-600 py-3 text-white hover:bg-red-700"
              >
                End Session
              </button>
            </>
          )}
        </div>

        {/* Status */}
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <span
            className={`h-2 w-2 rounded-full ${
              isActive
                ? isSpeaking
                  ? 'bg-blue-500 animate-pulse'
                  : isMuted
                    ? 'bg-yellow-500'
                    : 'bg-green-500 animate-pulse'
                : isConnecting
                  ? 'bg-orange-500 animate-pulse'
                  : 'bg-zinc-400'
            }`}
          />
          {isConnecting
            ? 'Connecting...'
            : isActive
              ? isSpeaking
                ? 'Assistant speaking...'
                : isMuted
                  ? 'Muted'
                  : 'Listening...'
              : user
                ? 'Ready to start'
                : 'Not connected'}
        </div>
      </div>
    </div>
  );
}
