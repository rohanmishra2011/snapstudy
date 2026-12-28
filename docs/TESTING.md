# How we tested SnapStudy

[Back to the main page](../README.md)

![35 photos go to Patram and to Tesseract. Both are cleaned up the same way and compared with the correct text](diagrams/evaluation.png)

- **The pages.** 35 photos of one student's own notes in Computer Science, Physics, Maths, History, Geography and English. They were
  photographed on a phone and not cleaned up. Pages 1 to 9 were used while we built the app. Pages 10 to 35 are new, and no
  result here uses a change we made after seeing them.
- **The correct text.** One file for each page in [`eval/labels`](../eval/labels/), with 10 to 12 key facts that must be read exactly. The labels
  are drafts by Claude, and each file says `unchecked` until a person has compared it with the photo.
- **The baseline.** Tesseract reads the same photos and is scored in the same way.
- **The same clean-up for everyone.** Layout marks and different ways of typing the same maths don't count as mistakes. Spelling, numbers and signs
  do. The rules are printed in the [results file](../eval/results/results.md).
- **A public benchmark.** 100 lines from the test part of the IAM handwriting set, so that our result doesn't rest only on our own pages. We use
  [Teklia's copy](https://huggingface.co/datasets/Teklia/IAM-line), which its page lists under the MIT licence. Nothing was trained on it.
- **Raw answers are kept.** Everything the models said is in [`eval/outputs`](../eval/outputs/). The script can stop and carry on, and
  `--rescore` works out every number again without a GPU.

## All the tests, and what came out

| Date | What we tested | Result |
|---|---|---|
| 21 Dec | Can Patram run on a free 16 GB GPU? | Yes, with the decoder in 4-bit and the vision encoder in 16-bit. All of it in 4-bit crashes |
| 21 Dec | BharatGen's own sample, an electricity bill | Every field in the official example was read |
| 21 Dec | Reading 9 pages of real notes | 14 of 18 points (78%). 5 pages near perfect, 4 usable, none failed |
| 21 Dec | Key terms straight from the photo | 10 of 18 (56%), with junk pairs, broken JSON and one answer that repeated for 147 seconds |
| 21 Dec | Describing drawings | 16 of 18 (89%). It found all 11 labels of a CPU drawing that a normal reading had squashed into one line |
| 21 Dec | A question the page can't answer | 18 of 18. It never made up a name |
| 28 Dec | Error rates on the same 9 readings, against Tesseract | 10.9% of characters wrong, against 66.1% |
| 28 Dec | Are the saved flashcards and answers supported? | 61 of 70 flashcards and 28 of 30 quiz answers |
| 28 Dec | Patram in 4-bit on all 35 pages, straightened | 13.4% of characters wrong, 340 of 398 key facts right. Tesseract: 64.7% and 3 of 398 |
| 28 Dec | The first 9 pages again, now straightened | 11.2%, against 10.9% before. Straightening made no clear difference on these pages |
| 28 Dec | A whole study pack on one T4, reading then writing | 36.9 seconds a page over 35 pages |
| 28 Dec | 8-bit against 4-bit, 35 pages | No clear difference: 7.4% on the middle page in both. 8-bit took twice as long and got stuck on two pages |
| 28 Dec | Public benchmark: 100 lines of IAM | 2.9% of characters wrong. Tesseract: 46.2% |
| 28 Dec | Are the new flashcards and answers supported? | 199 of 243 flashcards and 93 of 109 quiz answers |
| 28 Dec | A question the page can't answer, 35 pages | 34 of 35. On one page Patram gave a river project's name as the teacher |
| Every change | 34 automatic tests for scoring, checks, repeats, review dates, sign-in, the photos to try and resuming | All pass |
| 28 Dec | The website in a hidden browser, on desktop and phone sizes | No page errors |
| | Full 16-bit Patram, which needs a bigger GPU | not run |
| | Feedback from other students | not collected yet |

The points from 21 December (0 wrong, 1 partly right, 2 right) were given by Claude after comparing each answer with the photo. The student has not
confirmed them. The full log, page by page, is in [`development/EVAL_LOG.md`](../development/EVAL_LOG.md).
