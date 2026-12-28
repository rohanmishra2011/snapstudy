# SnapStudy

**Take a photo of your handwritten class notes. Get revision notes, flashcards, a quiz and a short lesson, all built from what you wrote.**

The pages are read by **Patram 1.5**, BharatGen's open document model. SnapStudy is an entry for the Patram Innovision Hackathon by
BharatGen, Track 4: *Built for Bharat*.

[Website](https://snapstudy-self.vercel.app) · [Run it live on a free GPU](colab/snapstudy_colab.ipynb) · [Full results](eval/results/results.md) ·
[Two-page write-up](docs/WRITEUP.pdf) · [Every decision and its reason](docs/DECISIONS.md)

![The notes screen, with cards due today, cards to learn and quiz questions](docs/images/your-notes.png)

## How judges can test it

**On the website, in two minutes, with nothing to install**

1. Download a photo from the [`photos-to-try`](photos-to-try/) folder. Open it and click **Download raw file**.
2. Open the [app](https://snapstudy-self.vercel.app/app) and drop the photo on the page, or press **Add pages**. You don't need to sign in.
3. Look at the notes, flashcards, quiz and lesson, and open **What Patram read** to compare the reading with the page.

**Only these nine photos work on the website, and what you see is a saved result.** Patram really read these pages, on 21 December 2026, but the website
shows that reading again instead of making a new one. It knows a photo by its exact file, so a screenshot or a resized copy won't match.

**Why we couldn't open it to every photo:** Patram needs a GPU with about 16 GB of memory. The free website has no GPU, and
[Google's rules for Colab](https://research.google.com/colaboratory/faq.html) don't allow running a website from it.

**On your own photos, with Patram running live**

1. Ask for access to [Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B) with your own Hugging Face account, and make a **Read** token. The model is
   gated, so we can't share ours.
2. Open [the notebook](colab/snapstudy_colab.ipynb) in Google Colab, choose a **T4 GPU**, and add the token under the key icon as `HF_TOKEN`.
3. Run cells 1 to 8. Cell 7 reads one page from photo to flashcards, and cell 8 opens the app inside the notebook, where you can add any photo.

## Contents

1. [How judges can test it](#how-judges-can-test-it)
2. [What it is for](#what-it-is-for)
3. [Results so far](#results-so-far)
4. [Try it or check it yourself](#try-it-or-check-it-yourself)
5. [How it works](#how-it-works)
6. [What stops it making things up](#what-stops-it-making-things-up)
7. [Everything the website does](#everything-the-website-does)
8. [The models, and why these two](#the-models-and-why-these-two)
9. [What it is built with](#what-it-is-built-with)
10. [How we tested it](#how-we-tested-it)
11. [The main decisions](#the-main-decisions)
12. [Where it fails](#where-it-fails)
13. [What is in this repository](#what-is-in-this-repository)
14. [Status and next steps](#status-and-next-steps)

## What it is for

Many students in India write their class notes by hand. Before an exam, those pages have to become something you can revise from, and most
of that work is copying. SnapStudy does the copying.

It is made for the photo a student really has: tilted, taken on a desk, with crossed-out words, sent over WhatsApp. It runs on open models only,
so a school could run it on its own machine, and no page has to go to an outside company.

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

## Try it or check it yourself

| What you want | What to do | What you need |
|---|---|---|
| Look at the app | Open the [website](https://snapstudy-self.vercel.app) and choose **Try three sample pages**, or add a photo from [`photos-to-try`](photos-to-try/) | A browser |
| Check our results | `python eval/run_eval.py --rescore` | Python 3 only, no GPU, nothing to install |
| Run it live on your own page | Open [the notebook](colab/snapstudy_colab.ipynb) in Google Colab and run cells 1 to 8. It tests one page from photo to flashcards, then opens the app inside the notebook | A free T4 GPU and a Hugging Face token with access to Patram |
| Run the whole evaluation again | Cells 9 to 11 of the notebook, or `python eval/run_eval.py` | A GPU with 16 GB |
| Run the tests | `python -m pytest -q tests` | Python 3, Node |
| Run the app on a laptop | The commands below | Python 3 |

<details>
<summary><b>Commands for a laptop or a GPU machine</b></summary>

```bash
# Laptop, no GPU: Patram's saved readings of the first nine test pages
pip install -r backend/requirements-demo.txt
cd backend
SNAPSTUDY_DEMO=1 uvicorn snapstudy.server:app --port 8000
```

```bash
# GPU: live Patram, with Qwen3 4B as the writer
pip install -r backend/requirements.txt
ollama pull qwen3:4b-instruct
cd backend
HF_TOKEN=... SNAPSTUDY_WRITER=qwen3:4b-instruct uvicorn snapstudy.server:app --port 8000
```

Then open http://localhost:8000.

| Setting | What it does |
|---|---|
| `SNAPSTUDY_QUANT` | `auto`, `none`, `8bit` or `4bit`. Auto picks 4-bit when the GPU has less than 22 GB |
| `SNAPSTUDY_WRITER` | The Ollama model that writes the study pack. It works with `SNAPSTUDY_DEMO=1` too |
| `SNAPSTUDY_SWAP=1` | Keeps only one model on the GPU at a time, for when both don't fit. It does nothing in 8-bit, because an 8-bit model can't be moved |
| `SNAPSTUDY_MAX_PAGES` | Most pages in one upload (20) |
| `SNAPSTUDY_CACHE` | Where the writer's answers are kept. Use a new folder when you time it |

</details>

## How it works

<img src="docs/diagrams/how-it-works.png" width="560" alt="A photo is straightened, read by Patram, written up by Qwen, checked by code, and becomes notes, flashcards, a quiz and a lesson">

1. **Straighten.** The photo is turned so that its lines are level (up to 15 degrees) and made no larger than 2,000 pixels. This is ordinary
   image code and needs no GPU. A PDF is split into pages first.
2. **Read.** Patram turns the page into Markdown with one of BharatGen's own prompts, "Parse this document to Markdown."
3. **Read the drawing.** If Patram's answer mentions a figure, Patram is asked a second question about the drawing alone.
4. **Write.** Qwen3 4B turns Patram's text into a study pack. It never sees the photo.
5. **Check.** Code compares what Qwen wrote with what Patram read. This step uses no model.

The server does one page at a time, because there is one GPU. The website asks it how far each page has got, so the student can see
"Straightening the page", "Patram is reading" and so on.

## What stops it making things up

A study app must not teach something that isn't in the notes. In our first test, Patram explained CIR as "Control Instruction Register". It is
the *Current* Instruction Register, and the student had only written the letters. So nothing is trusted until it has been compared with the page.

<img src="docs/diagrams/checks.png" width="640" alt="A claim with under 40% of its words on the page is dropped, 40% to 70% gets a warning, and 70% or more is shown if its numbers and formulas match">

The other checks, all in [`writer.py`](backend/snapstudy/writer.py), [`checks.py`](backend/snapstudy/checks.py) and
[`guards.py`](backend/snapstudy/guards.py):

| Check | What it does |
|---|---|
| Revision notes | A line that isn't supported is removed. An explanation the student never wrote is cut back to the term |
| Nothing lost | Lines the writer left out are added at the end, under "Also in your notes" |
| Drawings | A line that rests only on Patram's description of a drawing is marked "from your drawing, check it" |
| Dates | A page of dated events is laid out by code in the student's own words, so no model can change a date |
| Diagrams | An arrow is drawn only when a line of the notes says one thing leads to the other |
| Fair quizzes | A question is thrown away if two of its answers are the same, or if a "wrong" answer is also right |
| Repeating | If a model gets stuck and repeats itself, the repeats are cut out |
| Risky pages | Pages with a lot of maths, or with something like `[IS]` where `[15]` was likely, get a warning |

## Everything the website does

The pictures below show the app with its saved sample pages. The live site uses a different font.

**Adding notes**

- Choose files, drop them anywhere on the page, or paste them. It takes JPG, PNG, WebP and PDF, up to 25 MB each.
- Try three sample pages if you have no notes with you.
- Watch the progress of each page, or let it carry on in the background while you study.

**One note**

<img src="docs/images/one-note.png" width="820" alt="A note called Inside the CPU: the photo on the left, clean revision notes on the right, and the student's CPU diagram drawn again below">

- Your photo sits beside clean revision notes, with formulas typeset and your drawing done again as a tidy diagram.
- **What Patram read** shows the plain reading, so you can always compare it with your page.
- In this picture the CIR mistake is still there, under the label "from your drawing, check it". That label is what the check is for.
- **Edit notes** lets you change the words on the page itself, fix a formula, or clear a "check this" mark once you have checked it. Your changes
  save as you type, and you can go back to the first version.
- After you change your notes, **Make new ones** writes new flashcards and a new quiz from your corrected text. Cards that come out the same keep
  your progress. This needs the server, so it is not on the hosted website.

<details>
<summary><b>More pictures: what Patram read, and editing a note</b></summary>

<img src="docs/images/what-patram-read.png" width="820" alt="The plain text Patram read, beside the photo, with a warning that the page has a diagram">

<img src="docs/images/edit-notes.png" width="820" alt="Editing a note on the page, with buttons for bold, headings, lists and formulas">

</details>

**Studying**

**Flashcards.** Turn the card, then say "Again" or "Got it". A card you miss goes round again. Under each answer is the line of your page it came
from.

<img src="docs/images/flashcard.png" width="720" alt="A flashcard showing its answer, the line of the page it came from, and the buttons Again and Got it">

**Today's review.** A card you know comes back after 1, 3, 7 and 16 days. A card you miss comes back the next day and starts again.

<img src="docs/images/daily-review.png" width="720" alt="Today's review, with a flashcard question and four cards left">

**Quiz.** Each question has four options. You see the right answer and where it is in your notes, and you can try the ones you missed again.

<img src="docs/images/quiz.png" width="720" alt="A quiz question with a wrong answer in red, the right answer in green, and the line from the page">

**Learn.** A short lesson on one note: read a part, answer a quick check, carry on. Questions you miss come back at the end. Many of the checks are
made by code from lines in your notes, with no model.

<img src="docs/images/lesson.png" width="720" alt="A lesson asking which term means the data to use">

**Keeping it tidy**

- Give each note a subject and a title. Filter by subject, search inside every note, bookmark, pin to the top, or put notes in your own order.
- Study one note, one subject, your bookmarks, or everything.
- Keys 1 to 4 answer the quiz, and 1 and 2 answer flashcards.
- It works on a phone, and it holds still if your device is set to reduce motion.

**Signing in, if you want to**

- You never have to sign in. Everything works without it.
- **Sign in with Google** shows your name and keeps your notes apart from other people's on the same browser, for a shared computer.
- It does not back up your notes or move them to another device, and it is not a lock. Someone using the same browser could still find them.
- Google's script loads only after you press "Sign in". SnapStudy keeps your name and Google's ID number for you in the browser, and nothing else.

**Privacy**

- Notes and progress are kept in the student's own browser, signed in or not.
- The page goes to the machine that runs SnapStudy, where both models run. No outside AI service is called.

## The models, and why these two

| | Patram 1.5 | Qwen3 4B |
|---|---|---|
| Job | Reads the page and any drawing | Writes the study pack from Patram's text |
| Sees the photo? | Yes | Never |
| Size | 7.8 billion parameters, about 16 GB to download | A 4 billion parameter model |
| Runs with | `transformers` 4.57.6 | [Ollama](https://ollama.com) |
| Settings | Greedy decoding, up to 2,048 new tokens for a page and 1,024 for a drawing | Temperature 0, fixed seed, answers in a fixed JSON form |
| Licence | Apache 2.0 | Apache 2.0 |

**Why not let Patram do everything?** We tried. Asked to make key terms straight from the photo, it scored 56%. Reading the page as text scored
78%. So Patram does the part it is good at, and a separate model does the writing.

**Why 4-bit?** Patram is too big for a free 16 GB GPU at full size. We shrink its text decoder to 4-bit and keep its vision encoder in 16-bit,
because shrinking the vision encoder makes it crash. What this does to accuracy is one of the tests still to run.

**Why Qwen3 4B?** It is open, it is small enough to run on a laptop, and it works in Ollama. We have not compared it with other writers.

## What it is built with

<img src="docs/diagrams/stack.png" width="640" alt="The website talks to one GPU machine that runs the server, straightening, Patram, Qwen and the checks. The hosted site uses saved results">

| Part | What we used |
|---|---|
| Website | HTML, CSS and JavaScript, with no framework and no build step. Marked and DOMPurify show the notes safely, KaTeX sets the maths, Mermaid draws branching diagrams, and three.js and Matter.js run the moving parts |
| Server | FastAPI with one queue. `POST /api/jobs` sends pages, `GET /api/jobs/<id>` follows them, `POST /api/remake` makes new cards from corrected notes, and `GET /api/health` says if Patram is ready |
| Images and PDFs | OpenCV, Pillow and PyMuPDF |
| Models | PyTorch, transformers, accelerate and bitsandbytes for Patram. Ollama for Qwen |
| Live run | Google Colab's free T4. The app opens inside the notebook |
| Hosted website | Vercel, serving the `frontend` folder |
| Testing | pytest and Node for the code, Tesseract as the baseline, IAM as the public benchmark |

## How we tested it

![35 photos go to Patram and to Tesseract. Both are cleaned up the same way and compared with the correct text](docs/diagrams/evaluation.png)

- **The pages.** 35 photos of one student's own notes in Computer Science, Physics, Maths, History, Geography and English. They were
  photographed on a phone and not cleaned up. Pages 1 to 9 were used while we built the app. Pages 10 to 35 are new.
- **The correct text.** One file for each page in [`eval/labels`](eval/labels/), with 10 to 12 key facts that must be read exactly. The labels
  are drafts by Claude, and each file says `unchecked` until a person has compared it with the photo.
- **The baseline.** Tesseract reads the same photos and is scored in the same way.
- **The same clean-up for everyone.** Layout marks and different ways of typing the same maths don't count as mistakes. Spelling, numbers and signs
  do. The rules are printed in the [results file](eval/results/results.md).
- **A public benchmark.** 100 lines from the test part of the IAM handwriting set, so that our result doesn't rest only on our own pages. We use
  [Teklia's copy](https://huggingface.co/datasets/Teklia/IAM-line), which its page lists under the MIT licence. Nothing was trained on it.
- **Raw answers are kept.** Everything the models said is in [`eval/outputs`](eval/outputs/). The script can stop and carry on, and
  `--rescore` works out every number again without a GPU.

**All the tests, and what came out**

| Date | What we tested | Result |
|---|---|---|
| 21 Dec | Can Patram run on a free 16 GB GPU? | Yes, with the decoder in 4-bit and the vision encoder in 16-bit. All of it in 4-bit crashes |
| 21 Dec | BharatGen's own sample, an electricity bill | Every field in the official example was read |
| 21 Dec | Reading 9 pages of real notes | 14 of 18 points (78%). 5 pages near perfect, 4 usable, none failed |
| 21 Dec | Key terms straight from the photo | 10 of 18 (56%), with junk pairs, broken JSON and one answer that repeated for 147 seconds |
| 21 Dec | Describing drawings | 16 of 18 (89%). It found all 11 labels of a CPU drawing that a normal reading had squashed into one line |
| 21 Dec | A question the page can't answer | 18 of 18. It never made up a name |
| 28 Dec | Error rates on the same 9 readings, against Tesseract | In the [results](#results-so-far) above |
| 28 Dec | Are the saved flashcards and answers supported? | 61 of 70 flashcards and 28 of 30 quiz answers |
| 28 Dec | Tesseract on all 35 pages | 65.2% of characters wrong |
| Every change | 31 automatic tests for scoring, checks, review dates, sign-in, the photos to try and resuming | All pass |
| 28 Dec | The website in a hidden browser, on desktop and phone sizes | No page errors |
| | Patram on all 35 pages, a live study pack, 8-bit, IAM | not run yet |

The points from 21 December (0 wrong, 1 partly right, 2 right) were given by Claude after comparing each answer with the photo. The student has not
confirmed them. The full log, page by page, is in [`development/EVAL_LOG.md`](development/EVAL_LOG.md).

## The main decisions

| Decision | Why |
|---|---|
| Test Patram on real notes before writing any app | If it couldn't read them, there was no app to build |
| Read first, write later, with two models | 78% for reading against 56% for making terms from the photo |
| Ask about drawings separately | A normal reading squashes a drawing into one line |
| Straighten the photo | The most tilted page came back with its lines in the wrong order |
| Check with code, not with another model | A code check gives the same answer every time and can't invent anything |
| Show doubtful lines with a warning | Hiding them would lose real notes. Showing them plainly would teach mistakes |
| Keep notes in the browser, and make sign-in optional | Students' notes are private, and anyone can try the app straight away |
| Show only real results on the hosted website | There is no GPU behind it, so it refuses any page it hasn't really read |

Each one, with the others and what they cost us, is in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Where it fails

- **Small signs in maths.** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`. The app warns about pages with a lot of maths, but it can't fix this.
- **Numbers read as letters.** Marks in brackets, like [15] and [10], were read as [IS] and [IO].
- **Reading order.** On one page with two columns and one badly tilted page, most words were right but the lines were out of order. About one
  character in four is wrong on those two.
- **Our own check has a gap.** Patram sometimes adds what it knows when it describes a drawing. One flashcard used the long names of three
  registers that the student had only written as letters. The check found the names in Patram's text and let the card through.
- **Languages.** We have only tested English notes.

## What is in this repository

| Folder | What it holds |
|---|---|
| [`backend/snapstudy/`](backend/snapstudy/) | The server: straightening, Patram, the writer and the checks |
| [`photos-to-try/`](photos-to-try/) | Nine photos that work on the website |
| [`frontend/`](frontend/) | The website and the app |
| [`colab/`](colab/) | The notebook that runs everything on a free T4 |
| [`eval/`](eval/) | The evaluation script, new photos, correct text, raw outputs and results |
| [`development/`](development/) | The first reading test and the testing log |
| [`docs/`](docs/) | The write-up, the decisions, the video script, the pictures and the source of each diagram |
| [`tests/`](tests/) | The automatic tests |

All test photos are the owner's own notes, with no location data in them.

## Status and next steps

The website, the writer and the checks work on a laptop with Patram's saved readings. The notebook for the live run is written, but it has not finished
a run on a T4 yet.

Next: run Patram on all 35 pages, have a person check the labels, compare facts with the page text alone so that names Patram adds are caught, read
two-column pages one column at a time, and try it with classmates.
