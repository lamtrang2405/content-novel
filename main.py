"""
Novel Content Automation Tool — Main Dashboard
────────────────────────────────────────────────
Launch with:  python main.py

Features:
  • Tkinter GUI dashboard with live progress bars
  • Load jobs from Google Sheets or CSV
  • Run all jobs in background threads
  • Per-job status / progress / error display
  • "Open Output" button per completed story
"""

import logging
import os
import sys
import threading
import time
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config
from orchestrator import StoryJob, run_story_pipeline
from sheets_reader import read_jobs_from_sheet, read_jobs_from_csv

# ─── LOGGING ──────────────────────────────────────────────────────────────────
os.makedirs(config.LOGS_DIR, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(os.path.join(config.LOGS_DIR, "automation.log"),
                            encoding="utf-8"),
    ],
)
logger = logging.getLogger(__name__)


# ─── COLOUR PALETTE ───────────────────────────────────────────────────────────
BG        = "#1a1a2e"
CARD_BG   = "#16213e"
ACCENT    = "#e94560"
TEXT      = "#eaeaea"
SUBTEXT   = "#a8a8b3"
GREEN     = "#0f9b58"
YELLOW    = "#f5a623"
RED       = "#e94560"
FONT_MAIN = ("Segoe UI", 10)
FONT_BOLD = ("Segoe UI", 10, "bold")
FONT_H1   = ("Segoe UI", 14, "bold")
FONT_H2   = ("Segoe UI", 11, "bold")


# ─── MAIN APP ─────────────────────────────────────────────────────────────────

class AutomationDashboard(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Novel Content Automation Tool")
        self.geometry("1100x720")
        self.configure(bg=BG)
        self.resizable(True, True)

        self.jobs: list[StoryJob] = []
        self.job_widgets: dict[int, dict] = {}
        self.running = False

        self._build_ui()

    # ── UI BUILDER ─────────────────────────────────────────────────────────────

    def _build_ui(self):
        # ── Header ──
        header = tk.Frame(self, bg=ACCENT, pady=12)
        header.pack(fill="x")
        tk.Label(header, text="Novel Content Automation  |  1-Click Workflow",
                 font=FONT_H1, bg=ACCENT, fg="white").pack()

        # ── Toolbar ──
        toolbar = tk.Frame(self, bg=BG, pady=8)
        toolbar.pack(fill="x", padx=16)

        self._btn(toolbar, "Load from Google Sheets", self._load_sheets, ACCENT).pack(side="left", padx=4)
        self._btn(toolbar, "Load from CSV", self._load_csv, "#3a3a5c").pack(side="left", padx=4)
        self._btn(toolbar, "Add Manual Job", self._add_manual, "#3a3a5c").pack(side="left", padx=4)
        tk.Frame(toolbar, bg=BG).pack(side="left", expand=True, fill="x")
        self.skip_video_var = tk.BooleanVar(value=False)
        tk.Checkbutton(toolbar, text="Skip Kling (use FFmpeg Ken Burns)",
                       variable=self.skip_video_var,
                       bg=BG, fg=SUBTEXT, selectcolor=CARD_BG,
                       activebackground=BG, font=FONT_MAIN).pack(side="left", padx=8)
        self.start_btn = self._btn(toolbar, "▶  START ALL", self._start_all, GREEN)
        self.start_btn.pack(side="right", padx=4)
        self._btn(toolbar, "Clear Done", self._clear_done, "#3a3a5c").pack(side="right", padx=4)

        # ── Stats bar ──
        self.stats_var = tk.StringVar(value="No jobs loaded.")
        tk.Label(self, textvariable=self.stats_var, bg=BG, fg=SUBTEXT,
                 font=FONT_MAIN, anchor="w").pack(fill="x", padx=18)

        # ── Job list ──
        container = tk.Frame(self, bg=BG)
        container.pack(fill="both", expand=True, padx=10, pady=6)

        canvas = tk.Canvas(container, bg=BG, highlightthickness=0)
        scrollbar = ttk.Scrollbar(container, orient="vertical", command=canvas.yview)
        self.scroll_frame = tk.Frame(canvas, bg=BG)

        self.scroll_frame.bind("<Configure>",
            lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=self.scroll_frame, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)

        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

        # ── Log tail ──
        log_frame = tk.Frame(self, bg=CARD_BG, height=120)
        log_frame.pack(fill="x", padx=10, pady=(0, 8))
        log_frame.pack_propagate(False)
        tk.Label(log_frame, text="Live Log", bg=CARD_BG, fg=ACCENT,
                 font=FONT_BOLD).pack(anchor="w", padx=8, pady=(4, 0))
        self.log_text = tk.Text(log_frame, bg=CARD_BG, fg=SUBTEXT,
                                font=("Consolas", 8), wrap="word",
                                state="disabled", height=6)
        self.log_text.pack(fill="both", expand=True, padx=8, pady=(0, 4))

        # Route log to UI
        self._setup_log_handler()

    def _btn(self, parent, text, command, bg):
        return tk.Button(parent, text=text, command=command,
                         bg=bg, fg="white", font=FONT_BOLD,
                         relief="flat", padx=12, pady=6,
                         cursor="hand2", activebackground=bg,
                         activeforeground="white")

    def _setup_log_handler(self):
        class UILogHandler(logging.Handler):
            def __init__(self_, text_widget):
                super().__init__()
                self_.widget = text_widget

            def emit(self_, record):
                msg = self_.format(record) + "\n"
                def _append():
                    self_.widget.configure(state="normal")
                    self_.widget.insert("end", msg)
                    self_.widget.see("end")
                    self_.widget.configure(state="disabled")
                self.after(0, _append)

        handler = UILogHandler(self.log_text)
        handler.setFormatter(logging.Formatter("%(asctime)s %(message)s",
                                               datefmt="%H:%M:%S"))
        logging.getLogger().addHandler(handler)

    # ── JOB CARD ───────────────────────────────────────────────────────────────

    def _add_job_card(self, idx: int, job: StoryJob):
        card = tk.Frame(self.scroll_frame, bg=CARD_BG,
                        bd=0, pady=10, padx=14)
        card.pack(fill="x", padx=6, pady=4)

        top_row = tk.Frame(card, bg=CARD_BG)
        top_row.pack(fill="x")

        title_lbl = tk.Label(top_row, text=job.title, bg=CARD_BG, fg=TEXT,
                             font=FONT_BOLD, anchor="w")
        title_lbl.pack(side="left")

        info_lbl = tk.Label(top_row,
                            text=f"  {job.num_chapters} chapters  |  {job.genre}",
                            bg=CARD_BG, fg=SUBTEXT, font=FONT_MAIN)
        info_lbl.pack(side="left")

        status_lbl = tk.Label(top_row, text="● PENDING", bg=CARD_BG,
                              fg=YELLOW, font=FONT_BOLD)
        status_lbl.pack(side="right")

        progress_bar = ttk.Progressbar(card, length=600, mode="determinate",
                                       maximum=100)
        progress_bar.pack(fill="x", pady=(6, 2))

        bottom_row = tk.Frame(card, bg=CARD_BG)
        bottom_row.pack(fill="x")

        pct_lbl = tk.Label(bottom_row, text="0%", bg=CARD_BG, fg=SUBTEXT,
                           font=("Segoe UI", 8))
        pct_lbl.pack(side="left")

        open_btn = self._btn(bottom_row, "📂 Open Output", lambda j=job: self._open_output(j), "#3a3a5c")
        open_btn.pack(side="right")
        open_btn.pack_forget()  # hidden until done

        self.job_widgets[idx] = {
            "card": card,
            "status": status_lbl,
            "progress": progress_bar,
            "pct": pct_lbl,
            "open_btn": open_btn,
        }

    def _refresh_job_card(self, idx: int, job: StoryJob):
        w = self.job_widgets.get(idx)
        if not w:
            return
        pct = int(job.progress * 100)
        w["progress"]["value"] = pct
        w["pct"].config(text=f"{pct}%")

        if job.status == "running":
            w["status"].config(text="⏳ RUNNING", fg=YELLOW)
        elif job.status == "done":
            w["status"].config(text="✅ DONE", fg=GREEN)
            w["open_btn"].pack(side="right")
        elif job.status == "failed":
            w["status"].config(text=f"❌ FAILED: {job.error[:40]}", fg=RED)
        else:
            w["status"].config(text="● PENDING", fg=YELLOW)

        self._update_stats()

    def _update_stats(self):
        total  = len(self.jobs)
        done   = sum(1 for j in self.jobs if j.status == "done")
        failed = sum(1 for j in self.jobs if j.status == "failed")
        running = sum(1 for j in self.jobs if j.status == "running")
        self.stats_var.set(
            f"Total: {total}  |  Done: {done}  |  Running: {running}  |  Failed: {failed}"
        )

    # ── ACTIONS ────────────────────────────────────────────────────────────────

    def _load_sheets(self):
        try:
            new_jobs = read_jobs_from_sheet()
            self._add_jobs(new_jobs)
        except Exception as e:
            messagebox.showerror("Sheets Error", str(e))

    def _load_csv(self):
        path = filedialog.askopenfilename(filetypes=[("CSV", "*.csv")])
        if path:
            new_jobs = read_jobs_from_csv(path)
            self._add_jobs(new_jobs)

    def _add_manual(self):
        ManualJobDialog(self, self._add_jobs)

    def _add_jobs(self, new_jobs: list[StoryJob]):
        for job in new_jobs:
            idx = len(self.jobs)
            self.jobs.append(job)
            self._add_job_card(idx, job)
        self._update_stats()

    def _start_all(self):
        if self.running:
            messagebox.showinfo("Running", "Pipeline is already running.")
            return
        pending = [(i, j) for i, j in enumerate(self.jobs) if j.status == "pending"]
        if not pending:
            messagebox.showinfo("No Jobs", "No pending jobs to run.")
            return
        self.running = True
        self.start_btn.config(state="disabled")
        skip = self.skip_video_var.get()

        def _worker():
            for idx, job in pending:
                def _on_progress(j, i=idx):
                    self.after(0, self._refresh_job_card, i, j)
                run_story_pipeline(job, on_progress=_on_progress, skip_video=skip)
            self.running = False
            self.after(0, lambda: self.start_btn.config(state="normal"))

        threading.Thread(target=_worker, daemon=True).start()

    def _clear_done(self):
        for idx, job in enumerate(self.jobs):
            if job.status in ("done", "failed"):
                w = self.job_widgets.get(idx)
                if w:
                    w["card"].destroy()
        self.jobs       = [j for j in self.jobs if j.status not in ("done", "failed")]
        self.job_widgets = {}
        for i, job in enumerate(self.jobs):
            self._add_job_card(i, job)
        self._update_stats()

    def _open_output(self, job):
        from steps.step1_deepseek import _slugify
        slug = _slugify(job.title)
        path = os.path.join(config.FINAL_DIR, slug)
        if os.path.exists(path):
            os.startfile(path)
        else:
            messagebox.showinfo("Not found", f"Output folder not found:\n{path}")


# ─── MANUAL JOB DIALOG ────────────────────────────────────────────────────────

class ManualJobDialog(tk.Toplevel):
    def __init__(self, parent, callback):
        super().__init__(parent)
        self.callback = callback
        self.title("Add Manual Job")
        self.configure(bg=BG)
        self.geometry("440x240")
        self.resizable(False, False)

        fields = [
            ("Story Title", "Tổng tài tàn khốc yêu tôi"),
            ("Genre",       "ngôn tình"),
            ("# Chapters",  "30"),
        ]
        self.vars = []
        for label, default in fields:
            row = tk.Frame(self, bg=BG)
            row.pack(fill="x", padx=24, pady=6)
            tk.Label(row, text=label, bg=BG, fg=TEXT, font=FONT_BOLD,
                     width=14, anchor="w").pack(side="left")
            var = tk.StringVar(value=default)
            tk.Entry(row, textvariable=var, bg=CARD_BG, fg=TEXT,
                     insertbackground=TEXT, font=FONT_MAIN,
                     relief="flat").pack(side="left", fill="x", expand=True)
            self.vars.append(var)

        tk.Button(self, text="Add Job", command=self._submit,
                  bg=ACCENT, fg="white", font=FONT_BOLD,
                  relief="flat", padx=20, pady=8).pack(pady=14)

    def _submit(self):
        title = self.vars[0].get().strip()
        genre = self.vars[1].get().strip() or "ngôn tình"
        try:
            num_ch = int(self.vars[2].get().strip())
        except ValueError:
            num_ch = 30
        if title:
            self.callback([StoryJob(title=title, genre=genre, num_chapters=num_ch)])
        self.destroy()


# ─── ENTRY POINT ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    app = AutomationDashboard()
    app.mainloop()
