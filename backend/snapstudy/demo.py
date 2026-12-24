"""Demo mode: runs the whole app without a GPU, using Patram's real transcriptions from run 1.

Set SNAPSTUDY_DEMO=1. Uploading one of the nine test pages (matched by its picture, so a renamed copy or a
page inside a PDF still matches, or by its 2-digit file-name prefix) returns what Patram actually read on that
page in run 1. Any other picture gets a plain message saying Patram is not running here: demo mode never shows
one page's reading for another.
Useful for building the website on a laptop and for judges who want to try the UI.
"""
from __future__ import annotations

import csv
import re
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from .reader import Answer

NOT_RUNNING = ("Patram is not running on this server (demo mode), so this page was not read. "
               "Demo mode only has saved readings for the nine test pages.")


def _fingerprint(image) -> "np.ndarray":
    """32x32 grey thumbnail scaled 0-1: enough to tell the nine test pages apart."""
    im = ImageOps.exif_transpose(image).convert("L").resize((32, 32), Image.BILINEAR)
    a = np.asarray(im, dtype=np.float32) / 255.0
    return (a - a.mean()) / (a.std() + 1e-6) * 0.25

PAGES = Path(__file__).resolve().parents[2] / "development" / "01_reading_test" / "test_pages"
RUN1 = Path(__file__).resolve().parents[2] / "development" / "01_reading_test" / "results" / "2026-12-21_colab_t4_4bit_raw.csv"


class DemoReader:
    info = {"gpu": "none (demo mode: run-1 transcriptions)", "quant": "n/a", "dtype": "n/a"}

    def __init__(self, delay: float = 1.0):
        self.delay = delay
        self.pages = {}
        if RUN1.exists():
            for row in csv.DictReader(RUN1.open()):
                self.pages.setdefault(row["page"][:2], {})[row["task"]] = row
        # a small fingerprint of each test page, to recognise it however it was named or exported
        self._prints = {}
        for f in sorted(PAGES.glob("*.jpg")) if PAGES.exists() else []:
            with Image.open(f) as im:
                self._prints[f.name[:2]] = _fingerprint(im)
        self._cache = {}

    current = ""          # set by the pipeline to the uploaded file name before each page
    current_image = None  # and to the uploaded picture

    def _row(self, image) -> dict:
        name = Path(self.current).name
        if name not in self._cache:
            m = re.match(r"(\d\d)_", name)
            key = m.group(1) if m and m.group(1) in self.pages else None
            if key is None and self.current_image is not None and self._prints:
                fp = _fingerprint(self.current_image)
                best = min(self._prints, key=lambda k: float(np.abs(self._prints[k] - fp).mean()))
                if float(np.abs(self._prints[best] - fp).mean()) < 0.01:  # copies of a test page land near 0.001; different pages are 0.05 or more apart
                    key = best
            self._cache[name] = key
        return self.pages.get(self._cache[name], {})

    def transcribe(self, image) -> Answer:
        time.sleep(self.delay)
        row = self._row(image).get("transcribe")
        if not row:
            return Answer(NOT_RUNNING, 0.0, 0, unread=True)
        from .guards import strip_fences
        return Answer(strip_fences(row["answer"]), float(row["seconds"]), int(row["tokens"]))

    def describe_diagram(self, image) -> Answer:
        time.sleep(self.delay / 2)
        row = self._row(image).get("diagram")
        return Answer(row["answer"] if row else "", float(row["seconds"]) if row else 0.0, 0)
