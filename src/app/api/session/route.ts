import { NextRequest, NextResponse } from 'next/server';
import {
  getUserProfile,
  getUserMemorySlots,
  isSupabaseConfigured,
  UserMemorySlot,
} from '@/app/lib/supabase';
import { ApiError, ErrorCodes, createErrorResponse } from '@/app/lib/errors';
import { isValidUUID } from '@/app/lib/validation';
import { logRequestError, getTraceId } from '@/app/lib/logger';
import { randomUUID } from 'crypto';

/**
 * Session store (in-memory, for PoC)
 * In production, use Redis or similar
 */
interface VoiceSession {
  sessionId: string;
  userId: string;
  systemPrompt: string;
  createdAt: number;
}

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
 *
 * Request body:
 * {
 *   "userId": string
 * }
 *
 * Response:
 * {
 *   "sessionId": string,
 *   "systemPrompt": string
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId } = body;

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

    // Get user memory slots
    const memorySlots = await getUserMemorySlots(userId);
    const systemPrompt = buildSystemPrompt(profile, memorySlots);

    // Create session
    const sessionId = randomUUID();
    sessionStore.set(sessionId, {
      sessionId,
      userId,
      systemPrompt,
      createdAt: Date.now(),
    });

    return NextResponse.json({
      sessionId,
      systemPrompt,
    });
  } catch (error) {
    const traceId = await getTraceId();
    logRequestError('/api/session', 'POST', error instanceof Error ? error : { message: String(error) }, traceId);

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
 * Build system prompt with user profile and memory slots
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

ユーザーが「覚えておいて」「メモして」などと言った場合は、memo_actionツールを使用してください。
位置情報が必要な場合は、map_actionツールを使用してください。`;

  // Build memory slots section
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
