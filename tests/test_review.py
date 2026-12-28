import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(not shutil.which("node"), reason="Node is not installed")
def test_flashcards_come_back_on_the_right_days():
    subprocess.run(["node", str(Path(__file__).with_name("review_test.js"))], check=True)
