"""
Qwen3-TTS FastAPI Server
Provides TTS generation using Qwen3-TTS model with native Japanese pronunciation support.
"""

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import io
from qwen_tts import QwenTTS
import torch

app = FastAPI(
    title="Qwen3-TTS Server",
    description="TTS server with native Japanese pronunciation support for proper nouns"
)

# Load model at startup
print("Loading Qwen3-TTS model...")
model = QwenTTS.from_pretrained('Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice')
voice_name = "Ono_Anna"  # Japanese female voice
print(f"Model loaded with voice: {voice_name}")


class TTSRequest(BaseModel):
    text: str
    voice: str = voice_name


class HealthResponse(BaseModel):
    status: str
    model: str
    voice: str


@app.post("/generate")
async def generate_speech(request: TTSRequest):
    """
    Generate speech audio from text using Qwen3-TTS.

    Args:
        request: TTSRequest with text and optional voice name

    Returns:
        Streaming audio data in WAV format
    """
    try:
        # Generate audio
        audio = model.generate(
            text=request.text,
            voice=request.voice,
            format="wav"
        )

        # Return as streaming response
        return StreamingResponse(
            io.BytesIO(audio),
            media_type="audio/wav",
            headers={
                "Content-Disposition": f"attachment; filename=speech.wav"
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/health", response_model=HealthResponse)
async def health():
    """Health check endpoint"""
    return {
        "status": "ok",
        "model": "Qwen3-TTS-12Hz-0.6B-CustomVoice",
        "voice": voice_name
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
