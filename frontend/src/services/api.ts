import type {
  AgentChatResponse,
  AppSettings,
  Assignment,
  DashboardStats,
  DemoScenarioResult,
  GeocodeResponse,
  NotificationItem,
  RouteResponse,
  Site,
  ToolExecutionLog,
  WeatherResponse,
  Worker,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = (data && (data.detail || data.error || data.message)) || `HTTP ${res.status}`;
      throw new ApiError(msg, res.status);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if ((err as Error).name === 'AbortError') {
      throw new ApiError('Request timed out while waiting for RouteWave backend.', 408);
    }
    throw new ApiError((err as Error).message || 'Network error', 0);
  } finally {
    window.clearTimeout(timeout);
  }
}

export const api = {
  health: () => request<{ status: string; openrouter_configured: boolean; database: string }>('/api/health'),
  getDashboardStats: () => request<DashboardStats>('/api/dashboard/stats'),

  // Agent
  sendAgentMessage: (message: string, conversation_id?: string | null) =>
    request<AgentChatResponse>('/api/agent/chat', {
      method: 'POST',
      body: JSON.stringify({ message, conversation_id }),
    }),

  // Weather & Routing
  getWeather: (payload: { latitude: number; longitude: number; target_date: string; time?: string }) =>
    request<WeatherResponse>('/api/weather', { method: 'POST', body: JSON.stringify(payload) }),
  geocode: (query: string, limit = 4) =>
    request<GeocodeResponse>('/api/routes/geocode', { method: 'POST', body: JSON.stringify({ query, limit }) }),
  calculateRoute: (payload: {
    origin_lat: number;
    origin_lon: number;
    destination_lat: number;
    destination_lon: number;
    travel_profile: 'driving' | 'walking' | 'cycling';
  }) => request<RouteResponse>('/api/routes', { method: 'POST', body: JSON.stringify(payload) }),

  // Workers & Sites
  getWorkers: (params?: { search?: string; availability_status?: string; skill?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.availability_status) qs.set('availability_status', params.availability_status);
    if (params?.skill) qs.set('skill', params.skill);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Worker[]>(`/api/workers${suffix}`);
  },
  createWorker: (payload: Partial<Worker>) =>
    request<Worker>('/api/workers', { method: 'POST', body: JSON.stringify(payload) }),
  updateWorker: (id: number, payload: Partial<Worker>) =>
    request<Worker>(`/api/workers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getWorkerAssignments: (id: number) =>
    request<
      {
        id: number;
        title: string;
        site_name: string;
        date: string;
        start_time: string;
        end_time: string;
        status: string;
        is_demo: boolean;
      }[]
    >(`/api/workers/${id}/assignments`),
  getSites: () => request<Site[]>('/api/sites'),

  // Assignments
  getAssignments: (params?: { status?: string; date?: string; location?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.date) qs.set('date', params.date);
    if (params?.location) qs.set('location', params.location);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Assignment[]>(`/api/assignments${suffix}`);
  },
  createAssignment: (payload: Record<string, unknown>) =>
    request<Assignment>('/api/assignments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAssignment: (id: number, payload: Record<string, unknown>) =>
    request<Assignment>(`/api/assignments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  approveAssignment: (id: number, approval_notes = '', worker_ids?: number[]) =>
    request<Assignment>(`/api/assignments/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approval_notes, worker_ids }),
    }),

  // Tool Call Inspector
  getToolLogs: (params?: { tool_name?: string; status?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.tool_name) qs.set('tool_name', params.tool_name);
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ToolExecutionLog[]>(`/api/tool-logs${suffix}`);
  },

  // Notifications
  getNotifications: () => request<NotificationItem[]>('/api/notifications'),
  markNotificationRead: (id: number) =>
    request<NotificationItem>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    request<{ status: string }>('/api/notifications/read-all', { method: 'POST' }),

  // Settings
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (payload: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  // Demo Mode
  runDemoScenario: (scenarioId: 'successful_dispatch' | 'weather_warning' | 'workforce_conflict') =>
    request<DemoScenarioResult>(`/api/demo/run/${scenarioId}`, { method: 'POST' }),
};
