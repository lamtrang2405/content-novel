"use client";
import { useStore } from "@/lib/store";
import { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function LogsPage() {
  const jobs = useStore((s) => s.jobs);
  const [selectedId, setSelectedId] = useState<string>("all");

  const selectedJob = jobs.find((j) => j.id === selectedId);
  const logs =
    selectedId === "all"
      ? jobs.flatMap((j) => j.logs.map((l) => `[${j.title}] ${l}`))
      : selectedJob?.logs || [];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #1e293b" }}>
        <div>
          <h1 className="text-xl font-bold text-slate-100">Logs</h1>
          <p className="text-xs text-slate-500 mt-0.5">Real-time pipeline output</p>
        </div>
        <div className="relative">
          <select
            className="appearance-none rounded-lg px-3 py-2 pr-8 text-sm text-slate-300 outline-none cursor-pointer"
            style={{ background: "#16213e", border: "1px solid #334155" }}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            <option value="all">All Jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>{j.title}</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-slate-600 text-sm gap-2 anim-page">
            <span className="text-3xl anim-float">📋</span>
            No logs yet. Start a pipeline job to see output here.
          </div>
        ) : (
          <div
            className="rounded-xl p-4 font-mono text-xs space-y-1 min-h-full anim-page"
            style={{ background: "#0a0a14" }}
          >
            {logs.map((line, i) => (
              <div
                key={i}
                className={
                  line.includes("FAILED") || line.includes("❌")
                    ? "text-red-400"
                    : line.includes("✓") || line.includes("✅")
                    ? "text-emerald-400"
                    : line.includes("⏳") || line.includes("Generating") || line.includes("Writing")
                    ? "text-yellow-400"
                    : "text-slate-400"
                }
              >
                {line}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
