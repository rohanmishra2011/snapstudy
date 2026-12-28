# Run it yourself

[Back to the main page](../README.md)

| What you want | What to do | What you need |
|---|---|---|
| Look at the app | Open the [website](https://snapstudy-self.vercel.app) and choose **Try three sample pages**, or add a photo from [`photos-to-try`](../photos-to-try/) | A browser |
| Check our results | `python eval/run_eval.py --rescore` | Python 3 only, no GPU, nothing to install |
| Run it live on your own page | Open [the notebook](../colab/snapstudy_colab.ipynb) in Google Colab and run cells 1 to 8. It tests one page from photo to flashcards, then opens the app inside the notebook | A free T4 GPU and a Hugging Face token with access to Patram |
| Run the whole evaluation again | Cells 9 to 11 of the notebook, or `python eval/run_eval.py` | A GPU with 16 GB |
| Run the tests | `python -m pytest -q tests` | Python 3, Node |
| Run the app on a laptop | The commands below | Python 3 |

## Commands for a laptop or a GPU machine

```bash
# Laptop, no GPU: Patram's saved readings of the first nine test pages
pip install -r backend/requirements-demo.txt
cd backend
SNAPSTUDY_DEMO=1 uvicorn snapstudy.server:app --port 8000
```

```bash
# GPU: live Patram, with Qwen3 4B as the writer
pip install -r backend/requirements.txt
ollama pull qwen3:4b-instruct
cd backend
HF_TOKEN=... SNAPSTUDY_WRITER=qwen3:4b-instruct uvicorn snapstudy.server:app --port 8000
```

Then open http://localhost:8000.

| Setting | What it does |
|---|---|
| `SNAPSTUDY_QUANT` | `auto`, `none`, `8bit` or `4bit`. Auto picks 4-bit when the GPU has less than 22 GB |
| `SNAPSTUDY_WRITER` | The Ollama model that writes the study pack. It works with `SNAPSTUDY_DEMO=1` too |
| `SNAPSTUDY_SWAP=1` | Keeps only one model on the GPU at a time, for when both don't fit. It does nothing in 8-bit, because an 8-bit model can't be moved |
| `SNAPSTUDY_MAX_PAGES` | Most pages in one upload (20) |
| `SNAPSTUDY_CACHE` | Where the writer's answers are kept. Use a new folder when you time it |
