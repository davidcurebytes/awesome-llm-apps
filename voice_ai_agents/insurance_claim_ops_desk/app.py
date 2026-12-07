"""Vercel / ASGI entrypoint for Insurance Claim Ops Desk.

Re-exports the FastAPI app from the copied Insurance Claim Live Agent Team UI.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from live_demo.server import app  # noqa: E402

__all__ = ["app"]
