"""
Google Sheets Batch Input Reader
──────────────────────────────────
Reads story jobs from a Google Sheet:
  Column A = Story title
  Column B = Number of chapters
  Column C = Genre (optional, default: "ngôn tình")

Requires:
  pip install google-api-python-client google-auth
  A service-account credentials.json with Sheets API enabled
"""

import logging
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config
from orchestrator import StoryJob

logger = logging.getLogger(__name__)


def _get_service():
    from google.oauth2.service_account import Credentials
    from googleapiclient.discovery import build

    creds = Credentials.from_service_account_file(
        config.GOOGLE_SHEETS_CREDENTIALS_FILE,
        scopes=["https://www.googleapis.com/auth/spreadsheets.readonly"],
    )
    return build("sheets", "v4", credentials=creds)


def read_jobs_from_sheet() -> list[StoryJob]:
    """
    Pull job list from Google Sheets.
    Returns a list of StoryJob objects.
    """
    try:
        service = _get_service()
        sheet   = service.spreadsheets()
        result  = sheet.values().get(
            spreadsheetId=config.GOOGLE_SHEETS_ID,
            range=config.GOOGLE_SHEETS_RANGE,
        ).execute()
        rows = result.get("values", [])
    except Exception as e:
        logger.error(f"Failed to read Google Sheet: {e}")
        return []

    jobs = []
    for i, row in enumerate(rows, start=2):
        if not row or not row[0].strip():
            continue
        title        = row[0].strip()
        num_chapters = int(row[1].strip()) if len(row) > 1 and row[1].strip().isdigit() else 30
        genre        = row[2].strip() if len(row) > 2 and row[2].strip() else "ngôn tình"
        jobs.append(StoryJob(title=title, genre=genre, num_chapters=num_chapters))
        logger.info(f"  Row {i}: {title} | {num_chapters} chapters | {genre}")

    logger.info(f"[Sheets] Loaded {len(jobs)} jobs")
    return jobs


def read_jobs_from_csv(csv_path: str) -> list[StoryJob]:
    """Fallback: read from a local CSV (title,num_chapters,genre)."""
    import csv
    jobs = []
    with open(csv_path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            jobs.append(StoryJob(
                title        = row.get("title", "").strip(),
                genre        = row.get("genre", "ngôn tình").strip(),
                num_chapters = int(row.get("num_chapters", 30)),
            ))
    logger.info(f"[CSV] Loaded {len(jobs)} jobs from {csv_path}")
    return jobs
