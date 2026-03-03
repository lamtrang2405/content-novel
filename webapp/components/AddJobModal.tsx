"use client";
import { useState, useRef } from "react";
import { X, Plus, Upload, Sparkles, Loader2, RefreshCw, Check, BookOpen, Mic, Film } from "lucide-react";
import { useStore, type OutputType, type StoryLanguage } from "@/lib/store";
import toast from "react-hot-toast";

interface Props {
  onClose: () => void;
}

interface GeneratedJob {
  title: string;
  genre: string;
  numChapters: number;
  hook: string;
}

const GENRES = ["ngôn tình", "cổ đại", "hiện đại", "xuyên không", "hào môn", "tổng tài", "kinh dị", "hài hước"];

const EXAMPLE_PROMPTS = [
  "Create 10 short drama romance stories, mix of tổng tài, cổ đại and hiện đại genres",
  "Tạo 5 truyện ngôn tình hào môn kịch tính, mỗi truyện 30 chương",
  "Generate 8 diverse romance dramas: cold CEO, ancient palace, time travel, and office romance themes",
  "Tạo 6 truyện cổ đại drama về cô gái bị oan khuất tìm lại công lý",
];

type Tab = "ai" | "manual" | "csv";

const OUTPUT_TYPES: { id: OutputType; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: "novel", label: "AI Novel / Text Story", icon: <BookOpen size={14} />, desc: "Script only (outline + chapters)" },
  { id: "audio", label: "AI Audio", icon: <Mic size={14} />, desc: "Script + voiceover & BGM" },
  { id: "drama", label: "AI Drama", icon: <Film size={14} />, desc: "Full video (images, audio, render)" },
];

const STORY_LANGUAGES: { id: StoryLanguage; label: string }[] = [
  { id: "vi", label: "Tiếng Việt" },
  { id: "en", label: "English" },
];

export default function AddJobModal({ onClose }: Props) {
  const { addJobs, settings } = useStore();
  const [tab, setTab] = useState<Tab>("ai");
  const [outputType, setOutputType] = useState<OutputType>("drama");
  const [storyLanguage, setStoryLanguage] = useState<StoryLanguage>("vi");

  // ── AI Generate state ─────────────────────────────────────────────────────
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedJob[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  // ── Manual state ──────────────────────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("ngôn tình");
  const [numChapters, setNumChapters] = useState(30);

  // ── CSV state ─────────────────────────────────────────────────────────────
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvRows, setCsvRows] = useState<{ title: string; numChapters: number; genre: string }[]>([]);

  // ── AI Generate ───────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (!prompt.trim()) { toast.error("Enter a prompt first!"); return; }

    const activeKey =
      settings.scriptProvider === "gemini"  ? settings.geminiKey :
      settings.scriptProvider === "openai"  ? settings.openaiKey :
      settings.deepseekKey;

    if (!activeKey) {
      toast.error(`No ${settings.scriptProvider} API key — go to Settings first!`);
      return;
    }

    setGenerating(true);
    setGenerated([]);
    setSelected(new Set());

    try {
      // Use window.location.origin so the request always goes to the Next.js server,
      // bypassing any browser extension that overrides window.fetch.
      const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const nativeFetch = typeof window !== "undefined" ? window.fetch.bind(window) : fetch;
      const res = await nativeFetch(`${origin}/api/generate-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userPrompt: prompt, settings }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Generation failed");

      const jobs: GeneratedJob[] = data;
      setGenerated(jobs);
      // Select all by default
      setSelected(new Set(jobs.map((_, i) => i)));
      toast.success(`AI generated ${jobs.length} stories!`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const toggleSelect = (i: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  const handleAddSelected = () => {
    const toAdd = generated.filter((_, i) => selected.has(i)).map((j) => ({ ...j, outputType, storyLanguage }));
    if (!toAdd.length) { toast.error("Select at least one story"); return; }
    addJobs(toAdd);
    toast.success(`Added ${toAdd.length} stories to pipeline!`);
    onClose();
  };

  // ── Manual ────────────────────────────────────────────────────────────────
  const handleManualAdd = () => {
    if (!title.trim()) { toast.error("Nhập tên truyện!"); return; }
    addJobs([{ title: title.trim(), genre, numChapters, outputType, storyLanguage }]);
    toast.success(`Added: ${title}`);
    onClose();
  };

  const handleBulkPaste = () => {
    const text = (document.getElementById("bulk-paste") as HTMLTextAreaElement)?.value || "";
    const lines = text.trim().split("\n").filter(Boolean);
    const jobs = lines.map((l) => {
      const parts = l.split(",").map((p) => p.trim());
      return { title: parts[0], numChapters: parseInt(parts[1]) || 30, genre: parts[2] || "ngôn tình", outputType, storyLanguage };
    }).filter((j) => j.title);
    if (!jobs.length) { toast.error("No valid data"); return; }
    addJobs(jobs);
    toast.success(`Added ${jobs.length} stories`);
    onClose();
  };

  // ── CSV ───────────────────────────────────────────────────────────────────
  const handleCsvParse = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split("\n").slice(1);
      const rows = lines.map((line) => {
        const parts = line.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
        return { title: parts[0] || "", numChapters: parseInt(parts[1]) || 30, genre: parts[2] || "ngôn tình" };
      }).filter((r) => r.title);
      setCsvRows(rows);
    };
    reader.readAsText(file, "utf-8");
  };

  const handleCsvImport = () => {
    if (!csvRows.length) { toast.error("No CSV loaded!"); return; }
    addJobs(csvRows.map((r) => ({ ...r, outputType, storyLanguage })));
    toast.success(`Imported ${csvRows.length} stories`);
    onClose();
  };

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "ai",     label: "AI Generate",   icon: <Sparkles size={13} /> },
    { id: "manual", label: "Manual / Bulk", icon: <Plus size={13} /> },
    { id: "csv",    label: "CSV Import",    icon: <Upload size={13} /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center anim-modal-backdrop"
      style={{ background: "rgba(0,0,0,0.75)" }}>
      <div className="w-full max-w-2xl rounded-2xl relative anim-modal-panel flex flex-col"
        style={{ background: "#16213e", border: "1px solid #1e293b", maxHeight: "90vh" }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0">
          <h2 className="text-lg font-bold text-slate-100">Add Story Jobs</h2>
          <button onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-slate-400 cursor-pointer transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Output type */}
        <div className="px-6 pb-3 shrink-0">
          <p className="text-xs font-semibold text-slate-400 mb-2">Output type (only relevant steps will run)</p>
          <div className="flex gap-2">
            {OUTPUT_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setOutputType(t.id)}
                className={`flex-1 flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border-2 cursor-pointer transition-all duration-200
                  ${outputType === t.id
                    ? "border-rose-500 bg-rose-500/10 text-rose-300"
                    : "border-slate-700 bg-transparent text-slate-400 hover:border-slate-500"
                  }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">{t.icon} {t.label}</span>
                <span className="text-[10px] opacity-80">{t.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Story language */}
        <div className="px-6 pb-3 shrink-0">
          <p className="text-xs font-semibold text-slate-400 mb-2">Story language (synopsis, dialogue, subtitles)</p>
          <div className="flex gap-2">
            {STORY_LANGUAGES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStoryLanguage(t.id)}
                className={`flex-1 py-2.5 px-4 rounded-xl border-2 text-sm font-semibold cursor-pointer transition-all duration-200
                  ${storyLanguage === t.id
                    ? "border-rose-500 bg-rose-500/10 text-rose-300"
                    : "border-slate-700 bg-transparent text-slate-400 hover:border-slate-500"
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 px-6 pb-4 shrink-0">
          {TABS.map(({ id, label, icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-all duration-200
                ${tab === id
                  ? "bg-rose-600 text-white scale-105 shadow-md shadow-rose-900/40"
                  : "bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700"
                }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>

        {/* Content — scrollable */}
        <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4">

          {/* ── AI GENERATE TAB ─────────────────────────────────────────── */}
          {tab === "ai" && (
            <div className="space-y-4">
              {/* Prompt input */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Your Prompt
                  <span className="ml-2 text-slate-500 font-normal">
                    — describe what stories you want, in any language
                  </span>
                </label>
                <textarea
                  rows={3}
                  className="w-full rounded-xl px-4 py-3 text-sm text-slate-100 outline-none resize-none
                    focus:ring-2 focus:ring-rose-500/50 transition-all"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  placeholder="e.g. Create 10 short drama romance stories, mix of tổng tài, cổ đại and hiện đại genres, each 25-30 chapters"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) handleGenerate(); }}
                />
                <p className="text-xs text-slate-600 mt-1">Ctrl+Enter to generate</p>
              </div>

              {/* Example prompts */}
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Examples:</p>
                <div className="flex flex-wrap gap-2">
                  {EXAMPLE_PROMPTS.map((ex, i) => (
                    <button
                      key={i}
                      onClick={() => setPrompt(ex)}
                      className="px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200 cursor-pointer transition-colors"
                      style={{ background: "#0f0f1a", border: "1px solid #334155" }}
                    >
                      {ex.slice(0, 48)}…
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate button */}
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2
                  btn-ripple transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]
                  disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:scale-100"
                style={{ background: generating ? "#7c3aed" : "#8b5cf6" }}
              >
                {generating
                  ? <><Loader2 size={16} className="animate-spin" /> AI is writing stories…</>
                  : <><Sparkles size={16} /> Generate with {settings.scriptProvider === "gemini" ? "Gemini" : settings.scriptProvider === "openai" ? "OpenAI" : "DeepSeek"}</>
                }
              </button>

              {/* Results */}
              {generated.length > 0 && (
                <div className="anim-expand space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-300">
                      {generated.length} stories generated
                      <span className="text-slate-500 ml-1">· {selected.size} selected</span>
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelected(new Set(generated.map((_, i) => i)))}
                        className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer transition-colors px-2 py-1 rounded hover:bg-white/5"
                      >
                        All
                      </button>
                      <button
                        onClick={() => setSelected(new Set())}
                        className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer transition-colors px-2 py-1 rounded hover:bg-white/5"
                      >
                        None
                      </button>
                      <button
                        onClick={handleGenerate}
                        className="text-xs text-violet-400 hover:text-violet-300 cursor-pointer transition-colors flex items-center gap-1 px-2 py-1 rounded hover:bg-white/5"
                      >
                        <RefreshCw size={11} /> Regenerate
                      </button>
                    </div>
                  </div>

                  {/* Story cards */}
                  <div className="rounded-xl overflow-hidden stagger" style={{ border: "1px solid #1e293b" }}>
                    {generated.map((job, i) => {
                      const isSelected = selected.has(i);
                      return (
                        <div
                          key={i}
                          onClick={() => toggleSelect(i)}
                          className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-all duration-150 anim-card
                            ${i > 0 ? "border-t" : ""} ${isSelected ? "bg-violet-900/20" : "hover:bg-white/3"}`}
                          style={{ borderColor: "#1e293b" }}
                        >
                          {/* Checkbox */}
                          <div className={`shrink-0 w-5 h-5 rounded-md border-2 flex items-center justify-center mt-0.5 transition-all duration-150
                            ${isSelected ? "bg-violet-600 border-violet-500" : "border-slate-600"}`}>
                            {isSelected && <Check size={12} className="text-white" strokeWidth={3} />}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-100">{job.title}</span>
                              <span className="text-xs px-1.5 py-0.5 rounded-full text-slate-300"
                                style={{ background: "#334155" }}>
                                {job.genre}
                              </span>
                              <span className="text-xs text-slate-500">{job.numChapters} chaps</span>
                            </div>
                            {job.hook && (
                              <p className="text-xs text-slate-500 mt-0.5 truncate">{job.hook}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add to pipeline button */}
                  <button
                    onClick={handleAddSelected}
                    disabled={selected.size === 0}
                    className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold
                      flex items-center justify-center gap-2 cursor-pointer btn-ripple
                      transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]
                      disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  >
                    <Plus size={16} /> Add {selected.size} {selected.size === 1 ? "Story" : "Stories"} to Pipeline
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── MANUAL TAB ──────────────────────────────────────────────── */}
          {tab === "manual" && (
            <div className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Story Title *</label>
                <input
                  className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 outline-none focus:ring-1 focus:ring-rose-500"
                  style={{ background: "#0f0f1a", border: "1px solid #334155" }}
                  placeholder="Tổng tài tàn khốc yêu tôi"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="text-xs text-slate-400 mb-1 block">Genre</label>
                  <select
                    className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
                    style={{ background: "#0f0f1a", border: "1px solid #334155" }}
                    value={genre} onChange={(e) => setGenre(e.target.value)}
                  >
                    {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div className="w-32">
                  <label className="text-xs text-slate-400 mb-1 block">Chapters</label>
                  <input
                    type="number" min={1} max={100}
                    className="w-full rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
                    style={{ background: "#0f0f1a", border: "1px solid #334155" }}
                    value={numChapters} onChange={(e) => setNumChapters(parseInt(e.target.value) || 30)}
                  />
                </div>
              </div>
              <button onClick={handleManualAdd}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold
                  flex items-center justify-center gap-2 cursor-pointer btn-ripple
                  transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]">
                <Plus size={16} /> Add Story
              </button>

              <div className="border-t border-slate-700 pt-4">
                <label className="text-xs text-slate-400 mb-2 block">Bulk Paste (title, chapters, genre — one per line)</label>
                <textarea
                  id="bulk-paste"
                  rows={5}
                  className="w-full rounded-lg px-3 py-2 text-xs font-mono text-slate-300 outline-none resize-none"
                  style={{ background: "#0f0f1a", border: "1px solid #334155" }}
                  placeholder={"Tổng tài tàn khốc yêu tôi, 30, ngôn tình\nBí mật sau ánh hào quang, 25, hào môn"}
                />
                <button onClick={handleBulkPaste}
                  className="mt-2 px-4 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold cursor-pointer transition-colors">
                  Import Bulk
                </button>
              </div>
            </div>
          )}

          {/* ── CSV TAB ──────────────────────────────────────────────────── */}
          {tab === "csv" && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">CSV format: <code className="text-slate-300">title, num_chapters, genre</code></p>
              <div
                className="border-2 border-dashed border-slate-700 rounded-xl p-8 text-center cursor-pointer
                  hover:border-rose-600/50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={28} className="mx-auto mb-2 text-slate-500" />
                <p className="text-sm text-slate-400">Click to select CSV file</p>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCsvParse} />
              </div>

              {csvRows.length > 0 && (
                <div className="rounded-lg overflow-hidden anim-expand" style={{ border: "1px solid #334155" }}>
                  <div className="px-3 py-2 text-xs text-slate-400" style={{ background: "#0f0f1a" }}>
                    Preview: {csvRows.length} stories
                  </div>
                  <div className="max-h-40 overflow-y-auto stagger">
                    {csvRows.slice(0, 10).map((r, i) => (
                      <div key={i} className="px-3 py-1.5 text-xs text-slate-300 border-t border-slate-800 flex justify-between anim-card">
                        <span className="truncate">{r.title}</span>
                        <span className="text-slate-500 shrink-0 ml-2">{r.numChapters}ch · {r.genre}</span>
                      </div>
                    ))}
                    {csvRows.length > 10 && <div className="px-3 py-1.5 text-xs text-slate-600">+{csvRows.length - 10} more…</div>}
                  </div>
                </div>
              )}

              <button onClick={handleCsvImport}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold
                  flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <Upload size={16} /> Import {csvRows.length > 0 ? csvRows.length : ""} Stories
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
