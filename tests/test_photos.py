"""The photos we give the judges must open on the hosted website, which looks a photo up by its exact file."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAVED = ROOT / "frontend" / "saved"


def test_every_photo_to_try_has_a_saved_result():
    copies = json.loads((SAVED / "copies.json").read_text())
    photos = [*(ROOT / "photos-to-try").glob("*.jpg"), *(ROOT / "development" / "01_reading_test" / "test_pages").glob("*.jpg")]
    assert len(photos) >= 18
    for f in photos:
        key = hashlib.sha256(f.read_bytes()).hexdigest()[:16]
        page = json.loads((SAVED / f"{copies.get(key, key)}.json").read_text())
        assert page["name"] == f.name and page["notes"] and (page["flashcards"] or page["quiz"])
