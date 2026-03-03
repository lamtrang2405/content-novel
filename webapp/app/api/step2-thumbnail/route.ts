import { NextRequest, NextResponse } from "next/server";
import { generateImage, buildThumbnailPrompt } from "@/lib/image-gen";
import { AppSettings } from "@/lib/store";

interface Master {
  title: string;
  thumbnail_prompt?: string;
  thumbnail_title_overlay?: string;
  male_lead: { name: string; appearance_prompt_en: string };
  female_lead: { name: string; appearance_prompt_en: string };
  setting?: string;
  tone?: string;
}

export async function POST(req: NextRequest) {
  try {
    const { master, settings } = (await req.json()) as {
      master: Master;
      settings: AppSettings;
    };

    const provider = settings?.imageProvider ?? "gemini";

    if (provider === "grok" && !settings?.grokKey) {
      return NextResponse.json(
        { error: "Grok API key not configured — thumbnail skipped" },
        { status: 400 }
      );
    }
    if (provider === "gemini" && !settings?.geminiKey) {
      return NextResponse.json(
        { error: "Gemini API key not configured — thumbnail skipped" },
        { status: 400 }
      );
    }

    const prompt = buildThumbnailPrompt(master);
    const url = await generateImage(prompt, settings, "16:9");

    return NextResponse.json({
      url,
      prompt,
      titleOverlay: master.thumbnail_title_overlay || master.title,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
