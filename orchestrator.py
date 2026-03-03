"""
Main Orchestrator
──────────────────
Coordinates all 5 pipeline steps for a single story job.
Called by the dashboard (main.py) for each row in the batch.
"""

import json
import logging
import os
import sys
import time
from dataclasses import dataclass, field
from typing import Callable, Optional

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config
from steps.step1_deepseek     import generate_master_prompt, generate_all_chapters, _slugify
from steps.step2_grok_images  import generate_images_for_story
from steps.step3_ai33_audio   import generate_audio_for_story
from steps.step4_image_to_video import image_to_video_story
from steps.step5_ffmpeg_render  import render_story

logger = logging.getLogger(__name__)


@dataclass
class StoryJob:
    title:        str
    genre:        str
    num_chapters: int
    status:       str = "pending"      # pending | running | done | failed
    progress:     float = 0.0          # 0.0 – 1.0
    error:        str = ""
    final_paths:  dict = field(default_factory=dict)  # {chapter_num: mp4_path}


@dataclass
class PipelineState:
    job:         StoryJob
    master:      Optional[dict] = None
    chapters:    dict = field(default_factory=dict)
    images:      dict = field(default_factory=dict)
    audios:      dict = field(default_factory=dict)
    videos:      dict = field(default_factory=dict)
    finals:      dict = field(default_factory=dict)


# ─── STEP WEIGHTS (for progress bar) ─────────────────────────────────────────
STEP_WEIGHTS = {
    "master":  0.05,
    "chapters": 0.15,
    "images":   0.25,
    "audio":    0.15,
    "video":    0.25,
    "render":   0.15,
}


def run_story_pipeline(
    job: StoryJob,
    on_progress: Optional[Callable[[StoryJob], None]] = None,
    skip_video: bool = False,
) -> StoryJob:
    """
    Execute all pipeline steps for one story.
    `on_progress` is called after each major step with updated job state.
    Set skip_video=True to skip Kling (useful for testing).
    """
    slug = _slugify(job.title)
    state = PipelineState(job=job)

    def _notify(step_name: str, weight: float):
        job.progress = min(job.progress + weight, 0.99)
        logger.info(f"[{job.title}] ✓ {step_name} — {job.progress*100:.0f}%")
        if on_progress:
            on_progress(job)

    try:
        job.status = "running"

        # ── Step 1a: Master Prompt ────────────────────────────────────────────
        state.master = generate_master_prompt(job.title, job.genre, job.num_chapters)
        _notify("Master prompt", STEP_WEIGHTS["master"])

        # ── Step 1b: Chapter JSONs ────────────────────────────────────────────
        state.chapters = generate_all_chapters(state.master, job.num_chapters)
        _notify("Chapter scripts", STEP_WEIGHTS["chapters"])

        # ── Step 2: Images ────────────────────────────────────────────────────
        state.images = generate_images_for_story(state.chapters, slug, state.master)
        _notify("Images generated", STEP_WEIGHTS["images"])

        # ── Step 3: Audio ─────────────────────────────────────────────────────
        state.audios = generate_audio_for_story(state.chapters, slug)
        _notify("Audio generated", STEP_WEIGHTS["audio"])

        # ── Step 4: Image → Video ─────────────────────────────────────────────
        if skip_video:
            # Use static images as placeholders (wrap each image in a 5s video via FFmpeg)
            state.videos = _fake_video_from_images(state.chapters, state.images, slug)
        else:
            state.videos = image_to_video_story(state.chapters, state.images, slug)
        _notify("Video clips created", STEP_WEIGHTS["video"])

        # ── Step 5: Render ────────────────────────────────────────────────────
        state.finals = render_story(state.chapters, state.videos, state.audios, slug)
        _notify("Final render", STEP_WEIGHTS["render"])

        job.final_paths = state.finals
        job.progress    = 1.0
        job.status      = "done"
        logger.info(f"[{job.title}] Pipeline COMPLETE")

    except Exception as e:
        job.status = "failed"
        job.error  = str(e)
        logger.error(f"[{job.title}] Pipeline FAILED: {e}", exc_info=True)

    if on_progress:
        on_progress(job)
    return job


# ─── FALLBACK: Static image → short video via FFmpeg ─────────────────────────

def _fake_video_from_images(
    all_chapters: dict, all_images: dict, slug: str
) -> dict:
    """
    Convert static JPGs to MP4 using FFmpeg (no Kling needed).
    Applies a Ken Burns zoom-in effect.
    """
    import subprocess

    video_paths = {}
    for ch_num, scenes in all_chapters.items():
        ch_videos = []
        for scene, img_path in zip(scenes, all_images.get(ch_num, [])):
            sn = scene["scene_number"]
            if not img_path or not os.path.exists(img_path):
                ch_videos.append("")
                continue
            out_dir = os.path.join(config.VIDEO_DIR, slug, f"chapter_{ch_num:02d}")
            os.makedirs(out_dir, exist_ok=True)
            out_path = os.path.join(out_dir, f"Scene_{sn:02d}.mp4")
            if os.path.exists(out_path):
                ch_videos.append(out_path)
                continue
            # Ken Burns zoom-in using zoompan filter
            cmd = [
                "ffmpeg", "-y",
                "-loop", "1",
                "-i", img_path,
                "-vf", (
                    f"scale={config.FINAL_VIDEO_RESOLUTION.replace('x',':')},"
                    "zoompan=z='min(zoom+0.0015,1.5)':d=125:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)',"
                    f"fps={config.VIDEO_FPS}"
                ),
                "-t", str(config.VIDEO_DURATION),
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                out_path,
            ]
            try:
                subprocess.run(cmd, capture_output=True, check=True, timeout=120)
                ch_videos.append(out_path)
                logger.info(f"[Step4-fake] Scene video saved → {out_path}")
            except Exception as e:
                logger.error(f"[Step4-fake] FFmpeg failed scene {sn}: {e}")
                ch_videos.append("")
        video_paths[ch_num] = ch_videos
    return video_paths
