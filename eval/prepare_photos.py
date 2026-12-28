#!/usr/bin/env python3
"""Get new page photos ready for the evaluation. Put the photos in eval/pages/, then run:

    python eval/prepare_photos.py

For each photo it: turns HEIC into JPG, turns the picture the right way up, removes hidden data (location, phone model,
time), limits the long side to 2,560 pixels, gives it a numbered name such as 10_physics_waves.jpg, and makes an empty label file.
Start a file name with its subject (physics_waves.heic). HEIC needs `pip install pillow-heif`, or a Mac.
"""
from __future__ import annotations

import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
PAGES, LABELS = HERE / "pages", HERE / "labels"
FIRST = HERE.parent / "development" / "01_reading_test" / "test_pages"
KINDS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
EMPTY = "status: unchecked\ndrafted by: nobody yet\n--- text\n\n--- facts\n\n--- diagram labels\n"


def open_photo(path: Path) -> Image.Image:
    if path.suffix.lower() in (".heic", ".heif"):
        try:
            import pillow_heif

            pillow_heif.register_heif_opener()
        except ImportError:
            if sys.platform != "darwin":
                raise SystemExit("HEIC photos need: python -m pip install pillow-heif") from None
            jpg = Path(tempfile.mkdtemp()) / "photo.jpg"
            subprocess.run(["sips", "-s", "format", "jpeg", str(path), "--out", str(jpg)], check=True, capture_output=True)
            path = jpg
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert("RGB")


def main():
    done = re.compile(r"\d\d_[a-z0-9_]+\.jpg")
    used = [int(f.name[:2]) for d in (PAGES, FIRST) if d.exists() for f in d.iterdir() if re.match(r"\d\d_", f.name)]
    n = max(used, default=0) + 1
    sideways = []
    for f in sorted(p for p in PAGES.iterdir() if p.suffix.lower() in KINDS):
        im = open_photo(f)
        im.thumbnail((2560, 2560))
        if done.fullmatch(f.name):
            dest = f
        else:
            name = re.sub(r"[^a-z0-9]+", "_", f.stem.lower()).strip("_") or "page"
            dest, n = PAGES / f"{n:02d}_{name}.jpg", n + 1
        clean = Image.new("RGB", im.size)  # a new picture holds the pixels and nothing else
        clean.paste(im)
        if dest != f or f.stat().st_size > 1_500_000 or Image.open(f).getexif():
            clean.save(dest, "JPEG", quality=90)
        if dest != f:
            f.unlink()
            print(f"{f.name} -> {dest.name}")
        if im.width > im.height:
            sideways.append(dest.name)
        label = LABELS / f"{dest.stem}.txt"
        if not label.exists():
            label.write_text(EMPTY, encoding="utf-8")
    if sideways:
        print("Wider than tall, so check these aren't sideways:", ", ".join(sideways))
    print(f"{len(list(PAGES.glob('*.jpg')))} new pages ready. Look at each one for names, faces or anything private before you commit.")


if __name__ == "__main__":
    main()
