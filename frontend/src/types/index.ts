export type IncidentType = "flood" | "landslide" | "other";
export type SeverityLevel = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "pending" | "verified" | "assigned" | "resolved" | "rejected";
export type TeamAvailability = "available" | "deployed" | "unavailable";

export interface AIAnalysis {
  id: string;
  incident_id: string;
  predicted_type: string;
  suggested_severity: SeverityLevel | string;
  summary: string;
  confidence: number;
  extracted_information: {
    people_affected?: number | null;
    people_trapped?: number | null;
    road_blocked?: boolean | null;
    assistance_required?: string[];
    visual_observations?: string[];
    reported_facts?: string[];
  };
  missing_information: string[];
  requires_human_review: boolean;
  model_name?: string | null;
  analysis_error?: string | null;
  created_at: string;
}

export interface TeamSummary {
  id: string;
  team_name: string;
  team_type: string;
  availability_status: TeamAvailability;
  created_at: string;
}

export interface Assignment {
  id: string;
  incident_id: string;
  team_id: string;
  assigned_at: string;
  assignment_status: "active" | "completed" | "cancelled";
  team?: TeamSummary | null;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  original_transcript?: string | null;
  translated_description?: string | null;
  detected_language?: string | null;
  audio_url?: string | null;
  incident_type: IncidentType | string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  people_affected?: number | null;
  people_trapped?: number | null;
  road_blocked: boolean;
  assistance_required: string[];
  image_url?: string | null;
  status: IncidentStatus;
  confirmed_severity?: SeverityLevel | null;
  is_simulated: boolean;
  reported_by?: string | null;
  created_at: string;
  updated_at: string;
  ai_analysis?: AIAnalysis | null;
  assignments: Assignment[];
}

export interface TeamIncidentBrief {
  id: string;
  title: string;
  status: IncidentStatus;
  confirmed_severity?: SeverityLevel | null;
  address?: string | null;
  incident_type: string;
}

export interface ResponseTeam {
  id: string;
  team_name: string;
  team_type: string;
  availability_status: TeamAvailability;
  created_at: string;
  assigned_incidents: TeamIncidentBrief[];
}

export interface DashboardStats {
  total_incidents: number;
  pending_verification: number;
  verified_incidents: number;
  critical_ai_suggested: number;
  assigned_incidents: number;
  resolved_incidents: number;
  rejected_incidents: number;
  flood_incidents: number;
  landslide_incidents: number;
  other_incidents: number;
  reported_road_blockages: number;
  reported_trapped_people: number;
  reported_affected_people: number;
  requested_assistance_counts: Record<string, number>;
}

export interface SituationReport {
  generated_at: string;
  ai_assisted: boolean;
  unverified_notice: string;
  model_used?: string | null;
  ai_error?: string | null;
  stats: DashboardStats;
  report: {
    situation_overview: string;
    important_incidents_requiring_review: string[];
    resource_shortages_mentioned: string[];
    suggested_operator_actions: string[];
  };
}

export interface AudioTranscription {
  detected_language: string;
  original_transcript: string;
  english_translation: string;
  transcription_confidence: number;
  requires_human_review: boolean;
  audio_url?: string | null;
  model_used?: string | null;
  unclear_audio: boolean;
  warning?: string | null;
}
