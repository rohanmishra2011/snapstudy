# Photos to try on the website

These 35 photos work on [snapstudy-self.vercel.app](https://snapstudy-self.vercel.app/app). No other photos do. They are the whole test set, good pages and bad.

1. Click a photo, then click **Download raw file** (the arrow at the top right).
2. Open the [app](https://snapstudy-self.vercel.app/app) and drop the photo anywhere on the page, or press **Add pages**.
3. Look at the notes, the flashcards, the quiz, **Learn**, and **What Patram read**.

**Use the downloaded file as it is.** The website recognises a photo by its exact file, so a screenshot, a resized copy or one sent over WhatsApp
won't match.

**What you see is a saved result.** Patram read pages 01 to 09 on 21 December 2026 and pages 10 to 35 on 28 December, on a free Colab T4. Qwen3 4B
wrote the study packs from those readings. The website shows them again. It is not reading your upload live.

**Why only these?** Patram needs a GPU with about 16 GB of memory. The free website has no GPU, and Google's rules for free Colab don't allow
running a website from it. To run Patram live on any photo, use [the notebook](../colab/snapstudy_colab.ipynb).

## Where to start

| Photo | Subject | Good for seeing |
|---|---|---|
| `01_cs_compression_adc_unicode.jpg` | Computer science | Sums, notes in the margin, crossed-out words |
| `02_physics_radiation_equations.jpg` | Physics | Nuclear equations, and two columns that Patram mixed up |
| `03_cs_cpu_diagram.jpg` | Computer science | A drawing, read again and drawn again |
| `04_maths_factor_theorem.jpg` | Maths | Patram's weakest subject, with a warning and "check this" cards |
| `05_physics_stars_hubble.jpg` | Physics | Arrow chains turned into diagrams |
| `06_history_vietnam_timeline.jpg` | History | A page of dates turned into a table |
| `07_cs_packet_encryption.jpg` | Computer science | A badly tilted photo |
| `08_english_summary_writers_effect.jpg` | English | Marks like [15] read as [IS], with a warning |
| `09_cs_input_output_sensors.jpg` | Computer science | Long lists |
| `14_english_lit_essay_conclusion.jpg` | English | A page read with no mistakes |
| `23_geography_deforestation.jpg` | Geography | Every word right, with the lists in a different order |
| `25_geography_population_policy.jpg` | Geography | A misread sum that got past our check |
| `26_geography_antarctica_climate.jpg` | Geography | Numbers and units |
| `33_cs_hexadecimal_binary.jpg` | Computer science | The page where Patram got stuck, with its warning |

The other photos are more English, Maths, Geography, Physics and History. [Every page's score](../eval/results/results.md#7-every-page) is in the results.
