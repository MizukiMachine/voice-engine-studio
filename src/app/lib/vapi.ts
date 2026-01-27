/**
 * VAPI Client Utility
 * Handles communication with VAPI.ai API for voice AI sessions
 */

import { createServiceLogger } from '@/app/lib/logger';

const logger = createServiceLogger('vapi');
const VAPI_API_URL = 'https://api.vapi.ai';

/**
 * Voice modes supported by the system
 */
export type VoiceMode = '1a' | '1b' | 'qwen';

/**
 * VAPI Session Token Response
 */
export interface VapiTokenResponse {
  token: string;
  sessionId: string;
}

/**
 * Assistant overrides for client-side VAPI SDK start()
 */
export interface AssistantOverrides {
  model?: {
    provider: string;
    model: string;
    messages?: Array<{ role: string; content: string }>;
  };
  metadata?: Record<string, string>;
}

/**
 * VAPI Error
 */
export class VapiError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500
  ) {
    super(message);
    this.name = 'VapiError';
  }
}

/**
 * Check if VAPI is configured
 */
export function isVapiConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
  const assistantId = process.env.VAPI_ASSISTANT_ID;
  return !!(publicKey && assistantId);
}

/**
 * Get the appropriate Assistant ID for a given voice mode
 *
 * This function maps voice modes to their corresponding VAPI Assistant IDs.
 * Each mode uses a different assistant with specific TTS configuration.
 *
 * @param mode - The voice mode to use
 * @returns The VAPI Assistant ID for the mode
 * @throws VapiError if the required assistant ID is not configured
 */
export function getAssistantIdForMode(mode: VoiceMode): string {
  const assistantIdMap: Record<VoiceMode, string> = {
    '1a': process.env.VAPI_ASSISTANT_ID_1A || process.env.VAPI_ASSISTANT_ID || '',
    '1b': process.env.VAPI_ASSISTANT_ID_1B || process.env.VAPI_ASSISTANT_ID_NATIVE || process.env.VAPI_ASSISTANT_ID || '',
    'qwen': process.env.VAPI_ASSISTANT_ID_QWEN || '',
  };

  const assistantId = assistantIdMap[mode];

  if (!assistantId) {
    throw new VapiError(
      `VAPI_ASSISTANT_ID_${mode.toUpperCase()} is not configured for mode: ${mode}`,
      500
    );
  }

  return assistantId;
}

/**
 * Get VAPI configuration for web calls (uses public key)
 * @param mode - The voice mode to use (determines which assistant ID to use)
 */
function getVapiWebConfig(mode: VoiceMode = '1b') {
  const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
  const assistantId = getAssistantIdForMode(mode);

  if (!publicKey) {
    throw new VapiError('NEXT_PUBLIC_VAPI_PUBLIC_KEY is not configured', 500);
  }
  return { publicKey, assistantId };
}

/**
 * Get VAPI private key for server operations
 */
function getVapiPrivateKey(): string {
  const privateKey = process.env.VAPI_PRIVATE_KEY;
  if (!privateKey) {
    throw new VapiError('VAPI_PRIVATE_KEY is not configured', 500);
  }
  return privateKey;
}

/**
 * Create a VAPI session with custom system prompt
 * Returns a token that the client can use to connect
 * Note: Uses PUBLIC key for /call/web endpoint
 *
 * @param systemPrompt - Custom system prompt for the assistant
 * @param mode - Voice mode to use (determines which assistant is used)
 * @param metadata - Optional metadata to attach to the session
 */
export async function createVapiSession(
  systemPrompt: string,
  mode: VoiceMode = '1b',
  metadata?: Record<string, string>
): Promise<VapiTokenResponse> {
  const { publicKey, assistantId } = getVapiWebConfig(mode);

  // Create a call with the assistant
  // The system prompt override is passed as part of the assistant overrides
  const response = await fetch(`${VAPI_API_URL}/call/web`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${publicKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      assistantId: assistantId,
      assistantOverrides: {
        model: {
          provider: 'openai',
          model: 'gpt-5.1',
          messages: [
            {
              role: 'system',
              content: systemPrompt,
            },
          ],
        },
      },
      metadata: {
        ...metadata,
        voiceMode: mode,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    logger.error('VAPI API Error', { message: `${response.status}: ${errorText}` }, { statusCode: response.status });
    throw new VapiError(
      `VAPI API error: ${response.status} - ${errorText}`,
      502
    );
  }

  const data = await response.json();

  // VAPI returns the web call details including the token
  return {
    token: data.webCallUrl || data.token,
    sessionId: data.id,
  };
}

/**
 * Send a message to an active VAPI session
 * Used for injecting context (location, notifications, etc.)
 * Note: Uses PRIVATE key for server operations
 */
export async function sendMessageToSession(
  sessionId: string,
  message: string
): Promise<void> {
  const privateKey = getVapiPrivateKey();

  const response = await fetch(`${VAPI_API_URL}/call/${sessionId}/speak`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${privateKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: message,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    logger.error('VAPI Speak Error', { message: `${response.status}: ${errorText}` }, { statusCode: response.status, sessionId });
    throw new VapiError(
      `Failed to send message to session: ${response.status}`,
      502
    );
  }
}

/**
 * End a VAPI session
 * Note: Uses PRIVATE key for server operations
 */
export async function endVapiSession(sessionId: string): Promise<void> {
  const privateKey = getVapiPrivateKey();

  const response = await fetch(`${VAPI_API_URL}/call/${sessionId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${privateKey}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    const errorText = await response.text();
    logger.error('VAPI End Session Error', { message: `${response.status}: ${errorText}` }, { statusCode: response.status, sessionId });
    throw new VapiError(
      `Failed to end session: ${response.status}`,
      502
    );
  }
}
