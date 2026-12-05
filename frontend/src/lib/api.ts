import type {
  AudioTranscription,
  DashboardStats,
  Incident,
  IncidentStatus,
  ResponseTeam,
  SeverityLevel,
  SituationReport,
  TeamAvailability,
} from "@/types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data?.detail)) {
        message = data.detail.map((item: { msg?: string }) => item.msg || JSON.stringify(item)).join("; ");
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchIncidents(filters?: {
  incident_type?: string;
  severity?: string;
  status?: string;
  search?: string;
}): Promise<Incident[]> {
  const params = new URLSearchParams();
  if (filters?.incident_type && filters.incident_type !== "all") {
    params.set("incident_type", filters.incident_type);
  }
  if (filters?.severity && filters.severity !== "all") {
    params.set("severity", filters.severity);
  }
  if (filters?.status && filters.status !== "all") {
    params.set("status", filters.status);
  }
  if (filters?.search?.trim()) {
    params.set("search", filters.search.trim());
  }
  const qs = params.toString();
  const res = await fetch(`${API_BASE_URL}/api/incidents${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  return handleResponse<Incident[]>(res);
}

export async function fetchIncident(id: string): Promise<Incident> {
  const res = await fetch(`${API_BASE_URL}/api/incidents/${id}`, {
    cache: "no-store",
  });
  return handleResponse<Incident>(res);
}

export async function submitIncidentForm(formData: FormData): Promise<Incident> {
  const res = await fetch(`${API_BASE_URL}/api/incidents`, {
    method: "POST",
    body: formData,
  });
  return handleResponse<Incident>(res);
}

export async function verifyIncident(
  id: string,
  payload: { action: "verify" | "reject"; confirmed_severity?: SeverityLevel }
): Promise<Incident> {
  const res = await fetch(`${API_BASE_URL}/api/incidents/${id}/verify`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Incident>(res);
}

export async function updateIncidentStatus(
  id: string,
  payload: { status: IncidentStatus; confirmed_severity?: SeverityLevel }
): Promise<Incident> {
  const res = await fetch(`${API_BASE_URL}/api/incidents/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Incident>(res);
}

export async function assignTeamToIncident(incidentId: string, teamId: string): Promise<Incident> {
  const res = await fetch(`${API_BASE_URL}/api/incidents/${incidentId}/assign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ team_id: teamId }),
  });
  return handleResponse<Incident>(res);
}

export async function fetchTeams(): Promise<ResponseTeam[]> {
  const res = await fetch(`${API_BASE_URL}/api/teams`, { cache: "no-store" });
  return handleResponse<ResponseTeam[]>(res);
}

export async function createTeam(payload: {
  team_name: string;
  team_type: string;
  availability_status: TeamAvailability;
}): Promise<ResponseTeam> {
  const res = await fetch(`${API_BASE_URL}/api/teams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<ResponseTeam>(res);
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await fetch(`${API_BASE_URL}/api/dashboard/stats`, { cache: "no-store" });
  return handleResponse<DashboardStats>(res);
}

export async function generateSituationReport(): Promise<SituationReport> {
  const res = await fetch(`${API_BASE_URL}/api/dashboard/situation-report`, {
    method: "POST",
  });
  return handleResponse<SituationReport>(res);
}

export async function transcribeAudioFile(
  audioBlob: Blob,
  filename: string,
  consentToStore: boolean
): Promise<AudioTranscription> {
  const fd = new FormData();
  fd.append("audio", audioBlob, filename);
  fd.append("consent_to_store", String(consentToStore));
  const res = await fetch(`${API_BASE_URL}/api/audio/transcribe`, {
    method: "POST",
    body: fd,
  });
  return handleResponse<AudioTranscription>(res);
}
