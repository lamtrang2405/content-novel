"use client";

import { useState, useEffect, useCallback } from "react";
import { Briefcase, Settings, Plus, Trash2, Pencil, Loader2, Save, X } from "lucide-react";
import toast from "react-hot-toast";
import type { StoryJob, AppSettings, JobStatus } from "@/lib/store";

const API = typeof window !== "undefined" ? window.location.origin : "";

export default function CmsPage() {
  const [tab, setTab] = useState<"jobs" | "settings">("jobs");
  const [jobs, setJobs] = useState<StoryJob[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddJob, setShowAddJob] = useState(false);
  const [formJob, setFormJob] = useState({ title: "", genre: "ngôn tình", numChapters: 30, hook: "" });
  const [localSettings, setLocalSettings] = useState<Partial<AppSettings>>({});

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/jobs`);
      if (!res.ok) throw new Error("Failed to load jobs");
      const data = await res.json();
      setJobs(Array.isArray(data) ? data : []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load jobs");
      setJobs([]);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/settings`);
      if (!res.ok) throw new Error("Failed to load settings");
      const data = await res.json();
      setSettings(data);
      setLocalSettings(data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load settings");
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchJobs(), fetchSettings()]).finally(() => setLoading(false));
  }, [fetchJobs, fetchSettings]);

  useEffect(() => {
    if (settings) setLocalSettings(settings);
  }, [settings]);

  const handleAddJob = async () => {
    if (!formJob.title.trim()) {
      toast.error("Title is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formJob.title.trim(),
          genre: formJob.genre.trim(),
          numChapters: Number(formJob.numChapters) || 30,
          hook: formJob.hook.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to add job");
      }
      const created = await res.json();
      setJobs((prev) => [...prev, created]);
      setFormJob({ title: "", genre: "ngôn tình", numChapters: 30, hook: "" });
      setShowAddJob(false);
      toast.success("Job added");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add job");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateJob = async (id: string, patch: Partial<StoryJob>) => {
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/jobs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update job");
      }
      const updated = await res.json();
      setJobs((prev) => prev.map((j) => (j.id === id ? updated : j)));
      setEditingId(null);
      toast.success("Job updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update job");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteJob = async (id: string) => {
    if (!confirm("Delete this job?")) return;
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/jobs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      setJobs((prev) => prev.filter((j) => j.id !== id));
      setEditingId(null);
      toast.success("Job deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete job");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(localSettings),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save settings");
      }
      const updated = await res.json();
      setSettings(updated);
      setLocalSettings(updated);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const statusColors: Record<JobStatus, string> = {
    pending: "bg-slate-700 text-slate-300",
    running: "bg-amber-900/50 text-amber-300",
    done: "bg-emerald-900/50 text-emerald-300",
    failed: "bg-red-900/50 text-red-300",
  };

  if (loading && jobs.length === 0 && !settings) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {[
          { id: "jobs" as const, label: "Jobs", icon: Briefcase },
          { id: "settings" as const, label: "Settings", icon: Settings },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              tab === id
                ? "bg-rose-600 text-white shadow-lg shadow-rose-900/30"
                : "bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700"
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Jobs tab */}
      {tab === "jobs" && (
        <div className="space-y-4 anim-page">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">
              {jobs.length} job{jobs.length !== 1 ? "s" : ""} stored in backend. Sync or run from main app.
            </p>
            <button
              onClick={() => setShowAddJob(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors"
            >
              <Plus size={16} />
              Add Job
            </button>
          </div>

          <div className="rounded-xl overflow-hidden border border-slate-700/80">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-700" style={{ background: "#16213e" }}>
                    <th className="px-4 py-3 font-semibold">Title</th>
                    <th className="px-4 py-3 font-semibold">Genre</th>
                    <th className="px-4 py-3 font-semibold">Chapters</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Progress</th>
                    <th className="px-4 py-3 font-semibold w-24">Actions</th>
                  </tr>
                </thead>
                <tbody style={{ background: "#12121f" }}>
                  {jobs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No jobs yet. Add one or import from the main app.
                      </td>
                    </tr>
                  ) : (
                    jobs.map((job) => (
                      <tr key={job.id} className="border-b border-slate-800/80 hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          {editingId === job.id ? (
                            <input
                              type="text"
                              defaultValue={job.title}
                              onBlur={(e) => {
                                const v = e.target.value.trim();
                                if (v && v !== job.title) handleUpdateJob(job.id, { title: v });
                              }}
                              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                              className="w-full rounded px-2 py-1 text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                            />
                          ) : (
                            <span className="font-medium text-slate-100">{job.title}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-400">{job.genre}</td>
                        <td className="px-4 py-3 text-slate-400">{job.numChapters}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[job.status]}`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400">{job.progress}%</td>
                        <td className="px-4 py-3 flex items-center gap-1">
                          <button
                            onClick={() => setEditingId(editingId === job.id ? null : job.id)}
                            className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-amber-400 transition-colors"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteJob(job.id)}
                            disabled={saving}
                            className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-red-400 transition-colors disabled:opacity-50"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Settings tab */}
      {tab === "settings" && settings && (
        <div className="space-y-6 anim-page">
          <p className="text-sm text-slate-500">
            Pipeline options and defaults. API keys can also be set here (stored in backend). For local-only keys, use the main app Settings.
          </p>
          <div className="rounded-xl border border-slate-700/80 overflow-hidden" style={{ background: "#16213e" }}>
            <div className="px-5 py-4 border-b border-slate-700">
              <h2 className="text-sm font-bold text-slate-100">Pipeline options</h2>
            </div>
            <div className="p-5 space-y-4" style={{ background: "#12121f" }}>
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">Script provider</label>
                <select
                  value={localSettings.scriptProvider ?? settings.scriptProvider}
                  onChange={(e) => setLocalSettings((s) => ({ ...s, scriptProvider: e.target.value as AppSettings["scriptProvider"] }))}
                  className="w-full max-w-xs rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="deepseek">DeepSeek</option>
                  <option value="gemini">Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">Image provider</label>
                <select
                  value={localSettings.imageProvider ?? settings.imageProvider}
                  onChange={(e) => setLocalSettings((s) => ({ ...s, imageProvider: e.target.value as "gemini" | "grok" }))}
                  className="w-full max-w-xs rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="gemini">Gemini Imagen</option>
                  <option value="grok">Grok</option>
                </select>
              </div>
              <div className="flex gap-6 flex-wrap">
                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1">Max scenes per chapter</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={localSettings.maxScenes ?? settings.maxScenes}
                    onChange={(e) => setLocalSettings((s) => ({ ...s, maxScenes: Number(e.target.value) || 6 }))}
                    className="w-24 rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1">Concurrency</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={localSettings.concurrency ?? settings.concurrency}
                    onChange={(e) => setLocalSettings((s) => ({ ...s, concurrency: Number(e.target.value) || 3 }))}
                    className="w-24 rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>
              </div>
              <button
                onClick={handleSaveSettings}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                Save settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add job modal */}
      {showAddJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center anim-modal-backdrop"
          style={{ background: "rgba(0,0,0,0.75)" }}
          onClick={() => setShowAddJob(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-6 anim-modal-panel"
            style={{ background: "#16213e", border: "1px solid #1e293b" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-100 mb-4">Add job</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Title *</label>
                <input
                  type="text"
                  value={formJob.title}
                  onChange={(e) => setFormJob((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                  placeholder="Story title"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Genre</label>
                <input
                  type="text"
                  value={formJob.genre}
                  onChange={(e) => setFormJob((f) => ({ ...f, genre: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Chapters</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formJob.numChapters}
                  onChange={(e) => setFormJob((f) => ({ ...f, numChapters: Number(e.target.value) || 30 }))}
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Hook (optional)</label>
                <textarea
                  value={formJob.hook}
                  onChange={(e) => setFormJob((f) => ({ ...f, hook: e.target.value }))}
                  rows={2}
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 bg-slate-800 border border-slate-600 outline-none focus:ring-1 focus:ring-rose-500 resize-none"
                  placeholder="Plot hook for AI"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={handleAddJob}
                disabled={saving || !formJob.title.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                Add
              </button>
              <button
                onClick={() => setShowAddJob(false)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium"
              >
                <X size={16} />
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
