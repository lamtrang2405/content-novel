"""
STEP 4 — Image-to-Video via Kling AI API
──────────────────────────────────────────
Sends each static scene image to Kling AI (image-to-video model)
with a camera_motion prompt, polls until ready, then downloads the MP4.

Swap KLING_API_URL / payload format if you prefer Runway or Luma.
"""

import logging
import os
import sys
import time

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import config

logger = logging.getLogger(__name__)


# Camera motion → natural language hints for the model
MOTION_HINTS = {
    "zoom_in":   "slow cinematic zoom in, subtle",
    "pan_left":  "slow pan left, handheld feel",
    "pan_right":  "slow pan right, handheld feel",
    "tilt_up":   "slow tilt upward, dramatic",
    "static":    "very subtle breathing motion, eyes blink naturally",
}

DEFAULT_MOTION = "subtle camera drift, natural breathing, hair moves slightly in wind"


# ─── KLING SUBMIT + POLL ──────────────────────────────────────────────────────

def _submit_image_to_video(image_path: str, motion_hint: str) -> str:
    """Submit image to Kling AI. Returns task_id."""
    headers = {"Authorization": f"Bearer {config.KLING_API_KEY}"}

    with open(image_path, "rb") as img_file:
        files = {"image": (os.path.basename(image_path), img_file, "image/jpeg")}
        data  = {
            "prompt":   motion_hint,
            "duration": str(config.VIDEO_DURATION),
            "fps":      str(config.VIDEO_FPS),
            "aspect_ratio": "9:16",
        }
        for attempt in range(1, config.RETRY_LIMIT + 1):
            try:
                resp = requests.post(
                    config.KLING_API_URL, headers=headers,
                    files=files, data=data, timeout=60
                )
                resp.raise_for_status()
                return resp.json()["task_id"]
            except Exception as e:
                logger.warning(f"Kling submit attempt {attempt}: {e}")
                if attempt < config.RETRY_LIMIT:
                    time.sleep(config.RETRY_DELAY_SEC * attempt)
    raise RuntimeError(f"Kling submit failed for {image_path}")


def _poll_kling_task(task_id: str, timeout: int = 300) -> str:
    """Poll Kling task until completed. Returns video download URL."""
    headers = {"Authorization": f"Bearer {config.KLING_API_KEY}"}
    status_url = f"{config.KLING_API_URL}/{task_id}"
    deadline = time.time() + timeout

    while time.time() < deadline:
        try:
            resp = requests.get(status_url, headers=headers, timeout=30)
            resp.raise_for_status()
            body = resp.json()
            status = body.get("status", "")
            if status == "completed":
                return body["video_url"]
            if status == "failed":
                raise RuntimeError(f"Kling task {task_id} failed")
            logger.debug(f"Kling task {task_id} status: {status} — waiting…")
            time.sleep(10)
        except RuntimeError:
            raise
        except Exception as e:
            logger.warning(f"Poll error: {e}")
            time.sleep(5)

    raise TimeoutError(f"Kling task {task_id} timed out after {timeout}s")


def _download_video(url: str, out_path: str) -> None:
    resp = requests.get(url, stream=True, timeout=120)
    resp.raise_for_status()
    with open(out_path, "wb") as f:
        for chunk in resp.iter_content(chunk_size=8192):
            f.write(chunk)


# ─── PUBLIC INTERFACE ─────────────────────────────────────────────────────────

def image_to_video_scene(
    image_path: str,
    scene: dict,
    story_slug: str,
    chapter_num: int,
) -> str:
    """
    Convert one scene image → MP4 clip.
    Returns the saved video path.
    """
    if not image_path or not os.path.exists(image_path):
        logger.warning(f"[Step4] Missing image for scene {scene['scene_number']}, skipping.")
        return ""

    scene_num = scene["scene_number"]
    out_dir   = os.path.join(config.VIDEO_DIR, story_slug, f"chapter_{chapter_num:02d}")
    os.makedirs(out_dir, exist_ok=True)
    out_path  = os.path.join(out_dir, f"Scene_{scene_num:02d}.mp4")

    if os.path.exists(out_path):
        logger.info(f"[Step4] Video exists, skip: {out_path}")
        return out_path

    camera_key  = scene.get("camera_motion", "static")
    motion_hint = MOTION_HINTS.get(camera_key, DEFAULT_MOTION)
    # Append scene context to motion prompt
    location = scene.get("location", "")
    if location:
        motion_hint += f", location: {location}"

    logger.info(f"[Step4] Submitting image-to-video Ch{chapter_num} Scene{scene_num}")
    task_id   = _submit_image_to_video(image_path, motion_hint)
    video_url = _poll_kling_task(task_id)

    logger.info(f"[Step4] Downloading video Ch{chapter_num} Scene{scene_num}")
    _download_video(video_url, out_path)
    logger.info(f"[Step4] Saved → {out_path}")
    return out_path


def image_to_video_chapter(
    scenes: list[dict],
    image_paths: list[str],
    story_slug: str,
    chapter_num: int,
) -> list[str]:
    """Process all scenes of one chapter sequentially (Kling is slow)."""
    video_paths = []
    for scene, img_path in zip(scenes, image_paths):
        vp = image_to_video_scene(img_path, scene, story_slug, chapter_num)
        video_paths.append(vp)
    return video_paths


def image_to_video_story(
    all_chapter_scenes: dict[int, list],
    all_image_paths: dict[int, list[str]],
    story_slug: str,
) -> dict[int, list[str]]:
    video_paths = {}
    for ch_num, scenes in all_chapter_scenes.items():
        video_paths[ch_num] = image_to_video_chapter(
            scenes, all_image_paths[ch_num], story_slug, ch_num
        )
    return video_paths
