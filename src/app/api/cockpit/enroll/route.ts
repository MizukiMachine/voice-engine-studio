import { NextRequest, NextResponse } from 'next/server';
import { createUserProfile, isSupabaseConfigured } from '@/app/lib/supabase';
import { ErrorCodes, createErrorResponse } from '@/app/lib/errors';

/**
 * POST /api/cockpit/enroll
 * Create a new user profile
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, voiceProfileBlob } = body;

    if (!name) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'name is required'),
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase is not configured'),
        { status: 500 }
      );
    }

    const profile = await createUserProfile(name, voiceProfileBlob);

    return NextResponse.json({
      success: true,
      userId: profile.id,
    });
  } catch (error) {
    console.error('Enroll error:', error);
    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to create user'),
      { status: 500 }
    );
  }
}
