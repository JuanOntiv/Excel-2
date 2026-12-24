"""El día de la aplicación no depende de la zona horaria del servidor."""
import os
from pathlib import Path
import subprocess
import sys

import pytest

BACKEND = Path(__file__).resolve().parents[1] / "backend"
CODE = """
import app.core.config
from datetime import datetime
print(datetime.fromtimestamp(1798082220).isoformat())
"""


def _run(timezone):
    env = {**os.environ, "TZ": "UTC"}
    env.pop("APP_TIMEZONE", None)
    if timezone is not None:
        env["APP_TIMEZONE"] = timezone
    return subprocess.run([sys.executable, "-c", CODE], cwd=BACKEND, env=env, capture_output=True, text=True)


@pytest.mark.parametrize("timezone,expected", [
    (None, "2026-12-23T21:17:00"),  # En UTC ya es 24 de diciembre.
    ("UTC", "2026-12-24T03:17:00"),
])
def test_process_uses_the_application_timezone(timezone, expected):
    result = _run(timezone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == expected


def test_unknown_timezone_stops_startup():
    result = _run("America/No_Existe")
    assert result.returncode != 0
    assert "APP_TIMEZONE" in result.stderr
