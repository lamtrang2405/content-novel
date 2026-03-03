import { create } from "zustand";
import { persist } from "zustand/middleware";

export type JobStatus = "pending" | "running" | "done" | "failed";

// Which AI provider to use for script writing
export type ScriptProvider = "deepseek" | "gemini" | "openai";

/** Output type: only the pipeline steps for this type are run. */
export type OutputType = "novel" | "audio" | "drama";

/** Language for story text (synopsis, dialogue, subtitles). Image prompts stay in English. */
export type StoryLanguage = "vi" | "en";

export interface StoryJob {
  id: string;
  title: string;
  genre: string;
  numChapters: number;
  hook: string;                // optional AI-generated plot hook sent to pipeline
  storyLanguage?: StoryLanguage;  // vi = Vietnamese, en = English; default vi
  outputType?: OutputType;     // novel | audio | drama; default drama for backward compat
  status: JobStatus;
  progress: number;
  currentStep: string;
  error: string;
  finalPaths: Record<number, string>;   // drama: final MP4 paths
  thumbnailUrl: string;                   // drama only
  thumbnailPrompt: string;
  thumbnailOverlay: string;
  /** Novel output: master + chapters JSON (for download/copy) */
  storyData?: { master: Record<string, unknown>; chapterData: Record<number, unknown[]> };
  /** Audio output: chapter → list of audio URLs */
  audioPaths?: Record<number, string[]>;
  logs: string[];
  createdAt: number;
}

export interface AppSettings {
  // ── Step 1: Script AI (pick ONE provider) ─────────────────────────────────
  scriptProvider: ScriptProvider;

  // DeepSeek
  deepseekKey: string;
  deepseekModel: string;   // deepseek-chat | deepseek-reasoner

  // Gemini
  geminiKey: string;
  geminiModel: string;     // gemini-2.0-flash | gemini-1.5-pro

  // OpenAI
  openaiKey: string;
  openaiModel: string;     // gpt-4o | gpt-4o-mini | gpt-4-turbo

  // ── Step 2: Image AI ──────────────────────────────────────────────────────
  imageProvider: "gemini" | "grok";   // which provider generates images

  // Gemini image (Imagen 3)
  geminiImageModel: string;  // imagen-3.0-generate-002 | gemini-2.0-flash-exp (for image gen)

  // Grok image
  grokKey: string;
  grokModel: string;       // grok-2-image-1212

  // ── Step 3: Audio AI (AI33 Pro) ────────────────────────────────────────────
  ai33Key: string;
  ai33Voice: string;       // vi-female-01 | en-us-female-01 | en-gb-female-01 | ...
  ai33Language: string;    // vi | en

  // ── Pipeline options ───────────────────────────────────────────────────────
  maxScenes: number;
  concurrency: number;
}

interface AppStore {
  jobs: StoryJob[];
  settings: AppSettings;
  activeTab: "dashboard" | "settings" | "logs";

  addJobs: (jobs: { title: string; genre: string; numChapters: number; hook?: string; storyLanguage?: StoryLanguage; outputType?: OutputType }[]) => void;
  setJobs: (jobs: StoryJob[]) => void;
  updateJob: (id: string, patch: Partial<StoryJob>) => void;
  removeJob: (id: string) => void;
  clearDone: () => void;
  setSettings: (patch: Partial<AppSettings>) => void;
  setTab: (tab: AppStore["activeTab"]) => void;
  appendLog: (jobId: string, line: string) => void;
}

const defaultSettings: AppSettings = {
  scriptProvider: "deepseek",

  deepseekKey: "",
  deepseekModel: "deepseek-chat",

  geminiKey: "",
  geminiModel: "gemini-2.0-flash",

  openaiKey: "",
  openaiModel: "gpt-4o-mini",

  imageProvider: "gemini",
  geminiImageModel: "imagen-3.0-generate-002",

  grokKey: "",
  grokModel: "grok-2-image-1212",

  ai33Key: "",
  ai33Voice: "vi-female-01",
  ai33Language: "vi",

  maxScenes: 6,
  concurrency: 3,
};

export const useStore = create<AppStore>()(
  persist(
    (set) => ({
      jobs: [],
      settings: defaultSettings,
      activeTab: "dashboard",

      addJobs: (newJobs) =>
        set((s) => ({
          jobs: [
            ...s.jobs,
            ...newJobs.map((j) => ({
              ...j,
              id: crypto.randomUUID(),
              hook: j.hook || "",
              storyLanguage: j.storyLanguage ?? "vi",
              outputType: j.outputType ?? ("drama" as OutputType),
              status: "pending" as JobStatus,
              progress: 0,
              currentStep: "",
              error: "",
              finalPaths: {},
              thumbnailUrl: "",
              thumbnailPrompt: "",
              thumbnailOverlay: "",
              storyData: undefined,
              audioPaths: undefined,
              logs: [],
              createdAt: Date.now(),
            })),
          ],
        })),

      setJobs: (newJobs) => set({ jobs: newJobs }),

      updateJob: (id, patch) =>
        set((s) => ({
          jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)),
        })),

      removeJob: (id) =>
        set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) })),

      clearDone: () =>
        set((s) => ({ jobs: s.jobs.filter((j) => j.status === "pending" || j.status === "running") })),

      setSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),

      setTab: (tab) => set({ activeTab: tab }),

      appendLog: (jobId, line) =>
        set((s) => ({
          jobs: s.jobs.map((j) =>
            j.id === jobId ? { ...j, logs: [...j.logs.slice(-299), line] } : j
          ),
        })),
    }),
    {
      name: "novel-automation-settings",
      // Only persist settings, not running jobs
      partialize: (s) => ({ settings: s.settings }),
    }
  )
);
