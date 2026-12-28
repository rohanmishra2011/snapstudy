"""The evaluation: text clean-up, scores, resuming a stopped run, and results without a GPU. No models are needed."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "eval"), str(ROOT / "backend")]
import run_eval  # noqa: E402
from scoring import abstained, edits, found, plain, read_label, score_page, totals  # noqa: E402


def test_same_maths_written_two_ways_is_equal():
    assert plain(r"$\frac{327680}{1024} = 320$ KiB") == plain("(327680)/(1024) = 320 KiB")
    assert plain(r"$$^A_Z X \rightarrow ^{A-4}_{Z-4} X + ^4_2 \alpha$$") == plain("^A_Z X -> ^A-4_Z-4 X + ^4_2 α")
    assert plain(r"$H_0 = 2.2 \times 10^{-18} \ s^{-1}$") == plain("H_0 = 2.2 x 10^-18 s^-1")


def test_integrals_degrees_and_powers_written_two_ways_are_equal():
    assert plain(r"$\int x^n \, dx = \frac{x^{n+1}}{n+1} + c$") == plain("∫x^n dx = (x^(n+1))/(n+1) + c")
    assert plain(r"\[ \int \sec^2(ax+b) \, dx = \frac{1}{\frac{d(ax+b)}{dx}} (\sec^2(ax+b)) + c \]") == plain("∫sec^2(ax+b) dx = (1)/((d(ax+b))/(dx)) (sec^2(ax+b)) + c")
    assert plain(r"$15 = \pm 1, \pm 3$, $5^\circ \rightarrow 30^\circ$, $27^\circ C$") == plain("15 = ±1, ±3, 5° -> 30°, 27°C")
    assert plain("5.8 × 10¹⁰, x³ + ½, 220 km²") == plain("5.8 x 10^10, x^3 + (1)/(2), 220 km^2")
    assert plain("1) one\n2) two") == plain("1. one\n2. two")
    assert plain("x^3 + 1") != plain("x^2 + 1") and plain("27°C") != plain("21°C") and plain("∫x dx") != plain("x dx")


def test_layout_marks_do_not_count():
    assert plain("```markdown\nDATE __/__/__\n\n## Summary\n- **Fast** electrons\n[Figure: a box]\n```") == "summary fast electrons"


def test_real_mistakes_still_count():
    assert plain("$x^3 - 3x^2 - 2$") != plain("x^3 - 3x - 2")
    assert plain("[IS]") != plain("[15]")
    assert plain("Charge of -1") != plain("Charge of 1-")
    assert plain("-1 + 3") == "-1+3"  # a minus sign is not a bullet


def test_edits_and_rates():
    assert edits("kitten", "sitting") == 3
    a = score_page("one two three", "one too three", ["two", "three"])
    assert (a["char_edits"], a["word_edits"], a["words_found"], a["facts_found"]) == (1, 1, 2, 1)
    b = score_page("ab", "", [])
    assert totals([a, b])["cer"] == pytest.approx(3 / 15)  # all mistakes over all characters, not a mean of means


def test_facts_must_match_exactly():
    assert found(["2^7 (128)", "Source IP"], "about $2^7$ (128) things\nSource  IP") == [True, True]
    assert found(["2^7 (128)"], "2^(128)") == [False]


def test_iam_punctuation_spacing_does_not_count():
    r = run_eval.score_line('" Bella Marie " ( Parlophone ) , a lively song .', '"Bella Marie" (Parlophone), a lively song.')
    assert r["char_edits"] == r["word_edits"] == 0
    assert run_eval.score_line("a lively song .", "a lovely song.")["word_edits"] == 1


def test_abstaining():
    assert abstained("null") and abstained("The page does not show a teacher's name.")
    assert not abstained("Mrs Sharma")


def test_label_file():
    l = read_label("status: unchecked\n--- text\na\nb\n--- facts\na\n--- diagram labels\n")
    assert (l["checked"], l["text"], l["facts"], l["diagram labels"]) == (False, "a\nb", ["a"], [])
    assert read_label("status: checked by Rohan\n--- text\na")["checked"]


def test_every_label_has_its_photo_and_exact_facts():
    photos = run_eval.pages()
    for name, l in run_eval.labels().items():
        assert name in photos, name
        assert all(found(l["facts"], l["text"])), name


class FakeReader:
    info = {"gpu": "test", "quant": "4bit", "dtype": "x"}
    calls = 0

    def _a(self, text):
        from snapstudy.reader import Answer
        return Answer(text, 2.0, 5)

    def transcribe(self, img):
        FakeReader.calls += 1
        if FakeReader.calls == 2:
            raise RuntimeError("out of memory")
        return self._a("Opcode: The operation to carry out\n[Figure: a CPU]")

    def describe_diagram(self, img):
        return self._a("CPU, ALU, RAM")

    def ask(self, prompt, img, max_new_tokens=0):
        return self._a("null")


class FakePatram(run_eval.Patram):
    reader = FakeReader()

    def facts(self):
        return {**FakeReader.info, "peak_gpu_gb": 1.0}


def test_a_stopped_run_carries_on_and_scores_without_a_gpu(tmp_path, capsys):
    pytest.importorskip("cv2")
    todo = dict(list(run_eval.pages().items())[2:4])
    out = tmp_path / "out"
    FakeReader.calls = 0
    p = FakePatram("4bit", "x")
    run_eval.run_read(todo, out, p)          # the second page fails
    assert len(run_eval.load_all(out / "notes" / "patram_4bit")) == 1
    run_eval.run_read(todo, out, p)          # only the failed page is read again
    assert FakeReader.calls == 3
    assert not list(out.rglob("*.part"))
    md = run_eval.report(out, tmp_path / "res")
    assert "not run yet" in md and "provisional" in md
    r = json.loads((tmp_path / "res" / "results.json").read_text())
    assert r["speed"]["text only"]["mean_s"] == 2.0
    assert r["speed"]["text only"]["usd_per_1000"][0] == pytest.approx(0.35 * 2 / 3600 * 1000)
    assert r["speed"]["whole study pack"] is None  # nothing was written, so nothing is claimed


def test_saved_first_run_gives_the_same_timing_as_the_log(tmp_path):
    run_eval.import_earlier(tmp_path)
    got = run_eval.load_all(tmp_path / "notes" / "patram_4bit_run1")
    assert len(got) == 9
    assert round(sum(g["seconds"] for g in got.values()) / 9, 1) == 18.2


def test_photos_lose_location_and_turn_upright(tmp_path, monkeypatch):
    import prepare_photos as pp
    from PIL import Image

    (tmp_path / "pages").mkdir(), (tmp_path / "labels").mkdir()
    im, ex = Image.new("RGB", (400, 300), "white"), Image.Exif()
    ex[274] = 6                       # the phone was held on its side
    ex.get_ifd(0x8825)[1] = "N"       # a GPS entry
    im.save(tmp_path / "pages" / "Physics Waves.JPG", exif=ex)
    monkeypatch.setattr(pp, "PAGES", tmp_path / "pages")
    monkeypatch.setattr(pp, "LABELS", tmp_path / "labels")
    pp.main()
    out = tmp_path / "pages" / "10_physics_waves.jpg"
    with Image.open(out) as done:
        assert done.size == (300, 400) and not dict(done.getexif())
    assert (tmp_path / "labels" / "10_physics_waves.txt").exists() and len(list((tmp_path / "pages").iterdir())) == 1
    pp.main()                         # running it twice changes nothing
    assert [f.name for f in (tmp_path / "pages").iterdir()] == ["10_physics_waves.jpg"]


def test_tesseract_is_compared_on_the_same_photos_as_patram(tmp_path):
    text = run_eval.report(ROOT / "eval" / "outputs", tmp_path)
    head = text[: text.index("**By subject**")]
    done = {line.split("|")[2].strip() for line in head.splitlines() if line.startswith("| Patram") and "| not run yet |" not in line}
    base = next(line.split("|")[2].strip() for line in head.splitlines() if line.startswith("| Tesseract"))
    assert base in done
    assert run_eval.subject("04_maths_factor_theorem") == "Maths"


def test_a_blank_label_is_not_scored(tmp_path, monkeypatch):
    (tmp_path / "labels").mkdir()
    for n, text in (("01_a", "one two"), ("02_b", "")):
        (tmp_path / "labels" / f"{n}.txt").write_text(f"status: unchecked\n--- text\n{text}\n--- facts\n--- diagram labels\n")
        run_eval.save(tmp_path / "out" / "notes" / "tesseract" / f"{n}.json", {"page": n, "text": "one two", "seconds": 1.0})
        run_eval.save(tmp_path / "out" / "notes" / "patram_4bit" / f"{n}.json", {"page": n, "text": "one two", "seconds": 1.0})
    monkeypatch.setattr(run_eval, "LABELS", tmp_path / "labels")
    monkeypatch.setattr(run_eval, "pages", lambda: {"01_a": None, "02_b": None})
    md = run_eval.report(tmp_path / "out", tmp_path / "res")
    assert "a photo and a label:** 1" in md and "(not scored):** 02_b" in md
