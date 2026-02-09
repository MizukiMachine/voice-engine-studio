import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';
import {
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

/**
 * Notification types for simulation
 */
type NotificationType = 'message' | 'calendar' | 'reminder' | 'alert' | 'custom';

/**
 * POST /api/simulate/notification
 * Simulate a notification with TTS generation
 *
 * Issue: #37 - Notification Simulator API Enhancement
 *
 * Features:
 * - User settings support (TTS enabled/disabled, max length, title/body inclusion)
 * - Text cleaning (emoji, URL removal, whitespace compression)
 * - TTS generation using OpenAI TTS API
 * - Proper response format with skip handling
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
    } = body;

    // Validate request
    if (!content) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'content is required'),
        { status: 400 }
      );
    }

    const notificationType: NotificationType = type || 'custom';

    // Get user settings if userId provided
    let userSettings;
    if (userId) {
      try {
        userSettings = await getUserSettings(userId);
      } catch (error) {
        // Fail-open: continue with defaults if settings fetch fails
        console.error('Failed to fetch user settings, using defaults:', error);
      }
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
      logRequestError('/api/simulate/notification', 'TTS', ttsError instanceof Error ? ttsError : { message: String(ttsError) });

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

    // Add TTS audio to queue (Issue #42 - TTS notification fix)
    // Uses new server-side TTS approach instead of WebRTC message injection
    if (userId && audioBase64) {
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
        console.log('[DEBUG] TTS audio queued:', ttsId, 'for userId:', userId);
      } catch (error) {
        console.error('Failed to add TTS to queue:', error);
        // Continue without failing the request
      }
    } else if (userId && !audioBase64) {
      console.log('[DEBUG] No audio generated, skipping TTS queue');
    } else {
      console.log('[DEBUG] No userId provided, skipping TTS queue');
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

    return NextResponse.json(response);
  } catch (error) {
    logRequestError('/api/simulate/notification', 'POST', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to simulate notification'),
      { status: 500 }
    );
  }
}
