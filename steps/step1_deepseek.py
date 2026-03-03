"""
STEP 1 — Script & JSON Generation via DeepSeek API
────────────────────────────────────────────────────
Rhythm 1: Generate Master Prompt (story overview + fixed character descriptions)
Rhythm 2: For each chapter (1→N) generate a JSON list of scenes
"""

import json
import time
import logging
import os
import re
import sys

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import config

logger = logging.getLogger(__name__)


# ─── MASTER PROMPT TEMPLATES ─────────────────────────────────────────────────

MASTER_STORY_SYSTEM = """Bạn là một nhà văn chuyên viết truyện ngôn tình Trung-Việt ăn khách.
Nhiệm vụ: Tạo ra bộ khung cốt truyện chuẩn để dùng làm tham chiếu nhất quán cho toàn bộ series.
Trả về đúng JSON, không thêm bất kỳ văn bản nào khác."""

MASTER_STORY_USER = """Tạo Master Prompt cho truyện: "{title}"
Thể loại: {genre}
Số chương dự kiến: {num_chapters}

Trả về JSON theo cấu trúc:
{{
  "title": "...",
  "genre": "...",
  "synopsis": "Tóm tắt cốt truyện chính (3-5 câu)",
  "male_lead": {{
    "name": "...",
    "age": 28,
    "appearance_prompt_en": "Detailed English appearance for image generation, facial blend of two real celebrities, always include outfit",
    "personality": "..."
  }},
  "female_lead": {{
    "name": "...",
    "age": 25,
    "appearance_prompt_en": "Detailed English appearance for image generation, facial blend of two real celebrities, always include outfit",
    "personality": "..."
  }},
  "setting": "Bối cảnh chính (VD: Tập đoàn tài chính Thượng Hải, thời hiện đại)",
  "tone": "romantic|tense|sad|happy|neutral",
  "chapter_outline": [
    {{"chapter": 1, "title": "...", "summary": "Tóm tắt ngắn 1 câu", "tone": "tense"}}
  ]
}}"""


CHAPTER_SYSTEM = """Bạn là nhà văn viết kịch bản Short Drama ngôn tình.
Mỗi scene phải kịch tính, súc tích, phù hợp với định dạng video dọc 9:16.
Trả về ĐÚNG JSON, không thêm bất kỳ ký tự nào ngoài JSON."""

CHAPTER_USER = """Viết Chapter {chapter_num} cho truyện "{title}".
Tóm tắt chapter này: {chapter_summary}
Tone: {tone}

Thông tin nhân vật bất biến:
- Nam chính: {male_name} — {male_appearance}
- Nữ chính: {female_name} — {female_appearance}
- Bối cảnh: {setting}

Chia chapter thành {max_scenes} scene.
Trả về JSON array:
[
  {{
    "scene_number": 1,
    "location": "Luxury office, floor-to-ceiling windows, Shanghai skyline",
    "grok_image_prompt": "Tiếng Anh, mô tả đầy đủ nhân vật + bối cảnh + ánh sáng + góc máy + 8k resolution, aspect ratio 9:16",
    "ai33_audio_script": "(Giọng + biểu cảm) Lời thoại hoặc thuyết minh",
    "screen_subtitle": "Văn bản hiển thị phụ đề trên màn hình",
    "scene_tone": "tense|romantic|sad|happy|neutral",
    "camera_motion": "zoom_in|pan_left|pan_right|tilt_up|static"
  }}
]"""


# ─── API HELPER ───────────────────────────────────────────────────────────────

def _call_deepseek(system_prompt: str, user_prompt: str) -> str:
    headers = {
        "Authorization": f"Bearer {config.DEEPSEEK_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": config.DEEPSEEK_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user",   "content": user_prompt},
        ],
        "temperature": 0.85,
        "max_tokens": 4096,
    }
    for attempt in range(1, config.RETRY_LIMIT + 1):
        try:
            resp = requests.post(config.DEEPSEEK_API_URL, headers=headers,
                                 json=payload, timeout=120)
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
        except Exception as e:
            logger.warning(f"DeepSeek attempt {attempt} failed: {e}")
            if attempt < config.RETRY_LIMIT:
                time.sleep(config.RETRY_DELAY_SEC * attempt)
    raise RuntimeError("DeepSeek API failed after all retries")


def _parse_json_safe(raw: str):
    """Strip markdown fences and parse JSON."""
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip(), flags=re.MULTILINE)
    cleaned = re.sub(r"```\s*$", "", cleaned.strip(), flags=re.MULTILINE)
    return json.loads(cleaned)


# ─── RHYTHM 1: MASTER PROMPT ─────────────────────────────────────────────────

def generate_master_prompt(title: str, genre: str, num_chapters: int) -> dict:
    """
    Call DeepSeek to build the full story blueprint.
    Returns a dict and saves it to JSON_DIR/<slug>/master.json
    """
    logger.info(f"[Step1] Generating master prompt for: {title}")
    user_msg = MASTER_STORY_USER.format(
        title=title, genre=genre, num_chapters=num_chapters
    )
    raw = _call_deepseek(MASTER_STORY_SYSTEM, user_msg)
    master = _parse_json_safe(raw)

    slug = _slugify(title)
    save_dir = os.path.join(config.JSON_DIR, slug)
    os.makedirs(save_dir, exist_ok=True)
    path = os.path.join(save_dir, "master.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(master, f, ensure_ascii=False, indent=2)

    logger.info(f"[Step1] Master saved → {path}")
    return master


# ─── RHYTHM 2: CHAPTER JSON ──────────────────────────────────────────────────

def generate_chapter(master: dict, chapter_num: int) -> list[dict]:
    """
    Call DeepSeek to write one chapter as a list of scene dicts.
    Returns the scene list and saves it to JSON_DIR/<slug>/chapter_XX.json
    """
    slug = _slugify(master["title"])
    save_path = os.path.join(config.JSON_DIR, slug, f"chapter_{chapter_num:02d}.json")

    if os.path.exists(save_path):
        logger.info(f"[Step1] Chapter {chapter_num} already exists, skipping.")
        with open(save_path, encoding="utf-8") as f:
            return json.load(f)

    outline = master.get("chapter_outline", [])
    chapter_info = next(
        (c for c in outline if c.get("chapter") == chapter_num),
        {"title": f"Chapter {chapter_num}", "summary": "", "tone": master.get("tone", "romantic")}
    )

    user_msg = CHAPTER_USER.format(
        chapter_num=chapter_num,
        title=master["title"],
        chapter_summary=chapter_info.get("summary", ""),
        tone=chapter_info.get("tone", "romantic"),
        male_name=master["male_lead"]["name"],
        male_appearance=master["male_lead"]["appearance_prompt_en"],
        female_name=master["female_lead"]["name"],
        female_appearance=master["female_lead"]["appearance_prompt_en"],
        setting=master.get("setting", "Modern city"),
        max_scenes=config.MAX_SCENES_PER_CHAPTER,
    )

    logger.info(f"[Step1] Generating chapter {chapter_num} for: {master['title']}")
    raw = _call_deepseek(CHAPTER_SYSTEM, user_msg)
    scenes = _parse_json_safe(raw)

    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    with open(save_path, "w", encoding="utf-8") as f:
        json.dump(scenes, f, ensure_ascii=False, indent=2)

    logger.info(f"[Step1] Chapter {chapter_num} saved → {save_path} ({len(scenes)} scenes)")
    return scenes


def generate_all_chapters(master: dict, num_chapters: int) -> dict[int, list]:
    """Loop through all chapters sequentially. Returns {chapter_num: scenes}."""
    all_data = {}
    for ch in range(1, num_chapters + 1):
        all_data[ch] = generate_chapter(master, ch)
        time.sleep(1)   # polite delay between calls
    return all_data


# ─── UTILITY ─────────────────────────────────────────────────────────────────

def _slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text, flags=re.UNICODE)
    text = re.sub(r"[\s_-]+", "_", text)
    return text[:60]
