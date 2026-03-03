"""
STEP 5 — Post-Production & Render via FFmpeg
──────────────────────────────────────────────
For each chapter:
  1. Generate .srt subtitle file from scene JSON
  2. For each scene: mux video + audio → scene_with_audio.mp4
  3. Concatenate all scenes → chapter_raw.mp4
  4. Burn subtitles onto video → chapter_FINAL.mp4

Requires FFmpeg in system PATH.
"""

import logging
import os
import subprocess
import sys
import tempfile
import json

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import config

logger = logging.getLogger(__name__)


# ─── SRT GENERATION ───────────────────────────────────────────────────────────

def _seconds_to_srt_time(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    ms = int((seconds - int(seconds)) * 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _get_video_duration(video_path: str) -> float:
    """Use ffprobe to get video duration in seconds."""
    if not video_path or not os.path.exists(video_path):
        return float(config.VIDEO_DURATION)
    try:
        cmd = [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", video_path
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        return float(result.stdout.strip())
    except Exception:
        return float(config.VIDEO_DURATION)


def generate_srt(
    scenes: list[dict],
    video_paths: list[str],
    out_path: str,
) -> str:
    """
    Build a .srt subtitle file where each subtitle block
    spans the duration of its corresponding scene clip.
    """
    srt_blocks = []
    current_time = 0.0

    for i, (scene, vpath) in enumerate(zip(scenes, video_paths), start=1):
        subtitle_text = scene.get("screen_subtitle", "").strip()
        if not subtitle_text:
            duration = _get_video_duration(vpath)
            current_time += duration
            continue

        duration   = _get_video_duration(vpath)
        start_time = current_time
        end_time   = current_time + duration
        current_time = end_time

        block = (
            f"{i}\n"
            f"{_seconds_to_srt_time(start_time)} --> {_seconds_to_srt_time(end_time)}\n"
            f"{subtitle_text}\n"
        )
        srt_blocks.append(block)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(srt_blocks))

    logger.info(f"[Step5] SRT saved → {out_path}")
    return out_path


# ─── FFMPEG HELPERS ───────────────────────────────────────────────────────────

def _run_ffmpeg(args: list[str], label: str = "") -> None:
    cmd = ["ffmpeg", "-y"] + args
    logger.debug(f"[Step5] FFmpeg {label}: {' '.join(cmd)}")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        logger.error(f"FFmpeg {label} stderr:\n{result.stderr[-2000:]}")
        raise RuntimeError(f"FFmpeg failed ({label}): {result.stderr[-500:]}")


def _mux_scene(video_path: str, audio_path: str, out_path: str) -> str:
    """Mux one video + one audio track. Returns out_path."""
    if not video_path or not os.path.exists(video_path):
        raise FileNotFoundError(f"Video not found: {video_path}")

    if audio_path and os.path.exists(audio_path):
        _run_ffmpeg([
            "-i", video_path,
            "-i", audio_path,
            "-c:v", "copy",
            "-c:a", "aac",
            "-shortest",
            out_path,
        ], label="mux")
    else:
        # No audio: just copy video
        _run_ffmpeg(["-i", video_path, "-c", "copy", out_path], label="copy")

    return out_path


def _concatenate_scenes(scene_paths: list[str], out_path: str) -> str:
    """Concatenate multiple MP4 clips using FFmpeg concat demuxer."""
    with tempfile.NamedTemporaryFile("w", suffix=".txt",
                                    delete=False, encoding="utf-8") as tmp:
        for p in scene_paths:
            tmp.write(f"file '{p}'\n")
        tmp_path = tmp.name

    try:
        _run_ffmpeg([
            "-f", "concat",
            "-safe", "0",
            "-i", tmp_path,
            "-c", "copy",
            out_path,
        ], label="concat")
    finally:
        os.unlink(tmp_path)

    return out_path


def _burn_subtitles(input_path: str, srt_path: str, out_path: str) -> str:
    """Burn .srt subtitles onto video with large, centered style."""
    force_style = (
        f"FontName={config.SUBTITLE_FONT},"
        f"FontSize={config.SUBTITLE_FONT_SIZE},"
        f"PrimaryColour=&H00FFFFFF,"    # white text
        f"OutlineColour=&H00000000,"    # black outline
        f"BorderStyle=4,"               # opaque box
        f"BackColour=&H80000000,"       # semi-transparent black box
        f"Outline=2,"
        f"Shadow=0,"
        f"MarginV=60,"                  # distance from bottom
        f"Alignment=2"                  # centered bottom
    )
    # FFmpeg on Windows needs forward slashes in filter paths
    srt_escaped = srt_path.replace("\\", "/").replace(":", "\\:")
    _run_ffmpeg([
        "-i", input_path,
        "-vf", f"subtitles='{srt_escaped}':force_style='{force_style}'",
        "-c:a", "copy",
        "-vcodec", "libx264",
        "-crf", "20",
        "-preset", "fast",
        "-s", config.FINAL_VIDEO_RESOLUTION,
        out_path,
    ], label="subtitles")
    return out_path


# ─── PUBLIC PIPELINE ─────────────────────────────────────────────────────────

def render_chapter(
    scenes: list[dict],
    video_paths: list[str],
    audio_paths: list[str],
    story_slug: str,
    chapter_num: int,
) -> str:
    """
    Full render pipeline for one chapter.
    Returns path to final MP4.
    """
    chapter_tag = f"chapter_{chapter_num:02d}"
    work_dir    = os.path.join(config.VIDEO_DIR, story_slug, chapter_tag)
    final_dir   = os.path.join(config.FINAL_DIR, story_slug)
    srt_dir     = os.path.join(config.SUBTITLES_DIR, story_slug)
    os.makedirs(work_dir, exist_ok=True)
    os.makedirs(final_dir, exist_ok=True)
    os.makedirs(srt_dir, exist_ok=True)

    final_path = os.path.join(final_dir, f"{chapter_tag}_FINAL.mp4")
    if os.path.exists(final_path):
        logger.info(f"[Step5] Final video exists, skip: {final_path}")
        return final_path

    # 1. Generate SRT
    srt_path = os.path.join(srt_dir, f"{chapter_tag}.srt")
    generate_srt(scenes, video_paths, srt_path)

    # 2. Mux each scene video + audio
    muxed_paths = []
    for scene, vpath, apath in zip(scenes, video_paths, audio_paths):
        sn = scene["scene_number"]
        if not vpath or not os.path.exists(vpath):
            logger.warning(f"[Step5] Missing video for scene {sn}, skipping.")
            continue
        mux_out = os.path.join(work_dir, f"muxed_{sn:02d}.mp4")
        if os.path.exists(mux_out):
            muxed_paths.append(mux_out)
            continue
        try:
            _mux_scene(vpath, apath, mux_out)
            muxed_paths.append(mux_out)
        except Exception as e:
            logger.error(f"[Step5] Mux failed scene {sn}: {e}")

    if not muxed_paths:
        raise RuntimeError(f"No valid scene videos for {story_slug} ch{chapter_num}")

    # 3. Concatenate scenes
    concat_path = os.path.join(work_dir, f"{chapter_tag}_concat.mp4")
    _concatenate_scenes(muxed_paths, concat_path)

    # 4. Burn subtitles
    _burn_subtitles(concat_path, srt_path, final_path)

    logger.info(f"[Step5] Final video saved → {final_path}")
    return final_path


def render_story(
    all_chapter_scenes: dict[int, list],
    all_video_paths: dict[int, list[str]],
    all_audio_paths: dict[int, list[str]],
    story_slug: str,
) -> dict[int, str]:
    """Render all chapters of a story. Returns {chapter_num: final_mp4_path}."""
    final_paths = {}
    for ch_num, scenes in all_chapter_scenes.items():
        try:
            final_paths[ch_num] = render_chapter(
                scenes,
                all_video_paths[ch_num],
                all_audio_paths[ch_num],
                story_slug,
                ch_num,
            )
        except Exception as e:
            logger.error(f"[Step5] Render failed for chapter {ch_num}: {e}")
            final_paths[ch_num] = ""
    return final_paths
