"""SnapStudy web server: the website plus a small job API.

    SNAPSTUDY_DEMO=1 uvicorn snapstudy.server:app --port 8000     # laptop, no GPU (run-1 transcriptions)
    uvicorn snapstudy.server:app --port 8000                      # GPU: loads Patram 1.5

Settings: SNAPSTUDY_QUANT=auto|none|4bit|8bit, SNAPSTUDY_SWAP=1 (keep only one model on the GPU at a time).

POST /api/jobs (multipart "files", optional stage="read") -> {"id"}; GET /api/jobs/{id} -> status, per-page progress and results.
POST /api/remake (JSON {"notes"}) -> {"id"}: new flashcards, quiz and drawings from notes the student has corrected.
Pages are processed one at a time on a single worker thread, because there is one GPU.
"""
from __future__ import annotations

import os
import queue
import threading
import time
import traceback
import uuid
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .generator import HeuristicGenerator, StudyGenerator
from .pipeline import StudyPipeline, load_images

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
DEMO = os.environ.get("SNAPSTUDY_DEMO") == "1"
MAX_PAGES = int(os.environ.get("SNAPSTUDY_MAX_PAGES", "20"))

app = FastAPI(title="SnapStudy")
jobs: dict[str, dict] = {}
work: "queue.Queue[str]" = queue.Queue()
state = {"pipeline": None, "info": {}, "error": None}


def _generator(default):
    """The open LLM named in SNAPSTUDY_WRITER writes the notes, cards, quiz and diagrams; without one, `default` does."""
    model = os.environ.get("SNAPSTUDY_WRITER")
    if not model:
        return default
    from .writer import OllamaWriter

    return OllamaWriter(model, os.environ.get("SNAPSTUDY_WRITER_URL", "http://localhost:11434"))


def _build_pipeline():
    if DEMO:
        from .demo import DemoReader

        reader = DemoReader(delay=float(os.environ.get("SNAPSTUDY_DEMO_DELAY", "0.8")))
        return StudyPipeline(reader, _generator(HeuristicGenerator())), reader.info
    from .reader import MODEL_ID, PatramReader, load_patram

    model, processor, info = load_patram(os.environ.get("PATRAM_MODEL", MODEL_ID),
                                         os.environ.get("SNAPSTUDY_QUANT", "auto"), os.environ.get("HF_TOKEN"))
    reader = PatramReader(model, processor, info)
    return StudyPipeline(reader, _generator(StudyGenerator(reader.chat))), info


def _worker():
    try:
        state["pipeline"], state["info"] = _build_pipeline()
    except Exception as e:  # noqa: BLE001 - surface load errors to /api/health
        state["error"] = f"{type(e).__name__}: {e}"
        traceback.print_exc()
        return
    while True:
        job = jobs[work.get()]
        job["status"] = "running"
        for i, run in enumerate(job.pop("_tasks")):
            page = job["pages"][i]

            def step(s, page=page):
                page["step"] = s

            try:
                page.update(run(state["pipeline"], step), status="done", step="done")
            except Exception as e:  # noqa: BLE001 - one bad page must not kill the job
                traceback.print_exc()
                page.update(status="error", step="error", error=f"{type(e).__name__}: {e}")
        job["status"] = "done"
        job["finished"] = time.time()


threading.Thread(target=_worker, daemon=True).start()


@app.get("/api/health")
def health():
    return {"ready": state["pipeline"] is not None, "error": state["error"], "demo": DEMO, "writer": os.environ.get("SNAPSTUDY_WRITER"), **state["info"]}


@app.post("/api/jobs")
async def create_job(files: list[UploadFile] = File(...), stage: str = Form("full")):
    images = []
    for f in files:
        data = await f.read()
        try:
            images += load_images(f.filename or "page", data)
        except Exception as e:  # noqa: BLE001
            raise HTTPException(400, f"Could not open {f.filename}: {e}") from e
    if not images:
        raise HTTPException(400, "No pages found.")
    images = images[:MAX_PAGES]
    method = "read_page" if stage == "read" else "process_page"
    return _queue([n for n, _ in images], [lambda pipe, step, n=n, img=img: getattr(pipe, method)(n, img, step) for n, img in images])


class Corrected(BaseModel):
    notes: str = Field(min_length=1, max_length=20_000)


@app.post("/api/remake")
def remake(body: Corrected):
    return _queue(["notes"], [lambda pipe, step: pipe.remake(body.notes, step)])


def _queue(names: list[str], tasks: list) -> dict:
    jid = uuid.uuid4().hex[:10]
    jobs[jid] = {"id": jid, "status": "queued", "created": time.time(), "_tasks": tasks,
                 "pages": [{"name": n, "status": "queued", "step": "queued"} for n in names]}
    work.put(jid)
    return {"id": jid, "pages": len(names)}


@app.get("/api/jobs/{jid}")
def get_job(jid: str):
    job = jobs.get(jid)
    if not job:
        raise HTTPException(404, "No such job")
    return {k: v for k, v in job.items() if not k.startswith("_")}


@app.get("/app")
def app_page():
    return FileResponse(FRONTEND / "app.html")


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


app.mount("/", StaticFiles(directory=FRONTEND), name="static")
