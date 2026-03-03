"use client";
import { StoryJob, OutputType } from "@/lib/store";
import { ChevronDown, ChevronUp, Trash2, FolderOpen, RefreshCw, ImageIcon, Copy, BookOpen, Mic, Film } from "lucide-react";
import { useState, useEffect } from "react";
import toast from "react-hot-toast";

interface Props {
  job: StoryJob;
  onRemove: () => void;
  onRetry: () => void;
}

const STATUS_COLOR: Record<string, string> = {
  pending: "text-slate-400 bg-slate-800",
  running: "text-yellow-400 bg-yellow-900/30",
  done:    "text-emerald-400 bg-emerald-900/30",
  failed:  "text-red-400 bg-red-900/30",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "● PENDING",
  running: "⏳ RUNNING",
  done:    "✅ DONE",
  failed:  "❌ FAILED",
};

const OUTPUT_TYPE_CONFIG: Record<OutputType, { label: string; icon: React.ReactNode; short: string }> = {
  novel: { label: "AI Novel", icon: <BookOpen size={12} />, short: "Novel" },
  audio: { label: "AI Audio", icon: <Mic size={12} />, short: "Audio" },
  drama: { label: "AI Drama", icon: <Film size={12} />, short: "Drama" },
};

export default function JobCard({ job, onRemove, onRetry }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [thumbFull, setThumbFull] = useState(false);
  const [thumbKey, setThumbKey] = useState(0);

  // Auto-expand when job starts running so user sees live logs
  useEffect(() => {
    if (job.status === "running") setExpanded(true);
    if (job.status === "done" || job.status === "failed") setExpanded(true);
  }, [job.status]);

  // Trigger reveal animation when thumbnail URL first arrives
  useEffect(() => {
    if (job.thumbnailUrl) setThumbKey((k) => k + 1);
  }, [job.thumbnailUrl]);

  const progressColor =
    job.status === "done"    ? "bg-emerald-500" :
    job.status === "failed"  ? "bg-red-500" :
    job.status === "running" ? "bg-rose-500" :
    "bg-slate-600";

  const typeConfig = OUTPUT_TYPE_CONFIG[job.outputType ?? "drama"];
  const hasThumbnail = (job.outputType === "drama" || !job.outputType) && Boolean(job.thumbnailUrl);

  return (
    <>
      <div
        className="rounded-xl border mb-3 overflow-hidden anim-card
          transition-shadow duration-300 hover:shadow-lg hover:shadow-black/30"
        style={{ background: "#16213e", borderColor: "#1e293b" }}
      >
        {/* ── Main row ──────────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 px-3 py-3">

          {/* Thumbnail or placeholder */}
          <div
            className="shrink-0 w-20 h-12 rounded-lg overflow-hidden cursor-pointer relative
              transition-transform duration-200 hover:scale-105"
            style={{ background: "#0a0a14", border: "1px solid #334155" }}
            onClick={() => hasThumbnail && setThumbFull(true)}
            title={hasThumbnail ? "Click to enlarge" : "Thumbnail not yet generated"}
          >
            {hasThumbnail ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={thumbKey}
                src={job.thumbnailUrl}
                alt="thumbnail"
                className="w-full h-full object-cover anim-thumb"
              />
            ) : job.status === "running" ? (
              <div className="w-full h-full shimmer" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                {(job.outputType === "novel" || job.outputType === "audio") ? (
                  <span className="text-slate-600">{job.outputType === "novel" ? <BookOpen size={18} /> : <Mic size={18} />}</span>
                ) : (
                  <ImageIcon size={18} className="text-slate-700" />
                )}
              </div>
            )}
            {/* Title overlay */}
            {hasThumbnail && job.thumbnailOverlay && (
              <div className="absolute bottom-0 left-0 right-0 px-1 py-0.5 text-white text-center leading-tight"
                style={{ fontSize: "6px", background: "rgba(0,0,0,0.55)", backdropFilter: "blur(2px)" }}>
                {job.thumbnailOverlay}
              </div>
            )}
          </div>

          {/* Title + meta */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-100 text-sm truncate">{job.title}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium text-slate-400 shrink-0 flex items-center gap-1" style={{ background: "#1e293b" }}>
                {typeConfig.icon} {typeConfig.short}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-medium text-slate-500 shrink-0" style={{ background: "#1e293b" }}>
                {(job.storyLanguage ?? "vi") === "vi" ? "VI" : "EN"}
              </span>
              <span className="text-xs text-slate-500 shrink-0">{job.numChapters} chaps · {job.genre}</span>
            </div>
            {job.currentStep && job.status === "running" && (
              <p className="text-xs text-yellow-400 mt-0.5 truncate">{job.currentStep}</p>
            )}
            {job.error && (
              <p className="text-xs text-red-400 mt-0.5 truncate">{job.error}</p>
            )}
            {hasThumbnail && job.status !== "running" && (
              <p className="text-xs text-violet-400 mt-0.5 flex items-center gap-1">
                <ImageIcon size={10} /> Thumbnail ready
              </p>
            )}
          </div>

          {/* Status badge */}
          <span className={`text-xs font-bold px-2 py-1 rounded-full shrink-0 ${STATUS_COLOR[job.status]}`}>
            {STATUS_LABEL[job.status]}
          </span>

          {/* Actions */}
          {job.status === "failed" && (
            <button onClick={onRetry}
              className="p-1.5 rounded hover:bg-white/10 text-slate-400 hover:text-yellow-400 transition-colors cursor-pointer"
              title="Retry">
              <RefreshCw size={14} />
            </button>
          )}
          <button onClick={onRemove}
            className="p-1.5 rounded hover:bg-white/10 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
            title="Remove">
            <Trash2 size={14} />
          </button>
          <button onClick={() => setExpanded((e) => !e)}
            className="p-1.5 rounded hover:bg-white/10 text-slate-400 transition-colors cursor-pointer">
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {/* ── Progress bar ──────────────────────────────────────────────── */}
        <div className="h-1.5 w-full bg-slate-800 relative overflow-hidden">
          <div
            className={`h-full transition-all duration-700 ease-out relative overflow-hidden ${progressColor}`}
            style={{ width: `${job.progress}%` }}
          >
            {job.status === "running" && (
              <div className="absolute inset-0 progress-shine" />
            )}
          </div>
        </div>
        <div className="px-4 py-1 text-xs text-slate-500 flex justify-between items-center">
          <span>{job.progress}%</span>
          {job.status === "done" && (job.outputType ?? "drama") === "novel" && job.storyData && (
            <button
              className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
              onClick={() => {
                const json = JSON.stringify({ master: job.storyData!.master, chapters: job.storyData!.chapterData }, null, 2);
                navigator.clipboard.writeText(json);
                toast.success("Story JSON copied to clipboard!");
              }}>
              <Copy size={11} /> Copy Story JSON
            </button>
          )}
          {job.status === "done" && (job.outputType ?? "drama") === "audio" && job.audioPaths && (
            <span className="flex items-center gap-1 text-emerald-400">
              <Mic size={11} /> Audio ready ({Object.keys(job.audioPaths).length} ch)
            </span>
          )}
          {job.status === "done" && (job.outputType ?? "drama") === "drama" && (
            <button
              className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
              onClick={() => alert(`Output saved to:\noutput/final/${job.title}`)}>
              <FolderOpen size={11} /> View Output
            </button>
          )}
        </div>

        {/* ── Expanded panel ────────────────────────────────────────────── */}
        {expanded && (
          <div className="px-4 pb-4 space-y-3 anim-expand">

            {/* Thumbnail prompt (drama only) */}
            {(job.outputType === "drama" || !job.outputType) && job.thumbnailPrompt && (
              <div className="rounded-lg overflow-hidden" style={{ border: "1px solid #334155" }}>
                <div className="flex items-center justify-between px-3 py-1.5"
                  style={{ background: "#0f0f1a", borderBottom: "1px solid #1e293b" }}>
                  <span className="text-xs font-semibold text-violet-400 flex items-center gap-1.5">
                    <ImageIcon size={11} /> Thumbnail Prompt (LLM-generated)
                  </span>
                  <button
                    onClick={() => { navigator.clipboard.writeText(job.thumbnailPrompt); toast.success("Prompt copied!"); }}
                    className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 cursor-pointer transition-colors">
                    <Copy size={11} /> Copy
                  </button>
                </div>
                <p className="px-3 py-2 text-xs text-slate-400 leading-relaxed"
                  style={{ background: "#0a0a14" }}>
                  {job.thumbnailPrompt}
                </p>
              </div>
            )}

            {/* Logs */}
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">Pipeline Logs</p>
              <div
                className="rounded-lg p-3 text-xs font-mono text-slate-400 overflow-y-auto max-h-40 space-y-0.5"
                style={{ background: "#0f0f1a" }}
              >
                {job.logs.length === 0 ? (
                  <span className="text-slate-600">No logs yet.</span>
                ) : (
                  job.logs.slice(-60).map((line, i) => (
                    <div key={i} className={
                      line.includes("FAILED") || line.includes("❌") ? "text-red-400" :
                      line.includes("✓") || line.includes("✅") ? "text-emerald-400" :
                      line.includes("⚠") ? "text-yellow-500" :
                      line.includes("▶") ? "text-sky-400" : ""
                    }>
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Full-screen thumbnail lightbox ────────────────────────────── */}
      {thumbFull && hasThumbnail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 anim-modal-backdrop"
          style={{ background: "rgba(0,0,0,0.88)" }}
          onClick={() => setThumbFull(false)}
        >
          <div className="relative max-w-3xl w-full anim-lightbox" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={job.thumbnailUrl} alt="thumbnail full" className="w-full rounded-2xl shadow-2xl" />

            {/* Overlay title */}
            {job.thumbnailOverlay && (
              <div className="absolute bottom-0 left-0 right-0 rounded-b-2xl px-6 py-4 text-center"
                style={{ background: "linear-gradient(transparent, rgba(0,0,0,0.75))" }}>
                <p className="text-white font-bold text-xl drop-shadow">{job.thumbnailOverlay}</p>
                <p className="text-slate-300 text-sm mt-1">{job.title}</p>
              </div>
            )}

            {/* Actions row */}
            <div className="flex gap-3 mt-4 justify-center">
              <a
                href={job.thumbnailUrl}
                download={`thumbnail_${job.title}.jpg`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-sm font-semibold cursor-pointer transition-colors"
                onClick={(e) => e.stopPropagation()}
              >
                ⬇ Download Thumbnail
              </a>
              <button
                onClick={() => { navigator.clipboard.writeText(job.thumbnailPrompt); toast.success("Prompt copied!"); }}
                className="px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-colors"
                style={{ background: "#1e293b", color: "#94a3b8" }}
              >
                <Copy size={13} className="inline mr-1" /> Copy Prompt
              </button>
              <button
                onClick={() => setThumbFull(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                style={{ background: "#1e293b", color: "#94a3b8" }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
