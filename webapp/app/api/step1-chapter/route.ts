import { NextRequest, NextResponse } from "next/server";
import { callLLM, parseJsonSafe, getActiveKey } from "@/lib/llm";
import { AppSettings } from "@/lib/store";
import type { StoryLanguage } from "@/lib/store";

const dialogueLangNote = (lang: StoryLanguage) =>
  lang === "en"
    ? "OUTPUT LANGUAGE: ENGLISH ONLY. ai33_audio_script (voice/narration) and screen_subtitle MUST be in English. Do not use Vietnamese. Keep grok_image_prompt in English."
    : "Viết ai33_audio_script và screen_subtitle bằng TIẾNG VIỆT (lời thoại và phụ đề). Giữ grok_image_prompt bằng tiếng Anh.";

const chapterSystemPrompt = (lang: StoryLanguage) =>
  lang === "en"
    ? "You are a Short Drama romance scriptwriter. Story language is ENGLISH: all dialogue (ai33_audio_script) and on-screen subtitles (screen_subtitle) must be written in English only. Return ONLY a valid JSON array, no other text."
    : "You are a Short Drama romance scriptwriter. Each scene must be punchy and suitable for 9:16 vertical video. Return ONLY a valid JSON array, no other text.";

const userPrompt = (
  title: string, chapterNum: number, summary: string, tone: string,
  maleName: string, maleAp: string, femaleName: string, femaleAp: string,
  setting: string, maxScenes: number, storyLanguage: StoryLanguage
) => `
Write Chapter ${chapterNum} for story "${title}".
Chapter summary: ${summary}
Tone: ${tone}

Characters (KEEP appearance description identical in every scene):
- Male lead: ${maleName} — ${maleAp}
- Female lead: ${femaleName} — ${femaleAp}
- Setting: ${setting}

STORY LANGUAGE: ${dialogueLangNote(storyLanguage)}
${storyLanguage === "en" ? "\nCRITICAL: Write every ai33_audio_script and screen_subtitle in English only. No Vietnamese.\n" : ""}

Split into ${maxScenes} scenes. Return a JSON array only:
[
  {
    "scene_number": 1,
    "location": "English: e.g. Luxury executive office, floor-to-ceiling glass, night city lights",
    "grok_image_prompt": "Full English. Character (fixed appearance) + location + cinematic lighting + 8K, aspect ratio 9:16, photorealistic",
    "ai33_audio_script": "(Voice direction + emotion) Dialogue or narration in the story language",
    "screen_subtitle": "On-screen subtitle text in the story language",
    "scene_tone": "tense",
    "camera_motion": "zoom_in"
  }
]

camera_motion options: zoom_in | pan_left | pan_right | tilt_up | static`;

export async function POST(req: NextRequest) {
  try {
    const { master, chapterNum, storyLanguage, settings } = (await req.json()) as {
      master: {
        title: string;
        setting: string;
        tone: string;
        chapter_outline: { chapter: number; title: string; summary: string; tone: string }[];
        male_lead: { name: string; appearance_prompt_en: string };
        female_lead: { name: string; appearance_prompt_en: string };
      };
      chapterNum: number;
      storyLanguage?: StoryLanguage;
      settings: AppSettings;
    };
    const lang: StoryLanguage = storyLanguage ?? "vi";

    if (!getActiveKey(settings)) {
      return NextResponse.json({ error: "Script AI API key not set" }, { status: 400 });
    }

    const outline = master.chapter_outline || [];
    const chInfo  = outline.find((c) => c.chapter === chapterNum) || {
      summary: `Chapter ${chapterNum}`, tone: master.tone || "romantic",
    };

    const raw = await callLLM(
      [
        { role: "system", content: chapterSystemPrompt(lang) },
        {
          role: "user",
          content: userPrompt(
            master.title,
            chapterNum,
            chInfo.summary,
            chInfo.tone,
            master.male_lead.name,
            master.male_lead.appearance_prompt_en,
            master.female_lead.name,
            master.female_lead.appearance_prompt_en,
            master.setting,
            settings.maxScenes || 6,
            lang
          ),
        },
      ],
      settings
    );

    const scenes = parseJsonSafe(raw);
    return NextResponse.json(scenes);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
