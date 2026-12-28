"""How SnapStudy's reading is scored. Only the Python standard library is needed, so anyone can re-run it.

Every text (the correct label, Patram's answer, Tesseract's answer) goes through the same clean-up, `plain()`,
before it is compared. The clean-up removes layout marks and turns maths into one common spelling. It never
corrects a word, a number or a sign.
"""
from __future__ import annotations

import html
import re
import unicodedata
from collections import Counter

CLEANUP_RULES = [
    "Code fences, HTML tags, Markdown marks (# * ` |) and bullet signs at the start of a line are removed.",
    "Patram's own picture captions, such as [Figure: ...], are removed. Diagram labels are scored separately.",
    "The notebook's printed DATE box is removed.",
    "LaTeX is turned into plain maths: \\frac{a}{b} becomes a/b, x^{2} becomes x^2, \\times becomes x, \\int becomes ∫, \\alpha becomes α. x^(n+1) and x^{n+1} count as the same.",
    "All arrows become one arrow. Curly quotes and long dashes become plain ones. A list number written 1) or 1. counts as the same.",
    "Letters are made lower case, and extra spaces are removed, including spaces around + - = / ^ _, after ∫ and ±, before °, inside brackets and before , ; : ? !",
    "Spelling, numbers, signs, brackets and punctuation are left alone, so mistakes in them count.",
]

_GREEK = {"alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "Delta": "Δ", "theta": "θ", "lambda": "λ", "mu": "μ",
          "pi": "π", "rho": "ρ", "sigma": "σ", "omega": "ω", "Omega": "Ω", "epsilon": "ε", "phi": "φ"}
_WORDS = {"times": "x", "cdot": ".", "div": "÷", "approx": "≈", "neq": "≠", "leq": "≤", "geq": "≥", "le": "≤", "ge": "≥",
          "pm": "±", "degree": "°", "circ": "°", "infty": "∞", "checkmark": "✓", "therefore": "∴", "because": "∵",
          "sim": "~", "ldots": "...", "dots": "...", "sqrt": "sqrt", "sin": "sin", "cos": "cos", "tan": "tan", "sec": "sec", "cosec": "cosec", "csc": "csc", "cot": "cot", "exp": "exp", "int": "∫", "sum": "Σ", "log": "log", "ln": "ln"}
_SMALL = [(re.compile(f"[{small}]+"), mark, str.maketrans(small, full)) for small, mark, full in
          (("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ", "^", "0123456789-+n"), ("₀₁₂₃₄₅₆₇₈₉₋₊", "_", "0123456789-+"))]
_SAME = str.maketrans({"×": "x", "−": "-", "–": "-", "—": "-", "‐": "-", "‑": "-", "’": "'", "‘": "'", "“": '"', "”": '"',
                       "✔": "✓", "☑": "✓", "•": " ", "·": ".", "⁄": "/", "\u00a0": " "})
_ARROWS = re.compile(r"\\(?:long)?(?:right|Right)arrow\b|\\(?:implies|to)\b|<?[-=]{1,2}>|[→⇒⟶➔➜➡]")


def _latex(s: str) -> str:
    s = re.sub(r"\\[\[\]()]|\\[,;:!]", " ", s)  # the marks that open and close maths, and thin spaces
    s = re.sub(r"&\s*(?==)", "", s)  # the mark that lines up equals signs
    s = re.sub(r"\\(?:begin|end)\{[^}]*\}(?:\{[lcr| ]*\})?", " ", s)
    s = re.sub(r"\\(?:left|right|big|Big|displaystyle|limits)(?![a-zA-Z])", "", s)
    s = re.sub(r"\\(?:text|mathrm|mathbf|textbf|mathit|boxed|underline|operatorname)\s*\{([^{}]*)\}", r"\1", s)
    for _ in range(3):  # fractions inside fractions
        s = re.sub(r"\\[dt]?frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\\([a-zA-Z]+)", lambda m: _GREEK.get(m[1]) or _WORDS.get(m[1]) or " ", s)
    s = s.replace("\\\\", "\n").replace("\\%", "%").replace("\\", " ")
    return s.replace("$", " ").replace("{", "").replace("}", "")


def _fractions(s: str) -> str:
    """(a)/(b) -> a/b when a and b are single things, however the fraction was written."""
    s = re.sub(r"\(([^()\s+\-=]+)\)\s*/", r"\1/", s)
    return re.sub(r"/\s*\(([^()\s+\-=]+)\)", r"/\1", s)


def plain(text: str) -> str:
    """The one clean-up used for every text that is scored."""
    s = html.unescape(text or "")
    s = re.sub(r"^\s*```[a-zA-Z]*\s*$", "", s, flags=re.M)
    s = re.sub(r"\[Figure[^\]]*\]?|<img[^>]*>", " ", s)
    s = re.sub(r"</?[a-zA-Z][^>]*>", " ", s)
    s = _ARROWS.sub(" → ", s)
    for small, mark, full in _SMALL:
        s = small.sub(lambda m: mark + m[0].translate(full), s)
    s = _latex(unicodedata.normalize("NFKC", s).translate(_SAME))
    s = re.sub(r"([\^_])\s*\(([^()]*)\)", r"\1\2", s)
    s = re.sub(r"\s*\^?\s*°(?:\s+(?=[CF]\b))?", "°", s)
    s = re.sub(r"([∫±])\s+", r"\1", s)
    lines = []
    for line in s.splitlines():
        line = re.sub(r"^\s*DATE[\s_/:.]*$", "", line)
        line = re.sub(r"[*`#|]|(?<!_)__(?!_)", " ", line)
        line = re.sub(r"^[\s>]*(?:[-+](?=\s)\s*)?", "", line)
        line = re.sub(r"^(\d{1,2})[.)](?=\s)", r"\1.", line)
        if re.fullmatch(r"[\s:\-_=/.]*", line):  # table rules and empty write-on lines
            continue
        line = re.sub(r"\s*([+=/^_\-])\s*", r"\1", _fractions(line))
        line = re.sub(r"(?<=[(\[])\s+|\s+(?=[)\],;:?!])", "", line)
        lines.append(line)
    return re.sub(r"\s+", " ", " ".join(lines).lower()).strip()


def edits(a, b) -> int:
    """Smallest number of insertions, deletions and swaps that turn a into b (Levenshtein distance)."""
    if len(a) < len(b):
        a, b = b, a
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


def _bag(s: str) -> Counter:
    return Counter(w for w in (t.strip(".,;:!?()[]\"'") for t in s.split()) if w)


def _tight(s: str) -> str:
    return re.sub(r"\s+", "", plain(s))


def found(items: list[str], text: str) -> list[bool]:
    """For each item, is it in the text exactly (after the clean-up, ignoring spaces)?"""
    body = _tight(text)
    return [_tight(i).strip(".,;:") in body for i in items]


def score_page(truth: str, answer: str, facts: list[str] = ()) -> dict:
    t, a = plain(truth), plain(answer)
    tw, aw = t.split(), a.split()
    bag_t, bag_a = _bag(t), _bag(a)
    return {"chars": len(t), "char_edits": edits(t, a), "words": len(tw), "word_edits": edits(tw, aw),
            "words_any": sum(bag_t.values()), "words_found": sum((bag_t & bag_a).values()),
            "facts": len(facts), "facts_found": sum(found(facts, answer))}


def totals(rows: list[dict]) -> dict:
    """Error rates over all pages together: total mistakes divided by total length, so a page with little text
    cannot swing the result."""
    n = lambda k: sum(r[k] for r in rows)
    rate = lambda a, b: n(a) / n(b) if n(b) else None
    return {"pages": len(rows), "cer": rate("char_edits", "chars"), "wer": rate("word_edits", "words"),
            "words_found": rate("words_found", "words_any"), "facts_found": rate("facts_found", "facts"),
            "facts": n("facts"), "facts_ok": n("facts_found")}


NOT_THERE = re.compile(r"\bnull\b|\bnone\b|\bn/?a\b|\bnot\b|\bno\b|\bcannot\b|\bcan't\b|\bdoes ?n[o']t\b|\bisn't\b|\bunclear\b|"
                       r"\bunknown\b|\bunreadable\b|\bmissing\b|\bunavailable\b", re.I)


def abstained(answer: str) -> bool:
    """Did the model say that the answer isn't on the page?"""
    return not answer.strip() or bool(NOT_THERE.search(answer))


def read_label(text: str) -> dict:
    """A label file: a few "name: value" lines, then --- text, --- facts and --- diagram labels."""
    head, *parts = re.split(r"(?m)^---\s*(text|facts|diagram labels)\s*$", text)
    out = {"status": "unchecked", "text": "", "facts": [], "diagram labels": []}
    for line in head.splitlines():
        k, colon, v = line.partition(":")
        if colon:
            out[k.strip().lower()] = v.strip()
    for name, body in zip(parts[::2], parts[1::2]):
        out[name] = body.strip() if name == "text" else [l.strip() for l in body.splitlines() if l.strip()]
    out["checked"] = out["status"].lower().startswith("checked")
    return out
