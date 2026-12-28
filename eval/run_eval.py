#!/usr/bin/env python3
"""SnapStudy's evaluation: one script that reads the test pages, scores them and prints the results.

    python eval/run_eval.py --rescore          recalculate every result from the saved outputs (no GPU, nothing to install)
    python eval/run_eval.py                    run everything on this machine's GPU, then print the results
    python eval/run_eval.py --quant 8bit --stages read     read the pages again in 8-bit, to see what 4-bit costs

What a full run does (each stage skips pages that are already done, so a stopped run carries on where it was):
    tesseract   the baseline: Tesseract reads the same straightened photo Patram gets (CPU)
    read        Patram 1.5 reads each page, describes its diagram, and is asked one question the page can't answer
    write       Patram is unloaded, then Qwen3 4B writes notes, flashcards and a quiz from what Patram read
    benchmark   Patram and Tesseract read lines from a public handwriting benchmark, IAM (needs `pip install datasets`)

Raw outputs go to eval/outputs/ (or --out), one small JSON file per page. Results go to eval/results/.
Photos: eval/pages/ and development/01_reading_test/test_pages/. Correct text: eval/labels/<same name>.txt
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import statistics as st
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(HERE), str(ROOT / "backend")]
from scoring import CLEANUP_RULES, abstained, found, plain, read_label, score_page, totals  # noqa: E402

PAGE_DIRS = [ROOT / "development" / "01_reading_test" / "test_pages", HERE / "pages"]
LABELS = HERE / "labels"
RUN1 = ROOT / "development" / "01_reading_test" / "results" / "2026-12-21_colab_t4_4bit_raw.csv"
TARGET = 30
ABSTAIN = "What is the name of the teacher who wrote this page?"  # not on any page

# Free Colab has no hourly price, so cost uses published prices for the same GPU. Change these to try another price.
PRICES = [
    {"name": "Google Cloud, T4 GPU alone", "usd_per_hour": 0.35, "seen": "28 Dec 2026",
     "source": "https://cloud.google.com/products/compute/gpus-pricing", "note": "on demand, Iowa (us-central1); the machine around the GPU costs extra"},
    {"name": "AWS g4dn.xlarge, whole machine with one T4", "usd_per_hour": 0.526, "seen": "27 Dec 2026",
     "source": "https://instances.vantage.sh/aws/ec2/g4dn.xlarge", "note": "on demand, Linux, US East; price list kept by Vantage, not by AWS"},
]
SYSTEMS = {"patram_4bit": "Patram 1.5, decoder in 4-bit", "patram_8bit": "Patram 1.5, decoder in 8-bit",
           "patram_none": "Patram 1.5, full 16-bit", "patram_4bit_run1": "Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened)",
           "tesseract": "Tesseract (baseline)"}


# ---------- saved outputs ----------
def save(path: Path, data: dict):
    """Write in one move, so a disconnect can never leave half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def load_all(folder: Path) -> dict[str, dict]:
    return {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in sorted(folder.glob("*.json")) if not f.name.startswith("_")}


def pages() -> dict[str, Path]:
    got = {f.stem: f for d in PAGE_DIRS if d.exists() for f in sorted(d.iterdir()) if f.suffix.lower() in (".jpg", ".jpeg", ".png")}
    heic = [f.name for f in (HERE / "pages").glob("*") if f.suffix.lower() in (".heic", ".heif")]
    if heic:
        print(f"! {len(heic)} HEIC photos are skipped. Run: python eval/prepare_photos.py")
    return got


def labels() -> dict[str, dict]:
    return {f.stem: read_label(f.read_text(encoding="utf-8")) for f in sorted(LABELS.glob("*.txt"))}


def stamp() -> str:
    return time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())


# ---------- running the models ----------
def straightened(path: Path):
    from PIL import Image
    from snapstudy.preprocess import preprocess

    with Image.open(path) as im:
        return preprocess(im)


def tesseract(image, psm: int) -> tuple[str, float]:
    with tempfile.TemporaryDirectory() as d:
        image.save(f"{d}/page.png")
        t = time.time()
        r = subprocess.run(["tesseract", f"{d}/page.png", "stdout", "-l", "eng", "--psm", str(psm)], capture_output=True, text=True, check=True)
        return r.stdout.strip(), round(time.time() - t, 2)


def run_tesseract(todo: dict[str, Path], out: Path):
    if not shutil.which("tesseract"):
        print("! Tesseract is not installed, so the baseline is skipped (Colab: apt-get install tesseract-ocr).")
        return
    version = subprocess.run(["tesseract", "--version"], capture_output=True, text=True).stdout.split("\n")[0]
    for name, path in todo.items():
        dest = out / "notes" / "tesseract" / f"{name}.json"
        if not dest.exists():
            text, secs = tesseract(straightened(path)[0], 3)
            save(dest, {"page": name, "text": text, "seconds": secs, "version": version, "settings": "-l eng --psm 3", "when": stamp()})
            print(f"  tesseract  {name}  {secs}s", flush=True)


class Patram:
    """Loaded only when there is a page left to read."""

    def __init__(self, quant: str, model: str):
        self.quant, self.where, self._reader = quant, model, None

    @property
    def reader(self):
        if self._reader is None:
            from snapstudy.reader import PatramReader, load_patram

            print(f"  loading Patram ({self.quant}) ...", flush=True)
            t = time.time()
            self._reader = PatramReader(*load_patram(self.where, self.quant, os.environ.get("HF_TOKEN")))
            print(f"  loaded in {time.time() - t:.0f}s: {self._reader.info}", flush=True)
        return self._reader

    def facts(self) -> dict:
        import torch
        import transformers

        return {**self.reader.info, "transformers": transformers.__version__, "torch": torch.__version__,
                "peak_gpu_gb": round(torch.cuda.max_memory_allocated() / 1e9, 1), "when": stamp()}

    def unload(self):
        if self._reader is not None:
            import gc
            import torch

            self._reader = None
            gc.collect()
            torch.cuda.empty_cache()


def run_read(todo: dict[str, Path], out: Path, patram: Patram):
    from snapstudy.checks import has_figure

    for name, path in todo.items():
        dest = out / "notes" / f"patram_{patram.quant}" / f"{name}.json"
        if dest.exists():
            continue
        try:
            reader = patram.reader
            t = time.time()
            img, info = straightened(path)
            prep = time.time() - t
            tr = reader.transcribe(img)
            d = reader.describe_diagram(img) if has_figure(tr.text) else None
            total = time.time() - t
            ab = reader.ask(ABSTAIN, img, max_new_tokens=256)
        except Exception as e:  # noqa: BLE001 - one bad page must not stop the run; it is tried again next time
            print(f"! {name} failed: {type(e).__name__}: {str(e)[:300]}", flush=True)
            continue
        save(dest, {"page": name, "text": tr.text, "seconds": round(tr.seconds, 2), "tokens": tr.tokens, "looped": tr.looped,
                    "diagram": d.text if d else "", "diagram_seconds": round(d.seconds, 2) if d else 0,
                    "prepare_seconds": round(prep, 2), "read_total_seconds": round(total, 2), "angle": info.angle,
                    "abstain": ab.text, "abstain_seconds": round(ab.seconds, 2), **patram.facts()})
        print(f"  patram {patram.quant}  {name}  {tr.seconds:.1f}s", flush=True)


def run_write(todo: dict[str, Path], out: Path, quant: str, model: str, url: str):
    readings = load_all(out / "notes" / f"patram_{quant}")
    left = [n for n in todo if n in readings and not (out / "notes" / "writer" / f"{n}.json").exists()]
    if not left:
        return
    os.environ["SNAPSTUDY_CACHE"] = tempfile.mkdtemp(prefix="snapstudy_eval_")  # empty, or saved answers would look fast
    from snapstudy import writer

    writer.CACHE = Path(os.environ["SNAPSTUDY_CACHE"])
    w = writer.OllamaWriter(model, url)
    try:
        w.chat("Say ready.", max_new_tokens=5)  # loads the model, so the first page isn't timed with it
    except OSError as e:
        print(f"! The writer isn't running at {url} ({e}). Start Ollama, then run this again.")
        return
    for name in left:
        text, diagram = readings[name]["text"], readings[name]["diagram"]
        try:
            t = time.time()
            notes, nr = w.write_notes(text, diagram)
            drawings = w.draw(text, diagram)
            cards, cr = w.write_cards(text, diagram, 8)
            quiz, qr = w.write_quiz(text, diagram, 4)
        except OSError as e:
            print(f"! writing {name} failed: {e}", flush=True)
            continue
        save(out / "notes" / "writer" / f"{name}.json", {
            "page": name, "seconds": round(time.time() - t, 2), "writer": model, "read_by": f"patram_{quant}", "notes": notes,
            "notes_report": nr, "drawings": drawings, "flashcards": cards, "flashcard_report": cr, "quiz": quiz, "quiz_report": qr, "when": stamp()})
        print(f"  writer  {name}  {time.time() - t:.1f}s", flush=True)


def run_benchmark(n: int, out: Path, patram: Patram, stages: list[str]):
    """Lines of English handwriting from the IAM test split (https://huggingface.co/datasets/Teklia/IAM-line).
    The lines are spread evenly over the whole split, so no one can pick the easy ones."""
    system = f"patram_{patram.quant}"
    want = [s for s in (["tesseract"] if shutil.which("tesseract") else []) + [system]
            if len(list((out / "iam" / s).glob("*.json"))) < n]
    if not want:
        return
    from datasets import load_dataset

    data = load_dataset("Teklia/IAM-line", split="test")
    step = max(1, len(data) // n)
    for i in range(0, step * n, step):
        row, name = data[i], f"{i:05d}"
        image = row["image"].convert("RGB")
        for s in want:
            dest = out / "iam" / s / f"{name}.json"
            if dest.exists():
                continue
            try:
                if s == "tesseract":
                    text, secs, extra = *tesseract(image, 7), {}
                else:
                    a = patram.reader.transcribe(image)
                    text, secs, extra = a.text, round(a.seconds, 2), patram.facts()
            except Exception as e:  # noqa: BLE001
                print(f"! IAM line {name} failed: {type(e).__name__}: {str(e)[:300]}", flush=True)
                continue
            save(dest, {"page": name, "text": text, "truth": row["text"], "seconds": secs, **extra})
    print(f"  IAM lines done: {n}")


def import_earlier(out: Path):
    """Copy two earlier results into the same form as the others: Patram's first run (21 Dec, one CSV file), and the
    packs Qwen3 4B wrote from it for the website."""
    for f in sorted((ROOT / "frontend" / "saved").glob("*.json")):
        p = json.loads(f.read_text(encoding="utf-8"))
        dest = out / "notes" / "writer_saved_site" / f"{Path(p.get('name', '')).stem}.json"
        if "flashcards" in p and (PAGE_DIRS[0] / p["name"]).exists() and not dest.exists():  # only the first nine pages
            save(dest, {"page": dest.stem, "from": f"frontend/saved/{f.name}", **{k: p[k] for k in ("notes", "notes_report", "flashcards", "flashcard_report", "quiz", "quiz_report")}})
    if not RUN1.exists():
        return
    byp: dict[str, dict] = {}
    with RUN1.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            byp.setdefault(Path(r["page"]).stem, {})[r["task"]] = r
    for name, t in byp.items():
        dest = out / "notes" / "patram_4bit_run1" / f"{name}.json"
        if not dest.exists():
            tr = t["transcribe"]
            save(dest, {"page": name, "text": tr["answer"], "seconds": float(tr["seconds"]), "tokens": int(tr["tokens"]),
                        "diagram": t["diagram"]["answer"], "diagram_seconds": float(t["diagram"]["seconds"]),
                        "abstain": t["abstain"]["answer"], "abstain_seconds": float(t["abstain"]["seconds"]),
                        "gpu": tr["gpu"], "quant": tr["quant"], "when": "2026-12-21", "from": RUN1.name})


# ---------- scoring ----------
def score_notes(out: Path, truth: dict[str, dict], names: list[str]) -> dict:
    res = {}
    for s in SYSTEMS:
        got = load_all(out / "notes" / s)
        rows = []
        for n in names:
            if n in got and n in truth:
                g, l = got[n], truth[n]
                row = {"page": n, "label": "checked" if l["checked"] else "unchecked", "seconds": g["seconds"], **score_page(l["text"], g["text"], l["facts"])}
                if l["diagram labels"]:
                    hit = found(l["diagram labels"], g["text"] + "\n" + g.get("diagram", ""))
                    row.update(diagram_labels=len(hit), diagram_found=sum(hit))
                if g.get("abstain") is not None:
                    row["abstained"] = abstained(g["abstain"])
                rows.append(row)
        if rows:
            res[s] = {"rows": rows, "all": totals(rows), "outputs": {n: got[n] for n in names if n in got}}
    return res


def best_patram(notes: dict) -> str | None:
    done = [s for s in ("patram_4bit", "patram_none", "patram_8bit", "patram_4bit_run1") if s in notes]
    return max(done, key=lambda s: len(notes[s]["rows"])) if done else None


def speed(outputs: dict, writer: dict) -> dict | None:
    secs = [o["seconds"] for o in outputs.values()]
    if not secs:
        return None
    read = [o["read_total_seconds"] for o in outputs.values() if "read_total_seconds" in o]
    full = [o["read_total_seconds"] + writer[n]["seconds"] for n, o in outputs.items() if n in writer and "read_total_seconds" in o]
    one = lambda v: {"pages": len(v), "mean_s": st.mean(v), "median_s": st.median(v), "max_s": max(v), "pages_per_min": 60 / st.mean(v),
                     "usd_per_1000": [p["usd_per_hour"] * st.mean(v) / 3600 * 1000 for p in PRICES]} if v else None
    return {"gpu": sorted({o.get("gpu", "?") for o in outputs.values()}), "peak_gpu_gb": max((o.get("peak_gpu_gb", 0) for o in outputs.values()), default=0),
            "text only": one(secs), "text and diagrams": one(read), "whole study pack": one(full)}


def grounding(writer: dict, truth: dict) -> dict | None:
    if not writer:
        return None
    from snapstudy.grounding import numbers, support

    res = {}
    for kind, report, claim in (("flashcards", "flashcard_report", lambda c: c["back"]),
                                ("quiz answers", "quiz_report", lambda q: q["options"][q["answer"]])):
        r = {"pages": len(writer), "written": 0, "supported": 0, "check": 0, "dropped": 0, "shown": 0, "with_label": 0, "true_to_page": 0}
        for n, w in writer.items():
            rep = w[report]
            r["supported"] += rep["verified"]
            r["check"] += rep["check"]
            r["dropped"] += rep["dropped"]
            for it in w["quiz" if kind.startswith("quiz") else "flashcards"]:
                r["shown"] += 1
                if truth.get(n, {}).get("text"):  # against the correct text, so a card copied from a misreading is caught
                    real = truth[n]["text"] + "\n" + "\n".join(truth[n]["diagram labels"])
                    c = claim(it)
                    r["with_label"] += 1
                    r["true_to_page"] += support(plain(c), plain(real)) >= 0.7 and not numbers(plain(c)) - numbers(plain(real))
        r["written"] = r["supported"] + r["check"] + r["dropped"]
        res[kind] = r
    return res


def score_line(truth: str, answer: str) -> dict:
    """IAM's correct text has a space on both sides of every comma and full stop. Put the same spaces in both texts."""
    apart = lambda t: re.sub(r"([^\w\s])", r" \1 ", plain(t))
    return score_page(apart(truth), apart(answer))


def subject(page: str) -> str:
    """The subject is the second part of the photo's name, as in 04_maths_factor_theorem."""
    part = (page.split("_") + ["", ""])[1]
    return {"cs": "Computer science"}.get(part, part.capitalize() or "Other")


def pct(x) -> str:
    return "n/a" if x is None else f"{100 * x:.1f}%"


def table(head: list[str], rows: list[list]) -> str:
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


def report(out: Path, results: Path) -> str:
    truth, photos = labels(), pages()
    names = [n for n in photos if truth.get(n, {}).get("text")]  # a label nobody has filled in yet doesn't count
    notes = score_notes(out, truth, names)
    writer = {n: w for n, w in load_all(out / "notes" / "writer").items() if n in photos}
    main = best_patram(notes)
    checked = sum(truth[n]["checked"] for n in names)
    newest = max((o.get("when", "") for s in [*SYSTEMS, "writer"] for o in load_all(out / "notes" / s).values()), default="none yet")
    md = ["# SnapStudy evaluation results", "",
          f"Made by `python eval/run_eval.py --rescore` from the saved outputs. Newest output: {newest}.", "",
          f"- **Pages with a photo and a label:** {len(names)}" + ("" if len(names) >= TARGET else f" (the hackathon asks for at least {TARGET}, so this is not finished)"),
          f"- **Labels checked by a person:** {checked} of {len(names)}." + ("" if checked == len(names) else " Claude drafted the labels from the photos, and the ones not yet checked make these results provisional."), ""]
    if missing := sorted(set(photos) - set(names)):
        md += [f"- **Photos without a label (not scored):** {', '.join(missing)}", ""]

    md += ["## 1. Reading accuracy, Patram against Tesseract", ""]
    rows = []
    if main:
        both = [r["page"] for r in notes[main]["rows"]]
        for s in SYSTEMS:
            if s in notes:
                sub = notes[s]["rows"] if s != "tesseract" else [r for r in notes[s]["rows"] if r["page"] in both]  # same photos as Patram
                if not sub:
                    continue
                a = totals(sub)
                dl = sum(r.get("diagram_labels", 0) for r in sub)
                df = sum(r.get("diagram_found", 0) for r in sub)
                rows.append([SYSTEMS[s], a["pages"], pct(a["cer"]), pct(a["wer"]), pct(a["words_found"]), f"{a['facts_ok']} of {a['facts']} ({pct(a['facts_found'])})", f"{df} of {dl}" if dl else "n/a"])
            elif s != "patram_4bit_run1":
                rows.append([SYSTEMS[s], 0, *["not run yet"] * 5])
        md += [table(["Reader", "Pages", "Characters wrong (CER)", "Words wrong (WER)", "Words found, any order", "Key facts read exactly", "Diagram labels found"], rows), "",
               "Lower is better for the first two, higher for the rest. An error rate can pass 100% when a reader adds a lot of text that isn't there.", ""]
        if "tesseract" in notes:
            t = {r["page"]: r for r in notes["tesseract"]["rows"]}
            if len(t) > len(both):
                a = notes["tesseract"]["all"]
                md += [f"The Tesseract row uses the same {len(both)} photos as Patram. Over all {a['pages']} photos Tesseract's CER is {pct(a['cer'])}, its WER is {pct(a['wer'])}, and it read "
                       f"{a['facts_ok']} of {a['facts']} key facts exactly.", ""]
            m = {r["page"]: r for r in notes[main]["rows"]}
            pair = [n for n in both if n in t]
            wins = sum(m[n]["char_edits"] < t[n]["char_edits"] for n in pair)
            md += [f"{SYSTEMS[main]} made fewer character mistakes than Tesseract on **{wins} of {len(pair)}** pages.", ""]
        groups: dict[str, list] = {}
        for r in notes[main]["rows"]:
            groups.setdefault(subject(r["page"]), []).append(r)
        rows = []
        for g, sub in sorted(groups.items()):
            a = totals(sub)
            other = [t2 for t2 in notes.get("tesseract", {"rows": []})["rows"] if t2["page"] in {r["page"] for r in sub}]
            rows.append([g, a["pages"], pct(a["cer"]), pct(a["wer"]), f"{a['facts_ok']} of {a['facts']} ({pct(a['facts_found'])})", pct(totals(other)["cer"]) if other else "not run yet"])
        md += [f"**By subject**, for {SYSTEMS[main]}:", "", table(["Subject", "Pages", "CER", "WER", "Key facts read exactly", "Tesseract CER"], rows), ""]
    else:
        md += ["Not run yet.", ""]

    md += ["## 2. What quantisation does to accuracy", ""]
    quants = [s for s in ("patram_none", "patram_8bit", "patram_4bit") if s in notes]
    if len(quants) > 1:
        same = set.intersection(*[{r["page"] for r in notes[s]["rows"]} for s in quants])
        rows = []
        for s in quants:
            sub = [r for r in notes[s]["rows"] if r["page"] in same]
            a = totals(sub)
            rows.append([SYSTEMS[s], a["pages"], pct(a["cer"]), pct(a["wer"]), pct(a["facts_found"]), f"{st.mean([r['seconds'] for r in sub]):.1f} s" if sub else "n/a",
                         f"{max(notes[s]['outputs'][n].get('peak_gpu_gb', 0) for n in same) if same else 0} GB", ", ".join(sorted({notes[s]['outputs'][n].get('gpu', '?') for n in same}))])
        head = ["Patram's decoder", "Same pages", "CER", "WER", "Key facts", "Mean time", "Peak GPU memory", "GPU"]
        md += [table(head, rows), ""]
        rate = lambda r: r["char_edits"] / r["chars"]
        byp = {s: {r["page"]: r for r in notes[s]["rows"] if r["page"] in same} for s in quants}
        md += ["The middle page (median CER): " + ", ".join(f"{pct(st.median([rate(r) for r in byp[s].values()]))} for {SYSTEMS[s].split(', ')[-1]}" for s in quants) + ".", ""]
        stuck = {n: [s for s in quants if notes[s]["outputs"][n].get("tokens", 0) >= 2048] for n in sorted(same)}
        stuck = {n: s for n, s in stuck.items() if s}
        if stuck:
            md += ["**Pages where Patram got stuck repeating itself** and ran to the limit of 2,048 tokens: "
                   + "; ".join(f"{n} ({' and '.join(SYSTEMS[s].split(', ')[-1] for s in v)})" for n, v in stuck.items()) + ". One such page can move the whole average. Without them:", ""]
            rows = []
            for s in quants:
                sub = [r for n, r in byp[s].items() if n not in stuck]
                a = totals(sub)
                rows.append([SYSTEMS[s], a["pages"], pct(a["cer"]), pct(a["wer"]), pct(a["facts_found"]), f"{st.mean([r['seconds'] for r in sub]):.1f} s"])
            md += [table(head[:6], rows), ""]
    else:
        md += ["Not run yet. It needs the same pages read twice, in 4-bit and in 8-bit (or full 16-bit on a GPU with 20 GB or more).", ""]

    md += ["## 3. Speed and cost", ""]
    sp = speed(notes[main]["outputs"], writer) if main else None
    if sp:
        md += [f"GPU: **{', '.join(sp['gpu'])}**. Reader: {SYSTEMS[main]}." + (f" Most GPU memory Patram used: {sp['peak_gpu_gb']} GB." if sp["peak_gpu_gb"] else ""), ""]
        rows = [[k, v["pages"], f"{v['mean_s']:.1f} s", f"{v['median_s']:.1f} s", f"{v['max_s']:.1f} s", f"{v['pages_per_min']:.1f}", *[f"${c:.2f}" for c in v["usd_per_1000"]]]
                if (v := sp[k]) else [k, 0, *["not run yet"] * (4 + len(PRICES))] for k in ("text only", "text and diagrams", "whole study pack")]
        md += [table(["What was timed", "Pages", "Mean per page", "Median", "Slowest", "Pages per minute", *[f"Cost per 1,000 pages ({p['name']})" for p in PRICES]], rows), "",
               "One page at a time, no batching. Loading the models isn't counted. Cost = price per hour x mean seconds per page / 3,600 x 1,000, for a GPU that is kept busy.", ""]
        md += [f"- {p['name']}: ${p['usd_per_hour']} per hour, {p['note']}. Seen {p['seen']}: {p['source']}" for p in PRICES] + [""]
    else:
        md += ["Not run yet.", ""]

    md += ["## 4. Are the flashcards and quiz answers supported by the notes?", ""]
    source, packs = "", writer
    if not packs:
        packs = load_all(out / "notes" / "writer_saved_site")
        source = "These are the packs saved for the website: Qwen3 4B wrote them on a laptop from Patram's first run. The live pipeline on a GPU has not been run yet, so there is no writing time here."
    gr = grounding(packs, truth)
    if gr:
        md += [source, ""] if source else []
        rows = [[k, r["pages"], r["written"], f"{r['supported']} ({pct(r['supported'] / r['written'] if r['written'] else None)})", r["check"], r["dropped"],
                 f"{r['true_to_page']} of {r['with_label']} ({pct(r['true_to_page'] / r['with_label'] if r['with_label'] else None)})"] for k, r in gr.items()]
        md += [table(["", "Pages", "Written", "Supported by what Patram read", "Shown with \"check this\"", "Dropped, not shown", "Shown and true to the real page"], rows), "",
               "Supported means at least 70% of the answer's main words are in the text Patram read, and every number and formula matches. The last column repeats the "
               "word and number test against the correct label instead, so it also catches cards copied from a misreading. Questions thrown away for bad form are not counted.", ""]
    else:
        md += ["Not run yet.", ""]

    md += ["## 5. Does Patram admit when something isn't on the page?", ""]
    rows = [[SYSTEMS[s], len(v), f"{sum(v)} of {len(v)}"] for s in SYSTEMS if s in notes and (v := [r["abstained"] for r in notes[s]["rows"] if "abstained" in r])]
    md += [table(["Reader", "Pages", "Said it isn't there"], rows) if rows else "Not run yet.", "", f"Question on every page: \"{ABSTAIN}\" No page has the answer. Marked by looking for words such as null, none or not; read the saved answers to check.", ""]
    gave = [f"{n} ({', '.join(SYSTEMS[s].split(', ')[-1] for s in SYSTEMS if s in notes and any(r['page'] == n and r.get('abstained') is False for r in notes[s]['rows']))})"
            for n in names if any(r["page"] == n and r.get("abstained") is False for s in notes for r in notes[s]["rows"])]
    if gave:
        md += ["**Pages where it gave a name anyway:** " + "; ".join(gave) + ".", ""]

    md += ["## 6. Public benchmark: IAM handwritten lines", ""]
    iam = {}
    for s in SYSTEMS:
        got = load_all(out / "iam" / s)
        if got:
            iam[s] = totals([score_line(g["truth"], g["text"]) for g in got.values()])
    if iam:
        md += [table(["Reader", "Lines", "CER", "WER"], [[SYSTEMS[s], a["pages"], pct(a["cer"]), pct(a["wer"])] for s, a in iam.items()]), "",
               "Lines spread evenly over the test split of https://huggingface.co/datasets/Teklia/IAM-line. IAM is neat English handwriting cut into single lines, so it is easier in "
               "some ways than a tilted page of class notes, and it has no maths or diagrams. That is why our own pages are the main test. Punctuation is spaced the same way in both texts. Our text clean-up makes these numbers not directly comparable with published ones.", ""]
    else:
        md += ["Not run yet.", ""]

    if main:
        md += ["## 7. Every page", ""]
        t = {r["page"]: r for r in notes.get("tesseract", {"rows": []})["rows"]}
        rows = [[r["page"], r["label"], pct(r["char_edits"] / max(1, r["chars"])), pct(r["word_edits"] / max(1, r["words"])), f"{r['facts_found']} of {r['facts']}",
                 pct(t[r["page"]]["char_edits"] / max(1, t[r["page"]]["chars"])) if r["page"] in t else "not run yet", f"{r['seconds']:.1f} s"] for r in notes[main]["rows"]]
        md += [f"Patram here is: {SYSTEMS[main]}.", "", table(["Page", "Label", "Patram CER", "Patram WER", "Key facts", "Tesseract CER", "Patram time"], rows), ""]

    md += ["## How the text is compared", ""] + [f"{i}. {r}" for i, r in enumerate(CLEANUP_RULES, 1)] + ["", "The same clean-up is used for the label, for Patram and for Tesseract. The code is in `eval/scoring.py`.", ""]
    text = "\n".join(md)
    results.mkdir(parents=True, exist_ok=True)
    (results / "results.md").write_text(text, encoding="utf-8")
    strip = lambda v: {k: x for k, x in v.items() if k != "outputs"}
    (results / "results.json").write_text(json.dumps({"newest_output": newest, "pages": len(names), "labels_checked": checked, "prices": PRICES, "main_reader": main,
        "notes": {s: strip(v) for s, v in notes.items()}, "speed": sp, "grounding": gr, "iam": iam}, indent=1, ensure_ascii=False), encoding="utf-8")
    with (results / "per_page.csv").open("w", newline="", encoding="utf-8") as f:
        cols = ["system", "page", "label", "seconds", "chars", "char_edits", "words", "word_edits", "words_any", "words_found", "facts", "facts_found", "diagram_labels", "diagram_found", "abstained"]
        w = csv.DictWriter(f, cols)
        w.writeheader()
        for s, v in notes.items():
            w.writerows({"system": s, **r} for r in v["rows"])
    return text


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rescore", action="store_true", help="only recalculate the results from saved outputs (no GPU)")
    ap.add_argument("--stages", default="tesseract,read,write,benchmark", help="comma list of: tesseract, read, write, benchmark")
    ap.add_argument("--quant", default="4bit", choices=["4bit", "8bit", "none"], help="how Patram's decoder is loaded")
    ap.add_argument("--limit", type=int, help="only the first N pages")
    ap.add_argument("--iam", type=int, default=100, help="how many IAM benchmark lines to read (0 = none)")
    ap.add_argument("--out", type=Path, default=HERE / "outputs", help="where raw outputs are saved, e.g. a Google Drive folder")
    ap.add_argument("--results", type=Path, default=HERE / "results")
    ap.add_argument("--model", default=os.environ.get("PATRAM_MODEL", "bharatgenai/Patram1.5-7B"), help="Patram's name on Hugging Face, or its folder")
    ap.add_argument("--writer", default=os.environ.get("SNAPSTUDY_WRITER", "qwen3:4b-instruct"))
    ap.add_argument("--writer-url", default=os.environ.get("SNAPSTUDY_WRITER_URL", "http://localhost:11434"))
    a = ap.parse_args()
    import_earlier(a.out)
    if not a.rescore:
        stages = [s.strip() for s in a.stages.split(",") if s.strip()]
        if bad := set(stages) - {"tesseract", "read", "write", "benchmark"}:
            ap.error(f"unknown stage: {', '.join(sorted(bad))}")
        todo = dict(list(pages().items())[: a.limit])
        print(f"{len(todo)} pages. Outputs: {a.out}")
        patram = Patram(a.quant, a.model)
        if "tesseract" in stages:
            run_tesseract(todo, a.out)
        if "read" in stages:
            run_read(todo, a.out, patram)
        if "benchmark" in stages and a.iam:
            try:
                run_benchmark(a.iam, a.out, patram, stages)
            except ImportError:
                print("! The benchmark needs `pip install datasets`. Skipped.")
        patram.unload()
        if "write" in stages:
            run_write(todo, a.out, a.quant, a.writer, a.writer_url)
    print("\n" + report(a.out, a.results))
    print(f"Saved in {a.results}")


if __name__ == "__main__":
    main()
