'use client';

import { useState, useRef, useCallback } from 'react';

interface PushToTalkButtonProps {
  sessionId: string | null;
  disabled: boolean;
  onTalkResponse: (userTranscript: string, assistantResponse: string) => void;
  onStart: () => void;
  onEnd: () => void;
}

export function PushToTalkButton({
  sessionId,
  disabled,
  onTalkResponse,
  onStart,
  onEnd,
}: PushToTalkButtonProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mimeTypeRef = useRef<string>('');
  const audioChunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Start recording
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Determine supported MIME type (prefer webm, fallback to mp4, then default)
      let mimeType = 'audio/webm;codecs=opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'audio/mp4';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = ''; // Use browser default
        }
      }

      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      mimeTypeRef.current = mediaRecorder.mimeType || 'audio/webm';
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      await mediaRecorder.start();
      setIsRecording(true);
      onStart();

    } catch (err) {
      console.error('Failed to start recording:', err);
      alert('Failed to access microphone. Please allow microphone access.');
    }
  }, [onStart]);

  // Stop recording and process
  const stopRecording = useCallback(async () => {
    if (!mediaRecorderRef.current) return;

    setIsRecording(false);
    setIsProcessing(true);

    try {
      mediaRecorderRef.current.stop();
      await new Promise<void>((resolve) => {
        mediaRecorderRef.current!.onstop = () => resolve();
      });

      // Create audio blob and convert to base64
      const audioBlob = new Blob(audioChunksRef.current, { type: mimeTypeRef.current });
      const arrayBuffer = await audioBlob.arrayBuffer();
      const base64Audio = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));

      // Send to /api/voice/talk
      if (!sessionId) {
        throw new Error('No active session');
      }

      const response = await fetch('/api/voice/talk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          audio: base64Audio,
          mimeType: mimeTypeRef.current,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || 'Failed to process audio');
      }

      const data = await response.json();

      // Play response audio
      const audioData = base64ToArrayBuffer(data.audio);
      const responseAudioBlob = new Blob([audioData], { type: 'audio/wav' });
      const audioUrl = URL.createObjectURL(responseAudioBlob);

      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        audioRef.current.onended = () => {
          URL.revokeObjectURL(audioUrl);
          setIsPlaying(false);
          onEnd();
        };

        setIsPlaying(true);
        audioRef.current.play();
      }

      // Report transcripts
      onTalkResponse(data.userTranscript, data.assistantResponse);

    } catch (err) {
      console.error('Failed to process audio:', err);
      alert('Failed to process audio. Please try again.');
    } finally {
      setIsProcessing(false);

      // Stop all tracks
      if (mediaRecorderRef.current) {
        const stream = mediaRecorderRef.current.stream;
        stream.getTracks().forEach((track) => track.stop());
      }
      mediaRecorderRef.current = null;
    }
  }, [sessionId, onTalkResponse, onEnd]);

  // Convert base64 to ArrayBuffer
  function base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  // Handle mouse/touch events
  const handlePointerDown = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!disabled && !isRecording && !isProcessing) {
      startRecording();
    }
  }, [disabled, isRecording, isProcessing, startRecording]);

  const handlePointerUp = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (isRecording) {
      stopRecording();
    }
  }, [isRecording, stopRecording]);

  const handlePointerLeave = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (isRecording) {
      stopRecording();
    }
  }, [isRecording, stopRecording]);

  return (
    <button
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className={`w-full py-8 rounded-lg text-white font-semibold transition-all ${
        disabled
          ? 'bg-gray-400 cursor-not-allowed'
          : isRecording
            ? 'bg-red-600 cursor-grabbing active:scale-95'
            : isProcessing
              ? 'bg-yellow-500 cursor-wait'
              : isPlaying
                ? 'bg-purple-500'
                : 'bg-purple-600 hover:bg-purple-700 active:scale-98'
      }`}
    >
      {isRecording ? (
        <span className="flex items-center justify-center gap-2">
          <span className="animate-pulse">🎤 Recording... (Release to send)</span>
        </span>
      ) : isProcessing ? (
        <span className="flex items-center justify-center gap-2">
          <span className="animate-spin">⏳ Processing...</span>
        </span>
      ) : isPlaying ? (
        <span className="flex items-center justify-center gap-2">
          <span>🔊 Playing...</span>
        </span>
      ) : (
        <span className="flex items-center justify-center gap-2">
          <span>🎤 Push to Talk</span>
          <span className="text-xs opacity-75">(Hold to record)</span>
        </span>
      )}

      <audio ref={audioRef} className="hidden" />
    </button>
  );
}
