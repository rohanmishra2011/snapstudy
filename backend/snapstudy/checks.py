"""Per-page warnings shown to the student, based on the error types found in run 1."""
from __future__ import annotations

import re

MISREAD_MARKS = re.compile(r"\[(?:[IlOoSsZz]{1,3})\]")  # [15] -> [IS], [10] -> [IO], [5] -> [S]


def page_flags(markdown: str, looped: bool = False) -> list[dict]:
    flags = []
    if len(markdown.strip()) < 40:
        flags.append({"kind": "little_text", "message": "Very little text was found. Try retaking the photo closer and flatter."})
    if markdown.count("$") >= 4 or len(re.findall(r"\d\s*[=+\-×x*/^]\s*\d", markdown)) >= 4:
        flags.append({"kind": "maths", "message": "Lots of maths here. Check exponents, signs and coefficients against your page."})
    if MISREAD_MARKS.search(markdown):
        flags.append({"kind": "marks", "message": "Something like [15] may have been read as letters, e.g. [IS]. Check the numbers in brackets."})
    if has_figure(markdown):
        flags.append({"kind": "figure", "message": "This page has a diagram. Its labels were read separately; check the AI description."})
    if looped:
        flags.append({"kind": "loop", "message": "The reader repeated itself on this page; the repeated part was removed."})
    return flags


def has_figure(markdown: str) -> bool:
    return "[Figure" in markdown or "<img" in markdown
