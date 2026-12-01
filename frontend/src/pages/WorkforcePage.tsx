import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, MapPin, Phone, Plus, Search, UserCheck, Users, X } from 'lucide-react';
import { api } from '../services/api';
import type { Worker } from '../types';
import { DemoBadge, StatusBadge } from '../components/common/Badges';

const AVAILABLE_SKILLS = ['Electrical', 'AV Setup', 'Rigging', 'Solar', 'Networking', 'HVAC', 'Generator', 'Site Safety', 'Lighting', 'Telemetry'];

export const WorkforcePage: React.FC = () => {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  const [workerHistory, setWorkerHistory] = useState<
    { id: number; title: string; site_name: string; date: string; start_time: string; end_time: string; status: string; is_demo: boolean }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formRole, setFormRole] = useState('Field Technician');
  const [formBaseLocation, setFormBaseLocation] = useState('Indore Central Depot');
  const [formAvailability, setFormAvailability] = useState<'available' | 'busy' | 'off_duty'>('available');
  const [formSkills, setFormSkills] = useState<string[]>(['Electrical']);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getWorkers({
        search: search || undefined,
        availability_status: statusFilter || undefined,
        skill: skillFilter || undefined,
      });
      setWorkers(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, skillFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const selectWorker = async (w: Worker) => {
    setSelectedWorker(w);
    try {
      const hist = await api.getWorkerAssignments(w.id);
      setWorkerHistory(hist);
    } catch {
      setWorkerHistory([]);
    }
  };

  const openAddModal = () => {
    setEditingWorker(null);
    setFormName('');
    setFormEmail('');
    setFormPhone('+91-98260-');
    setFormRole('Field Technician');
    setFormBaseLocation('Indore Central Depot');
    setFormAvailability('available');
    setFormSkills(['Electrical']);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (w: Worker) => {
    setEditingWorker(w);
    setFormName(w.name);
    setFormEmail(w.email);
    setFormPhone(w.phone);
    setFormRole(w.role);
    setFormBaseLocation(w.base_location);
    setFormAvailability(w.availability_status);
    setFormSkills(w.skills);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleSkill = (skill: string) => {
    setFormSkills((prev) => (prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]));
  };

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (formName.trim().length < 2) {
      setFormError('Worker name must be at least 2 characters.');
      return;
    }
    if (!editingWorker && !formEmail.includes('@')) {
      setFormError('Valid email address is required.');
      return;
    }
    if (formSkills.length === 0) {
      setFormError('Select at least one skill.');
      return;
    }

    setSaving(true);
    try {
      if (editingWorker) {
        const updated = await api.updateWorker(editingWorker.id, {
          name: formName.trim(),
          phone: formPhone.trim(),
          role: formRole.trim(),
          base_location: formBaseLocation.trim(),
          availability_status: formAvailability,
          skills: formSkills,
        });
        if (selectedWorker?.id === updated.id) setSelectedWorker(updated);
      } else {
        await api.createWorker({
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          role: formRole.trim(),
          base_location: formBaseLocation.trim(),
          availability_status: formAvailability,
          skills: formSkills,
          base_lat: 22.7196,
          base_lon: 75.8577,
          is_demo: false,
        });
      }
      setModalOpen(false);
      await loadWorkers();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Users className="h-5 w-5 text-[#22D3EE]" />
            Field Workforce Directory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage technician profiles, skills, availability, and verified assignment history. Sample records are labelled DEMO DATA.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add Technician
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, role, depot..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
        >
          <option value="">All Availability</option>
          <option value="available">Available</option>
          <option value="busy">Busy</option>
          <option value="off_duty">Off Duty</option>
        </select>
        <select
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
        >
          <option value="">All Skills</option>
          {AVAILABLE_SKILLS.map((sk) => (
            <option key={sk} value={sk}>
              {sk}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-400">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Worker List */}
        <div className="space-y-3 lg:col-span-7">
          {loading ? (
            <p className="text-xs text-slate-400">Loading workforce records...</p>
          ) : workers.length === 0 ? (
            <p className="text-xs text-slate-400">No technicians match your filters.</p>
          ) : (
            workers.map((w) => (
              <div
                key={w.id}
                onClick={() => selectWorker(w)}
                className={`cursor-pointer rounded-xl border p-4 transition ${
                  selectedWorker?.id === w.id
                    ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                    : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-[#14233D]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{w.name}</h3>
                      {w.is_demo && <DemoBadge />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {w.role} • {w.base_location}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        w.availability_status === 'available'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : w.availability_status === 'busy'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-slate-500/20 text-slate-400'
                      }`}
                    >
                      {w.availability_status}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(w);
                      }}
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      title="Edit technician"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {w.skills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#0B1220] dark:text-slate-300"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Worker Detail Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 lg:col-span-5">
          {selectedWorker ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold">{selectedWorker.name}</h3>
                    {selectedWorker.is_demo && <DemoBadge />}
                  </div>
                  <p className="text-xs text-slate-400">{selectedWorker.role}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedWorker)}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Edit
                </button>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700/60">
                <p className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>{selectedWorker.email}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>{selectedWorker.phone || 'Not listed'}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>{selectedWorker.base_location}</span>
                </p>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Assignment History ({workerHistory.length})
                </h4>
                {workerHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">No assignments linked to this technician yet.</p>
                ) : (
                  <div className="space-y-2">
                    {workerHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700/60"
                      >
                        <div>
                          <p className="font-medium">{h.title}</p>
                          <p className="text-[11px] text-slate-400">
                            {h.site_name} • {h.date} ({h.start_time}–{h.end_time})
                          </p>
                        </div>
                        <StatusBadge status={h.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-slate-400">
              <Users className="mb-2 h-8 w-8 opacity-40" />
              Select a technician to view contact details, skills, and assignment history.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveWorker}
            className="w-full max-w-lg space-y-4 rounded-xl border border-slate-700 bg-white p-6 shadow-2xl dark:bg-[#14233D]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingWorker ? 'Edit Technician' : 'Add New Technician'}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Full Name *</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Email *</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  disabled={Boolean(editingWorker)}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Phone</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Role</label>
                <input
                  type="text"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Base Location</label>
                <input
                  type="text"
                  value={formBaseLocation}
                  onChange={(e) => setFormBaseLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Availability</label>
                <select
                  value={formAvailability}
                  onChange={(e) => setFormAvailability(e.target.value as 'available' | 'busy' | 'off_duty')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
                >
                  <option value="available">Available</option>
                  <option value="busy">Busy</option>
                  <option value="off_duty">Off Duty</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium">Skills *</label>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_SKILLS.map((sk) => {
                  const active = formSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => toggleSkill(sk)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                          : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sk}
                    </button>
                  );
                })}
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
                {saving ? 'Saving...' : editingWorker ? 'Save Changes' : 'Create Technician'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
