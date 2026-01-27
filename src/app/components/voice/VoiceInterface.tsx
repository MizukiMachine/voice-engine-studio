'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import Vapi from '@vapi-ai/web';
import { User, Message } from '@/app/types';
import { VoiceModeSelector, VoiceMode, VoiceModeBadge } from './VoiceModeSelector';
import { PushToTalkButton } from './PushToTalkButton';
import { createClientLogger } from '@/app/lib/logger-client';

const logger = createClientLogger('vapi-client');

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
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('1b');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const vapiRef = useRef<Vapi | null>(null);

  // Initialize VAPI instance
  useEffect(() => {
    const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
    if (publicKey && !vapiRef.current) {
      vapiRef.current = new Vapi(publicKey);

      // Set up event listeners
      vapiRef.current.on('call-start', () => {
        logger.info('VAPI call started');
        setIsActive(true);
        setIsConnecting(false);
      });

      vapiRef.current.on('call-end', () => {
        logger.info('VAPI call ended');
        setIsActive(false);
        setIsSpeaking(false);
        onSessionEnd();
      });

      vapiRef.current.on('speech-start', () => {
        setIsSpeaking(true);
      });

      vapiRef.current.on('speech-end', () => {
        setIsSpeaking(false);
      });

      vapiRef.current.on('message', (message) => {
        logger.debug('VAPI message', { type: message.type });

        // Handle different message types
        if (message.type === 'transcript') {
          const role = message.role === 'assistant' ? 'assistant' : 'user';
          if (message.transcriptType === 'final') {
            onMessage({
              id: `${role}-${Date.now()}`,
              role,
              content: message.transcript,
              timestamp: new Date(),
            });
          }
        } else if (message.type === 'function-call') {
          onMessage({
            id: `tool-${Date.now()}`,
            role: 'system',
            content: `Tool called: ${message.functionCall?.name}`,
            timestamp: new Date(),
          });
        }
      });

      vapiRef.current.on('error', (error) => {
        logger.error('VAPI error', { error: error?.message || error?.msg || JSON.stringify(error) });
        const errorMessage = error?.message || error?.msg || error?.toString?.() || 'VAPI connection error';
        setError(errorMessage);
        setIsConnecting(false);
        setIsActive(false);
      });
    }

    return () => {
      if (vapiRef.current) {
        vapiRef.current.stop();
      }
    };
  }, [onSessionEnd, onMessage]);

  const startSession = useCallback(async () => {
    if (!user) return;

    setIsConnecting(true);
    setError(null);

    try {
      // Request session with voice mode from our API
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          voiceMode,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to create session');
      }

      const sessionData = await res.json();

      // Mode 3 (qwen): Set session state for Push-to-Talk
      if (sessionData.mode === 'qwen') {
        setSessionId(sessionData.sessionId);
        setIsActive(true);
        setIsConnecting(false);
        onSessionStart(sessionData.sessionId);

        onMessage({
          id: `sys-${Date.now()}`,
          role: 'system',
          content: `Session started for ${user.name} (Mode: ${voiceMode}) - Push to Talk`,
          timestamp: new Date(),
        });
        return;
      }

      // Mode 1a/1b: Start VAPI call using assistantId + overrides from server
      if (!vapiRef.current) {
        throw new Error('VAPI not initialized');
      }

      // Client SDK creates the call via VAPI API using assistantId + system prompt overrides
      await vapiRef.current.start(sessionData.assistantId, sessionData.assistantOverrides);

      setSessionId(sessionData.sessionId);
      onSessionStart(sessionData.sessionId);

      onMessage({
        id: `sys-${Date.now()}`,
        role: 'system',
        content: `Session started for ${user.name} (Mode: ${voiceMode})`,
        timestamp: new Date(),
      });

    } catch (err) {
      logger.error('Session start error', { error: err instanceof Error ? err.message : String(err) });
      setError(err instanceof Error ? err.message : 'Unknown error');
      setIsConnecting(false);
    }
  }, [user, onSessionStart, onMessage, voiceMode]);

  const endSession = useCallback(() => {
    if (vapiRef.current) {
      vapiRef.current.stop();
    }
    setIsActive(false);
    setIsMuted(false);
    setSessionId(null);

    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: 'Session ended',
      timestamp: new Date(),
    });
  }, [onMessage]);

  // Push-to-Talk handlers for Mode 3
  const handleTalkResponse = useCallback((userTranscript: string, assistantResponse: string) => {
    onMessage({
      id: `user-${Date.now()}`,
      role: 'user',
      content: userTranscript,
      timestamp: new Date(),
    });

    onMessage({
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: assistantResponse,
      timestamp: new Date(),
    });
  }, [onMessage]);

  const handleTalkStart = useCallback(() => {
    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: 'Recording started...',
      timestamp: new Date(),
    });
  }, [onMessage]);

  const handleTalkEnd = useCallback(() => {
    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: 'Recording finished',
      timestamp: new Date(),
    });
  }, [onMessage]);

  const toggleMute = useCallback(() => {
    if (vapiRef.current) {
      const newMuted = !isMuted;
      vapiRef.current.setMuted(newMuted);
      setIsMuted(newMuted);

      onMessage({
        id: `sys-${Date.now()}`,
        role: 'system',
        content: newMuted ? 'Microphone muted' : 'Microphone unmuted',
        timestamp: new Date(),
      });
    }
  }, [isMuted, onMessage]);

  const handleModeChange = useCallback((mode: VoiceMode) => {
    if (isActive) {
      // Don't allow mode change during active session
      setError('Please end the current session before changing mode');
      return;
    }
    setVoiceMode(mode);
    onMessage({
      id: `sys-${Date.now()}`,
      role: 'system',
      content: `Voice mode changed to ${mode}`,
      timestamp: new Date(),
    });
  }, [isActive, onMessage]);

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
        Voice Interface
      </h2>

      <div className="space-y-4">
        {/* Voice Mode Selector - Always visible */}
        <div className="rounded bg-zinc-50 p-3 dark:bg-zinc-800/50">
          <VoiceModeSelector
            currentMode={voiceMode}
            onModeChange={handleModeChange}
            showDescription={false}
            className="mb-2"
          />
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Current: <VoiceModeBadge mode={voiceMode} />
          </div>
        </div>

        {/* User Info - Only show when user is selected */}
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
          ) : voiceMode === 'qwen' ? (
            <>
              <PushToTalkButton
                sessionId={sessionId}
                disabled={false}
                onTalkResponse={handleTalkResponse}
                onStart={handleTalkStart}
                onEnd={handleTalkEnd}
              />
              <button
                onClick={endSession}
                className="flex-1 rounded bg-red-600 py-3 text-white hover:bg-red-700"
              >
                End Session
              </button>
            </>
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
