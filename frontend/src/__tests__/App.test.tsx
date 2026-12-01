import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RouteWaveLogo } from '../components/brand/RouteWaveLogo';
import { DecisionBadge, ConfidenceBadge, StatusBadge, ToolStatusBadge } from '../components/common/Badges';
import { SettingsPage } from '../pages/SettingsPage';
import { AppProvider } from '../hooks/useAppContext';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';

describe('RouteWave Branding & Badges', () => {
  it('renders original RouteWave horizontal and icon SVG logos', () => {
    const { rerender } = render(<RouteWaveLogo variant="horizontal" theme="dark" />);
    expect(screen.getByRole('img', { name: /RouteWave/i })).toBeInTheDocument();

    rerender(<RouteWaveLogo variant="icon" theme="light" />);
    expect(screen.getByRole('img', { name: /RouteWave Icon/i })).toBeInTheDocument();
  });

  it('renders decision, confidence, assignment, and tool status badges', () => {
    render(
      <div>
        <DecisionBadge status="FEASIBLE" />
        <ConfidenceBadge confidence="HIGH" />
        <StatusBadge status="Pending Approval" />
        <ToolStatusBadge status="Success" />
      </div>
    );
    expect(screen.getByText('FEASIBLE')).toBeInTheDocument();
    expect(screen.getByText('Confidence: HIGH')).toBeInTheDocument();
    expect(screen.getByText('Pending Approval')).toBeInTheDocument();
    expect(screen.getByText('Success')).toBeInTheDocument();
  });

  it('keeps global operations navigation and demo context visible', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/settings')) {
        return new Response(JSON.stringify({ theme: 'dark' }), { status: 200 });
      }
      if (url.includes('/api/dashboard/stats')) {
        return new Response(JSON.stringify({ metrics: { unread_notifications: 2 } }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <AppShell>
            <div>Operations content</div>
          </AppShell>
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Connected')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AI Dispatch' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tool Call Inspector' })).toBeInTheDocument();
    expect(screen.getByText('DEMO DATA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });
});

describe('SettingsPage API integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads settings without exposing raw secrets', async () => {
    const mockSettings = {
      openrouter_model: 'openai/gpt-4o-mini',
      openrouter_base_url: 'https://openrouter.ai/api/v1',
      agent_max_iterations: 8,
      depot_name: 'Indore Central Depot',
      depot_lat: 22.7196,
      depot_lon: 75.8577,
      travel_buffer_minutes: 20,
      max_wind_kmh: 35,
      max_precip_prob_pct: 60,
      max_rainfall_mm: 5,
      min_temp_c: 5,
      max_temp_c: 42,
      preferred_shift_start: '08:00',
      preferred_shift_end: '19:00',
      theme: 'dark',
      openrouter_configured: false,
      openrouter_key_preview: 'Not configured',
      weather_provider: 'Open-Meteo',
      routing_provider: 'OSRM',
    };

    const mockStats = {
      metrics: {
        total_assignments: 3,
        active_assignments: 2,
        available_technicians: 6,
        total_technicians: 7,
        pending_approvals: 1,
        completed_assignments: 0,
        weather_alerts: 0,
        unread_notifications: 2,
      },
      assignment_status_breakdown: [],
      tool_execution_breakdown: [],
      recent_assignments: [],
      recent_tool_activity: [],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/settings')) {
        return new Response(JSON.stringify(mockSettings), { status: 200 });
      }
      if (url.includes('/api/dashboard/stats')) {
        return new Response(JSON.stringify(mockStats), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    });

    render(
      <MemoryRouter>
        <AppProvider>
          <SettingsPage />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Platform & Operational Policy Settings')).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue('Indore Central Depot')).toBeInTheDocument();
    expect(screen.getAllByText(/Not Configured/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/kept strictly server-side/i)).toBeInTheDocument();
  });
});
