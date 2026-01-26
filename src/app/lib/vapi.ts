/**
 * VAPI Client Utility
 * Handles communication with VAPI.ai API for voice AI sessions
 */

const VAPI_API_URL = 'https://api.vapi.ai';

/**
 * VAPI Session Token Response
 */
export interface VapiTokenResponse {
  token: string;
  sessionId: string;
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
 * Get VAPI configuration for web calls (uses public key)
 */
function getVapiWebConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
  const assistantId = process.env.VAPI_ASSISTANT_ID;

  if (!publicKey) {
    throw new VapiError('NEXT_PUBLIC_VAPI_PUBLIC_KEY is not configured', 500);
  }
  if (!assistantId) {
    throw new VapiError('VAPI_ASSISTANT_ID is not configured', 500);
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
 */
export async function createVapiSession(
  systemPrompt: string,
  metadata?: Record<string, string>
): Promise<VapiTokenResponse> {
  const { publicKey, assistantId } = getVapiWebConfig();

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
          model: 'gpt-5.2',
          messages: [
            {
              role: 'system',
              content: systemPrompt,
            },
          ],
        },
      },
      metadata: metadata || {},
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('VAPI API Error:', response.status, errorText);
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
    console.error('VAPI Speak Error:', response.status, errorText);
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
    console.error('VAPI End Session Error:', response.status, errorText);
    throw new VapiError(
      `Failed to end session: ${response.status}`,
      502
    );
  }
}
