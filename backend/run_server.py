"""Launch the SmartCart FastAPI backend cleanly on port 8000."""
import os
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent
VENV_SITE = BACKEND_DIR / ".venv" / "Lib" / "site-packages"

os.chdir(BACKEND_DIR)

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if VENV_SITE.exists() and str(VENV_SITE) not in sys.path:
    sys.path.append(str(VENV_SITE))

existing_pp = os.environ.get("PYTHONPATH", "")
pp_parts = [str(BACKEND_DIR)]
if VENV_SITE.exists():
    pp_parts.append(str(VENV_SITE))
if existing_pp:
    pp_parts.append(existing_pp)
os.environ["PYTHONPATH"] = os.pathsep.join(pp_parts)

import uvicorn  # noqa: E402


if __name__ == "__main__":
    use_reload = "--reload" in sys.argv
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=use_reload)
