"""Repeats that Patram really made on a T4 on 28 December 2026, and ordinary notes that must be left alone."""
from snapstudy.guards import detect_loop


def test_a_repeated_piece_inside_one_line_is_cut():
    text, looped = detect_loop("Alpha radiation\n$$ A = 4 " + "\\quad " * 400 + "\\")
    assert looped and text == "Alpha radiation\n$$ A = 4 \\quad"


def test_a_repeated_group_of_lines_is_cut_even_when_the_last_copy_is_unfinished():
    block = "```\n  1 0 0 1\n  0 1 0 0\n  -----\n  1 1 0 1\n```\n\n"
    text, looped = detect_loop("Uses of Hexadecimal\n\n" + block * 60 + "```\n  1 0 0 1\n  0 1")
    assert looped and text.strip() == "Uses of Hexadecimal\n\n" + block.strip()


def test_ordinary_notes_are_left_alone():
    notes = "Name ____ ____ ____\n| a | b |\n|---|---|\n| 0 | 0 |\n| 0 | 1 |\n| 1 | 0 |\n1 0 0 1\n0 1 0 0\n\n1 0 0 1\n0 1 0 0\n\nvery very very big"
    assert detect_loop(notes) == (notes, False)
