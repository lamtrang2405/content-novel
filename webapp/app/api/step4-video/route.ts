import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import os from "os";

const execAsync = promisify(exec);

/**
 * Step 4 — Image → Video via FFmpeg Ken Burns effect.
 * Kling AI is removed. Every static 9:16 image becomes a 5-second clip
 * with a slow cinematic zoom/pan driven by the scene's camera_motion field.
 *
 * If FFmpeg is not installed, we return the image URLs as-is so Step 5
 * can still produce a slide-show concatenation.
 */

interface Scene {
  scene_number: number;
  camera_motion?: string;
}

const DURATION = 5;      // seconds per clip
const FPS      = 24;
const FRAMES   = DURATION * FPS;  // 120 frames

// zoompan expressions per camera_motion value
function zoompanExpr(motion: string): { z: string; x: string; y: string } {
  switch (motion) {
    case "zoom_in":
      return {
        z: "min(zoom+0.0012,1.5)",
        x: "iw/2-(iw/zoom/2)",
        y: "ih/2-(ih/zoom/2)",
      };
    case "pan_left":
      return {
        z: "1.1",
        x: `iw*0.1*on/${FRAMES}`,
        y: "ih/2-(ih/zoom/2)",
      };
    case "pan_right":
      return {
        z: "1.1",
        x: `iw*0.1-iw*0.1*on/${FRAMES}`,
        y: "ih/2-(ih/zoom/2)",
      };
    case "tilt_up":
      return {
        z: "1.1",
        x: "iw/2-(iw/zoom/2)",
        y: `ih*0.1-ih*0.1*on/${FRAMES}`,
      };
    default: // static — very gentle drift
      return {
        z: "min(zoom+0.0005,1.08)",
        x: "iw/2-(iw/zoom/2)",
        y: "ih/2-(ih/zoom/2)",
      };
  }
}

async function ffmpegAvailable(): Promise<boolean> {
  try { await execAsync("ffmpeg -version"); return true; }
  catch { return false; }
}

async function makeClip(imageUrl: string, motion: string, outPath: string): Promise<void> {
  const { z, x, y } = zoompanExpr(motion);
  const zp = `zoompan=z='${z}':x='${x}':y='${y}':d=${FRAMES}:s=1080x1920:fps=${FPS}`;
  const filter = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${zp},fps=${FPS}`;

  await execAsync(
    `ffmpeg -y -loop 1 -i "${imageUrl}" -vf "${filter}" -t ${DURATION} -c:v libx264 -pix_fmt yuv420p -preset fast "${outPath}"`
  );
}

export async function POST(req: NextRequest) {
  try {
    const { scenes, imagePaths, chapterNum } = (await req.json()) as {
      scenes: Scene[];
      imagePaths: string[];
      chapterNum: number;
    };

    const hasFFmpeg = await ffmpegAvailable();
    const tmpDir = path.join(os.tmpdir(), `novel_v4_ch${chapterNum}_${Date.now()}`);
    await fs.mkdir(tmpDir, { recursive: true });

    const results: string[] = [];

    for (let i = 0; i < scenes.length; i++) {
      const scene    = scenes[i];
      const imgUrl   = imagePaths[i] || "";
      const sn       = scene.scene_number;
      const outPath  = path.join(tmpDir, `scene_${String(sn).padStart(2, "0")}.mp4`);

      if (!imgUrl) {
        results.push("");
        continue;
      }

      if (!hasFFmpeg) {
        // No FFmpeg — return the image URL; step5 will skip video encode
        results.push(imgUrl);
        continue;
      }

      try {
        const motion = scene.camera_motion || "static";
        await makeClip(imgUrl, motion, outPath);
        results.push(outPath);
      } catch (e) {
        console.error(`[Step4] FFmpeg failed scene ${sn}: ${e}`);
        results.push(imgUrl);  // fallback: return image
      }
    }

    return NextResponse.json(results);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
