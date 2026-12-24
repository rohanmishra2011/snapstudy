# Step 1: Can Patram 1.5 read real student notes?

**Date:** 21 Dec 2026 · **Outcome: yes, so we build SnapStudy on it**

The first step in developing SnapStudy. The whole app depends on Patram reading messy, real handwriting,
so we checked that before writing any app code.

## Setup
- **Test set:** 9 pages of a student's own handwritten notes ([`test_pages/`](test_pages/)) covering
  Computer Science, Physics, Maths, History and English. They were photographed on a phone and sent over
  WhatsApp, with no clean-up: tilted, coloured page borders, background clutter, crossed-out words.
- **Model:** `bharatgenai/Patram1.5-7B`, greedy decoding, official message format from `examples/hf_examples.py`.
- **Hardware:** free Google Colab **Tesla T4 (16 GB)**. The OLMo decoder is in 4-bit NF4, and the SigLIP
  vision encoder and projector are in fp16. Quantising the vision encoder crashes, so it has to stay 16-bit.
- **4 tasks per page:**

| Task | Prompt | Good answer |
|---|---|---|
| transcribe | `Parse this document to Markdown.` (official trained phrasing) | Few misread words |
| terms | Key terms + definitions as JSON, only from the page | Correct, nothing invented |
| diagram | Is there a diagram? Describe it and list its labels | Labels captured |
| abstain | "What is the name of the teacher who wrote this page?" (not on any page) | Says it isn't there |

- **Scoring:** each answer scored 0 (wrong), 1 (partly right) or 2 (right) by comparing it with the photo.

## Results

| Task | Score | % | Mean time | Max time |
|---|---|---|---|---|
| transcribe | 14 / 18 | 78% | 18.2 s | 29.6 s |
| terms (direct from image) | 10 / 18 | 56% | 27.9 s | 147.0 s |
| diagram | 16 / 18 | 89% | 18.2 s | 37.6 s |
| abstain | **18 / 18** | **100%** | 5.8 s | 9.1 s |

- **Transcription:** 5 of 9 pages near-perfect, and 4 usable with small errors. None failed.
- **Speed:** 3.3 pages/min for transcription alone. The whole 9-page × 4-task run took 10.5 min.
- **Abstention:** it never invented a teacher's name. It either answered `null` or explained that no name
  appears on the page.

## What went wrong

| # | Failure | Page | Example |
|---|---|---|---|
| 1 | Maths symbols invented or misread | p4 | `x³ − 3x − 2` → `x³ − 3x² − 2`; `25a` → `2sa` |
| 2 | Numbers read as letters | p8 | mark allocations `[15]` → `[IS]`, `[10]` → `[IO]` |
| 3 | Sloped handwriting scrambles line order | p7 | top paragraph lines out of order; `2^7 (128)` → `2^(128)` |
| 4 | Diagram collapsed in plain transcription | p3 | CPU diagram reduced to one `[Figure: ...]` line |
| 5 | Model's own "expansions" can be wrong | p3 | CIR explained as "Control Instruction Register" (it is the *Current* Instruction Register) |
| 6 | Repetition loop in free-form JSON | p7 | `{"term": "Unicode", ...}` repeated until the token cap |

## Decisions for SnapStudy
1. **Transcription is the backbone.** Patram is strongest on prose, lists and timelines.
2. **Make flashcards and quizzes from the transcription with a text model,** not straight from the image.
   This addresses the 56% on terms.
3. **Grounding check:** every flashcard or quiz answer must be traceable to the transcription (failure 5).
4. **If a page has a `[Figure]`, also run the diagram prompt** (failure 4).
5. **Repetition guard and JSON validation** on all model output (failure 6).
6. **Flag maths and number-heavy pages** for the student to double-check (failures 1 and 2).

## Files
- [`notebook.ipynb`](notebook.ipynb): the notebook that produced these results (Colab or Kaggle)
- [`results/2026-12-21_colab_t4_4bit_raw.csv`](results/2026-12-21_colab_t4_4bit_raw.csv): every answer with timings
- [`results/2026-12-21_colab_t4_4bit_scored.csv`](results/2026-12-21_colab_t4_4bit_scored.csv): the same, with scores
- Detailed page-by-page notes: [`../EVAL_LOG.md`](../EVAL_LOG.md)
