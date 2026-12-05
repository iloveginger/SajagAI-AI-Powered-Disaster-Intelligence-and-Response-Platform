"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Mic, RotateCcw, Square, X } from "lucide-react";
import { transcribeAudioFile } from "@/lib/api";
import type { AudioTranscription } from "@/types";

interface VoiceRecorderProps {
  onConfirmTranscript: (data: {
    description: string;
    originalTranscript: string;
    englishTranslation: string;
    detectedLanguage: string;
  }) => void;
}

export function VoiceRecorder({ onConfirmTranscript }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioName, setAudioName] = useState("voice-alert.webm");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AudioTranscription | null>(null);
  const [editedOriginal, setEditedOriginal] = useState("");
  const [editedEnglish, setEditedEnglish] = useState("");
  const [applied, setApplied] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [audioUrl]);

  function fmtTime(sec: number) {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  function clearAudio() {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setDurationSec(0);
    setResult(null);
    setEditedOriginal("");
    setEditedEnglish("");
    setApplied(false);
    setError(null);
  }

  async function startRecording() {
    setError(null);
    clearAudio();

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording is unavailable in this browser. Please type your message above.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeOptions = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"];
      const supported = mimeOptions.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = supported
        ? new MediaRecorder(stream, { mimeType: supported })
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
        setAudioName(`voice-alert.${ext}`);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setDurationSec(0);
      timerRef.current = setInterval(() => setDurationSec((n) => n + 1), 1000);
    } catch {
      setError("Microphone access was denied. You can type your emergency report instead.");
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  }

  function cancelRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
    clearAudio();
  }

  async function handleTranscribe() {
    if (!audioBlob) return;
    setIsTranscribing(true);
    setError(null);
    setApplied(false);
    try {
      const data = await transcribeAudioFile(audioBlob, audioName);
      setResult(data);
      setEditedOriginal(data.original_transcript);
      setEditedEnglish(data.english_translation);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not transcribe voice recording. Please type your emergency message above."
      );
    } finally {
      setIsTranscribing(false);
    }
  }

  function handleConfirm() {
    const orig = editedOriginal.trim();
    const eng = editedEnglish.trim();
    if (!orig && !eng) {
      setError("Transcript is empty. Please re-record or type your report.");
      return;
    }
    onConfirmTranscript({
      description: orig || eng,
      originalTranscript: orig,
      englishTranslation: eng,
      detectedLanguage: result?.detected_language || "Unknown",
    });
    setApplied(true);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50"
          >
            <Mic className="h-4 w-4 text-sky-600" />
            Record voice message (Nepali or English)
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
              Recording {fmtTime(durationSec)}
            </span>
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
            <button
              type="button"
              onClick={cancelRecording}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          </div>
        )}
      </div>

      {audioUrl && !isRecording && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <audio controls src={audioUrl} className="h-9 w-full" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-record
              </button>
              <button
                type="button"
                onClick={clearAudio}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                Discard
              </button>
            </div>
            <button
              type="button"
              onClick={handleTranscribe}
              disabled={isTranscribing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Transcribing...
                </>
              ) : (
                "Convert voice to text"
              )}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <span>
              Detected: <strong>{result.detected_language}</strong> &bull; Confidence:{" "}
              <strong>{Math.round(result.transcription_confidence * 100)}%</strong>
            </span>
            <span className="text-slate-500">Review and edit if needed</span>
          </div>

          {result.warning && (
            <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
              {result.warning}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Original Transcript
              </label>
              <textarea
                rows={3}
                value={editedOriginal}
                onChange={(e) => {
                  setEditedOriginal(e.target.value);
                  setApplied(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                English Translation
              </label>
              <textarea
                rows={3}
                value={editedEnglish}
                onChange={(e) => {
                  setEditedEnglish(e.target.value);
                  setApplied(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              {applied ? "Applied to report" : "Use this transcript"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
