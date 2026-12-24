"""Turn a page transcription into revision notes, flashcards and a quiz.

Run 1 showed that asking Patram for key terms straight from the photo scores only 56% (junk pairs, broken
JSON, a repetition loop). So SnapStudy works in two steps: Patram reads the page into Markdown (78%), then a
text model writes the study material *from that Markdown*. By default the text model is Patram's own
decoder in text-only mode, so no second model has to fit on the GPU. Every flashcard and quiz answer is then
grounded against the transcription (grounding.py).
"""
from __future__ import annotations

import random
import re

from .grounding import support, verdict
from .guards import parse_json_list, strip_fences

RULES = ("Use ONLY facts written in the notes. Do not add anything from your own knowledge. "
         "Keep the student's wording where you can. If the notes are too short, return fewer items.")

PROMPT_NOTES = """These are a student's handwritten class notes, transcribed to Markdown.

{rules}

Rewrite them as clean revision notes in Markdown: a short title (## heading), then tidy bullet points grouped
under ### subheadings. Keep every fact, formula (as LaTeX) and date. Fix obvious spelling slips only.

NOTES:
{notes}"""

PROMPT_CARDS = """These are a student's class notes, transcribed to Markdown.

{rules}

Make up to {n} revision flashcards. Each card tests ONE fact from the notes.
Return ONLY a JSON array, like:
[{{"front": "What does an ADC measure?", "back": "The amplitude of the sound at set time intervals"}}]

NOTES:
{notes}"""

PROMPT_QUIZ = """These are a student's class notes, transcribed to Markdown.

{rules}

Write up to {n} multiple-choice questions. Each has 4 options; exactly one is correct according to the notes.
Return ONLY a JSON array, like:
[{{"question": "...", "options": ["...", "...", "...", "..."], "answer": 0, "explanation": "..."}}]
"answer" is the index (0-3) of the correct option.

NOTES:
{notes}"""


def _ground(items: list[dict], claim_of, source: str) -> tuple[list[dict], dict]:
    kept, stats = [], {"verified": 0, "check": 0, "dropped": 0}
    for it in items:
        score = support(claim_of(it), source)
        v = verdict(score)
        if v == "drop":
            stats["dropped"] += 1
            continue
        stats[v] += 1
        it["grounding"] = {"score": round(score, 2), "status": v}
        kept.append(it)
    return kept, stats


class StudyGenerator:
    """Writes study material with any `chat(prompt) -> Answer` text model (default: Patram text-only)."""

    def __init__(self, chat):
        self.chat = chat

    def notes(self, transcription: str) -> str:
        ans = self.chat(PROMPT_NOTES.format(rules=RULES, notes=transcription))
        return strip_fences(ans.text)

    def flashcards(self, transcription: str, n: int = 8) -> tuple[list[dict], dict]:
        ans = self.chat(PROMPT_CARDS.format(rules=RULES, notes=transcription, n=n))
        items, report = parse_json_list(ans.text, ("front", "back"))
        items, stats = _ground(items, lambda c: c["back"], transcription)
        return items, {**report, **stats}

    def quiz(self, transcription: str, n: int = 4) -> tuple[list[dict], dict]:
        ans = self.chat(PROMPT_QUIZ.format(rules=RULES, notes=transcription, n=n))
        items, report = parse_json_list(ans.text, ("question", "options"))
        valid = []
        for q in items:
            opts = q.get("options")
            a = q.get("answer")
            if isinstance(opts, list) and len(opts) == 4 and isinstance(a, int) and 0 <= a < 4:
                valid.append(q)
            else:
                report["dropped"] += 1
        valid, stats = _ground(valid, lambda q: f'{q["question"]} {q["options"][q["answer"]]}', transcription)
        return valid, {**report, **stats}


class HeuristicGenerator:
    """No-model fallback used by demo mode and as a baseline: builds cards from 'term: definition',
    'term -> definition' and 'date -> event' lines in the transcription."""

    LINE = re.compile(r"^\s*(?:[-*]\s+|\d{1,2}[.)]\s+)?(.{2,60}?)\s*(?::|→|->|—|\u2192)\s*(.{3,200})$")

    def _pairs(self, transcription: str) -> list[tuple[str, str]]:
        pairs: dict[str, str] = {}
        for line in transcription.splitlines():
            line = line.strip()
            if line.startswith(("$", "[Figure", "|", "#")):
                continue
            m = self.LINE.match(line)
            if m:
                term, defn = m.group(1).strip(" :-*#"), m.group(2).strip().removeprefix("** ").strip()
                if term and defn:  # the same term twice (two events in 1954) is one card with both answers
                    pairs[term] = f"{pairs[term]}; {defn}" if term in pairs else defn
        return list(pairs.items())

    def notes(self, transcription: str) -> str:
        return re.sub(r"^DATE[ _/]*\n+", "", transcription)  # the notebook's printed date box

    def flashcards(self, transcription: str, n: int = 8):
        cards = [{"front": f"{a}?", "back": b} for a, b in self._pairs(transcription)][:n]
        cards, stats = _ground(cards, lambda c: c["back"], transcription)
        return cards, {"parsed": True, "repaired": False, "dropped": 0, "looped": False, **stats}

    def quiz(self, transcription: str, n: int = 4):
        pairs = self._pairs(transcription)
        rng = random.Random(len(transcription))
        qs = []
        for term, defn in pairs[:n]:
            wrong = [d for t, d in pairs if d != defn]
            if len(wrong) < 3:
                break
            opts = rng.sample(wrong, 3) + [defn]
            rng.shuffle(opts)
            qs.append({"question": f"Which of these matches “{term}”?", "options": opts,
                       "answer": opts.index(defn), "explanation": f"Your notes: {term} → {defn}"})
        qs, stats = _ground(qs, lambda q: q["options"][q["answer"]], transcription)
        return qs, {"parsed": True, "repaired": False, "dropped": 0, "looped": False, **stats}
