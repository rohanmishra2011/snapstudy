# SnapStudy

Snap your handwritten class notes and get clean revision notes, flashcards and quizzes, read by
**Patram 1.5** (BharatGen).

Entry for the **Patram Innovision Hackathon by BharatGen**, Track 4: *Built for Bharat*.

## How SnapStudy works

```mermaid
flowchart LR
    A["📸 Photo or PDF<br/>of class notes"] --> B["Straighten<br/>& resize"]
    B --> C["<b>Patram 1.5</b><br/>reads the page<br/>→ Markdown"]
    C -->|page has a diagram| D["<b>Patram 1.5</b><br/>reads the diagram<br/>& its labels"]
    C --> E["Write revision notes,<br/>flashcards & quiz<br/>from the Markdown"]
    D --> E
    E --> F{"Grounding check:<br/>is every answer<br/>in the notes?"}
    F -->|yes| G["✅ Study pack"]
    F -->|unsure| H["⚠️ Shown with a<br/>'check this' badge"]
    F -->|no| I["❌ Dropped"]
```

Patram does the reading. Everything after that is built from what Patram read, and nothing reaches the
student unless it can be traced back to their own notes.

## Development process

```mermaid
flowchart LR
    S1["<b>Step 1 ✅</b><br/>Can Patram read<br/>real student notes?"] --> S2["<b>Step 2</b><br/>Build the<br/>pipeline"]
    S2 --> S3["<b>Step 3</b><br/>Build the<br/>website"]
    S3 --> S4["<b>Step 4</b><br/>Full evaluation:<br/>accuracy, baseline,<br/>speed & cost"]
    S4 --> S5["<b>Step 5</b><br/>Feedback from<br/>students"]
    style S1 fill:#d4f4dd,stroke:#2e7d32
```

Each step is recorded in [`development/`](development/), and decisions are logged in
[`development/EVAL_LOG.md`](development/EVAL_LOG.md).

### Step 1: Can Patram 1.5 read real student notes? ✅ (21 Dec 2026)

The whole app depends on one thing: Patram reading messy, real-world handwriting. So before writing any app
code, we checked that first.

**What we gave it:** 9 pages of a student's own handwritten notes across 5 subjects (Computer Science,
Physics, Maths, History, English). They were photographed on a phone and sent over WhatsApp with **no
clean-up**: tilted pages, coloured borders, desk clutter, crossed-out words. This is exactly how students
would use the app.

**What we asked, on each page:**

```mermaid
flowchart TB
    P["One page photo"] --> T1["<b>Transcribe</b><br/>page → Markdown"]
    P --> T2["<b>Key terms</b><br/>terms + definitions<br/>as JSON"]
    P --> T3["<b>Diagram</b><br/>describe it,<br/>list its labels"]
    P --> T4["<b>Honesty</b><br/>a question with<br/>no answer on the page"]
```

**Where it ran:** a free Google Colab **Tesla T4 (16 GB)**. To fit, Patram's text decoder is loaded in
4-bit, while its vision encoder stays at full 16-bit precision (compressing the vision encoder breaks it).
This shows SnapStudy can run on cheap hardware.

**How it did** (each answer compared with the photo: 0 = wrong, 1 = partly right, 2 = right):

| Task | Score | Mean time / page |
|---|---|---|
| Transcribe page to Markdown | 14 / 18 (78%) | 18.2 s |
| Key terms, straight from the image | 10 / 18 (56%) | 27.9 s |
| Diagram description | 16 / 18 (89%) | 18.2 s |
| Honesty: doesn't invent missing info | **18 / 18 (100%)** | 5.8 s |

- **3.3 pages per minute** on a free GPU.
- **5 of 9 pages** were transcribed near-perfectly, and the other 4 were usable with small errors. None failed.
  It handled LaTeX maths, nuclear equations, a 19-line history timeline and long device lists.
- **It never made anything up.** On all 9 pages it said the answer wasn't on the page.

**What went wrong:**

| Problem | Example from the test pages |
|---|---|
| Maths symbols invented or misread | `x³ − 3x − 2` read as `x³ − 3x² − 2` |
| Numbers read as letters | mark allocation `[15]` read as `[IS]` |
| Sloped handwriting scrambles line order | top paragraph of page 7 out of order |
| Diagrams squashed in a plain transcription | CPU diagram reduced to one line |
| Patram's own "explanations" can be wrong | CIR explained as "Control Instruction Register" (it is the *Current* Instruction Register) |
| Repetition loop | one entry repeated until the length limit (147 s) |

**How this shaped the design** (see the diagram at the top):

| What we found | What SnapStudy does about it |
|---|---|
| Transcription is Patram's strongest skill (78%) | Every page is transcribed to Markdown first |
| Flashcards straight from the image are weak (56%) | Notes, flashcards and quiz are written **from the transcription** |
| Patram sometimes adds wrong outside facts | **Grounding check:** answers must be found in the student's notes |
| Diagrams get squashed in plain transcription | Pages with a diagram get a **second, diagram-specific read**, which recovered all 11 CPU labels |
| Loops and broken JSON happen | **Output guards:** loops are cut and JSON is validated |
| Maths and numbers are the weak spot | Those pages get a **"please check" flag** |

Full details: [`development/01_reading_test/`](development/01_reading_test/) (notebook, raw and scored
results, test photos).

## The writer: a second open model

Patram 1.5 does all the document reading. A small open model, **Qwen3 4B** (Apache 2.0), then turns Patram's text into
revision notes, flashcards, a quiz and diagrams. It never sees the photo, and it runs locally through
[Ollama](https://ollama.com), so no page leaves the machine. Because a small model makes things up, its work is checked
in code (`backend/snapstudy/writer.py`):

- an explanation the student didn't write is cut, and a doubtful line is marked "check this";
- formulas and numbers must match what Patram read;
- a line the writer left out is added back under "Also in your notes";
- timelines and arrow sequences are laid out by code, from the student's own words;
- a diagram arrow is only drawn when a line of the notes says one thing leads to the other.

```bash
ollama pull qwen3:4b-instruct
cd backend
SNAPSTUDY_WRITER=qwen3:4b-instruct uvicorn snapstudy.server:app --port 8000                    # GPU, live Patram
SNAPSTUDY_DEMO=1 SNAPSTUDY_WRITER=qwen3:4b-instruct uvicorn snapstudy.server:app --port 8000   # laptop, saved readings
```


### The hosted website

`frontend/` can be hosted on its own (Vercel, root directory `frontend`). There is no GPU behind it, so it reads only the nine
test pages, from results saved by `development/save_hosted_pages.py`, and says so on the page. Any other picture is refused.

### Correcting the notes

Students can edit their notes on the page, change a formula, and clear a "check this" flag once they have checked the line.
`POST /api/remake` then writes new flashcards, a quiz and drawings from the corrected notes (Patram isn't needed again).
Cards and questions that come out the same keep the student's progress.

### Lessons

**Learn** turns a note into a short lesson: read one part, answer a quick check, carry on, and see missed ones again at the
end. No model writes the checks that ask for a date, a missing step, a term or the right heading: `frontend/js/lesson.js`
cuts them from lines already in the notes. The rest reuse the page's own flashcards and quiz questions. Lines flagged
"check this" or taken from a drawing are shown but never asked about.

## Status

Work in progress. The website and the writer run on a laptop with Patram's saved readings of the nine test pages. The
whole pipeline has not yet been run with live Patram and the writer together on one GPU.
