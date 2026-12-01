import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './hooks/useAppContext';
import { AppShell } from './components/layout/AppShell';

const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then(({ OverviewPage }) => ({ default: OverviewPage }))
);
const AiDispatchPage = lazy(() =>
  import('./pages/AiDispatchPage').then(({ AiDispatchPage }) => ({ default: AiDispatchPage }))
);
const LiveOperationsPage = lazy(() =>
  import('./pages/LiveOperationsPage').then(({ LiveOperationsPage }) => ({ default: LiveOperationsPage }))
);
const RoutePlannerPage = lazy(() =>
  import('./pages/RoutePlannerPage').then(({ RoutePlannerPage }) => ({ default: RoutePlannerPage }))
);
const WorkforcePage = lazy(() =>
  import('./pages/WorkforcePage').then(({ WorkforcePage }) => ({ default: WorkforcePage }))
);
const AssignmentsPage = lazy(() =>
  import('./pages/AssignmentsPage').then(({ AssignmentsPage }) => ({ default: AssignmentsPage }))
);
const ToolInspectorPage = lazy(() =>
  import('./pages/ToolInspectorPage').then(({ ToolInspectorPage }) => ({ default: ToolInspectorPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then(({ NotificationsPage }) => ({ default: NotificationsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then(({ SettingsPage }) => ({ default: SettingsPage }))
);

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell>
          <Suspense
            fallback={
              <div role="status" aria-live="polite" className="p-6 text-sm text-slate-500">
                Loading page...
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/dispatch" element={<AiDispatchPage />} />
              <Route path="/live" element={<LiveOperationsPage />} />
              <Route path="/routes" element={<RoutePlannerPage />} />
              <Route path="/workforce" element={<WorkforcePage />} />
              <Route path="/assignments" element={<AssignmentsPage />} />
              <Route path="/inspector" element={<ToolInspectorPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AppShell>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
