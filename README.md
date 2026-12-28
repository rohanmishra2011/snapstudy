# SnapStudy

**One photo of your handwritten class notes becomes revision notes, flashcards and a quiz.**

**Patram 1.5**, BharatGen's open document model, reads the page. A small open model writes the study pack, and code checks it against what Patram read.
This is an entry for the Patram Innovision Hackathon by BharatGen, Track 4: *Built for Bharat*.

**[Open the website](https://snapstudy-self.vercel.app)** · **[Run Patram live in Colab](https://colab.research.google.com/github/rohanmishra2011/snapstudy/blob/main/colab/snapstudy_colab.ipynb)** ·
[Full results](eval/results/results.md) · [Two-page write-up](docs/WRITEUP.pdf)

![A photo of handwritten notes on a CPU, the start of what Patram read from it, and a flashcard and a quiz question made from that](docs/images/photo-to-flashcards.png)

*A real page, with Patram's real output. Only the start of its reading is shown.*

- **The problem:** many students in India write their notes by hand, then copy them out again to revise. SnapStudy does the copying.
- **What Patram does:** all of the reading, from messy handwriting to formulas and hand-drawn diagrams.
- **Result so far:** on 9 real pages, Patram got **10.9%** of characters wrong. Tesseract, a free text reader, got 66.1% wrong on the same photos.
  This is provisional, because no person has checked our correct text yet.
- **Cost:** 18 seconds a page on a T4 GPU, or about **$1.77 for 1,000 pages**.
- **Private:** every model is open, so a school can run it on its own machine.

## How judges can test it

**On the website: two minutes, no sign-in**

1. Download a photo from [`photos-to-try`](photos-to-try/). Open it and click **Download raw file**.
2. Open the [app](https://snapstudy-self.vercel.app/app) and drop the photo on the page. In a hurry? Press **Try three sample pages** instead.
3. Look at the notes, flashcards and quiz, then open **What Patram read** to compare it with the photo.

**Only those nine photos work on the website, and you see a saved result.** Patram really read them on 21 December 2026. The website shows that reading
again. It knows a photo by its exact file, so a screenshot or a resized copy won't match.

**Why not every photo?** Patram needs a GPU with about 16 GB of memory. The free website has none, and
[Google's rules for Colab](https://research.google.com/colaboratory/faq.html) don't allow running a website from it.

**On your own photos: Patram running live**

1. Ask for access to [Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B) with your own Hugging Face account, and make a **Read** token. The model is
   gated, so we can't share our access.
2. [Open the notebook in Colab](https://colab.research.google.com/github/rohanmishra2011/snapstudy/blob/main/colab/snapstudy_colab.ipynb), choose a
   **T4 GPU**, and add the token under the key icon as `HF_TOKEN`.
3. Run cells 1 to 8. Cell 8 opens the app inside the notebook, where you can add any photo.

**To check our numbers:** run `python eval/run_eval.py --rescore`. It works every result out again from the saved answers. It needs Python 3 and nothing else.

## Results so far

<!-- RESULTS -->
**These results are provisional.** Patram has read 9 of the 35 test pages. The correct text for every page was drafted by Claude, an AI
model, from the photo alone. No person has checked it yet.

| 9 pages, Tesla T4 | Patram 1.5, decoder in 4-bit | Tesseract 5.3.4 (baseline) |
|---|---|---|
| Characters wrong (CER) | **10.9%** | 66.1% |
| Words wrong (WER) | **16.9%** | 105.0% |
| Key facts read exactly | **89 of 105 (84.8%)** | 2 of 105 (1.9%) |
| Diagram labels found | **22 of 24** | 0 of 24 |

- Patram made fewer mistakes than Tesseract on all 9 pages. Tesseract is made for printed text, so handwriting is hard for it. An error rate
  can go over 100% when a reader adds a lot of text that isn't there.
- **Speed:** 18.2 seconds to read a page, or 3.3 pages a minute.
- **Cost:** $1.77 to read 1,000 pages on a T4 at Google Cloud's price of $0.35 an hour, or $2.66 on a whole AWS machine with the same GPU at
  $0.526 an hour. Links and dates are in the [results file](eval/results/results.md).
- **Flashcards:** 61 of 70 were supported by what Patram read. The app showed 7 more with "check this" and dropped 2.
- **Honesty:** asked for a teacher's name that isn't on the page, Patram said it wasn't there on all 9 pages.

| Still to come | State |
|---|---|
| Patram on all 35 pages | not run yet (photos, draft labels and the Tesseract baseline are ready) |
| A whole study pack, live, with both models on one GPU | not run yet |
| What quantisation does to accuracy, 4-bit against 8-bit | not run yet |
| Public benchmark: 100 lines of the IAM handwriting test set | not run yet |
<!-- /RESULTS -->

How each test was done, and every other test we ran: [`docs/TESTING.md`](docs/TESTING.md).

## How Patram is used

Without Patram there is no app. It is the only model that ever sees the photo.

| What we ask Patram | Why |
|---|---|
| "Parse this document to Markdown." | BharatGen's own prompt. Patram returns the handwriting, headings, lists and formulas as text |
| A second question, about the drawing alone | A normal reading squashed a CPU drawing into one line. Asked separately, Patram found all 11 labels |
| A question the page can't answer | A test of honesty. On all 9 pages Patram said that the answer wasn't there |

- **We tested Patram on real notes before building anything.** Reading the page scored 78%, and asking it for key
  terms straight from the photo scored 56%. So Patram reads, and a separate model writes. Claude gave these scores, and no person has confirmed them.
- **We made it fit a free GPU.** Its text decoder runs in 4-bit and its vision encoder stays in 16-bit, because shrinking the vision encoder crashes it.
- **We show its work.** "What Patram read" is one press away on every page, and each flashcard shows the line
  it came from, or says that no single line matches.

## How it works

![A photo is straightened, read by Patram, written up by Qwen, checked by code against what Patram read, and revised from](docs/diagrams/in-short.png)

**What stops it making things up:** Qwen3 4B, the writer, never sees the photo. Code compares each card with Patram's text. If under 40% of its main words are
there, the card is dropped. From 40% to 70%, or if a number or formula differs, it is shown with "check this". Every check, model and library is in
[`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md).

## What a student gets

**Flashcards**, each with the line of the page it came from:

<img src="docs/images/flashcard.png" width="820" alt="A flashcard showing its answer, the line of the page it came from, and the buttons Again and Got it">

**Today's review.** A card you know comes back after 1, 3, 7 and 16 days. A card you miss comes back the next day:

<img src="docs/images/daily-review.png" width="820" alt="Today's review, with a flashcard question and four cards left">

There are also revision notes with your diagrams drawn again, quizzes, short lessons, note editing, search by subject, and an optional Google sign-in.
Everything the app does, with pictures: [`docs/FEATURES.md`](docs/FEATURES.md).

## Where it fails

- **Small signs in maths.** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`. The app warns about pages with a lot of maths, but it can't fix this.
- **Numbers read as letters.** Marks in brackets, like [15] and [10], were read as [IS] and [IO].
- **Reading order.** On a two-column page and a badly tilted page, most words were right but the lines were out of order.
- **Our own check has a gap.** Patram gave the long names of three registers that the student had written only as letters, and a flashcard using them got through.
- **Languages.** We have only tested English notes.

## More detail

| Page | What is in it |
|---|---|
| [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md) | Each step, every check, the two models and the tech stack |
| [`docs/TESTING.md`](docs/TESTING.md) | The test pages, how we score, and what came out of every test |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | 33 decisions, the reason for each and what it cost |
| [`docs/FEATURES.md`](docs/FEATURES.md) | Everything the app does, with pictures |
| [`docs/SETUP.md`](docs/SETUP.md) | Running it on a laptop or a GPU, and all the settings |
| [`development/EVAL_LOG.md`](development/EVAL_LOG.md) | The testing log, page by page |

<details>
<summary><b>What is in each folder</b></summary>

| Folder | What it holds |
|---|---|
| [`backend/snapstudy/`](backend/snapstudy/) | The server: straightening, Patram, the writer and the checks |
| [`photos-to-try/`](photos-to-try/) | Nine photos that work on the website |
| [`frontend/`](frontend/) | The website and the app |
| [`colab/`](colab/) | The notebook that runs everything on a free T4 |
| [`eval/`](eval/) | The evaluation script, new photos, correct text, raw outputs and results |
| [`development/`](development/) | The first reading test and the testing log |
| [`docs/`](docs/) | The detail pages, the write-up, the video script, the pictures and the source of each diagram |
| [`tests/`](tests/) | The automatic tests |

All test photos are the owner's own notes, with no location data in them.

</details>

## Status and next steps

The website, the writer and the checks work on a laptop with Patram's saved readings. The notebook for the live run is written, but it has not finished
a run on a T4 yet.

Next: run Patram on all 35 pages, have a person check the labels, compare facts with the page text alone so that names Patram adds are caught, read
two-column pages one column at a time, and try it with classmates.
