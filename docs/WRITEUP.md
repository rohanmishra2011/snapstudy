# SnapStudy: handwritten class notes in, flashcards and quizzes out

Patram Innovision Hackathon by BharatGen, Track 4: Built for Bharat. Rohan Mishra, December 2026.
Website: https://snapstudy-self.vercel.app (saved results, with nine photos to try). Code: https://github.com/rohanmishra2011/snapstudy

## The problem

I am a school student in India, and I write my class notes by hand, as many students here do. Before an exam I have to turn those pages into something I can revise from. It is slow work, and most of it is copying.

SnapStudy is for students who study from their own notebooks. You take a photo of a page, as it is: tilted, with crossed-out words, sent over WhatsApp. You get tidy revision notes, flashcards, a quiz and short lessons, made from what you wrote. Everything runs on open models, so a school could run it on its own machine and no page has to go to an outside company.

![A photo of notes, the start of what Patram read, and a flashcard and quiz made from it](images/photo-to-flashcards.png)

*A real page of mine with Patram's real output. Only the start of its reading is shown.*

## How it works

1. **Straighten.** The photo is turned so that its lines are level. This runs on an ordinary processor.
2. **Patram 1.5 reads the page** into Markdown, using BharatGen's own prompt. If the page has a drawing, Patram is asked a second question about the drawing alone, because one reading of the whole page squashes it into a single line.
3. **Qwen3 4B writes** the notes, cards and quiz from Patram's text. It never sees the photo.
4. **Code checks everything.** An answer that isn't in the text Patram read is dropped. A weak match, or a number or formula that differs, is shown with "check this". Pages with a lot of maths get a warning too.

## How Patram is used

Patram is the only model that sees the photo, so without it there is no app. I tested it on my real notes before building anything. Reading the page as text scored 14 of 18 points. Asking for key terms straight from the photo scored 10 of 18, with broken and repeated answers. So Patram does the reading, and a separate model writes. On a CPU drawing that a normal reading squashed into one line, Patram's second look found all 11 labels. (Claude gave these scores. I have not confirmed them yet.)

Patram is about 16 GB, which is too big for a free 16 GB GPU. We load its text decoder in 4-bit and keep its vision encoder in 16-bit. Shrinking the vision encoder as well makes it crash.

## How we tested it

The test pages are my own handwritten notes, photographed on a phone and not cleaned up. Each page has a correct text to compare with, and a list of about 12 key facts that must be read exactly. The baseline is Tesseract, a free text reader, on the same photos with the same comparison rules. One script runs everything, and it can recalculate the results from the saved outputs without a GPU.

**These results are provisional.** The test set has 35 pages, and Patram has read 9 of them so far. Claude, an AI model, drafted the correct text from the photos, and I have not checked it yet.

## Results so far

| 9 pages, Tesla T4 | Patram 1.5 (4-bit) | Tesseract |
|---|---|---|
| Characters wrong | **10.9%** | 66.1% |
| Words wrong | **16.9%** | 105.0% |
| Key facts read exactly | **89 of 105** | 2 of 105 |
| Diagram labels found | **22 of 24** | 0 of 24 |

- **Speed:** 18.2 seconds a page, or 3.3 pages a minute, to read the text. A whole study pack, live on one GPU: *not run yet*.
- **Cost of reading 1,000 pages:** $1.77 for a T4 at Google Cloud's price of $0.35 an hour, or $2.66 for a whole AWS machine at $0.526 an hour. That is about a quarter of a US cent for each page.
- **Flashcards:** 61 of 70 were supported by what Patram read. The app marked 7 with "check this" and dropped 2.
- **Honesty:** asked for a teacher's name that isn't on the page, Patram said it wasn't there on all 9 pages.
- **4-bit against 8-bit:** *not run yet*. **Public benchmark (100 lines of IAM handwriting):** *not run yet*.

## Where it fails

- **Small signs in maths.** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`, which changes the answer.
- **Numbers read as letters.** Mark allocations [15] and [10] became [IS] and [IO].
- **Reading order.** On a two-column page and on a badly tilted page, the words were mostly right but the lines were out of order. Those two pages have about one character in four wrong.
- **Our own check has a gap.** Patram sometimes adds what it knows. It spelled out the names of three computer registers that I had only written as initials. The check found those names in Patram's text, so a card using them passed.
- **Repeating.** One answer looped until it hit the length limit and took 147 seconds. The app now cuts loops out.

## What comes next

Check every label by hand. Compare facts with the page text alone, so that names Patram adds are caught. Read two-column pages one column at a time. Try it with classmates and write down what they say. Later, try notes in Hindi and Kannada.
