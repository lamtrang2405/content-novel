import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import os from "os";

const execAsync = promisify(exec);

interface Scene {
  scene_number: number;
  screen_subtitle: string;
}

function secondsToSrt(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

async function ffmpegAvailable(): Promise<boolean> {
  try {
    await execAsync("ffmpeg -version");
    return true;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { scenes, videoPaths, audioPaths, chapterNum, title } = await req.json();

    const hasFFmpeg = await ffmpegAvailable();
    const tmpDir = path.join(os.tmpdir(), `novel_ch${chapterNum}_${Date.now()}`);
    await fs.mkdir(tmpDir, { recursive: true });

    // Generate SRT content
    const SCENE_DURATION = 5;
    let srtContent = "";
    let currentTime = 0;
    let subIdx = 1;

    for (const scene of scenes as Scene[]) {
      const subtitle = scene.screen_subtitle?.trim();
      if (subtitle) {
        srtContent += `${subIdx}\n${secondsToSrt(currentTime)} --> ${secondsToSrt(currentTime + SCENE_DURATION)}\n${subtitle}\n\n`;
        subIdx++;
      }
      currentTime += SCENE_DURATION;
    }

    const srtPath = path.join(tmpDir, `chapter_${chapterNum}.srt`);
    await fs.writeFile(srtPath, srtContent, "utf-8");

    if (!hasFFmpeg) {
      // Return SRT content and metadata as JSON so UI can display subtitles
      return NextResponse.json({
        type: "no-ffmpeg",
        message: "FFmpeg not found. Returning SRT and manifest for manual assembly.",
        srtContent,
        srtPath,
        videoPaths,
        audioPaths,
        chapterNum,
        title,
      });
    }

    // Build concat list (only valid paths/URLs)
    const validVideos = (videoPaths as string[]).filter(Boolean);
    if (validVideos.length === 0) {
      return NextResponse.json({ error: "No valid video clips found" }, { status: 400 });
    }

    // Write concat file
    const concatFile = path.join(tmpDir, "concat.txt");
    const concatContent = validVideos.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n");
    await fs.writeFile(concatFile, concatContent, "utf-8");

    const concatOut = path.join(tmpDir, `chapter_${chapterNum}_concat.mp4`);
    const finalOut = path.join(tmpDir, `chapter_${chapterNum}_FINAL.mp4`);

    // Concatenate clips
    await execAsync(
      `ffmpeg -y -f concat -safe 0 -i "${concatFile}" -c copy "${concatOut}"`
    );

    // Burn subtitles
    const srtEscaped = srtPath.replace(/\\/g, "/").replace(":", "\\:");
    const subtitleFilter = `subtitles='${srtEscaped}':force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=4,BackColour=&H80000000,Outline=2,MarginV=60,Alignment=2'`;

    await execAsync(
      `ffmpeg -y -i "${concatOut}" -vf "${subtitleFilter}" -c:a copy -vcodec libx264 -crf 20 -preset fast "${finalOut}"`
    );

    return NextResponse.json(finalOut);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
