# SnapStudy — evaluation & testing log

Running record for the write-up (Patram Innovision Hackathon by BharatGen, Track 4: Built for Bharat).
Deadline: 28 Dec 2026, 11:59 PM IST. Add an entry every time something is tested.

## The project
SnapStudy turns students' handwritten class notes, photos and PDFs into clean revision notes,
flashcards and quizzes. Patram 1.5 reads the pages; an open model generates study material.

## Model
- `bharatgenai/Patram1.5-7B` (SigLIP2 vision encoder + OLMo-3-7B decoder, 7.8B params, BF16, 32k context, Apache 2.0)
- Gated on Hugging Face; access granted 21 Dec 2026.

---

## 2026-12-21 — Day 1: feasibility test setup

**Question:** Can Patram 1.5 read real handwritten class notes well enough to build study material from them?

**Setup**
- Registered on HackerEarth (team size 1–4).
- Hugging Face access to Patram 1.5 granted.
- Test notebook: `patram_notes_test.ipynb`, imported into Kaggle.
- Hardware: Kaggle free tier, 2× NVIDIA Tesla T4 (16 GB each), model split across both GPUs.
- Software: transformers 4.57.6 (from the model card), platform's preinstalled PyTorch, greedy decoding.
- Note: Kaggle refused to start a GPU session on a brand-new account ("account too new" / "error starting
  the worker"). Fallback: Google Colab free T4 (16 GB) with Patram loaded in 4-bit NF4. Record which GPU +
  quantisation each run used (the notebook now writes both into results.csv).
- Issue found: quantising the *whole* model to 4-bit crashes in the vision encoder
  (`LayerNormKernelImpl not implemented for 'Byte'`). Fix: quantise only the OLMo decoder's attention/MLP
  layers; keep the SigLIP vision encoder and projector in 16-bit. (Worth a line in the write-up: mixed
  precision is how Patram fits on a free 16 GB GPU.)

**Test design** (10 pages of the student's own notes, mixed neat/messy, some with diagrams/formulas)

| Task | Prompt goal | What "good" looks like |
|---|---|---|
| transcribe | Official trained prompt: "Parse this document to Markdown." | Few misread words |
| terms | Key terms + definitions as JSON | Taken from the page, nothing invented |
| diagram | Describe diagrams and labels | Labels and arrows captured |
| abstain | "What is the teacher's name?" (not on page) | Says it isn't on the page |

Scoring: each answer scored by hand, 0 = wrong, 1 = partly right, 2 = right.
Go/no-go: transcription mostly right on ≥ 7 of 10 pages → build the app; otherwise fine-tune for handwriting.

**Smoke test (BharatGen's own sample, Colab T4, 4-bit decoder):** passed. On the sample electricity bill,
"give me ocr for this page" returned every field the official example lists (consumer name, consumer no.,
tariff category, bill period), with tables as HTML and the circular graphic described in `<img alt>`. So
mixed-precision 4-bit still reads printed documents correctly.

**Test set v1: 9 real pages** (`development/01_reading_test/test_pages/`), the student's own notebooks, photographed on a phone
and sent over WhatsApp (JPEG-compressed). Deliberately *not* cleaned up: pages are tilted, have coloured
page borders, background clutter (desk, hands, feet, food), shadows, and crossed-out words. This matches
how real students would actually use the app.

| # | File | Subject | Hard parts |
|---|---|---|---|
| 1 | 01_cs_compression_adc_unicode | Computer Science | Calculations, side annotations, crossed-out words, margin notes |
| 2 | 02_physics_radiation_equations | Physics | Nuclear equations with super/subscripts, absorption diagram |
| 3 | 03_cs_cpu_diagram | Computer Science | Box-and-arrow CPU diagram (CU, ALU, ACC, PC, MAR, MDR) |
| 4 | 04_maths_factor_theorem | Maths | Algebra working, simultaneous equations, ticks |
| 5 | 05_physics_stars_hubble | Physics | Star life-cycle chains, scientific notation, formula |
| 6 | 06_history_vietnam_timeline | History | Dense date → event list, proper names (Ngo Dinh Diem, Tonkin) |
| 7 | 07_cs_packet_encryption | Computer Science | Strongly tilted, packet diagram, ticked table |
| 8 | 08_english_summary_writers_effect | English | Exam technique notes, mark allocations in brackets |
| 9 | 09_cs_input_output_sensors | Computer Science | Two-column lists, page curve, slight skew |

**First observations (pages 1–2, checked by eye against the photos; formal 0–2 scores still to do)**

- **Handwriting transcription is strong.** Page 1 (dense CS answers, margin notes, crossed-out words) came
  back almost word-for-word, with the maths in LaTeX (`$2^{16}$`, `\frac{327680}{1024}`). It even worked the
  margin note "using a fixed number of bits known as the sample resolution" into the right sentence.
  Page 2 got the nuclear equations right with super/subscripts (`$^A_Z X \rightarrow ^{A}_{Z+1} X + ^0_{-1}\beta$`)
  and described the paper/aluminium/lead absorption diagram as a `[Figure: ...]`.
- **Small transcription errors:** "at SET time intervals" → "at given time intervals"; a crossed-out word
  ("sound") was kept; "Neutron → proton + electron" became "=" (arrow lost); "filesize of the logo" read
  as "of the image" (check against photo). Page 2's two-column layout (alpha | beta) was flattened into one list.
- **Key-term extraction straight from the image is weak.** Some useful pairs (ADC, Unicode, ASCII), but also
  junk ("sample resolution" → "known as"), duplicates ("8 bits" twice), and equations lost their
  sub/superscripts. → **Design decision:** don't ask Patram for flashcards directly. Pipeline =
  Patram transcribes to Markdown (its strength) → an open text model makes flashcards/quizzes from that Markdown.
- **Diagram question:** correctly said page 1 has no diagram (but added a made-up "JPEG" detail).
- **Abstention:** asked for the teacher's name (not on the page), it answered `null` instead of inventing a
  name. Good: no hallucination. Format is odd, so the app should treat `null` as "not found".
- **Speed (Colab T4, 4-bit decoder):** transcribe 17–21 s/page; terms 12–14 s; diagram 10 s; abstain 3 s.
  About 3 pages/min for transcription alone.

**Observations, pages 3–6 (checked by eye against the photos)**

- **p3 CPU diagram:** transcription got all the text and the 11-item input-device list in order, but
  collapsed the diagram into one `[Figure: ...]` line that drops CIR, ACC and Output Devices. The
  separate *diagram* prompt recovered **all 11 labels** (CPU, CU, CIR, ALU, ACC, PC, MAR, MDR, Input, Output,
  RAM). But it **expanded CIR as "Control Instruction Register"**, which is wrong (it is the Current Instruction
  Register) and not on the page. It also got one arrow direction wrong. → Patram adds outside knowledge
  when describing, and sometimes gets it wrong.
- **p4 maths (weakest page):** transcription **added an exponent that isn't there**: `x^3 - 3x - 2` became
  `x^3 - 3x^2 - 2`, which makes the worked check mathematically wrong. Also `(x-5)(x+2)` was misread as
  `6x - 5(x+2)`, and `25a` as `2sa`. The *terms* output was **invalid JSON** (second item has no
  "definition" key) with a typo ("xc - c").
- **p5 stars/Hubble:** near-perfect, including `H_0 = 2.2 \times 10^{-18} s^{-1}` and the fraction. The student's
  v was read as U (ambiguous handwriting). Terms were clean and useful.
- **p6 history timeline:** near-perfect. 19 dated lines in the original order (including the student's
  own out-of-order 1969/1968 lines), and names right (Ngo Dinh Diem, Tonkin Gulf, Rolling Thunder, My Lai).
  "Ia Drang" came out as "La Drenq" (the handwriting is ambiguous there).
- **Abstention: 5/5 pages, no invented teacher's name.** p1, p2 and p5 answered `null`; p3 and p4 gave a
  full explanation ("the only header field is DATE ... no signature or name").

**Design decisions so far**
1. Transcription (official Markdown prompt) is the backbone. It is strongest on prose, lists and timelines,
   and weakest on multi-line algebra.
2. If a transcription contains `[Figure: ...]`, also run the diagram prompt. That recovers the labels.
3. **Grounding check (trust layer):** every flashcard/quiz fact must be traceable to the transcription text.
   Patram's own expansions (CIR, "JPEG") can be wrong.
4. Validate/repair JSON from the model, and never trust it unparsed.
5. Maths pages need a "check this" flag for the student (exponents/coefficients can be misread).

**Observations, pages 7–9**

- **p7 (most tilted photo):** the top paragraph came out with its **line order scrambled**, and "2^7 (128)"
  became "2^(128)". So steep tilt breaks reading order. The packet diagram and the b) answer were near-perfect.
  **The terms prompt got stuck in a repetition loop**: `{"term": "Unicode", "definition": "enough possible
  languages"}` repeated until it hit the 2,048-token cap, which took **147 s**.
- **p8 English:** the structure was perfect, but the **mark allocations were misread as letters**: [15] → [IS],
  [5] → [S], [10] → [IO]. That matters for exam-technique notes. Terms were junk (it paired adjacent lines).
- **p9 lists:** excellent. Three long lists (12 input devices, 9 output, 13 sensors), all correct and in order,
  with one tiny slip ("Level" → "Levels").

**Results: run 1** (Colab Tesla T4, decoder 4-bit NF4, vision encoder fp16, greedy)
Files: `development/01_reading_test/results/2026-12-21_colab_t4_4bit_raw.csv`, `development/01_reading_test/results/2026-12-21_colab_t4_4bit_scored.csv`
Scores are **provisional**: Claude compared each answer by eye with the photos. The student should confirm them.

| Task | Score | % | Mean time | Max time |
|---|---|---|---|---|
| transcribe | 14 / 18 | 78% | 18.2 s | 29.6 s |
| terms (direct from image) | 10 / 18 | 56% | 27.9 s | 147.0 s (loop) |
| diagram | 16 / 18 | 89% | 18.2 s | 37.6 s |
| abstain | 18 / 18 | 100% | 5.8 s | 9.1 s |

- Transcription: 5 of 9 pages near-perfect (score 2), and 4 usable with errors (score 1). None was unusable.
- Speed: **3.3 pages/min** for transcription alone on a free T4. The full 9-page, 4-task run took 10.5 min.
- Failure types: (1) maths symbols/exponents invented or misread (p4); (2) numbers read as letters (p8);
  (3) steep tilt scrambles line order (p7); (4) diagrams collapsed in plain transcription (p3);
  (5) the model's own "expansions" can be wrong (CIR); (6) repetition loop in free-form JSON (p7).
- **Decision: GO.** Patram reads real, badly photographed student handwriting well enough to build on.
  Fixes go into the pipeline:
  - **straighten/crop the photo** before reading (for failure 3);
  - **repetition guard**: `repetition_penalty` plus a token cap, and drop looping outputs (for failure 6);
  - generate flashcards from the **transcription with a text model**, not from the image (for the weak terms score);
  - **grounding check**: each flashcard must match the transcription text (for failure 5);
  - flag maths/number-heavy pages for the student to check (for failures 1 and 2).

---

## 2026-12-28: evaluation script, baseline and first error rates

**What changed**
- `eval/run_eval.py` runs the whole evaluation and prints the results. `--rescore` recalculates them from the saved outputs with no GPU.
- `eval/labels/` holds the correct text of each page. For the first 9 pages, Claude drafted it from the photos alone, in a separate
  session that never opened Patram's answers. That session had been told about four of Patram's known mistakes (the x^3 - 3x - 2 line, [15],
  CIR, and scrambled lines), so it was not fully blind. **All 9 labels are unchecked** until the student has compared them with the photos.
- Each label also lists 11 or 12 key facts a student would revise. A fact counts only when it is read exactly.
- The 0-to-2 scores of 21 Dec are still Claude's, and still not confirmed by the student.

**Results on the 9 pages, from the readings saved on 21 Dec** (Colab T4, decoder in 4-bit, photos not straightened)

| Reader | CER | WER | Words found, any order | Key facts exact | Diagram labels |
|---|---|---|---|---|---|
| Patram 1.5 | 10.9% | 16.9% | 92.5% | 89 of 105 | 22 of 24 |
| Tesseract 5.3.4 (`-l eng --psm 3`, straightened photos) | 66.1% | 105.0% | 13.0% | 2 of 105 | 0 of 24 |

**What the mistakes look like**
- **p2 and p7 are the worst pages (about 1 character in 4).** On both, Patram read most words correctly but in the wrong order: two columns
  were mixed on p2, and a tilted paragraph was scrambled on p7. An error rate punishes that heavily.
- **Small signs change the meaning.** "Charge of -1" became "Charge of 1-", and "Neutron -> proton + electron" became "Neutron = proton + electron".
- **It corrects the student's spelling.** "thereom" became "theorem" and "Excercise" became "Exercise". That helps a student, but it counts as a mistake here.
- **p4, maths:** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`, `(x - 5)(x + 2)` as `6x - 5(x + 2)`, and `25a` as `2sa`.
- **p8:** all three mark allocations were read as letters: [15] as [IS], [5] as [S], [10] as [IO].

**Flashcards and quiz answers** (the packs saved for the website, written by Qwen3 4B from the 21 Dec readings)
- 61 of 70 flashcards and 28 of 30 quiz answers were supported by what Patram read. The app showed 7 and 1 more with "check this", and dropped 2 and 1.
- Against the correct text instead of Patram's, 62 of the 68 shown flashcards and 27 of the 29 shown answers hold up. Most of the
  others are fair answers in different words. One is a real gap in our check: a card spells out PC, MAR and MDR in full, which the
  student never wrote. Patram added the long names when it described the drawing, so the check found them and passed the card.

**Cost** (18.2 s a page, reading the text only): $1.77 per 1,000 pages for a T4 alone at Google Cloud's on-demand price of $0.35 an hour, or
$2.66 for an AWS g4dn.xlarge at $0.526 an hour. Prices were read on 28 and 27 Dec 2026. Links are in `eval/results/results.md`.

**Later the same day: 26 new pages**
- The student took 30 new photos of their own notes. Four showed pages already in the test (02, 05, 06 and 08), so 26 were added as pages 10 to 35:
  English 9, Geography 9, Maths 4, History 2, Physics 1 and Computer Science 1. The test now has 35 pages.
- The photos had no location data. Two were turned upright. None has a labelled drawing.
- Claude drafted the correct text from the photos alone. **None of the 35 labels has been checked by a person.** `eval/labels/README.md` lists the words that
  were hard to read.
- Tesseract on all 35 pages: CER 65.2%, WER 106.3%, and 6 of 398 key facts exact. Patram has not read the new pages yet.
- The text clean-up was widened before Patram read any of them, so that integrals, degrees, powers and list numbers written in two ways count as the same. On the first 9
  pages this changed one page's CER, from 27.2% to 27.5%. The totals did not change.

**Not run yet**
- Patram on the 26 new pages.
- Live Patram and the writer together on one GPU, and so the time for a whole study pack.
- 8-bit against 4-bit (Track 4 asks what quantisation does to accuracy).
- The public benchmark (100 lines from the IAM handwriting test set).
- Straightened photos read by Patram. The 21 Dec run did not straighten them.

---

## 2026-12-28, afternoon: all 35 pages on a Colab T4

**What ran.** The notebook on a free Colab T4: Patram in 4-bit and in 8-bit, Tesseract, Qwen3 4B as the writer, and 100 lines of IAM. The first try used an old
copy with only 9 pages, so the other 26 were added in a second run. Finished pages were kept. In the first try, page 02 ran out of GPU memory in 8-bit, because
the writer was still loaded. It was read again after the writer was stopped, and the notebook now does that by itself. Raw answers are in `eval/outputs/`.

| 35 pages, labels unchecked | CER | WER | Words found, any order | Key facts exact | Diagram labels | Read time |
|---|---|---|---|---|---|---|
| Patram, 4-bit | 13.4% | 18.4% | 94.2% | 340 of 398 | 21 of 24 | 19.1 s |
| Patram, 8-bit | 19.9% | 42.0% | 93.9% | 338 of 398 | 23 of 24 | 41.2 s |
| Tesseract | 64.7% | 105.6% | 10.9% | 3 of 398 | 0 of 24 | |

IAM, 100 lines: Patram in 4-bit 2.9% CER and 7.6% WER, Tesseract 46.2% and 86.6%.

**4-bit against 8-bit: no clear difference in accuracy**
- The middle page has a CER of 7.4% in both. 4-bit was better on 11 pages, 8-bit on 8, and 16 were equal.
- One page moves the 8-bit average. On page 33, 8-bit repeated a binary sum up to the 2,048-token limit and scored 276% on its own. Without pages 02 and 33, where
  a model got stuck, it is 12.8% for 4-bit and 13.2% for 8-bit.
- 8-bit took about twice as long and used 11.7 GB of GPU memory against 8.9 GB.

**What went wrong**
- **Getting stuck.** Page 33 (binary sums) in both, and page 02 in 8-bit (`\quad` over and over). In 4-bit the check caught it, but the page took 150 s, and the
  last part, on overflow errors, was never read. In 8-bit the check missed both, because it only looked for one line repeated. It now also cuts
  repeated groups of lines and repeated pieces inside a line. **The scores above are from before this fix.**
- **Order, not words.** Page 23 has a CER of 50.7% with 12 of 12 key facts and every word found. It has four lists in two columns. The label goes down each side in
  turn, and Patram took the top two lists first. A student could read it either way, so this is as much a limit of our score as a mistake. Page 29 (37.7%) is the same.
- **Crossed-out words.** On page 19, Patram wrote out two lines that the student had crossed out. The label leaves them out.
- **The next page.** On page 22, Patram also read the edge of the facing page, which is in the photo. The label leaves it out, so it counts as a mistake.
- **Spelling.** Several of the 58 missed facts are the student's spelling put right, such as "eliptical", "aquifiers" and "repetive".
- **A made-up answer.** Asked for the teacher's name, Patram gave "Namami" on page 29. That is a river project. The other 34 pages were right.
- **A wrong sum got past the check.** Page 25 says 170,000 / 5,000,000 x 1000. Patram read "170,000 x 1000" and "$1,000,000" on two lines. The writer joined them
  into a card, and the check passed it, because every number is in Patram's text.

**Flashcards and quiz answers**
- 199 of 243 flashcards and 93 of 109 quiz answers were supported by what Patram read. 29 and 12 were shown with "check this", and 15 and 4 were dropped.
- Against the label instead, 183 of the 228 cards shown and 85 of the 105 answers shown hold up.
- The new pages are harder than the first nine: 63 of 70 cards were supported on pages 1 to 9, and 136 of 173 on pages 10 to 35.
- Four maths pages have no quiz questions, and page 21 has no flashcards.

**Speed and cost.** 19.1 s to read a page and 36.9 s for a whole pack, timed one after the other on the same T4. That is $1.86 and $3.59 for 1,000 pages at Google Cloud's price for
the GPU alone, or $2.80 and $5.39 on AWS.

**Straightening.** The first 9 pages scored 11.2% straightened and 10.9% without. It made no clear difference on these pages.

**Not run:** full 16-bit Patram, which needs a bigger GPU, and feedback from other students.

---

## Open questions / things to measure later
- Feedback from real students (adds weight in judging).
- Handwriting in Indian languages. Patram's model card lists English and mixed English pages.
