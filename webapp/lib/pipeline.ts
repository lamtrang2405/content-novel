/**
 * Client-side pipeline runner.
 * Output type determines which steps run:
 *  - novel: Step 1a (master) + 1b (chapters) → story text/JSON only
 *  - audio: Step 1a + 1b + 3 (AI33 audio) → story + audio files
 *  - drama: Full pipeline 1a → 2a thumbnail → 1b → 2b images → 3 → 4 → 5 → final video
 */

import { AppSettings, StoryJob } from "./store";

const nativeFetch: typeof fetch =
  typeof window !== "undefined"
    ? window.fetch.bind(window)
    : fetch;

// Weights per step (used to compute progress 0–100)
const W = {
  master:    8,
  thumbnail:  5,
  chapters:  15,
  images:    20,
  audio:     15,
  video:     22,
  render:    15,
};

type ProgressFn = (patch: Partial<StoryJob>) => void;
type GetLogsFn = () => string[];

function pushLog(line: string, onProgress: ProgressFn, getLogs: GetLogsFn) {
  const ts = new Date().toLocaleTimeString("vi-VN");
  const entry = `[${ts}] ${line}`;
  onProgress({ logs: [...getLogs().slice(-299), entry] });
}

async function apiPost(route: string, body: object, timeoutMs = 300_000): Promise<unknown> {
  const url =
    route.startsWith("http")
      ? route
      : `${typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}${route}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await nativeFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      let text = res.statusText;
      try { const j = await res.json(); text = j.error || JSON.stringify(j); } catch { /* ignore */ }
      throw new Error(`${route} failed (${res.status}): ${text.slice(0, 300)}`);
    }
    return res.json();
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`${route} timed out after ${timeoutMs / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runPipeline(
  job: StoryJob,
  settings: AppSettings,
  onProgress: ProgressFn,
  getLogs: GetLogsFn = () => []
): Promise<void> {
  const outputType = job.outputType ?? "drama";
  let progress = 0;
  const log = (line: string) => pushLog(line, onProgress, getLogs);

  const advance = (label: string, weight: number, nextStep: string) => {
    progress = Math.min(progress + weight, 99);
    onProgress({ progress, currentStep: nextStep });
    log(`✓ ${label}`);
  };

  try {
    onProgress({ status: "running", currentStep: "Generating story outline…" });
    log(`▶ Starting pipeline [${outputType.toUpperCase()}] for "${job.title}"`);

    // ── Step 1a: Master story (all output types) ───────────────────────────
    const storyLanguage = job.storyLanguage ?? "vi";
    const master = (await apiPost("/api/step1-master", {
      title: job.title,
      genre: job.genre,
      numChapters: job.numChapters,
      hook: job.hook || "",
      storyLanguage,
      settings,
    })) as Record<string, unknown>;

    if ((master as { error?: string }).error) throw new Error((master as { error: string }).error);
    // Update job title from master so card shows LLM's title (e.g. English when storyLanguage is en)
    const masterTitle = (master as { title?: string }).title;
    if (typeof masterTitle === "string" && masterTitle.trim()) {
      onProgress({ title: masterTitle.trim() });
    }
    advance("Story outline created", W.master, "Writing chapters…");

    // ── Step 1b: All chapter scene JSONs (all output types) ───────────────
    const chapterData: Record<number, unknown[]> = {};
    for (let ch = 1; ch <= job.numChapters; ch++) {
      onProgress({ currentStep: `Writing chapter ${ch} / ${job.numChapters}…` });
      const scenes = (await apiPost("/api/step1-chapter", {
        master, chapterNum: ch, storyLanguage, settings,
      })) as unknown[];
      chapterData[ch] = scenes;
      log(`  Ch${ch}: ${scenes.length} scenes written`);
    }
    advance("All chapters written", W.chapters, outputType === "novel" ? "Done" : outputType === "audio" ? "Generating audio…" : "Generating cover thumbnail…");

    // ── NOVEL: stop here, save story data ──────────────────────────────────
    if (outputType === "novel") {
      onProgress({
        status: "done",
        progress: 100,
        currentStep: "Complete",
        storyData: { master, chapterData },
      });
      log(`✅ Novel complete — ${job.numChapters} chapters ready`);
      return;
    }

    // ── AUDIO: run Step 3 only, then done ───────────────────────────────────
    if (outputType === "audio") {
      const audioData: Record<number, string[]> = {};
      for (const [chStr, scenes] of Object.entries(chapterData)) {
        const ch = Number(chStr);
        onProgress({ currentStep: `Generating audio — Chapter ${ch}…` });
        const paths = (await apiPost("/api/step3-audio", {
          scenes, chapterNum: ch, settings,
        })) as string[];
        audioData[ch] = paths;
        log(`  Ch${ch}: audio done`);
      }
      advance("Audio generated", W.audio, "Done");
      onProgress({
        status: "done",
        progress: 100,
        currentStep: "Complete",
        audioPaths: audioData,
      });
      log(`✅ Audio complete — ${job.numChapters} chapters`);
      return;
    }

    // ── DRAMA: thumbnail → images → audio → video → render ─────────────────
    log("  Generating cover thumbnail…");
    let thumbnailUrl = "";
    let thumbnailPrompt = "";
    let thumbnailOverlay = "";
    try {
      const thumb = (await apiPost("/api/step2-thumbnail", { master, settings })) as {
        url?: string; prompt?: string; titleOverlay?: string; error?: string;
      };
      if (!thumb.error && thumb.url) {
        thumbnailUrl = thumb.url;
        thumbnailPrompt = thumb.prompt || "";
        thumbnailOverlay = thumb.titleOverlay || job.title;
        onProgress({ thumbnailUrl, thumbnailPrompt, thumbnailOverlay });
        log(`  ✓ Thumbnail ready`);
      } else if (thumb.error) log(`  ⚠ Thumbnail skipped: ${thumb.error}`);
    } catch (e) {
      log(`  ⚠ Thumbnail error (non-fatal): ${e}`);
    }
    advance("Cover thumbnail", W.thumbnail, "Generating images…");

    const imageData: Record<number, string[]> = {};
    for (const [chStr, scenes] of Object.entries(chapterData)) {
      const ch = Number(chStr);
      onProgress({ currentStep: `Generating images — Chapter ${ch}…` });
      const urls = (await apiPost("/api/step2-images", {
        scenes, master, chapterNum: ch, settings,
      })) as string[];
      imageData[ch] = urls;
      log(`  Ch${ch}: ${urls.filter(Boolean).length}/${urls.length} images`);
    }
    advance("Images generated", W.images, "Generating audio…");

    const audioData: Record<number, string[]> = {};
    for (const [chStr, scenes] of Object.entries(chapterData)) {
      const ch = Number(chStr);
      onProgress({ currentStep: `Generating audio — Chapter ${ch}…` });
      const paths = (await apiPost("/api/step3-audio", {
        scenes, chapterNum: ch, settings,
      })) as string[];
      audioData[ch] = paths;
      log(`  Ch${ch}: audio done`);
    }
    advance("Audio generated", W.audio, "Creating video clips…");

    const videoData: Record<number, string[]> = {};
    for (const [chStr, scenes] of Object.entries(chapterData)) {
      const ch = Number(chStr);
      onProgress({ currentStep: `Creating clips — Chapter ${ch}…` });
      const clips = (await apiPost("/api/step4-video", {
        scenes, imagePaths: imageData[ch], chapterNum: ch,
      })) as string[];
      videoData[ch] = clips;
      log(`  Ch${ch}: ${clips.filter(Boolean).length} clips`);
    }
    advance("Video clips created", W.video, "Rendering final video…");

    const finalPaths: Record<number, string> = {};
    for (const [chStr, scenes] of Object.entries(chapterData)) {
      const ch = Number(chStr);
      onProgress({ currentStep: `Rendering chapter ${ch}…` });
      const finalPath = (await apiPost("/api/step5-render", {
        scenes,
        videoPaths: videoData[ch],
        audioPaths: audioData[ch],
        chapterNum: ch,
        title: job.title,
      })) as string;
      finalPaths[ch] = typeof finalPath === "string" ? finalPath : JSON.stringify(finalPath);
      log(`  Ch${ch}: render complete`);
    }
    advance("Final render complete", W.render, "Done ✅");

    onProgress({ status: "done", progress: 100, finalPaths, currentStep: "Complete" });
    log(`✅ Drama complete — ${job.numChapters} chapters`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    onProgress({ status: "failed", error: msg, currentStep: "" });
    log(`❌ FAILED: ${msg}`);
  }
}
