import { NextRequest, NextResponse } from 'next/server';
import { saveUserMemory, isSupabaseConfigured } from '@/app/lib/supabase';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';

/**
 * VAPI Tool Request for memo_action
 */
interface MemoToolRequest {
  message: {
    toolCallList: Array<{
      id: string;
      function: {
        name: string;
        arguments: {
          content: string;
          userId?: string;
        };
      };
    }>;
    call?: {
      metadata?: {
        userId?: string;
      };
    };
  };
}

/**
 * POST /api/tools/memo
 * VAPI Server Tool: Save a memo/fact for the user
 */
export async function POST(request: NextRequest) {
  try {
    const body: MemoToolRequest = await request.json();

    // Extract tool call from VAPI format
    const toolCall = body.message?.toolCallList?.[0];
    if (!toolCall) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'No tool call found'),
        { status: 400 }
      );
    }

    const { content } = toolCall.function.arguments;
    // Get userId from tool arguments or call metadata
    const userId = toolCall.function.arguments.userId || body.message?.call?.metadata?.userId;

    // Validate required fields
    if (!content) {
      return NextResponse.json({
        results: [{
          toolCallId: toolCall.id,
          result: JSON.stringify({ success: false, error: 'content is required' }),
        }],
      });
    }

    if (!userId) {
      return NextResponse.json({
        results: [{
          toolCallId: toolCall.id,
          result: JSON.stringify({ success: false, error: 'userId is required' }),
        }],
      });
    }

    // Check if Supabase is configured
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase is not configured'),
        { status: 500 }
      );
    }

    // Save the memo
    const memory = await saveUserMemory(userId, content, 'explicit');

    // Return VAPI tool response format
    return NextResponse.json({
      results: [{
        toolCallId: toolCall.id,
        result: JSON.stringify({
          success: true,
          message: 'メモを保存しました',
          memoryId: memory.id,
        }),
      }],
    });
  } catch (error) {
    console.error('Memo tool error:', error);
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to save memo'),
      { status: 500 }
    );
  }
}
