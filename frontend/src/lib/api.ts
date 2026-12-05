import type {
  AuthSession,
  AudioTranscription,
  Authority,
  DashboardStats,
  DisasterType,
  Incident,
  IncidentStatus,
  NearbyAuthorityMatch,
  NotificationRecord,
  ReporterSubmissionResponse,
  SeverityLevel,
  SituationSummary,
} from "@/types";

export const API_URL =
  (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(
    /\/$/,
    ""
  );

const TOKEN_STORAGE_KEY = "sajag_responder_session";

export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

function authHeaders(): HeadersInit {
  const session = getStoredSession();
  return session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {};
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
    }
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data?.detail)) {
        message = data.detail
          .map((item: { msg?: string }) => item.msg || JSON.stringify(item))
          .join("; ");
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function submitEmergencyAlert(payload: {
  description: string;
  original_transcript?: string;
  translated_description?: string;
  detected_language?: string;
  latitude?: number | null;
  longitude?: number | null;
  location_accuracy?: number | null;
  manual_location?: string;
  idempotency_key?: string;
  is_simulated?: boolean;
}): Promise<ReporterSubmissionResponse> {
  const res = await fetch(`${API_URL}/api/incidents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<ReporterSubmissionResponse>(res);
}

export async function transcribeAudioFile(
  audioBlob: Blob,
  filename: string
): Promise<AudioTranscription> {
  const fd = new FormData();
  fd.append("audio", audioBlob, filename);
  const res = await fetch(`${API_URL}/api/audio/transcribe`, {
    method: "POST",
    body: fd,
  });
  return handleResponse<AudioTranscription>(res);
}

export async function fetchDemoAuthStatus(): Promise<{
  demo_mode: boolean;
  demo_responder_email?: string | null;
}> {
  const res = await fetch(`${API_URL}/api/auth/demo-status`, { cache: "no-store" });
  return handleResponse(res);
}

export async function loginResponder(email: string, password: string): Promise<AuthSession> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const session = await handleResponse<AuthSession>(res);
  saveSession(session);
  return session;
}

export async function fetchIncidents(filters?: {
  status?: string;
  incident_type?: string;
  severity?: string;
  search?: string;
}): Promise<Incident[]> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== "all") params.set("status", filters.status);
  if (filters?.incident_type && filters.incident_type !== "all") {
    params.set("incident_type", filters.incident_type);
  }
  if (filters?.severity && filters.severity !== "all") params.set("severity", filters.severity);
  if (filters?.search?.trim()) params.set("search", filters.search.trim());
  const qs = params.toString();
  const res = await fetch(`${API_URL}/api/incidents${qs ? `?${qs}` : ""}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<Incident[]>(res);
}

export async function fetchIncident(id: string): Promise<Incident> {
  const res = await fetch(`${API_URL}/api/incidents/${id}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<Incident>(res);
}

export async function acknowledgeIncident(
  id: string,
  payload: { confirmed_severity?: SeverityLevel; notes?: string }
): Promise<Incident> {
  const res = await fetch(`${API_URL}/api/incidents/${id}/acknowledge`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<Incident>(res);
}

export async function updateIncidentStatus(
  id: string,
  payload: {
    status?: IncidentStatus;
    confirmed_severity?: SeverityLevel;
    incident_type?: DisasterType;
    people_affected?: number;
    people_trapped?: number;
    injuries_reported?: number;
    road_blocked?: boolean;
    response_notes?: string;
  }
): Promise<Incident> {
  const res = await fetch(`${API_URL}/api/incidents/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<Incident>(res);
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await fetch(`${API_URL}/api/dashboard/stats`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<DashboardStats>(res);
}

export async function generateSituationSummary(): Promise<SituationSummary> {
  const res = await fetch(`${API_URL}/api/dashboard/situation-summary`, {
    method: "POST",
    headers: authHeaders(),
  });
  return handleResponse<SituationSummary>(res);
}

export async function fetchRecentNotifications(): Promise<NotificationRecord[]> {
  const res = await fetch(`${API_URL}/api/notifications`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<NotificationRecord[]>(res);
}

export async function fetchAuthorities(): Promise<Authority[]> {
  const res = await fetch(`${API_URL}/api/authorities`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<Authority[]>(res);
}

export async function fetchNearbyAuthorities(
  latitude: number,
  longitude: number,
  incidentType: string
): Promise<NearbyAuthorityMatch[]> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    incident_type: incidentType,
  });
  const res = await fetch(`${API_URL}/api/authorities/nearby?${params.toString()}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  return handleResponse<NearbyAuthorityMatch[]>(res);
}

export async function createAuthority(payload: {
  organization_name: string;
  organization_type: string;
  phone_number: string;
  sms_enabled: boolean;
  email?: string;
  latitude: number;
  longitude: number;
  service_area: string;
  service_radius_km: number;
  supported_incident_types: string[];
  is_verified: boolean;
  is_demo: boolean;
}): Promise<Authority> {
  const res = await fetch(`${API_URL}/api/authorities`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<Authority>(res);
}
