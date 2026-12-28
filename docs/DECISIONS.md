# Decisions, and why we made them

Each decision comes from the code or from the [testing log](../development/EVAL_LOG.md). Where we have no test behind a choice, it says so.

## Before building

**1. Test Patram on real notes first (21 Dec).** The app depends on Patram reading messy handwriting. We gave it 9 photos of real notes before
writing any app code. The rule was set in advance: build it if most pages could be read, and otherwise train Patram on handwriting. Result: 5 pages near
perfect, 4 usable, none failed. We built it.

**2. Use photos as they are.** Tilted pages, shadows, desk clutter and crossed-out words stay in the test set, because that is what students will send.

**3. Use a free GPU.** We wanted a cost that a school could pay. Kaggle would not start a GPU for a new account, so we moved to Google Colab's free T4,
which has 16 GB.

## Reading the page

**4. Shrink only half of Patram.** At full size Patram doesn't fit in 16 GB. Shrinking all of it to 4-bit crashes in the vision encoder. Only the text
decoder is in 4-bit, and the vision encoder and projector stay in 16-bit. We tested 4-bit against 8-bit on 35 pages and found no clear difference
in accuracy. 4-bit took 19 seconds a page and 8-bit took 41, so we use 4-bit. Full 16-bit doesn't fit, so we haven't compared with it.

**5. Use BharatGen's own prompt.** "Parse this document to Markdown." is one of the phrases Patram was trained on. Patram always picks its most likely
next word (greedy decoding), so the same photo gives the same answer.

**6. Straighten the photo first.** On the most tilted page, the top paragraph came back with its lines in the wrong order. The code tries every half degree up
to 15 degrees each way and keeps the angle where the lines are clearest. It leaves the page alone unless the new angle is at least 5% better, and it
ignores turns under 1 degree, which would only blur the photo. We read the first 9 pages with and without it: 11.2% and 10.9% of characters
wrong. So it made no clear difference there. We keep it because it is quick and makes the photo easier to read beside the notes.

**7. Ask about drawings separately.** The normal reading turned a CPU drawing into one line and lost three labels. A second question about the drawing
found all 11. It costs a second reading, so it is only asked when the first answer mentions a figure.

**8. Cut out repeats.** One answer repeated the same item until it hit the length limit, after 147 seconds. Four or more of the same line in a row are
now cut to one. On 28 Dec Patram got stuck on a page of binary sums, and in 8-bit it repeated a group of lines and a piece inside one line, which
the check missed. It now cuts both.

**9. Warn about risky pages.** Maths signs and numbers in brackets were Patram's weak spots. Those pages carry a warning that says what to check.

## Writing the study pack

**10. Two steps, two models.** Making key terms straight from the photo scored 56%, with junk pairs and broken JSON. Reading the page scored 78%. So Patram
reads, and a text model writes from that text.

**11. Qwen3 4B as the writer.** It is open (Apache 2.0), small, and runs on a laptop through Ollama. The code can also use Patram's own decoder as the
writer when no other model is set. We have not measured one against the other, or tried Qwen against other models.

**12. The writer never sees the photo.** It gets only Patram's text, so there is one text to check everything against.

**13. Fixed answers.** The writer runs at temperature 0 with a fixed seed, and must answer in a set JSON form. The same page gives the same pack, and an answer
can be saved and used again.

**14. Let code do what code can do.** A page of dated events becomes a table by code. A line written with arrows becomes a drawing by code. Neither needs a
model, so neither can be changed by one.

**15. Shuffle quiz answers in code.** The model says which answer is right, and the code decides the order. When the model had to number the options itself, it
sometimes gave the wrong number.

## Checking it

**16. Check with code.** The main words, numbers and formulas of each claim are compared with Patram's text. At 70% or more it is shown, from 40% to
70% it gets a warning, and below 40% it is dropped. Long words may differ a little in spelling. We chose these limits by hand and have not tuned them.

**17. Numbers and formulas are checked apart from words.** A card can have every word right and one wrong date. That card gets a warning.

**18. Trim instead of delete.** When the writer adds its own explanation to a real term, the explanation goes and the term stays.

**19. Give back what was left out.** Any line of the page that is missing from the notes is added at the end, in the student's words.

**20. Show where each answer came from.** Every card and question links to the line of the page it came from, or says that no single line matches. If the line
comes from Patram's description of a drawing, it says so. One card with names the student never wrote got past our checks this way, so the label matters.

**21. Throw away unfair questions.** "What happened in 1954?" has two right answers when the notes hold two events for 1954. The code looks for this.

## The website

**22. Notes stay in the browser, and sign-in is optional.** Notes are kept on the student's device (IndexedDB), so there is no store of student notes to
protect. Anyone can use the app without signing in. Signing in with Google only shows a name and keeps two people's notes apart on one computer. We
read Google's answer in the browser and don't check it on a server, because nothing is unlocked by it. The catch is that notes don't move between devices.

**23. No framework.** The site is plain HTML, CSS and JavaScript with no build step, so it can be served by the same small server or by any web host.

**24. An honest hosted site.** There is no GPU behind the public website. It recognises our 35 test photos by their exact file and shows the packs that
were really made for them. It refuses anything else, and it says why. We looked at running it from free Colab, but Google's rules don't allow a website
to be hosted there.

**25. Let students fix mistakes.** The notes can be edited on the page, and new cards made from them. Cards that come out the same keep their progress,
so fixing one word doesn't undo a week of revision.

**26. Lessons without a model.** Many lesson checks (dates, missing steps, terms, headings) are cut from lines already in the notes. Lines marked "check this"
are shown but never asked about.

**27. Review after 1, 3, 7 and 16 days.** A missed card comes back the next day and starts again. The gaps are a simple fixed list, so a student can see why a card
is back.

## Testing it

**28. Tesseract as the baseline.** It is free, well known and runs without a GPU. It is made for print, so it is a low bar for handwriting. We say so
beside the result.

**29. Labels from the photos only.** The correct text was drafted from the photos by Claude, without Patram's answers in view. Copying Patram's
answer and correcting it would hide its mistakes. For the first 9 pages, Claude had been told about four known mistakes.

**30. Count exact facts as well as letters.** One wrong sign in a formula hardly moves an error rate, but it changes the answer. So each page has 10 to 12
facts that count only if they are read exactly.

**31. One clean-up for every reader.** `x^{2}`, `x²` and `x^2` are the same thing. The label, Patram and Tesseract all go through the same rules. The
rules were widened on 28 Dec to cover integrals and degrees, before Patram had read any of the new pages.

**32. IAM as the public benchmark.** It is well-known English handwriting. It has no maths or drawings and comes as single lines, so our own pages stay the main
test. We first planned to use GNHK, but its download page is gone.

**33. Keep every raw answer.** Anyone can work out the results again with one command and no GPU.
