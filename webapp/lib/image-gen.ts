/**
 * Unified Image Generation Router
 * Supports: Gemini Imagen 3 (default) | Grok (xAI)
 *
 * Returns a publicly accessible image URL string.
 * For Gemini, which returns base64, we return a data: URL so the
 * rest of the pipeline can use it directly in <img> tags and FFmpeg.
 */

import { AppSettings } from "./store";

// ─── Gemini Imagen ────────────────────────────────────────────────────────────

async function generateWithGemini(
  prompt: string,
  settings: AppSettings,
  aspectRatio: "9:16" | "16:9" = "9:16"
): Promise<string> {
  const model = settings.geminiImageModel || "imagen-3.0-generate-002";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateImages?key=${settings.geminiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: { text: prompt },
      number_of_images: 1,
      aspect_ratio: aspectRatio,
      safety_filter_level: "BLOCK_ONLY_HIGH",
      person_generation: "ALLOW_ADULT",
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini Imagen error (${res.status}): ${err.slice(0, 300)}`);
  }

  const data = await res.json();

  // Imagen returns base64-encoded PNG in generatedImages[].image.imageBytes
  const b64 = data.generatedImages?.[0]?.image?.imageBytes;
  if (!b64) {
    // Fallback: check predictions format (older Imagen API)
    const pred = data.predictions?.[0]?.bytesBase64Encoded;
    if (!pred) throw new Error("Gemini Imagen: no image bytes in response");
    return `data:image/png;base64,${pred}`;
  }
  return `data:image/png;base64,${b64}`;
}

// ─── Grok (xAI) ──────────────────────────────────────────────────────────────

async function generateWithGrok(
  prompt: string,
  settings: AppSettings
): Promise<string> {
  const res = await fetch("https://api.x.ai/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.grokKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: settings.grokModel || "grok-2-image-1212",
      prompt,
      n: 1,
      response_format: "url",
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Grok image error (${res.status}): ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  const url = data.data?.[0]?.url;
  if (!url) throw new Error("Grok: no image URL in response");
  return url;
}

// ─── Public router ────────────────────────────────────────────────────────────

export async function generateImage(
  prompt: string,
  settings: AppSettings,
  aspectRatio: "9:16" | "16:9" = "9:16"
): Promise<string> {
  if (settings.imageProvider === "grok") {
    if (!settings.grokKey) throw new Error("Grok API key not set");
    return generateWithGrok(prompt, settings);
  }

  // Default: Gemini
  if (!settings.geminiKey) throw new Error("Gemini API key not set — needed for image generation");
  return generateWithGemini(prompt, settings, aspectRatio);
}

// ─── Prompt helpers ────────────────────────────────────────────────────────────

export function buildScenePrompt(
  basePrompt: string,
  maleAppearance: string,
  femaleAppearance: string
): string {
  let p = basePrompt || "";
  if (!p.toLowerCase().includes(maleAppearance.slice(0, 20).toLowerCase())) {
    p += `, male lead: ${maleAppearance}`;
  }
  if (!p.toLowerCase().includes(femaleAppearance.slice(0, 20).toLowerCase())) {
    p += `, female lead: ${femaleAppearance}`;
  }
  return p + ", vertical 9:16 aspect ratio, cinematic lighting, 8K resolution, photorealistic";
}

export function buildThumbnailPrompt(master: {
  title: string;
  thumbnail_prompt?: string;
  male_lead: { appearance_prompt_en: string };
  female_lead: { appearance_prompt_en: string };
  setting?: string;
}): string {
  if (master.thumbnail_prompt && master.thumbnail_prompt.length > 30) {
    return master.thumbnail_prompt +
      ", 16:9 landscape aspect ratio, cinematic color grading, dramatic lighting, ultra HD, photorealistic, movie poster style";
  }
  return (
    `Cinematic movie-poster style thumbnail for a romance drama titled "${master.title}". ` +
    `Male lead: ${master.male_lead.appearance_prompt_en}. ` +
    `Female lead: ${master.female_lead.appearance_prompt_en}. ` +
    `Setting: ${master.setting || "modern luxury city"}. ` +
    `Pose: male and female leads close together, intense romantic tension, dramatic rim lighting, bokeh city lights, ` +
    `warm cinematic color grade, 16:9 landscape aspect ratio, ultra HD, photorealistic, movie poster composition`
  );
}
