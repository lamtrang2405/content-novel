"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { runPipeline } from "@/lib/pipeline";
import JobCard from "./JobCard";
import AddJobModal from "./AddJobModal";
import { Plus, Play, Trash2, BarChart3, CheckCircle2, XCircle, Loader2, Download, Upload } from "lucide-react";
import toast from "react-hot-toast";

const API = typeof window !== "undefined" ? window.location.origin : "";

export default function Dashboard() {
  const { jobs, settings, setJobs, updateJob, removeJob, clearDone } = useStore();
  const [showModal, setShowModal] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const pending  = jobs.filter((j) => j.status === "pending").length;
  const running  = jobs.filter((j) => j.status === "running").length;
  const done     = jobs.filter((j) => j.status === "done").length;
  const failed   = jobs.filter((j) => j.status === "failed").length;

  const handleStartAll = async () => {
    const pendingJobs = jobs.filter((j) => j.status === "pending");
    if (!pendingJobs.length) { toast.error("No pending jobs"); return; }
    const activeKey =
      settings.scriptProvider === "gemini"  ? settings.geminiKey :
      settings.scriptProvider === "openai"  ? settings.openaiKey :
      settings.deepseekKey;
    if (!activeKey) {
      toast.error(`Set your ${settings.scriptProvider} API key in Settings first!`);
      return;
    }

    setIsRunning(true);
    toast.success(`Starting ${pendingJobs.length} jobs…`);

    // Run jobs sequentially to avoid overwhelming APIs
    for (const job of pendingJobs) {
      await runPipeline(
        job,
        settings,
        (patch) => { updateJob(job.id, patch); },
        // Live log getter — always reads current state, never stale closure
        () => useStore.getState().jobs.find((j) => j.id === job.id)?.logs ?? []
      );
    }

    setIsRunning(false);
    toast.success("All jobs complete!");
  };

  const handleRetry = async (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    updateJob(jobId, { status: "pending", progress: 0, error: "", currentStep: "", logs: [] });
    toast.success("Job reset to pending");
  };

  const handleLoadFromBackend = async () => {
    setSyncing(true);
    try {
      const res = await fetch(`${API}/api/jobs`);
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      setJobs(Array.isArray(data) ? data : []);
      toast.success(`Loaded ${Array.isArray(data) ? data.length : 0} jobs from backend`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load from backend");
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveToBackend = async () => {
    setSyncing(true);
    try {
      const res = await fetch(`${API}/api/jobs`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jobs),
      });
      if (!res.ok) throw new Error("Failed to save");
      toast.success(`Saved ${jobs.length} jobs to backend`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save to backend");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #1e293b" }}>
        <div>
          <h1 className="text-xl font-bold text-slate-100">Content Pipeline</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Novel (text) · Audio (script + voice) · Drama (full video: script → images → audio → render)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleLoadFromBackend}
            disabled={syncing}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white cursor-pointer btn-ripple
              transition-all duration-200 hover:brightness-110 active:scale-95 disabled:opacity-50"
            style={{ background: "#1e293b" }}
            title="Load jobs from backend / CMS"
          >
            <Download size={15} /> Load from backend
          </button>
          <button
            onClick={handleSaveToBackend}
            disabled={syncing || jobs.length === 0}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white cursor-pointer btn-ripple
              transition-all duration-200 hover:brightness-110 active:scale-95 disabled:opacity-50"
            style={{ background: "#1e293b" }}
            title="Save current jobs to backend"
          >
            <Upload size={15} /> Save to backend
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white cursor-pointer btn-ripple
              transition-all duration-200 hover:brightness-110 hover:scale-105 active:scale-95"
            style={{ background: "#1e293b" }}
          >
            <Plus size={15} /> Add Jobs
          </button>
          <button
            onClick={clearDone}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-200 cursor-pointer btn-ripple
              transition-all duration-200 hover:brightness-110 active:scale-95"
            style={{ background: "#1e293b" }}
          >
            <Trash2 size={15} /> Clear Done
          </button>
          <button
            onClick={handleStartAll}
            disabled={isRunning || pending === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white cursor-pointer btn-ripple
              transition-all duration-200 hover:scale-105 hover:shadow-lg hover:shadow-rose-900/50 active:scale-95
              disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            style={{ background: isRunning ? "#991b1b" : "#e11d48" }}
          >
            {isRunning ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
            {isRunning ? "Running…" : "START ALL"}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="px-6 py-3 grid grid-cols-4 gap-3 stagger">
        {[
          { label: "Total",   value: jobs.length, icon: BarChart3,    color: "text-slate-400",   ring: "" },
          { label: "Running", value: running,      icon: Loader2,      color: "text-yellow-400",  ring: running  > 0 ? "anim-pulse-ring" : "" },
          { label: "Done",    value: done,         icon: CheckCircle2, color: "text-emerald-400", ring: "" },
          { label: "Failed",  value: failed,       icon: XCircle,      color: "text-red-400",     ring: "" },
        ].map(({ label, value, icon: Icon, color, ring }) => (
          <div
            key={label}
            className={`rounded-xl px-4 py-3 flex items-center gap-3 anim-card ${ring}`}
            style={{ background: "#16213e" }}
          >
            <Icon size={18} className={`${color} ${label === "Running" && running > 0 ? "animate-spin" : ""}`} />
            <div>
              <div key={value} className={`text-lg font-bold ${color} anim-stat-pop`}>{value}</div>
              <div className="text-xs text-slate-500">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Pipeline flow indicator */}
      <div className="px-6 pb-2 flex items-center gap-1.5 text-xs flex-wrap stagger">
        {[
          { label: settings.scriptProvider === "gemini" ? "Gemini" : settings.scriptProvider === "openai" ? "OpenAI" : "DeepSeek", color: "bg-blue-700" },
          { label: "→", color: "" },
          { label: "Grok Images", color: "bg-violet-700" },
          { label: "→", color: "" },
          { label: "AI33 Audio", color: "bg-orange-700" },
          { label: "→", color: "" },
          { label: "FFmpeg Render", color: "bg-emerald-700" },
        ].map((item, i) =>
          item.color ? (
            <span key={i} className={`px-2 py-0.5 rounded text-white font-medium anim-pipe-step ${item.color}`}>{item.label}</span>
          ) : (
            <span key={i} className="text-slate-600 font-bold">{item.label}</span>
          )
        )}
        <span className="ml-2 text-slate-600">·</span>
        <span className="text-slate-500 ml-1">Video animation via FFmpeg Ken Burns</span>
      </div>

      {/* Job list */}
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center anim-page">
            <div className="text-5xl mb-4 anim-float select-none">🎬</div>
            <p className="text-slate-400 font-semibold text-base">No jobs yet</p>
            <p className="text-slate-600 text-sm mt-1">Click &ldquo;Add Jobs&rdquo; to get started</p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-5 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer btn-ripple
                transition-all duration-200 hover:scale-105 hover:shadow-lg hover:shadow-rose-900/40 active:scale-95"
            >
              + Add Your First Story
            </button>
          </div>
        ) : (
          <div className="stagger">
            {jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onRemove={() => removeJob(job.id)}
                onRetry={() => handleRetry(job.id)}
              />
            ))}
          </div>
        )}
      </div>

      {showModal && <AddJobModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
