import { NextRequest, NextResponse } from 'next/server';
import { getTTSAudio, removeTTSAudio } from '@/app/lib/tts-queue';

// In-memory queue is process-local, so this route must run on the Node.js runtime
// to share memory with the enqueueing route handlers.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 }
      );
    }

    // Get pending TTS audio
    const audioItem = getTTSAudio(userId);

    if (!audioItem) {
      return NextResponse.json({
        success: true,
        audio: null,
      });
    }

    // Remove from queue after retrieval
    removeTTSAudio(userId, audioItem.id);

    // Return audio data
    return NextResponse.json({
      success: true,
      audio: {
        id: audioItem.id,
        audioBase64: audioItem.audioBase64,
        text: audioItem.text,
        metadata: audioItem.metadata,
      },
    });
  } catch (error) {
    console.error('[TTS-Audio] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
