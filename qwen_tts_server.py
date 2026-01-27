"""
Qwen3-TTS FastAPI Server
Provides TTS generation using Qwen3-TTS model with native Japanese pronunciation support.
"""

import json
import logging
import sys
import time
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import io
from qwen_tts import Qwen3TTSModel
import torch

# ============================================================
# Structured JSON Logger
# ============================================================

class StructuredFormatter(logging.Formatter):
    """Google Cloud Logging compatible JSON formatter."""
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "severity": record.levelname,
            "message": record.getMessage(),
            "timestamp": self.formatTime(record, self.datefmt),
            "service": "qwen-tts",
        }
        # Add extra fields from record
        if hasattr(record, "trace_id"):
            entry["traceId"] = record.trace_id
        if hasattr(record, "duration"):
            entry["duration"] = record.duration
        if hasattr(record, "extra_data"):
            entry.update(record.extra_data)
        if record.exc_info and record.exc_info[1]:
            entry["error"] = {
                "message": str(record.exc_info[1]),
                "type": type(record.exc_info[1]).__name__,
            }
        return json.dumps(entry, ensure_ascii=False)


handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(StructuredFormatter())

logger = logging.getLogger("qwen-tts")
logger.setLevel(logging.INFO)
logger.addHandler(handler)
logger.propagate = False

# ============================================================
# FastAPI App
# ============================================================

app = FastAPI(
    title="Qwen3-TTS Server",
    description="TTS server with native Japanese pronunciation support for proper nouns"
)

# Load model at startup
logger.info("Loading Qwen3-TTS model...")
model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice')
voice_name = "Anna"  # Japanese female voice (updated)
logger.info("Model loaded", extra={"extra_data": {"voice": voice_name}})


class TTSRequest(BaseModel):
    text: str
    voice: str = voice_name


class HealthResponse(BaseModel):
    status: str
    model: str
    voice: str


@app.post("/generate")
async def generate_speech(request: TTSRequest, req: Request):
    """
    Generate speech audio from text using Qwen3-TTS.

    Args:
        request: TTSRequest with text and optional voice name

    Returns:
        Streaming audio data in WAV format
    """
    trace_id = req.headers.get("x-trace-id", "")
    start_time = time.monotonic()

    logger.info(
        "TTS generation started",
        extra={
            "trace_id": trace_id,
            "extra_data": {
                "textLength": len(request.text),
                "voice": request.voice,
            }
        }
    )

    try:
        # Generate audio using generate_custom_voice
        # Returns: (audio_arrays, sample_rate)
        audio_arrays, sample_rate = model.generate_custom_voice(
            text=request.text,
            speaker=request.voice,
            language="Japanese",
            non_streaming_mode=True
        )

        # Convert first audio array to bytes
        audio_array = audio_arrays[0]

        # Convert numpy array to WAV bytes
        import numpy as np
        from scipy.io import wavfile
        from io import BytesIO

        buffer = BytesIO()
        wavfile.write(buffer, sample_rate, audio_array)
        audio_bytes = buffer.getvalue()

        duration_ms = int((time.monotonic() - start_time) * 1000)
        logger.info(
            "TTS generation completed",
            extra={
                "trace_id": trace_id,
                "duration": duration_ms,
                "extra_data": {
                    "audioBytes": len(audio_bytes),
                    "sampleRate": sample_rate,
                }
            }
        )

        # Return as streaming response
        return StreamingResponse(
            io.BytesIO(audio_bytes),
            media_type="audio/wav",
            headers={
                "Content-Disposition": f"attachment; filename=speech.wav"
            }
        )
    except Exception as e:
        duration_ms = int((time.monotonic() - start_time) * 1000)
        logger.error(
            "TTS generation failed",
            exc_info=True,
            extra={
                "trace_id": trace_id,
                "duration": duration_ms,
            }
        )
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
