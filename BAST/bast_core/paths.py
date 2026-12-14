from __future__ import annotations

import os
from pathlib import Path

def data_root() -> Path:
    configured = os.environ.get("BAST_HOME")
    root = Path(configured).expanduser() if configured else Path.home() / ".bast"
    root.mkdir(parents=True, exist_ok=True)
    return root

def ensure_parent(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    return path
