export type AssignmentStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Confirmed'
  | 'In Progress'
  | 'Completed'
  | 'Rescheduled'
  | 'Cancelled';

export type DecisionStatus =
  | 'FEASIBLE'
  | 'FEASIBLE_WITH_WARNING'
  | 'NEEDS_REVIEW'
  | 'RESCHEDULE_RECOMMENDED'
  | 'NOT_FEASIBLE'
  | 'INSUFFICIENT_DATA';

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ToolStatus = 'Running' | 'Success' | 'Warning' | 'Failed';

export interface Worker {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  skills: string[];
  availability_status: 'available' | 'busy' | 'off_duty';
  base_location: string;
  base_lat: number;
  base_lon: number;
  assignment_status: string;
  is_demo: boolean;
  created_at: string;
}

export interface Site {
  id: number;
  name: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  is_demo: boolean;
}

export interface AssignmentHistory {
  id: number;
  from_status: string | null;
  to_status: string;
  reason: string;
  changed_by: string;
  created_at: string;
}

export interface Assignment {
  id: number;
  title: string;
  description: string;
  site: Site;
  date: string;
  start_time: string;
  end_time: string;
  required_workers: number;
  required_skills: string[];
  workers: Worker[];
  status: AssignmentStatus;
  weather_info?: WeatherResponse | null;
  route_info?: RouteResponse | null;
  decision_status?: DecisionStatus | string | null;
  decision_summary?: string | null;
  confidence?: ConfidenceLevel | null;
  approval_notes?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  history: AssignmentHistory[];
}

export interface WeatherMetrics {
  temperature_c: number | null;
  temperature_min_c?: number | null;
  temperature_max_c?: number | null;
  precipitation_probability_pct: number | null;
  rainfall_mm: number | null;
  wind_speed_kmh: number | null;
  weather_code: number | null;
  condition_summary: string;
}

export interface WeatherResponse {
  status: 'ok' | 'warning' | 'unavailable' | 'error';
  source: string;
  retrieval_timestamp: string;
  cached: boolean;
  cache_age_seconds: number;
  latitude: number;
  longitude: number;
  target_date: string;
  target_time?: string | null;
  weather?: WeatherMetrics | null;
  warnings: string[];
  error?: string | null;
  execution_id?: string;
}

export interface GeocodeMatch {
  display_name: string;
  latitude: number;
  longitude: number;
  place_type: string;
}

export interface GeocodeResponse {
  status: 'ok' | 'not_found' | 'error';
  source: string;
  retrieval_timestamp: string;
  cached: boolean;
  cache_age_seconds: number;
  query: string;
  matches: GeocodeMatch[];
  error?: string | null;
  execution_id?: string;
}

export interface RouteResponse {
  status: 'ok' | 'unavailable' | 'error';
  source: string;
  retrieval_timestamp: string;
  cached: boolean;
  cache_age_seconds: number;
  travel_profile: string;
  distance_km: number | null;
  estimated_duration_minutes: number | null;
  is_live_traffic: boolean;
  traffic_note: string;
  geometry?: {
    type: string;
    coordinates: [number, number][];
  } | null;
  warnings: string[];
  error?: string | null;
  execution_id?: string;
}

export interface DecisionResult {
  status: DecisionStatus;
  confidence: ConfidenceLevel;
  summary: string;
  reasons: string[];
  warnings: string[];
  travel_buffer_minutes: number;
  recommended_departure_time?: string | null;
  requires_manager_approval: boolean;
  suggested_actions: string[];
  policy_checks: Record<string, string>;
}

export interface ToolExecutionLog {
  id: string;
  conversation_id?: string | null;
  tool_name: string;
  input_params: Record<string, unknown>;
  output_data?: Record<string, unknown> | null;
  duration_ms: number;
  timestamp: string;
  status: ToolStatus;
  retry_count: number;
  error_details?: string | null;
  source: string;
}

export interface AgentChatResponse {
  conversation_id: string;
  configured: boolean;
  agent_mode: 'openrouter_live' | 'unconfigured' | 'provider_error';
  reply: string;
  confidence: ConfidenceLevel;
  decision?: DecisionResult | null;
  pending_assignment?: Assignment | null;
  tool_traces: ToolExecutionLog[];
  iterations_used: number;
  requires_clarification: boolean;
  error?: string | null;
}

export interface NotificationItem {
  id: number;
  type: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  is_read: boolean;
  related_assignment_id?: number | null;
  is_demo: boolean;
  created_at: string;
}

export interface AppSettings {
  openrouter_model: string;
  openrouter_base_url: string;
  agent_max_iterations: number;
  depot_name: string;
  depot_lat: number;
  depot_lon: number;
  travel_buffer_minutes: number;
  max_wind_kmh: number;
  max_precip_prob_pct: number;
  max_rainfall_mm: number;
  min_temp_c: number;
  max_temp_c: number;
  preferred_shift_start: string;
  preferred_shift_end: string;
  theme: 'dark' | 'light';
  openrouter_configured: boolean;
  openrouter_key_preview: string;
  weather_provider: string;
  routing_provider: string;
}

export interface DashboardStats {
  metrics: {
    total_assignments: number;
    active_assignments: number;
    available_technicians: number;
    total_technicians: number;
    pending_approvals: number;
    completed_assignments: number;
    weather_alerts: number;
    unread_notifications: number;
  };
  assignment_status_breakdown: { status: string; count: number }[];
  tool_execution_breakdown: { status: string; count: number }[];
  recent_assignments: Assignment[];
  recent_tool_activity: {
    id: string;
    tool_name: string;
    status: ToolStatus;
    duration_ms: number;
    source: string;
    timestamp: string;
  }[];
}

export interface DemoScenarioResult {
  scenario: string;
  label: string;
  summary: string;
  decision: DecisionResult;
  weather: WeatherResponse;
  live_weather_reference?: WeatherResponse;
  route: RouteResponse;
  availability: Record<string, unknown>;
  alternatives?: {
    status: string;
    alternatives: {
      date: string;
      start_time: string;
      end_time: string;
      available_count: number;
      suggested_worker_ids: number[];
      suggested_worker_names: string[];
    }[];
  } | null;
  pending_assignment?: Assignment | null;
  tool_traces: ToolExecutionLog[];
}
