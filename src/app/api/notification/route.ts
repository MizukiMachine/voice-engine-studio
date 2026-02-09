import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';
import {
  getUserProfile,
  getUserSettings,
} from '@/app/lib/supabase';
import { addTTSQueue } from '@/app/lib/tts-queue';
import {
  cleanNotificationText,
  truncateAtWordBoundary,
  buildTTSText,
} from '@/app/lib/text-processing';
import {
  generateNotificationTTS,
} from '@/app/lib/tts';
import type { NotificationSimulatorResponse } from '@/app/types/index';

// In-memory queue is process-local, so this route must run on the Node.js runtime
// to share memory with the TTS audio retrieval endpoint.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Notification types for production iOS clients
 */
type NotificationType = 'message' | 'calendar' | 'reminder' | 'alert' | 'custom';

/**
 * Request body for production notification endpoint
 */
interface NotificationRequest {
  userId: string;
  type?: NotificationType;
  title?: string;
  content: string;
  appName?: string;
}

/**
 * POST /api/notification
 * Production endpoint for iOS clients to submit push notifications for TTS playback
 *
 * Features:
 * - Requires valid userId (authenticated user)
 * - User settings support (TTS enabled/disabled, max length, title/body inclusion)
 * - Text cleaning (emoji, URL removal, whitespace compression)
 * - TTS generation using OpenAI TTS API
 * - TTS queue integration for client polling
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      userId,
      type,
      title,
      content,
      appName
    } = body as NotificationRequest;

    // Validate required fields
    if (!userId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId is required'),
        { status: 400 }
      );
    }

    if (!content) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'content is required'),
        { status: 400 }
      );
    }

    // Verify user exists (basic authentication)
    let userProfile;
    try {
      userProfile = await getUserProfile(userId);
    } catch (error) {
      console.error('[Notification] Failed to verify user:', error);
      return NextResponse.json(
        createErrorResponse(ErrorCodes.UNAUTHORIZED, 'Invalid userId'),
        { status: 401 }
      );
    }

    if (!userProfile) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.UNAUTHORIZED, 'User not found'),
        { status: 401 }
      );
    }

    console.log('[Notification] Processing notification for user:', userProfile.name, `(${userId})`);

    const notificationType: NotificationType = type || 'custom';

    // Get user settings
    let userSettings;
    try {
      userSettings = await getUserSettings(userId);
    } catch (error) {
      // Fail-open: continue with defaults if settings fetch fails
      console.error('[Notification] Failed to fetch user settings, using defaults:', error);
    }

    // Use user settings or defaults
    const ttsEnabled = userSettings?.notification.enabled ?? true;
    const maxLength = userSettings?.notification.maxLength ?? 200;
    const includeTitle = userSettings?.notification.includeTitle ?? true;
    const includeBody = userSettings?.notification.includeBody ?? true;

    // Check if TTS is disabled
    if (!ttsEnabled) {
      const response: NotificationSimulatorResponse = {
        success: true,
        skipped: true,
        reason: 'Notification TTS is disabled',
        notification: {
          type: notificationType,
          title,
          content,
          appName,
        },
      };
      return NextResponse.json(response);
    }

    // Clean the notification text
    const cleanedContent = cleanNotificationText(content);

    // Build TTS text based on user settings
    let ttsText = buildTTSText(
      notificationType,
      appName,
      title,
      cleanedContent,
      includeTitle,
      includeBody
    );

    // Apply max length limit (with word boundary truncation)
    if (ttsText.length > maxLength) {
      ttsText = truncateAtWordBoundary(ttsText, maxLength);
    }

    // Generate TTS audio
    let audioBase64: string | undefined;
    try {
      audioBase64 = await generateNotificationTTS(ttsText);
    } catch (ttsError) {
      logRequestError('/api/notification', 'TTS', ttsError instanceof Error ? ttsError : { message: String(ttsError) });

      // Return error response but still indicate success
      return NextResponse.json({
        success: true,
        skipped: false,
        notification: {
          type: notificationType,
          title,
          content: cleanedContent,
          appName,
        },
        tts: {
          text: ttsText,
          error: 'Failed to generate TTS audio',
        },
      });
    }

    // Add TTS audio to queue for client polling
    if (audioBase64) {
      try {
        const ttsId = `tts-${Date.now()}`;
        addTTSQueue({
          id: ttsId,
          userId: userId,
          type: 'notification',
          audioBase64: audioBase64,
          text: ttsText,
          metadata: {
            notificationType: notificationType,
            title: title,
            appName: appName,
          },
          createdAt: Date.now(),
          expiresAt: Date.now() + (5 * 60 * 1000), // 5 minutes
        });
        console.log('[Notification] TTS audio queued:', ttsId, 'for userId:', userId);
      } catch (error) {
        console.error('[Notification] Failed to add TTS to queue:', error);
        // Continue without failing the request
      }
    } else {
      console.log('[Notification] No audio generated, skipping TTS queue');
    }

    const response: NotificationSimulatorResponse = {
      success: true,
      skipped: false,
      notification: {
        type: notificationType,
        title,
        content: cleanedContent,
        appName,
      },
      tts: {
        text: ttsText,
        audio: audioBase64,
      },
    };

    console.log('[Notification] Notification processed successfully for userId:', userId);
    return NextResponse.json(response);
  } catch (error) {
    logRequestError('/api/notification', 'POST', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to process notification'),
      { status: 500 }
    );
  }
}
