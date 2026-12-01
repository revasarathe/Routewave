import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, CheckCircle2, Clock, Edit, Plus, ShieldCheck, X, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { Assignment, Site, Worker } from '../types';
import {
  ConfidenceBadge,
  ConfirmDialog,
  DecisionBadge,
  DemoBadge,
  StatusBadge,
} from '../components/common/Badges';

export const AssignmentsPage: React.FC = () => {
  const { globalSearch, refreshUnreadCount } = useAppContext();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [selected, setSelected] = useState<Assignment | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Create / Reschedule Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [siteId, setSiteId] = useState<number>(1);
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('13:00');
  const [requiredWorkers, setRequiredWorkers] = useState(2);
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<number[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Confirmation Dialog state
  const [confirmAction, setConfirmAction] = useState<{
    assignment: Assignment;
    action: 'approve' | 'In Progress' | 'Completed' | 'Cancelled';
    title: string;
    description: string;
    danger?: boolean;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [asgns, stList, wrkList] = await Promise.all([
        api.getAssignments({ status: statusFilter || undefined }),
        api.getSites(),
        api.getWorkers(),
      ]);
      setAssignments(asgns);
      setSites(stList);
      setWorkers(wrkList);
      if (stList.length > 0 && !siteId) setSiteId(stList[0].id);
      if (selected) {
        const refreshed = asgns.find((a) => a.id === selected.id) || null;
        setSelected(refreshed);
      } else if (asgns.length > 0) {
        setSelected(asgns[0]);
      }
      refreshUnreadCount();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, refreshUnreadCount]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredAssignments = assignments.filter((a) => {
    if (!globalSearch.trim()) return true;
    const q = globalSearch.toLowerCase();
    return (
      a.title.toLowerCase().includes(q) ||
      a.site.name.toLowerCase().includes(q) ||
      a.status.toLowerCase().includes(q)
    );
  });

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setSiteId(sites[0]?.id || 1);
    setDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    setStartTime('10:00');
    setEndTime('13:00');
    setRequiredWorkers(1);
    setSelectedWorkerIds([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (a: Assignment) => {
    setEditing(a);
    setTitle(a.title);
    setDescription(a.description);
    setSiteId(a.site.id);
    setDate(a.date);
    setStartTime(a.start_time);
    setEndTime(a.end_time);
    setRequiredWorkers(a.required_workers);
    setSelectedWorkerIds(a.workers.map((w) => w.id));
    setFormError(null);
    setModalOpen(true);
  };

  const toggleWorkerId = (id: number) => {
    setSelectedWorkerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 3) {
      setFormError('Title must be at least 3 characters.');
      return;
    }
    if (endTime <= startTime) {
      setFormError('End time must be after start time.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const res = await api.updateAssignment(editing.id, {
          title: title.trim(),
          description: description.trim(),
          date,
          start_time: startTime,
          end_time: endTime,
          required_workers: requiredWorkers,
          worker_ids: selectedWorkerIds,
          reason: 'Updated via Assignments console',
        });
        setSelected(res);
        setBanner(`Assignment #${res.id} updated.`);
      } else {
        const res = await api.createAssignment({
          title: title.trim(),
          description: description.trim(),
          site_id: siteId,
          date,
          start_time: startTime,
          end_time: endTime,
          required_workers: requiredWorkers,
          worker_ids: selectedWorkerIds,
          status: 'Pending Approval',
        });
        setSelected(res);
        setBanner(`Assignment #${res.id} created as Pending Approval.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    setError(null);
    try {
      let updated: Assignment;
      if (confirmAction.action === 'approve') {
        updated = await api.approveAssignment(confirmAction.assignment.id, 'Approved by Operations Manager');
        setBanner(`Assignment #${updated.id} approved and confirmed.`);
      } else {
        updated = await api.updateAssignment(confirmAction.assignment.id, {
          status: confirmAction.action,
          reason: `Transitioned to ${confirmAction.action} by Operations Manager`,
        });
        setBanner(`Assignment #${updated.id} marked as ${updated.status}.`);
      }
      setSelected(updated);
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
      setConfirmAction(null);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CalendarCheck2 className="h-5 w-5 text-[#22D3EE]" />
            Dispatch Assignments & Approval Queue
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All assignments enforce double-booking validation and require explicit manager approval before confirmation.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          >
            <option value="">All Statuses</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Confirmed">Confirmed</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Rescheduled">Rescheduled</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            New Assignment
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-400">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Assignment List */}
        <div className="space-y-3 lg:col-span-6">
          {loading ? (
            <p className="text-xs text-slate-400">Loading assignments...</p>
          ) : filteredAssignments.length === 0 ? (
            <p className="text-xs text-slate-400">No assignments found.</p>
          ) : (
            filteredAssignments.map((a) => (
              <div
                key={a.id}
                onClick={() => setSelected(a)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  selected?.id === a.id
                    ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-[#14233D]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-400">#{a.id}</span>
                      <h3 className="text-sm font-semibold">{a.title}</h3>
                      {a.is_demo && <DemoBadge />}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {a.site.name} • {a.date} ({a.start_time}–{a.end_time})
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Crew: {a.workers.length}/{a.required_workers} assigned
                  </span>
                  {a.decision_status && <DecisionBadge status={a.decision_status} />}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Assignment Detail & Actions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 lg:col-span-6">
          {selected ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold">{selected.title}</h3>
                    {selected.is_demo && <DemoBadge />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">{selected.site.address}</p>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              {selected.description && (
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{selected.description}</p>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700/60">
                <div>
                  <p className="text-slate-400">Date & Window</p>
                  <p className="mt-0.5 font-semibold">
                    {selected.date} • {selected.start_time}–{selected.end_time}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Assigned Crew</p>
                  <p className="mt-0.5 font-semibold">
                    {selected.workers.map((w) => w.name.replace(' [DEMO]', '')).join(', ') || 'None'}
                  </p>
                </div>
              </div>

              {(selected.decision_status || selected.confidence) && (
                <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700/60">
                  <div className="flex flex-wrap items-center gap-2">
                    {selected.decision_status && <DecisionBadge status={selected.decision_status} />}
                    {selected.confidence && <ConfidenceBadge confidence={selected.confidence} />}
                  </div>
                  {selected.decision_summary && <p className="mt-2 text-slate-300">{selected.decision_summary}</p>}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                {['Draft', 'Pending Approval', 'Rescheduled'].includes(selected.status) && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        assignment: selected,
                        action: 'approve',
                        title: 'Approve & Confirm Assignment',
                        description: `Confirm "${selected.title}" on ${selected.date}? Conflicts will be re-validated transactionally.`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Approve & Confirm
                  </button>
                )}

                {selected.status === 'Confirmed' && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        assignment: selected,
                        action: 'In Progress',
                        title: 'Start Field Assignment',
                        description: `Mark "${selected.title}" as In Progress?`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Mark In Progress
                  </button>
                )}

                {selected.status === 'In Progress' && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        assignment: selected,
                        action: 'Completed',
                        title: 'Complete Assignment',
                        description: `Mark "${selected.title}" as Completed?`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Completed
                  </button>
                )}

                {!['Completed', 'Cancelled'].includes(selected.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditModal(selected)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Edit className="h-3.5 w-3.5" />
                      Edit / Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          assignment: selected,
                          action: 'Cancelled',
                          title: 'Cancel Assignment',
                          description: `Are you sure you want to cancel "${selected.title}"?`,
                          danger: true,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  </>
                )}
              </div>

              {/* History */}
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Audit History
                </h4>
                <div className="space-y-2">
                  {selected.history.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700/60"
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>
                          {h.from_status ? `${h.from_status} → ` : ''}
                          {h.to_status}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {h.reason} • by {h.changed_by}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              Select an assignment to inspect details and manage approvals.
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Assignment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border border-slate-700 bg-white p-6 shadow-2xl dark:bg-[#14233D]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editing ? `Edit / Reschedule #${editing.id}` : 'New Dispatch Assignment'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                {formError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium">Assignment Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Outdoor Exhibition Audio Rigging"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>

            {!editing && (
              <div>
                <label className="mb-1 block text-xs font-medium">Site *</label>
                <select
                  value={siteId}
                  onChange={(e) => setSiteId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Date *</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Start *</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">End *</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Required Workers</label>
              <input
                type="number"
                min={1}
                max={20}
                value={requiredWorkers}
                onChange={(e) => setRequiredWorkers(Number(e.target.value))}
                className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium">Assign Technicians (overlap checked)</label>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-700/60 p-2">
                {workers.map((w) => (
                  <label key={w.id} className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-slate-800/40">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedWorkerIds.includes(w.id)}
                        onChange={() => toggleWorkerId(w.id)}
                      />
                      <span>{w.name}</span>
                    </span>
                    <span className="text-[10px] text-slate-400">{w.availability_status}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? 'Validating...' : editing ? 'Save Changes' : 'Create (Pending Approval)'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        danger={confirmAction?.danger}
        onConfirm={runConfirmedAction}
        onCancel={() => setConfirmAction(null)}
        loading={actionLoading}
      />
    </div>
  );
};
