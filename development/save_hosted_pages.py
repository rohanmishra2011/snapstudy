"""Save the nine test pages' finished packs for the hosted website, which has no GPU to make them.

Start the server first (see README), then: python development/save_hosted_pages.py [http://127.0.0.1:8765]
Writes frontend/saved/<sha256 of the picture, first 16 characters>.json, which js/app.js looks up when it runs hosted.
"""
import hashlib
import json
import sys
import time
import urllib.request
import uuid
from pathlib import Path

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
FRONTEND = Path(__file__).resolve().parents[1] / "frontend"
OUT = FRONTEND / "saved"


def get(url, body=None, headers=None):
    with urllib.request.urlopen(urllib.request.Request(url, body, headers or {})) as r:
        return json.load(r)


OUT.mkdir(exist_ok=True)
for f in sorted((FRONTEND / "assets" / "notes").glob("*.jpg")):
    data, edge = f.read_bytes(), uuid.uuid4().hex
    body = (f'--{edge}\r\nContent-Disposition: form-data; name="files"; filename="{f.name}"\r\n'
            "Content-Type: image/jpeg\r\n\r\n").encode() + data + f"\r\n--{edge}--\r\n".encode()
    job = get(f"{BASE}/api/jobs", body, {"Content-Type": f"multipart/form-data; boundary={edge}"})["id"]
    while (state := get(f"{BASE}/api/jobs/{job}"))["status"] != "done":
        time.sleep(0.5)
    page = state["pages"][0]
    if page["status"] != "done" or page.get("writer_error"):
        sys.exit(f"{f.name} did not finish: {page.get('error') or page.get('writer_error')}")
    (OUT / f"{hashlib.sha256(data).hexdigest()[:16]}.json").write_text(json.dumps(page, ensure_ascii=False))
    print(f.name, len(page["flashcards"]), "cards,", len(page["quiz"]), "questions")
