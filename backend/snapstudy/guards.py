"""Guards against the failure modes found in run 1: repetition loops, broken JSON, code fences."""
from __future__ import annotations

import json
import re

FENCE = re.compile(r"^\s*```[a-zA-Z]*\s*\n?|\n?\s*```\s*$")


def strip_fences(text: str) -> str:
    """Remove a ```markdown ... ``` wrapper (seen on pages 7-9 of run 1)."""
    return FENCE.sub("", text.strip()).strip()


def detect_loop(text: str, min_repeats: int = 4) -> tuple[str, bool]:
    """Cut a repetition loop out of `text`.

    Run 1, page 7: the model repeated {"term": "Unicode", ...} until it hit the token cap (147 s).
    The text is split into chunks (lines, or JSON objects when it is one long line). If the same chunk
    appears `min_repeats` or more times in a row, the run is kept once and the rest dropped.
    Returns (clean_text, looped).
    """
    if "\n" in text.strip():
        chunks, joiner = text.split("\n"), "\n"
    else:
        chunks, joiner = re.split(r"(?<=\})\s*,\s*(?=\{)", text), ", "
    out, looped, i = [], False, 0
    while i < len(chunks):
        j = i
        while j + 1 < len(chunks) and chunks[j + 1].strip() == chunks[i].strip() and chunks[i].strip():
            j += 1
        run = j - i + 1
        if run >= min_repeats:
            looped = True
            out.append(chunks[i])
        else:
            out.extend(chunks[i : j + 1])
        i = j + 1
    clean = joiner.join(out)
    if looped and clean.lstrip().startswith("[") and not clean.rstrip().endswith("]"):
        clean = clean.rstrip().rstrip(",") + "]"
    return clean, looped


def parse_json_list(text: str, required: tuple[str, ...]) -> tuple[list[dict], dict]:
    """Parse a JSON array of objects from model output, repairing what can be repaired.

    Returns (items, report). Items missing any `required` key are dropped (run 1, page 4 had an item
    with no "definition"). Duplicates (same first required field) are dropped.
    """
    report = {"parsed": False, "repaired": False, "dropped": 0, "looped": False}
    text, report["looped"] = detect_loop(strip_fences(text))
    start = text.find("[")
    if start < 0:
        return [], report
    body = text[start:]
    data = None
    end = body.rfind("]")
    if end >= 0:
        try:
            data = json.loads(body[: end + 1])
        except json.JSONDecodeError:
            data = None
    if data is None:  # truncated output: cut back to the last complete object and close the list
        cut = body.rfind("}")
        while cut > 0 and data is None:
            try:
                data = json.loads(body[: cut + 1] + "]")
                report["repaired"] = True
            except json.JSONDecodeError:
                cut = body.rfind("}", 0, cut)
    if not isinstance(data, list):
        return [], report
    report["parsed"] = True
    items, seen = [], set()
    for item in data:
        if not isinstance(item, dict) or any(not str(item.get(k, "")).strip() for k in required):
            report["dropped"] += 1
            continue
        key = str(item[required[0]]).strip().lower()
        if key in seen:
            report["dropped"] += 1
            continue
        seen.add(key)
        items.append(item)
    return items, report
