import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, Check, CheckCheck, Info, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { NotificationItem } from '../types';
import { DemoBadge } from '../components/common/Badges';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUnreadCount } = useAppContext();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getNotifications();
      setItems(data);
      refreshUnreadCount();
    } finally {
      setLoading(false);
    }
  }, [refreshUnreadCount]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id: number) => {
    await api.markNotificationRead(id);
    await loadNotifications();
  };

  const markAllRead = async () => {
    await api.markAllNotificationsRead();
    await loadNotifications();
  };

  const visible = filter === 'unread' ? items.filter((n) => !n.is_read) : items;

  const iconForSeverity = (sev: string) => {
    if (sev === 'error') return <XCircle className="h-4 w-4 text-[#EF4444]" />;
    if (sev === 'warning') return <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />;
    if (sev === 'success') return <Check className="h-4 w-4 text-[#22C55E]" />;
    return <Info className="h-4 w-4 text-[#22D3EE]" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bell className="h-5 w-5 text-[#22D3EE]" />
            Operational Notifications & Alerts
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weather warnings, scheduling conflicts, route failures, approval requests, and API alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter(filter === 'all' ? 'unread' : 'all')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {filter === 'all' ? 'Show Unread Only' : 'Show All'}
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400">Loading notifications...</p>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-[#14233D]/60">
          No notifications in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.id}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                n.is_read
                  ? 'border-slate-200 bg-white/70 opacity-80 dark:border-slate-800 dark:bg-[#14233D]/35'
                  : 'border-[#3B82F6]/40 bg-white dark:border-[#3B82F6]/40 dark:bg-[#14233D]/80'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5">{iconForSeverity(n.severity)}</div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{n.title}</h3>
                    {n.is_demo && <DemoBadge />}
                    {!n.is_read && (
                      <span className="rounded-full bg-[#3B82F6] px-2 py-0.5 text-[10px] font-semibold text-white">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()} • {n.type}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                {n.related_assignment_id && (
                  <button
                    type="button"
                    onClick={() => navigate('/assignments')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    View Assignment
                  </button>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded-lg border border-[#3B82F6]/40 px-3 py-1.5 text-xs font-medium text-[#3B82F6] hover:bg-[#3B82F6]/10 dark:text-[#22D3EE]"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
