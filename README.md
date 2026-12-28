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
- **Result:** on 35 real pages, Patram got **13.4%** of characters wrong. Tesseract, a free text reader, got 64.7% wrong on the same photos.
  This is provisional, because no person has checked our correct text yet.
- **Public benchmark:** on 100 lines of the IAM handwriting set, Patram got **2.9%** of characters wrong, and Tesseract 46.2%.
- **Speed and cost:** 37 seconds from photo to full study pack on a T4 GPU, or about **$3.59 for 1,000 pages**.
- **Private:** every model is open, so a school can run it on its own machine.

## How judges can test it

**On the website: two minutes, no sign-in**

1. Download a photo from [`photos-to-try`](photos-to-try/). Open it and click **Download raw file**.
2. Open the [app](https://snapstudy-self.vercel.app/app) and drop the photo on the page. In a hurry? Press **Try three sample pages** instead.
3. Look at the notes, flashcards and quiz, then open **What Patram read** to compare it with the photo.

**Only the 35 photos in that folder work on the website, and you see a saved result.** Patram really read them, on 21 and 28 December 2026. The
website shows those readings again. It knows a photo by its exact file, so a screenshot or a resized copy won't match.

**Why not every photo?** Patram needs a GPU with about 16 GB of memory. The free website has none, and
[Google's rules for Colab](https://research.google.com/colaboratory/faq.html) don't allow running a website from it.

**On your own photos: Patram running live**

1. Ask for access to [Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B) with your own Hugging Face account, and make a **Read** token. The model is
   gated, so we can't share our access.
2. [Open the notebook in Colab](https://colab.research.google.com/github/rohanmishra2011/snapstudy/blob/main/colab/snapstudy_colab.ipynb), choose a
   **T4 GPU**, and add the token under the key icon as `HF_TOKEN`.
3. Run cells 1 to 8. Cell 8 opens the app inside the notebook, where you can add any photo.

**To check our numbers:** run `python eval/run_eval.py --rescore`. It works every result out again from the saved answers. It needs Python 3 and nothing else.

## Results

<!-- RESULTS -->
**These results are provisional.** The correct text for every page was drafted by Claude, an AI model, from the photo alone. No person has checked it yet.

| 35 pages, Tesla T4 | Patram 1.5, decoder in 4-bit | Tesseract 5.3.4 (baseline) |
|---|---|---|
| Characters wrong (CER) | **13.4%** | 64.7% |
| Words wrong (WER) | **18.4%** | 105.6% |
| Key facts read exactly | **340 of 398 (85.4%)** | 3 of 398 (0.8%) |
| Diagram labels found | **21 of 24** | 0 of 24 |
| **Public benchmark:** characters wrong on 100 IAM lines | **2.9%** | 46.2% |

- **Patram made fewer mistakes than Tesseract on all 35 pages.** Tesseract is made for printed text, so handwriting is hard for it. An error rate can go
  over 100% when a reader adds a lot of text that isn't there.
- **Some of the mistakes are only about order.** If order is ignored, Patram found 94.2% of the words.

| Time and cost on one T4 | Seconds a page | Pages a minute | 1,000 pages, Google Cloud | 1,000 pages, AWS |
|---|---|---|---|---|
| Read the page | 19.1 (middle page 15.5) | 3.1 | $1.86 | $2.80 |
| Full study pack: read, write and check | 36.9 (middle page 32.6) | 1.6 | $3.59 | $5.39 |

Reading and writing were timed one after the other on the same T4. The Google price is for the GPU alone and the AWS price is for a whole machine. Links and dates are in the [results file](eval/results/results.md).

**What shrinking Patram does to accuracy**

| Patram's text decoder | All 35 pages: CER | Without the 2 pages where it got stuck | Key facts, all pages | Time for a page | GPU memory |
|---|---|---|---|---|---|
| 4-bit | 13.4% | 12.8% | 85.4% | 19.1 s | 8.9 GB |
| 8-bit | 19.9% | 13.2% | 84.9% | 41.2 s | 11.7 GB |

**We found no clear difference in accuracy.** The middle page has 7.4% of characters wrong in both. The 8-bit average is worse mostly because of one page, where
Patram repeated the same sum until it hit the length limit. So we use 4-bit, which is faster and needs less memory. Full 16-bit doesn't fit on a T4: *not run*.

**Is the study pack true to the page?**

- **Flashcards:** 199 of 243 (81.9%) were supported by what Patram read. The app showed 29 more with "check this" and dropped 15.
- **Against our correct text instead,** 183 of the 228 cards shown (80.3%) hold up. The rest carry a misreading or use different words.
- **Honesty:** asked for a teacher's name that isn't on the page, Patram said so on 34 of 35 pages. On one it gave "Namami", which is the name of a river project.
<!-- /RESULTS -->

How each test was done, and every other test we ran: [`docs/TESTING.md`](docs/TESTING.md).

## How Patram is used

Without Patram there is no app. It is the only model that ever sees the photo.

| What we ask Patram | Why |
|---|---|
| "Parse this document to Markdown." | BharatGen's own prompt. Patram returns the handwriting, headings, lists and formulas as text |
| A second question, about the drawing alone | A normal reading squashed a CPU drawing into one line. Asked separately, Patram found all 11 labels |
| A question the page can't answer | A test of honesty. On 34 of 35 pages Patram said that the answer wasn't there |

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

- **Getting stuck.** On a page of binary sums, Patram repeated itself until it hit the length limit. It took 150 seconds and lost the rest of the page. In
  8-bit it happened on two pages, and our check missed both. We have fixed the check since, but it can't bring back the lost text.
- **Lines out of order.** On a two-column page and a badly tilted page, the lines came out mixed up. Lists side by side also cost marks: one Geography page has
  every word right but scores 50.7% wrong, because Patram took its four lists in another order than our correct text.
- **Small signs in maths.** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`. The app warns about pages with a lot of maths, but it can't fix this.
- **Numbers read as letters.** Marks in brackets, like [15] and [10], were read as [IS] and [IO].
- **Our check trusts Patram.** If Patram misreads a sum, a card built on it still passes. One card says that 170,000 x 1000 is $1,000,000.
- **Weakest subjects.** Physics has 76.5% of key facts right and Maths has 79.6%. Four maths pages got no quiz questions at all.
- **One student, one language.** All 35 pages are one person's notes, in English.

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
| [`photos-to-try/`](photos-to-try/) | The 35 photos that work on the website |
| [`frontend/`](frontend/) | The website and the app |
| [`colab/`](colab/) | The notebook that runs everything on a free T4 |
| [`eval/`](eval/) | The evaluation script, new photos, correct text, raw outputs and results |
| [`development/`](development/) | The first reading test and the testing log |
| [`docs/`](docs/) | The detail pages, the write-up, the video script, the pictures and the source of each diagram |
| [`tests/`](tests/) | The automatic tests |

All test photos are the owner's own notes, with no location data in them.

</details>

## Status and next steps

Both models have run live on a free Colab T4: Patram read all 35 pages, then Qwen3 4B wrote the 35 study packs.

Next: have a person check the correct text, read columns one at a time, compare each card with the photo as well as the text, try it with classmates, and
host Patram on a GPU so the website can read any photo.
