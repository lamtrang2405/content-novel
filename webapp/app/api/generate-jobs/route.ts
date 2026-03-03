import { NextRequest, NextResponse } from "next/server";
import { callLLM, parseJsonSafe, getActiveKey } from "@/lib/llm";
import { AppSettings } from "@/lib/store";

const SYSTEM = `You are a creative Vietnamese short-drama content strategist.
Given a user prompt, generate a batch of story job definitions.
Return ONLY a valid JSON array — no markdown, no extra text.`;

const buildUser = (userPrompt: string) => `
User request: "${userPrompt}"

Generate a list of story jobs based on this request.
Each story must be unique — different title, different plot hook, different character dynamic.

Return a JSON array like this:
[
  {
    "title": "Tên truyện tiếng Việt, catchy và hấp dẫn",
    "genre": "one of: ngôn tình | cổ đại | hiện đại | xuyên không | hào môn | tổng tài | kinh dị | hài hước",
    "numChapters": 30,
    "hook": "1-sentence plot hook to help the pipeline write better stories"
  }
]

Rules:
- "title" must be in Vietnamese, evocative and marketable
- "genre" must be exactly one of the listed options
- "numChapters" between 10 and 50 depending on story complexity
- "hook" is a single English sentence capturing the core dramatic tension
- Make each story distinctly different from the others
- Return ONLY the JSON array, nothing else`;

export interface GeneratedJob {
  title: string;
  genre: string;
  numChapters: number;
  hook: string;
}

export async function POST(req: NextRequest) {
  try {
    const { userPrompt, settings } = (await req.json()) as {
      userPrompt: string;
      settings: AppSettings;
    };

    if (!userPrompt?.trim()) {
      return NextResponse.json({ error: "Prompt is empty" }, { status: 400 });
    }

    if (!getActiveKey(settings)) {
      const prov = settings.scriptProvider || "deepseek";
      return NextResponse.json(
        { error: `${prov} API key not set — go to Settings first` },
        { status: 400 }
      );
    }

    const raw = await callLLM(
      [
        { role: "system", content: SYSTEM },
        { role: "user",   content: buildUser(userPrompt) },
      ],
      settings
    );

    const jobs = parseJsonSafe(raw) as GeneratedJob[];

    // Validate and sanitise
    const VALID_GENRES = new Set([
      "ngôn tình", "cổ đại", "hiện đại", "xuyên không",
      "hào môn", "tổng tài", "kinh dị", "hài hước",
    ]);

    const sanitised = jobs
      .filter((j) => j.title && j.genre)
      .map((j) => ({
        title:       j.title.trim(),
        genre:       VALID_GENRES.has(j.genre) ? j.genre : "ngôn tình",
        numChapters: Math.min(Math.max(Number(j.numChapters) || 30, 5), 50),
        hook:        j.hook || "",
      }));

    return NextResponse.json(sanitised);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
