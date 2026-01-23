'use client';

import { useState, useCallback } from 'react';
import { User, Message } from '@/app/types';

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

      const data = await res.json();
      setSessionId(data.sessionId);
      setIsActive(true);
      onSessionStart(data.sessionId);

      // Add system message
      onMessage({
        id: `sys-${Date.now()}`,
        role: 'system',
        content: `Session started for ${user.name}`,
        timestamp: new Date(),
      });

      // Note: In production, you would connect to VAPI here using data.token
      // For this PoC, we're simulating the connection

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsConnecting(false);
    }
  }, [user, onSessionStart, onMessage]);

  const endSession = useCallback(() => {
    setIsActive(false);
    setIsMuted(false);
    onSessionEnd();

    if (sessionId) {
      onMessage({
        id: `sys-${Date.now()}`,
        role: 'system',
        content: 'Session ended',
        timestamp: new Date(),
      });
    }

    setSessionId(null);
  }, [sessionId, onSessionEnd, onMessage]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: isMuted ? 'Microphone unmuted' : 'Microphone muted',
      timestamp: new Date(),
    });
  }, [isMuted, onMessage]);

  // Simulate receiving a message (for demo purposes)
  const simulateAssistantMessage = useCallback(() => {
    onMessage({
      id: `ast-${Date.now()}`,
      role: 'assistant',
      content: 'こんにちは！何かお手伝いできることはありますか？',
      timestamp: new Date(),
    });
  }, [onMessage]);

  const simulateUserMessage = useCallback(() => {
    onMessage({
      id: `usr-${Date.now()}`,
      role: 'user',
      content: '今日の予定を教えて',
      timestamp: new Date(),
    });
  }, [onMessage]);

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
        Voice Interface
      </h2>

      {!user ? (
        <div className="rounded bg-yellow-100 p-3 text-sm text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">
          Select a user from Cockpit to start
        </div>
      ) : (
        <div className="space-y-4">
          {/* User Info */}
          <div className="rounded bg-zinc-100 p-3 dark:bg-zinc-800">
            <div className="text-sm text-zinc-500">Current User</div>
            <div className="font-medium text-zinc-900 dark:text-zinc-100">
              {user.name}
            </div>
          </div>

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
                disabled={isConnecting}
                className="flex-1 rounded bg-green-600 py-3 text-white hover:bg-green-700 disabled:opacity-50"
              >
                {isConnecting ? 'Connecting...' : 'Start Session'}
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

          {/* Demo Controls */}
          {isActive && (
            <div className="border-t border-zinc-200 pt-4 dark:border-zinc-700">
              <div className="mb-2 text-xs text-zinc-500">Demo Controls</div>
              <div className="flex gap-2">
                <button
                  onClick={simulateUserMessage}
                  className="flex-1 rounded border border-blue-600 py-2 text-sm text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                >
                  + User Msg
                </button>
                <button
                  onClick={simulateAssistantMessage}
                  className="flex-1 rounded border border-zinc-600 py-2 text-sm text-zinc-600 hover:bg-zinc-50 dark:border-zinc-500 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  + Assistant Msg
                </button>
              </div>
            </div>
          )}

          {/* Status */}
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <span
              className={`h-2 w-2 rounded-full ${
                isActive
                  ? isMuted
                    ? 'bg-yellow-500'
                    : 'bg-green-500 animate-pulse'
                  : 'bg-zinc-400'
              }`}
            />
            {isActive
              ? isMuted
                ? 'Muted'
                : 'Listening...'
              : 'Not connected'}
          </div>
        </div>
      )}
    </div>
  );
}
