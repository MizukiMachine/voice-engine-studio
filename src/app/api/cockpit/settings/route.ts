import { NextRequest, NextResponse } from 'next/server';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { logRequestError } from '@/app/lib/logger';
import {
  getUserSettings,
  updateUserSettings,
  getUserProfile,
} from '@/app/lib/supabase';
import type { UserSettings } from '@/app/types/index';

/**
 * Validate notification settings
 */
function validateNotificationSettings(settings: Record<string, unknown>): boolean {
  if (settings.enabled !== undefined && typeof settings.enabled !== 'boolean') {
    return false;
  }
  if (settings.maxLength !== undefined && (typeof settings.maxLength !== 'number' || settings.maxLength < 1 || settings.maxLength > 1000)) {
    return false;
  }
  if (settings.includeTitle !== undefined && typeof settings.includeTitle !== 'boolean') {
    return false;
  }
  if (settings.includeBody !== undefined && typeof settings.includeBody !== 'boolean') {
    return false;
  }
  return true;
}

/**
 * Validate location settings
 */
function validateLocationSettings(settings: Record<string, unknown>): boolean {
  if (settings.coolTime !== undefined && (typeof settings.coolTime !== 'number' || settings.coolTime < 0)) {
    return false;
  }
  if (settings.searchRadius !== undefined && (typeof settings.searchRadius !== 'number' || settings.searchRadius < 1 || settings.searchRadius > 10000)) {
    return false;
  }
  return true;
}

/**
 * GET /api/cockpit/settings?userId={uuid}
 * Get user settings
 *
 * Issue: #39 - Settings Management API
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

    // Verify user exists
    const user = await getUserProfile(userId);
    if (!user) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.USER_NOT_FOUND, 'User not found'),
        { status: 404 }
      );
    }

    // Get user settings
    const settings = await getUserSettings(userId);

    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error) {
    logRequestError('/api/cockpit/settings', 'GET', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to get user settings'),
      { status: 500 }
    );
  }
}

/**
 * PUT /api/cockpit/settings
 * Update user settings
 *
 * Issue: #39 - Settings Management API
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, notification, location } = body as {
      userId?: string;
      notification?: Record<string, unknown>;
      location?: Record<string, unknown>;
    };

    if (!userId) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId is required'),
        { status: 400 }
      );
    }

    // Verify user exists
    const user = await getUserProfile(userId);
    if (!user) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.USER_NOT_FOUND, 'User not found'),
        { status: 404 }
      );
    }

    // Validate notification settings if provided
    if (notification) {
      if (!validateNotificationSettings(notification)) {
        return NextResponse.json(
          createErrorResponse(ErrorCodes.INVALID_REQUEST, 'Invalid notification settings'),
          { status: 400 }
        );
      }
    }

    // Validate location settings if provided
    if (location) {
      if (!validateLocationSettings(location)) {
        return NextResponse.json(
          createErrorResponse(ErrorCodes.INVALID_REQUEST, 'Invalid location settings'),
          { status: 400 }
        );
      }
    }

    // Update settings
    const updateData: Partial<UserSettings> = {};
    if (notification) {
      updateData.notification = {
        enabled: notification.enabled as boolean,
        maxLength: notification.maxLength as number,
        includeTitle: notification.includeTitle as boolean,
        includeBody: notification.includeBody as boolean,
      };
    }
    if (location) {
      updateData.location = {
        coolTime: location.coolTime as number,
        searchRadius: location.searchRadius as number,
      };
    }

    await updateUserSettings(userId, updateData);

    return NextResponse.json({
      success: true,
      message: 'Settings updated',
    });
  } catch (error) {
    logRequestError('/api/cockpit/settings', 'PUT', error instanceof Error ? error : { message: String(error) });

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to update user settings'),
      { status: 500 }
    );
  }
}
