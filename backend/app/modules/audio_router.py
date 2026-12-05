"""Voice emergency report speech-to-text and translation endpoint."""

from fastapi import APIRouter, File, UploadFile

from app.schemas import AudioTranscriptionResponse
from app.services.audio import transcribe_audio_with_gemini
from app.services.storage import validate_and_read_audio

router = APIRouter(prefix="/api/audio", tags=["Audio"])


@router.post("/transcribe", response_model=AudioTranscriptionResponse)
async def post_transcribe_audio(audio: UploadFile = File(...)):
    audio_bytes, mime_type, _ext = await validate_and_read_audio(audio)
    return transcribe_audio_with_gemini(
        audio_bytes=audio_bytes,
        mime_type=mime_type,
        audio_url=None,
    )
