"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Mic,
  RotateCcw,
  Square,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { transcribeAudioFile } from "@/lib/api";
import type { AudioTranscription } from "@/types";

interface VoiceRecorderProps {
  onConfirmTranscript: (data: {
    description: string;
    originalTranscript: string;
    englishTranslation: string;
    detectedLanguage: string;
    audioUrl?: string | null;
  }) => void;
}

export function VoiceRecorder({ onConfirmTranscript }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioName, setAudioName] = useState<string>("voice-report.webm");
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [consentToStore, setConsentToStore] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcription, setTranscription] = useState<AudioTranscription | null>(null);
  const [editedOriginal, setEditedOriginal] = useState("");
  const [editedEnglish, setEditedEnglish] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [audioPreviewUrl]);

  function formatDuration(sec: number) {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const secs = (sec % 60).toString().padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function resetRecording() {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioBlob(null);
    setAudioPreviewUrl(null);
    setDurationSec(0);
    setTranscription(null);
    setEditedOriginal("");
    setEditedEnglish("");
    setConfirmed(false);
    setError(null);
  }

  async function startRecording() {
    setError(null);
    resetRecording();

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "Microphone recording is not supported in this browser. You can upload an audio file or type your report below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        setAudioBlob(blob);
        setAudioName(`voice-report.${ext}`);
        setAudioPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setDurationSec(0);
      timerRef.current = setInterval(() => {
        setDurationSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setError(
        "Microphone permission was denied or no microphone was found. You can upload an audio file or type your report below."
      );
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  function cancelRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
    resetRecording();
  }

  function handleAudioFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    resetRecording();

    const allowed = [
      "audio/webm",
      "audio/ogg",
      "audio/wav",
      "audio/x-wav",
      "audio/mpeg",
      "audio/mp3",
      "audio/mp4",
      "audio/x-m4a",
      "audio/aac",
      "audio/flac",
    ];
    const baseMime = file.type.split(";")[0].toLowerCase();
    if (baseMime && !allowed.includes(baseMime)) {
      setError("Unsupported audio file type. Please select WebM, OGG, WAV, MP3, M4A, AAC, or FLAC.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("Audio file exceeds the 15 MB limit.");
      return;
    }

    setAudioBlob(file);
    setAudioName(file.name);
    setAudioPreviewUrl(URL.createObjectURL(file));
  }

  async function handleTranscribe() {
    if (!audioBlob) return;
    setIsTranscribing(true);
    setError(null);
    setConfirmed(false);
    try {
      const result = await transcribeAudioFile(audioBlob, audioName, consentToStore);
      setTranscription(result);
      setEditedOriginal(result.original_transcript);
      setEditedEnglish(result.english_translation);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Voice transcription failed. Please type your emergency description below."
      );
    } finally {
      setIsTranscribing(false);
    }
  }

  function handleApplyTranscript() {
    const orig = editedOriginal.trim();
    const eng = editedEnglish.trim();
    if (!orig && !eng) {
      setError("Please enter or review the transcript text before applying it.");
      return;
    }
    onConfirmTranscript({
      description: orig || eng,
      originalTranscript: orig,
      englishTranslation: eng,
      detectedLanguage: transcription?.detected_language || "Unknown",
      audioUrl: transcription?.audio_url,
    });
    setConfirmed(true);
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Mic className="h-4 w-4 text-red-600" />
            Optional Voice Report (Nepali / English Speech-to-Text)
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Speak in Nepali or English. You will review and confirm the transcript before submitting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700"
            >
              <Mic className="h-3.5 w-3.5" />
              Record Voice
            </button>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                Recording {formatDuration(durationSec)}
              </span>
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Square className="h-3 w-3" />
                Stop
              </button>
              <button
                type="button"
                onClick={cancelRecording}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            </>
          )}

          {!isRecording && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleAudioFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Audio
              </button>
            </>
          )}
        </div>
      </div>

      {audioPreviewUrl && !isRecording && (
        <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <Volume2 className="h-4 w-4 text-slate-500" />
              <span>{audioName}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                Re-record
              </button>
              <button
                type="button"
                onClick={resetRecording}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            </div>
          </div>

          <audio controls src={audioPreviewUrl} className="h-9 w-full" />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={consentToStore}
                onChange={(e) => setConsentToStore(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-red-600"
              />
              Consent to store original audio recording with this report
            </label>

            <button
              type="button"
              onClick={handleTranscribe}
              disabled={isTranscribing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing with Gemini...
                </>
              ) : (
                "Transcribe & Translate"
              )}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {transcription && (
        <div className="mt-3 space-y-3 rounded-lg border border-sky-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-semibold text-sky-800">
                Language: {transcription.detected_language}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                Confidence: {Math.round(transcription.transcription_confidence * 100)}%
              </span>
            </div>
            <span className="text-[11px] font-medium text-amber-700">
              Review & edit before confirming
            </span>
          </div>

          {transcription.warning && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {transcription.warning}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Original Transcript (Editable)
              </label>
              <textarea
                rows={3}
                value={editedOriginal}
                onChange={(e) => {
                  setEditedOriginal(e.target.value);
                  setConfirmed(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                English Translation for Responders (Editable)
              </label>
              <textarea
                rows={3}
                value={editedEnglish}
                onChange={(e) => {
                  setEditedEnglish(e.target.value);
                  setConfirmed(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              Confirming copies your reviewed transcript into the Incident Description below.
            </span>
            <button
              type="button"
              onClick={handleApplyTranscript}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              {confirmed ? "Confirmed in Form" : "Use Confirmed Transcript"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
