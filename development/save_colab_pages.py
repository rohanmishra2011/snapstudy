"""Make the website's saved packs for pages 10 to 35 from what the models really wrote on Colab on 28 December 2026.

Nothing is written or corrected here. Each pack is put together from the raw outputs of the evaluation:
eval/outputs/notes/patram_4bit (what Patram read) and eval/outputs/notes/writer (what Qwen3 4B wrote from it).
Run: python development/save_colab_pages.py
"""
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from PIL import Image  # noqa: E402

from snapstudy.checks import page_flags  # noqa: E402
from snapstudy.pipeline import _preview  # noqa: E402
from snapstudy.preprocess import preprocess  # noqa: E402

NOTES = ROOT / "eval" / "outputs" / "notes"
for photo in sorted((ROOT / "eval" / "pages").glob("*.jpg")):
    read = json.loads((NOTES / "patram_4bit" / f"{photo.stem}.json").read_text(encoding="utf-8"))
    wrote = json.loads((NOTES / "writer" / f"{photo.stem}.json").read_text(encoding="utf-8"))
    with Image.open(photo) as im:
        straight, _ = preprocess(im)
    page = {"name": photo.name, "status": "done", "step": "done", "angle": read["angle"], "transcription": read["text"],
            "timing": {"transcribe_s": round(read["seconds"], 1), "write_s": round(wrote["seconds"], 1)}, "tokens": read["tokens"],
            "diagram": read["diagram"], "read": True, "flags": page_flags(read["text"], looped=read["looped"]), "preview": _preview(straight),
            **{k: wrote[k] for k in ("notes", "notes_report", "drawings", "flashcards", "flashcard_report", "quiz", "quiz_report")}}
    key = hashlib.sha256(photo.read_bytes()).hexdigest()[:16]
    (ROOT / "frontend" / "saved" / f"{key}.json").write_text(json.dumps(page, ensure_ascii=False), encoding="utf-8")
    shutil.copyfile(photo, ROOT / "photos-to-try" / photo.name)
    print(photo.name, len(page["flashcards"]), "cards,", len(page["quiz"]), "questions", [f["kind"] for f in page["flags"]])
