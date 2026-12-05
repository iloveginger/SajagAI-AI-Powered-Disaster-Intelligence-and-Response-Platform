export type DisasterType = "flood" | "landslide" | "earthquake" | "fire" | "other";
export type SeverityLevel = "low" | "medium" | "high" | "critical";
export type IncidentStatus =
  | "new"
  | "pending_review"
  | "acknowledged"
  | "investigating"
  | "responding"
  | "resolved";

export interface Authority {
  id: string;
  organization_name: string;
  organization_type: string;
  phone_number: string;
  sms_enabled: boolean;
  email?: string | null;
  latitude: number;
  longitude: number;
  service_area: string;
  service_radius_km: number;
  supported_incident_types: string[];
  availability_status: string;
  is_verified: boolean;
  is_active: boolean;
  last_verified_at?: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface NearbyAuthorityMatch {
  authority: Authority;
  distance_km: number;
  relevance_score: number;
  selection_reason: string;
}

export interface NotificationRecord {
  id: string;
  incident_id: string;
  authority_id?: string | null;
  channel: string;
  recipient: string;
  message: string;
  provider_message_id?: string | null;
  delivery_status: string;
  is_simulated: boolean;
  attempt_count: number;
  sent_at?: string | null;
  delivered_at?: string | null;
  error_message?: string | null;
  authority?: Authority | null;
}

export interface IncidentAssignment {
  id: string;
  incident_id: string;
  authority_id: string;
  assigned_at: string;
  acknowledged_at?: string | null;
  assignment_status: string;
  authority?: Authority | null;
}

export interface AgentActionLog {
  id: string;
  incident_id: string;
  action_name: string;
  input_summary?: string | null;
  output_summary?: string | null;
  status: string;
  error_message?: string | null;
  created_at: string;
}

export interface Incident {
  id: string;
  incident_type: DisasterType | string;
  original_description: string;
  translated_description?: string | null;
  original_transcript?: string | null;
  detected_language?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_accuracy?: number | null;
  resolved_address?: string | null;
  people_affected?: number | null;
  people_trapped?: number | null;
  injuries_reported?: number | null;
  road_blocked: boolean;
  assistance_required: string[];
  ai_summary?: string | null;
  ai_suggested_severity?: SeverityLevel | string | null;
  confirmed_severity?: SeverityLevel | string | null;
  ai_confidence?: number | null;
  ai_error?: string | null;
  status: IncidentStatus;
  is_simulated: boolean;
  response_notes?: string | null;
  corrected_by_human: boolean;
  reported_at: string;
  created_at: string;
  updated_at: string;
  notifications: NotificationRecord[];
  assignments: IncidentAssignment[];
  agent_logs: AgentActionLog[];
}

export interface DeliveryState {
  organization_name: string;
  channel: string;
  delivery_status: string;
  is_simulated: boolean;
  error_message?: string | null;
}

export interface ReporterSubmissionResponse {
  incident_id: string;
  message: string;
  processed: boolean;
  incident_type: string;
  detected_location: string;
  location_accuracy_uncertain: boolean;
  notification_summary: string;
  notified_authorities_count: number;
  delivery_states: DeliveryState[];
  status: string;
  reported_at: string;
}

export interface DashboardStats {
  total_active_incidents: number;
  new_incidents: number;
  critical_incidents: number;
  awaiting_acknowledgement: number;
  resolved_incidents: number;
  total_notifications_sent: number;
  simulated_notifications: number;
  failed_notifications: number;
}

export interface SituationSummary {
  generated_at: string;
  summary: string;
  ai_assisted: boolean;
  model_used?: string | null;
  error?: string | null;
}

export interface AudioTranscription {
  detected_language: string;
  original_transcript: string;
  english_translation: string;
  transcription_confidence: number;
  requires_human_review: boolean;
  unclear_audio: boolean;
  model_used?: string | null;
  warning?: string | null;
}

export interface AuthSession {
  access_token: string;
  user_name: string;
  user_email: string;
  role: string;
}
