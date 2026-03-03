/**
 * File-based persistence for jobs and settings.
 * Used by API routes. For production at scale, replace with a real DB (e.g. SQLite, Postgres).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import type { StoryJob, AppSettings, OutputType, StoryLanguage } from "./store";

const DATA_DIR = join(process.cwd(), "data");
const JOBS_FILE = join(DATA_DIR, "jobs.json");
const SETTINGS_FILE = join(DATA_DIR, "settings.json");

function ensureDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function readJobs(): StoryJob[] {
  ensureDir();
  if (!existsSync(JOBS_FILE)) return [];
  try {
    const raw = readFileSync(JOBS_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeJobs(jobs: StoryJob[]) {
  ensureDir();
  writeFileSync(JOBS_FILE, JSON.stringify(jobs, null, 2), "utf-8");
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

function readSettings(): AppSettings {
  ensureDir();
  if (!existsSync(SETTINGS_FILE)) return defaultSettings;
  try {
    const raw = readFileSync(SETTINGS_FILE, "utf-8");
    return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {
    return defaultSettings;
  }
}

function writeSettings(settings: AppSettings) {
  ensureDir();
  writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
}

// ─── Public API for route handlers ───────────────────────────────────────────

export const jobsStore = {
  getAll: readJobs,
  getById: (id: string) => readJobs().find((j) => j.id === id),
  add: (job: Partial<StoryJob> & { title: string; genre: string; numChapters: number }) => {
    const jobs = readJobs();
    const newJob: StoryJob = {
      id: randomUUID(),
      title: job.title,
      genre: job.genre,
      numChapters: job.numChapters,
      hook: job.hook ?? "",
      storyLanguage: job.storyLanguage ?? "vi",
      outputType: job.outputType ?? "drama",
      status: job.status ?? "pending",
      progress: job.progress ?? 0,
      currentStep: job.currentStep ?? "",
      error: job.error ?? "",
      finalPaths: job.finalPaths ?? {},
      thumbnailUrl: job.thumbnailUrl ?? "",
      thumbnailPrompt: job.thumbnailPrompt ?? "",
      thumbnailOverlay: job.thumbnailOverlay ?? "",
      logs: job.logs ?? [],
      createdAt: job.createdAt ?? Date.now(),
    };
    jobs.push(newJob);
    writeJobs(jobs);
    return newJob;
  },
  addMany: (newJobs: { title: string; genre: string; numChapters: number; hook?: string; storyLanguage?: StoryLanguage; outputType?: OutputType }[]) => {
    const jobs = readJobs();
    const added = newJobs.map((j) => {
      const newJob: StoryJob = {
        ...j,
        id: randomUUID(),
        hook: j.hook ?? "",
        storyLanguage: j.storyLanguage ?? "vi",
        outputType: j.outputType ?? "drama",
        status: "pending",
        progress: 0,
        currentStep: "",
        error: "",
        finalPaths: {},
        thumbnailUrl: "",
        thumbnailPrompt: "",
        thumbnailOverlay: "",
        logs: [],
        createdAt: Date.now(),
      };
      jobs.push(newJob);
      return newJob;
    });
    writeJobs(jobs);
    return added;
  },
  update: (id: string, patch: Partial<StoryJob>) => {
    const jobs = readJobs();
    const i = jobs.findIndex((j) => j.id === id);
    if (i === -1) return null;
    jobs[i] = { ...jobs[i], ...patch };
    writeJobs(jobs);
    return jobs[i];
  },
  remove: (id: string) => {
    const jobs = readJobs().filter((j) => j.id !== id);
    writeJobs(jobs);
    return true;
  },
  replaceAll: (newJobs: StoryJob[]) => {
    writeJobs(newJobs);
    return newJobs;
  },
};

export const settingsStore = {
  get: readSettings,
  update: (patch: Partial<AppSettings>) => {
    const current = readSettings();
    const next = { ...current, ...patch };
    writeSettings(next);
    return next;
  },
};
