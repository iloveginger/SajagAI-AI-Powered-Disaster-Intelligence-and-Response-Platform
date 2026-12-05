"""Audio speech-to-text and translation endpoint."""

from fastapi import APIRouter, File, Form, UploadFile

from app.schemas import AudioTranscriptionResponse
from app.services.audio import transcribe_audio_with_gemini
from app.services.storage import save_local_file, validate_and_read_audio

router = APIRouter(prefix="/api/audio", tags=["Audio"])


@router.post("/transcribe", response_model=AudioTranscriptionResponse)
async def post_transcribe_audio(
    audio: UploadFile = File(...),
    consent_to_store: bool = Form(False),
):
    audio_bytes, mime_type, ext = await validate_and_read_audio(audio)

    # Store original audio ONLY if the citizen explicitly consented.
    audio_url = save_local_file(audio_bytes, "audio", ext) if consent_to_store else None

    return transcribe_audio_with_gemini(
        audio_bytes=audio_bytes,
        mime_type=mime_type,
        audio_url=audio_url,
    )
