"""
Central configuration for Novel Content Automation Tool.
Fill in your API keys and settings below.
"""

# ─── API KEYS ────────────────────────────────────────────────────────────────
DEEPSEEK_API_KEY = "YOUR_DEEPSEEK_API_KEY"
DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions"
DEEPSEEK_MODEL   = "deepseek-chat"

# Grok / xAI image generation
GROK_API_KEY = "YOUR_GROK_API_KEY"
GROK_API_URL = "https://api.x.ai/v1/images/generations"
GROK_IMAGE_MODEL = "grok-2-image-1212"   # update if xAI releases newer model
IMAGE_SIZE   = "768x1365"                 # closest to 9:16 supported by Grok
IMAGE_FORMAT = "jpg"

# AI33 Pro TTS / Audio
AI33_API_KEY  = "YOUR_AI33_PRO_API_KEY"
AI33_API_URL  = "https://api.ai33.pro/v1/tts"           # placeholder – update with real endpoint
AI33_VOICE_ID = "vi-female-01"                          # Vietnamese female narrator

# Kling AI (image-to-video)  – or swap for Runway / Luma
KLING_API_KEY = "YOUR_KLING_API_KEY"
KLING_API_URL = "https://api.klingai.com/v1/videos/image2video"
VIDEO_DURATION = 5          # seconds per scene clip
VIDEO_FPS      = 24

# Google Sheets (for batch input)
GOOGLE_SHEETS_CREDENTIALS_FILE = "credentials.json"   # OAuth2 service account JSON
GOOGLE_SHEETS_ID = "YOUR_GOOGLE_SHEETS_ID"
GOOGLE_SHEETS_RANGE = "Sheet1!A2:C"   # A=story name, B=num chapters, C=genre

# ─── PIPELINE SETTINGS ───────────────────────────────────────────────────────
MAX_SCENES_PER_CHAPTER = 8
CONCURRENT_API_CALLS   = 3     # parallel calls to image/audio APIs
RETRY_LIMIT            = 3
RETRY_DELAY_SEC        = 5

# Output paths (relative to this file)
import os
BASE_DIR       = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR     = os.path.join(BASE_DIR, "output")
JSON_DIR       = os.path.join(OUTPUT_DIR, "json")
IMAGES_DIR     = os.path.join(OUTPUT_DIR, "images")
AUDIO_DIR      = os.path.join(OUTPUT_DIR, "audio")
VIDEO_DIR      = os.path.join(OUTPUT_DIR, "video_scenes")
SUBTITLES_DIR  = os.path.join(OUTPUT_DIR, "subtitles")
FINAL_DIR      = os.path.join(OUTPUT_DIR, "final")
LOGS_DIR       = os.path.join(BASE_DIR, "logs")

# ─── VIDEO / SUBTITLE STYLE ──────────────────────────────────────────────────
SUBTITLE_FONT       = "Arial Bold"
SUBTITLE_FONT_SIZE  = 24        # pts in .srt / FFmpeg fontsize
SUBTITLE_COLOR      = "white"
SUBTITLE_BG_COLOR   = "black@0.5"
FINAL_VIDEO_RESOLUTION = "1080x1920"   # 9:16 Full HD

# ─── BACKGROUND MUSIC MAPPING ────────────────────────────────────────────────
# AI33 BGM style keywords per tone (keys must match tones used in prompts)
BGM_MAP = {
    "romantic":  "bgm_romantic_soft",
    "tense":     "bgm_tense_dramatic",
    "sad":       "bgm_sad_piano",
    "happy":     "bgm_happy_upbeat",
    "neutral":   "bgm_neutral_ambient",
}
