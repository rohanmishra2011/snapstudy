# Correct text for each test page

One file per photo, with the same name. `eval/run_eval.py` compares Patram and Tesseract with these files.

**To check a label:** open the photo and the file side by side. Fix anything that differs from what is written on the page,
even if the page itself is wrong. Then change the first line to `status: checked by <your name>`.

- `--- text`: every word on the page as written, spelling mistakes included. Crossed-out words are left out.
- `--- facts`: short things a student would revise, copied exactly from the text. They must be read exactly to count.
- `--- diagram labels`: words inside a drawing, one per line.
- Maths is typed plainly: `x^3 - 3x - 2`, `H_0`, `(a)/(b)`, `->`.

- **Crossed-out and added words:** anything crossed out is left out. A word added above the line goes where its arrow points,
  or where it sits if there is no arrow.
- If a photo also shows part of the next page, that part is left out.

All 35 labels were drafted by Claude from the photos alone, without seeing Patram's answers. For the first 9, Claude had been
told about four mistakes Patram makes. **Nobody has checked these labels yet.** Each file says `status: unchecked` until someone does.

## Please look at these first

| Page | What was hard to read |
|---|---|
| 10 | A long note at the top right was placed after "relentless work". The poet's name is spelled three ways on the page. |
| 11 | "enjambment form" and the three stars at the end of the first paragraph |
| 12 | The added sentence "The repetition shows..." was placed after "tasks" |
| 15, 17, 18 | A full-size 3 after x was read as a power: x^3 |
| 18 | The page seems to say ±15 twice and never ±5 |
| 21 | "speaki" is cut off at the edge of the photo |
| 25 | The bottom number was read as 5,000,000 |
| 26 | -28 C, -43.5C, -10, and 8C to -60C |
| 28 | "Himalaya ice and snow" and "50-60m deep" |
| 35 | "Repubi" is an unfinished word on the page |
