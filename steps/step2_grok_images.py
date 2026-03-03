"""
STEP 2 — Image Generation via Grok (xAI) API
─────────────────────────────────────────────
Reads chapter JSON files, extracts grok_image_prompt per scene,
calls Grok image API, and saves Scene_XX.jpg files.
"""

import base64
import json
import logging
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import config

logger = logging.getLogger(__name__)


def _build_prompt(scene: dict, male_appearance: str, female_appearance: str) -> str:
    """
    Merge the scene's grok_image_prompt with fixed character anchors
    to maximise consistency across scenes.
    """
    base = scene.get("grok_image_prompt", "")
    # Append character anchors if not already present
    if male_appearance[:30].lower() not in base.lower():
        base = f"{base}, male lead: {male_appearance}"
    if female_appearance[:30].lower() not in base.lower():
        base = f"{base}, female lead: {female_appearance}"
    return base + ", vertical 9:16 aspect ratio, cinematic lighting, 8K resolution"


def _call_grok_image(prompt: str) -> bytes:
    """Call Grok image API; return raw image bytes (JPEG)."""
    headers = {
        "Authorization": f"Bearer {config.GROK_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": config.GROK_IMAGE_MODEL,
        "prompt": prompt,
        "n": 1,
        "response_format": "b64_json",
    }
    for attempt in range(1, config.RETRY_LIMIT + 1):
        try:
            resp = requests.post(config.GROK_API_URL, headers=headers,
                                 json=payload, timeout=120)
            resp.raise_for_status()
            b64 = resp.json()["data"][0]["b64_json"]
            return base64.b64decode(b64)
        except Exception as e:
            logger.warning(f"Grok image attempt {attempt} failed: {e}")
            if attempt < config.RETRY_LIMIT:
                time.sleep(config.RETRY_DELAY_SEC * attempt)
    raise RuntimeError(f"Grok image API failed: {prompt[:80]}")


def generate_image_for_scene(
    scene: dict,
    story_slug: str,
    chapter_num: int,
    male_appearance: str,
    female_appearance: str,
) -> str:
    """
    Generate and save one scene image.
    Returns the saved file path.
    """
    scene_num = scene["scene_number"]
    out_dir = os.path.join(config.IMAGES_DIR, story_slug, f"chapter_{chapter_num:02d}")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"Scene_{scene_num:02d}.jpg")

    if os.path.exists(out_path):
        logger.info(f"[Step2] Image exists, skip: {out_path}")
        return out_path

    prompt = _build_prompt(scene, male_appearance, female_appearance)
    logger.info(f"[Step2] Generating image Ch{chapter_num} Scene{scene_num}")
    img_bytes = _call_grok_image(prompt)

    with open(out_path, "wb") as f:
        f.write(img_bytes)
    logger.info(f"[Step2] Saved → {out_path}")
    return out_path


def generate_images_for_chapter(
    scenes: list[dict],
    story_slug: str,
    chapter_num: int,
    master: dict,
) -> list[str]:
    """
    Generate all images for one chapter using a thread pool.
    Returns list of saved file paths (in scene order).
    """
    male_ap  = master["male_lead"]["appearance_prompt_en"]
    female_ap = master["female_lead"]["appearance_prompt_en"]

    results: dict[int, str] = {}

    with ThreadPoolExecutor(max_workers=config.CONCURRENT_API_CALLS) as pool:
        futures = {
            pool.submit(
                generate_image_for_scene,
                scene, story_slug, chapter_num, male_ap, female_ap
            ): scene["scene_number"]
            for scene in scenes
        }
        for future in as_completed(futures):
            sn = futures[future]
            try:
                results[sn] = future.result()
            except Exception as e:
                logger.error(f"[Step2] Chapter {chapter_num} Scene {sn} FAILED: {e}")
                results[sn] = ""

    return [results.get(s["scene_number"], "") for s in scenes]


def generate_images_for_story(
    all_chapter_scenes: dict[int, list],
    story_slug: str,
    master: dict,
) -> dict[int, list[str]]:
    """Generate images for all chapters. Returns {chapter_num: [path, ...]}."""
    image_paths = {}
    for ch_num, scenes in all_chapter_scenes.items():
        image_paths[ch_num] = generate_images_for_chapter(
            scenes, story_slug, ch_num, master
        )
    return image_paths
