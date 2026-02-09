import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';
import { getPendingMessages, clearPendingMessages } from '@/app/lib/session-injection';

/**
 * GET /api/cockpit/pending-messages?userId={uuid}
 * Get pending messages for a user
 *
 * Issue: #42 - Session Context Injection for Real-time Notifications
 *
 * This endpoint is polled by the client to check for pending messages
 * that should be injected into the active WebRTC session.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId is required'),
        { status: 400 }
      );
    }

    const messages = getPendingMessages(userId);
    console.log('[DEBUG] Pending messages for userId:', userId, 'count:', messages.length);

    return NextResponse.json({
      success: true,
      messages,
    });
  } catch (error) {
    logRequestError('/api/cockpit/pending-messages', 'GET', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to get pending messages'),
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/cockpit/pending-messages?userId={uuid}&messageId={id}
 * Clear a specific pending message
 *
 * Issue: #42 - Session Context Injection for Real-time Notifications
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const messageId = searchParams.get('messageId');

    if (!userId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId is required'),
        { status: 400 }
      );
    }

    // If no messageId provided, clear all messages for the user
    if (!messageId) {
      clearPendingMessages(userId);
    } else {
      // TODO: Implement clearing specific message
      // For now, clear all as a simple implementation
      clearPendingMessages(userId);
    }

    return NextResponse.json({
      success: true,
      message: 'Messages cleared',
    });
  } catch (error) {
    logRequestError('/api/cockpit/pending-messages', 'DELETE', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to clear pending messages'),
      { status: 500 }
    );
  }
}
