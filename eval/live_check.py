#!/usr/bin/env python3
"""Send one page through a running SnapStudy server, from photo to study pack, and say what worked.

    python eval/live_check.py [http://127.0.0.1:8000] [photo.jpg]

It fails if the server is only showing saved readings, because then Patram is not really running.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from scoring import read_label, score_page  # noqa: E402

PHOTO = HERE.parent / "development" / "01_reading_test" / "test_pages" / "03_cs_cpu_diagram.jpg"


def get(url: str, body: bytes | None = None, headers: dict | None = None) -> dict:
    with urllib.request.urlopen(urllib.request.Request(url, body, headers or {}), timeout=60) as r:
        return json.load(r)


def send(base: str, photo: Path, wait: int) -> dict:
    edge = uuid.uuid4().hex
    body = (f'--{edge}\r\nContent-Disposition: form-data; name="files"; filename="{photo.name}"\r\n'
            "Content-Type: image/jpeg\r\n\r\n").encode() + photo.read_bytes() + f"\r\n--{edge}--\r\n".encode()
    job = get(f"{base}/api/jobs", body, {"Content-Type": f"multipart/form-data; boundary={edge}"})["id"]
    end, last = time.time() + wait, ""
    while time.time() < end:
        state = get(f"{base}/api/jobs/{job}")
        page = state["pages"][0]
        if page.get("step") != last:
            last = page.get("step")
            print(f"  ... {last}", flush=True)
        if state["status"] == "done":
            return page
        time.sleep(1)
    raise SystemExit(f"FAILED: no answer after {wait} seconds. Last step: {last}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("base", nargs="?", default="http://127.0.0.1:8000")
    ap.add_argument("photo", nargs="?", type=Path, default=PHOTO)
    ap.add_argument("--wait", type=int, default=900)
    ap.add_argument("--allow-demo", action="store_true", help="for testing this script on a laptop")
    a = ap.parse_args()
    base = a.base.rstrip("/")
    health = get(f"{base}/api/health")
    print("server:", {k: health.get(k) for k in ("ready", "demo", "writer", "gpu", "quant", "error")})
    page = send(base, a.photo, a.wait)
    checks = [
        ("the server is ready", health.get("ready") is True),
        ("Patram is running live, not saved readings", health.get("demo") is False or a.allow_demo),
        ("the page finished without an error", page["status"] == "done" and not page.get("writer_error")),
        ("Patram read text from the photo", page.get("read") is True and len(page.get("transcription", "")) > 40),
        ("revision notes were written", len(page.get("notes") or "") > 40),
        ("flashcards were made", len(page.get("flashcards") or []) > 0),
        ("quiz questions were made", len(page.get("quiz") or []) > 0),
    ]
    print()
    for name, ok in checks:
        print("PASS " if ok else "FAIL ", name)
    for k in ("error", "writer_error"):
        if page.get(k):
            print(f"{k}: {page[k]}")
    print("\nseconds:", page.get("timing"))
    label = HERE / "labels" / f"{a.photo.stem}.txt"
    if label.exists() and page.get("transcription"):
        l = read_label(label.read_text(encoding="utf-8"))
        if l["text"]:
            s = score_page(l["text"], page["transcription"], l["facts"])
            print(f"against the {'checked' if l['checked'] else 'unchecked'} label: {100 * s['char_edits'] / s['chars']:.1f}% of characters wrong, "
                  f"{s['facts_found']} of {s['facts']} key facts read exactly")
    print("\nWhat Patram read:\n" + (page.get("transcription") or "")[:600])
    print("\nFirst flashcards:")
    for c in (page.get("flashcards") or [])[:3]:
        print(f"  Q: {c['front']}\n  A: {c['back']}  [{c['grounding']['status']}]")
    sys.exit(0 if all(ok for _, ok in checks) else 1)


if __name__ == "__main__":
    main()
