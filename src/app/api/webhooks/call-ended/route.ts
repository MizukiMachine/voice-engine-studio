import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';

/**
 * VAPI Webhook payload for call-ended event
 */
interface VapiCallEndedPayload {
  type: 'call-ended';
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
 * POST /api/webhooks/call-ended
 * Receives VAPI webhook when a call ends
 * Extracts facts from transcript and saves to database
 */
export async function POST(request: NextRequest) {
  try {
    const payload: VapiCallEndedPayload = await request.json();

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
      console.warn('Webhook received without userId in metadata:', call.id);
      return NextResponse.json(
        { success: true, message: 'Skipped: no userId in metadata' }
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
      console.error('Edge Function error:', response.status, errorText);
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
    console.error('Webhook processing error:', error);
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to process webhook'),
      { status: 500 }
    );
  }
}
