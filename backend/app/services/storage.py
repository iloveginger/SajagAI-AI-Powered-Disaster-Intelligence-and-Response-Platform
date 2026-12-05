"""File storage service with MIME type, magic-byte/image, and size validation."""

import io
import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError

from app.config import get_settings

ALLOWED_IMAGE_MIME_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

ALLOWED_AUDIO_MIME_TYPES = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/aac": ".aac",
    "audio/flac": ".flac",
}


def normalize_mime_type(content_type: Optional[str]) -> str:
    """Strip codec parameters such as ';codecs=opus' from MIME headers."""
    if not content_type:
        return ""
    return content_type.split(";")[0].strip().lower()


async def validate_and_read_image(file: UploadFile) -> Tuple[bytes, str, str]:
    """Validate an uploaded image and return (bytes, mime_type, extension)."""
    settings = get_settings()
    mime_type = normalize_mime_type(file.content_type)
    if mime_type not in ALLOWED_IMAGE_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unsupported image format '{mime_type or 'unknown'}'. "
                "Allowed formats: JPEG, PNG, WebP."
            ),
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    max_bytes = settings.max_image_size_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Image exceeds maximum size of {settings.max_image_size_mb} MB.",
        )

    # Verify the payload is actually a valid image file.
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid image.",
        ) from exc

    ext = ALLOWED_IMAGE_MIME_TYPES[mime_type]
    return raw_bytes, mime_type, ext


async def validate_and_read_audio(file: UploadFile) -> Tuple[bytes, str, str]:
    """Validate an uploaded audio file and return (bytes, mime_type, extension)."""
    settings = get_settings()
    mime_type = normalize_mime_type(file.content_type)

    if mime_type not in ALLOWED_AUDIO_MIME_TYPES:
        # Fallback to filename extension if browser omitted content_type
        filename = (file.filename or "").lower()
        ext_map = {
            ".webm": "audio/webm",
            ".ogg": "audio/ogg",
            ".wav": "audio/wav",
            ".mp3": "audio/mpeg",
            ".m4a": "audio/mp4",
            ".aac": "audio/aac",
            ".flac": "audio/flac",
        }
        matched = next((m for ext, m in ext_map.items() if filename.endswith(ext)), None)
        if not matched:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Unsupported audio format '{mime_type or 'unknown'}'. "
                    "Allowed formats: WebM, OGG, WAV, MP3, M4A, AAC, FLAC."
                ),
            )
        mime_type = matched

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded audio file is empty.",
        )

    max_bytes = settings.max_audio_size_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Audio exceeds maximum size of {settings.max_audio_size_mb} MB.",
        )

    ext = ALLOWED_AUDIO_MIME_TYPES[mime_type]
    return raw_bytes, mime_type, ext


def save_local_file(raw_bytes: bytes, subdir: str, extension: str) -> str:
    """Persist validated bytes to local upload storage and return relative URL path."""
    settings = get_settings()
    target_dir: Path = settings.upload_path / subdir
    target_dir.mkdir(parents=True, exist_ok=True)

    safe_ext = extension if extension.startswith(".") else f".{extension}"
    filename = f"{uuid.uuid4().hex}{safe_ext}"
    file_path = target_dir / filename
    file_path.write_bytes(raw_bytes)
    return f"/uploads/{subdir}/{filename}"
