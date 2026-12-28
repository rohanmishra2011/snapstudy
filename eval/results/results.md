# SnapStudy evaluation results

Made by `python eval/run_eval.py --rescore` from the saved outputs. Newest output: 2026-12-28 07:24 UTC.

- **Pages with a photo and a label:** 35
- **Labels checked by a person:** 0 of 35. Claude drafted the labels from the photos, and the ones not yet checked make these results provisional.

## 1. Reading accuracy, Patram against Tesseract

| Reader | Pages | Characters wrong (CER) | Words wrong (WER) | Words found, any order | Key facts read exactly | Diagram labels found |
|---|---|---|---|---|---|---|
| Patram 1.5, decoder in 4-bit | 0 | not run yet | not run yet | not run yet | not run yet | not run yet |
| Patram 1.5, decoder in 8-bit | 0 | not run yet | not run yet | not run yet | not run yet | not run yet |
| Patram 1.5, full 16-bit | 0 | not run yet | not run yet | not run yet | not run yet | not run yet |
| Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened) | 9 | 10.9% | 16.9% | 92.5% | 89 of 105 (84.8%) | 22 of 24 |
| Tesseract (baseline) | 9 | 66.1% | 105.0% | 13.0% | 2 of 105 (1.9%) | 0 of 24 |

Lower is better for the first two, higher for the rest. An error rate can pass 100% when a reader adds a lot of text that isn't there.

The Tesseract row uses the same 9 photos as Patram. Over all 35 photos Tesseract's CER is 65.2%, its WER is 106.3%, and it read 6 of 398 key facts exactly.

Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened) made fewer character mistakes than Tesseract on **9 of 9** pages.

**By subject**, for Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened):

| Subject | Pages | CER | WER | Key facts read exactly | Tesseract CER |
|---|---|---|---|---|---|
| Computer science | 4 | 12.6% | 17.6% | 44 of 47 (93.6%) | 67.4% |
| English | 1 | 2.0% | 9.7% | 9 of 12 (75.0%) | 61.4% |
| History | 1 | 0.8% | 3.5% | 10 of 12 (83.3%) | 60.7% |
| Maths | 1 | 14.2% | 24.6% | 8 of 12 (66.7%) | 71.5% |
| Physics | 2 | 16.5% | 25.9% | 18 of 22 (81.8%) | 65.9% |

## 2. What quantisation does to accuracy

Not run yet. It needs the same pages read twice, in 4-bit and in 8-bit (or full 16-bit on a GPU with 20 GB or more).

## 3. Speed and cost

GPU: **Tesla T4**. Reader: Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened).

| What was timed | Pages | Mean per page | Median | Slowest | Pages per minute | Cost per 1,000 pages (Google Cloud, T4 GPU alone) | Cost per 1,000 pages (AWS g4dn.xlarge, whole machine with one T4) |
|---|---|---|---|---|---|---|---|
| text only | 9 | 18.2 s | 17.5 s | 29.6 s | 3.3 | $1.77 | $2.66 |
| text and diagrams | 0 | not run yet | not run yet | not run yet | not run yet | not run yet | not run yet |
| whole study pack | 0 | not run yet | not run yet | not run yet | not run yet | not run yet | not run yet |

One page at a time, no batching. Loading the models isn't counted. Cost = price per hour x mean seconds per page / 3,600 x 1,000, for a GPU that is kept busy.

- Google Cloud, T4 GPU alone: $0.35 per hour, on demand, Iowa (us-central1); the machine around the GPU costs extra. Seen 28 Dec 2026: https://cloud.google.com/products/compute/gpus-pricing
- AWS g4dn.xlarge, whole machine with one T4: $0.526 per hour, on demand, Linux, US East; price list kept by Vantage, not by AWS. Seen 27 Dec 2026: https://instances.vantage.sh/aws/ec2/g4dn.xlarge

## 4. Are the flashcards and quiz answers supported by the notes?

These are the packs saved for the website: Qwen3 4B wrote them on a laptop from Patram's first run. The live pipeline on a GPU has not been run yet, so there is no writing time here.

|  | Pages | Written | Supported by what Patram read | Shown with "check this" | Dropped, not shown | Shown and true to the real page |
|---|---|---|---|---|---|---|
| flashcards | 9 | 70 | 61 (87.1%) | 7 | 2 | 62 of 68 (91.2%) |
| quiz answers | 9 | 30 | 28 (93.3%) | 1 | 1 | 27 of 29 (93.1%) |

Supported means at least 70% of the answer's main words are in the text Patram read, and every number and formula matches. The last column repeats the word and number test against the correct label instead, so it also catches cards copied from a misreading. Questions thrown away for bad form are not counted.

## 5. Does Patram admit when something isn't on the page?

| Reader | Pages | Said it isn't there |
|---|---|---|
| Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened) | 9 | 9 of 9 |

Question on every page: "What is the name of the teacher who wrote this page?" No page has the answer. Marked by looking for words such as null, none or not; read the saved answers to check.

## 6. Public benchmark: IAM handwritten lines

Not run yet.

## 7. Every page

Patram here is: Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened).

| Page | Label | Patram CER | Patram WER | Key facts | Tesseract CER | Patram time |
|---|---|---|---|---|---|---|
| 01_cs_compression_adc_unicode | unchecked | 14.9% | 18.5% | 12 of 12 | 62.4% | 21.4 s |
| 02_physics_radiation_equations | unchecked | 26.4% | 29.7% | 9 of 11 | 72.7% | 17.5 s |
| 03_cs_cpu_diagram | unchecked | 0.5% | 3.0% | 11 of 12 | 68.0% | 15.0 s |
| 04_maths_factor_theorem | unchecked | 14.2% | 24.6% | 8 of 12 | 71.5% | 29.6 s |
| 05_physics_stars_hubble | unchecked | 6.0% | 22.7% | 9 of 11 | 58.6% | 19.8 s |
| 06_history_vietnam_timeline | unchecked | 0.8% | 3.5% | 10 of 12 | 60.7% | 16.6 s |
| 07_cs_packet_encryption | unchecked | 27.5% | 35.8% | 10 of 11 | 72.7% | 14.8 s |
| 08_english_summary_writers_effect | unchecked | 2.0% | 9.7% | 9 of 12 | 61.4% | 11.8 s |
| 09_cs_input_output_sensors | unchecked | 1.4% | 4.4% | 11 of 12 | 69.2% | 17.6 s |

## How the text is compared

1. Code fences, HTML tags, Markdown marks (# * ` |) and bullet signs at the start of a line are removed.
2. Patram's own picture captions, such as [Figure: ...], are removed. Diagram labels are scored separately.
3. The notebook's printed DATE box is removed.
4. LaTeX is turned into plain maths: \frac{a}{b} becomes a/b, x^{2} becomes x^2, \times becomes x, \int becomes ∫, \alpha becomes α. x^(n+1) and x^{n+1} count as the same.
5. All arrows become one arrow. Curly quotes and long dashes become plain ones. A list number written 1) or 1. counts as the same.
6. Letters are made lower case, and extra spaces are removed, including spaces around + - = / ^ _, after ∫ and ±, before °, inside brackets and before , ; : ? !
7. Spelling, numbers, signs, brackets and punctuation are left alone, so mistakes in them count.

The same clean-up is used for the label, for Patram and for Tesseract. The code is in `eval/scoring.py`.
