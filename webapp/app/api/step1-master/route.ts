import { NextRequest, NextResponse } from "next/server";
import { callLLM, parseJsonSafe, getActiveKey } from "@/lib/llm";
import { AppSettings } from "@/lib/store";
import type { StoryLanguage } from "@/lib/store";

const langInstruction = (lang: StoryLanguage) =>
  lang === "en"
    ? "OUTPUT LANGUAGE: ENGLISH ONLY. You MUST write title, synopsis, character names, personality, setting, chapter_outline (title, summary), and thumbnail_title_overlay in English. The input title above may be in another language (e.g. Vietnamese) — use it only as inspiration and output an English title and all narrative text in English. Keep appearance_prompt_en and thumbnail_prompt in English (for image AI). Do not use Vietnamese or any other language for narrative fields."
    : "Viết các phần sau bằng TIẾNG VIỆT: title, synopsis, tên nhân vật, personality, setting, chapter_outline (title, summary), thumbnail_title_overlay. Giữ appearance_prompt_en và thumbnail_prompt bằng tiếng Anh (cho AI sinh ảnh).";

const systemPrompt = (lang: StoryLanguage) =>
  lang === "en"
    ? "You are a professional romance story writer. The story language is set to ENGLISH: you must output ALL narrative content (title, synopsis, character names, personality, setting, chapter outline, thumbnail overlay) in English only. Return ONLY valid JSON, no other text or markdown."
    : "You are a professional romance story writer. Return ONLY valid JSON, no other text or markdown.";

const userPrompt = (
  title: string,
  genre: string,
  numChapters: number,
  storyLanguage: StoryLanguage,
  hook?: string
) => `
Create Master Prompt for story: "${title}"
Genre: ${genre}
Chapters: ${numChapters}${hook ? `\nPlot hook: ${hook}` : ""}

${storyLanguage === "en" ? "CRITICAL: Story language is ENGLISH. Every narrative field below MUST be written in English only (title, synopsis, names, personality, setting, chapter_outline, thumbnail_title_overlay). Do not use Vietnamese.\n\n" : ""}LANGUAGE: ${langInstruction(storyLanguage)}

Return JSON with this structure only (no markdown):
{
  "title": "...",
  "genre": "...",
  "synopsis": "3-5 sentence summary in the story language",
  "male_lead": {
    "name": "...",
    "age": 28,
    "appearance_prompt_en": "Photorealistic English description: facial blend of [Celebrity A] and [Celebrity B], wearing [specific fixed outfit], [hair style]",
    "personality": "..."
  },
  "female_lead": {
    "name": "...",
    "age": 24,
    "appearance_prompt_en": "Photorealistic English description: facial blend of [Celebrity A] and [Celebrity B], wearing [specific fixed outfit], [hair style]",
    "personality": "..."
  },
  "setting": "Main setting in the story language",
  "tone": "romantic",
  "thumbnail_prompt": "A single detailed English image generation prompt for the story cover thumbnail. Must include: both leads together in a romantic/dramatic pose, their exact appearance descriptions, the main setting, cinematic mood lighting, bokeh background, 16:9 landscape aspect ratio, ultra HD, photorealistic.",
  "thumbnail_title_overlay": "Short catchy title text in the story language to overlay on the thumbnail (max 6 words)",
  "chapter_outline": [
    {"chapter": 1, "title": "...", "summary": "One-sentence summary in story language", "tone": "tense"}
  ]
}`;

export async function POST(req: NextRequest) {
  try {
    const { title, genre, numChapters, hook, storyLanguage, settings } = (await req.json()) as {
      title: string;
      genre: string;
      numChapters: number;
      hook?: string;
      storyLanguage?: StoryLanguage;
      settings: AppSettings;
    };
    const lang: StoryLanguage = storyLanguage ?? "vi";

    if (!getActiveKey(settings)) {
      const prov = settings.scriptProvider || "deepseek";
      return NextResponse.json(
        { error: `${prov} API key is not set. Go to Settings and add your key.` },
        { status: 400 }
      );
    }

    const raw = await callLLM(
      [
        { role: "system", content: systemPrompt(lang) },
        { role: "user",   content: userPrompt(title, genre, numChapters, lang, hook) },
      ],
      settings
    );

    const master = parseJsonSafe(raw);
    return NextResponse.json(master);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
