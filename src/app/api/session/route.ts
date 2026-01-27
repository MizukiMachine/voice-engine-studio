import { NextRequest, NextResponse } from 'next/server';
import {
  getUserProfile,
  getUserMemorySlots,
  isSupabaseConfigured,
  UserProfile,
  UserMemorySlot,
} from '@/app/lib/supabase';
import { createVapiSession, isVapiConfigured, VapiError, VoiceMode } from '@/app/lib/vapi';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidUUID } from '@/app/lib/validation';

/**
 * POST /api/session
 * Create a new voice session with VAPI
 * Injects user memories into the system prompt
 *
 * Request body:
 * {
 *   "userId": string,        // Required: User UUID
 *   "voiceMode": "1a" | "1b" | "qwen"  // Optional: default "1b"
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { userId, voiceMode = '1b' as VoiceMode } = body;

    // Validate voice mode
    const validModes: VoiceMode[] = ['1a', '1b', 'qwen'];
    if (!validModes.includes(voiceMode)) {
      return NextResponse.json(
        createErrorResponse(
          ErrorCodes.INVALID_REQUEST,
          `voiceMode must be one of: ${validModes.join(', ')}`
        ),
        { status: 400 }
      );
    }

    // Validate request
    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId must be a valid UUID'),
        { status: 400 }
      );
    }

    // Check if Supabase is configured
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase is not configured'),
        { status: 500 }
      );
    }

    // Check if VAPI is configured
    if (!isVapiConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.VAPI_ERROR, 'VAPI is not configured'),
        { status: 500 }
      );
    }

    // Get user profile from Supabase
    const profile = await getUserProfile(userId);
    if (!profile) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.USER_NOT_FOUND, 'User not found'),
        { status: 404 }
      );
    }

    // Get user memory slots (fixed 10 slots - REQUIREMENTS_v3)
    const memorySlots = await getUserMemorySlots(userId);

    // Build system prompt with user context
    const systemPrompt = buildSystemPrompt(profile, memorySlots);

    // Create VAPI session with the specified voice mode
    const { token, sessionId } = await createVapiSession(
      systemPrompt,
      voiceMode,
      {
        userId: userId,
        userName: profile.name,
      }
    );

    // Return session info
    return NextResponse.json({
      token,
      sessionId,
    });
  } catch (error) {
    console.error('Session creation error:', error);

    if (error instanceof VapiError) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.VAPI_ERROR, error.message),
        { status: error.statusCode }
      );
    }

    if (error instanceof ApiError) {
      return NextResponse.json(
        createErrorResponse(error.code, error.message),
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      createErrorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to create session'),
      { status: 500 }
    );
  }
}

/**
 * Build system prompt with user profile and memory slots (REQUIREMENTS_v3)
 */
function buildSystemPrompt(profile: UserProfile, memorySlots: UserMemorySlot[]): string {
  const basePrompt = `あなたは${profile.name}さんの個人アシスタントです。
親しみやすく、丁寧な日本語で会話してください。
ユーザーの質問に答えたり、タスクを手伝ったりします。

利用可能なツール:
- calendar_action: Google Calendarで予定を確認・作成
- docs_action: Google Docsでドキュメントを作成・編集
- memo_action: ユーザーが覚えておいてほしいことを保存（スロット1-10を指定）
- map_action: 現在位置の情報を取得
- capture_image: カメラで写真を撮影（クライアント側で処理）

ユーザーが「覚えておいて」「メモして」などと言った場合は、memo_actionツールを使用してください。
位置情報が必要な場合は、map_actionツールを使用してください。`;

  // Build memory slots section (REQUIREMENTS_v3 format)
  const filledSlots = memorySlots.filter((s) => s.content.trim() !== '');
  if (filledSlots.length > 0) {
    const memorySection = filledSlots
      .map((s) => `${s.slot_number}. ${s.content}`)
      .join('\n');

    return `${basePrompt}

## あなたが覚えていること:
${memorySection}

上記の情報を会話に自然に活用してください。ただし、情報を無理に言及する必要はありません。`;
  }

  return basePrompt;
}
