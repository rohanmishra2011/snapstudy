"""The writer: an open LLM that turns what Patram read into clean revision notes, cards, a quiz and diagrams.

Patram does all the document reading. The writer never sees the photo, only Patram's text, and everything it
writes is checked back against that text. It runs locally through Ollama (http://localhost:11434), so no page
leaves the machine and only open-weight models are used.

    SNAPSTUDY_WRITER=qwen3:8b            the Ollama model to write with
    SNAPSTUDY_WRITER_URL=http://...      where Ollama runs, if not on this machine
    SNAPSTUDY_WRITER_KEEP_ALIVE=10m      how long Ollama keeps the writer loaded after an answer
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import re
import time
import urllib.request
from pathlib import Path

from .generator import RULES, _ground
from .grounding import numbers, support, tokens
from .guards import detect_loop, strip_fences
from .reader import Answer

PROMPT_NOTES = """You turn a student's class notes into excellent revision notes. A vision model read the notes from a photo, so
lines may be broken, out of order or repeated. Work out what the student meant and set it out clearly.

FACTS
- {rules}
- Keep every fact, date, number and formula. Copy formulas, numbers and units exactly, with formulas as LaTeX in $...$.
- Never write out what an abbreviation stands for unless the student's own text does.
- If a line is too garbled to understand, leave it out rather than guess.

LAYOUT (Markdown)
- First line: "## " and a short, specific title for the topic.
- Then group the facts under two to five "### " headings, in an order that makes sense to learn.
- Under each heading use short bullets, one idea per bullet, at most 20 words. Put the key term in **bold** at the start.
- If a term has no explanation in the student's text, write just the term. Never explain it yourself.
- Use a table only to compare two or more things on the same points.
- Say each fact once.
- Use a numbered list only for steps or events that happen in order.
- Do not describe the student's drawing itself (boxes, arrows, positions). It is redrawn separately.
- For worked calculations, show each step on its own line.
- No introduction, no conclusion, no advice, no comments about the notes, no emoji.

Reply with the revision notes only.

STUDENT'S TEXT:
{text}
{diagram}"""

PROMPT_CARDS = """Write up to {n} revision flashcards from these class notes.
- {rules}
- Each card tests ONE fact. The front is a full question that makes sense by itself, without seeing the page.
- The back is the answer only, at most 25 words. Write formulas as LaTeX in $...$.
- Never write out what an abbreviation stands for unless the student's own text does.
- Cover the most important facts first. No two cards test the same fact.

STUDENT'S TEXT:
{text}
{diagram}"""

PROMPT_QUIZ = """Write up to {n} multiple-choice questions from these class notes.
- {rules}
- Each question tests one fact, is at most 25 words, and makes sense without seeing the page.
- "correct" is the right answer according to the notes, at most 12 words.
- "wrong" is three different answers that are believable, the same kind of thing and length as the right one, and
  clearly wrong according to the notes. Terms, dates and figures from elsewhere in the notes work well.
- Write formulas as LaTeX in $...$.

STUDENT'S TEXT:
{text}
{diagram}"""

PROMPT_DRAW = """Decide whether a diagram would help a student revise these class notes, and if so describe it as arrows between boxes.
- Draw only connections the notes state: a process, a sequence, a cycle, or what connects to what. If the vision model
  described a diagram the student drew, redraw that one.
- Never turn a plain list, a definition or a sum into a diagram. If nothing is left, return none.
- At most 2 diagrams, each with 3 to 10 boxes. Two separate sequences are two separate diagrams.
- Box names are at most 6 words, using the words in the notes, spelled the same every time. Never spell out an abbreviation.
- Arrow labels are at most 4 words, or "".
- "groups" lists boxes that sit inside a bigger thing, or is empty.

Example of the form, for notes saying "arrow from Rain to River" and "inside the River: Bed, Bank":
{{"items": [{{"title": "River", "arrows": [{{"from": "Rain", "to": "River", "label": ""}}], "groups": [{{"name": "River", "boxes": ["Bed", "Bank"]}}]}}]}}

STUDENT'S TEXT:
{text}
{diagram}"""

_s = {"type": "string"}


def _list_of(props: dict) -> dict:
    return {"type": "array", "items": {"type": "object", "properties": props, "required": list(props)}}


CARDS = {"type": "object", "properties": {"items": _list_of({"front": _s, "back": _s})}, "required": ["items"]}
QUIZ = {"type": "object", "required": ["items"], "properties": {"items": _list_of(
    {"question": _s, "correct": _s, "wrong": {"type": "array", "items": _s, "minItems": 3, "maxItems": 3}})}}
DRAW = {"type": "object", "required": ["items"], "properties": {"items": _list_of(
    {"title": _s, "arrows": _list_of({"from": _s, "to": _s, "label": _s}),
     "groups": _list_of({"name": _s, "boxes": {"type": "array", "items": _s}})})}}

# "\frac" inside JSON is a legal escape for a form feed, so LaTeX written with one backslash arrives damaged
_ESC = {"\f": r"\f", "\t": r"\t", "\b": r"\b", "\r": r"\r"}


def fix_latex(v):
    if isinstance(v, str):
        v = re.sub(r"[\f\t\x08\r](?=[a-zA-Z])", lambda m: _ESC[m.group(0)], v).strip()
        bare = "$" not in v and re.search(r"\\[a-z]+|[\^_]\{?\w", v) and len(v.split()) <= 3
        return f"${v}$" if bare else v   # a formula written without its dollar signs
    if isinstance(v, list):
        return [fix_latex(x) for x in v]
    if isinstance(v, dict):
        return {k: fix_latex(x) for k, x in v.items()}
    return v


CACHE = Path(os.environ.get("SNAPSTUDY_CACHE", Path(__file__).resolve().parents[2] / ".cache" / "writer"))


class OllamaWriter:
    def __init__(self, model: str, url: str = "http://localhost:11434"):
        self.model, self.url = model, url.rstrip("/")
        self.info = {"writer": model}

    # ---- talking to the model ----
    def chat(self, prompt: str, schema: dict | None = None, max_new_tokens: int = 2048) -> Answer:
        body = {"model": self.model, "stream": False, "think": False, "keep_alive": os.environ.get("SNAPSTUDY_WRITER_KEEP_ALIVE", "10m"),
                "messages": [{"role": "user", "content": prompt}],
                "options": {"temperature": 0, "seed": 7, "num_ctx": 8192, "num_predict": max_new_tokens}}
        if schema:
            body["format"] = schema
            body["messages"][0]["content"] += "\n\nReply as compact JSON on a single line, with no spaces or line breaks between items."
        # the same page always gives the same answer (temperature 0), so it is only worked out once
        saved = CACHE / f"{hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:24]}.json"
        if saved.exists():
            return Answer(**json.loads(saved.read_text()))
        t = time.time()
        req = urllib.request.Request(f"{self.url}/api/chat", json.dumps(body).encode(), {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=300) as r:
            out = json.load(r)
        text = re.sub(r"<think>.*?</think>", "", out["message"]["content"], flags=re.S)
        text, looped = detect_loop(strip_fences(text))
        ans = Answer(text, round(time.time() - t, 1), out.get("eval_count", 0), looped)
        CACHE.mkdir(parents=True, exist_ok=True)
        saved.write_text(json.dumps(ans.__dict__, ensure_ascii=False))
        return ans

    def _items(self, prompt: str, schema: dict) -> list[dict]:
        try:
            got = json.loads(self.chat(prompt, schema).text)
        except json.JSONDecodeError:  # cut off at the length limit
            return []
        return fix_latex(got.get("items", []))

    @staticmethod
    def _fill(prompt: str, text: str, diagram: str, **kw) -> str:
        extra = f"\nWHAT THE VISION MODEL SAID ABOUT THE STUDENT'S DIAGRAM (may contain mistakes):\n{diagram}" if diagram else ""
        return prompt.format(rules=RULES, text=text, diagram=extra, **kw)

    def unload(self):
        """Ask Ollama to free the writer's memory now, so Patram can have the GPU back."""
        req = urllib.request.Request(f"{self.url}/api/generate", json.dumps({"model": self.model, "keep_alive": 0}).encode(),
                                     {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as r:
            r.read()

    # ---- the study material ----
    def write_notes(self, text: str, diagram: str = "") -> tuple[str, dict]:
        ans = self.chat(self._fill(PROMPT_NOTES, text, diagram))
        dated = timeline(text)
        if dated:  # a page of dated events is set out by code, so no date can be changed; the writer only names it
            title = ans.text.splitlines()[0] if ans.text.startswith("## ") and support(ans.text.splitlines()[0], text) >= 0.3 else "## Timeline"
            return f"{title}\n\n{dated}", {"kept": dated.count("\n"), "check": 0, "diagram": 0, "trimmed": 0, "dropped": 0}
        notes, report = check_notes(ans.text, text, diagram)
        lost = left_out(notes, text)
        if lost:
            notes += "\n\n### Also in your notes\n" + "\n".join(f"- {l}" for l in lost)
        return notes, {**report, "added_back": len(lost)}

    def write_cards(self, text: str, diagram: str = "", n: int = 8) -> tuple[list[dict], dict]:
        items = [c for c in self._items(self._fill(PROMPT_CARDS, text, diagram, n=n), CARDS) if c["front"] and c["back"]]
        return self._checked(items[:n], lambda c: c["back"], text, diagram)

    def write_quiz(self, text: str, diagram: str = "", n: int = 4) -> tuple[list[dict], dict]:
        qs = []
        for q in self._items(self._fill(PROMPT_QUIZ, text, diagram, n=n), QUIZ)[:n]:
            options = [q["correct"], *q["wrong"]]
            if not q["question"] or not all(options) or len({frozenset(tokens(o)) or o for o in options}) < 4:  # same words, same answer
                continue
            if any(also_right(q["question"], w, text) for w in q["wrong"]):  # two right answers: not a fair question
                continue
            # the model only says which answer is right; the order is shuffled here (it mislabels positions)
            random.Random(q["question"]).shuffle(options)
            qs.append({"question": q["question"], "options": options, "answer": options.index(q["correct"])})
        return self._checked(qs, lambda q: q["options"][q["answer"]], text, diagram)

    @staticmethod
    def _checked(items: list[dict], claim_of, text: str, diagram: str) -> tuple[list[dict], dict]:
        source = f"{text}\n{diagram}"
        known, formulas = numbers(source), _maths(source)
        items, stats = _ground(items, claim_of, source)
        for it in items:  # the words can match while a figure or a formula has changed
            claim = claim_of(it)
            if it["grounding"]["status"] == "verified" and (numbers(claim) - known or _formula_ok(claim, formulas) is False):
                it["grounding"]["status"] = "check"
                stats["verified"] -= 1
                stats["check"] += 1
        return items, stats

    def draw(self, text: str, diagram: str = "") -> list[dict]:
        found = written_sequences(text)  # what the student wrote with arrows needs no model
        if not found:
            items = self._items(self._fill(PROMPT_DRAW, text, diagram), DRAW)
            for i in items[:2]:
                d = check_drawing(i, f"{text}\n{diagram}")
                pairs = lambda x: {(a["from"].lower(), a["to"].lower()) for a in x["arrows"]}
                if d and not any(pairs(d) <= pairs(f) for f in found):
                    found.append(d)
        return found[:3]


BULLET = re.compile(r"^(\s*(?:[-*]\s+|\d+[.)]\s+)?)(.*)$")
TERM = re.compile(r"^(\*\*.+?\*\*)\s*[:\-\u2013\u2014]?\s*(.*)$")


def _maths(s: str) -> str:
    """A formula with the spacing and dressing removed, so only what it says is compared."""
    return re.sub(r"\\(?:left|right|text|mathrm|,|;|!| )|[\s{}$*]", "", s)


def _formula_ok(body: str, source: str) -> bool | None:
    """True/False: are all formulas in the line exactly the student's? None when the line has none."""
    found = re.findall(r"\$+([^$]+)\$+", body)
    return all(_maths(f) in source for f in found) if found else None


def _near(claim: str, lines: list[str]) -> float:
    """Best support from one line of the notes (or two in a row): words scattered over a page prove nothing."""
    return max((support(claim, " ".join(lines[i:i + 2])) for i in range(len(lines))), default=0.0)


def also_right(question: str, wrong: str, text: str) -> bool:
    """Is this "wrong" answer on a line of the notes that has the very figures asked about? "What happened in 1954?"
    has two right answers when the student wrote two events for 1954."""
    asked = numbers(question)
    return bool(asked) and any(asked <= numbers(line) and support(wrong, line) >= 0.95 for line in text.split("\n"))


def _supported_part(rest: str, lines: list[str]) -> str:
    """The longest opening part of an explanation that the notes back up; "" when none of it is there."""
    cuts = [m.start() for m in re.finditer(r"\s+[\u2013\u2014-]\s+|[:;,(]\s*", rest)] + [len(rest)]
    for end in sorted(cuts, reverse=True):
        part = rest[:end].strip()
        if part and max((support(part, l) for l in lines), default=0) >= 0.7:
            return part
    return ""


def left_out(notes: str, text: str) -> list[str]:
    """The student's lines that did not make it into the notes, in their own words, so nothing is lost quietly."""
    lost, formulas = [], _maths(notes)
    for line in text.splitlines():
        line = re.sub(r"^\s*(?:[-*]\s+|\d+[.)]\s+)", "", line).strip()
        if not line or re.fullmatch(r"\W*Q?\d+[a-z]?\W*", line) or re.match(r"#|\||\[Figure|DATE[ _/]*$|\\begin|\\end", line) or not re.search(r"\w{2}", line):
            continue
        maths = re.findall(r"\$+([^$]+)\$+", line)
        gone = any(_maths(m) not in formulas for m in maths) if maths else support(line, notes) < 0.5
        if gone and line not in lost:
            lost.append(line)
    return lost


def check_notes(md: str, text: str, diagram: str = "") -> tuple[str, dict]:
    """Check every line of the notes against what Patram read.

    Unsupported lines go. An explanation the writer added to a real term is cut back to the term. Doubtful lines end
    in {{check}}; lines that rest only on Patram's description of a drawing end in {{diagram}}. The app shows both.
    """
    source = f"{text}\n{diagram}"
    known, formulas = numbers(source), _maths(source)
    report = {"kept": 0, "check": 0, "diagram": 0, "trimmed": 0, "dropped": 0}
    lines = [l for l in source.splitlines() if l.strip()]
    kept = []
    for line in md.splitlines():
        lead, body = BULLET.match(line.rstrip()).groups()
        table = body.startswith("|")
        if not body or body.startswith("#") or re.fullmatch(r"[|\s:\-]+", body):
            kept.append(line.rstrip())
            continue
        if re.search(r"\bvia (?:an? )?(?:[\w-]+ ){0,2}arrow\b|\barrow (?:points|from|to)\b", body):  # the drawing is redrawn
            continue
        if table and re.match(r"\|\s*[-\u2013\u2014]?\s*\|", body):  # a row with nothing in its first column
            report["dropped"] += 1
            continue
        exact = _formula_ok(body, formulas)
        term = TERM.match(body)
        if term and term[2] and not table and not exact and support(term[1], source) >= 0.7:
            part = _supported_part(term[2], lines)
            if part != term[2].strip():
                body = f"{term[1]}: {part}" if part else term[1]
                report["trimmed"] += 1
        score = support(body, source)
        if score < 0.4 and exact is None:
            report["dropped"] += 1
            continue
        if table and numbers(body) - known:  # a table has no room for a warning, so a wrong figure means no row
            report["dropped"] += 1
            continue
        flag = ""
        if exact is False or numbers(body) - known or (not exact and (score < 0.7 or (not table and _near(body, lines) < 0.6))):
            flag = "check"
        elif diagram and support(body, text) <= 0.5:
            flag = "diagram"
        report[flag or "kept"] += 1
        kept.append(lead + body + (f" {{{{{flag}}}}}" if flag and not table else ""))
    # section by section: drop a heading left with nothing under it; if every line rests on the drawing, say it once
    out: list[str] = []
    for part in re.split(r"(?m)^(?=#)", "\n".join(kept)):
        head, _, rest = part.partition("\n")
        lines = [l for l in rest.splitlines() if l.strip()]
        rows = [l for l in lines if not re.fullmatch(r"[|\s:\-]+", l)]
        if head.startswith("###") and (not lines or (rows and rows[0].startswith("|") and len(rows) == 1)):
            continue
        if head.startswith("###") and all(l.endswith("{{diagram}}") for l in lines):
            part = f"{head} {{{{diagram}}}}\n" + rest.replace(" {{diagram}}", "")
        out.append(part.strip())
    return "\n\n".join(p for p in out if p), report


_WHEN = (r"(?:(?:early|mid|late|first|second|half|of|the|spring|summer|autumn|winter|\d{1,2}(?:st|nd|rd|th)?|"
         r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)[\s,-]+)*")
_MONTH = r"(?:\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)?"
DATED = re.compile(rf"^[-*\s]*({_WHEN}(?:1\d|20)\d\d(?:\s*(?:\u2192|->|-|\u2013|to)\s*(?:1\d|20)\d\d)?{_MONTH})\s*(?:\u2192|->|[-\u2013:,])?\s*(\D.*|\d.*)$", re.I)


def timeline(text: str) -> str:
    """A Date | Event table when most of the page is dated events, in the student's own words; otherwise ""."""
    lines = [l.strip() for l in text.splitlines() if l.strip() and not re.fullmatch(r"DATE[ _/]*", l.strip())]
    found = [(l, DATED.match(l)) for l in lines]
    rows = [(re.sub(r"\s*(?:\u2192|->)\s*", " to ", m[1]), m[2].replace("|", "/")) for _, m in found if m]
    if len(rows) < 4 or len(rows) < 0.6 * len(lines):
        return ""
    rest = [l.lstrip("-* ") for l, m in found if not m and not l.startswith("#")]
    table = "| Date | Event |\n|---|---|\n" + "\n".join(f"| {d} | {e[0].upper() + e[1:]} |" for d, e in rows)
    return table + ("\n\n### Also in your notes\n" + "\n".join(f"- {l}" for l in rest) if rest else "")


ARROW = re.compile(r"\s*(?:\u2192|->|=>|\\rightarrow|\\to\b)\s*")
LINK = re.compile(r"\u2192|->|\bto\b|\binto\b|\bleads?\b|\bbecomes?\b|\bcauses?\b|\bthen\b|\bconnect", re.I)


def written_sequences(text: str) -> list[dict]:
    """Lines the student wrote as "a \u2192 b \u2192 c \u2192 d", drawn exactly as written."""
    found, before = [], ""
    for line in text.splitlines():
        line = line.strip().strip("$*- ").strip()
        steps = [s.strip(" $*") for s in ARROW.split(line)]
        if len(steps) >= 4 and all(0 < len(s) <= 40 for s in steps):
            label, colon, first = steps[0].partition(": ")
            if colon and first:  # "High mass star: nebula -> ..." names itself
                steps[0], before = first.strip(), label
            title = before if 0 < len(before) <= 50 and not ARROW.search(before) else f"{steps[0]} to {steps[-1]}"
            found.append({"title": title.strip("#*: "), "groups": [],
                          "arrows": [{"from": a, "to": b, "label": ""} for a, b in zip(steps, steps[1:])]})
        if line:
            before = line
    return found


def _squeeze(s: str) -> str:
    return re.sub(r"[^\w]+", "", s.lower())


def check_drawing(d: dict, source: str) -> dict | None:
    """Keep an arrow only when a line of the notes says its start leads to its end, and a group only when a line
    puts the box in it. Fewer than 3 boxes or 2 arrows is not worth a diagram."""
    lines = [re.sub(r"\*\*", "", l) for l in source.splitlines() if l.strip()]

    def leads(a: str, b: str) -> bool:
        for l in lines:
            for m in re.finditer(rf"(?<!\w){re.escape(a)}(?!\w)", l, re.I):
                n = re.search(rf"(?<!\w){re.escape(b)}(?!\w)", l[m.end():], re.I)
                if n and n.start() < 80 and LINK.search(l[m.end():m.end() + n.start()]):
                    return True
        return False

    # arrows Patram saw in the student's drawing, which the writer may have skipped
    stated = [{"from": m[1], "to": m[2], "label": ""} for l in lines if "arrow" in l.lower()
              for m in [re.search(r"\bfrom (?:the )?([\w ()/-]{1,40}?) to (?:the )?([\w ()/-]{1,40}?)\s*(?:[.,;]|$)", l)] if m]
    names = {n.lower() for a in d["arrows"] for n in (a["from"], a["to"])}
    extra = [a for a in stated if a["from"].lower() in names or a["to"].lower() in names]
    arrows, seen = [], set()
    for a in (d["arrows"][:20] + extra)[:24]:
        pair = (a["from"].strip(), a["to"].strip())
        if all(pair) and pair[0] != pair[1] and pair not in seen and leads(*pair):
            seen.add(pair)
            arrows.append({"from": pair[0], "to": pair[1], "label": a["label"] if support(a["label"], source) >= 0.7 else ""})
    # what Patram says sits inside a box ("inside the CPU box: **ALU** ...") is taken from its words, not the writer's
    inner: dict[str, list[str]] = {}
    for l in source.splitlines():
        m = re.search(r"\b(?:inside|within) the ([\w ]{1,30}?) box\b(.*)", l)
        if m and any(m[1] in pair for pair in seen):
            inner.setdefault(m[1], []).extend(b for b in re.findall(r"\*\*([^*]{1,40})\*\*", m[2]) if b != m[1])
    stated_groups = [{"name": n, "boxes": b} for n, b in inner.items()]
    all_groups = stated_groups + [g for g in d["groups"] if g["name"] not in inner]
    groups, placed = [], {g["name"] for g in all_groups}
    for g in all_groups:
        name = _squeeze(g["name"])
        inside = [b for b in dict.fromkeys(g["boxes"])
                  if b not in placed and name and any(name in _squeeze(l) and _squeeze(b) in _squeeze(l) for l in lines)]
        placed.update(inside)
        if len(inside) > 1:
            groups.append({"name": g["name"], "boxes": inside})
    boxes = {n for p in seen for n in p} | {b for g in groups for b in g["boxes"]}
    if not 3 <= len(boxes) <= 14 or len(arrows) < 2:
        return None
    return {"title": d["title"], "arrows": arrows, "groups": groups}
