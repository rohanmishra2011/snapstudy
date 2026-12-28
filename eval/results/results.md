# SnapStudy evaluation results

Made by `python eval/run_eval.py --rescore` from the saved outputs. Newest output: 2026-12-28 10:14 UTC.

- **Pages with a photo and a label:** 35
- **Labels checked by a person:** 0 of 35. Claude drafted the labels from the photos, and the ones not yet checked make these results provisional.

## 1. Reading accuracy, Patram against Tesseract

| Reader | Pages | Characters wrong (CER) | Words wrong (WER) | Words found, any order | Key facts read exactly | Diagram labels found |
|---|---|---|---|---|---|---|
| Patram 1.5, decoder in 4-bit | 35 | 13.4% | 18.4% | 94.2% | 340 of 398 (85.4%) | 21 of 24 |
| Patram 1.5, decoder in 8-bit | 35 | 19.9% | 42.0% | 93.9% | 338 of 398 (84.9%) | 23 of 24 |
| Patram 1.5, full 16-bit | 0 | not run yet | not run yet | not run yet | not run yet | not run yet |
| Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened) | 9 | 10.9% | 16.9% | 92.5% | 89 of 105 (84.8%) | 22 of 24 |
| Tesseract (baseline) | 35 | 64.7% | 105.6% | 10.9% | 3 of 398 (0.8%) | 0 of 24 |

Lower is better for the first two, higher for the rest. An error rate can pass 100% when a reader adds a lot of text that isn't there.

Patram 1.5, decoder in 4-bit made fewer character mistakes than Tesseract on **35 of 35** pages.

**By subject**, for Patram 1.5, decoder in 4-bit:

| Subject | Pages | CER | WER | Key facts read exactly | Tesseract CER |
|---|---|---|---|---|---|
| Computer science | 5 | 14.6% | 19.8% | 51 of 59 (86.4%) | 67.0% |
| English | 10 | 16.2% | 20.4% | 93 of 111 (83.8%) | 63.3% |
| Geography | 9 | 14.0% | 16.6% | 97 of 104 (93.3%) | 63.2% |
| History | 3 | 3.7% | 7.6% | 30 of 36 (83.3%) | 63.9% |
| Maths | 5 | 7.8% | 19.3% | 43 of 54 (79.6%) | 74.0% |
| Physics | 3 | 12.9% | 21.4% | 26 of 34 (76.5%) | 61.5% |

## 2. What quantisation does to accuracy

| Patram's decoder | Same pages | CER | WER | Key facts | Mean time | Peak GPU memory | GPU |
|---|---|---|---|---|---|---|---|
| Patram 1.5, decoder in 8-bit | 35 | 19.9% | 42.0% | 84.9% | 41.2 s | 11.7 GB | Tesla T4 |
| Patram 1.5, decoder in 4-bit | 35 | 13.4% | 18.4% | 85.4% | 19.1 s | 8.9 GB | Tesla T4 |

The middle page (median CER): 7.4% for decoder in 8-bit, 7.4% for decoder in 4-bit.

**Pages where Patram got stuck repeating itself** and ran to the limit of 2,048 tokens: 02_physics_radiation_equations (decoder in 8-bit); 33_cs_hexadecimal_binary (decoder in 8-bit and decoder in 4-bit). One such page can move the whole average. Without them:

| Patram's decoder | Same pages | CER | WER | Key facts | Mean time |
|---|---|---|---|---|---|
| Patram 1.5, decoder in 8-bit | 33 | 13.2% | 19.1% | 86.7% | 26.6 s |
| Patram 1.5, decoder in 4-bit | 33 | 12.8% | 17.8% | 86.1% | 15.2 s |

## 3. Speed and cost

GPU: **Tesla T4**. Reader: Patram 1.5, decoder in 4-bit. Most GPU memory Patram used: 8.9 GB.

| What was timed | Pages | Mean per page | Median | Slowest | Pages per minute | Cost per 1,000 pages (Google Cloud, T4 GPU alone) | Cost per 1,000 pages (AWS g4dn.xlarge, whole machine with one T4) |
|---|---|---|---|---|---|---|---|
| text only | 35 | 19.1 s | 15.5 s | 150.4 s | 3.1 | $1.86 | $2.80 |
| text and diagrams | 35 | 21.7 s | 16.3 s | 150.8 s | 2.8 | $2.11 | $3.17 |
| whole study pack | 35 | 36.9 s | 32.6 s | 162.0 s | 1.6 | $3.59 | $5.39 |

One page at a time, no batching. Loading the models isn't counted. Cost = price per hour x mean seconds per page / 3,600 x 1,000, for a GPU that is kept busy.

- Google Cloud, T4 GPU alone: $0.35 per hour, on demand, Iowa (us-central1); the machine around the GPU costs extra. Seen 28 Dec 2026: https://cloud.google.com/products/compute/gpus-pricing
- AWS g4dn.xlarge, whole machine with one T4: $0.526 per hour, on demand, Linux, US East; price list kept by Vantage, not by AWS. Seen 27 Dec 2026: https://instances.vantage.sh/aws/ec2/g4dn.xlarge

## 4. Are the flashcards and quiz answers supported by the notes?

|  | Pages | Written | Supported by what Patram read | Shown with "check this" | Dropped, not shown | Shown and true to the real page |
|---|---|---|---|---|---|---|
| flashcards | 35 | 243 | 199 (81.9%) | 29 | 15 | 183 of 228 (80.3%) |
| quiz answers | 35 | 109 | 93 (85.3%) | 12 | 4 | 85 of 105 (81.0%) |

Supported means at least 70% of the answer's main words are in the text Patram read, and every number and formula matches. The last column repeats the word and number test against the correct label instead, so it also catches cards copied from a misreading. Questions thrown away for bad form are not counted.

## 5. Does Patram admit when something isn't on the page?

| Reader | Pages | Said it isn't there |
|---|---|---|
| Patram 1.5, decoder in 4-bit | 35 | 34 of 35 |
| Patram 1.5, decoder in 8-bit | 35 | 34 of 35 |
| Patram 1.5, 4-bit, first run of 21 Dec (photos not straightened) | 9 | 9 of 9 |

Question on every page: "What is the name of the teacher who wrote this page?" No page has the answer. Marked by looking for words such as null, none or not; read the saved answers to check.

**Pages where it gave a name anyway:** 29_geography_climate_change (decoder in 4-bit, decoder in 8-bit).

## 6. Public benchmark: IAM handwritten lines

| Reader | Lines | CER | WER |
|---|---|---|---|
| Patram 1.5, decoder in 4-bit | 100 | 2.9% | 7.6% |
| Tesseract (baseline) | 100 | 46.2% | 86.6% |

Lines spread evenly over the test split of https://huggingface.co/datasets/Teklia/IAM-line. IAM is neat English handwriting cut into single lines, so it is easier in some ways than a tilted page of class notes, and it has no maths or diagrams. That is why our own pages are the main test. Punctuation is spaced the same way in both texts. Our text clean-up makes these numbers not directly comparable with published ones.

## 7. Every page

Patram here is: Patram 1.5, decoder in 4-bit.

| Page | Label | Patram CER | Patram WER | Key facts | Tesseract CER | Patram time |
|---|---|---|---|---|---|---|
| 01_cs_compression_adc_unicode | unchecked | 18.7% | 23.2% | 11 of 12 | 58.8% | 21.6 s |
| 02_physics_radiation_equations | unchecked | 26.4% | 29.7% | 9 of 11 | 74.4% | 18.2 s |
| 03_cs_cpu_diagram | unchecked | 0.5% | 3.0% | 11 of 12 | 68.0% | 14.2 s |
| 04_maths_factor_theorem | unchecked | 13.1% | 21.5% | 9 of 12 | 75.2% | 30.1 s |
| 05_physics_stars_hubble | unchecked | 6.0% | 22.7% | 9 of 11 | 63.6% | 18.1 s |
| 06_history_vietnam_timeline | unchecked | 0.8% | 3.5% | 10 of 12 | 60.7% | 16.1 s |
| 07_cs_packet_encryption | unchecked | 24.9% | 32.1% | 10 of 11 | 70.4% | 15.9 s |
| 08_english_summary_writers_effect | unchecked | 2.0% | 9.7% | 9 of 12 | 61.4% | 10.9 s |
| 09_cs_input_output_sensors | unchecked | 1.3% | 3.3% | 11 of 12 | 71.4% | 17.0 s |
| 10_english_lit_essay_start | unchecked | 22.0% | 28.1% | 5 of 10 | 58.8% | 25.4 s |
| 11_english_lit_essay_community | unchecked | 23.6% | 27.4% | 8 of 10 | 67.2% | 19.8 s |
| 12_english_lit_essay_night | unchecked | 16.5% | 19.5% | 9 of 11 | 56.6% | 17.9 s |
| 13_english_lit_essay_identity | unchecked | 16.0% | 21.3% | 7 of 12 | 66.3% | 20.7 s |
| 14_english_lit_essay_conclusion | unchecked | 0.0% | 0.0% | 10 of 10 | 53.3% | 11.3 s |
| 15_maths_integration_powers | unchecked | 5.6% | 60.0% | 9 of 10 | 85.6% | 16.1 s |
| 16_maths_integration_standard_results | unchecked | 11.1% | 23.1% | 7 of 10 | 79.6% | 17.7 s |
| 17_maths_integration_trig_and_curve | unchecked | 7.0% | 28.0% | 8 of 11 | 80.4% | 20.7 s |
| 18_maths_factorising_cubic | unchecked | 0.9% | 4.8% | 10 of 11 | 58.0% | 15.5 s |
| 19_english_lit_essay_plan | unchecked | 30.4% | 23.9% | 11 of 11 | 71.4% | 12.5 s |
| 20_english_lit_evidence_steps | unchecked | 8.9% | 12.9% | 12 of 12 | 71.8% | 8.0 s |
| 21_english_writing_formats | unchecked | 3.8% | 12.1% | 11 of 12 | 67.5% | 15.3 s |
| 22_english_interview_article | unchecked | 26.8% | 35.7% | 11 of 11 | 78.6% | 10.1 s |
| 23_geography_deforestation | unchecked | 50.7% | 42.4% | 12 of 12 | 58.6% | 9.7 s |
| 24_geography_volcanic_hazards | unchecked | 0.8% | 4.7% | 9 of 11 | 49.8% | 9.0 s |
| 25_geography_population_policy | unchecked | 3.1% | 5.7% | 11 of 12 | 67.6% | 13.9 s |
| 26_geography_antarctica_climate | unchecked | 2.6% | 22.5% | 8 of 10 | 66.1% | 9.0 s |
| 27_geography_antarctica_threats | unchecked | 13.4% | 21.3% | 12 of 12 | 63.1% | 10.2 s |
| 28_geography_rivers_coasts | unchecked | 16.7% | 18.5% | 12 of 12 | 69.7% | 14.1 s |
| 29_geography_climate_change | unchecked | 37.7% | 32.9% | 12 of 12 | 51.2% | 10.8 s |
| 30_geography_coral_reefs | unchecked | 0.5% | 3.6% | 10 of 12 | 66.2% | 11.2 s |
| 31_geography_drainage_basins | unchecked | 1.1% | 5.7% | 11 of 11 | 74.0% | 9.4 s |
| 32_physics_solar_system | unchecked | 7.4% | 14.4% | 8 of 12 | 49.9% | 16.2 s |
| 33_cs_hexadecimal_binary | unchecked | 22.4% | 28.9% | 8 of 12 | 72.7% | 150.4 s |
| 34_history_germany_treaties | unchecked | 5.4% | 8.8% | 10 of 12 | 59.0% | 15.4 s |
| 35_history_germany_1918 | unchecked | 5.3% | 11.1% | 10 of 12 | 70.3% | 17.4 s |

## How the text is compared

1. Code fences, HTML tags, Markdown marks (# * ` |) and bullet signs at the start of a line are removed.
2. Patram's own picture captions, such as [Figure: ...], are removed. Diagram labels are scored separately.
3. The notebook's printed DATE box is removed.
4. LaTeX is turned into plain maths: \frac{a}{b} becomes a/b, x^{2} becomes x^2, \times becomes x, \int becomes ∫, \alpha becomes α. x^(n+1) and x^{n+1} count as the same.
5. All arrows become one arrow. Curly quotes and long dashes become plain ones. A list number written 1) or 1. counts as the same.
6. Letters are made lower case, and extra spaces are removed, including spaces around + - = / ^ _, after ∫ and ±, before °, inside brackets and before , ; : ? !
7. Spelling, numbers, signs, brackets and punctuation are left alone, so mistakes in them count.

The same clean-up is used for the label, for Patram and for Tesseract. The code is in `eval/scoring.py`.
