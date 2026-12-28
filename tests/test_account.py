import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(not shutil.which("node"), reason="Node is not installed")
def test_sign_in_is_optional_and_keeps_only_a_name():
    subprocess.run(["node", str(Path(__file__).with_name("account_test.js"))], check=True)
