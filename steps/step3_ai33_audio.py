"""
STEP 3 — Audio (TTS + BGM) via AI33 Pro API
─────────────────────────────────────────────
Reads ai33_audio_script from each scene JSON,
calls AI33 Pro TTS, applies BGM matching scene_tone,
saves Audio_XX.mp3 files.
"""

import json
import logging
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import config

logger = logging.getLogger(__name__)


# ─── EMOTION TAG PARSER ───────────────────────────────────────────────────────

EMOTION_PATTERNS = {
    "angry":    ["tức giận", "giận dữ", "lạnh lùng", "angry", "cold"],
    "sad":      ["khóc lóc", "buồn", "đau khổ", "sad", "crying"],
    "romantic": ["ngọt ngào", "lãng mạn", "romantic", "tender"],
    "happy":    ["vui vẻ", "hạnh phúc", "happy", "excited"],
}

def _detect_emotion(script: str) -> str:
    lower = script.lower()
    for emotion, keywords in EMOTION_PATTERNS.items():
        if any(kw in lower for kw in keywords):
            return emotion
    return "neutral"


def _strip_stage_directions(script: str) -> str:
    """Remove parenthetical directions like (Giọng lạnh lùng) from TTS text."""
    return re.sub(r"\([^)]*\)", "", script).strip()


# ─── AI33 PRO API ─────────────────────────────────────────────────────────────

def _call_ai33_tts(script: str, tone: str) -> bytes:
    """
    Call AI33 Pro TTS endpoint.
    Returns raw MP3 bytes.
    """
    emotion = _detect_emotion(script)
    clean_text = _strip_stage_directions(script)
    bgm_style  = config.BGM_MAP.get(tone, config.BGM_MAP["neutral"])

    headers = {
        "Authorization": f"Bearer {config.AI33_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "text":       clean_text,
        "voice_id":   config.AI33_VOICE_ID,
        "emotion":    emotion,
        "bgm":        bgm_style,
        "output_format": "mp3",
        "language":   "vi",
    }

    for attempt in range(1, config.RETRY_LIMIT + 1):
        try:
            resp = requests.post(config.AI33_API_URL, headers=headers,
                                 json=payload, timeout=120)
            resp.raise_for_status()
            # AI33 may return binary MP3 directly or base64 JSON
            content_type = resp.headers.get("Content-Type", "")
            if "audio" in content_type:
                return resp.content
            # Fallback: base64 JSON
            import base64
            return base64.b64decode(resp.json().get("audio_base64", ""))
        except Exception as e:
            logger.warning(f"AI33 attempt {attempt} failed: {e}")
            if attempt < config.RETRY_LIMIT:
                time.sleep(config.RETRY_DELAY_SEC * attempt)
    raise RuntimeError(f"AI33 API failed for script: {script[:60]}")


# ─── PER-SCENE AUDIO ─────────────────────────────────────────────────────────

def generate_audio_for_scene(
    scene: dict,
    story_slug: str,
    chapter_num: int,
) -> str:
    scene_num = scene["scene_number"]
    script    = scene.get("ai33_audio_script", scene.get("screen_subtitle", ""))
    tone      = scene.get("scene_tone", "neutral")

    out_dir = os.path.join(config.AUDIO_DIR, story_slug, f"chapter_{chapter_num:02d}")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"Audio_{scene_num:02d}.mp3")

    if os.path.exists(out_path):
        logger.info(f"[Step3] Audio exists, skip: {out_path}")
        return out_path

    if not script.strip():
        logger.warning(f"[Step3] Empty script Ch{chapter_num} Scene{scene_num}, skipping audio.")
        return ""

    logger.info(f"[Step3] Generating audio Ch{chapter_num} Scene{scene_num}")
    mp3_bytes = _call_ai33_tts(script, tone)

    with open(out_path, "wb") as f:
        f.write(mp3_bytes)
    logger.info(f"[Step3] Saved → {out_path}")
    return out_path


def generate_audio_for_chapter(
    scenes: list[dict],
    story_slug: str,
    chapter_num: int,
) -> list[str]:
    results: dict[int, str] = {}

    with ThreadPoolExecutor(max_workers=config.CONCURRENT_API_CALLS) as pool:
        futures = {
            pool.submit(generate_audio_for_scene, scene, story_slug, chapter_num): scene["scene_number"]
            for scene in scenes
        }
        for future in as_completed(futures):
            sn = futures[future]
            try:
                results[sn] = future.result()
            except Exception as e:
                logger.error(f"[Step3] Ch{chapter_num} Scene{sn} audio FAILED: {e}")
                results[sn] = ""

    return [results.get(s["scene_number"], "") for s in scenes]


def generate_audio_for_story(
    all_chapter_scenes: dict[int, list],
    story_slug: str,
) -> dict[int, list[str]]:
    audio_paths = {}
    for ch_num, scenes in all_chapter_scenes.items():
        audio_paths[ch_num] = generate_audio_for_chapter(scenes, story_slug, ch_num)
    return audio_paths
