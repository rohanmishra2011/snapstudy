"""Checks on the writer's output. No model needed: run `pytest` from the project root."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from snapstudy.grounding import support
from snapstudy.writer import also_right, check_drawing, check_notes, fix_latex, left_out, timeline, written_sequences

NOTES = "1965 → La Drenq Valley\n1965 → 1972 → US bombing\nOpcode: The operation to carry out\nPC — Program Counter.\n$$H = \\frac{U}{d}$$\n$\\approx 0.021 m/s$"


def test_invented_explanations_are_cut():
    out, _ = check_notes("- **1965 → La Drenq Valley**: US bombing campaign targets La Drenq Valley\n"
                         "- **PC**: Program Counter – holds address of next instruction\n- **Opcode**: The operation to carry out", NOTES)
    assert "targets" not in out and "holds" not in out
    assert "Program Counter" in out and "The operation to carry out" in out


def test_formulas_must_match():
    out, _ = check_notes("- **Speed**: $\\approx 0.021 \\text{ m/s}$\n- **Formula**: $H = \\frac{U}{2d}$", NOTES)
    speed, formula = out.splitlines()
    assert "{{check}}" not in speed and "{{check}}" in formula


def test_unsupported_section_goes():
    out, report = check_notes("### Sea\n- Whales sing beautiful songs", NOTES)
    assert out == "" and report["dropped"] == 1


def test_table_row_with_an_unknown_number_goes():
    out, _ = check_notes("| Date | Event |\n|---|---|\n| August 1964 | La Drenq Valley |\n| 1965 | La Drenq Valley |", NOTES)
    assert "1964" not in out and "| 1965 |" in out


def test_missing_lines_come_back():
    assert left_out("- Opcode: The operation to carry out", "Opcode: The operation to carry out\nSource IP\nQ1)") == ["Source IP"]


def test_timeline_keeps_the_students_dates():
    t = timeline("1954 → French leave again\n1963 November → Diem overthrown\nearly 1968 → Tet Offensive\n1965 → 1972 → US bombing")
    assert "| 1954 | French leave again |" in t and "| 1963 November | Diem overthrown |" in t and "| 1965 to 1972 | US bombing |" in t
    assert timeline("Opcode: a\nOperand: b\n1954 → c") == ""


def test_sequences_are_drawn_as_written():
    d, = written_sequences("High mass star\nNebula → protostar → redsupergiant → supernova")
    assert d["title"] == "High mass star" and [a["to"] for a in d["arrows"]] == ["protostar", "redsupergiant", "supernova"]


def test_only_stated_arrows_are_drawn():
    src = ("- At the top inside the CPU box: **ALU** and **CU**\n- an arrow points from **Input Devices** to the CPU.\n"
           "- an arrow points from the CPU to **RAM**.\nfetched (via PC), MAR")
    arrows = [{"from": a, "to": b, "label": ""} for a, b in [("Input Devices", "CPU"), ("CPU", "RAM"), ("PC", "MAR")]]
    d = check_drawing({"title": "t", "arrows": arrows, "groups": []}, src)
    assert [(a["from"], a["to"]) for a in d["arrows"]] == [("Input Devices", "CPU"), ("CPU", "RAM")]
    assert d["groups"] == [{"name": "CPU", "boxes": ["ALU", "CU"]}]


def test_latex_damaged_by_json_is_repaired():
    assert fix_latex("$\frac{1}{2}$") == "$\\frac{1}{2}$" and fix_latex("^4_2\text{He}") == "$^4_2\\text{He}$"


def test_hindi_notes_are_not_thrown_out():
    assert support("प्रकाश संश्लेषण पौधों में होता है", "प्रकाश संश्लेषण हरे पौधों में होता है") > 0.7


def test_a_question_with_two_right_answers_is_caught():
    text = "1954 \u2192 French leave again\n1954 \u2192 peace conference\n1955 \u2192 Ngo Dinh Diem"
    assert also_right("What event happened in 1954?", "1954 \u2192 French leave again", text)
    assert not also_right("What event happened in 1954?", "1955 \u2192 Ngo Dinh Diem", text)


def test_a_labelled_sequence_is_named_by_its_label():
    d = written_sequences("- High mass star: Nebula \u2192 protostar \u2192 stable star \u2192 supernova")[0]
    assert d["title"] == "High mass star" and d["arrows"][0]["from"] == "Nebula"


def test_new_cards_come_from_the_corrected_notes():
    from snapstudy.generator import HeuristicGenerator
    from snapstudy.pipeline import StudyPipeline
    out = StudyPipeline(None, HeuristicGenerator()).remake("- **CIR**: Current Instruction Register\n- **PC**: Program Counter")
    assert any("Current" in c["back"] for c in out["flashcards"]) and "notes" not in out
