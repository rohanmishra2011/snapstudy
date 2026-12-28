# How SnapStudy works

[Back to the main page](../README.md)

## From photo to flashcards

<img src="diagrams/how-it-works.png" width="560" alt="A photo is straightened, read by Patram, written up by Qwen, checked by code, and becomes notes, flashcards, a quiz and a lesson">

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

<img src="diagrams/checks.png" width="640" alt="A claim with under 40% of its words on the page is dropped, 40% to 70% gets a warning, and 70% or more is shown if its numbers and formulas match">

The other checks, all in [`writer.py`](../backend/snapstudy/writer.py), [`checks.py`](../backend/snapstudy/checks.py) and
[`guards.py`](../backend/snapstudy/guards.py):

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
because shrinking the vision encoder makes it crash. On 35 pages, 4-bit and 8-bit were about equally accurate, and 4-bit was twice as fast.

**Why Qwen3 4B?** It is open, it is small enough to run on a laptop, and it works in Ollama. We have not compared it with other writers.

## What it is built with

<img src="diagrams/stack.png" width="640" alt="The website talks to one GPU machine that runs the server, straightening, Patram, Qwen and the checks. The hosted site uses saved results">

| Part | What we used |
|---|---|
| Website | HTML, CSS and JavaScript, with no framework and no build step. Marked and DOMPurify show the notes safely, KaTeX sets the maths, Mermaid draws branching diagrams, and three.js and Matter.js run the moving parts |
| Server | FastAPI with one queue. `POST /api/jobs` sends pages, `GET /api/jobs/<id>` follows them, `POST /api/remake` makes new cards from corrected notes, and `GET /api/health` says if Patram is ready |
| Images and PDFs | OpenCV, Pillow and PyMuPDF |
| Models | PyTorch, transformers, accelerate and bitsandbytes for Patram. Ollama for Qwen |
| Live run | Google Colab's free T4. The app opens inside the notebook |
| Hosted website | Vercel, serving the `frontend` folder |
| Testing | pytest and Node for the code, Tesseract as the baseline, IAM as the public benchmark |
