"""Grounding check: is a flashcard or quiz answer actually supported by the student's own notes?

Run 1 showed Patram sometimes adds outside "knowledge" that is wrong (it expanded CIR as "Control
Instruction Register"; it is the Current Instruction Register). A study app must not teach a student
something that isn't in their notes, so every generated fact is matched back to the transcription.
"""
from __future__ import annotations

import difflib
import re

STOP = set("""a an the and or of to in on for is are was were be been by with as at from that this these those it its
into than then there their them they can will would should could may might not no yes which what who whom whose when
where why how all any each both more most other some such only own same so too very just also per via""".split())

LATEX_CMD = re.compile(r"\\[a-zA-Z]+")


def tokens(text: str) -> list[str]:
    text = LATEX_CMD.sub(" ", text.lower())
    # \w misses the vowel signs of Indian scripts, so their Unicode blocks (Devanagari to Malayalam) are kept whole
    text = re.sub(r"[^\w\u0900-\u0d7f.+\-]+|_", " ", text)
    return [t.strip(".-+") for t in text.split() if len(t.strip(".-+")) >= 2 and t not in STOP]


def numbers(text: str) -> set[str]:
    """The numbers in a text, so a changed date or figure is noticed even when the words match."""
    return set(re.findall(r"\d+(?:\.\d+)?", re.sub(r"(?<=\d),(?=\d{3})", "", text)))


def support(claim: str, source: str) -> float:
    """Fraction (0-1) of the claim's content words that appear in `source` (fuzzy for longer words)."""
    claim_toks = tokens(claim)
    if not claim_toks:
        return 0.0
    src = set(tokens(source))
    hits = 0
    for t in claim_toks:
        if t in src:
            hits += 1
        elif len(t) >= 5 and difflib.get_close_matches(t, src, n=1, cutoff=0.85):
            hits += 1
    return hits / len(claim_toks)


VERIFIED, CHECK, DROP = 0.7, 0.4, 0.4


def verdict(score: float) -> str:
    """'verified' (shown normally), 'check' (shown with a warning badge) or 'drop' (not shown)."""
    if score >= VERIFIED:
        return "verified"
    if score >= CHECK:
        return "check"
    return "drop"
