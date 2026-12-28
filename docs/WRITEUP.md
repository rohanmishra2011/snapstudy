# SnapStudy: handwritten class notes in, flashcards and quizzes out

Patram Innovision Hackathon by BharatGen, Track 4: Built for Bharat. Rohan Mishra, December 2026.
Website: https://snapstudy-self.vercel.app (saved results, with 35 photos to try). Code: https://github.com/rohanmishra2011/snapstudy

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

**These results are provisional.** Claude, an AI model, drafted the correct text from the photos, and I have not checked it yet.

## Results

| 35 pages, Tesla T4 | Patram 1.5 (4-bit) | Tesseract |
|---|---|---|
| Characters wrong | **13.4%** | 64.7% |
| Words wrong | **18.4%** | 105.6% |
| Key facts read exactly | **340 of 398** | 3 of 398 |
| Diagram labels found | **21 of 24** | 0 of 24 |
| Public benchmark: characters wrong, 100 lines of IAM | **2.9%** | 46.2% |

- **Speed:** 19.1 seconds to read a page, and 36.9 seconds for a whole study pack. That is 3.1 pages or 1.6 packs a minute.
- **Cost of 1,000 study packs:** $3.59 for a T4 at Google Cloud's price of $0.35 an hour, or $5.39 for a whole AWS machine at $0.526 an hour.
- **4-bit against 8-bit:** no clear difference in accuracy. The middle page had 7.4% of characters wrong in both. The 8-bit average was worse, 19.9%, mostly because of one page where Patram got stuck. 4-bit was twice as fast (19 against 41 seconds) and used 8.9 GB instead of 11.7.
- **Flashcards:** 199 of 243 were supported by what Patram read. The app marked 29 with "check this" and dropped 15. Compared with the correct text instead, 80% of the cards shown hold up.
- **Honesty:** asked for a teacher's name that isn't on the page, Patram said so on 34 of 35 pages. On one it gave the name of a river project.

## Where it fails

- **Getting stuck.** On a page of binary sums, Patram repeated itself up to the length limit. It took 150 seconds and lost the end of the page.
- **Lines out of order.** On a two-column page and a badly tilted page, the lines came out mixed up. One Geography page has every word right but scores 50.7% wrong, because Patram took its four lists in another order than my correct text. If order is ignored, Patram found 94% of the words.
- **Small signs in maths.** `x^3 - 3x - 2` was read as `x^3 - 3x^2 - 2`, which changes the answer.
- **Numbers read as letters.** Mark allocations [15] and [10] became [IS] and [IO].
- **Our check trusts Patram.** If Patram misreads a sum, a card built on it still passes. One card says 170,000 x 1000 is $1,000,000.
- **One student, in English.** All 35 pages are my own notes, so other handwriting may do better or worse.

## What comes next

Check every label by hand. Read columns one at a time. Host Patram on a GPU so the website can read any photo. Try it with classmates and write down what they say. Later, try notes in Hindi and Kannada.
