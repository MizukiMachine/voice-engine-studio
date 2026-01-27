import { NextRequest, NextResponse } from 'next/server';
import {
  getUserProfile,
  getUserMemorySlots,
  isSupabaseConfigured,
  UserMemorySlot,
} from '@/app/lib/supabase';
import { isVapiConfigured, getAssistantIdForMode, VapiError, VoiceMode, type AssistantOverrides } from '@/app/lib/vapi';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidUUID } from '@/app/lib/validation';
import { logRequestError, getTraceId } from '@/app/lib/logger';
import { randomUUID } from 'crypto';

/**
 * Session store for Mode 3 (in-memory, for PoC)
 * In production, use Redis or similar
 */
interface VoiceSession {
  sessionId: string;
  userId: string;
  systemPrompt: string;
  createdAt: number;
}

// Shared session store (imported by /api/voice/talk)
export const sessionStore = new Map<string, VoiceSession>();

/**
 * Cleanup sessions older than 1 hour
 */
function cleanupOldSessions() {
  const oneHour = 60 * 60 * 1000;
  const now = Date.now();

  for (const [sessionId, session] of sessionStore.entries()) {
    if (now - session.createdAt > oneHour) {
      sessionStore.delete(sessionId);
    }
  }
}

// Run cleanup every 10 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupOldSessions, 10 * 60 * 1000);
}

/**
 * POST /api/session
 * Create a new voice session
 * REQUIREMENTS_v3: Supports Mode 1a, 1b, and qwen (Mode 3)
 *
 * Request body:
 * {
 *   "userId": string,
 *   "voiceMode": "1a" | "1b" | "qwen"  // Optional: default "1b"
 * }
 *
 * Response (Mode 1a/1b):
 * {
 *   "sessionId": string,
 *   "mode": "vapi",
 *   "assistantId": string,
 *   "assistantOverrides": object
 * }
 *
 * Response (Mode qwen):
 * {
 *   "sessionId": string,
 *   "mode": "qwen"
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

    // Validate userId
    if (!userId || !isValidUUID(userId)) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.INVALID_REQUEST, 'userId must be a valid UUID'),
        { status: 400 }
      );
    }

    // Check Supabase
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.SUPABASE_ERROR, 'Supabase is not configured'),
        { status: 500 }
      );
    }

    // Get user profile
    const profile = await getUserProfile(userId);
    if (!profile) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.USER_NOT_FOUND, 'User not found'),
        { status: 404 }
      );
    }

    // Get user memory slots (REQUIREMENTS_v3)
    const memorySlots = await getUserMemorySlots(userId);
    const systemPrompt = buildSystemPrompt(profile, memorySlots);

    // Mode 3 (qwen): Create session for /api/voice/talk
    if (voiceMode === 'qwen') {
      const sessionId = randomUUID();
      sessionStore.set(sessionId, {
        sessionId,
        userId,
        systemPrompt,
        createdAt: Date.now(),
      });

      return NextResponse.json({
        sessionId,
        mode: 'qwen',
      });
    }

    // Mode 1a/1b: Return assistantId + overrides for client-side VAPI SDK
    if (!isVapiConfigured()) {
      return NextResponse.json(
        createErrorResponse(ErrorCodes.VAPI_ERROR, 'VAPI is not configured'),
        { status: 500 }
      );
    }

    const assistantId = getAssistantIdForMode(voiceMode);
    const sessionId = randomUUID();

    const assistantOverrides: AssistantOverrides = {
      model: {
        provider: 'openai',
        model: 'gpt-realtime-2025-08-28',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
        ],
      },
      metadata: {
        userId: userId,
        userName: profile.name,
        voiceMode,
      },
    };

    return NextResponse.json({
      sessionId,
      mode: 'vapi',
      assistantId,
      assistantOverrides,
    });
  } catch (error) {
    const traceId = await getTraceId();
    logRequestError('/api/session', 'POST', error instanceof Error ? error : { message: String(error) }, traceId);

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
function buildSystemPrompt(profile: { name: string }, memorySlots: UserMemorySlot[]): string {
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
