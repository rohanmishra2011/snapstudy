# Correct text for each test page

One file per photo, with the same name. `eval/run_eval.py` compares Patram and Tesseract with these files.

**To check a label:** open the photo and the file side by side. Fix anything that differs from what is written on the page,
even if the page itself is wrong. Then change the first line to `status: checked by <your name>`.

- `--- text`: every word on the page as written, spelling mistakes included. Crossed-out words are left out.
- `--- facts`: short things a student would revise, copied exactly from the text. They must be read exactly to count.
- `--- diagram labels`: words inside a drawing, one per line.
- Maths is typed plainly: `x^3 - 3x - 2`, `H_0`, `(a)/(b)`, `->`.

The first 9 labels were drafted by Claude from the photos alone, without seeing Patram's answers. Claude had been told about four
mistakes Patram makes. Nobody has checked these labels yet.
