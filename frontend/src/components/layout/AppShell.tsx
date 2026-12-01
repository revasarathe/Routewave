import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bot,
  CalendarCheck2,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Search,
  Settings,
  Terminal,
  User,
  Users,
  X,
} from 'lucide-react';
import { RouteWaveLogo } from '../brand/RouteWaveLogo';
import { DemoBadge } from '../common/Badges';
import { useAppContext } from '../../hooks/useAppContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/dispatch', label: 'AI Dispatch', icon: Bot },
  { to: '/live', label: 'Live Operations', icon: Activity },
  { to: '/routes', label: 'Route Planner', icon: MapIcon },
  { to: '/workforce', label: 'Workforce', icon: Users },
  { to: '/assignments', label: 'Assignments', icon: CalendarCheck2 },
  { to: '/inspector', label: 'Tool Call Inspector', icon: Terminal },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, unreadNotifications, globalSearch, setGlobalSearch, backendOnline } = useAppContext();

  const currentItem =
    NAV_ITEMS.find((item) => (item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))) ||
    NAV_ITEMS[0];

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0B1220] dark:bg-[#061A1E] dark:text-[#D1E6EC]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-white/10 dark:bg-[#061A1E]/90 dark:backdrop-blur-2xl lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-white/10">
          <RouteWaveLogo variant="horizontal" theme={theme} className="h-9 w-auto" />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-teal-500/10 text-teal-700 dark:bg-teal-400/10 dark:text-[#2DD4BF] border border-teal-500/25'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#14233D]/60 border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.to === '/notifications' && unreadNotifications > 0 && (
                  <span className="rounded-full bg-[#E8C27A] px-2 py-0.5 text-[11px] font-semibold text-[#061A1E]">
                    {unreadNotifications}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">API Status</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={`h-2 w-2 rounded-full ${backendOnline ? 'bg-[#2DD4BF] shadow-[0_0_10px_rgba(45,212,191,0.65)]' : 'bg-[#FB7185]'}`}
              />
              {backendOnline ? 'Connected' : 'Offline'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Your Operations. Intelligently Connected.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation */}
        <header className="sticky top-3 z-30 mx-3 mb-2 flex h-16 items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/90 px-4 shadow-lg backdrop-blur-xl dark:border-white/10 dark:bg-[#0B2528]/80 lg:mx-5 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <RouteWaveLogo variant="icon" theme={theme} className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">{currentItem.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim()) {
                    navigate('/assignments');
                  }
                }}
                placeholder="Search assignments, sites, crew..."
                className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2DD4BF] focus:outline-none dark:border-white/10 dark:bg-[#061A1E]/60 dark:text-slate-100 lg:w-64"
              />
            </div>

            <span className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 xl:inline">
              {todayFormatted}
            </span>

            <DemoBadge />

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E8C27A] px-1 text-[10px] font-bold text-[#061A1E]">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-white/10 dark:bg-[#061A1E]/50 dark:hover:bg-white/10"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-500/15 text-teal-700 dark:text-[#2DD4BF]">
                <User className="h-3.5 w-3.5" />
              </div>
              <span className="hidden sm:inline">Ops Manager</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
};
