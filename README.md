# Novel Content Automation Tool

1-click pipeline: **Script (DeepSeek/Gemini/OpenAI) → Images (Gemini/Grok) → Audio (AI33) → FFmpeg → MP4**

📄 **Project page:** [GitHub Pages](https://lamtrang2405.github.io/content-novel/) — landing page for this tool.

## Folder Structure

```
automation_tool/
├── main.py              ← Launch this (Tkinter dashboard)
├── orchestrator.py      ← Coordinates all 5 steps per story
├── config.py            ← All API keys + settings
├── sheets_reader.py     ← Load jobs from Google Sheets or CSV
├── requirements.txt
├── sample_jobs.csv      ← Example batch input
├── steps/
│   ├── step1_deepseek.py      ← Story outline + chapter JSON
│   ├── step2_grok_images.py   ← Scene image generation
│   ├── step3_ai33_audio.py    ← TTS + BGM audio
│   ├── step4_image_to_video.py ← Kling AI image-to-video
│   └── step5_ffmpeg_render.py  ← Subtitle + final MP4 render
└── output/
    ├── json/            ← master.json + chapter_XX.json per story
    ├── images/          ← Scene_XX.jpg
    ├── audio/           ← Audio_XX.mp3
    ├── video_scenes/    ← Scene_XX.mp4 clips
    ├── subtitles/       ← chapter_XX.srt
    └── final/           ← chapter_XX_FINAL.mp4  ← upload these
```

## Setup

### 1. Install Python dependencies
```bash
pip install -r requirements.txt
```

### 2. Install FFmpeg
Download from https://ffmpeg.org/download.html and add to PATH.

### 3. Configure API keys
Edit `config.py` and fill in:
- `DEEPSEEK_API_KEY`
- `GROK_API_KEY`
- `AI33_API_KEY`
- `KLING_API_KEY`
- `GOOGLE_SHEETS_ID` + `credentials.json` (optional)

### 4. Launch the dashboard
```bash
python main.py
```

## Usage

### Option A: Google Sheets
1. Create a Google Sheet with columns: `title | num_chapters | genre`
2. Share it with your service account email
3. Click **"Load from Google Sheets"** in the dashboard

### Option B: CSV
1. Edit `sample_jobs.csv` with your story list
2. Click **"Load from CSV"** in the dashboard

### Option C: Manual
Click **"Add Manual Job"** to enter one story directly.

### Running the pipeline
1. Load jobs using any option above
2. Tick **"Skip Kling"** if you don't have Kling API (will use FFmpeg Ken Burns instead)
3. Click **▶ START ALL**
4. Monitor progress bars per story
5. When done, click **📂 Open Output** to access final MP4 files

## Pipeline Steps

| Step | Module | What it does |
|------|--------|--------------|
| 1a | `step1_deepseek.py` | DeepSeek builds story outline + character descriptions |
| 1b | `step1_deepseek.py` | DeepSeek writes each chapter as scene-level JSON |
| 2  | `step2_grok_images.py` | Grok generates one 9:16 image per scene |
| 3  | `step3_ai33_audio.py` | AI33 Pro generates voiceover + BGM per scene |
| 4  | `step4_image_to_video.py` | Kling AI animates each image into a 5-second clip |
| 5  | `step5_ffmpeg_render.py` | FFmpeg muxes, concatenates, burns subtitles → final MP4 |

## Output per story per chapter
`output/final/<story_slug>/chapter_XX_FINAL.mp4`

Ready to upload directly to your app.

## Tips
- **Character consistency**: Step 1 locks character appearance as a formula  
  `"facial blend of [Celebrity A] and [Celebrity B], wearing [fixed outfit]"`  
  and repeats this in every scene prompt → ~85-90% visual consistency.
- **Resumable**: Every step checks if the output file exists before re-generating.  
  If the pipeline crashes, re-run and it resumes from where it stopped.
- **Parallelism**: Images and audio are generated with `CONCURRENT_API_CALLS=3`  
  by default. Increase in `config.py` if your API plan allows more throughput.
