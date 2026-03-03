import { NextRequest, NextResponse } from "next/server";
import { generateImage, buildScenePrompt } from "@/lib/image-gen";
import { AppSettings } from "@/lib/store";

interface Scene {
  scene_number: number;
  grok_image_prompt: string;
  location?: string;
}

interface Master {
  male_lead: { appearance_prompt_en: string };
  female_lead: { appearance_prompt_en: string };
}

export async function POST(req: NextRequest) {
  try {
    const { scenes, master, chapterNum, settings } = (await req.json()) as {
      scenes: Scene[];
      master: Master;
      chapterNum: number;
      settings: AppSettings;
    };

    const provider = settings?.imageProvider ?? "gemini";

    if (provider === "grok" && !settings?.grokKey) {
      return NextResponse.json({ error: "Grok API key not configured" }, { status: 400 });
    }
    if (provider === "gemini" && !settings?.geminiKey) {
      return NextResponse.json({ error: "Gemini API key not configured" }, { status: 400 });
    }

    const results: string[] = [];

    for (const scene of scenes) {
      const prompt = buildScenePrompt(
        scene.grok_image_prompt,
        master.male_lead.appearance_prompt_en,
        master.female_lead.appearance_prompt_en
      );
      try {
        const url = await generateImage(prompt, settings, "9:16");
        results.push(url);
      } catch (e) {
        console.error(`Image error Ch${chapterNum} Scene${scene.scene_number}: ${e}`);
        results.push("");
      }
    }

    return NextResponse.json(results);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
