import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidUUID } from '@/app/lib/validation';
import { logWarn, logError, logRequestError, getTraceId } from '@/app/lib/logger';

/**
 * VAPI Webhook payload for call-ended event
 */
interface VapiCallEndedPayload {
  type: string;
  call: {
    id: string;
    status: string;
    transcript?: string;
    messages?: Array<{
      role: 'user' | 'assistant' | 'system';
      content: string;
    }>;
    metadata?: {
      userId?: string;
      userName?: string;
    };
  };
}

/**
 * Verify VAPI webhook signature
 */
function verifyWebhookSignature(
  body: string,
  signature: string | null,
  secret: string | undefined
): boolean {
  // Skip verification if secret is not configured (development mode)
  if (!secret) {
    logWarn('VAPI_WEBHOOK_SECRET not configured - skipping signature verification', { service: 'webhook' });
    return true;
  }

  if (!signature) {
    return false;
  }

  const expectedSignature = createHmac('sha256', secret)
    .update(body)
    .digest('hex');

  // Timing-safe comparison
  if (signature.length !== expectedSignature.length) {
    return false;
  }

  let mismatch = 0;
  for (let i = 0; i < signature.length; i++) {
    mismatch |= signature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * POST /api/webhooks/call-ended
 * Receives VAPI webhook when a call ends
 * Extracts facts from transcript and saves to database
 */
export async function POST(request: NextRequest) {
  try {
    // Get raw body for signature verification
    const rawBody = await request.text();

    // Verify webhook signature
    const signature = request.headers.get('x-vapi-signature');
    const webhookSecret = process.env.VAPI_WEBHOOK_SECRET;

    if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
      logWarn('Webhook signature verification failed', { service: 'webhook' });
      return NextResponse.json(
        createErrorResponse(ErrorCodes.UNAUTHORIZED, 'Invalid webhook signature'),
        { status: 401 }
      );
    }

    // Parse JSON after signature verification
    let payload: VapiCallEndedPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'Invalid JSON body'),
        { status: 400 }
      );
    }

    // Validate webhook type
    if (payload.type !== 'call-ended') {
      return NextResponse.json(
        { success: true, message: 'Ignored: not a call-ended event' }
      );
    }

    const { call } = payload;
    const userId = call.metadata?.userId;

    // Skip if no userId in metadata
    if (!userId) {
      logWarn('Webhook received without userId in metadata', { service: 'webhook', callId: call.id });
      return NextResponse.json(
        { success: true, message: 'Skipped: no userId in metadata' }
      );
    }

    // Validate userId format
    if (!isValidUUID(userId)) {
      logWarn('Webhook received with invalid userId format', { service: 'webhook', userId });
      return NextResponse.json(
        { success: true, message: 'Skipped: invalid userId format' }
      );
    }

    // Build transcript from messages or use existing transcript
    let transcript = call.transcript;
    if (!transcript && call.messages) {
      transcript = call.messages
        .filter((m) => m.role !== 'system')
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
        .join('\n');
    }

    // Skip if no transcript
    if (!transcript || transcript.trim().length === 0) {
      return NextResponse.json(
        { success: true, message: 'Skipped: empty transcript' }
      );
    }

    // Call Supabase Edge Function to extract facts
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase URL not configured'),
        { status: 500 }
      );
    }

    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseAnonKey) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase anon key not configured'),
        { status: 500 }
      );
    }

    const edgeFunctionUrl = `${supabaseUrl}/functions/v1/extract-facts`;
    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userId,
        transcript,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logError('Edge Function error', { message: `${response.status}: ${errorText}` }, { service: 'webhook', statusCode: response.status });
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to extract facts'),
        { status: 502 }
      );
    }

    const result = await response.json();

    return NextResponse.json({
      success: true,
      callId: call.id,
      factsExtracted: result.factsExtracted || 0,
    });
  } catch (error) {
    logRequestError('/api/webhooks/call-ended', 'POST', error instanceof Error ? error : { message: String(error) });
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to process webhook'),
      { status: 500 }
    );
  }
}
