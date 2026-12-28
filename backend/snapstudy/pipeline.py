from __future__ import annotations

import base64
import io
import os
import time
from typing import Callable

from PIL import Image

from .checks import has_figure, page_flags
from .preprocess import preprocess


def load_images(name: str, data: bytes) -> list[tuple[str, Image.Image]]:
    if name.lower().endswith(".pdf"):
        import fitz

        pages = []
        for i, pg in enumerate(fitz.open(stream=data, filetype="pdf")):
            pix = pg.get_pixmap(dpi=200)
            pages.append((f"{name} p{i + 1}", Image.frombytes("RGB", (pix.width, pix.height), pix.samples)))
        return pages
    return [(name, Image.open(io.BytesIO(data)))]


def _preview(img: Image.Image, width: int = 480) -> str:
    small = img.copy()
    small.thumbnail((width, width * 2))
    buf = io.BytesIO()
    small.save(buf, "JPEG", quality=72)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


class StudyPipeline:
    def __init__(self, reader, generator, n_cards: int = 8, n_quiz: int = 4):
        self.reader, self.gen = reader, generator
        self.n_cards, self.n_quiz = n_cards, n_quiz

    def read_page(self, name: str, image: Image.Image, step: Callable[[str], None] = lambda s: None) -> dict:
        t0 = time.time()
        if hasattr(self.reader, "current"):
            self.reader.current = name
            self.reader.current_image = image
        step("straightening")
        img, pre = preprocess(image)
        step("reading")
        tr = self.reader.transcribe(img)
        page = {"name": name, "angle": pre.angle, "transcription": tr.text,
                "timing": {"transcribe_s": round(tr.seconds, 1)}, "tokens": tr.tokens, "diagram": "",
                "read": not tr.unread}
        if tr.unread:
            page["flags"] = []
            page["timing"]["total_s"] = round(time.time() - t0, 1)
            return page
        if has_figure(tr.text):
            step("reading diagram")
            d = self.reader.describe_diagram(img)
            page["diagram"] = d.text
            page["timing"]["diagram_s"] = round(d.seconds, 1)
        page["flags"] = page_flags(tr.text, looped=tr.looped)
        page["preview"] = _preview(img)
        page["timing"]["total_s"] = round(time.time() - t0, 1)
        return page

    def process_page(self, name: str, image: Image.Image, step: Callable[[str], None] = lambda s: None) -> dict:
        t0 = time.time()
        page = self.read_page(name, image, step)
        if not page["read"]:
            return page
        text, diagram = page["transcription"], page["diagram"]
        if hasattr(self.gen, "write_notes"):
            swap = os.environ.get("SNAPSTUDY_SWAP") == "1"
            t1 = time.time()
            if hasattr(self.reader, "make_room"):
                self.reader.make_room(park=swap)
            try:
                step("writing revision notes")
                page["notes"], page["notes_report"] = self.gen.write_notes(text, diagram)
                step("drawing diagrams")
                page["drawings"] = self.gen.draw(text, diagram)
                step("making flashcards")
                page["flashcards"], page["flashcard_report"] = self.gen.write_cards(text, diagram, self.n_cards)
                step("writing quiz")
                page["quiz"], page["quiz_report"] = self.gen.write_quiz(text, diagram, self.n_quiz)
            except OSError as e:
                page["writer_error"] = f"{type(e).__name__}: {e}"
                page["notes"] = page.get("notes") or text
            page["timing"]["write_s"] = round(time.time() - t1, 1)
            if swap and hasattr(self.gen, "unload"):
                try:
                    self.gen.unload()
                except OSError:
                    pass
            page["timing"]["total_s"] = round(time.time() - t0, 1)
            return page
        source = text + ("\n\n" + diagram if diagram else "")
        step("writing revision notes")
        page["notes"] = self.gen.notes(source)
        step("making flashcards")
        page["flashcards"], page["flashcard_report"] = self.gen.flashcards(source, self.n_cards)
        step("writing quiz")
        page["quiz"], page["quiz_report"] = self.gen.quiz(source, self.n_quiz)
        page["timing"]["total_s"] = round(time.time() - t0, 1)
        return page

    def remake(self, notes: str, step: Callable[[str], None] = lambda s: None) -> dict:
        page, writer = {}, hasattr(self.gen, "write_notes")
        notes = notes.replace("**", "")
        if writer:
            step("drawing diagrams")
            page["drawings"] = self.gen.draw(notes)
        step("making flashcards")
        page["flashcards"], page["flashcard_report"] = (self.gen.write_cards if writer else self.gen.flashcards)(notes, n=self.n_cards)
        step("writing quiz")
        page["quiz"], page["quiz_report"] = (self.gen.write_quiz if writer else self.gen.quiz)(notes, n=self.n_quiz)
        return page
