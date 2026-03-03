import { NextRequest, NextResponse } from "next/server";

interface Scene {
  scene_number: number;
  ai33_audio_script: string;
  screen_subtitle?: string;
  scene_tone?: string;
}

const BGM_MAP: Record<string, string> = {
  romantic: "bgm_romantic_soft",
  tense: "bgm_tense_dramatic",
  sad: "bgm_sad_piano",
  happy: "bgm_happy_upbeat",
  neutral: "bgm_neutral_ambient",
};

const EMOTION_KEYWORDS: Record<string, string[]> = {
  angry:    ["tức giận", "giận dữ", "lạnh lùng", "angry", "cold", "furious"],
  sad:      ["khóc lóc", "buồn", "đau khổ", "sad", "crying", "tears", "heartbroken"],
  romantic: ["ngọt ngào", "lãng mạn", "romantic", "tender", "loving", "gentle"],
  happy:    ["vui vẻ", "hạnh phúc", "happy", "excited", "joyful", "smile"],
};

// Derive the ISO language code sent to AI33 from the stored ai33Language value
function resolveLanguage(ai33Language: string | undefined): string {
  if (!ai33Language) return "vi";
  if (ai33Language.startsWith("en-us")) return "en-US";
  if (ai33Language.startsWith("en-gb")) return "en-GB";
  return "vi";
}

function detectEmotion(script: string): string {
  const lower = script.toLowerCase();
  for (const [emotion, keywords] of Object.entries(EMOTION_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) return emotion;
  }
  return "neutral";
}

function stripDirections(script: string): string {
  return script.replace(/\([^)]*\)/g, "").trim();
}

export async function POST(req: NextRequest) {
  try {
    const { scenes, chapterNum, settings } = await req.json();

    if (!settings?.ai33Key) {
      // Return empty placeholder paths so pipeline continues without audio
      return NextResponse.json((scenes as Scene[]).map(() => ""));
    }

    const results: string[] = [];

    for (const scene of scenes as Scene[]) {
      const script = scene.ai33_audio_script || scene.screen_subtitle || "";
      if (!script.trim()) {
        results.push("");
        continue;
      }

      const emotion = detectEmotion(script);
      const cleanText = stripDirections(script);
      const tone = scene.scene_tone || "neutral";
      const bgm = BGM_MAP[tone] || BGM_MAP.neutral;

      try {
        const res = await fetch(settings.ai33ApiUrl || "https://api.ai33.pro/v1/tts", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${settings.ai33Key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: cleanText,
            voice_id: settings.ai33Voice || "vi-female-01",
            emotion,
            bgm,
            output_format: "mp3",
            language: resolveLanguage(settings.ai33Language),
          }),
        });

        if (!res.ok) {
          console.error(`AI33 error Ch${chapterNum} Scene${scene.scene_number}: ${await res.text()}`);
          results.push("");
          continue;
        }

        // AI33 returns audio URL or base64
        const contentType = res.headers.get("Content-Type") || "";
        if (contentType.includes("audio")) {
          // Return placeholder — client can't store binary files directly
          results.push(`audio_ch${chapterNum}_scene${scene.scene_number}`);
        } else {
          const data = await res.json();
          results.push(data.audio_url || data.url || "");
        }
      } catch (e) {
        console.error(`AI33 exception: ${e}`);
        results.push("");
      }
    }

    return NextResponse.json(results);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
